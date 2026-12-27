import type { DeviceInfo20 } from '../types/cubebaby';
import { formatChipIdHex, getHardwareProfile } from './hardwareRegistry';
import { crc16CcittFalse, formatHex } from './protocol';

export const IR_FLASH_MAP = {
  verifiedChipId: 0x4f06,
  baseAddr: 0x69000,
  slotCount: 8,
  sectorStride: 0x1000, // 4.096 B por setor de IR (0x69000..0x70FFF)
  recordLen: 2056, // Estrutura esperada por slot de IR na flash do WS102
  headerBytes: 8,
  endAddr: 0x70fff,
  totalSpanBytes: 0x8000, // 32.768 B (8 x 4 KB)
} as const;

export interface IrSlotRange {
  slot: number;
  startAddr: number;
  endAddr: number;
  sectorStride: number;
  recordLen: number;
}

export type IrSlotFlashStatus = 'populated' | 'blank' | 'unexpected_tail';

export interface IrSlotFlashInfo extends IrSlotRange {
  headerHex: string;
  crc16Hex: string;
  nonBlankBytes: number;
  tailNonBlankBytes: number;
  status: IrSlotFlashStatus;
}

export interface IrFlashInspectionReport {
  baseAddrHex: string;
  endAddrHex: string;
  totalBytes: number;
  crc16Hex: string;
  chipIdHex: string | null;
  chipVerified: boolean;
  irBaseMatches: boolean | null;
  blockSizeOk: boolean | null;
  allSectorsAligned: boolean;
  populatedCount: number;
  blankCount: number;
  unexpectedTailCount: number;
  slots: IrSlotFlashInfo[];
  warnings: string[];
  inspectedAt: string;
}

export interface P3GateItem {
  id: 'sector_map' | 'backup_verified' | 'recovery_procedure' | 'owner_authorization';
  label: string;
  status: 'done' | 'pending' | 'blocked';
  detail: string;
}

export interface P3ReadinessStatus {
  writesAllowed: boolean;
  gates: P3GateItem[];
}

export function getIrSlotRange(slot: number): IrSlotRange {
  if (!Number.isInteger(slot) || slot < 1 || slot > IR_FLASH_MAP.slotCount) {
    throw new Error(`Slot de IR inválido (${slot}): esperado 1..${IR_FLASH_MAP.slotCount}`);
  }
  const startAddr = IR_FLASH_MAP.baseAddr + (slot - 1) * IR_FLASH_MAP.sectorStride;
  return {
    slot,
    startAddr,
    endAddr: startAddr + IR_FLASH_MAP.sectorStride - 1,
    sectorStride: IR_FLASH_MAP.sectorStride,
    recordLen: IR_FLASH_MAP.recordLen,
  };
}

function toHexAddr(addr: number): string {
  return `0x${(addr >>> 0).toString(16).toUpperCase().padStart(5, '0')}`;
}

function toCrc16Hex(crc: number): string {
  return `0x${(crc & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`;
}

