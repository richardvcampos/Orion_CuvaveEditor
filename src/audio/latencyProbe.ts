export interface RoundTripProbeResult {
  ok: boolean;
  latencyMs: number | null;
  peakSample: number | null;
  confidence: number;
  message: string;
}

/**
 * Generates a short Hann-windowed sine burst (zero DC, crisp cross-correlation peak).
 */
export function generateProbeBurst(
  sampleRate: number,
  durationMs = 2.5,
  freqHz = 2200,
  amplitude = 0.35
): Float32Array {
  const len = Math.max(16, Math.round((sampleRate * durationMs) / 1000));
  const buf = new Float32Array(len);
  const denom = Math.max(1, len - 1);
  for (let i = 0; i < len; i++) {
    const win = 0.5 * (1 - Math.cos((2 * Math.PI * i) / denom));
    buf[i] = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * win * amplitude;
  }
  return buf;
}

/**
 * Detects round-trip latency by matched-filter cross-correlation against the emitted burst.
 * Returns ok: false if the return signal does not stand cleanly above the noise floor.
 */
export function findRoundTripLatencyMs(
  recorded: Float32Array,
  probe: Float32Array,
  sampleRate: number,
  options: { minLagMs?: number; maxLagMs?: number; minConfidence?: number } = {}
): RoundTripProbeResult {
  const minLag = Math.max(0, Math.round((sampleRate * (options.minLagMs ?? 2)) / 1000));
  const maxPossibleLag = recorded.length - probe.length;
  const maxLag = Math.min(
    maxPossibleLag,
    Math.round((sampleRate * (options.maxLagMs ?? 350)) / 1000)
  );
  const minConfidence = options.minConfidence ?? 5.5;

  if (probe.length === 0 || maxLag <= minLag) {
    return {
      ok: false,
      latencyMs: null,
      peakSample: null,
      confidence: 0,
      message: 'Janela de captura insuficiente para medir latência ida-e-volta.',
    };
  }

  let probeEnergy = 0;
  for (let i = 0; i < probe.length; i++) probeEnergy += probe[i] * probe[i];
  const probeNorm = Math.sqrt(probeEnergy);
  if (probeNorm < 1e-6) {
    return {
      ok: false,
      latencyMs: null,
      peakSample: null,
      confidence: 0,
      message: 'Sinal de sonda inválido.',
    };
  }

  let bestScore = 0;
  let bestLag = minLag;
  let sumScoreSq = 0;
  let count = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let dot = 0;
    for (let i = 0; i < probe.length; i++) {
      dot += recorded[lag + i] * probe[i];
    }
    const score = Math.abs(dot) / probeNorm;
    sumScoreSq += score * score;
    count += 1;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  const rmsScore = Math.sqrt(sumScoreSq / Math.max(1, count));
  const confidence = rmsScore > 1e-7 ? bestScore / rmsScore : bestScore > 0.01 ? 10 : 0;

  if (bestScore < 0.008 || confidence < minConfidence) {
    return {
      ok: false,
      latencyMs: null,
      peakSample: null,
      confidence: Math.round(confidence * 10) / 10,
      message:
        'Retorno não detectado — ative o USB Loopback ou conecte saída→entrada para medir a latência real.',
    };
  }

  const latencyMs = Math.round(((bestLag / sampleRate) * 1000) * 10) / 10;
  return {
    ok: true,
    latencyMs,
    peakSample: bestLag,
    confidence: Math.round(confidence * 10) / 10,
    message: `Ida-e-volta medida: ${latencyMs.toFixed(1)} ms (${bestLag} amostras · SNR ${confidence.toFixed(1)}x)`,
  };
}
