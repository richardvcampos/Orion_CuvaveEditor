export const ZERO_LATENCY_COMP_PROCESSOR_NAME = 'orion-zero-latency-comp';

/**
 * Computes static feed-forward soft-knee compressor gain reduction in dB (<= 0).
 * Shared mathematically with the AudioWorkletProcessor below and unit-tested directly.
 */
export function computeCompressorGainReductionDb(
  inputDb: number,
  thresholdDb: number,
  ratio: number,
  kneeDb = 6
): number {
  const safeRatio = Math.max(1, ratio);
  if (safeRatio <= 1.0001 || !Number.isFinite(inputDb)) return 0;

  const slope = 1 - 1 / safeRatio;
  const x = inputDb - thresholdDb;
  const safeKnee = Math.max(0, kneeDb);

  if (safeKnee > 0 && 2 * x > -safeKnee && 2 * x < safeKnee) {
    const diff = x + safeKnee * 0.5;
    return -((slope * diff * diff) / (2 * safeKnee));
  }
  if (x >= safeKnee * 0.5) {
    return -slope * x;
  }
  return 0;
}

/**
 * Runs a single sample block through the zero-latency compressor core (0 look-ahead samples).
 * Exposed for deterministic unit testing in Node.
 */
export function processCompressorBlock(
  input: Float32Array,
  output: Float32Array,
  sampleRate: number,
  params: {
    thresholdDb: number;
    ratio: number;
    kneeDb?: number;
    attackSec: number;
    releaseSec: number;
    makeupLinear: number;
  },
  initialGrDb = 0
): number {
  const LN10_OVER_20 = 0.11512925464970229;
  const TWENTY_OVER_LN10 = 8.685889638065035;

  const safeAtk = Math.max(0.0005, params.attackSec);
  const safeRel = Math.max(0.01, params.releaseSec);
  const atkCoeff = Math.exp(-1 / (sampleRate * safeAtk));
  const relCoeff = Math.exp(-1 / (sampleRate * safeRel));
  const kneeDb = params.kneeDb ?? 6;
  const makeup = params.makeupLinear;

  let grDb = Number.isFinite(initialGrDb) ? initialGrDb : 0;

  for (let i = 0; i < input.length; i++) {
    const s = input[i];
    const peak = Math.abs(s);
    const inDb = peak > 1e-6 ? TWENTY_OVER_LN10 * Math.log(peak) : -120;
    const targetGrDb = computeCompressorGainReductionDb(inDb, params.thresholdDb, params.ratio, kneeDb);
    const coeff = targetGrDb < grDb ? atkCoeff : relCoeff;
    grDb = targetGrDb + coeff * (grDb - targetGrDb);
    if (grDb > -1e-6 && targetGrDb === 0) grDb = 0;
    if (!Number.isFinite(grDb)) grDb = 0;

    const gain = Math.exp(grDb * LN10_OVER_20) * makeup;
    output[i] = s * gain;
  }

  return grDb;
}

/**
 * Self-contained AudioWorkletProcessor script (0 look-ahead samples, VCA gain-reduction smoothing).
 * Loaded via Blob URL so it works identically across dev, dist/, and dist-site/ (publicDir: false).
 */
