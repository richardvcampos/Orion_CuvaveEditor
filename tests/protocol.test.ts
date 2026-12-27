import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TRANSLATIONS, detectInitialLocale } from '../src/core/i18n';
import {
  HARDWARE_VARIANTS,
  checkWriteAllowedForDevice,
  formatChipIdHex,
  getHardwareProfile,
} from '../src/core/hardwareRegistry';
import {
  DEVICE_INFO_ADDR,
  MEM5_LIVE_FLAG,
  USB_LOOPBACK_ADDR,
  cb2DefaultPreset,
  dec7,
  decodeDeviceInfo20,
  decodeFactory16Bank,
  decodeFactory16Preset,
  deviceInfoReadRequest,
  diffFactory16Banks,
  duplicatePresetSlot,
  enc7,
  encodeFactory16Bank,
  encodeFactory16Preset,
  extractMidiBaseName,
  frame,
  identityRequest,
  isCuvaveAudioInput,
  isCuvaveIdentityResponse,
  isCuvaveMidiPortName,
  mem5LiveWriteByteRequest,
  mem5LiveWritePresetRequest,
  mem5SaveBankRequest,
  mergeSlotIntoBank48,
  parseBankImportJson,
  parseSysEx,
  sum8inv,
  swapPresetSlots,
  toggleCb2CoreBlock,
  usbLoopbackReadRequest,
  usbLoopbackWriteRequest,
} from '../src/core/protocol';

describe('SysEx 7-bit packing & framing', () => {
  it('enc7/dec7 round-trips arbitrary byte arrays and guarantees 7-bit safe output', () => {
    const samples = [
      [],
      [0x00],
      [0xff],
      [0x01, 0x7f, 0x80, 0xfe, 0xff],
      Array.from({ length: 256 }, (_, i) => i),
      Array.from({ length: 48 }, (_, i) => (i * 37) & 0xff),
    ];

    for (const input of samples) {
      const packed = enc7(input);
      assert.ok(
        packed.every((b) => b >= 0 && b <= 0x7f),
        'Every packed byte must be <= 0x7f'
      );
      const unpacked = dec7(packed);
      assert.deepEqual(unpacked, input);
    }
  });

  it('sum8inv computes inverted 8-bit sum', () => {
    assert.equal(sum8inv([]), 0xff);
    assert.equal(sum8inv([0x01, 0x02, 0x03]), (~6) & 0xff);
    assert.equal(sum8inv([0xff, 0x01]), 0xff);
  });

  it('frame/parseSysEx round-trips valid frames and rejects corrupted ones', () => {
    const content = [5, 0, 0, 0, 0, 48, 0, 0];
    const sysex = frame(0x23, content);
    assert.equal(sysex[0], 0xf0);
    assert.equal(sysex[sysex.length - 1], 0xf7);
    assert.ok(sysex.slice(1, -1).every((b) => b <= 0x7f));

    const parsed = parseSysEx(sysex);
    assert.deepEqual(parsed, { type: 0x23, content });

    // Reject missing F0/F7
    assert.equal(parseSysEx(sysex.slice(1)), null);
    assert.equal(parseSysEx(sysex.slice(0, -1)), null);
    assert.equal(parseSysEx([0xf0, 0xf7]), null);

    // Reject bad checksum
    const raw = dec7(sysex.slice(1, -1));
    raw[raw.length - 1] ^= 0xff;
    assert.equal(parseSysEx([0xf0, ...enc7(raw), 0xf7]), null);

    // Reject wrong manufacturer header (must be 0x00, 0x59)
    const badHeader = dec7(sysex.slice(1, -1));
    badHeader[1] = 0x58;
    assert.equal(parseSysEx([0xf0, ...enc7(badHeader), 0xf7]), null);
  });

  it('builds valid 0x11 identity, device info (0x2100), and USB loopback (0x3000) packets', () => {
    const id = parseSysEx(identityRequest());
    assert.deepEqual(id, { type: 0x11, content: [] });

    const info = parseSysEx(deviceInfoReadRequest());
    assert.equal(info?.type, 0x23);
    assert.deepEqual(info?.content, [
      0,
      DEVICE_INFO_ADDR & 0xff,
      (DEVICE_INFO_ADDR >>> 8) & 0xff,
      0,
      0,
      20,
      0,
      0,
    ]);

    const lbRead = parseSysEx(usbLoopbackReadRequest());
    assert.equal(lbRead?.type, 0x23);
    assert.deepEqual(lbRead?.content, [
      0,
      USB_LOOPBACK_ADDR & 0xff,
      (USB_LOOPBACK_ADDR >>> 8) & 0xff,
      0,
      0,
      1,
      0,
      0,
    ]);

    const lbOn = parseSysEx(usbLoopbackWriteRequest(true));
    assert.equal(lbOn?.type, 0x22);
    assert.deepEqual(lbOn?.content, [0, 0x00, 0x30, 0x00, 0x00, 1, 0, 0, 1]);

    const lbOff = parseSysEx(usbLoopbackWriteRequest(false));
    assert.equal(lbOff?.type, 0x22);
    assert.deepEqual(lbOff?.content, [0, 0x00, 0x30, 0x00, 0x00, 1, 0, 0, 0]);
  });

  it('decodeDeviceInfo20 recognizes Cube Baby Guitar (0x4F06)', () => {
    const raw = [
      1, 0, 0, 0, // version = 1
      0x06, 0x4f, 0x00, 0x00, // chipId = 0x4F06
      0x00, 0x10, 0x00, 0x00, // layoutA
      0x00, 0x20, 0x00, 0x00, // layoutB
      0x00, 0x00, 0x02, 0x00, // irBase
    ];
    const info = decodeDeviceInfo20(raw);
    assert.ok(info);
    assert.equal(info.chipId, 0x4f06);
    assert.equal(info.chipName, 'Cube Baby Guitar (WS102)');
    assert.equal(info.blockSize, 128);
    assert.equal(decodeDeviceInfo20([1, 2, 3]), null);
  });
});

