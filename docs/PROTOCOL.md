# Cuvave / M-Vave Cube Baby Web MIDI SysEx Protocol (Alpha Notes)

> **ALPHA SPECIFICATION (`v0.1.0-alpha.1`):** This document describes the reverse-engineered Web MIDI SysEx protocol implemented in `src/core/protocol.ts`. It has been empirically verified on **Cuvave / M-Vave Cube Baby Guitar (`0x4F06`)**. Other firmware builds or variants may differ.

---

## 1. Transport & Device Verification

- **Transport:** USB-MIDI SysEx (`navigator.requestMIDIAccess({ sysex: true })`)
- **Observed USB-MIDI Port Names:** e.g. `USB2.0 Device MIDI 1`, `SINCO Cube Baby`, `Cuvave`, `M-VAVE`, `Eko-Midi`
- **Strict Cuvave Filtering (`src/core/protocol.ts`):**
  - Loopback/virtual/OS synth ports (`Midi Through`, `Microsoft GS Wavetable`, `IAC Driver`, etc.) are always rejected.
  - Only ports matching Cuvave / Cube Baby / SINCO / `USB2.0 Device` patterns are candidates.
  - Upon binding a port, ORION Cube Studio sends opcode `0x11` (Identity Request) and requires a reply matching `/sinco|cube[\s_-]*baby|cuvave|m-?vave/i` (e.g., `"SINCO-CubeBaby     "`).
  - If no valid identity response arrives within **2.4 seconds** (with one retry at 650 ms), the connection is automatically closed.

---

## 2. Packet Framing & 7-Bit Packing

Standard MIDI SysEx forbids data bytes with bit 7 set (`>= 0x80`). Raw 8-bit payloads are packed into 7-bit MIDI groups using `enc7` / `dec7` (`src/core/protocol.ts`) and validated with an 8-bit inverted checksum (`sum8inv`).

### Opcodes Implemented

| Opcode | Name | Direction | Policy in Alpha |
| --- | --- | --- | --- |
| `0x11` | Identity Request / Reply | TX / RX | **Allowed** — Mandatory handshake for Cuvave verification |
| `0x23` | Memory Read (`mem`, `addr`, `len`) | TX / RX | **Allowed** — Used for device info, USB loopback, `mem 5` bank read, and Flash/Data backup |
| `0x22` | Memory Write (`mem`, `addr`, `payload`) | TX | **Restricted** — Allowed only when `Trava Somente-Leitura` is unlocked for verified `mem 5` live/bank writes, `mem 0 @0x3000` USB Loopback, and whitelisted single-slot Gate 4 IR flash writes (`33 × 64 B`, `0x69000..0x70FFF`) |
| `0x21` | Flash Erase (1 × 4 KB sector: `[0, le32(addr), 0x00, 0x10, 0x00]`) | TX | **Whitelisted & Verified on `0x4F06` (Gate 4)** — Raw/manual `0x21` remains blocked in `handleSendSysEx`; permitted **only** inside the controlled single-slot IR writer (`0x69000..0x70FFF`, automatic pre-write 4 KB `.bin` backup + mandatory 4,096 B readback, available in Studio Linear **IR CAB** and **MIDI SysEx**). Verified live on `IR 8 / 0x70000` (CRC-16 `0xAD4E`) and across 3 additional IR slot positions with zero errors (2026-12-27). |
| `0x24` | Destructive Write / Commit | — | **Blocked** in `handleSendSysEx` |

---

## 3. Memory Spaces Used in Alpha

### `mem 0` — Device Metadata & Control Registers
- **`@0x2100` (20 bytes):** Device information header (model ID, e.g. `0x4F06` for Cube Baby Guitar).
- **`@0x3000` (1 byte):** Hardware **USB Loopback** control flag (`0 = OFF`, `1 = ON`).

### `mem 5` — 3-Preset User Bank (`A / B / C`) & Live Editing
- **`@0x0000` (48 bytes = 3 × 16-byte presets):** Stores slots **A**, **B**, and **C** (`presetBankReadMem5Request` / `presetBankWriteMem5Request`).
- **Live Edit Mode (`LIVE`):** Sends real-time parameter updates to the active live edit buffer via `mem 5` while `Sync Ao Vivo` is active.
- **Permanent Bank Save (`Gravar A/B/C`):**
  1. Requires explicit user confirmation in the UI.
  2. Captures a pre-write snapshot of the current bank.
  3. Writes the 48-byte encoded bank (`A / B / C`).
  4. Immediately performs a 48-byte `0x23` readback to verify persistence on hardware.

### `mem 4` — RAM Telemetry / Extended Control (Experimental)
- Explored in the **MIDI SysEx** console and **Memory Map** views with calibration candidates; not required for core `mem 5` preset editing.

---

## 4. Audio Device Pairing Guardrails

Because the Cuvave Cube Baby often enumerates with generic OS USB labels (such as `USB2.0 Device Analog Stereo` on Linux or `Microfone (USB2.0 Device)` on Windows), ORION Cube Studio pairs the verified MIDI base device name (e.g. `USB2.0 Device`) with Web Audio device enumeration (`isCuvaveAudioInput`) while explicitly blocking:
- `default` and `communications` virtual browser aliases (which silently switch to the laptop microphone on USB unplug),
- `Monitor of ...` PipeWire/PulseAudio loopback monitors,
- Built-in / Internal / Realtek / Intel / Webcam / Bluetooth / HDMI inputs.

If the USB track ends (`track.onended`) or `navigator.mediaDevices` fires `devicechange` without a Cuvave device present, audio stops immediately rather than falling back to any other input.
