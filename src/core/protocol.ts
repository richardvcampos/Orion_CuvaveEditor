import type {
  Cb2Header,
  Cb2Meter,
  Cb2Preset,
  CoreBlockId,
  DeviceInfo20,
  DriveModelId,
  FootswitchMap,
  OrionExtension,
} from '../types/cubebaby';

export const CB2_CTRL = {
  base: 0x80be00,
  headerLen: 32,
  tam: 304,
  fim: 0x80bf30,
  magic: 0x32504243, // "CBP2" LE
  versao: 0x00020000,
  globalFlags: 0x80be08,
  corte: 0x80be09,
  cmdOp: 0x80be0a,
  cmdArg: 0x80be0b,
  live: 0x80be20,
  banco: 0x80be60,
  presetTam: 64,
  meter: 0x80bf30,
  meterLen: 8,
} as const;

export const ESTADO = {
  base: 0x834660,
  baseRevA2: 0x834724,
  ini: 0x80cb00,
  fim: 0x80cc00,
  modo: 0x80cb13,
  preset: 0x80cb12,
  live: 0x80cb74,
  mestre: 0x80cb84,
} as const;

export const ESTADO_CANDIDATES = [ESTADO.base, ESTADO.baseRevA2] as const;

export const MASTER_CTRL = {
  addr: 0x80bf40,
  len: 16,
  magic: 0x4d563031, // "MV01"
  valorOff: 4,
  versaoOff: 8,
  max: 127,
} as const;

export const CB2_MOD_TIPOS = [
  'Flanger',
  'Tremolo / Auto-Pan',
  'Phaser',
  'Auto-Wah',
  'Filtro Varrido',
  'Chorus',
  'Dimension',
] as const;

export const CB2_LFO_FORMAS = ['Seno', 'Triângulo', 'Serra'] as const;
export const CB2_DLY_TIPOS = ['Digital', 'Analog', 'Tape'] as const;
export const CB2_DLY_FIGS = [
  { id: 0, nome: '1/4 (Semínima)', curto: '1/4', num: 60000 },
  { id: 1, nome: '1/8. (Pontuada)', curto: '1/8.', num: 45000 },
  { id: 2, nome: '1/8 (Colcheia)', curto: '1/8', num: 30000 },
  { id: 3, nome: '1/8T (Tercina)', curto: '1/8T', num: 20000 },
  { id: 4, nome: '1/16 (Semicolcheia)', curto: '1/16', num: 15000 },
] as const;
export const CB2_REV_TIPOS = ['Room', 'Hall', 'Plate', 'Spring', 'Cloud'] as const;

export const CB2_KNOB_MAPS = {
  tone: ['Bass', 'Middle', 'Treble', 'Master'],
  mod: ['Rate', 'Depth', 'Mix', 'Feedback'],
  reverb: ['Mix', 'Decay', 'Tone', 'Modulação'],
} as const;

export const AMP_MODELS = [
  { id: 0, name: 'US Gold 50 B', kind: 'Clean', ref: 'Bogner Shiva / US Gold 50 B (fábrica)', desc: 'Limpo cheio americano com corpo e brilho. Base 100% DSP original com Gain contínuo, EQ 3 bandas e Master.' },
  { id: 1, name: 'UK Gold Clean', kind: 'Clean', ref: 'Marshall (limpo britânico)', desc: 'Limpo britânico clássico, com médios presentes e brilho aberto para pedais.' },
  { id: 2, name: 'Cali-MK 3 Clean', kind: 'Clean', ref: 'Mesa/Boogie Mark III', desc: 'Limpo encorpado com médios firmes e agudos articulados.' },
  { id: 3, name: 'Power-Zone Dist', kind: 'Hi-Gain', ref: 'Koch Powertone', desc: 'Distorção encorpada com bastante sustain e compressão natural.' },
  { id: 4, name: 'Power-Zone Clean', kind: 'Clean', ref: 'Koch Powertone Clean', desc: 'Limpo cheio e quente, ótimo headroom para modulação e ambientação.' },
  { id: 5, name: 'US Gold 100 Clean', kind: 'Clean', ref: 'Friedman BE-100 Clean', desc: 'Limpo americano com bastante corpo nos graves e definição nos agudos.' },
  { id: 6, name: 'Cali JP A', kind: 'Hi-Gain', ref: 'Mesa/Boogie JP-2C (Canal A)', desc: 'Alto ganho com ataque rápido, graves controlados e médios focados.' },
  { id: 7, name: 'Cali JP B', kind: 'Hi-Gain', ref: 'Mesa/Boogie JP-2C (Canal B)', desc: 'Alto ganho, com graves firmes e médios focados. Ideal para bases pesadas e solos com sustain.' },
  { id: 8, name: 'Gas Station Clean', kind: 'Clean', ref: 'Diezel Hagen Clean', desc: 'Limpo definido e moderno, com graves firmes e agudos claros.' },
] as const;

export const CAB_SLOTS = [
  { slot: 0, name: 'Bypass (Sem Gabinete)', desc: 'Sinal direto do Amp sem filtragem de caixa.' },
  { slot: 1, name: 'IR 1 · 1x12 Open Tweed', desc: 'Caixa aberta 1x12 com médios abertos e brilho vintage.' },
  { slot: 2, name: 'IR 2 · 2x12 British Blue', desc: 'Combo 2x12 com médios-agudos presentes e recorte cristalino.' },
  { slot: 3, name: 'IR 3 · 2x12 US Blackface', desc: 'Gabinete limpo americano, graves suaves e agudos estalados.' },
  { slot: 4, name: 'IR 4 · 4x12 Modern V30', desc: 'Gabinete fechado 4x12 para rock/metal, médios agressivos e grave firme.' },
  { slot: 5, name: 'IR 5 · 4x12 Greenback 75', desc: '4x12 clássico britânico com médios quentes e topo macio.' },
  { slot: 6, name: 'IR 6 · 4x12 Cali Oversized', desc: '4x12 grande com sub-grave estendido para afinações baixas.' },
  { slot: 7, name: 'IR 7 · 1x12 Jazz Studio', desc: 'Resposta linear balanceada para limpos e violão/jazz.' },
  { slot: 8, name: 'IR 8 · 4x10 Bassman Open', desc: 'Quatro falantes de 10" com ataque rápido e clareza nos graves.' },
] as const;

export interface DriveModelSpec {
  id: DriveModelId;
  short: string;
  name: string;
  ref: string;
  kind: 'Overdrive' | 'Distortion' | 'Fuzz';
  desc: string;
  cpuUs: number;
}

export const DRIVE_MODELS: readonly DriveModelSpec[] = [
  {
    id: 'ts808',
    short: 'TS808',
    name: 'TS808 Tube Overdrive',
    ref: 'Ibanez TS808 (clipping simétrico + corte de graves ~720 Hz)',
    kind: 'Overdrive',
    desc: 'Overdrive verde clássico: enxuga o sub-grave e empurra médios cantantes para solos ou para saturar Amps hi-gain.',
    cpuUs: 55,
  },
  {
    id: 'sd1',
    short: 'SD-1',
    name: 'SD-1 Super Overdrive',
    ref: 'Boss SD-1 (diodos assimétricos)',
    kind: 'Overdrive',
    desc: 'Clipagem assimétrica rica em harmônicos pares, preservando a dinâmica da palhetada em bases crunch.',
    cpuUs: 55,
  },
  {
    id: 'ds1',
    short: 'DS-1',
    name: 'DS-1 Classic Distortion',
    ref: 'Boss DS-1 (ceifamento duro de silício)',
    kind: 'Distortion',
    desc: 'Distorção clássica rock dos anos 80/90 com ataque firme, médios levemente cavados e agudos cortantes.',
    cpuUs: 60,
  },
  {
    id: 'rat',
    short: 'RAT',
    name: 'Pro Rat Distortion',
    ref: 'ProCo Rat LM308 + Filter passivo',
    kind: 'Distortion',
    desc: 'Distorção encorpada e agressiva com filtro passa-baixas musical que suaviza agudos ásperos em altos ganhos.',
    cpuUs: 60,
  },
  {
    id: 'fuzz',
    short: 'MUFF',
    name: 'Big Fuzz Sustain',
    ref: 'Big Muff Pi (2 estágios em cascata)',
    kind: 'Fuzz',
    desc: 'Dois estágios de saturação pesada em série com sustain infinito e graves cheios para stoner, blues pesado e solos.',
    cpuUs: 75,
  },
] as const;