export function inspectIrFlashRegion(
  regionBytes: Uint8Array,
  deviceInfo: DeviceInfo20 | null
): IrFlashInspectionReport {
  if (!regionBytes || regionBytes.length !== IR_FLASH_MAP.totalSpanBytes) {
    throw new Error(
      `Região de IR exige exatamente ${IR_FLASH_MAP.totalSpanBytes} bytes (recebido ${
        regionBytes?.length ?? 0
      } B)`
    );
  }

  const slots: IrSlotFlashInfo[] = [];
  const warnings: string[] = [];
  let populatedCount = 0;
  let blankCount = 0;
  let unexpectedTailCount = 0;

  for (let s = 1; s <= IR_FLASH_MAP.slotCount; s++) {
    const range = getIrSlotRange(s);
    const localOff = (s - 1) * IR_FLASH_MAP.sectorStride;
    const sector = regionBytes.subarray(localOff, localOff + IR_FLASH_MAP.sectorStride);

    let nonBlankBytes = 0;
    let tailNonBlankBytes = 0;
    for (let i = 0; i < sector.length; i++) {
      const b = sector[i];
      const occupied = b !== 0xff && b !== 0x00;
      if (occupied) {
        nonBlankBytes++;
        if (i >= IR_FLASH_MAP.recordLen) {
          tailNonBlankBytes++;
        }
      }
    }

    const status: IrSlotFlashStatus =
      nonBlankBytes === 0
        ? 'blank'
        : tailNonBlankBytes > 0
        ? 'unexpected_tail'
        : 'populated';

    if (status === 'blank') blankCount++;
    else if (status === 'unexpected_tail') unexpectedTailCount++;
    else populatedCount++;

    slots.push({
      ...range,
      headerHex: formatHex(sector.subarray(0, IR_FLASH_MAP.headerBytes)),
      crc16Hex: toCrc16Hex(crc16CcittFalse(sector)),
      nonBlankBytes,
      tailNonBlankBytes,
      status,
    });
  }

  const profile = deviceInfo ? getHardwareProfile(deviceInfo.chipId) : null;
  const chipVerified = profile ? profile.status === 'verified' : false;
  const irBaseMatches = deviceInfo ? deviceInfo.irBase === IR_FLASH_MAP.baseAddr : null;
  const blockSizeOk = deviceInfo ? deviceInfo.blockSize === 128 : null;

  if (deviceInfo && !chipVerified) {
    warnings.push(
      `Modelo ${formatChipIdHex(deviceInfo.chipId)} (${profile?.name ?? 'desconhecido'}) não está verificado para escrita.`
    );
  }
  if (irBaseMatches === false && deviceInfo) {
    warnings.push(
      `IR Base reportado pelo 0x2100 (${toHexAddr(deviceInfo.irBase)}) difere de ${toHexAddr(
        IR_FLASH_MAP.baseAddr
      )}. NÃO prosseguir com escrita.`
    );
  }
  if (blockSizeOk === false && deviceInfo) {
    warnings.push(
      `Tamanho de bloco reportado (${deviceInfo.blockSize} B) difere do esperado (128 B).`
    );
  }
  if (unexpectedTailCount > 0) {
    warnings.push(
      `${unexpectedTailCount} setor(es) têm bytes ocupados após o offset ${IR_FLASH_MAP.recordLen}. Os limites de apagamento precisam ser investigados antes de qualquer escrita.`
    );
  }

  return {
    baseAddrHex: toHexAddr(IR_FLASH_MAP.baseAddr),
    endAddrHex: toHexAddr(IR_FLASH_MAP.endAddr),
    totalBytes: regionBytes.length,
    crc16Hex: toCrc16Hex(crc16CcittFalse(regionBytes)),
    chipIdHex: deviceInfo ? formatChipIdHex(deviceInfo.chipId) : null,
    chipVerified,
    irBaseMatches,
    blockSizeOk,
    allSectorsAligned: IR_FLASH_MAP.baseAddr % IR_FLASH_MAP.sectorStride === 0,
    populatedCount,
    blankCount,
    unexpectedTailCount,
    slots,
    warnings,
    inspectedAt: new Date().toISOString(),
  };
}

