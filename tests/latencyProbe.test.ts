import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { findRoundTripLatencyMs, generateProbeBurst } from '../src/audio/latencyProbe';

describe('Round-trip audio latency probe (cross-correlation)', () => {
  it('detects exact injected loopback delay at 48 kHz', () => {
    const sr = 48000;
    const probe = generateProbeBurst(sr, 2.5, 2200, 0.4);
    const delaySamples = Math.round((sr * 14.5) / 1000); // 696 samples = 14.5 ms
    const recorded = new Float32Array(sr * 0.25);

    // Add low deterministic noise floor
    for (let i = 0; i < recorded.length; i++) {
      recorded[i] = Math.sin(i * 0.37) * 0.002 + Math.cos(i * 1.13) * 0.0015;
    }
    for (let i = 0; i < probe.length; i++) {
      recorded[delaySamples + i] += probe[i] * 0.5;
    }

    const res = findRoundTripLatencyMs(recorded, probe, sr);
    assert.equal(res.ok, true);
    assert.ok(res.latencyMs != null && Math.abs(res.latencyMs - 14.5) <= 0.1, `Expected ~14.5 ms, got ${res.latencyMs}`);
    assert.equal(res.peakSample, delaySamples);
  });

  it('rejects silence or noise without returning a false latency number', () => {
    const sr = 48000;
    const probe = generateProbeBurst(sr, 2.5, 2200, 0.4);
    const noiseOnly = new Float32Array(sr * 0.2);
    for (let i = 0; i < noiseOnly.length; i++) {
      noiseOnly[i] = Math.sin(i * 0.29) * 0.002;
    }

    const res = findRoundTripLatencyMs(noiseOnly, probe, sr);
    assert.equal(res.ok, false);
    assert.equal(res.latencyMs, null);
  });

  it('detects inverted-phase return signal via absolute correlation peak', () => {
    const sr = 48000;
    const probe = generateProbeBurst(sr, 2.5, 2200, 0.35);
    const delaySamples = Math.round((sr * 22.0) / 1000);
    const recorded = new Float32Array(sr * 0.25);
    for (let i = 0; i < probe.length; i++) {
      recorded[delaySamples + i] = -probe[i] * 0.4;
    }

    const res = findRoundTripLatencyMs(recorded, probe, sr);
    assert.equal(res.ok, true);
    assert.ok(res.latencyMs != null && Math.abs(res.latencyMs - 22.0) <= 0.1);
  });
});