export function clampInt(v: number, mn: number, mx: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return mn;
  return Math.max(mn, Math.min(mx, Math.round(n)));
}

export function enc7(bytes: number[] | Uint8Array): number[] {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < bytes.length; i++) {
    acc |= (bytes[i] & 0xff) << bits;
    bits += 8;
    while (bits >= 7) {
      out.push(acc & 0x7f);
      acc >>>= 7;
      bits -= 7;
    }
  }
  if (bits > 0) out.push(acc & 0x7f);
  return out;
}

export function dec7(sevens: number[] | Uint8Array): number[] {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < sevens.length; i++) {
    acc |= (sevens[i] & 0x7f) << bits;
    bits += 7;
    if (bits >= 8) {
      out.push(acc & 0xff);
      acc >>>= 8;
      bits -= 8;
    }
  }
  return out;
}

export function sum8inv(bytes: number[] | Uint8Array): number {
  let s = 0;
  for (let i = 0; i < bytes.length; i++) {
    s = (s + (bytes[i] & 0xff)) & 0xff;
  }
  return (~s) & 0xff;
}

export function frame(type: number, content: number[]): number[] {
  const n = content.length;
  const payload = [
    0x00,
    0x59,
    type & 0xff,
    n & 0xff,
    (n >> 8) & 0xff,
    (n >> 16) & 0xff,
    ...content,
    sum8inv(content),
  ];
  return [0xf0, ...enc7(payload), 0xf7];
}

export function parseSysEx(msg: Uint8Array | number[]): { type: number; content: number[] } | null {
  if (!msg || msg.length < 4 || msg[0] !== 0xf0 || msg[msg.length - 1] !== 0xf7) return null;
  const p = dec7(Array.from(msg).slice(1, msg.length - 1));
  if (p.length < 7 || p[0] !== 0x00 || p[1] !== 0x59) return null;
  const n = p[3] | (p[4] << 8) | (p[5] << 16);
  if (p.length < 7 + n) return null;
  const content = p.slice(6, 6 + n);
  if (p[6 + n] !== sum8inv(content)) return null;
  return { type: p[2], content };
}

const le32 = (v: number): number[] => [
  v & 0xff,
  (v >>> 8) & 0xff,
  (v >>> 16) & 0xff,
  (v >>> 24) & 0xff,
];

export function identityRequest(): number[] {
  return frame(0x11, []);
}

export function statusRequest(): number[] {
  return frame(0x12, []);
}

export const USB_LOOPBACK_ADDR = 0x3000;
export const DEVICE_INFO_ADDR = 0x2100;
export const MEM5_LIVE_FLAG = 0x80000000;

export const CHIP_MODELS: Record<number, string> = {
  0x4f06: 'Cube Baby Guitar (WS102)',
  0x4fce: 'Cube Baby AC',
  0x76df: 'Cube Baby Bass',
  0x5032: 'Cube Baby Black/V2',
};

const SMALL_BLOCK_CHIPS = new Set([
  0x76df, 0x4f06, 0x272e, 0x5032, 0x4fce, 0x2792, 0x4e3e, 0x4ea2, 0x4f09, 0x272f, 0x4e3f,
]);
const MEDIUM_BLOCK_CHIPS = new Set([0x2733, 0x29e5, 0x2a49]);

export function getBlockSizeForChipId(chipId: number): number {
  if (SMALL_BLOCK_CHIPS.has(chipId)) return 128;
  if (MEDIUM_BLOCK_CHIPS.has(chipId)) return 512;
  return 1024;
}