export function buildP3ReadinessStatus(input: {
  deviceInfo: DeviceInfo20 | null;
  irReport: IrFlashInspectionReport | null;
  hasVerifiedBackup: boolean;
  hasRecoveryProcedure?: boolean;
  ownerAuthorized?: boolean;
}): P3ReadinessStatus {
  const sectorMapVerified =
    !!input.irReport &&
    input.irReport.chipVerified &&
    input.irReport.irBaseMatches === true &&
    input.irReport.blockSizeOk === true &&
    input.irReport.unexpectedTailCount === 0;

  const hasRecovery = !!input.hasRecoveryProcedure;
  const authorized = !!input.ownerAuthorized;

  const gates: P3GateItem[] = [
    {
      id: 'sector_map',
      label: '1. Mapa de setores de IR (0x69000..0x70FFF · 8 × 4 KB)',
      status: sectorMapVerified ? 'done' : 'pending',
      detail: sectorMapVerified
        ? `Confirmado em ${input.irReport?.chipIdHex} (cauda livre após ${IR_FLASH_MAP.recordLen} B em todos os 8 setores).`
        : input.irReport
        ? 'Leitura concluída com alertas — revise os avisos abaixo.'
        : 'Execute a inspeção somente-leitura (0x23) para validar os 8 setores no pedal.',
    },
    {
      id: 'backup_verified',
      label: '2. Backup da Flash com SHA-256 + CRC-16',
      status: input.hasVerifiedBackup ? 'done' : 'pending',
      detail: input.hasVerifiedBackup
        ? 'Backup somente-leitura registrado nesta sessão.'
        : 'Faça o Backup Completo da Flash (504 KB) ou Backup de Dados (76 KB) antes de avançar.',
    },
    {
      id: 'recovery_procedure',
      label: '3. Procedimento de recuperação comprovado',
      status: hasRecovery ? 'done' : 'blocked',
      detail: hasRecovery
        ? 'Procedimento validado em hardware.'
        : 'Modo C (301a:2800 · Mass Storage/SCSI) detectado no Linux — confirme retorno ao modo normal (301a:5555) com CRC-16 0xF41A (docs/RECOVERY_P3.md).',
    },
    {
      id: 'owner_authorization',
      label: '4. Autorização explícita do mantenedor',
      status: authorized ? 'done' : 'blocked',
      detail: authorized
        ? 'Autorizado pelo mantenedor (1 slot por vez · 0x69000..0x70FFF · 0x24 segue bloqueado).'
        : 'Bloqueado: opcodes 0x21 (erase) e 0x24 permanecem travados em código.',
    },
  ];

  // Escrita permitida somente com todos os 4 portões concluídos
  const writesAllowed = gates.every((g) => g.status === 'done');
  return { writesAllowed, gates };
}

export const IR_TAP_COUNT = 512;
export const IR_FLAG_ENABLED = 1;

export interface IrSlotDecodedRecord {
  flag: number;
  gain: number;
  taps: Float32Array;
  tailBytes: Uint8Array;
}

export interface IrSlotPayloadAnalysis extends IrSlotRange {
  flag: number;
  gain: number;
  peakAbs: number;
  rms: number;
  dcOffset: number;
  nonFiniteCount: number;
  nonzeroTaps: number;
  tailNonBlankBytes: number;
  headerHex: string;
  crc16Hex: string;
  roundTripExact: boolean;
  formatOk: boolean;
  issues: string[];
}

export interface IrFlashBinaryValidationReport {
  totalBytes: number;
  crc16Hex: string;
  allSlotsValidFormat: boolean;
  allRoundTripExact: boolean;
  allTailsClean: boolean;
  anyNonFinite: boolean;
  slots: IrSlotPayloadAnalysis[];
  summary: string;
}

export function decodeIrSlotRecord(sectorBytes: Uint8Array): IrSlotDecodedRecord {
  if (!sectorBytes || sectorBytes.length < IR_FLASH_MAP.recordLen) {
    throw new Error(
      `Registro de IR exige ao menos ${IR_FLASH_MAP.recordLen} bytes (recebido ${
        sectorBytes?.length ?? 0
      } B)`
    );
  }
  const view = new DataView(sectorBytes.buffer, sectorBytes.byteOffset, sectorBytes.byteLength);
  const flag = view.getUint32(0, true);
  const gain = view.getFloat32(4, true);
  const taps = new Float32Array(IR_TAP_COUNT);
  for (let i = 0; i < IR_TAP_COUNT; i++) {
    taps[i] = view.getFloat32(IR_FLASH_MAP.headerBytes + i * 4, true);
  }
  const tailBytes =
    sectorBytes.length > IR_FLASH_MAP.recordLen
      ? sectorBytes.slice(IR_FLASH_MAP.recordLen)
      : new Uint8Array(0);
  return { flag, gain, taps, tailBytes };
}