describe('mem 5 factory bank (A/B/C) encode/decode & guards', () => {
  it('encodes and decodes a 3-preset bank consistently', () => {
    const pA = cb2DefaultPreset(0);
    pA.ampType = 2;
    pA.ampGain = 29;
    pA.ampToneFab = 10;
    pA.cabSlot = 3;
    pA.presetVol = 95;
    pA.dlyMix = 0;
    pA.revMix = 33;
    pA.ativos = 1 | 2 | 16;

    const pB = cb2DefaultPreset(1);
    pB.ampType = 7;
    pB.ampGain = 71;
    pB.ampToneFab = 8;
    pB.cabSlot = 4;
    pB.presetVol = 100;
    pB.dlyMix = 45;
    pB.dlyFb = 50;
    pB.modTipo = 2;
    pB.modRate = 52;
    pB.ativos = 1 | 2 | 4 | 8 | 16;

    const pC = cb2DefaultPreset(2);
    pC.ampType = 0;
    pC.cabSlot = 0;
    pC.ativos = 1;

    const bankBytes = encodeFactory16Bank([pA, pB, pC]);
    assert.equal(bankBytes.length, 48);

    const [dA, dB, dC] = decodeFactory16Bank(Array.from(bankBytes));
    assert.equal(dA.ampType, 2);
    assert.equal(dA.cabSlot, 3);
    assert.equal(dA.ampToneFab, 10);
    assert.equal(dA.presetVol, 95);
    assert.ok((dA.ativos & 1) !== 0 && (dA.ativos & 2) !== 0 && (dA.ativos & 16) !== 0);

    assert.equal(dB.ampType, 7);
    assert.equal(dB.cabSlot, 4);
    assert.equal(dB.modTipo, 2);
    assert.ok((dB.ativos & 8) !== 0);

    assert.equal(dC.ampType, 0);
    assert.equal(dC.cabSlot, 0);
  });

  it('validates mem 5 live/save request flags and payload lengths', () => {
    const byteReq = parseSysEx(mem5LiveWriteByteRequest(1, 5, 0x64));
    assert.equal(byteReq?.type, 0x22);
    assert.equal(byteReq?.content[0], 5);
    const byteAddr =
      (byteReq!.content[1] |
        (byteReq!.content[2] << 8) |
        (byteReq!.content[3] << 16) |
        (byteReq!.content[4] << 24)) >>>
      0;
    assert.equal(byteAddr, (MEM5_LIVE_FLAG | (16 + 5)) >>> 0);
    assert.equal(byteReq?.content[8], 0x64);

    const preset16 = encodeFactory16Preset(cb2DefaultPreset(0));
    const presetReq = parseSysEx(mem5LiveWritePresetRequest(2, preset16));
    assert.equal(presetReq?.type, 0x22);
    assert.equal(presetReq?.content.length, 8 + 16);
    const presetAddr =
      (presetReq!.content[1] |
        (presetReq!.content[2] << 8) |
        (presetReq!.content[3] << 16) |
        (presetReq!.content[4] << 24)) >>>
      0;
    assert.equal(presetAddr, (MEM5_LIVE_FLAG | 32) >>> 0);

    const saveBytes = new Uint8Array(48);
    const saveReq = parseSysEx(mem5SaveBankRequest(saveBytes));
    assert.equal(saveReq?.type, 0x22);
    assert.deepEqual(saveReq?.content.slice(0, 8), [5, 0, 0, 0, 0, 48, 0, 0]);
    assert.equal(saveReq?.content.length, 8 + 48);

    assert.throws(() => mem5LiveWriteByteRequest(0, 16, 0));
    assert.throws(() => mem5LiveWritePresetRequest(0, new Uint8Array(15)));
    assert.throws(() => mem5SaveBankRequest(new Uint8Array(47)));
    assert.throws(() => decodeFactory16Preset([], 0));
    assert.throws(() => decodeFactory16Bank([]));
  });

  it('respects bypass bits for Reverb, Delay, Mod, and IR and restores audible defaults on toggle ON', () => {
    const p = cb2DefaultPreset(0);
    p.cabSlot = 4;
    p.dlyMix = 40;
    p.revMix = 50;
    p.ativos = 1; // Only Amp ON

    const offBytes = encodeFactory16Preset(p);
    assert.equal(offBytes[3], 0, 'Bypassed Reverb must encode byte 3 = 0');
    assert.equal(offBytes[7], 0, 'Bypassed Delay must encode byte 7 = 0');
    assert.equal(offBytes[8], 7, 'Bypassed Mod must encode byte 8 = 7 (OFF)');
    assert.equal(offBytes[9], 0, 'Bypassed IR must encode byte 9 = 0');
    assert.equal(offBytes[10], 0, 'SW IR/REV must be 0 when both are OFF');
    assert.equal(offBytes[11], 0, 'SW MOD/DLY must be 0 when both are OFF');
    assert.equal(offBytes[12], 1, 'SW AMP must remain 1');

    // Simulate decoding a pedal preset where Delay and Reverb are OFF (dlyMix=0, revMix=0)
    const fromPedal = decodeFactory16Preset(
      [2, 3, 7, 0, 0, 80, 10, 0, 7, 4, 1, 0, 1, 0, 0, 0],
      0
    );
    assert.equal(fromPedal.dlyMix, 0);
    assert.equal(fromPedal.revMix, 0);
    assert.equal(fromPedal.ativos & 8, 0);
    assert.equal(fromPedal.ativos & 16, 0);

    const withDelay = toggleCb2CoreBlock(fromPedal, 3);
    assert.ok((withDelay.ativos & 8) !== 0);
    assert.ok(withDelay.dlyMix > 0);
    const delayBytes = encodeFactory16Preset(withDelay);
    assert.ok(delayBytes[7] > 0, 'Toggling Delay ON must send non-zero DLY MIX');
    assert.equal(delayBytes[11], 1, 'Toggling Delay ON must enable SW MOD/DLY');

    const withReverb = toggleCb2CoreBlock(fromPedal, 4);
    assert.ok((withReverb.ativos & 16) !== 0);
    assert.ok(withReverb.revMix > 0);
    const reverbBytes = encodeFactory16Preset(withReverb);
    assert.ok(reverbBytes[3] > 0, 'Toggling Reverb ON must send non-zero REV');
    assert.equal(reverbBytes[10], 1, 'Toggling Reverb ON must enable SW IR/REV');

    // Small positive revMix (1..5%) must still encode as >= 1 when Reverb is ON
    const lowRev = { ...withReverb, revMix: 3 };
    assert.equal(encodeFactory16Preset(lowRev)[3], 1);
  });

  it('parses valid bank JSON and rejects unrecognized payloads', () => {
    const bank = Array.from({ length: 48 }, () => 0);
    bank[0] = 5;
    const imported = parseBankImportJson(JSON.stringify({ bank }));
    assert.equal(imported.presets[0].ampType, 5);
    assert.throws(() => parseBankImportJson(JSON.stringify({ hello: 'world' })));
  });

  it('diffs banks ignoring reserved bytes, duplicates slots, and swaps slots immutably', () => {
    const pA = { ...cb2DefaultPreset(0), ampType: 1, revMix: 40, nome: 'Clean A' };
    const pB = { ...cb2DefaultPreset(1), ampType: 4, revMix: 0, ativos: 1, nome: 'Crunch B' };
    const pC = { ...cb2DefaultPreset(2), ampType: 7, dlyMix: 55, nome: 'Lead C' };
    const bank = [pA, pB, pC] as const;

    const baseline = encodeFactory16Bank(bank);
    // Simulate non-zero reserved bytes 13..15 in firmware dump — must NOT report false diffs
    baseline[13] = 0xaa;
    baseline[14] = 0xbb;
    baseline[15] = 0xcc;
    const cleanDiff = diffFactory16Banks(bank, baseline);
    assert.deepEqual(
      cleanDiff.map((d) => d.changed),
      [false, false, false]
    );

    const edited = [
      pA,
      { ...pB, revMix: 60, ativos: pB.ativos | 16 },
      pC,
    ] as const;
    const dirtyDiff = diffFactory16Banks(edited, baseline);
    assert.equal(dirtyDiff[0].changed, false);
    assert.equal(dirtyDiff[1].changed, true);
    assert.ok(dirtyDiff[1].changedLabels.includes('REV'));
    assert.equal(dirtyDiff[2].changed, false);

    const duplicated = duplicatePresetSlot(bank, 0, 2);
    assert.equal(duplicated[2].ampType, pA.ampType);
    assert.equal(duplicated[2].nome, 'Clean A');
    assert.notEqual(duplicated[2].ordem, pA.ordem);
    assert.equal(pC.ampType, 7, 'Original bank must stay immutable');

    const swapped = swapPresetSlots(bank, 0, 2);
    assert.equal(swapped[0].nome, 'Lead C');
    assert.equal(swapped[2].nome, 'Clean A');
    assert.equal(swapped[1].nome, 'Crunch B');
  });

  it('mergeSlotIntoBank48 updates only the target slot bytes and leaves the other 32 bytes intact', () => {
    const original = Uint8Array.from({ length: 48 }, (_, i) => (i + 1) & 0xff);
    const replacement = Uint8Array.from({ length: 16 }, (_, i) => (0xa0 + i) & 0xff);

    for (const slot of [0, 1, 2] as const) {
      const merged = mergeSlotIntoBank48(original, slot, replacement);
      assert.equal(merged.length, 48);
      for (let i = 0; i < 48; i++) {
        const inTarget = i >= slot * 16 && i < (slot + 1) * 16;
        assert.equal(merged[i], inTarget ? replacement[i - slot * 16] : original[i]);
      }
      // Original must remain untouched
      assert.equal(original[slot * 16], slot * 16 + 1);
    }

    assert.throws(() => mergeSlotIntoBank48(new Uint8Array(47), 0, replacement));
    assert.throws(() => mergeSlotIntoBank48(original, 0, new Uint8Array(15)));
    assert.throws(() => mergeSlotIntoBank48(original, 3 as 0, replacement));
  });

  it('round-trips every discrete hardware step for Gain (0..7), Reverb (0..9), and Mod Rate (0..6) without drift', () => {
    for (let step = 0; step <= 7; step++) {
      const p = { ...cb2DefaultPreset(0), ampGain: Math.round((step / 7) * 100) };
      const encoded = encodeFactory16Preset(p);
      assert.equal(encoded[1], step);
      const decoded = decodeFactory16Preset(Array.from(encoded), 0);
      assert.equal(Math.round((decoded.ampGain / 100) * 7), step);
    }

    for (let step = 0; step <= 9; step++) {
      const p = {
        ...cb2DefaultPreset(0),
        revMix: Math.round((step / 9) * 100),
        ativos: step > 0 ? 1 | 16 : 1,
      };
      const encoded = encodeFactory16Preset(p);
      assert.equal(encoded[3], step);
      const decoded = decodeFactory16Preset(Array.from(encoded), 0);
      assert.equal(Math.round((decoded.revMix / 100) * 9), step);
    }

    for (let step = 0; step <= 6; step++) {
      const p = {
        ...cb2DefaultPreset(0),
        modTipo: 2 as const,
        modRate: Math.round(20 + (step / 6) * 65),
        ativos: 1 | 4,
      };
      const encoded = encodeFactory16Preset(p);
      assert.equal(encoded[8], 9 + step);
      const decoded = decodeFactory16Preset(Array.from(encoded), 0);
      assert.equal(Math.round(((decoded.modRate - 20) / 65) * 6), step);
    }

    for (let step = 0; step <= 6; step++) {
      const p = {
        ...cb2DefaultPreset(0),
        modTipo: 5 as const,
        modRate: Math.round(20 + (step / 6) * 65),
        ativos: 1 | 4,
      };
      const encoded = encodeFactory16Preset(p);
      assert.equal(encoded[8], 6 - step);
      const decoded = decodeFactory16Preset(Array.from(encoded), 0);
      assert.equal(Math.round(((decoded.modRate - 20) / 65) * 6), step);
    }

    for (let step = 0; step <= 31; step++) {
      const p = {
        ...cb2DefaultPreset(0),
        dlyTimeMs: Math.round((2400 + step * 450) / 48),
      };
      const encoded = encodeFactory16Preset(p);
      assert.equal(encoded[6], step);
      const decoded = decodeFactory16Preset(Array.from(encoded), 0);
      assert.equal(Math.round((decoded.dlyTimeMs * 48 - 2400) / 450), step);
    }

    for (let pct = 0; pct <= 100; pct++) {
      const p = {
        ...cb2DefaultPreset(0),
        dlyFb: pct,
        dlyMix: pct,
        ativos: pct > 0 ? 1 | 8 : 1,
      };
      const encoded = encodeFactory16Preset(p);
      const decoded = decodeFactory16Preset(Array.from(encoded), 0);
      assert.equal(decoded.dlyFb, pct);
      assert.equal(decoded.dlyMix, pct);
    }
  });
});