export function decodeDeviceInfo20(bytes: number[]): DeviceInfo20 | null {
  if (!bytes || bytes.length < 20) return null;
  const u32 = (o: number) =>
    (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0;
  const version = u32(0);
  const chipId = u32(4);
  return {
    version,
    chipId,
    chipName: CHIP_MODELS[chipId] || `Modelo 0x${chipId.toString(16).toUpperCase()}`,
    blockSize: getBlockSizeForChipId(chipId),
    layoutA: u32(8),
    layoutB: u32(12),
    irBase: u32(16),
  };
}

export function deviceInfoReadRequest(): number[] {
  return readRequest(0, DEVICE_INFO_ADDR, 20);
}

export function usbLoopbackReadRequest(): number[] {
  return readRequest(0, USB_LOOPBACK_ADDR, 1);
}

// Escrita travada exclusivamente no byte 0x3000 do mem 0 (USB Loopback)
export function usbLoopbackWriteRequest(enabled: boolean): number[] {
  return frame(0x22, [0, ...le32(USB_LOOPBACK_ADDR), 1, 0, 0, enabled ? 1 : 0]);
}

export function readRequest(mem: number, addr: number, len: number): number[] {
  return frame(0x23, [
    mem & 0xff,
    ...le32(addr >>> 0),
    len & 0xff,
    (len >> 8) & 0xff,
    (len >> 16) & 0xff,
  ]);
}

// Travas estritas de segurança (espelhando protocolo.js):
// Somente leitura/escrita em áreas RAM CB2_CTRL, CB2_METER, MV01 e ESTADO.
// NUNCA emite 0x21 (apagar setor de flash) pelo navegador.
export function cb2RamReadLocked(addr: number, len: number, mem4Base: number = ESTADO.base): number[] {
  if (
    !(
      Number.isInteger(addr) &&
      Number.isInteger(len) &&
      len >= 1 &&
      len <= 112 &&
      addr >= CB2_CTRL.base &&
      addr + len <= CB2_CTRL.fim
    )
  ) {
    throw new Error('Leitura CB2 fora da faixa permitida (0x80BE00..0x80BF2F)');
  }
  return readRequest(4, (addr - mem4Base) >>> 0, len);
}

export function cb2RamWriteLocked(
  addr: number,
  bytes: number[],
  mem4Base: number = ESTADO.base
): number[] {
  const n = bytes.length;
  if (
    !(
      Number.isInteger(addr) &&
      n >= 1 &&
      n <= 64 &&
      addr >= CB2_CTRL.base &&
      addr + n <= CB2_CTRL.fim
    )
  ) {
    throw new Error('Escrita CB2 fora da faixa permitida (0x80BE00..0x80BF2F)');
  }
  return frame(0x22, [4, ...le32((addr - mem4Base) >>> 0), n & 0xff, 0, 0, ...bytes]);
}

export function cb2ReadHeaderRequest(mem4Base: number = ESTADO.base): number[] {
  return cb2RamReadLocked(CB2_CTRL.base, CB2_CTRL.headerLen, mem4Base);
}

export function cb2ReadMeterRequest(mem4Base: number = ESTADO.base): number[] {
  return readRequest(4, (CB2_CTRL.meter - mem4Base) >>> 0, CB2_CTRL.meterLen);
}

export function cb2ReadLiveRequest(mem4Base: number = ESTADO.base): number[] {
  return cb2RamReadLocked(CB2_CTRL.live, CB2_CTRL.presetTam, mem4Base);
}

export function cb2ReadBancoRequest(slot: number, mem4Base: number = ESTADO.base): number[] {
  if (!(Number.isInteger(slot) && slot >= 0 && slot <= 2)) throw new Error('Slot CB2 inválido');
  return cb2RamReadLocked(CB2_CTRL.banco + slot * CB2_CTRL.presetTam, CB2_CTRL.presetTam, mem4Base);
}

export function cb2WriteLiveRequest(bytes64: Uint8Array, mem4Base: number = ESTADO.base): number[] {
  if (bytes64.length !== 64) throw new Error('Live CB2 exige 64 bytes');
  return cb2RamWriteLocked(CB2_CTRL.live, Array.from(bytes64), mem4Base);
}

export function cb2WriteBancoRequest(
  slot: number,
  bytes64: Uint8Array,
  mem4Base: number = ESTADO.base
): number[] {
  if (!(Number.isInteger(slot) && slot >= 0 && slot <= 2)) throw new Error('Slot CB2 inválido');
  if (bytes64.length !== 64) throw new Error('Banco CB2 exige 64 bytes');
  return cb2RamWriteLocked(CB2_CTRL.banco + slot * CB2_CTRL.presetTam, Array.from(bytes64), mem4Base);
}

export function cb2WriteGlobalRequest(
  globalFlags: number,
  mem4Base: number = ESTADO.base
): number[] {
  if (!(Number.isInteger(globalFlags) && globalFlags >= 0 && globalFlags <= 255)) {
    throw new Error('globalFlags inválido');
  }
  return cb2RamWriteLocked(CB2_CTRL.globalFlags, [globalFlags & 0xff], mem4Base);
}

export function cb2SendCmdRequest(
  op: 1 | 2 | 3,
  arg = 0xff,
  mem4Base: number = ESTADO.base
): number[] {
  return cb2RamWriteLocked(CB2_CTRL.cmdOp, [op, arg & 0xff], mem4Base);
}

export function masterRamReadRequest(mem4Base: number = ESTADO.base): number[] {
  return readRequest(4, (MASTER_CTRL.addr - mem4Base) >>> 0, MASTER_CTRL.len);
}

export function masterRamWriteRequest(valor: number, mem4Base: number = ESTADO.base): number[] {
  if (!(Number.isInteger(valor) && valor >= 0 && valor <= MASTER_CTRL.max)) {
    throw new Error('Master MV01 fora do limite (0..127)');
  }
  return frame(0x22, [
    4,
    ...le32((MASTER_CTRL.addr + MASTER_CTRL.valorOff - mem4Base) >>> 0),
    1,
    0,
    0,
    valor,
  ]);
}

export function estadoReadRequest(mem4Base: number = ESTADO.base): number[] {
  return readRequest(4, (ESTADO.ini - mem4Base) >>> 0, 112);
}

export function cb2SanitizeOrder(
  ordem: number[] | readonly number[]
): [CoreBlockId, CoreBlockId, CoreBlockId, CoreBlockId, CoreBlockId] {
  if (!Array.isArray(ordem) || ordem.length !== 5) return [0, 1, 2, 3, 4];
  const visto = new Set<number>();
  const out: CoreBlockId[] = [];
  for (let i = 0; i < 5; i++) {
    const b = ordem[i];
    if (!Number.isInteger(b) || b < 0 || b >= 5 || visto.has(b)) return [0, 1, 2, 3, 4];
    visto.add(b);
    out.push(b as CoreBlockId);
  }
  return out as [CoreBlockId, CoreBlockId, CoreBlockId, CoreBlockId, CoreBlockId];
}

export function cb2DefaultPreset(slot: number): Cb2Preset {
  const AMP_PAD = [7, 4, 1];
  const CAB_PAD = [4, 5, 2];
  const VOL_PAD = [0x41, 0x46, 0x6f];
  const s = Number.isInteger(slot) && slot >= 0 && slot <= 2 ? slot : 0;
  return {
    ordem: [0, 1, 2, 3, 4],
    ativos: 0x1f,
    ampType: AMP_PAD[s],
    ampGain: s === 1 ? 30 : 75,
    ampBass: 50,
    ampMid: 50,
    ampTreble: 50,
    ampMaster: 50,
    ampFlags: 1,
    ampToneFab: 7,
    ampKnobMap: 2,
    cabSlot: CAB_PAD[s],
    modTipo: 5, // Chorus
    modFlags: 1, // Estereo
    modLfoForma: 0,
    modRate: 35,
    modDepth: 50,
    modMix: 60,
    modFb: 15,
    modFmin: 25,
    modFmax: 75,
    modKnobMap: 0,
    revKnobMap: 0,
    presetVol: VOL_PAD[s],
    dlyTimeMs: 255,
    dlyBpm: 120,
    dlyTipo: 0,
    dlyFlags: 1, // Ping-Pong
    dlyFigura: 1,
    dlyFb: 40,
    dlyMix: 25,
    dlyModRate: 30,
    dlyModDepth: 0,
    revTipo: 2, // Plate
    revFlags: 1, // Estereo
    revDecay: 55,
    revMix: 30,
    revTone: 65,
    revMod: 35,
    nome: 'Preset ' + 'ABC'[s],
  };
}

export function toggleCb2CoreBlock(prev: Cb2Preset, blk: CoreBlockId): Cb2Preset {
  const bit = 1 << blk;
  const turningOn = (prev.ativos & bit) === 0;
  if (blk === 1 && prev.cabSlot === 0) {
    return { ...prev, ativos: prev.ativos | 2, cabSlot: 4 };
  }
  if (blk === 3 && turningOn) {
    return {
      ...prev,
      ativos: prev.ativos | 8,
      dlyMix: prev.dlyMix <= 0 ? 25 : prev.dlyMix,
      dlyFb: prev.dlyFb <= 0 ? 35 : prev.dlyFb,
    };
  }
  if (blk === 4 && turningOn) {
    return {
      ...prev,
      ativos: prev.ativos | 16,
      revMix: prev.revMix <= 0 ? 33 : prev.revMix,
    };
  }
  return { ...prev, ativos: prev.ativos ^ bit };
}

export function defaultFootswitchMap(): FootswitchMap {
  return {
    presetMode: {
      A: { tap: 'preset_a', hold: 'toggle_boost' },
      B: { tap: 'preset_b', hold: 'tap_tempo' },
      C: { tap: 'preset_c', hold: 'tuner' },
    },
    liveMode: {
      A: { tap: 'toggle_mod', hold: 'toggle_boost' },
      B: { tap: 'toggle_delay', hold: 'tap_tempo' },
      C: { tap: 'toggle_reverb', hold: 'toggle_live_preset' },
    },
    holdThresholdMs: 500,
  };
}

export function defaultOrionExtension(slot = 0): OrionExtension {
  return {
    inputTrimDb: -3,
    adcCodecGain: 75,
    pickupProfile: 'humbucker',
    gateOn: true,
    gateThresholdDb: -54,
    compOn: slot === 1,
    compAmount: 42,
    compLevelDb: 1,
    boostOn: false,
    boostDb: 5,
    octOn: false,
    octSubMix: 45,
    octDryMix: 85,
    driveOn: false,
    driveModel: 'ts808',
    driveGain: 55,
    driveTone: 55,
    driveLevel: 65,
    delayWide: true,
    footswitches: defaultFootswitchMap(),
  };
}

export function encodeCb2Preset(p: Cb2Preset): Uint8Array {
  const b = new Uint8Array(64);
  const ord = cb2SanitizeOrder(p.ordem);
  for (let i = 0; i < 5; i++) b[i] = ord[i];
  b[5] = clampInt(p.ativos, 0, 31);
  b[6] = clampInt(p.ampType, 0, 8);
  b[7] = clampInt(p.ampGain, 0, 100);
  b[8] = clampInt(p.ampBass, 0, 100);
  b[9] = clampInt(p.ampMid, 0, 100);
  b[10] = clampInt(p.ampTreble, 0, 100);
  b[11] = clampInt(p.ampMaster, 0, 100);
  b[12] = (p.ampFlags ? 1 : 0) & 0xff;
  b[13] = clampInt(p.ampToneFab, 0, 15);
  b[14] = clampInt(p.ampKnobMap, 0, 3);
  b[15] = clampInt(p.cabSlot, 0, 8);
  b[16] = clampInt(p.modTipo, 0, 6);
  b[17] = clampInt(p.modFlags, 0, 0x3f);
  b[18] = clampInt(p.modRate, 0, 100);
  b[19] = clampInt(p.modDepth, 0, 100);
  b[20] = clampInt(p.modMix, 0, 100);
  b[21] = clampInt(p.modFb, 0, 100);
  b[22] = clampInt(p.modFmin, 0, 100);
  b[23] = clampInt(p.modFmax, 0, 100);
  b[24] = clampInt(p.modKnobMap, 0, 3);
  b[25] = clampInt(p.revKnobMap, 0, 3);
  b[26] = clampInt(p.presetVol, 0, 127);
  b[27] = clampInt(p.modLfoForma, 0, 100);
  const ms = clampInt(p.dlyTimeMs, 20, 511);
  const bpm = clampInt(p.dlyBpm, 40, 240);
  b[28] = ms & 0xff;
  b[29] = (ms >> 8) & 0xff;
  b[30] = bpm & 0xff;
  b[31] = (bpm >> 8) & 0xff;
  b[32] = clampInt(p.dlyTipo, 0, 2);
  b[33] = clampInt(p.dlyFlags, 0, 3);
  b[34] = clampInt(p.dlyFigura, 0, 4);
  b[35] = clampInt(p.dlyFb, 0, 100);
  b[36] = clampInt(p.dlyMix, 0, 100);
  b[37] = clampInt(p.dlyModRate, 0, 100);
  b[38] = clampInt(p.dlyModDepth, 0, 100);
  b[39] = 0;
  b[40] = clampInt(p.revTipo, 0, 4);
  b[41] = p.revFlags ? 1 : 0;
  b[42] = clampInt(p.revDecay, 0, 100);
  b[43] = clampInt(p.revMix, 0, 100);
  b[44] = clampInt(p.revTone, 0, 100);
  b[45] = clampInt(p.revMod, 0, 100);
  const nome = String(p.nome || '').slice(0, 15);
  for (let i = 0; i < nome.length && i < 15; i++) {
    b[48 + i] = nome.charCodeAt(i) & 0x7f;
  }
  return b;
}

export function decodeCb2Preset(bytes: Uint8Array | number[]): Cb2Preset {
  if (!bytes || bytes.length < 64) throw new Error('Preset CB2 deve ter 64 bytes');
  let nome = '';
  for (let i = 48; i < 64 && bytes[i] !== 0; i++) {
    nome += String.fromCharCode(bytes[i]);
  }
  return {
    ordem: cb2SanitizeOrder([bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]]),
    ativos: bytes[5] & 0x1f,
    ampType: Math.min(8, bytes[6]),
    ampGain: Math.min(100, bytes[7]),
    ampBass: Math.min(100, bytes[8]),
    ampMid: Math.min(100, bytes[9]),
    ampTreble: Math.min(100, bytes[10]),
    ampMaster: Math.min(100, bytes[11]),
    ampFlags: bytes[12] & 1,
    ampToneFab: Math.min(15, bytes[13]),
    ampKnobMap: Math.min(3, bytes[14]),
    cabSlot: Math.min(8, bytes[15]),
    modTipo: Math.min(6, bytes[16]) as Cb2Preset['modTipo'],
    modFlags: bytes[17] & 0x3f,
    modRate: Math.min(100, bytes[18]),
    modDepth: Math.min(100, bytes[19]),
    modMix: Math.min(100, bytes[20]),
    modFb: Math.min(100, bytes[21]),
    modFmin: Math.min(100, bytes[22]),
    modFmax: Math.min(100, bytes[23]),
    modKnobMap: Math.min(3, bytes[24]),
    revKnobMap: Math.min(3, bytes[25]),
    presetVol: Math.min(127, bytes[26]),
    modLfoForma: Math.min(100, bytes[27]),
    dlyTimeMs: clampInt(bytes[28] | (bytes[29] << 8), 20, 511),
    dlyBpm: clampInt(bytes[30] | (bytes[31] << 8), 40, 240),
    dlyTipo: Math.min(2, bytes[32]) as Cb2Preset['dlyTipo'],
    dlyFlags: bytes[33] & 3,
    dlyFigura: Math.min(4, bytes[34]),
    dlyFb: Math.min(100, bytes[35]),
    dlyMix: Math.min(100, bytes[36]),
    dlyModRate: Math.min(100, bytes[37]),
    dlyModDepth: Math.min(100, bytes[38]),
    revTipo: Math.min(4, bytes[40]) as Cb2Preset['revTipo'],
    revFlags: bytes[41] & 1,
    revDecay: Math.min(100, bytes[42]),
    revMix: Math.min(100, bytes[43]),
    revTone: Math.min(100, bytes[44]),
    revMod: Math.min(100, bytes[45]),
    nome,
  };
}

