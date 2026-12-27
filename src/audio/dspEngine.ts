import { cb2DelayEffectiveMs, cb2SanitizeOrder } from '../core/protocol';
import type { Cb2Preset, CustomIrSlot, DriveModelId, OrionExtension } from '../types/cubebaby';
import {
  ZERO_LATENCY_COMP_PROCESSOR_NAME,
  ensureZeroLatencyCompWorklet,
} from './zeroLatencyCompWorklet';
import {
  findRoundTripLatencyMs,
  generateProbeBurst,
  type RoundTripProbeResult,
} from './latencyProbe';

export type { RoundTripProbeResult };

export interface AudioOutputDevice {
  deviceId: string;
  label: string;
}

type SinkAudioContext = AudioContext & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

export type RiffStyle = 'clean-arpeggio' | 'crunch-chords' | 'higain-riff' | 'bass-octave';

export interface EngineMeters {
  inPeak: number;
  outL: number;
  outR: number;
  inClip: boolean;
  outClip: boolean;
}

const SAMPLE_RATE = 48000;

function computeSpectrum32(taps: Float32Array): number[] {
  const N = taps.length;
  const bins = 32;
  const freqs = [
    60, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000,
    2400, 2800, 3200, 3600, 4000, 4500, 5000, 5600, 6300, 7100, 8000, 9000, 10000, 12000,
    14000, 16000,
  ];
  const out: number[] = [];
  for (let b = 0; b < bins; b++) {
    const w = (2 * Math.PI * freqs[b]) / SAMPLE_RATE;
    let re = 0;
    let im = 0;
    for (let n = 0; n < N; n++) {
      re += taps[n] * Math.cos(w * n);
      im -= taps[n] * Math.sin(w * n);
    }
    const mag = Math.sqrt(re * re + im * im) + 1e-6;
    const db = Math.max(-36, Math.min(12, 20 * Math.log10(mag)));
    out.push(db);
  }
  return out;
}

// Gera 8 IRs sinteticos de 512 taps a 48 kHz com assinaturas acusticas distintas por gabinete
export function buildFactoryIrSlots(): CustomIrSlot[] {
  const specs = [
    { slot: 1, name: 'IR 1 · 1x12 Open Tweed', hp: 110, lp: 4600, peakHz: 1100, peakDb: 4.5, dipHz: 2400, res: 0.25 },
    { slot: 2, name: 'IR 2 · 2x12 British Blue', hp: 95, lp: 5400, peakHz: 1850, peakDb: 5.0, dipHz: 900, res: 0.2 },
    { slot: 3, name: 'IR 3 · 2x12 US Blackface', hp: 85, lp: 5800, peakHz: 2400, peakDb: 3.5, dipHz: 550, res: 0.18 },
    { slot: 4, name: 'IR 4 · 4x12 Modern V30', hp: 88, lp: 4800, peakHz: 2100, peakDb: 6.2, dipHz: 420, res: 0.3 },
    { slot: 5, name: 'IR 5 · 4x12 Greenback 75', hp: 95, lp: 4200, peakHz: 1350, peakDb: 4.8, dipHz: 3200, res: 0.24 },
    { slot: 6, name: 'IR 6 · 4x12 Cali Oversized', hp: 65, lp: 4700, peakHz: 1950, peakDb: 5.5, dipHz: 600, res: 0.35 },
    { slot: 7, name: 'IR 7 · 1x12 Jazz Studio', hp: 70, lp: 6800, peakHz: 900, peakDb: 1.5, dipHz: 3800, res: 0.1 },
    { slot: 8, name: 'IR 8 · 4x10 Bassman Open', hp: 80, lp: 5200, peakHz: 1500, peakDb: 4.0, dipHz: 750, res: 0.22 },
  ];

  return specs.map((sp) => {
    const taps = new Float32Array(512);
    // Impulso sintetico minimo + ressonancias de cone/caixa
    let lpState = 0;
    let hpState = 0;
    let prevIn = 0;
    const lpAlpha = Math.exp((-2 * Math.PI * sp.lp) / SAMPLE_RATE);
    const hpAlpha = Math.exp((-2 * Math.PI * sp.hp) / SAMPLE_RATE);

    for (let i = 0; i < 512; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-i / 72);
      const raw =
        (i === 0 ? 0.9 : 0) +
        Math.sin(2 * Math.PI * sp.peakHz * t) * 0.24 * env * (sp.peakDb / 5) +
        Math.sin(2 * Math.PI * 135 * t) * 0.16 * Math.exp(-i / 110) * sp.res -
        Math.sin(2 * Math.PI * sp.dipHz * t) * 0.09 * Math.exp(-i / 60);

      hpState = hpAlpha * (hpState + raw - prevIn);
      prevIn = raw;
      lpState = lpAlpha * lpState + (1 - lpAlpha) * hpState;

      // Janela no final para evitar truncamento abrupto nos 512 taps
      const win = i > 420 ? Math.cos(((i - 420) / 92) * (Math.PI / 2)) : 1;
      taps[i] = lpState * win;
    }

    // Normaliza energia
    let energy = 0;
    for (let i = 0; i < 512; i++) energy += taps[i] * taps[i];
    const norm = 1 / (Math.sqrt(energy) + 1e-6);
    for (let i = 0; i < 512; i++) taps[i] *= norm * 0.9;

    return {
      slot: sp.slot,
      name: sp.name,
      fileName: 'Fabrica (512 taps)',
      sampleRateOriginal: SAMPLE_RATE,
      taps,
      spectrumDb: computeSpectrum32(taps),
      isCustomWav: false,
    };
  });
}

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

// Radix-2 Cooley-Tukey FFT in-place (inverse = true divides by N)
function fftRadix2(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const ang = (sign * 2 * Math.PI) / len;
    const wLenRe = Math.cos(ang);
    const wLenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wLenRe - wIm * wLenIm;
        wIm = wRe * wLenIm + wIm * wLenRe;
        wRe = nextWRe;
      }
    }
  }

  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

// Conversao para fase minima via cepstro real: preserva a magnitude e concentra a energia em t=0
export function convertToMinimumPhase(signal: Float32Array): Float32Array {
  const len = Math.min(4096, signal.length);
  if (len === 0) return new Float32Array(0);
  const n = Math.min(8192, Math.max(2048, nextPow2(len) * 4));
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < len; i++) {
    re[i] = signal[i];
  }

  fftRadix2(re, im, false);
  for (let k = 0; k < n; k++) {
    const mag = Math.max(1e-9, Math.hypot(re[k], im[k]));
    re[k] = Math.log(mag);
    im[k] = 0;
  }

  fftRadix2(re, im, true);
  // Janela causal de Hilbert/cepstro real
  im.fill(0);
  for (let k = 1; k < n >> 1; k++) re[k] *= 2;
  for (let k = (n >> 1) + 1; k < n; k++) re[k] = 0;

  fftRadix2(re, im, false);
  for (let k = 0; k < n; k++) {
    const e = Math.exp(Math.min(20, Math.max(-40, re[k])));
    const phase = im[k];
    re[k] = e * Math.cos(phase);
    im[k] = e * Math.sin(phase);
  }

  fftRadix2(re, im, true);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) out[i] = re[i];
  return out;
}

export function processIrSamplesTo512(
  samples48k: Float32Array,
  sampleRateOriginal: number,
  targetSlot: number,
  fileName: string,
  options: { minPhase?: boolean } = {}
): CustomIrSlot {
  const useMinPhase = options.minPhase !== false;

  // Encontra inicio real do impulso (trim silencio inicial > -56 dBFS)
  let startIdx = 0;
  for (let i = 0; i < samples48k.length; i++) {
    if (Math.abs(samples48k[i]) > 0.0015) {
      startIdx = Math.max(0, i - 2);
      break;
    }
  }

  const trimmedLen = Math.min(4096, Math.max(512, samples48k.length - startIdx));
  const trimmed = new Float32Array(trimmedLen);
  for (let i = 0; i < trimmedLen && startIdx + i < samples48k.length; i++) {
    trimmed[i] = samples48k[startIdx + i];
  }

  const source = useMinPhase ? convertToMinimumPhase(trimmed) : trimmed;

  let totalEnergy = 0;
  for (let i = 0; i < source.length; i++) totalEnergy += source[i] * source[i];
  if (totalEnergy < 1e-12) totalEnergy = 1;

  const taps = new Float32Array(512);
  let energy512 = 0;
  let maxAbs = 0;
  for (let i = 0; i < 512; i++) {
    const sample = i < source.length ? source[i] : 0;
    const win = i > 464 ? Math.cos(((i - 464) / 48) * (Math.PI / 2)) : 1;
    taps[i] = sample * win;
    energy512 += taps[i] * taps[i];
    const a = Math.abs(taps[i]);
    if (a > maxAbs) maxAbs = a;
  }

  const energyKeptPct = Math.min(100, Math.round((energy512 / totalEnergy) * 1000) / 10);

  // Normalizacao RMS suave + teto de pico <= 0.98 (evita clip no pedal real)
  const rmsScale = energy512 > 1e-8 ? 0.9 / Math.sqrt(energy512) : maxAbs > 0 ? 0.9 / maxAbs : 1;
  const peakAfter = maxAbs * rmsScale;
  const scale = peakAfter > 0.98 ? (0.98 / maxAbs) : rmsScale;
  for (let i = 0; i < 512; i++) taps[i] *= scale;

  return {
    slot: targetSlot,
    name: `IR ${targetSlot} · ${fileName.replace(/\.wav$/i, '').slice(0, 22)}`,
    fileName,
    sampleRateOriginal,
    taps,
    spectrumDb: computeSpectrum32(taps),
    isCustomWav: true,
    minPhase: useMinPhase,
    energyKeptPct,
    lengthMsOriginal: Math.round((samples48k.length / SAMPLE_RATE) * 100) / 100,
  };
}