export function encodeIrSlotRecord(record: {
  flag?: number;
  gain: number;
  taps: Float32Array | number[];
}): Uint8Array {
  const flag = record.flag ?? IR_FLAG_ENABLED;
  if (!Number.isInteger(flag) || flag < 0 || flag > 0xffffffff) {
    throw new Error(`Flag de IR inválida: ${flag}`);
  }
  if (!Number.isFinite(record.gain)) {
    throw new Error(`Ganho de IR não finito: ${record.gain}`);
  }
  if (!record.taps || record.taps.length !== IR_TAP_COUNT) {
    throw new Error(
      `IR exige exatamente ${IR_TAP_COUNT} taps float32 (recebido ${record.taps?.length ?? 0})`
    );
  }
  const out = new Uint8Array(IR_FLASH_MAP.recordLen);
  const view = new DataView(out.buffer);
  view.setUint32(0, flag >>> 0, true);
  view.setFloat32(4, record.gain, true);
  for (let i = 0; i < IR_TAP_COUNT; i++) {
    const sample = record.taps[i];
    if (!Number.isFinite(sample)) {
      throw new Error(`Tap ${i} não finito no IR (${sample})`);
    }
    view.setFloat32(IR_FLASH_MAP.headerBytes + i * 4, sample, true);
  }
  return out;
}

export function analyzeIrFlashBinary(regionBytes: Uint8Array): IrFlashBinaryValidationReport {
  if (!regionBytes || regionBytes.length !== IR_FLASH_MAP.totalSpanBytes) {
    throw new Error(
      `Dump binário de IR exige exatamente ${IR_FLASH_MAP.totalSpanBytes} bytes (recebido ${
        regionBytes?.length ?? 0
      } B)`
    );
  }

  const slots: IrSlotPayloadAnalysis[] = [];
  let allSlotsValidFormat = true;
  let allRoundTripExact = true;
  let allTailsClean = true;
  let anyNonFinite = false;

  for (let s = 1; s <= IR_FLASH_MAP.slotCount; s++) {
    const range = getIrSlotRange(s);
    const localOff = (s - 1) * IR_FLASH_MAP.sectorStride;
    const sector = regionBytes.subarray(localOff, localOff + IR_FLASH_MAP.sectorStride);
    const decoded = decodeIrSlotRecord(sector);
    const issues: string[] = [];

    let peakAbs = 0;
    let sumSq = 0;
    let sum = 0;
    let nonFiniteCount = 0;
    let nonzeroTaps = 0;

    for (let i = 0; i < decoded.taps.length; i++) {
      const v = decoded.taps[i];
      if (!Number.isFinite(v)) {
        nonFiniteCount++;
        continue;
      }
      const absV = Math.abs(v);
      if (absV > peakAbs) peakAbs = absV;
      if (absV > 0) nonzeroTaps++;
      sumSq += v * v;
      sum += v;
    }

    const finiteCount = IR_TAP_COUNT - nonFiniteCount;
    const rms = finiteCount > 0 ? Math.sqrt(sumSq / finiteCount) : 0;
    const dcOffset = finiteCount > 0 ? sum / finiteCount : 0;

    let tailNonBlankBytes = 0;
    for (let i = 0; i < decoded.tailBytes.length; i++) {
      const b = decoded.tailBytes[i];
      if (b !== 0xff && b !== 0x00) tailNonBlankBytes++;
    }

    if (decoded.flag !== IR_FLAG_ENABLED) {
      issues.push(`flag=${decoded.flag} (esperado ${IR_FLAG_ENABLED})`);
    }
    if (!Number.isFinite(decoded.gain) || decoded.gain <= 0 || decoded.gain > 4) {
      issues.push(`gain fora da faixa esperada (${decoded.gain})`);
    }
    if (nonFiniteCount > 0) {
      issues.push(`${nonFiniteCount} tap(s) NaN/Infinity`);
      anyNonFinite = true;
    }
    if (peakAbs > 1.5) {
      issues.push(`pico elevado (${peakAbs.toFixed(3)})`);
    }
    if (nonzeroTaps === 0) {
      issues.push('todos os 512 taps zerados');
    }
    if (tailNonBlankBytes > 0) {
      issues.push(`${tailNonBlankBytes} B ocupados na cauda (2056..4095)`);
      allTailsClean = false;
    }

    let roundTripExact = false;
    if (nonFiniteCount === 0 && Number.isFinite(decoded.gain)) {
      const reencoded = encodeIrSlotRecord({
        flag: decoded.flag,
        gain: decoded.gain,
        taps: decoded.taps,
      });
      roundTripExact = true;
      for (let i = 0; i < IR_FLASH_MAP.recordLen; i++) {
        if (reencoded[i] !== sector[i]) {
          roundTripExact = false;
          break;
        }
      }
    }
    if (!roundTripExact) {
      issues.push('round-trip binário não bateu byte a byte');
      allRoundTripExact = false;
    }

    const formatOk =
      decoded.flag === IR_FLAG_ENABLED &&
      Number.isFinite(decoded.gain) &&
      decoded.gain > 0 &&
      decoded.gain <= 4 &&
      nonFiniteCount === 0 &&
      nonzeroTaps > 0 &&
      tailNonBlankBytes === 0 &&
      roundTripExact;

    if (!formatOk) allSlotsValidFormat = false;

    slots.push({
      ...range,
      flag: decoded.flag,
      gain: decoded.gain,
      peakAbs,
      rms,
      dcOffset,
      nonFiniteCount,
      nonzeroTaps,
      tailNonBlankBytes,
      headerHex: formatHex(sector.subarray(0, IR_FLASH_MAP.headerBytes)),
      crc16Hex: toCrc16Hex(crc16CcittFalse(sector)),
      roundTripExact,
      formatOk,
      issues,
    });
  }

  const okCount = slots.filter((s) => s.formatOk).length;
  const summary = allSlotsValidFormat
    ? '8/8 slots validados no formato exato flag=1 + gain float32 + 512 taps float32 LE (round-trip byte a byte OK).'
    : `${okCount}/8 slots válidos no formato esperado — revise os alertas por slot antes de avançar.`;

  return {
    totalBytes: regionBytes.length,
    crc16Hex: toCrc16Hex(crc16CcittFalse(regionBytes)),
    allSlotsValidFormat,
    allRoundTripExact,
    allTailsClean,
    anyNonFinite,
    slots,
    summary,
  };
}

