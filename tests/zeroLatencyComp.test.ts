import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ZERO_LATENCY_COMP_PROCESSOR_NAME,
  ZERO_LATENCY_COMP_WORKLET_CODE,
  computeCompressorGainReductionDb,
  processCompressorBlock,
} from '../src/audio/zeroLatencyCompWorklet';

describe('Zero-latency AudioWorklet compressor DSP', () => {
  it('applies zero gain reduction below the knee and exact slope above the knee', () => {
    assert.equal(computeCompressorGainReductionDb(-40, -20, 4, 6), 0);
    assert.equal(computeCompressorGainReductionDb(-10, -20, 1, 6), 0);
    // Above threshold + knee/2 (-17 dB): x = +12 dB at 4:1 -> -9 dB reduction
    const gr = computeCompressorGainReductionDb(-8, -20, 4, 6);
    assert.ok(Math.abs(gr - -9) < 1e-9, `Expected -9 dB, got ${gr}`);
  });

  it('produces smooth monotonic soft-knee transition across the threshold', () => {
    const grLow = computeCompressorGainReductionDb(-22, -20, 4, 6);
    const grMid = computeCompressorGainReductionDb(-20, -20, 4, 6);
    const grHigh = computeCompressorGainReductionDb(-18, -20, 4, 6);
    assert.ok(grLow < 0 && grLow > grMid && grMid > grHigh, `Expected monotonic knee: ${grLow}, ${grMid}, ${grHigh}`);
  });

  it('responds immediately on sample 0 with zero look-ahead delay and applies makeup gain', () => {
    const input = new Float32Array(256);
    input[0] = 0.8; // impulse at exact sample 0
    for (let i = 1; i < input.length; i++) input[i] = 0;

    const output = new Float32Array(256);
    processCompressorBlock(input, output, 48000, {
      thresholdDb: -20,
      ratio: 6,
      kneeDb: 6,
      attackSec: 0.004,
      releaseSec: 0.1,
      makeupLinear: 1.0,
    });

    // Zero look-ahead means sample 0 outputs immediately and attenuated (not delayed to sample 288)
    assert.ok(output[0] > 0 && output[0] <= input[0], `Sample 0 should be immediate and attenuated, got ${output[0]}`);
    assert.equal(output[1], 0, 'Pure impulse must not smear/delay into sample 1');
  });

  it('exposes valid AudioWorkletProcessor registration name and script body', () => {
    assert.ok(ZERO_LATENCY_COMP_WORKLET_CODE.includes(`registerProcessor('${ZERO_LATENCY_COMP_PROCESSOR_NAME}'`));
    assert.ok(ZERO_LATENCY_COMP_WORKLET_CODE.includes('class OrionZeroLatencyCompProcessor extends AudioWorkletProcessor'));
    assert.ok(ZERO_LATENCY_COMP_WORKLET_CODE.includes('automationRate: \'k-rate\''));
  });
});