export async function decodeWavTo512Taps(
  file: File,
  targetSlot: number,
  options: { minPhase?: boolean } = {}
): Promise<CustomIrSlot> {
  const arrayBuffer = await file.arrayBuffer();
  const tempCtx = new AudioContext({ sampleRate: SAMPLE_RATE });
  try {
    const decoded = await tempCtx.decodeAudioData(arrayBuffer);
    const origRate = decoded.sampleRate;

    // Reamostra via OfflineAudioContext para exatos 48 kHz mono
    const targetLen = Math.max(512, Math.ceil(decoded.duration * SAMPLE_RATE));
    const offline = new OfflineAudioContext(1, targetLen, SAMPLE_RATE);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const ch = rendered.getChannelData(0);

    return processIrSamplesTo512(ch, origRate, targetSlot, file.name, options);
  } finally {
    await tempCtx.close();
  }
}

function makeDriveCurve(amount: number, asymmetry: number): Float32Array<ArrayBuffer> {
  const n = 512;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const k = Math.max(0.5, amount);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    const biased = x + asymmetry * 0.08;
    curve[i] = Math.tanh(biased * k) / Math.tanh(k);
  }
  return curve;
}

function makeAdcClipCurve(): Float32Array<ArrayBuffer> {
  const n = 256;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.max(-0.98, Math.min(0.98, x));
  }
  return curve;
}

function makeStompDriveCurve(model: DriveModelId): Float32Array<ArrayBuffer> {
  const n = 1024;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    if (model === 'ts808') {
      // Soft symmetrical diode clipping
      curve[i] = Math.tanh(x * 3.4) / Math.tanh(3.4);
    } else if (model === 'sd1') {
      // Asymmetrical diode clipping (3 diodes: 2 vs 1 -> harmonicos pares quentes)
      curve[i] = x >= 0 ? Math.tanh(x * 4.5) / Math.tanh(4.5) : Math.tanh(x * 2.7) / Math.tanh(2.7);
    } else if (model === 'ds1') {
      // Hard silicon diode clipping
      const ax = Math.abs(x);
      curve[i] = Math.sign(x) * (1 - Math.exp(-ax * 5.2));
    } else if (model === 'rat') {
      // High-slew op-amp + hard asymmetrical silicon clip
      const k = x >= 0 ? 6.2 : 5.1;
      curve[i] = Math.tanh(x * k) * 0.92;
    } else {
      // Cascaded fuzz stage (Big Muff style)
      curve[i] = Math.tanh(x * 8.0 + 0.12 * Math.sin(x * Math.PI)) * 0.9;
    }
  }
  return curve;
}

// Gera riff de guitarra realista sintetizado (Karplus-Strong modificado / cordas harmonicas)
function createRiffBuffer(ctx: AudioContext, style: RiffStyle): AudioBuffer {
  const dur = 4.0;
  const len = Math.floor(SAMPLE_RATE * dur);
  const buffer = ctx.createBuffer(1, len, SAMPLE_RATE);
  const data = buffer.getChannelData(0);

  const notesByStyle: Record<RiffStyle, { t: number; f: number; dur: number; vel: number }[]> = {
    'clean-arpeggio': [
      { t: 0.0, f: 146.83, dur: 0.9, vel: 0.55 },
      { t: 0.25, f: 220.0, dur: 0.9, vel: 0.48 },
      { t: 0.5, f: 293.66, dur: 0.9, vel: 0.5 },
      { t: 0.75, f: 349.23, dur: 0.85, vel: 0.45 },
      { t: 1.0, f: 130.81, dur: 0.9, vel: 0.55 },
      { t: 1.25, f: 196.0, dur: 0.9, vel: 0.48 },
      { t: 1.5, f: 261.63, dur: 0.9, vel: 0.5 },
      { t: 1.75, f: 329.63, dur: 0.85, vel: 0.46 },
      { t: 2.0, f: 116.54, dur: 0.9, vel: 0.56 },
      { t: 2.25, f: 174.61, dur: 0.9, vel: 0.48 },
      { t: 2.5, f: 233.08, dur: 0.9, vel: 0.5 },
      { t: 2.75, f: 293.66, dur: 0.85, vel: 0.48 },
      { t: 3.0, f: 110.0, dur: 0.9, vel: 0.58 },
      { t: 3.35, f: 220.0, dur: 0.6, vel: 0.45 },
    ],
    'crunch-chords': [
      { t: 0.0, f: 110.0, dur: 0.7, vel: 0.75 },
      { t: 0.0, f: 164.81, dur: 0.7, vel: 0.6 },
      { t: 0.75, f: 146.83, dur: 0.45, vel: 0.72 },
      { t: 0.75, f: 220.0, dur: 0.45, vel: 0.58 },
      { t: 1.25, f: 130.81, dur: 0.7, vel: 0.72 },
      { t: 1.25, f: 196.0, dur: 0.7, vel: 0.58 },
      { t: 2.0, f: 98.0, dur: 0.85, vel: 0.78 },
      { t: 2.0, f: 146.83, dur: 0.85, vel: 0.62 },
      { t: 3.0, f: 110.0, dur: 0.9, vel: 0.76 },
      { t: 3.0, f: 164.81, dur: 0.9, vel: 0.6 },
    ],
    'higain-riff': [
      { t: 0.0, f: 82.41, dur: 0.22, vel: 0.92 },
      { t: 0.25, f: 82.41, dur: 0.2, vel: 0.85 },
      { t: 0.5, f: 98.0, dur: 0.35, vel: 0.88 },
      { t: 0.88, f: 110.0, dur: 0.3, vel: 0.9 },
      { t: 1.25, f: 82.41, dur: 0.22, vel: 0.92 },
      { t: 1.5, f: 82.41, dur: 0.2, vel: 0.85 },
      { t: 1.75, f: 123.47, dur: 0.45, vel: 0.9 },
      { t: 2.25, f: 110.0, dur: 0.45, vel: 0.86 },
      { t: 2.75, f: 98.0, dur: 0.4, vel: 0.85 },
      { t: 3.25, f: 82.41, dur: 0.65, vel: 0.95 },
    ],
    'bass-octave': [
      { t: 0.0, f: 110.0, dur: 0.65, vel: 0.75 },
      { t: 0.75, f: 130.81, dur: 0.65, vel: 0.72 },
      { t: 1.5, f: 146.83, dur: 0.65, vel: 0.75 },
      { t: 2.25, f: 164.81, dur: 0.65, vel: 0.76 },
      { t: 3.0, f: 146.83, dur: 0.45, vel: 0.72 },
      { t: 3.5, f: 110.0, dur: 0.45, vel: 0.78 },
    ],
  };

  for (const n of notesByStyle[style]) {
    const start = Math.floor(n.t * SAMPLE_RATE);
    const count = Math.floor(n.dur * SAMPLE_RATE);
    for (let i = 0; i < count && start + i < len; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.008);
      const decay = Math.exp(-t * (style === 'higain-riff' ? 5.2 : 2.6));
      const pick = Math.exp(-t / 0.015) * (Math.random() * 0.25);
      const sig =
        Math.sin(2 * Math.PI * n.f * t) * 0.55 +
        Math.sin(2 * Math.PI * n.f * 2 * t) * 0.28 * Math.exp(-t * 1.5) +
        Math.sin(2 * Math.PI * n.f * 3 * t) * 0.14 * Math.exp(-t * 2.5) +
        Math.sin(2 * Math.PI * n.f * 4 * t) * 0.07 * Math.exp(-t * 4.0) +
        pick;
      data[start + i] += sig * attack * decay * n.vel * 0.52;
    }
  }

  for (let i = 0; i < len; i++) {
    data[i] = Math.max(-0.98, Math.min(0.98, data[i]));
  }
  return buffer;
}

function buildReverbIr(ctx: AudioContext, tipo: number, decay: number, stereo: boolean): AudioBuffer {
  const durations = [0.65, 1.85, 1.35, 1.05, 2.7];
  const baseDur = durations[tipo] || 1.3;
  const dur = Math.max(0.3, baseDur * (0.35 + (decay / 100) * 1.15));
  const len = Math.floor(SAMPLE_RATE * dur);
  const buf = ctx.createBuffer(2, len, SAMPLE_RATE);
  const chL = buf.getChannelData(0);
  const chR = buf.getChannelData(1);

  for (let i = 0; i < len; i++) {
    const t = i / len;
    const env = Math.pow(1 - t, tipo === 2 ? 2.2 : tipo === 4 ? 1.6 : 2.8);
    const nL = (Math.random() * 2 - 1) * env;
    const nR = stereo ? (Math.random() * 2 - 1) * env : nL;
    // Spring chirp caracteristico
    const springMod = tipo === 3 ? 1 + 0.35 * Math.sin(i * 0.08) : 1;
    chL[i] = nL * springMod * 0.5;
    chR[i] = nR * springMod * 0.5;
  }
  return buf;
}

interface AmpVoicing {
  preHpHz: number;
  preShapeHz: number;
  preShapeDb: number;
  preShapeQ: number;
  driveMin: number;
  driveScale: number;
  curveK: number;
  asym: number;
  postPresHz: number;
  postPresDb: number;
  masterScale: number;
}