describe('Strict Cuvave-only MIDI & Audio identification', () => {
  it('extracts base USB device name and validates 0x11 identity responses', () => {
    assert.equal(extractMidiBaseName('USB2.0 Device MIDI 1'), 'USB2.0 Device');
    assert.equal(isCuvaveIdentityResponse('SINCO-CubeBaby     '), true);
    assert.equal(isCuvaveIdentityResponse('Cuvave Cube Baby'), true);
    assert.equal(isCuvaveIdentityResponse('Arturia MiniLab'), false);
    assert.equal(isCuvaveIdentityResponse(''), false);
  });

  it('accepts only Cuvave / Cube Baby MIDI port names', () => {
    for (const name of [
      'USB2.0 Device MIDI 1',
      'SINCO Cube Baby',
      'Cuvave CubeBaby MIDI',
      'M-VAVE Cube Baby',
      'Eko-Midi',
    ]) {
      assert.equal(isCuvaveMidiPortName(name), true, `Expected MIDI accept: ${name}`);
    }

    for (const name of [
      '',
      'Midi Through Port-0',
      'Arturia MiniLab MIDI 1',
      'Microsoft GS Wavetable Synth',
      'IAC Driver Bus 1',
      'Built-in Audio',
      'Virtual MIDI Loopback',
    ]) {
      assert.equal(isCuvaveMidiPortName(name), false, `Expected MIDI reject: ${name}`);
    }
  });

  it('accepts only concrete Cuvave USB audio inputs and blocks system defaults/loopbacks', () => {
    for (const dev of [
      { deviceId: 'abc1', label: 'USB2.0 Device Analog Stereo' },
      { deviceId: 'abc2', label: 'Microfone (USB2.0 Device)' },
      { deviceId: 'abc3', label: 'SINCO Cube Baby Audio' },
      { deviceId: 'abc4', label: 'Cuvave Guitar Input' },
      { deviceId: 'abc5', label: 'M-VAVE USB Audio' },
      { deviceId: 'abc6', label: 'Eko-Audio Stereo' },
    ]) {
      assert.equal(
        isCuvaveAudioInput(dev, 'USB2.0 Device'),
        true,
        `Expected Audio accept: ${dev.label}`
      );
    }

    for (const dev of [
      { deviceId: '', label: 'USB2.0 Device Analog Stereo' },
      { deviceId: 'default', label: 'Default - USB2.0 Device Analog Stereo' },
      { deviceId: 'communications', label: 'Communications - USB2.0 Device' },
      { deviceId: 'id1', label: '' },
      { deviceId: 'id2', label: 'Built-in Audio Analog Stereo' },
      { deviceId: 'id3', label: 'Monitor of USB2.0 Device Analog Stereo' },
      { deviceId: 'id4', label: 'HD Pro Webcam C920' },
      { deviceId: 'id5', label: 'Internal Microphone (Realtek Audio)' },
      { deviceId: 'id6', label: 'Focusrite Scarlett 2i2 USB' },
      { deviceId: 'id7', label: 'Default - Built-in Audio' },
      { deviceId: 'id8', label: 'Bluetooth Headset Mic' },
      { deviceId: 'id9', label: 'Padrão - USB2.0 Device Analog Stereo' },
    ]) {
      assert.equal(
        isCuvaveAudioInput(dev, 'USB2.0 Device'),
        false,
        `Expected Audio reject: ${dev.label}`
      );
    }
  });
});

