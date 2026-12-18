export type AppTab = 'studio' | 'analysis' | 'memory' | 'midi';

export type CoreBlockId = 0 | 1 | 2 | 3 | 4; // 0=AMP, 1=IR, 2=MOD, 3=DLY, 4=REV
export type StudioBlockKey = 'input' | 'prefx' | 'drive' | 'amp' | 'cab' | 'mod' | 'delay' | 'reverb';
export type DriveModelId = 'ts808' | 'sd1' | 'ds1' | 'rat' | 'fuzz';

export type ModType = 0 | 1 | 2 | 3 | 4 | 5 | 6; // Flanger, Tremolo/Pan, Phaser, Auto-Wah, Sweep, Chorus, Dimension
export type DelayType = 0 | 1 | 2; // Digital, Analog, Tape
export type DelayMode = 'mono' | 'pingpong' | 'wide';
export type ReverbType = 0 | 1 | 2 | 3 | 4; // Room, Hall, Plate, Spring, Cloud

export type PickupProfile = 'single' | 'humbucker' | 'active';

export interface Cb2Preset {
  ordem: [CoreBlockId, CoreBlockId, CoreBlockId, CoreBlockId, CoreBlockId];
  ativos: number; // bitmask bit0=AMP..bit4=REV
  ampType: number; // 0..8
  ampGain: number; // 0..100
  ampBass: number; // 0..100 (50 = 0 dB)
  ampMid: number; // 0..100 (50 = 0 dB)
  ampTreble: number; // 0..100 (50 = 0 dB)
  ampMaster: number; // 0..100 (50 = 0 dB, -24..+12 dB)
  ampFlags: number; // bit0: 1=EQ3 ativo, 0=Tone de fábrica
  ampToneFab: number; // 0..15
  ampKnobMap: number; // 0=Bass, 1=Mid, 2=Treble, 3=Master
  cabSlot: number; // 0=bypass, 1..8
  modTipo: ModType;
  modFlags: number; // bit0=Stereo, bits1..2=LFO(0..2), bits4..5=Phaser stages-1 or Dimension mode 0..3
  modRate: number; // 0..100
  modDepth: number; // 0..100
  modMix: number; // 0..100
  modFb: number; // 0..100
  modFmin: number; // 0..100
  modFmax: number; // 0..100
  modKnobMap: number; // 0=Rate, 1=Depth, 2=Mix, 3=Feedback
  revKnobMap: number; // 0=Mix, 1=Decay, 2=Tone, 3=Mod
  presetVol: number; // 0..127
  modLfoForma: number; // 0..100 (0=Seno, 50=Tri, 100=Serra)
  dlyTimeMs: number; // 20..511
  dlyBpm: number; // 40..240
  dlyTipo: DelayType;
  dlyFlags: number; // bit0=Ping-Pong, bit1=BPM sync
  dlyFigura: number; // 0..4
  dlyFb: number; // 0..100
  dlyMix: number; // 0..100
  dlyModRate: number; // 0..100
  dlyModDepth: number; // 0..100
  revTipo: ReverbType;
  revFlags: number; // bit0=Stereo
  revDecay: number; // 0..100
  revMix: number; // 0..100
  revTone: number; // 0..100
  revMod: number; // 0..100
  nome: string;
}

export type FootswitchAction =
  | 'preset_a'
  | 'preset_b'
  | 'preset_c'
  | 'toggle_prefx'
  | 'toggle_drive'
  | 'toggle_boost'
  | 'toggle_amp'
  | 'toggle_cab'
  | 'toggle_mod'
  | 'toggle_delay'
  | 'toggle_reverb'
  | 'tap_tempo'
  | 'tuner'
  | 'toggle_live_preset'
  | 'reverb_hold'
  | 'none';

export interface FootswitchPair {
  tap: FootswitchAction;
  hold: FootswitchAction;
}

export interface FootswitchMap {
  presetMode: {
    A: FootswitchPair;
    B: FootswitchPair;
    C: FootswitchPair;
  };
  liveMode: {
    A: FootswitchPair;
    B: FootswitchPair;
    C: FootswitchPair;
  };
  holdThresholdMs: number;
}

export interface OrionExtension {
  inputTrimDb: number; // -18..+12 dB
  adcCodecGain: number; // 30..100 (100 = fabrica travado)
  pickupProfile: PickupProfile;
  gateOn: boolean;
  gateThresholdDb: number; // -75..-20 dB
  compOn: boolean;
  compAmount: number; // 0..100
  compLevelDb: number; // -6..+12 dB
  boostOn: boolean;
  boostDb: number; // 0..+15 dB
  octOn: boolean;
  octSubMix: number; // 0..100 (monofonico OC-2)
  octDryMix: number; // 0..100
  driveOn: boolean;
  driveModel: DriveModelId;
  driveGain: number; // 0..100
  driveTone: number; // 0..100
  driveLevel: number; // 0..100
  delayWide: boolean; // largura estereo adicional (ORION)
  footswitches: FootswitchMap;
}

export interface CustomIrSlot {
  slot: number; // 1..8
  name: string;
  fileName: string;
  sampleRateOriginal: number;
  taps: Float32Array; // 512 taps @ 48 kHz
  spectrumDb: number[]; // 32 bins for visualization
  isCustomWav: boolean;
  minPhase?: boolean;
  energyKeptPct?: number;
  lengthMsOriginal?: number;
}

export interface DeviceInfo20 {
  version: number;
  chipId: number;
  chipName: string;
  blockSize: number;
  layoutA: number;
  layoutB: number;
  irBase: number;
}

export interface Cb2Header {
  suportado: boolean;
  magic: number;
  versao: number;
  globalFlags: number;
  saidaMono: boolean;
  corte: number;
  cmdOp: number;
  cmdArg: number;
  cmdStatus: number;
  flashOk: boolean;
  flashIdx: number;
  liveDirty: number;
  seq: number;
  cpuN0Us: number;
  cpuN1Us: number;
  origSaveCnt: number;
  flashSeq: number;
}

export interface Cb2Meter {
  inPeak: number;
  outL: number;
  outR: number;
  inClip: boolean;
  outLClip: boolean;
  outRClip: boolean;
  corte: number;
  cpuN0Us: number;
  cpuN1Us: number;
}

export type EvidenceLabel = 'VERIFICADO' | 'RELATO' | 'SUPOSIÇÃO' | 'BLOQUEIO ABERTO';

export interface SituationEvidence {
  label: EvidenceLabel;
  title: string;
  detail: string;
  source: string;
}

export interface AnalysisSituation {
  id: string;
  number: string;
  title: string;
  category: 'hardware' | 'firmware' | 'dsp' | 'viability' | 'protocol';
  summary: string;
  verdict: string;
  evidences: SituationEvidence[];
  specsTable?: { label: string; value: string; note: string }[];
  orionAction: string;
}

export interface MemoryRegion {
  id: string;
  domain: 'ROM' | 'RAM' | 'FLASH';
  name: string;
  startHex: string;
  endHex: string;
  sizeLabel: string;
  safety: 'untouchable' | 'factory-reserved' | 'free-ram' | 'patch-flash' | 'cb2-ctrl' | 'presets-flash';
  summary: string;
  verifiedBy: string;
  riskNote: string;
}

export interface CpuBenchmarkRun {
  id: string;
  name: string;
  date: string;
  scenario: string;
  n0Us: number;
  n1Us: number;
  breakdown: { amp: number; ir: number; mod: number; dly: number; rev: number; out: number };
  status: 'ok' | 'fuse' | 'brick-recovered';
  note: string;
}