const AMP_VOICINGS: readonly AmpVoicing[] = [
  // 0: US Gold 50 B (Clean / Edge americano cheio)
  {
    preHpHz: 75,
    preShapeHz: 250,
    preShapeDb: 2.0,
    preShapeQ: 0.8,
    driveMin: 1.0,
    driveScale: 4.8,
    curveK: 1.8,
    asym: 0.08,
    postPresHz: 3200,
    postPresDb: 2.5,
    masterScale: 0.88,
  },
  // 1: UK Gold Clean (Marshall britânico com médios presentes)
  {
    preHpHz: 95,
    preShapeHz: 1400,
    preShapeDb: 3.5,
    preShapeQ: 1.0,
    driveMin: 1.15,
    driveScale: 5.8,
    curveK: 2.2,
    asym: 0.14,
    postPresHz: 2400,
    postPresDb: 3.0,
    masterScale: 0.85,
  },
  // 2: Cali-MK 3 Clean (Mesa Mark III clean articulado)
  {
    preHpHz: 85,
    preShapeHz: 500,
    preShapeDb: -3.0,
    preShapeQ: 1.1,
    driveMin: 0.85,
    driveScale: 3.8,
    curveK: 1.5,
    asym: 0.05,
    postPresHz: 4000,
    postPresDb: 3.0,
    masterScale: 0.9,
  },
  // 3: Power-Zone Dist (Koch Powertone Hi-Gain encorpado)
  {
    preHpHz: 90,
    preShapeHz: 950,
    preShapeDb: 4.0,
    preShapeQ: 1.0,
    driveMin: 2.6,
    driveScale: 13.5,
    curveK: 4.0,
    asym: 0.22,
    postPresHz: 2600,
    postPresDb: 2.0,
    masterScale: 0.56,
  },
  // 4: Power-Zone Clean (Koch Clean alto headroom)
  {
    preHpHz: 70,
    preShapeHz: 320,
    preShapeDb: 1.5,
    preShapeQ: 0.8,
    driveMin: 0.8,
    driveScale: 3.0,
    curveK: 1.35,
    asym: 0.04,
    postPresHz: 3500,
    postPresDb: -1.0,
    masterScale: 0.92,
  },
  // 5: US Gold 100 Clean (Friedman BE-100 Clean musculoso)
  {
    preHpHz: 80,
    preShapeHz: 2200,
    preShapeDb: 2.2,
    preShapeQ: 0.9,
    driveMin: 1.05,
    driveScale: 5.2,
    curveK: 2.0,
    asym: 0.1,
    postPresHz: 3000,
    postPresDb: 2.0,
    masterScale: 0.86,
  },
  // 6: Cali JP A (Mesa JP-2C Canal A ataque rápido e seco)
  {
    preHpHz: 125,
    preShapeHz: 1500,
    preShapeDb: 3.5,
    preShapeQ: 1.2,
    driveMin: 2.5,
    driveScale: 14.5,
    curveK: 4.3,
    asym: 0.18,
    postPresHz: 3200,
    postPresDb: 3.0,
    masterScale: 0.54,
  },
  // 7: Cali JP B (Mesa JP-2C Canal B solo/base pesada)
  {
    preHpHz: 105,
    preShapeHz: 800,
    preShapeDb: 5.0,
    preShapeQ: 1.0,
    driveMin: 3.0,
    driveScale: 16.5,
    curveK: 4.8,
    asym: 0.26,
    postPresHz: 2800,
    postPresDb: 1.5,
    masterScale: 0.5,
  },
  // 8: Gas Station Clean (Diezel Hagen Clean hi-fi definido)
  {
    preHpHz: 65,
    preShapeHz: 420,
    preShapeDb: -2.0,
    preShapeQ: 0.9,
    driveMin: 0.82,
    driveScale: 3.2,
    curveK: 1.4,
    asym: 0.03,
    postPresHz: 4500,
    postPresDb: 3.5,
    masterScale: 0.9,
  },
];

type LiveUpdater = (
  preset: Cb2Preset,
  orion: OrionExtension,
  masterGlobal: number,
  immediate: boolean
) => void;

export type AudioLatencyHint = 'ultra-low' | 'interactive' | 'balanced' | 'playback';

export type CompressorMode = 'off' | 'worklet-zero-latency' | 'native-fallback';

export interface AudioDiagnostics {
  sampleRate: number;
  latencyHint: AudioLatencyHint;
  baseLatencyMs: number | null;
  outputLatencyMs: number | null;
  captureLatencyMs: number | null;
  compressorLookaheadMs: number;
  compressorMode: CompressorMode;
  oversampleMode: 'none' | '2x';
  totalLatencyMs: number | null;
  state: AudioContextState | 'uninitialized';
}

const COMP_LOOKAHEAD_MS = 6.0;

function resolveCtxLatencyHint(hint: AudioLatencyHint): AudioContextLatencyCategory | number {
  return hint === 'ultra-low' ? 0.003 : hint;
}

export class OrionDspEngine {
  private ctx: AudioContext | null = null;
  private compWorkletReady = false;
  private compWorkletCtx: AudioContext | null = null;
  private sinkId = '';
  private latencyHint: AudioLatencyHint = 'ultra-low';
  private sourceNode: AudioBufferSourceNode | null = null;
  private liveStream: MediaStream | null = null;
  private liveSourceNode: MediaStreamAudioSourceNode | null = null;
  private liveSourceStream: MediaStream | null = null;
  private liveInputActive = false;
  private liveDeviceId = '';
  private customAudioBuffer: AudioBuffer | null = null;
  private riffCache: Partial<Record<RiffStyle, AudioBuffer>> = {};
  private cabIrCache = new Map<string, AudioBuffer>();
  private reverbIrCache = new Map<string, AudioBuffer>();
  private activeStyle: RiffStyle = 'crunch-chords';
  private isPlaying = false;
  private nodesToDispose: AudioNode[] = [];
  private oscillators: OscillatorNode[] = [];
  private liveUpdaters: LiveUpdater[] = [];

  private inAnalyser: AnalyserNode | null = null;
  private outLAnalyser: AnalyserNode | null = null;
  private outRAnalyser: AnalyserNode | null = null;
  private meterBuf = new Float32Array(512);
  private inClipHoldUntil = 0;
  private outClipHoldUntil = 0;

  private playbackStartCtxTime = 0;
  private playbackStartOffset = 0;
  private activeBufferDuration = 4.0;
  private lastStructureKey = '';

  private lastPreset: Cb2Preset | null = null;
  private lastOrion: OrionExtension | null = null;
  private lastMaster = 105;
  private lastSaidaMono = false;
  private lastIrs: CustomIrSlot[] = [];

  public getPlaying(): boolean {
    return this.isPlaying;
  }

  public isLiveInput(): boolean {
    return this.liveInputActive;
  }

  public getStyle(): RiffStyle {
    return this.activeStyle;
  }

  public getLatencyHint(): AudioLatencyHint {
    return this.latencyHint;
  }

  public getAudioDiagnostics(): AudioDiagnostics {
    const ctx = this.ctx;
    const rawBase = ctx?.baseLatency;
    const rawOut = ctx?.outputLatency;
    const baseLatencyMs =
      typeof rawBase === 'number' && Number.isFinite(rawBase) && rawBase > 0 ? rawBase * 1000 : null;
    const outputLatencyMs =
      typeof rawOut === 'number' && Number.isFinite(rawOut) && rawOut > 0 ? rawOut * 1000 : null;

    let captureLatencyMs: number | null = null;
    const track = this.liveStream?.getAudioTracks()[0];
    if (track && typeof track.getSettings === 'function') {
      const settings = track.getSettings() as MediaTrackSettings & { latency?: number };
      if (typeof settings.latency === 'number' && Number.isFinite(settings.latency) && settings.latency > 0) {
        captureLatencyMs = settings.latency * 1000;
      }
    }

    const compOn = Boolean(this.lastOrion?.compOn);
    const useWorklet = this.compWorkletReady && this.compWorkletCtx === ctx;
    const compressorMode: CompressorMode = !compOn
      ? 'off'
      : useWorklet
      ? 'worklet-zero-latency'
      : 'native-fallback';
    const compressorLookaheadMs = compressorMode === 'native-fallback' ? COMP_LOOKAHEAD_MS : 0;
    const oversampleMode: 'none' | '2x' = this.latencyHint === 'ultra-low' ? 'none' : '2x';
    const hasTiming = baseLatencyMs != null || outputLatencyMs != null || captureLatencyMs != null;
    const totalLatencyMs = hasTiming
      ? (captureLatencyMs ?? 0) + (baseLatencyMs ?? 0) + (outputLatencyMs ?? 0) + compressorLookaheadMs
      : null;

    return {
      sampleRate: ctx?.sampleRate ?? SAMPLE_RATE,
      latencyHint: this.latencyHint,
      baseLatencyMs,
      outputLatencyMs,
      captureLatencyMs,
      compressorLookaheadMs,
      compressorMode,
      oversampleMode,
      totalLatencyMs,
      state: ctx ? ctx.state : 'uninitialized',
    };
  }

  public async setLatencyHint(hint: AudioLatencyHint): Promise<void> {
    if (this.latencyHint === hint && this.ctx) return;
    this.latencyHint = hint;
    const wasPlaying = this.isPlaying;
    const wasLive = this.liveInputActive;
    const prevDeviceId = this.liveDeviceId;
    this.teardownGraph();
    this.releaseLiveSource();
    this.lastStructureKey = '';
    if (this.ctx) {
      try {
        await this.ctx.close();
      } catch {
        // ignore close errors
      }
      this.ctx = null;
    }
    this.compWorkletReady = false;
    this.compWorkletCtx = null;
    this.riffCache = {};
    this.cabIrCache.clear();
    this.reverbIrCache.clear();
    if (wasPlaying && this.lastPreset && this.lastOrion) {
      if (wasLive && prevDeviceId) {
        await this.startLiveInput(
          this.lastPreset,
          this.lastOrion,
          this.lastMaster,
          this.lastSaidaMono,
          this.lastIrs,
          prevDeviceId
        );
      } else if (!wasLive) {
        await this.start(
          this.lastPreset,
          this.lastOrion,
          this.lastMaster,
          this.lastSaidaMono,
          this.lastIrs
        );
      }
    }
  }