export function cb2DelayEffectiveMs(p: Cb2Preset) {
  let brutoMs = clampInt(p.dlyTimeMs, 20, 511);
  if (p.dlyFlags & 2) {
    const bpm = clampInt(p.dlyBpm, 40, 240);
    const fig = CB2_DLY_FIGS[clampInt(p.dlyFigura, 0, 4)];
    brutoMs = Math.floor((fig.num + (bpm >> 1)) / bpm);
  }
  const pingPong = !!(p.dlyFlags & 1);
  const tetoSamp = pingPong ? 6120 : 12264; // 255 ms PP / 511 ms Mono a 24 kHz
  const tetoMs = pingPong ? 255 : 511;
  const sampBruto = brutoMs * 24;
  const amostras = Math.max(24, Math.min(tetoSamp, sampBruto));
  return {
    amostras,
    ms: Math.round((amostras / 24) * 10) / 10,
    brutoMs,
    tetoSamp,
    tetoMs,
    capado: sampBruto > tetoSamp,
  };
}

export function cb2MinimaxSplit(p: Cb2Preset) {
  const PESO = [57, 42, 10, 14, 18]; // pesos relativos de AMP, IR, MOD, DLY, REV
  const ord = cb2SanitizeOrder(p.ordem);
  const ativos = p.ativos ?? 0x1f;
  let posAmp = -1;
  let posIr = -1;
  const w = ord.map((b, i) => {
    if (b === 0) posAmp = i;
    if (b === 1) posIr = i;
    return ativos & (1 << b) ? PESO[b] : 0;
  });
  let lo = 1;
  let hi = 4;
  if (posAmp >= 0 && posIr >= 0) {
    if (posAmp < posIr) {
      lo = posAmp + 1;
      hi = posIr;
    } else {
      lo = posIr + 1;
      hi = posAmp;
    }
  }
  let melhorPico = 0xffff;
  let corte = lo;
  let n0Peso = 0;
  let n1Peso = 0;
  for (let c = lo; c <= hi; c++) {
    let s0 = 0;
    let s1 = 0;
    for (let i = 0; i < 5; i++) {
      if (i < c) s0 += w[i];
      else s1 += w[i];
    }
    const pico = Math.max(s0, s1);
    if (pico < melhorPico) {
      melhorPico = pico;
      corte = c;
      n0Peso = s0;
      n1Peso = s1;
    }
  }
  return {
    corte,
    n0Peso,
    n1Peso,
    blocksN0: ord.slice(0, corte),
    blocksN1: ord.slice(corte),
  };
}

export function cb2HasStereoBeforeMono(p: Cb2Preset) {
  const ord = cb2SanitizeOrder(p.ordem);
  const ativos = p.ativos ?? 0x1f;
  const ampAtivo = !!(ativos & 1);
  const irAtivo = !!(ativos & 2) && p.cabSlot > 0;
  let ultMonoIdx = -1;
  let ultMonoNome = '';
  for (let i = 0; i < 5; i++) {
    if (ord[i] === 0 && ampAtivo) {
      ultMonoIdx = i;
      ultMonoNome = 'Amp';
    }
    if (ord[i] === 1 && irAtivo) {
      ultMonoIdx = i;
      ultMonoNome = ultMonoNome ? 'Amp/IR' : 'IR';
    }
  }
  if (ultMonoIdx < 0) return { aviso: false, blocos: [] as string[], destinoMono: '' };
  const blocos: string[] = [];
  for (let i = 0; i < ultMonoIdx; i++) {
    const b = ord[i];
    if (!(ativos & (1 << b))) continue;
    if (b === 2 && p.modFlags & 1) blocos.push('Modulação');
    if (b === 3 && p.dlyFlags & 1) blocos.push('Delay');
    if (b === 4 && p.revFlags & 1) blocos.push('Reverb');
  }
  return { aviso: blocos.length > 0, blocos, destinoMono: ultMonoNome };
}

