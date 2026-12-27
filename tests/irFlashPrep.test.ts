import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  IR_FLASH_MAP,
  IR_FLASH_WRITE_CHUNK,
  IR_TAP_COUNT,
  analyzeIrFlashBinary,
  buildIrDumpManifest,
  buildIrFlashWritePlan,
  buildP3ReadinessStatus,
  decodeIrSlotRecord,
  encodeIrSlotRecord,
  getIrSlotRange,
  inspectIrFlashRegion,
  normalizeIrTapsForFlash,
  verifyIrSectorReadback,
} from '../src/core/irFlashPrep';
import {
  frame,
  irFlashEraseSectorRequest,
  irFlashWriteChunkRequest,
  isWhitelistedIrFlashEraseFrame,
  isWhitelistedIrFlashWriteFrame,
} from '../src/core/protocol';

const VERIFIED_GUITAR_INFO = {
  version: 1,
  chipId: 0x4f06,
  chipName: 'Cube Baby Guitar (WS102)',
  blockSize: 128,
  layoutA: 0,
  layoutB: 0,
  irBase: 0x69000,
};

describe('Phase P3 read-only IR flash sector map & readiness gates', () => {
  it('defines 8 contiguous, non-overlapping 4 KB aligned sectors covering 0x69000..0x70FFF', () => {
    const ranges = Array.from({ length: 8 }, (_, idx) => getIrSlotRange(idx + 1));
    assert.equal(ranges[0].startAddr, 0x69000);
    assert.equal(ranges[7].endAddr, 0x70fff);
    for (let i = 0; i < ranges.length; i++) {
      assert.equal(ranges[i].startAddr % 0x1000, 0);
      assert.equal(ranges[i].endAddr - ranges[i].startAddr + 1, 0x1000);
      if (i > 0) {
        assert.equal(ranges[i].startAddr, ranges[i - 1].endAddr + 1);
      }
    }
    assert.throws(() => getIrSlotRange(0));
    assert.throws(() => getIrSlotRange(9));
  });

  it('inspects populated, blank, and unexpected-tail IR sectors cleanly', () => {
    const region = new Uint8Array(IR_FLASH_MAP.totalSpanBytes);
    region.fill(0xff);

    // Slot 1: populated within 0..2055 only
    for (let i = 0; i < 64; i++) region[i] = (i + 1) & 0xff;
    // Slot 2: left blank (all 0xFF)
    // Slot 3: unexpected data past byte 2056
    const slot3Off = 2 * IR_FLASH_MAP.sectorStride;
    region[slot3Off] = 0x42;
    region[slot3Off + IR_FLASH_MAP.recordLen + 10] = 0x99;

    const report = inspectIrFlashRegion(region, VERIFIED_GUITAR_INFO);
    assert.equal(report.baseAddrHex, '0x69000');
    assert.equal(report.endAddrHex, '0x70FFF');
    assert.equal(report.chipVerified, true);
    assert.equal(report.irBaseMatches, true);
    assert.equal(report.blockSizeOk, true);
    assert.equal(report.populatedCount, 1);
    assert.equal(report.blankCount, 6);
    assert.equal(report.unexpectedTailCount, 1);
    assert.equal(report.slots[0].status, 'populated');
    assert.equal(report.slots[1].status, 'blank');
    assert.equal(report.slots[2].status, 'unexpected_tail');
    assert.equal(report.slots[2].tailNonBlankBytes, 1);
    assert.ok(report.warnings.length >= 1);

    const manifest = JSON.parse(buildIrDumpManifest(report, 'deadbeef'));
    assert.equal(manifest.somenteLeitura, true);
    assert.equal(manifest.escritaFlashBloqueada, true);
    assert.equal(manifest.sha256, 'deadbeef');

    assert.throws(() => inspectIrFlashRegion(new Uint8Array(100), VERIFIED_GUITAR_INFO));
  });

  it('flags mismatched irBase or unverified chip IDs and keeps writes strictly locked', () => {
    const region = new Uint8Array(IR_FLASH_MAP.totalSpanBytes);
    region.fill(0xff);
    region[0] = 0x10;

    const badReport = inspectIrFlashRegion(region, {
      ...VERIFIED_GUITAR_INFO,
      chipId: 0x76df,
      irBase: 0x70000,
    });
    assert.equal(badReport.chipVerified, false);
    assert.equal(badReport.irBaseMatches, false);
    assert.ok(badReport.warnings.length >= 2);

    const cleanReport = inspectIrFlashRegion(region, VERIFIED_GUITAR_INFO);
    const readiness = buildP3ReadinessStatus({
      deviceInfo: VERIFIED_GUITAR_INFO,
      irReport: cleanReport,
      hasVerifiedBackup: true,
      hasRecoveryProcedure: false,
      ownerAuthorized: false,
    });
    assert.equal(readiness.writesAllowed, false);
    assert.equal(readiness.gates.find((g) => g.id === 'sector_map')?.status, 'done');
    assert.equal(readiness.gates.find((g) => g.id === 'backup_verified')?.status, 'done');
    assert.equal(readiness.gates.find((g) => g.id === 'recovery_procedure')?.status, 'blocked');
    assert.equal(readiness.gates.find((g) => g.id === 'owner_authorization')?.status, 'blocked');
  });

  it('round-trips 2056-byte IR records (flag + float32 gain + 512 float32 taps) byte-for-byte', () => {
    const taps = new Float32Array(IR_TAP_COUNT);
    taps[0] = 0.5;
    for (let i = 1; i < IR_TAP_COUNT; i++) {
      taps[i] = Math.exp(-i / 36) * Math.sin(i * 0.41) * 0.25;
    }
    const encoded = encodeIrSlotRecord({ flag: 1, gain: 0.72, taps });
    assert.equal(encoded.length, IR_FLASH_MAP.recordLen);

    const decoded = decodeIrSlotRecord(encoded);
    assert.equal(decoded.flag, 1);
    assert.ok(Math.abs(decoded.gain - 0.72) < 1e-6);
    assert.equal(decoded.taps.length, IR_TAP_COUNT);
    assert.equal(decoded.tailBytes.length, 0);

    const reencoded = encodeIrSlotRecord(decoded);
    assert.deepEqual(reencoded, encoded);

    assert.throws(() => encodeIrSlotRecord({ gain: 0.7, taps: new Float32Array(128) }));
    assert.throws(() => encodeIrSlotRecord({ gain: Number.NaN, taps }));
  });

  it('validates 32 KB IR flash binary dumps and flags NaN taps, bad flags, or occupied tails', () => {
    const dump = new Uint8Array(IR_FLASH_MAP.totalSpanBytes);
    dump.fill(0xff);
    for (let s = 0; s < IR_FLASH_MAP.slotCount; s++) {
      const taps = new Float32Array(IR_TAP_COUNT);
      taps[0] = 0.4 + s * 0.02;
      taps[1] = -0.15;
      const rec = encodeIrSlotRecord({ flag: 1, gain: 0.7, taps });
      dump.set(rec, s * IR_FLASH_MAP.sectorStride);
    }
    const clean = analyzeIrFlashBinary(dump);
    assert.equal(clean.allSlotsValidFormat, true);
    assert.equal(clean.allRoundTripExact, true);
    assert.equal(clean.allTailsClean, true);
    assert.equal(clean.anyNonFinite, false);
    assert.equal(clean.slots.length, 8);

    // Inject NaN tap in slot 2, bad flag in slot 3, and occupied tail byte in slot 4
    const view = new DataView(dump.buffer);
    view.setFloat32(IR_FLASH_MAP.sectorStride + IR_FLASH_MAP.headerBytes, Number.NaN, true);
    view.setUint32(2 * IR_FLASH_MAP.sectorStride, 9, true);
    dump[3 * IR_FLASH_MAP.sectorStride + IR_FLASH_MAP.recordLen + 4] = 0xaa;

    const bad = analyzeIrFlashBinary(dump);
    assert.equal(bad.allSlotsValidFormat, false);
    assert.equal(bad.anyNonFinite, true);
    assert.equal(bad.allTailsClean, false);
    assert.equal(bad.slots[1].nonFiniteCount, 1);
    assert.equal(bad.slots[1].formatOk, false);
    assert.equal(bad.slots[2].flag, 9);
    assert.equal(bad.slots[2].formatOk, false);
    assert.equal(bad.slots[3].tailNonBlankBytes, 1);
    assert.equal(bad.slots[3].formatOk, false);
  });

  it('normalizes custom IR taps, builds 33-chunk write plans, and verifies readback byte-for-byte', () => {
    const raw = new Float32Array(IR_TAP_COUNT);
    raw[0] = 0.25;
    raw[1] = -0.1;
    const norm = normalizeIrTapsForFlash(raw, 0.95, 0.7);
    assert.equal(norm.flag, 1);
    assert.equal(norm.record2056.length, IR_FLASH_MAP.recordLen);
    assert.ok(Math.abs(norm.peakAfter - 0.95) < 1e-6);

    assert.throws(() => normalizeIrTapsForFlash(new Float32Array(IR_TAP_COUNT))); // silent

    const plan = buildIrFlashWritePlan(8, norm.record2056);
    assert.equal(plan.sectorAddr, 0x70000);
    assert.equal(plan.sectorEndAddr, 0x70fff);
    assert.equal(plan.eraseLen, 0x1000);
    assert.equal(plan.chunks.length, Math.ceil(IR_FLASH_MAP.recordLen / IR_FLASH_WRITE_CHUNK));
    assert.equal(plan.chunks[plan.chunks.length - 1].offset + plan.chunks[plan.chunks.length - 1].data.length, IR_FLASH_MAP.recordLen);

    const sector = new Uint8Array(IR_FLASH_MAP.sectorStride);
    sector.fill(0xff);
    sector.set(norm.record2056, 0);
    assert.equal(verifyIrSectorReadback(norm.record2056, sector).ok, true);

    sector[42] ^= 0x01;
    const mm = verifyIrSectorReadback(norm.record2056, sector);
    assert.equal(mm.ok, false);
    assert.equal(mm.recordMismatches, 1);
    assert.equal(mm.firstMismatchOffset, 42);

    sector[42] ^= 0x01;
    sector[IR_FLASH_MAP.recordLen + 10] = 0x55;
    const tailBad = verifyIrSectorReadback(norm.record2056, sector);
    assert.equal(tailBad.ok, false);
    assert.equal(tailBad.tailNonBlankBytes, 1);
  });

  it('strictly whitelists single-sector 0x21 erase and 0x22 write frames inside 0x69000..0x70FFF', () => {
    const erase8 = irFlashEraseSectorRequest(8);
    assert.equal(isWhitelistedIrFlashEraseFrame(erase8), true);
    assert.throws(() => irFlashEraseSectorRequest(0));
    assert.throws(() => irFlashEraseSectorRequest(9));

    // Reject out-of-range, unaligned, wrong-mem, and 0x24 frames
    assert.equal(isWhitelistedIrFlashEraseFrame(frame(0x21, [0, 0x00, 0x80, 0x06, 0x00, 0x00, 0x10, 0x00])), false); // 0x68000
    assert.equal(isWhitelistedIrFlashEraseFrame(frame(0x21, [0, 0x00, 0x10, 0x07, 0x00, 0x00, 0x10, 0x00])), false); // 0x71000
    assert.equal(isWhitelistedIrFlashEraseFrame(frame(0x21, [0, 0x00, 0x00, 0x07, 0x00, 0x00, 0x20, 0x00])), false); // 8 KB
    assert.equal(isWhitelistedIrFlashEraseFrame(frame(0x24, [0, 0x00, 0x00, 0x07, 0x00, 0x00, 0x10, 0x00])), false); // 0x24

    const wOk = irFlashWriteChunkRequest(8, 2048, new Uint8Array(8).fill(0x11));
    assert.equal(isWhitelistedIrFlashWriteFrame(wOk), true);
    assert.throws(() => irFlashWriteChunkRequest(8, 2050, new Uint8Array(8))); // overflows 2056
    assert.throws(() => irFlashWriteChunkRequest(8, 0, new Uint8Array(65))); // > 64 B chunk
    assert.equal(
      isWhitelistedIrFlashWriteFrame(frame(0x22, [0, 0x08, 0x08, 0x07, 0x00, 1, 0, 0, 0xaa])), // 0x70808 (in tail)
      false
    );
  });
});