  public async listAudioInputs(): Promise<{ deviceId: string; label: string }[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    const list = await navigator.mediaDevices.enumerateDevices();
    return list
      .filter((d) => d.kind === 'audioinput')
      .map((d) => ({
        deviceId: d.deviceId,
        label: d.label || '',
      }));
  }

  public async listAudioOutputs(): Promise<AudioOutputDevice[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    const list = await navigator.mediaDevices.enumerateDevices();
    return list
      .filter((d) => d.kind === 'audiooutput')
      .map((d) => ({
        deviceId: d.deviceId,
        label: d.label || '',
      }));
  }

  public supportsSinkSelection(): boolean {
    if (this.ctx && typeof (this.ctx as SinkAudioContext).setSinkId === 'function') {
      return true;
    }
    return (
      typeof AudioContext !== 'undefined' &&
      typeof (AudioContext.prototype as unknown as SinkAudioContext).setSinkId === 'function'
    );
  }

  public async setOutputSinkId(deviceId: string): Promise<boolean> {
    this.sinkId = deviceId;
    if (!this.ctx) return this.supportsSinkSelection();
    const sinkCtx = this.ctx as SinkAudioContext;
    if (typeof sinkCtx.setSinkId !== 'function') return false;
    try {
      await sinkCtx.setSinkId(deviceId);
      return true;
    } catch {
      return false;
    }
  }