export const ZERO_LATENCY_COMP_WORKLET_CODE = `
const LN10_OVER_20 = 0.11512925464970229;
const TWENTY_OVER_LN10 = 8.685889638065035;

function computeGrDb(inputDb, thresholdDb, ratio, kneeDb) {
  const safeRatio = ratio > 1 ? ratio : 1;
  if (safeRatio <= 1.0001) return 0;
  const slope = 1 - 1 / safeRatio;
  const x = inputDb - thresholdDb;
  const safeKnee = kneeDb > 0 ? kneeDb : 0;
  if (safeKnee > 0 && 2 * x > -safeKnee && 2 * x < safeKnee) {
    const diff = x + safeKnee * 0.5;
    return -((slope * diff * diff) / (2 * safeKnee));
  }
  if (x >= safeKnee * 0.5) {
    return -slope * x;
  }
  return 0;
}

class OrionZeroLatencyCompProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'threshold', defaultValue: -24, minValue: -60, maxValue: 0, automationRate: 'k-rate' },
      { name: 'ratio', defaultValue: 4, minValue: 1, maxValue: 20, automationRate: 'k-rate' },
      { name: 'knee', defaultValue: 6, minValue: 0, maxValue: 24, automationRate: 'k-rate' },
      { name: 'attack', defaultValue: 0.008, minValue: 0.0005, maxValue: 0.1, automationRate: 'k-rate' },
      { name: 'release', defaultValue: 0.14, minValue: 0.01, maxValue: 1.0, automationRate: 'k-rate' },
      { name: 'makeup', defaultValue: 1, minValue: 0, maxValue: 16, automationRate: 'k-rate' }
    ];
  }

  constructor() {
    super();
    this.grDb = 0;
    this.lastAtk = -1;
    this.lastRel = -1;
    this.atkCoeff = 0;
    this.relCoeff = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const outLen = output[0].length;
    if (!input || input.length === 0 || input[0].length === 0) {
      for (let c = 0; c < output.length; c++) {
        output[c].fill(0);
      }
      return true;
    }

    const threshold = parameters.threshold[0];
    const ratio = parameters.ratio[0];
    const knee = parameters.knee[0];
    const atk = Math.max(0.0005, parameters.attack[0]);
    const rel = Math.max(0.01, parameters.release[0]);
    const makeup = parameters.makeup[0];

    if (atk !== this.lastAtk) {
      this.atkCoeff = Math.exp(-1 / (sampleRate * atk));
      this.lastAtk = atk;
    }
    if (rel !== this.lastRel) {
      this.relCoeff = Math.exp(-1 / (sampleRate * rel));
      this.lastRel = rel;
    }

    const inChCount = input.length;
    const outChCount = output.length;
    let grDb = this.grDb;

    for (let i = 0; i < outLen; i++) {
      let peak = 0;
      for (let c = 0; c < inChCount; c++) {
        const a = Math.abs(input[c][i]);
        if (a > peak) peak = a;
      }

      const inDb = peak > 1e-6 ? TWENTY_OVER_LN10 * Math.log(peak) : -120;
      const targetGrDb = computeGrDb(inDb, threshold, ratio, knee);
      const coeff = targetGrDb < grDb ? this.atkCoeff : this.relCoeff;
      grDb = targetGrDb + coeff * (grDb - targetGrDb);
      if (grDb > -1e-6 && targetGrDb === 0) grDb = 0;
      if (!Number.isFinite(grDb)) grDb = 0;

      const gain = Math.exp(grDb * LN10_OVER_20) * makeup;
      for (let c = 0; c < outChCount; c++) {
        const srcCh = c < inChCount ? input[c] : input[0];
        output[c][i] = srcCh[i] * gain;
      }
    }

    this.grDb = grDb;
    return true;
  }
}

registerProcessor('${ZERO_LATENCY_COMP_PROCESSOR_NAME}', OrionZeroLatencyCompProcessor);
`;

const workletLoadCache = new WeakMap<AudioContext, Promise<boolean>>();

/**
 * Registers the zero-latency compressor AudioWorkletProcessor once per AudioContext.
 * Returns false gracefully if AudioWorklet is unavailable or blocked by browser policy.
 */
export function ensureZeroLatencyCompWorklet(ctx: AudioContext): Promise<boolean> {
  const existing = workletLoadCache.get(ctx);
  if (existing) return existing;

  const task = (async (): Promise<boolean> => {
    if (
      typeof AudioWorkletNode === 'undefined' ||
      typeof Blob === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function' ||
      !ctx.audioWorklet ||
      typeof ctx.audioWorklet.addModule !== 'function'
    ) {
      return false;
    }

    const blob = new Blob([ZERO_LATENCY_COMP_WORKLET_CODE], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    try {
      await ctx.audioWorklet.addModule(url);
      return true;
    } catch {
      return false;
    } finally {
      URL.revokeObjectURL(url);
    }
  })();

  workletLoadCache.set(ctx, task);
  return task;
}