export function decodeCb2Header(bytes: number[]): Cb2Header {
  if (!bytes || bytes.length < CB2_CTRL.headerLen) {
    return {
      suportado: false,
      magic: 0,
      versao: 0,
      globalFlags: 0,
      saidaMono: false,
      corte: 0,
      cmdOp: 0,
      cmdArg: 0,
      cmdStatus: 0,
      flashOk: false,
      flashIdx: 0,
      liveDirty: 0,
      seq: 0,
      cpuN0Us: 0,
      cpuN1Us: 0,
      origSaveCnt: 0,
      flashSeq: 0,
    };
  }
  const u32 = (o: number) =>
    (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0;
  const u16 = (o: number) => (bytes[o] | (bytes[o + 1] << 8)) >>> 0;
  const magic = u32(0);
  const versao = u32(4);
  return {
    suportado: magic === CB2_CTRL.magic,
    magic,
    versao,
    globalFlags: bytes[8] & 0xff,
    saidaMono: !!(bytes[8] & 1),
    corte: bytes[9] & 0xff,
    cmdOp: bytes[10] & 0xff,
    cmdArg: bytes[11] & 0xff,
    cmdStatus: bytes[12] & 0xff,
    flashOk: !!bytes[13],
    flashIdx: bytes[14] & 0xff,
    liveDirty: bytes[15] & 0xff,
    seq: u32(16),
    cpuN0Us: u16(20),
    cpuN1Us: u16(22),
    origSaveCnt: u32(24),
    flashSeq: u32(28),
  };
}

export function decodeCb2Meter(bytes: number[]): Cb2Meter | null {
  if (!bytes || bytes.length < CB2_CTRL.meterLen) return null;
  return {
    inPeak: bytes[0] / 255,
    outL: bytes[1] / 255,
    outR: bytes[2] / 255,
    inClip: bytes[0] >= 250,
    outLClip: bytes[1] >= 250,
    outRClip: bytes[2] >= 250,
    corte: bytes[3] & 0xff,
    cpuN0Us: (bytes[4] | (bytes[5] << 8)) >>> 0,
    cpuN1Us: (bytes[6] | (bytes[7] << 8)) >>> 0,
  };
}

export function decodeMasterCtrl(bytes: number[]) {
  if (!bytes || bytes.length < MASTER_CTRL.len) {
    return { suportado: false, magic: 0, valor: MASTER_CTRL.max, flags: 0, versao: 0, atualQ16: 65536 };
  }
  const u32 = (o: number) =>
    (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0;
  const magic = u32(0);
  const rawValor = bytes[MASTER_CTRL.valorOff] & 0xff;
  const clamped = rawValor > MASTER_CTRL.max ? MASTER_CTRL.max : rawValor;
  const suportado = magic === MASTER_CTRL.magic;
  return {
    suportado,
    magic,
    valor: suportado ? clamped : MASTER_CTRL.max,
    flags: bytes[5] & 0xff,
    versao: u32(MASTER_CTRL.versaoOff),
    atualQ16: u32(12),
  };
}

export function formatHex(bytes: Uint8Array | number[]): string {
  return Array.from(bytes, (b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase()).join(' ');
}

// ---------- Backup Somente-Leitura da Flash & Detector de Variante ----------
export const FLASH_BACKUP = {
  chunk: 112,
  cpuBase: 0xc00000,
  totalLen: 0x7b218, // 504.344 B (0xC00000..0xC7B217 = .up sem cabecalho 0x100)
  dataStart: 0x60000, // 9 Amps (0x60000..0x68FFF) + 8 IRs (0x69000..0x70FFF) + Presets (0x72000)
  dataLen: 0x13000, // 77.824 B (0x60000..0x72FFF)
  crcVarianteA: 0xacde,
  crcVarianteB: 0xc873,
  crcVarianteC: 0x97d1,
} as const;

export function crc16CcittFalse(bytes: Uint8Array | number[]): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= (bytes[i] & 0xff) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc >>> 0;
}

// Leitura somente-leitura via mem 4 na faixa da Flash mapeada pela CPU (0xC00000..0xC7FFFF)
export function flashReadMem4Request(
  cpuAddr: number,
  len: number,
  mem4Base: number = ESTADO.base
): number[] {
  if (
    !(
      Number.isInteger(cpuAddr) &&
      Number.isInteger(len) &&
      len >= 1 &&
      len <= FLASH_BACKUP.chunk &&
      cpuAddr >= FLASH_BACKUP.cpuBase &&
      cpuAddr + len <= FLASH_BACKUP.cpuBase + 0x80000
    )
  ) {
    throw new Error('Leitura de Flash mem 4 fora da faixa permitida (0xC00000..0xC7FFFF)');
  }
  return readRequest(4, (cpuAddr - mem4Base) >>> 0, len);
}

// Leitura somente-leitura via mem 0 na faixa de dados/presets (>= 0x60000)
export function flashDataReadMem0Request(flashAddr: number, len: number): number[] {
  if (
    !(
      Number.isInteger(flashAddr) &&
      Number.isInteger(len) &&
      len >= 1 &&
      len <= FLASH_BACKUP.chunk &&
      flashAddr >= FLASH_BACKUP.dataStart &&
      flashAddr + len <= FLASH_BACKUP.totalLen
    )
  ) {
    throw new Error('Leitura mem 0 fora da faixa de dados (0x60000..0x7B217)');
  }
  return readRequest(0, flashAddr >>> 0, len);
}

// Portão 4 (autorizado em 2026-12-27): builders e validadores estritos
// EXCLUSIVAMENTE para 1 setor de IR por vez em mem 0 (0x69000..0x70FFF).
// O opcode 0x24 e qualquer endereço fora de 0x69000..0x70FFF permanecem bloqueados.
export const IR_FLASH_GUARD = {
  baseAddr: 0x69000,
  slotCount: 8,
  sectorStride: 0x1000,
  recordLen: 2056,
  endExclusive: 0x71000,
  maxWriteChunk: 64,
} as const;

export function irFlashEraseSectorRequest(slot: number): number[] {
  if (!Number.isInteger(slot) || slot < 1 || slot > IR_FLASH_GUARD.slotCount) {
    throw new Error(`Slot de IR inválido para erase (${slot}): esperado 1..8`);
  }
  const addr = IR_FLASH_GUARD.baseAddr + (slot - 1) * IR_FLASH_GUARD.sectorStride;
  return frame(0x21, [
    0,
    ...le32(addr),
    IR_FLASH_GUARD.sectorStride & 0xff,
    (IR_FLASH_GUARD.sectorStride >> 8) & 0xff,
    (IR_FLASH_GUARD.sectorStride >> 16) & 0xff,
  ]);
}

export function irFlashWriteChunkRequest(
  slot: number,
  localOffset: number,
  chunk: Uint8Array | number[]
): number[] {
  if (!Number.isInteger(slot) || slot < 1 || slot > IR_FLASH_GUARD.slotCount) {
    throw new Error(`Slot de IR inválido para escrita (${slot}): esperado 1..8`);
  }
  const len = chunk?.length ?? 0;
  if (
    !Number.isInteger(localOffset) ||
    localOffset < 0 ||
    len < 1 ||
    len > IR_FLASH_GUARD.maxWriteChunk ||
    localOffset + len > IR_FLASH_GUARD.recordLen
  ) {
    throw new Error(
      `Chunk de IR fora dos limites seguros (offset=${localOffset}, len=${len}, max=${IR_FLASH_GUARD.recordLen})`
    );
  }
  const addr = IR_FLASH_GUARD.baseAddr + (slot - 1) * IR_FLASH_GUARD.sectorStride + localOffset;
  return frame(0x22, [
    0,
    ...le32(addr),
    len & 0xff,
    0,
    0,
    ...Array.from(chunk, (b) => b & 0xff),
  ]);
}

export function isWhitelistedIrFlashEraseFrame(bytes: number[]): boolean {
  const parsed = parseSysEx(bytes);
  if (!parsed || parsed.type !== 0x21 || parsed.content.length !== 8) return false;
  const c = parsed.content;
  const mem = c[0] & 0xff;
  const addr = (c[1] | (c[2] << 8) | (c[3] << 16) | (c[4] << 24)) >>> 0;
  const len = (c[5] | (c[6] << 8) | (c[7] << 16)) >>> 0;
  return (
    mem === 0 &&
    addr >= IR_FLASH_GUARD.baseAddr &&
    addr + IR_FLASH_GUARD.sectorStride <= IR_FLASH_GUARD.endExclusive &&
    (addr - IR_FLASH_GUARD.baseAddr) % IR_FLASH_GUARD.sectorStride === 0 &&
    len === IR_FLASH_GUARD.sectorStride
  );
}

export function isWhitelistedIrFlashWriteFrame(bytes: number[]): boolean {
  const parsed = parseSysEx(bytes);
  if (!parsed || parsed.type !== 0x22 || parsed.content.length < 9) return false;
  const c = parsed.content;
  const mem = c[0] & 0xff;
  const addr = (c[1] | (c[2] << 8) | (c[3] << 16) | (c[4] << 24)) >>> 0;
  const len = (c[5] | (c[6] << 8) | (c[7] << 16)) >>> 0;
  if (mem !== 0 || len < 1 || len > IR_FLASH_GUARD.maxWriteChunk) return false;
  if (c.length !== 8 + len) return false;
  if (addr < IR_FLASH_GUARD.baseAddr || addr >= IR_FLASH_GUARD.endExclusive) return false;
  const localOff = (addr - IR_FLASH_GUARD.baseAddr) % IR_FLASH_GUARD.sectorStride;
  return localOff + len <= IR_FLASH_GUARD.recordLen;
}

// Leitura somente-leitura dos 3 presets de fabrica atuais na RAM (mem 5 @ 0x80CBB8, 48 B)
export function presetBankReadMem5Request(): number[] {
  return readRequest(5, 0, 48);
}

export interface VariantProbeInput {
  vec700: number[];
  hooksN13N17: number[];
  hookSaida: number[];
  patchArea: number[];
  headerCbp2: number[];
  presetsMem5?: number[];
  mem4Base?: number;
}

export interface VariantProbeReport {
  variant: 'A_FACTORY' | 'A_PATCHED' | 'OTHER_REVISION';
  title: string;
  compatibleWithWs102A: boolean;
  vec700Match: boolean;
  hooksState: 'factory' | 'patched' | 'other';
  patchAreaZero: boolean;
  cbp2Active: boolean;
  mem4BaseHex?: string;
  hooksHex: string;
  summary: string;
  diagnostics?: string[];
}

const EXPECTED_VEC700_A = [
  0x70, 0x47, 0x00, 0xbf, 0x78, 0x01, 0x80, 0x00, 0x60, 0x15, 0x80, 0x00, 0x84, 0x01, 0x80, 0x00,
];

const u32le = (b: number[], off: number): number =>
  (b[off] | (b[off + 1] << 8) | (b[off + 2] << 16) | (b[off + 3] << 24)) >>> 0;

export function analyzeVariantProbe(input: VariantProbeInput): VariantProbeReport {
  const vec700Match =
    input.vec700.length >= 16 && EXPECTED_VEC700_A.every((v, i) => input.vec700[i] === v);

  const no13 = input.hooksN13N17.length >= 8 ? u32le(input.hooksN13N17, 0) : 0;
  const no17 = input.hooksN13N17.length >= 8 ? u32le(input.hooksN13N17, 4) : 0;
  const saida = input.hookSaida.length >= 4 ? u32le(input.hookSaida, 0) : 0;

  const isFactoryHooks = no13 === 0x00809e71 && no17 === 0x00809e81 && saida === 0x00809ce1;
  const isPatchedHooks =
    no13 >= 0x00c50000 &&
    no13 < 0x00c5f000 &&
    no17 >= 0x00c50000 &&
    no17 < 0x00c5f000 &&
    saida >= 0x00c50000 &&
    saida < 0x00c5f000;

  const patchAreaZero = input.patchArea.length >= 32 && input.patchArea.every((b) => b === 0);
  const cbp2Header = decodeCb2Header(input.headerCbp2);
  const usedMem4Base = input.mem4Base ?? ESTADO.base;
  const mem4BaseHex = `0x${usedMem4Base.toString(16).toUpperCase()}`;
  const shiftedBase = usedMem4Base !== ESTADO.base;

  const hooksHex = `no13=0x${no13.toString(16).padStart(8, '0').toUpperCase()} · no17=0x${no17
    .toString(16)
    .padStart(8, '0')
    .toUpperCase()} · saida=0x${saida.toString(16).padStart(8, '0').toUpperCase()} · mem4=${mem4BaseHex}`;

  if (vec700Match && isFactoryHooks && patchAreaZero) {
    return {
      variant: 'A_FACTORY',
      title: shiftedBase
        ? `Variante A Confirmada (Base mem 4 = ${mem4BaseHex} · +0x${(
            usedMem4Base - ESTADO.base
          )
            .toString(16)
            .toUpperCase()})`
        : 'Variante A (Fábrica Original WS102 Confirmada)',
      compatibleWithWs102A: true,
      vec700Match: true,
      hooksState: 'factory',
      patchAreaZero: true,
      cbp2Active: cbp2Header.suportado,
      mem4BaseHex,
      hooksHex,
      summary: shiftedBase
        ? `Assinatura 0xC00700, hooks originais (0xC4995C / 0xC46380) e área livre 0xC50000 (61 KB zerados) idênticos ao WS102 Variante A! Diferença detectada: este firmware usa ${mem4BaseHex} (+0x${(
            usedMem4Base - ESTADO.base
          )
            .toString(16)
            .toUpperCase()}) como base RAM do mem 4 (em vez de 0x834660) — calibrado automaticamente nas leituras.`
        : 'Assinatura em 0xC00700 idêntica ao cubebaby_A_20220706, hooks originais intactos e 0xC50000 zerada. Placa compatível com a arquitetura Plus 2.0 / ORION.',
    };
  }

  if (vec700Match && (isPatchedHooks || !patchAreaZero)) {
    return {
      variant: 'A_PATCHED',
      title: `Variante A com Patch em 0xC50000 (Base mem 4 = ${mem4BaseHex})`,
      compatibleWithWs102A: true,
      vec700Match: true,
      hooksState: isPatchedHooks ? 'patched' : isFactoryHooks ? 'factory' : 'other',
      patchAreaZero,
      cbp2Active: cbp2Header.suportado,
      mem4BaseHex,
      hooksHex,
      summary: cbp2Header.suportado
        ? 'Placa Variante A com firmware CBP2 ativo na RAM e área 0xC50000 ocupada.'
        : 'Placa Variante A com dados/código em 0xC50000, porém cabeçalho CBP2 não detectado em 0x80BE00.',
    };
  }

  return {
    variant: 'OTHER_REVISION',
    title: 'Variante Diferente / Revisão Não-A (B, C ou Lote Novo)',
    compatibleWithWs102A: false,
    vec700Match,
    hooksState: isFactoryHooks ? 'factory' : isPatchedHooks ? 'patched' : 'other',
    patchAreaZero,
    cbp2Active: cbp2Header.suportado,
    mem4BaseHex,
    hooksHex,
    summary:
      'Os bytes de código/hooks em 0xC00700 ou 0xC4995C diferem do .up A de referência. NÃO grave patches compilados para a Variante A sem antes analisar o dump completo.',
  };
}

// ---------- Decodificador Exato dos 3 Presets de Fabrica (mem 5 · 3 x 16 B) ----------
export function parseHexBytes(hexStr: string): number[] {
  const clean = hexStr.replace(/0x/gi, '').replace(/[^0-9a-fA-F]/g, '');
  const out: number[] = [];
  for (let i = 0; i + 1 < clean.length; i += 2) {
    out.push(parseInt(clean.slice(i, i + 2), 16) & 0xff);
  }
  return out;
}

export function decodeFactory16Preset(bytes16: number[], slot: 0 | 1 | 2): Cb2Preset {
  if (!bytes16 || bytes16.length < 13) {
    throw new Error('Preset de fábrica mem 5 deve ter ao menos 13 bytes');
  }
  const base = cb2DefaultPreset(slot);
  const ampType = clampInt(bytes16[0] ?? 0, 0, 8);
  const rawGainStep = clampInt(bytes16[1] ?? 0, 0, 7);
  const ampGain = clampInt((rawGainStep / 7) * 100, 0, 100);
  const ampToneFab = clampInt(bytes16[2] ?? 7, 0, 15);
  const rawRevStep = clampInt(bytes16[3] ?? 0, 0, 9);
  const revMix = clampInt((rawRevStep / 9) * 100, 0, 100);
  const dlyFb = clampInt((Math.min(127, bytes16[4] ?? 0) / 127) * 100, 0, 100);
  const presetVol = clampInt(bytes16[5] ?? 70, 0, 127);
  const rawDlyTimeStep = clampInt(bytes16[6] ?? 0, 0, 31);
  // Formula exata do firmware (0x00C0BCD6..0x00C0BCE4): 2400 + step*450 amostras @ 48 kHz = 50..340.6 ms
  const dlyTimeMs = clampInt((2400 + rawDlyTimeStep * 450) / 48, 20, 511);
  const dlyMix = clampInt((Math.min(127, bytes16[7] ?? 0) / 117) * 100, 0, 100);

  const modByte = bytes16[8] ?? 7;
  let modActive = false;
  let modTipo: Cb2Preset['modTipo'] = 5;
  let modRate = 35;
  let modDepth = 50;
  let modMix = 50;
  if (modByte <= 6) {
    // 0x00C0BD22..0x00C0BD6A: 0..6 = Chorus (6 - byte[8] indexa 0xC4878C)
    modActive = true;
    modTipo = 5;
    const t = (6 - modByte) / 6;
    modRate = clampInt(20 + t * 65, 0, 100);
    modDepth = clampInt(35 + t * 50, 0, 100);
    modMix = 55;
  } else if (modByte >= 9) {
    // 0x00C0BD26 / 0x00C0BDF2: >= 9 = Phaser (0x834D61 = 5)
    modActive = true;
    modTipo = 2;
    const t = Math.min(6, modByte - 9) / 6;
    modRate = clampInt(20 + t * 65, 0, 100);
    modDepth = 65;
    modMix = 60;
  }

  const cabSlot = clampInt(bytes16[9] ?? 0, 0, 8);
  const cabRevEnabled = (bytes16[10] ?? 1) !== 0;
  const modDlyEnabled = (bytes16[11] ?? 1) !== 0;
  const ampEnabled = (bytes16[12] ?? 1) !== 0;

  const ativos =
    (ampEnabled ? 1 : 0) |
    (cabRevEnabled && cabSlot > 0 ? 2 : 0) |
    (modDlyEnabled && modActive ? 4 : 0) |
    (modDlyEnabled && dlyMix > 0 ? 8 : 0) |
    (cabRevEnabled && rawRevStep > 0 ? 16 : 0);

  return {
    ...base,
    ordem: [0, 1, 2, 3, 4],
    ativos,
    ampType,
    ampGain,
    ampFlags: 0, // Usa tabela Tone de fábrica (0xC488C0)
    ampToneFab,
    ampBass: 50,
    ampMid: 50,
    ampTreble: clampInt(30 + (ampToneFab / 15) * 40, 0, 100),
    ampMaster: 50,
    cabSlot,
    modTipo,
    modFlags: 1,
    modRate,
    modDepth,
    modMix,
    dlyTimeMs,
    dlyTipo: 0,
    dlyFlags: 0, // Delay original da fábrica é mono
    dlyFb,
    dlyMix,
    revTipo: 2,
    revFlags: 1,
    revDecay: 50,
    revMix,
    revTone: 65,
    presetVol,
    nome: `Pedal ${'ABC'[slot]} (Fáb)`,
  };
}

export function decodeFactory16Bank(bytes48: number[]): [Cb2Preset, Cb2Preset, Cb2Preset] {
  if (!bytes48 || bytes48.length < 48) {
    throw new Error('Banco mem 5 exige 48 bytes (3 x 16 B)');
  }
  return [
    decodeFactory16Preset(bytes48.slice(0, 16), 0),
    decodeFactory16Preset(bytes48.slice(16, 32), 1),
    decodeFactory16Preset(bytes48.slice(32, 48), 2),
  ];
}

export interface ImportedBankData {
  presets: [Cb2Preset, Cb2Preset, Cb2Preset];
  orion?: OrionExtension;
  masterGlobal?: number;
  saidaMono?: boolean;
  sourceLabel: string;
}

export function parseBankImportJson(jsonText: string): ImportedBankData {
  const parsed = JSON.parse(jsonText) as {
    presets?: Cb2Preset[];
    orion?: OrionExtension;
    masterGlobal?: number;
    saidaMono?: boolean;
    bank?: number[];
    presetsMem5Hex?: string;
  };

  if (Array.isArray(parsed.presets) && parsed.presets.length === 3) {
    return {
      presets: [parsed.presets[0], parsed.presets[1], parsed.presets[2]],
      orion: parsed.orion,
      masterGlobal: parsed.masterGlobal,
      saidaMono: parsed.saidaMono,
      sourceLabel: 'Banco ORION Studio (3 presets)',
    };
  }

  if (Array.isArray(parsed.bank) && parsed.bank.length >= 48) {
    const bytes48 = parsed.bank.slice(0, 48).map((n) => clampInt(n, 0, 255));
    return {
      presets: decodeFactory16Bank(bytes48),
      sourceLabel: 'Backup mem 5 do Pedal (48 bytes)',
    };
  }

  if (typeof parsed.presetsMem5Hex === 'string') {
    const bytes48 = parseHexBytes(parsed.presetsMem5Hex);
    if (bytes48.length >= 48) {
      return {
        presets: decodeFactory16Bank(bytes48.slice(0, 48)),
        sourceLabel: 'Manifesto de Backup da Flash (mem 5)',
      };
    }
  }

  throw new Error(
    'Formato não reconhecido. Use um JSON do ORION Studio, cubebaby-presets-*.json (bank) ou .manifest.json (presetsMem5Hex).'
  );
}

export const FACTORY_16_LABELS = [
  'AMP',
  'GAIN',
  'TONE',
  'REV',
  'DLY FB',
  'VOL',
  'DLY MS',
  'DLY MIX',
  'MOD',
  'IR CAB',
  'SW IR/REV',
  'SW MOD/DLY',
  'SW AMP',
  'RSV 13',
  'RSV 14',
  'RSV 15',
] as const;

export function encodeFactory16Preset(p: Cb2Preset): Uint8Array {
  const b = new Uint8Array(16);
  const ampOn = (p.ativos & 1) !== 0;
  const cabOn = (p.ativos & 2) !== 0 && p.cabSlot > 0;
  const modOn = (p.ativos & 4) !== 0;
  const dlyOn = (p.ativos & 8) !== 0;
  const revOn = (p.ativos & 16) !== 0;

  b[0] = clampInt(p.ampType, 0, 8);
  b[1] = clampInt((p.ampGain / 100) * 7, 0, 7);
  b[2] = clampInt(p.ampToneFab, 0, 15);
  b[3] = !revOn || p.revMix <= 0 ? 0 : clampInt((p.revMix / 100) * 9, 1, 9);
  b[4] = clampInt((p.dlyFb / 100) * 127, 0, 127);
  b[5] = clampInt(p.presetVol, 0, 127);
  b[6] = clampInt((p.dlyTimeMs * 48 - 2400) / 450, 0, 31);
  b[7] = !dlyOn || p.dlyMix <= 0 ? 0 : clampInt((p.dlyMix / 100) * 117, 1, 127);

  if (!modOn) {
    b[8] = 7; // Mod desligado (valores 7/8 = OFF no firmware de fábrica)
  } else if (p.modTipo === 2) {
    const step = clampInt(((p.modRate - 20) / 65) * 6, 0, 6);
    b[8] = 9 + step; // Phaser (9..15)
  } else {
    const step = clampInt(((p.modRate - 20) / 65) * 6, 0, 6);
    b[8] = 6 - step; // Chorus (6..0)
  }

  b[9] = cabOn ? clampInt(p.cabSlot, 0, 8) : 0;
  b[10] = cabOn || revOn ? 1 : 0;
  b[11] = modOn || dlyOn ? 1 : 0;
  b[12] = ampOn ? 1 : 0;
  b[13] = 0;
  b[14] = 0;
  b[15] = 0;
  return b;
}

export function encodeFactory16Bank(presets: readonly [Cb2Preset, Cb2Preset, Cb2Preset]): Uint8Array {
  const out = new Uint8Array(48);
  for (let i = 0; i < 3; i++) {
    out.set(encodeFactory16Preset(presets[i]), i * 16);
  }
  return out;
}

export interface SlotDiffSummary {
  slot: 0 | 1 | 2;
  changed: boolean;
  changedLabels: string[];
}

export function diffFactory16Banks(
  currentPresets: readonly [Cb2Preset, Cb2Preset, Cb2Preset],
  baselineBytes48: Uint8Array | readonly number[]
): [SlotDiffSummary, SlotDiffSummary, SlotDiffSummary] {
  const current48 = encodeFactory16Bank(currentPresets);
  const result: SlotDiffSummary[] = [];
  for (let s = 0; s < 3; s++) {
    const slot = s as 0 | 1 | 2;
    const baseOff = s * 16;
    const changedLabels: string[] = [];
    // Compara apenas bytes ativos (0..12); bytes 13..15 sao reservados e sempre gravados como 0.
    for (let i = 0; i < 13; i++) {
      if ((current48[baseOff + i] ?? 0) !== ((baselineBytes48[baseOff + i] ?? 0) & 0xff)) {
        changedLabels.push(FACTORY_16_LABELS[i]);
      }
    }
    result.push({ slot, changed: changedLabels.length > 0, changedLabels });
  }
  return [result[0], result[1], result[2]];
}

export function duplicatePresetSlot(
  presets: readonly [Cb2Preset, Cb2Preset, Cb2Preset],
  fromSlot: 0 | 1 | 2,
  toSlot: 0 | 1 | 2
): [Cb2Preset, Cb2Preset, Cb2Preset] {
  const next: [Cb2Preset, Cb2Preset, Cb2Preset] = [presets[0], presets[1], presets[2]];
  if (fromSlot === toSlot) return next;
  const src = presets[fromSlot];
  next[toSlot] = {
    ...src,
    ordem: [...src.ordem],
    nome: (src.nome || `Preset ${'ABC'[fromSlot]}`).slice(0, 15),
  };
  return next;
}

export function swapPresetSlots(
  presets: readonly [Cb2Preset, Cb2Preset, Cb2Preset],
  slotA: 0 | 1 | 2,
  slotB: 0 | 1 | 2
): [Cb2Preset, Cb2Preset, Cb2Preset] {
  const next: [Cb2Preset, Cb2Preset, Cb2Preset] = [presets[0], presets[1], presets[2]];
  if (slotA === slotB) return next;
  const a = presets[slotA];
  const b = presets[slotB];
  next[slotA] = { ...b, ordem: [...b.ordem] };
  next[slotB] = { ...a, ordem: [...a.ordem] };
  return next;
}

// Edicao ao vivo no firmware de fabrica: bit 0x80000000 aplica na hora sem gravar na Flash
export function mem5LiveWriteByteRequest(slot: 0 | 1 | 2, offset: number, value: number): number[] {
  if (!Number.isInteger(slot) || slot < 0 || slot > 2) throw new Error('Slot mem 5 inválido');
  if (!Number.isInteger(offset) || offset < 0 || offset > 15) {
    throw new Error('Offset mem 5 deve estar entre 0 e 15');
  }
  const addr = (MEM5_LIVE_FLAG | (slot * 16 + offset)) >>> 0;
  return frame(0x22, [5, ...le32(addr), 1, 0, 0, value & 0xff]);
}

export function mem5LiveWritePresetRequest(slot: 0 | 1 | 2, bytes16: Uint8Array | number[]): number[] {
  if (!Number.isInteger(slot) || slot < 0 || slot > 2) throw new Error('Slot mem 5 inválido');
  if (!bytes16 || bytes16.length !== 16) throw new Error('Preset mem 5 exige exatamente 16 bytes');
  const addr = (MEM5_LIVE_FLAG | (slot * 16)) >>> 0;
  return frame(0x22, [5, ...le32(addr), 16, 0, 0, ...Array.from(bytes16, (b) => b & 0xff)]);
}

// Salva os 48 bytes de presets de fabrica na memoria permanente do pedal (mem 5 @0)
export function mem5SaveBankRequest(bytes48: Uint8Array | number[]): number[] {
  if (!bytes48 || bytes48.length !== 48) throw new Error('Banco mem 5 exige exatamente 48 bytes');
  return frame(0x22, [5, ...le32(0), 48, 0, 0, ...Array.from(bytes48, (b) => b & 0xff)]);
}

// Mescla apenas os 16 bytes do slot alvo (A=0, B=1, C=2) preservando os outros 2 slots intactos
export function mergeSlotIntoBank48(
  currentBank48: Uint8Array | readonly number[],
  slot: 0 | 1 | 2,
  preset16: Uint8Array | readonly number[]
): Uint8Array {
  if (!currentBank48 || currentBank48.length !== 48) {
    throw new Error('Banco atual mem 5 exige exatamente 48 bytes');
  }
  if (!Number.isInteger(slot) || slot < 0 || slot > 2) {
    throw new Error('Slot mem 5 inválido');
  }
  if (!preset16 || preset16.length !== 16) {
    throw new Error('Preset mem 5 exige exatamente 16 bytes');
  }
  const merged = new Uint8Array(48);
  for (let i = 0; i < 48; i++) merged[i] = currentBank48[i] & 0xff;
  const offset = slot * 16;
  for (let i = 0; i < 16; i++) merged[offset + i] = preset16[i] & 0xff;
  return merged;
}

// ---------- Identificacao estrita de portas MIDI e Audio da Cuvave / Cube Baby ----------
const NON_CUVAVE_MIDI_RE =
  /midi\s*through|through\s*port|loopback|gs\s*wavetable|microsoft\s*gs|iac\s*(driver|bus)|virtual/i;

const CUVAVE_DEVICE_NAME_RE =
  /cuvave|cube[\s_-]*baby|sinco|m-?vave|smtl|ws102|eko[\s_-]*(audio|midi)|usb\s*2\.0\s*device/i;

const EXCLUDED_AUDIO_INPUT_RE =
  /monitor of|loopback|built-?in|internal|integrado|webcam|camera|c[aâ]mera|bluetooth|headset|hdmi|displayport|realtek|intel|amd|nvidia|macbook|airpods|virtual/i;

export function extractMidiBaseName(portName: string): string {
  return (portName || '')
    .replace(/\bmidi(\s*\d+)?\b/gi, '')
    .replace(/[:\-]+$/g, '')
    .trim();
}

export function isCuvaveMidiPortName(name: string): boolean {
  const trimmed = (name || '').trim();
  if (!trimmed || NON_CUVAVE_MIDI_RE.test(trimmed)) return false;
  return CUVAVE_DEVICE_NAME_RE.test(trimmed);
}

export function isCuvaveIdentityResponse(ascii: string): boolean {
  return /sinco|cube[\s_-]*baby|cuvave|m-?vave/i.test(ascii || '');
}

export function isCuvaveAudioInput(
  device: { deviceId: string; label: string },
  verifiedMidiBaseName?: string
): boolean {
  const id = (device.deviceId || '').trim();
  const label = (device.label || '').trim();
  if (!id || !label) return false;
  if (id === 'default' || id === 'communications') return false;
  if (/^(default|padr[aã]o|communications|comunica[cç][oõ]es)\s*[-–]/i.test(label)) return false;
  if (EXCLUDED_AUDIO_INPUT_RE.test(label)) return false;
  if (CUVAVE_DEVICE_NAME_RE.test(label)) return true;
  if (verifiedMidiBaseName && verifiedMidiBaseName.length >= 4) {
    return label.toLowerCase().includes(verifiedMidiBaseName.toLowerCase());
  }
  return false;
}