  public async measureRoundTripLatency(): Promise<RoundTripProbeResult> {
    const ctx = this.ctx;
    if (!ctx || !this.liveInputActive || !this.liveSourceNode) {
      return {
        ok: false,
        latencyMs: null,
        peakSample: null,
        confidence: 0,
        message: 'Ative a entrada ao vivo da Cuvave para medir a latência ida-e-volta.',
      };
    }

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return {
          ok: false,
          latencyMs: null,
          peakSample: null,
          confidence: 0,
          message: 'Não foi possível ativar o AudioContext para medição.',
        };
      }
    }

    const sr = ctx.sampleRate;
    const probe = generateProbeBurst(sr, 2.5, 2200, 0.35);
    const captureLen = Math.round(sr * 0.38);
    const recorded = new Float32Array(captureLen);
    const liveSrc = this.liveSourceNode;

    const proc = ctx.createScriptProcessor(256, 1, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    const burstBuf = ctx.createBuffer(1, probe.length, sr);
    burstBuf.getChannelData(0).set(probe);
    const burstSrc = ctx.createBufferSource();
    burstSrc.buffer = burstBuf;

    let writePos = 0;
    let firstChunkTime: number | null = null;
    let burstStartTime = 0;
    let settled = false;

    return await new Promise<RoundTripProbeResult>((resolve) => {
      let timeoutId = 0;

      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        proc.onaudioprocess = null;
        try {
          liveSrc.disconnect(proc);
        } catch {
          // ignore
        }
        try {
          proc.disconnect();
        } catch {
          // ignore
        }
        try {
          silentGain.disconnect();
        } catch {
          // ignore
        }
        try {
          burstSrc.stop();
        } catch {
          // ignore
        }
        try {
          burstSrc.disconnect();
        } catch {
          // ignore
        }

        const slice = recorded.subarray(0, writePos);
        const res = findRoundTripLatencyMs(slice, probe, sr, { minLagMs: 1, maxLagMs: 350 });
        if (!res.ok || res.peakSample == null) {
          resolve(res);
          return;
        }
        const offsetSamples =
          firstChunkTime != null ? Math.round((burstStartTime - firstChunkTime) * sr) : 0;
        const correctedLag = Math.max(0, res.peakSample - Math.max(0, offsetSamples));
        const correctedMs = Math.round((correctedLag / sr) * 10000) / 10;
        resolve({
          ...res,
          peakSample: correctedLag,
          latencyMs: correctedMs,
          message: `Ida-e-volta real: ${correctedMs.toFixed(1)} ms (${correctedLag} amostras · SNR ${res.confidence.toFixed(1)}x)`,
        });
      };

      proc.onaudioprocess = (ev: AudioProcessingEvent) => {
        if (settled) return;
        if (firstChunkTime === null) {
          firstChunkTime = ev.playbackTime;
          burstStartTime = ctx.currentTime;
          try {
            burstSrc.start(burstStartTime);
          } catch {
            finish();
            return;
          }
        }
        const ch = ev.inputBuffer.getChannelData(0);
        const remaining = captureLen - writePos;
        const copyLen = Math.min(remaining, ch.length);
        if (copyLen > 0) {
          recorded.set(ch.subarray(0, copyLen), writePos);
          writePos += copyLen;
        }
        if (writePos >= captureLen) {
          finish();
        }
      };

      liveSrc.connect(proc);
      proc.connect(silentGain);
      silentGain.connect(ctx.destination);
      burstSrc.connect(ctx.destination);

      timeoutId = window.setTimeout(finish, 850);
    });
  }

  // Solicita permissao apenas para ler os nomes dos dispositivos USB, encerrando o stream imediatamente sem tocar audio
  public async probeAudioPermission(): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Entrada de áudio ao vivo não suportada neste navegador.');
    }
    const probeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    probeStream.getTracks().forEach((t) => t.stop());
  }

  private releaseLiveSource() {
    if (this.liveSourceNode) {
      try {
        this.liveSourceNode.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.liveSourceNode = null;
    }
    this.liveSourceStream = null;
  }

  private stopLiveStream() {
    this.releaseLiveSource();
    if (this.liveStream) {
      this.liveStream.getTracks().forEach((t) => t.stop());
      this.liveStream = null;
    }
    this.liveInputActive = false;
  }

  public async setAudioFile(file: File): Promise<string> {
    this.stopLiveStream();
    const ctx = this.ensureContext();
    const arr = await file.arrayBuffer();
    this.customAudioBuffer = await ctx.decodeAudioData(arr);
    this.playbackStartOffset = 0;
    this.lastStructureKey = '';
    if (this.isPlaying) {
      await this.restart();
    }
    return file.name;
  }

  public clearCustomAudioFile() {
    this.customAudioBuffer = null;
    this.playbackStartOffset = 0;
    this.lastStructureKey = '';
    if (this.isPlaying) {
      void this.restart();
    }
  }

  public async setRiffStyle(style: RiffStyle) {
    this.stopLiveStream();
    this.activeStyle = style;
    this.customAudioBuffer = null;
    this.playbackStartOffset = 0;
    this.lastStructureKey = '';
    if (this.isPlaying) {
      await this.restart();
    }
  }

  private async loadCompWorklet(ctx: AudioContext): Promise<void> {
    if (this.compWorkletCtx === ctx && this.compWorkletReady) return;
    const ok = await ensureZeroLatencyCompWorklet(ctx);
    if (this.ctx === ctx) {
      const changed = this.compWorkletReady !== ok || this.compWorkletCtx !== ctx;
      this.compWorkletCtx = ctx;
      this.compWorkletReady = ok;
      if (ok && changed && this.isPlaying && this.lastOrion?.compOn && this.lastPreset) {
        const offset = this.currentOffset(ctx);
        this.buildAndPlay(
          ctx,
          this.lastPreset,
          this.lastOrion,
          this.lastMaster,
          this.lastSaidaMono,
          this.lastIrs,
          offset
        );
      }
    }
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext({
        sampleRate: SAMPLE_RATE,
        latencyHint: resolveCtxLatencyHint(this.latencyHint),
      });
      this.compWorkletReady = false;
      this.compWorkletCtx = null;
      if (this.sinkId) {
        const sinkCtx = this.ctx as SinkAudioContext;
        if (typeof sinkCtx.setSinkId === 'function') {
          void sinkCtx.setSinkId(this.sinkId).catch(() => {
            // ignore unavailable persisted sink
          });
        }
      }
      void this.loadCompWorklet(this.ctx);
    }
    return this.ctx;
  }

  private getSourceBuffer(ctx: AudioContext): AudioBuffer {
    if (this.customAudioBuffer) return this.customAudioBuffer;
    let buf = this.riffCache[this.activeStyle];
    if (!buf) {
      buf = createRiffBuffer(ctx, this.activeStyle);
      this.riffCache[this.activeStyle] = buf;
    }
    return buf;
  }

  private buildStructureKey(
    preset: Cb2Preset,
    orion: OrionExtension,
    saidaMono: boolean,
    irSlots: CustomIrSlot[]
  ): string {
    const activeIr = irSlots.find((s) => s.slot === preset.cabSlot);
    const irHash = activeIr
      ? `${activeIr.taps[0]?.toFixed(4) ?? 0},${activeIr.taps[8]?.toFixed(4) ?? 0},${activeIr.taps[32]?.toFixed(4) ?? 0},${activeIr.taps[128]?.toFixed(4) ?? 0}`
      : '0';
    const irSig = activeIr
      ? `${activeIr.slot}:${activeIr.isCustomWav ? 1 : 0}:${activeIr.minPhase ? 1 : 0}:${activeIr.energyKeptPct ?? 0}:${activeIr.fileName}:${activeIr.sampleRateOriginal}:${irHash}`
      : 'none';
    return [
      this.liveInputActive ? `live:${this.liveDeviceId}` : this.customAudioBuffer ? 'custom' : this.activeStyle,
      orion.gateOn ? 1 : 0,
      orion.compOn ? 1 : 0,
      orion.boostOn ? 1 : 0,
      orion.octOn ? 1 : 0,
      orion.driveOn ? 1 : 0,
      orion.driveModel,
      orion.delayWide ? 1 : 0,
      preset.ativos,
      preset.ordem.join(','),
      preset.ampType,
      preset.ampFlags,
      preset.cabSlot,
      irSig,
      preset.modTipo,
      preset.modFlags,
      preset.modLfoForma,
      preset.dlyTipo,
      preset.dlyFlags,
      preset.revTipo,
      preset.revFlags,
      preset.revDecay,
      saidaMono ? 1 : 0,
    ].join('|');
  }

  private currentOffset(ctx: AudioContext): number {
    if (!this.isPlaying || this.liveInputActive || this.activeBufferDuration <= 0) return 0;
    const elapsed = Math.max(0, ctx.currentTime - this.playbackStartCtxTime);
    return (this.playbackStartOffset + elapsed) % this.activeBufferDuration;
  }

  private teardownGraph() {
    try {
      this.sourceNode?.stop();
    } catch {
      // ignore if already stopped
    }
    this.sourceNode?.disconnect();
    this.sourceNode = null;
    if (this.liveSourceNode) {
      try {
        this.liveSourceNode.disconnect();
      } catch {
        // ignore disconnect errors
      }
    }
    for (const osc of this.oscillators) {
      try {
        osc.stop();
      } catch {
        // ignore
      }
      osc.disconnect();
    }
    this.oscillators = [];
    for (const n of this.nodesToDispose) {
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    }
    this.nodesToDispose = [];
    this.liveUpdaters = [];
  }

  public async start(
    preset: Cb2Preset,
    orion: OrionExtension,
    masterGlobal: number,
    saidaMono: boolean,
    irSlots: CustomIrSlot[]
  ) {
    this.stopLiveStream();
    this.lastPreset = preset;
    this.lastOrion = orion;
    this.lastMaster = masterGlobal;
    this.lastSaidaMono = saidaMono;
    this.lastIrs = irSlots;

    const ctx = this.ensureContext();
    await this.loadCompWorklet(ctx);
    this.playbackStartOffset = 0;
    this.buildAndPlay(ctx, preset, orion, masterGlobal, saidaMono, irSlots, 0);
    this.isPlaying = true;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // will resume on next user gesture via resumeIfNeeded()
      });
    }
  }

  public async startLiveInput(
    preset: Cb2Preset,
    orion: OrionExtension,
    masterGlobal: number,
    saidaMono: boolean,
    irSlots: CustomIrSlot[],
    deviceId: string,
    onEnded?: () => void
  ) {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Entrada de áudio ao vivo não suportada neste navegador.');
    }
    if (!deviceId || deviceId === 'default' || deviceId === 'communications') {
      throw new Error('Cuvave / Cube Baby não selecionada. Conexão bloqueada para outras entradas.');
    }
    this.stopLiveStream();
    const audioConstraints: MediaTrackConstraints & { latency?: number | ConstrainDouble } = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      latency: { ideal: 0 },
      sampleRate: { ideal: SAMPLE_RATE },
      channelCount: { ideal: 1 },
      deviceId: { exact: deviceId },
    };
    const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
    this.liveStream = stream;
    this.liveInputActive = true;
    this.liveDeviceId = deviceId;

    for (const track of stream.getAudioTracks()) {
      track.onended = () => {
        if (this.liveStream === stream) {
          this.stop();
          onEnded?.();
        }
      };
    }

    this.lastPreset = preset;
    this.lastOrion = orion;
    this.lastMaster = masterGlobal;
    this.lastSaidaMono = saidaMono;
    this.lastIrs = irSlots;

    const ctx = this.ensureContext();
    await this.loadCompWorklet(ctx);
    this.playbackStartOffset = 0;
    this.buildAndPlay(ctx, preset, orion, masterGlobal, saidaMono, irSlots, 0);
    this.isPlaying = true;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // will resume on next user gesture via resumeIfNeeded()
      });
    }
  }

  public stop() {
    this.teardownGraph();
    this.stopLiveStream();
    this.isPlaying = false;
    this.playbackStartOffset = 0;
    this.lastStructureKey = '';
    this.inClipHoldUntil = 0;
    this.outClipHoldUntil = 0;
  }

  public async resumeIfNeeded() {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public async restart() {
    if (!this.lastPreset || !this.lastOrion) return;
    if (this.liveInputActive) {
      if (!this.liveDeviceId) {
        this.stop();
        return;
      }
      await this.startLiveInput(
        this.lastPreset,
        this.lastOrion,
        this.lastMaster,
        this.lastSaidaMono,
        this.lastIrs,
        this.liveDeviceId
      );
      return;
    }
    await this.start(
      this.lastPreset,
      this.lastOrion,
      this.lastMaster,
      this.lastSaidaMono,
      this.lastIrs
    );
  }

  public update(
    preset: Cb2Preset,
    orion: OrionExtension,
    masterGlobal: number,
    saidaMono: boolean,
    irSlots: CustomIrSlot[]
  ) {
    this.lastPreset = preset;
    this.lastOrion = orion;
    this.lastMaster = masterGlobal;
    this.lastSaidaMono = saidaMono;
    this.lastIrs = irSlots;
    if (!this.isPlaying || !this.ctx) return;

    const nextKey = this.buildStructureKey(preset, orion, saidaMono, irSlots);
    if (nextKey === this.lastStructureKey && this.liveUpdaters.length > 0) {
      for (const fn of this.liveUpdaters) {
        fn(preset, orion, masterGlobal, false);
      }
      return;
    }

    const offset = this.currentOffset(this.ctx);
    this.buildAndPlay(this.ctx, preset, orion, masterGlobal, saidaMono, irSlots, offset);
  }

  public readMeters(): EngineMeters {
    const peak = (an: AnalyserNode | null): number => {
      if (!an || !this.isPlaying) return 0;
      an.getFloatTimeDomainData(this.meterBuf);
      let mx = 0;
      for (let i = 0; i < this.meterBuf.length; i++) {
        const a = Math.abs(this.meterBuf[i]);
        if (a > mx) mx = a;
      }
      return Math.min(1, mx);
    };
    const now = performance.now();
    const inPeak = peak(this.inAnalyser);
    const outL = peak(this.outLAnalyser);
    const outR = peak(this.outRAnalyser);
    if (inPeak >= 0.96) this.inClipHoldUntil = now + 350;
    if (outL >= 0.97 || outR >= 0.97) this.outClipHoldUntil = now + 350;

    return {
      inPeak,
      outL,
      outR,
      inClip: inPeak >= 0.96 || now < this.inClipHoldUntil,
      outClip: outL >= 0.97 || outR >= 0.97 || now < this.outClipHoldUntil,
    };
  }

  private buildAndPlay(
    ctx: AudioContext,
    preset: Cb2Preset,
    orion: OrionExtension,
    masterGlobal: number,
    saidaMono: boolean,
    irSlots: CustomIrSlot[],
    startOffset: number
  ) {
    this.teardownGraph();
    this.lastStructureKey = this.buildStructureKey(preset, orion, saidaMono, irSlots);

    const setParam = (param: AudioParam, value: number, immediate: boolean) => {
      if (immediate) {
        param.setValueAtTime(value, ctx.currentTime);
      } else {
        param.setTargetAtTime(value, ctx.currentTime, 0.015);
      }
    };

    const reg = <T extends AudioNode>(node: T): T => {
      this.nodesToDispose.push(node);
      return node;
    };

    let inputNode: AudioNode;
    let srcToStart: AudioBufferSourceNode | null = null;
    let safeOffset = 0;

    if (this.liveInputActive && this.liveStream) {
      if (!this.liveSourceNode || this.liveSourceStream !== this.liveStream) {
        this.releaseLiveSource();
        this.liveSourceNode = ctx.createMediaStreamSource(this.liveStream);
        this.liveSourceStream = this.liveStream;
      }
      inputNode = this.liveSourceNode;
    } else {
      const src = ctx.createBufferSource();
      const srcBuf = this.getSourceBuffer(ctx);
      src.buffer = srcBuf;
      src.loop = true;
      this.sourceNode = src;
      this.activeBufferDuration = srcBuf.duration || 4.0;
      safeOffset = startOffset % this.activeBufferDuration;
      srcToStart = src;
      inputNode = src;
    }

    // 1. ESTAGIO DE ENTRADA (Pickup -> Codec PGA Gain -> Hard Clip ADC -> Input Trim Digital)
    const pickupGainMap = { single: 0.72, humbucker: 1.25, active: 1.75 } as const;
    const pickupStage = reg(ctx.createGain());
    const applyPickup = (_p: Cb2Preset, o: OrionExtension, _m: number, imm: boolean) => {
      const base = this.liveInputActive ? 1.0 : pickupGainMap[o.pickupProfile];
      setParam(pickupStage.gain, base * (o.adcCodecGain / 75), imm);
    };
    applyPickup(preset, orion, masterGlobal, true);
    this.liveUpdaters.push(applyPickup);

    const adcLimiter = reg(ctx.createWaveShaper());
    adcLimiter.curve = makeAdcClipCurve();

    const inAnalyser = reg(ctx.createAnalyser());
    inAnalyser.fftSize = 512;
    this.inAnalyser = inAnalyser;

    const trimStage = reg(ctx.createGain());
    const applyTrim = (_p: Cb2Preset, o: OrionExtension, _m: number, imm: boolean) =>
      setParam(trimStage.gain, Math.pow(10, o.inputTrimDb / 20), imm);
    applyTrim(preset, orion, masterGlobal, true);
    this.liveUpdaters.push(applyTrim);

    inputNode.connect(pickupStage);
    pickupStage.connect(adcLimiter);
    adcLimiter.connect(inAnalyser);
    adcLimiter.connect(trimStage);

    // Mantemos sinais L e R como dois canais para respeitar o colapso mono real antes de AMP/IR
    let curL: AudioNode = trimStage;
    let curR: AudioNode = trimStage;
    let isStereo = false;

    const collapseToMono = () => {
      if (!isStereo) return;
      const sum = reg(ctx.createGain());
      sum.gain.value = 0.5;
      curL.connect(sum);
      curR.connect(sum);
      curL = sum;
      curR = sum;
      isStereo = false;
    };

    // 2. PRE-FX (Gate -> Compressor -> Boost -> Sub-Octaver Mono OC-2)
    if (orion.gateOn) {
      const hpfGate = reg(ctx.createBiquadFilter());
      hpfGate.type = 'highpass';
      const applyGate = (_p: Cb2Preset, o: OrionExtension, _m: number, imm: boolean) =>
        setParam(hpfGate.frequency, Math.max(25, 110 + o.gateThresholdDb), imm);
      applyGate(preset, orion, masterGlobal, true);
      this.liveUpdaters.push(applyGate);
      curL.connect(hpfGate);
      curL = hpfGate;
      curR = hpfGate;
    }

    if (orion.compOn) {
      let compNode: AudioNode | null = null;
      if (this.compWorkletReady && this.compWorkletCtx === ctx && typeof AudioWorkletNode !== 'undefined') {
        try {
          const workletComp = reg(
            new AudioWorkletNode(ctx, ZERO_LATENCY_COMP_PROCESSOR_NAME, {
              numberOfInputs: 1,
              numberOfOutputs: 1,
              outputChannelCount: [1],
            })
          );
          const threshParam = workletComp.parameters.get('threshold');
          const ratioParam = workletComp.parameters.get('ratio');
          const kneeParam = workletComp.parameters.get('knee');
          const atkParam = workletComp.parameters.get('attack');
          const relParam = workletComp.parameters.get('release');
          const makeupParam = workletComp.parameters.get('makeup');
          const applyWorkletComp = (_p: Cb2Preset, o: OrionExtension, _m: number, imm: boolean) => {
            if (threshParam) setParam(threshParam, -10 - (o.compAmount / 100) * 32, imm);
            if (ratioParam) setParam(ratioParam, 2 + (o.compAmount / 100) * 8, imm);
            if (kneeParam) setParam(kneeParam, 6, imm);
            if (atkParam) setParam(atkParam, 0.008, imm);
            if (relParam) setParam(relParam, 0.14, imm);
            if (makeupParam) setParam(makeupParam, Math.pow(10, o.compLevelDb / 20), imm);
          };
          applyWorkletComp(preset, orion, masterGlobal, true);
          this.liveUpdaters.push(applyWorkletComp);
          curL.connect(workletComp);
          compNode = workletComp;
        } catch {
          this.compWorkletReady = false;
          compNode = null;
        }
      }

      if (compNode) {
        curL = compNode;
        curR = compNode;
      } else {
        const comp = reg(ctx.createDynamicsCompressor());
        comp.attack.value = 0.008;
        comp.release.value = 0.14;
        const compLevel = reg(ctx.createGain());
        const applyComp = (_p: Cb2Preset, o: OrionExtension, _m: number, imm: boolean) => {
          setParam(comp.threshold, -10 - (o.compAmount / 100) * 32, imm);
          setParam(comp.ratio, 2 + (o.compAmount / 100) * 8, imm);
          setParam(compLevel.gain, Math.pow(10, o.compLevelDb / 20), imm);
        };
        applyComp(preset, orion, masterGlobal, true);
        this.liveUpdaters.push(applyComp);
        curL.connect(comp);
        comp.connect(compLevel);
        curL = compLevel;
        curR = compLevel;
      }
    }

    if (orion.boostOn) {
      const boost = reg(ctx.createGain());
      const applyBoost = (_p: Cb2Preset, o: OrionExtension, _m: number, imm: boolean) =>
        setParam(boost.gain, Math.pow(10, o.boostDb / 20), imm);
      applyBoost(preset, orion, masterGlobal, true);
      this.liveUpdaters.push(applyBoost);
      curL.connect(boost);
      curL = boost;
      curR = boost;
    }

    if (orion.octOn) {
      // Sub-oitava monofonica estilo OC-2 (filtro passa-baixas + saturacao sub-harmonica controlada)
      const dryGain = reg(ctx.createGain());
      const subLp = reg(ctx.createBiquadFilter());
      subLp.type = 'lowpass';
      subLp.frequency.value = 220;
      const subShaper = reg(ctx.createWaveShaper());
      subShaper.curve = makeDriveCurve(4.5, 0.45);
      const subOutLp = reg(ctx.createBiquadFilter());
      subOutLp.type = 'lowpass';
      subOutLp.frequency.value = 280;
      const subGain = reg(ctx.createGain());

      const applyOct = (_p: Cb2Preset, o: OrionExtension, _m: number, imm: boolean) => {
        setParam(dryGain.gain, o.octDryMix / 100, imm);
        setParam(subGain.gain, (o.octSubMix / 100) * 0.85, imm);
      };
      applyOct(preset, orion, masterGlobal, true);
      this.liveUpdaters.push(applyOct);

      const octSum = reg(ctx.createGain());
      curL.connect(dryGain);
      dryGain.connect(octSum);
      curL.connect(subLp);
      subLp.connect(subShaper);
      subShaper.connect(subOutLp);
      subOutLp.connect(subGain);
      subGain.connect(octSum);
      curL = octSum;
      curR = octSum;
    }

    // 2B. STOMPBOX OVERDRIVE / DISTORTION / FUZZ (Núcleo 0 antes do Amp)
    if (orion.driveOn) {
      collapseToMono();
      const model = orion.driveModel || 'ts808';

      // Pre-voicing caracteristico de cada circuito antes da clipagem
      const preHp = reg(ctx.createBiquadFilter());
      preHp.type = 'highpass';
      preHp.frequency.value =
        model === 'ts808' ? 240 : model === 'sd1' ? 180 : model === 'fuzz' ? 65 : 105;

      const preVoice = reg(ctx.createBiquadFilter());
      preVoice.type = 'peaking';
      if (model === 'ts808') {
        preVoice.frequency.value = 720;
        preVoice.Q.value = 0.85;
        preVoice.gain.value = 5.5;
      } else if (model === 'sd1') {
        preVoice.frequency.value = 920;
        preVoice.Q.value = 0.8;
        preVoice.gain.value = 4.2;
      } else if (model === 'ds1') {
        preVoice.frequency.value = 850;
        preVoice.Q.value = 1.0;
        preVoice.gain.value = -3.0;
      } else if (model === 'rat') {
        preVoice.frequency.value = 1250;
        preVoice.Q.value = 0.9;
        preVoice.gain.value = 3.5;
      } else {
        preVoice.frequency.value = 1000;
        preVoice.Q.value = 0.9;
        preVoice.gain.value = -5.5;
      }

      const drivePreGain = reg(ctx.createGain());
      const shaper1 = reg(ctx.createWaveShaper());
      shaper1.curve = makeStompDriveCurve(model);
      shaper1.oversample = this.latencyHint === 'ultra-low' ? 'none' : '2x';

      const toneLp = reg(ctx.createBiquadFilter());
      toneLp.type = 'lowpass';
      toneLp.Q.value = model === 'ds1' ? 0.9 : 0.7;

      const toneTilt = reg(ctx.createBiquadFilter());
      toneTilt.type = 'highshelf';
      toneTilt.frequency.value = model === 'fuzz' ? 1400 : 2100;

      const driveLevelGain = reg(ctx.createGain());

      const applyDrive = (_p: Cb2Preset, o: OrionExtension, _m: number, imm: boolean) => {
        const g = o.driveGain / 100;
        const t = o.driveTone / 100;
        const lvl = o.driveLevel / 100;
        const m = o.driveModel || 'ts808';

        const gainMult =
          m === 'ts808'
            ? 1.4 + g * 8.5
            : m === 'sd1'
            ? 1.5 + g * 9.5
            : m === 'ds1'
            ? 2.2 + g * 14.0
            : m === 'rat'
            ? 2.4 + g * 16.0
            : 3.5 + g * 20.0;

        const lpHz =
          m === 'rat'
            ? 1100 + t * 5200
            : m === 'fuzz'
            ? 1400 + t * 4400
            : 1800 + t * 5600;

        const tiltDb = (t - 0.5) * (m === 'ds1' || m === 'fuzz' ? 11 : 7);
        const makeup = m === 'fuzz' ? 0.42 : m === 'rat' || m === 'ds1' ? 0.48 : 0.65;

        setParam(drivePreGain.gain, gainMult, imm);
        setParam(toneLp.frequency, lpHz, imm);
        setParam(toneTilt.gain, tiltDb, imm);
        setParam(driveLevelGain.gain, (0.12 + lvl * 1.45) * makeup, imm);
      };
      applyDrive(preset, orion, masterGlobal, true);
      this.liveUpdaters.push(applyDrive);

      curL.connect(preHp);
      preHp.connect(preVoice);
      preVoice.connect(drivePreGain);
      drivePreGain.connect(shaper1);

      if (model === 'fuzz') {
        const interHp = reg(ctx.createBiquadFilter());
        interHp.type = 'highpass';
        interHp.frequency.value = 110;
        const shaper2 = reg(ctx.createWaveShaper());
        shaper2.curve = makeStompDriveCurve('ds1');
        shaper2.oversample = this.latencyHint === 'ultra-low' ? 'none' : '2x';
        shaper1.connect(interHp);
        interHp.connect(shaper2);
        shaper2.connect(toneLp);
      } else {
        shaper1.connect(toneLp);
      }

      toneLp.connect(toneTilt);
      toneTilt.connect(driveLevelGain);
      curL = driveLevelGain;
      curR = driveLevelGain;
    }

    // 3. CADEIA LIVRE DE 5 BLOCOS NA ORDEM EXATA (ordem[0..4])
    const order = cb2SanitizeOrder(preset.ordem);

    for (const blk of order) {
      const active = !!(preset.ativos & (1 << blk));
      if (!active) continue;

      if (blk === 0) {
        // AMP (Mono) com voicing distinto para cada um dos 9 modelos
        collapseToMono();
        const voice = AMP_VOICINGS[preset.ampType] ?? AMP_VOICINGS[0];

        const preHp = reg(ctx.createBiquadFilter());
        preHp.type = 'highpass';
        preHp.frequency.value = voice.preHpHz;

        const preShape = reg(ctx.createBiquadFilter());
        preShape.type = 'peaking';
        preShape.frequency.value = voice.preShapeHz;
        preShape.Q.value = voice.preShapeQ;
        preShape.gain.value = voice.preShapeDb;

        const pre = reg(ctx.createGain());
        const applyPreGain = (p: Cb2Preset, _o: OrionExtension, _m: number, imm: boolean) => {
          const v = AMP_VOICINGS[p.ampType] ?? AMP_VOICINGS[0];
          setParam(pre.gain, v.driveMin + (p.ampGain / 100) * v.driveScale, imm);
        };
        applyPreGain(preset, orion, masterGlobal, true);
        this.liveUpdaters.push(applyPreGain);

        const shaper = reg(ctx.createWaveShaper());
        shaper.curve = makeDriveCurve(voice.curveK, voice.asym);
        shaper.oversample = this.latencyHint === 'ultra-low' ? 'none' : '2x';

        const postPres = reg(ctx.createBiquadFilter());
        postPres.type = 'peaking';
        postPres.frequency.value = voice.postPresHz;
        postPres.Q.value = 0.75;
        postPres.gain.value = voice.postPresDb;

        curL.connect(preHp);
        preHp.connect(preShape);
        preShape.connect(pre);
        pre.connect(shaper);
        shaper.connect(postPres);
        let ampOut: AudioNode = postPres;

        if (preset.ampFlags & 1) {
          // EQ 3 Bandas RBJ (120 / 750 / 3k Hz +-12 dB)
          const bass = reg(ctx.createBiquadFilter());
          bass.type = 'lowshelf';
          bass.frequency.value = 120;

          const mid = reg(ctx.createBiquadFilter());
          mid.type = 'peaking';
          mid.frequency.value = 750;
          mid.Q.value = 0.9;

          const treb = reg(ctx.createBiquadFilter());
          treb.type = 'highshelf';
          treb.frequency.value = 3000;

          const applyEq = (p: Cb2Preset, _o: OrionExtension, _m: number, imm: boolean) => {
            setParam(bass.gain, (p.ampBass - 50) * 0.24, imm);
            setParam(mid.gain, (p.ampMid - 50) * 0.24, imm);
            setParam(treb.gain, (p.ampTreble - 50) * 0.24, imm);
          };
          applyEq(preset, orion, masterGlobal, true);
          this.liveUpdaters.push(applyEq);

          ampOut.connect(bass);
          bass.connect(mid);
          mid.connect(treb);
          ampOut = treb;
        } else {
          // Tone de Fabrica (0..15)
          const tone = reg(ctx.createBiquadFilter());
          tone.type = 'highshelf';
          tone.frequency.value = 1800;
          const applyToneFab = (p: Cb2Preset, _o: OrionExtension, _m: number, imm: boolean) =>
            setParam(tone.gain, (p.ampToneFab - 7.5) * 1.1, imm);
          applyToneFab(preset, orion, masterGlobal, true);
          this.liveUpdaters.push(applyToneFab);
          ampOut.connect(tone);
          ampOut = tone;
        }

        const masterAmp = reg(ctx.createGain());
        const applyAmpMaster = (p: Cb2Preset, _o: OrionExtension, _m: number, imm: boolean) => {
          const v = AMP_VOICINGS[p.ampType] ?? AMP_VOICINGS[0];
          const masterDb = p.ampMaster <= 50 ? (p.ampMaster - 50) * 0.48 : (p.ampMaster - 50) * 0.24;
          setParam(masterAmp.gain, Math.pow(10, masterDb / 20) * v.masterScale, imm);
        };
        applyAmpMaster(preset, orion, masterGlobal, true);
        this.liveUpdaters.push(applyAmpMaster);

        ampOut.connect(masterAmp);
        curL = masterAmp;
        curR = masterAmp;
      } else if (blk === 1 && preset.cabSlot > 0) {
        // IR CAB (Mono 512 taps)
        collapseToMono();
        const found = irSlots.find((s) => s.slot === preset.cabSlot);
        if (found) {
          const irHash = `${found.taps[0]?.toFixed(4) ?? 0},${found.taps[8]?.toFixed(4) ?? 0},${found.taps[32]?.toFixed(4) ?? 0},${found.taps[128]?.toFixed(4) ?? 0}`;
          const cacheKey = `${found.slot}:${found.isCustomWav ? 1 : 0}:${found.minPhase ? 1 : 0}:${found.fileName}:${irHash}`;
          let irBuf = this.cabIrCache.get(cacheKey);
          if (!irBuf) {
            irBuf = ctx.createBuffer(1, 512, SAMPLE_RATE);
            irBuf.getChannelData(0).set(found.taps);
            if (this.cabIrCache.size >= 16) {
              const firstKey = this.cabIrCache.keys().next().value;
              if (firstKey !== undefined) this.cabIrCache.delete(firstKey);
            }
            this.cabIrCache.set(cacheKey, irBuf);
          }
          const conv = reg(ctx.createConvolver());
          conv.normalize = false;
          conv.buffer = irBuf;
          const makeup = reg(ctx.createGain());
          makeup.gain.value = 1.45;
          curL.connect(conv);
          conv.connect(makeup);
          curL = makeup;
          curR = makeup;
        }
      } else if (blk === 2) {
        // MOD (7 tipos)
        const modStereo = !!(preset.modFlags & 1);

        if (preset.modTipo === 1) {
          // Tremolo / Auto-Pan
          const lfoL = ctx.createOscillator();
          const lfoR = ctx.createOscillator();
          this.oscillators.push(lfoL, lfoR);
          lfoL.type = preset.modLfoForma > 66 ? 'sawtooth' : preset.modLfoForma > 33 ? 'triangle' : 'sine';
          lfoR.type = lfoL.type;

          const gL = reg(ctx.createGain());
          const gR = reg(ctx.createGain());
          const depthL = reg(ctx.createGain());
          const depthR = reg(ctx.createGain());

          const applyTrem = (p: Cb2Preset, _o: OrionExtension, _m: number, imm: boolean) => {
            const rateHz = 0.2 + (p.modRate / 100) * 6.5;
            const modAmt = (p.modDepth / 100) * 0.48 * (p.modMix / 100);
            setParam(lfoL.frequency, rateHz, imm);
            setParam(lfoR.frequency, rateHz, imm);
            setParam(gL.gain, 1 - modAmt, imm);
            setParam(gR.gain, 1 - modAmt, imm);
            setParam(depthL.gain, modAmt, imm);
            setParam(depthR.gain, modStereo ? -modAmt : modAmt, imm);
          };
          applyTrem(preset, orion, masterGlobal, true);
          this.liveUpdaters.push(applyTrem);

          lfoL.connect(depthL);
          depthL.connect(gL.gain);
          lfoR.connect(depthR);
          depthR.connect(gR.gain);
          lfoL.start();
          lfoR.start();

          curL.connect(gL);
          curR.connect(gR);
          curL = gL;
          curR = gR;
          if (modStereo) isStereo = true;
        } else if (preset.modTipo === 2 || preset.modTipo === 3 || preset.modTipo === 4) {
          // Phaser / Auto-Wah / Sweep Filter
          const fltL = reg(ctx.createBiquadFilter());
          const fltR = reg(ctx.createBiquadFilter());
          fltL.type = preset.modTipo === 2 ? 'allpass' : 'bandpass';
          fltR.type = fltL.type;
          fltL.Q.value = preset.modTipo === 2 ? 2.5 : 3.2;
          fltR.Q.value = fltL.Q.value;

          const lfo = ctx.createOscillator();
          this.oscillators.push(lfo);
          const dL = reg(ctx.createGain());
          const dR = reg(ctx.createGain());
          const outL = reg(ctx.createGain());
          const outR = reg(ctx.createGain());
          const dryG = reg(ctx.createGain());
          const wetG = reg(ctx.createGain());

          const applySweep = (p: Cb2Preset, _o: OrionExtension, _m: number, imm: boolean) => {
            const mix = p.modMix / 100;
            const rateHz = 0.2 + (p.modRate / 100) * 6.5;
            const depth = p.modDepth / 100;
            const fMin = 120 + (p.modFmin / 100) * 900;
            const fMax = Math.max(fMin + 200, 500 + (p.modFmax / 100) * 4500);
            const span = (fMax - fMin) * 0.45 * depth;
            setParam(fltL.frequency, (fMin + fMax) * 0.5, imm);
            setParam(fltR.frequency, (fMin + fMax) * 0.5, imm);
            setParam(lfo.frequency, rateHz, imm);
            setParam(dL.gain, span, imm);
            setParam(dR.gain, modStereo ? -span : span, imm);
            setParam(dryG.gain, 1 - mix * 0.5, imm);
            setParam(wetG.gain, mix * 0.85, imm);
          };
          applySweep(preset, orion, masterGlobal, true);
          this.liveUpdaters.push(applySweep);

          lfo.connect(dL);
          lfo.connect(dR);
          dL.connect(fltL.frequency);
          dR.connect(fltR.frequency);
          lfo.start();

          curL.connect(dryG);
          dryG.connect(outL);
          curR.connect(dryG);
          dryG.connect(outR);
          curL.connect(fltL);
          fltL.connect(wetG);
          wetG.connect(outL);
          curR.connect(fltR);
          fltR.connect(wetG);
          wetG.connect(outR);
          curL = outL;
          curR = outR;
          if (modStereo) isStereo = true;
        } else {
          // Flanger (0), Chorus (5) ou Dimension (6)
          const isDim = preset.modTipo === 6;
          const dimMode = (preset.modFlags >> 4) & 3;
          const baseDelay = preset.modTipo === 0 ? 0.0025 : isDim ? 0.0055 : 0.011;
          const dlyL = reg(ctx.createDelay(0.05));
          const dlyR = reg(ctx.createDelay(0.05));
          dlyL.delayTime.value = baseDelay;
          dlyR.delayTime.value = baseDelay;

          const lfo = ctx.createOscillator();
          this.oscillators.push(lfo);
          lfo.type = isDim || preset.modLfoForma <= 50 ? 'triangle' : 'sine';

          const gL = reg(ctx.createGain());
          const gR = reg(ctx.createGain());
          const fbL = reg(ctx.createGain());
          const outL = reg(ctx.createGain());
          const outR = reg(ctx.createGain());
          const dryGain = reg(ctx.createGain());
          const wetL = reg(ctx.createGain());
          const wetR = reg(ctx.createGain());

          const applyMod = (p: Cb2Preset, _o: OrionExtension, _m: number, imm: boolean) => {
            const mix = p.modMix / 100;
            const rateHz = 0.2 + (p.modRate / 100) * 6.5;
            const depth = p.modDepth / 100;
            const swing = isDim ? [0.00025, 0.00045, 0.00075, 0.0011][dimMode] : 0.0028 * depth;
            setParam(lfo.frequency, isDim ? [0.35, 0.45, 0.55, 0.7][dimMode] : rateHz, imm);
            setParam(gL.gain, swing, imm);
            setParam(gR.gain, modStereo || isDim ? -swing : swing, imm);
            setParam(fbL.gain, p.modFb > 5 && !isDim ? (p.modFb / 100) * 0.55 : 0, imm);
            setParam(dryGain.gain, 1 - mix * 0.35, imm);
            setParam(wetL.gain, mix * 0.65, imm);
            setParam(wetR.gain, mix * 0.65, imm);
          };
          applyMod(preset, orion, masterGlobal, true);
          this.liveUpdaters.push(applyMod);

          lfo.connect(gL);
          lfo.connect(gR);
          gL.connect(dlyL.delayTime);
          gR.connect(dlyR.delayTime);
          lfo.start();

          dlyL.connect(fbL);
          fbL.connect(dlyL);

          curL.connect(dryGain);
          dryGain.connect(outL);
          curR.connect(dryGain);
          dryGain.connect(outR);
          curL.connect(dlyL);
          dlyL.connect(wetL);
          wetL.connect(outL);
          curR.connect(dlyR);
          dlyR.connect(wetR);
          wetR.connect(outR);

          curL = outL;
          curR = outR;
          if (modStereo || isDim) isStereo = true;
        }
      } else if (blk === 3) {
        // DELAY (Digital / Analog / Tape, Mono / Ping-Pong / Largo)
        const pingPong = !!(preset.dlyFlags & 1);
        const dlyL = reg(ctx.createDelay(1.0));
        const dlyR = reg(ctx.createDelay(1.0));

        const toneFlt = reg(ctx.createBiquadFilter());
        toneFlt.type = 'lowpass';
        toneFlt.frequency.value = preset.dlyTipo === 0 ? 10000 : preset.dlyTipo === 1 ? 2400 : 3600;

        const fbGainL = reg(ctx.createGain());
        const fbGainR = reg(ctx.createGain());
        const outL = reg(ctx.createGain());
        const outR = reg(ctx.createGain());
        const dryL = reg(ctx.createGain());
        const dryR = reg(ctx.createGain());
        const wetL = reg(ctx.createGain());
        const wetR = reg(ctx.createGain());

        const applyDelay = (p: Cb2Preset, o: OrionExtension, _m: number, imm: boolean) => {
          const eff = cb2DelayEffectiveMs(p);
          const dtSec = eff.ms / 1000;
          const fbAmt = (p.dlyFb / 100) * 0.82;
          const mixNorm = p.dlyMix / 100;
          const dryAmt = mixNorm < 0.5 ? 1 : 1 - (mixNorm - 0.5) * 2;
          const wetAmt = mixNorm < 0.5 ? mixNorm * 1.8 : 0.9;
          setParam(dlyL.delayTime, dtSec, imm);
          setParam(
            dlyR.delayTime,
            pingPong ? dtSec : o.delayWide ? Math.min(0.511, dtSec + 0.014) : dtSec,
            imm
          );
          setParam(fbGainL.gain, fbAmt, imm);
          setParam(fbGainR.gain, fbAmt, imm);
          setParam(dryL.gain, dryAmt, imm);
          setParam(dryR.gain, dryAmt, imm);
          setParam(wetL.gain, wetAmt, imm);
          setParam(wetR.gain, wetAmt, imm);
        };
        applyDelay(preset, orion, masterGlobal, true);
        this.liveUpdaters.push(applyDelay);

        if (pingPong) {
          dlyL.connect(toneFlt);
          toneFlt.connect(fbGainL);
          fbGainL.connect(dlyR);
          dlyR.connect(fbGainR);
          fbGainR.connect(dlyL);
          curL.connect(dlyL);
        } else {
          dlyL.connect(toneFlt);
          toneFlt.connect(fbGainL);
          fbGainL.connect(dlyL);
          dlyR.connect(fbGainR);
          fbGainR.connect(dlyR);
          curL.connect(dlyL);
          curR.connect(dlyR);
        }

        curL.connect(dryL);
        dryL.connect(outL);
        curR.connect(dryR);
        dryR.connect(outR);
        dlyL.connect(wetL);
        wetL.connect(outL);
        dlyR.connect(wetR);
        wetR.connect(outR);

        curL = outL;
        curR = outR;
        if (pingPong || orion.delayWide) isStereo = true;
      } else if (blk === 4) {
        // REVERB (Room, Hall, Plate, Spring, Cloud — Estereo Largo)
        const revStereo = !!(preset.revFlags & 1);
        const conv = reg(ctx.createConvolver());
        const revKey = `${preset.revTipo}:${preset.revDecay}:${revStereo ? 1 : 0}`;
        let revBuf = this.reverbIrCache.get(revKey);
        if (!revBuf) {
          revBuf = buildReverbIr(ctx, preset.revTipo, preset.revDecay, revStereo);
          if (this.reverbIrCache.size >= 12) {
            const firstKey = this.reverbIrCache.keys().next().value;
            if (firstKey !== undefined) this.reverbIrCache.delete(firstKey);
          }
          this.reverbIrCache.set(revKey, revBuf);
        }
        conv.buffer = revBuf;

        const toneFlt = reg(ctx.createBiquadFilter());
        toneFlt.type = preset.revTipo === 3 ? 'peaking' : 'lowpass';

        const dryL = reg(ctx.createGain());
        const dryR = reg(ctx.createGain());
        const splitter = reg(ctx.createChannelSplitter(2));
        const wetL = reg(ctx.createGain());
        const wetR = reg(ctx.createGain());

        const applyRev = (p: Cb2Preset, _o: OrionExtension, _m: number, imm: boolean) => {
          const mixNorm = p.revMix / 100;
          const dryAmt = mixNorm < 0.75 ? 1 - mixNorm * 0.2 : (1 - mixNorm) * 3.4;
          const wetAmt = mixNorm < 0.75 ? mixNorm * 1.15 : 0.86;
          setParam(
            toneFlt.frequency,
            p.revTipo === 3 ? 1800 : 1200 + (p.revTone / 100) * 9000,
            imm
          );
          setParam(dryL.gain, dryAmt, imm);
          setParam(dryR.gain, dryAmt, imm);
          setParam(wetL.gain, wetAmt, imm);
          setParam(wetR.gain, wetAmt, imm);
        };
        applyRev(preset, orion, masterGlobal, true);
        this.liveUpdaters.push(applyRev);

        const sumIn = reg(ctx.createGain());
        sumIn.gain.value = 0.5;
        curL.connect(sumIn);
        curR.connect(sumIn);
        sumIn.connect(conv);
        conv.connect(toneFlt);
        toneFlt.connect(splitter);
        splitter.connect(wetL, 0);
        splitter.connect(wetR, revStereo ? 1 : 0);

        const outL = reg(ctx.createGain());
        const outR = reg(ctx.createGain());
        curL.connect(dryL);
        dryL.connect(outL);
        curR.connect(dryR);
        dryR.connect(outR);
        wetL.connect(outL);
        wetR.connect(outR);

        curL = outL;
        curR = outR;
        if (revStereo) isStereo = true;
      }
    }

    // 4. SAIDA GLOBAL (Saida Mono, Preset Vol, MV01 Master Global)
    const merger = reg(ctx.createChannelMerger(2));
    const finalGain = reg(ctx.createGain());
    const applyFinalGain = (p: Cb2Preset, _o: OrionExtension, m: number, imm: boolean) =>
      setParam(finalGain.gain, (p.presetVol / 127) * (m / 127) * 0.85, imm);
    applyFinalGain(preset, orion, masterGlobal, true);
    this.liveUpdaters.push(applyFinalGain);

    const anL = reg(ctx.createAnalyser());
    const anR = reg(ctx.createAnalyser());
    anL.fftSize = 512;
    anR.fftSize = 512;
    this.outLAnalyser = anL;
    this.outRAnalyser = anR;

    if (saidaMono) {
      const monoSum = reg(ctx.createGain());
      monoSum.gain.value = 0.5;
      curL.connect(monoSum);
      curR.connect(monoSum);
      monoSum.connect(anL);
      monoSum.connect(anR);
      monoSum.connect(merger, 0, 0);
      monoSum.connect(merger, 0, 1);
    } else {
      curL.connect(anL);
      curR.connect(anR);
      curL.connect(merger, 0, 0);
      curR.connect(merger, 0, 1);
    }

    merger.connect(finalGain);
    finalGain.connect(ctx.destination);
    this.playbackStartOffset = safeOffset;
    this.playbackStartCtxTime = ctx.currentTime;
    if (srcToStart) {
      srcToStart.start(0, safeOffset);
    }
  }
}

export const dspEngine = new OrionDspEngine();