export const IR_FLASH_WRITE_CHUNK = 64;

export interface NormalizedIrFlashPayload {
  flag: number;
  gain: number;
  taps: Float32Array;
  record2056: Uint8Array;
  peakBefore: number;
  peakAfter: number;
  rmsAfter: number;
  crc16Hex: string;
}

export interface IrFlashWriteChunk {
  index: number;
  offset: number;
  addr: number;
  data: Uint8Array;
}

export interface IrFlashWritePlan {
  slot: number;
  sectorAddr: number;
  sectorEndAddr: number;
  eraseLen: number;
  recordCrc16Hex: string;
  chunks: IrFlashWriteChunk[];
}

export interface IrSectorReadbackCheck {
  ok: boolean;
  recordMismatches: number;
  firstMismatchOffset: number | null;
  expectedByte: number | null;
  actualByte: number | null;
  tailNonBlankBytes: number;
  readbackCrc16Hex: string;
}

export function normalizeIrTapsForFlash(
  tapsInput: Float32Array | number[],
  targetPeak = 0.95,
  gain = 0.7
): NormalizedIrFlashPayload {
  if (!tapsInput || tapsInput.length !== IR_TAP_COUNT) {
    throw new Error(
      `IR para gravação exige exatamente ${IR_TAP_COUNT} taps (recebido ${tapsInput?.length ?? 0})`
    );
  }
  if (!Number.isFinite(targetPeak) || targetPeak <= 0 || targetPeak > 1.0) {
    throw new Error(`Pico alvo inválido (${targetPeak}): esperado 0 < peak <= 1.0`);
  }
  if (!Number.isFinite(gain) || gain <= 0 || gain > 2.0) {
    throw new Error(`Ganho do cabeçalho inválido (${gain}): esperado 0 < gain <= 2.0`);
  }

  let peakBefore = 0;
  for (let i = 0; i < IR_TAP_COUNT; i++) {
    const v = tapsInput[i];
    if (!Number.isFinite(v)) {
      throw new Error(`Amostra ${i} não finita no IR (${v})`);
    }
    const a = Math.abs(v);
    if (a > peakBefore) peakBefore = a;
  }
  if (peakBefore < 1e-7) {
    throw new Error('IR silencioso (pico ≈ 0): gravação abortada.');
  }

  const scale = targetPeak / peakBefore;
  const taps = new Float32Array(IR_TAP_COUNT);
  let peakAfter = 0;
  let sumSq = 0;
  for (let i = 0; i < IR_TAP_COUNT; i++) {
    const v = tapsInput[i] * scale;
    taps[i] = v;
    const a = Math.abs(v);
    if (a > peakAfter) peakAfter = a;
    sumSq += v * v;
  }

  const record2056 = encodeIrSlotRecord({ flag: IR_FLAG_ENABLED, gain, taps });
  return {
    flag: IR_FLAG_ENABLED,
    gain,
    taps,
    record2056,
    peakBefore,
    peakAfter,
    rmsAfter: Math.sqrt(sumSq / IR_TAP_COUNT),
    crc16Hex: toCrc16Hex(crc16CcittFalse(record2056)),
  };
}

