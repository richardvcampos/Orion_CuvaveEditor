# Architecture Overview (Alpha — `v0.1.0-alpha.1`)

> **ALPHA ARCHITECTURE:** ORION Cube Studio is a client-side Single Page Application (SPA) built with **React 19**, **TypeScript**, **Vite 8**, and **Tailwind CSS 4**. All Web MIDI SysEx communication and 48 kHz Web Audio DSP processing execute 100% locally in the user's browser with zero backend dependency.

---

## High-Level Modules

```text
User Browser (Chromium Desktop)
├── src/App.tsx
│   ├── Connection Lifecycle Manager
│   │   ├── Web MIDI SysEx auto-connect / manual disconnect / 0x11 verifier
│   │   └── Web Audio Cuvave-only live input auto-sync / disconnect handler
│   ├── Studio State + Undo Stack + localStorage Persistence
│   └── Tab Router (Studio Linear | Análise | Memória & CPU | MIDI SysEx)
│
├── src/core/protocol.ts
│   ├── SysEx 7-bit packing (enc7/dec7) & checksum (sum8inv)
│   ├── Packet builders/decoders (0x11, 0x22, 0x23, mem 0/4/5)
│   ├── Flash/Data backup manifest & CRC-16 / variant analysis
│   └── Strict Cuvave MIDI & Audio device identification helpers
│
├── src/audio/dspEngine.ts
│   ├── 48 kHz Web Audio live input graph (exact deviceId constraint)
│   ├── Pre-FX (Gate, Comp, Boost, Drive) + Amp + Cab/IR + Mod + Delay + Reverb
│   ├── 48 kHz Resampler & Minimum-Phase IR processor
│   └── Real-time Input/Output VU & RMS metering
│
└── src/components/
    ├── StudioLinearView.tsx  # Main pedalboard & live/preset editor
    ├── MidiSysExView.tsx     # SysEx console, Flash backup, port inspector
    ├── AnalysisView.tsx      # 11-scenario reverse-engineering reference
    ├── MemoryMapView.tsx     # Interactive memory layout explorer
    ├── TunerModal.tsx        # Chromatic tuner locked to Cuvave audio input
    ├── StageModal.tsx        # High-contrast live stage view
    └── FootswitchModal.tsx   # Virtual footswitch simulator
```

---

## Core Design Principles

1. **Zero-Fallback Device Locking:**
   - Both `dspEngine.startLiveInput` and `TunerModal` require an explicit, concrete Cuvave `deviceId` with `{ deviceId: { exact: deviceId } }`.
   - Manual disconnection sets an explicit `manualDisconnectRef` guard so `devicechange`, MIDI `onstatechange`, or window gestures do not silently reconnect until the user clicks **Conectar Pedal**.
2. **Protocol Safety First:**
   - All outbound SysEx packets pass through `handleSendSysEx`, which parses the frame and hard-blocks destructive opcodes (`0x21`, `0x24`) regardless of UI state.
3. **48 kHz Audio Engine:**
   - The browser DSP chain operates at 48 kHz stereo and supports custom `.wav` Impulse Responses converted to 48 kHz with optional minimum-phase reconstruction.
4. **Local-Only Persistence:**
   - User presets and Studio preferences are stored locally in browser `localStorage` (`orion_cube_studio_v1`), and hardware banks can be imported/exported as portable JSON files.