describe('Hardware variant registry & write gating', () => {
  it('marks Cube Baby Guitar (0x4F06) as verified and other variants read-only', () => {
    assert.ok(HARDWARE_VARIANTS.length >= 4);
    assert.equal(formatChipIdHex(0x4f06), '0x4F06');

    const guitar = getHardwareProfile(0x4f06);
    assert.equal(guitar.status, 'verified');
    assert.equal(guitar.allowMem5LiveWrite, true);
    assert.equal(guitar.allowMem5SaveBank, true);
    assert.equal(guitar.allowUsbLoopbackWrite, true);

    for (const id of [0x76df, 0x4fce, 0x5032]) {
      const p = getHardwareProfile(id);
      assert.equal(p.status, 'unverified');
      assert.equal(p.allowMem5LiveWrite, false);
      assert.equal(p.allowMem5SaveBank, false);
      assert.equal(p.allowUsbLoopbackWrite, false);
    }

    const unknown = getHardwareProfile(0xdead);
    assert.equal(unknown.status, 'unknown');
    assert.equal(unknown.allowMem5SaveBank, false);
  });

  it('allows verified writes and blocks writes on unverified/unknown devices', () => {
    const baseInfo = {
      version: 1,
      blockSize: 128,
      layoutA: 0,
      layoutB: 0,
      irBase: 0x69000,
      chipName: 'test',
    };

    assert.equal(
      checkWriteAllowedForDevice({ ...baseInfo, chipId: 0x4f06 }, 'mem5_save').allowed,
      true
    );
    assert.equal(
      checkWriteAllowedForDevice({ ...baseInfo, chipId: 0x4f06 }, 'mem5_live').allowed,
      true
    );
    assert.equal(
      checkWriteAllowedForDevice({ ...baseInfo, chipId: 0x4f06 }, 'usb_loopback').allowed,
      true
    );

    const bassGate = checkWriteAllowedForDevice({ ...baseInfo, chipId: 0x76df }, 'mem5_save');
    assert.equal(bassGate.allowed, false);
    assert.ok(bassGate.reason.includes('0x76DF'));

    const unknownGate = checkWriteAllowedForDevice({ ...baseInfo, chipId: 0x9999 }, 'mem5_live');
    assert.equal(unknownGate.allowed, false);
    assert.equal(unknownGate.profile?.status, 'unknown');
  });
});

describe('Internationalization (pt-BR / en)', () => {
  it('detects saved and browser locale safely with pt-BR fallback', () => {
    assert.equal(detectInitialLocale('en', 'pt-BR'), 'en');
    assert.equal(detectInitialLocale('pt-BR', 'en-US'), 'pt-BR');
    assert.equal(detectInitialLocale(null, 'en-US'), 'en');
    assert.equal(detectInitialLocale(null, 'pt-BR'), 'pt-BR');
    assert.equal(detectInitialLocale('fr', 'es-ES'), 'pt-BR');
  });

  it('keeps pt-BR and en dictionaries in exact key parity with non-empty strings', () => {
    const ptKeys = Object.keys(TRANSLATIONS['pt-BR']).sort();
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    assert.deepEqual(ptKeys, enKeys);
    for (const k of ptKeys) {
      assert.ok(TRANSLATIONS['pt-BR'][k as keyof typeof TRANSLATIONS['pt-BR']].trim().length > 0);
      assert.ok(TRANSLATIONS.en[k as keyof typeof TRANSLATIONS.en].trim().length > 0);
    }
  });
});