export function buildIrFlashWritePlan(slot: number, record2056: Uint8Array): IrFlashWritePlan {
  const range = getIrSlotRange(slot);
  if (!record2056 || record2056.length !== IR_FLASH_MAP.recordLen) {
    throw new Error(
      `Registro para gravação exige exatamente ${IR_FLASH_MAP.recordLen} bytes (recebido ${
        record2056?.length ?? 0
      } B)`
    );
  }
  const chunks: IrFlashWriteChunk[] = [];
  let index = 0;
  for (let offset = 0; offset < IR_FLASH_MAP.recordLen; offset += IR_FLASH_WRITE_CHUNK) {
    const len = Math.min(IR_FLASH_WRITE_CHUNK, IR_FLASH_MAP.recordLen - offset);
    chunks.push({
      index,
      offset,
      addr: range.startAddr + offset,
      data: record2056.slice(offset, offset + len),
    });
    index++;
  }
  return {
    slot: range.slot,
    sectorAddr: range.startAddr,
    sectorEndAddr: range.endAddr,
    eraseLen: range.sectorStride,
    recordCrc16Hex: toCrc16Hex(crc16CcittFalse(record2056)),
    chunks,
  };
}

export function verifyIrSectorReadback(
  expected2056: Uint8Array,
  readback4096: Uint8Array
): IrSectorReadbackCheck {
  if (!expected2056 || expected2056.length !== IR_FLASH_MAP.recordLen) {
    throw new Error(`Expected record must be ${IR_FLASH_MAP.recordLen} bytes`);
  }
  if (!readback4096 || readback4096.length !== IR_FLASH_MAP.sectorStride) {
    throw new Error(`Readback sector must be ${IR_FLASH_MAP.sectorStride} bytes`);
  }

  let recordMismatches = 0;
  let firstMismatchOffset: number | null = null;
  let expectedByte: number | null = null;
  let actualByte: number | null = null;
  for (let i = 0; i < IR_FLASH_MAP.recordLen; i++) {
    if (readback4096[i] !== expected2056[i]) {
      recordMismatches++;
      if (firstMismatchOffset === null) {
        firstMismatchOffset = i;
        expectedByte = expected2056[i];
        actualByte = readback4096[i];
      }
    }
  }

  let tailNonBlankBytes = 0;
  for (let i = IR_FLASH_MAP.recordLen; i < IR_FLASH_MAP.sectorStride; i++) {
    const b = readback4096[i];
    if (b !== 0xff && b !== 0x00) {
      tailNonBlankBytes++;
    }
  }

  return {
    ok: recordMismatches === 0 && tailNonBlankBytes === 0,
    recordMismatches,
    firstMismatchOffset,
    expectedByte,
    actualByte,
    tailNonBlankBytes,
    readbackCrc16Hex: toCrc16Hex(crc16CcittFalse(readback4096)),
  };
}

export function buildIrDumpManifest(
  report: IrFlashInspectionReport,
  sha256Hex: string
): string {
  return JSON.stringify(
    {
      tipo: 'orion-p3-ir-flash-inspection',
      somenteLeitura: true,
      escritaFlashBloqueada: true,
      sha256: sha256Hex,
      ...report,
    },
    null,
    2
  );
}
