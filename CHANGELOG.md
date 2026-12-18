# Changelog

All notable changes to **ORION Cube Studio** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses Semantic Versioning with `-alpha.N` pre-release tags while in **Alpha**.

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
