# Changelog

All notable changes to **ORION Cube Studio** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses Semantic Versioning with `-alpha.N` pre-release tags while in **Alpha**.

---

## [0.2.0-alpha] - 2026-12-27

> **ALPHA RELEASE:** Major milestone verified on **Cuvave / M-Vave Cube Baby Guitar (`0x4F06`)**. Adds single-slot IR flash writing with automatic pre-write backups, Mode C recovery documentation (`301a:2800`), low-latency AudioWorklet compressor, output selection (`setSinkId`), and loopback latency measurement.

### Added
- **Controlled Single-Slot IR Flash Writing (Gate 4 — Verified on `0x4F06`):**
  - Sector map & 512-float32 LE binary codec/validator (`0x69000..0x70FFF`, `2,056 B` exact round-trip across 8/8 slots, clean tails `2056..4095`).
  - Direct **Gravar no Pedal (IR X)** button inside **Studio Linear → IR CAB** (keeps `.wav` auditioning live in the browser until clicked, auto-reads `0x2100`, automatically downloads a 4 KB pre-write `.bin` backup, issues whitelisted `0x21`/`0x22` frames for a single sector only, verifies 4,096 B readback byte-by-byte, and provides one-click **Restaurar Backup IR X**).
  - Verified on real `0x4F06` hardware (`IR 8 / 0x70000` CRC-16 `0xAD4E` + 3 additional IR slot positions via Studio Linear with zero errors).
  - **Modo C** recovery runbook (`docs/RECOVERY_P3.md`) updated with verified Linux USB PIDs (normal `301a:5555`, recovery Mass Storage `301a:2800`).
- **Low-Latency 48 kHz Audio Engine & Diagnostics:**
  - **Ultra-baixa (3 ms)** numeric `latencyHint` mode (disables `2x` waveshaper oversampling), low-latency `getUserMedia` constraints (`48 kHz`, mono), persistent `MediaStreamAudioSourceNode`, cached Cab/Reverb IR buffers, parallel analyser meter taps, and non-blocking `AudioContext.resume()` startup.
  - Zero-latency feed-forward soft-knee compressor running in an **AudioWorklet** (`0.0 ms` look-ahead, eliminating the browser's `+6.0 ms` `DynamicsCompressorNode` delay with automatic fallback).
  - Audio output device selector (`setSinkId` with persistence) and cross-correlation round-trip latency probe (`Medir latência real (loopback)`).
  - Clear `AudioContext` suspended warning and live `Total ~X ms` breakdown inside `INPUT / ADC`.
- **Unit Test Suite & Release Polish:**
  - Expanded automated tests to **33 passing tests** across 8 suites (`npm test`), including P3 IR flash codec/whitelists, zero-latency compressor DSP math, and cross-correlation latency detection.
  - Bilingual (`pt-BR` / `en`) interface switcher, Hardware Variant Registry (`0x4F06` verified; others read-only), guided onboarding banner, and lazy-loaded route/modal bundles.

### Security
- Opcode `0x24` and raw/manual `0x21` remain strictly hard-blocked inside `handleSendSysEx`. Only the dedicated single-slot Gate 4 IR writer may issue whitelisted `0x21`/`0x22` frames for `0x4F06` (`irBase === 0x69000`, `0x69000..0x70FFF`).

---

## [0.1.0-alpha.1] - 2026-12-18 (Initial Public Alpha)

> **ALPHA RELEASE:** Early experimental release tested on **Cuvave / M-Vave Cube Baby Guitar (`0x4F06`)**. Always take a Flash/Data backup before writing presets.

### Added
- **Strict Cuvave-Only Connection Guardrails:**
  - Web MIDI SysEx port filtering with `0x11` SINCO / Cube Baby identity verification and automatic disconnect on non-Cuvave ports.
  - Web Audio live input filtering (including Chromatic Tuner) that exclusively allows Cuvave / Cube Baby USB audio devices and rejects internal microphones, webcams, `default`/`communications` OS aliases, and loopback monitors.
  - Immediate audio/MIDI teardown on USB unplug without falling back to any other device, plus automatic reconnect when the pedal returns.
  - Dual-function **Conectar Pedal / Desconectar** toggle button in the top navigation bar and MIDI SysEx Console.
- **Pedal Live Editing & Permanent Bank Save (`mem 5`):**
  - Automatic USB-MIDI connection and `mem 5` A/B/C bank read on startup.
  - Unified `LIVE` mode with automatic real-time parameter sync (`Sync Ao Vivo`) to the hardware pedal.
  - Permanent 3-slot bank save (`Gravar A/B/C`) with inline confirmation bar, pre-write snapshot backup, and 48-byte readback verification.
- **USB Loopback Control (`mem 0 @0x3000`):**
  - Read and toggle hardware USB loopback monitoring directly from the Studio and MIDI Console.
- **48 kHz Live DSP Studio & Minimum-Phase IR Support:**
  - Automatic 48 kHz live guitar input processing with minimum-phase Impulse Response conversion and 48 kHz resampling.
  - Built-in Chromatic Tuner, Stage View, Footswitch Simulator, Reverse-Engineering Analysis (11 scenarios), and Memory Map viewer.
- **Safety & Backup Tooling:**
  - Read-only Flash/Data backup (`0x23`) with SHA-256 and CRC-16 manifest verification.
  - Protocol-level block against destructive Flash erase/write opcodes (`0x21`, `0x24`).
- **Repository & GitHub Setup:**
  - Bilingual documentation (`README.md` & `README.pt-BR.md`), protocol/architecture docs, MIT License, Security policy, Contributing guide, GitHub issue/PR templates, and CI workflow.
