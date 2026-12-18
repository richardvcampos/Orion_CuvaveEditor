---
name: Hardware Compatibility Report (Alpha)
about: Report test results on your physical Cuvave / M-Vave Cube Baby unit
title: '[HARDWARE] '
labels: ['hardware-report', 'alpha']
assignees: ''
---

> Thank you for helping validate **ORION Cube Studio Alpha** across real hardware units!

## Hardware & Environment
- **App Version:** `v0.1.0-alpha.1`
- **Pedal Brand & Model:** (e.g., Cuvave Cube Baby Guitar / M-Vave Cube Baby Bass / Acoustic)
- **OS:** (e.g., Linux / Windows / macOS)
- **Browser:** (e.g., Chrome / Edge)
- **Detected MIDI Port Name:** (e.g., `USB2.0 Device MIDI 1`)
- **Detected Audio Input Label:** (e.g., `USB2.0 Device Analog Stereo`)
- **`0x11` Identity Response:** (e.g., `SINCO-CubeBaby`)
- **Device Info (`0x2100`) Model ID:** (e.g., `0x4F06`)

## Checklist
- [ ] Auto-connect MIDI worked
- [ ] Auto-connect 48 kHz USB Audio worked
- [ ] Manual Disconnect / Reconnect worked
- [ ] Unplugging USB stopped audio without switching to laptop mic
- [ ] Reading 3 presets (`A / B / C`) via `mem 5` worked
- [ ] Live mode (`Sync Ao Vivo`) affected pedal sound
- [ ] Saving bank (`Gravar A/B/C`) persisted after pedal power-cycle
- [ ] USB Loopback toggle worked
- [ ] Read-only Flash/Data backup succeeded

## Notes / Issues Observed
Add any unexpected behavior, offsets, or observations here.
