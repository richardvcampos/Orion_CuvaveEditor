# ORION Cube Studio (`v0.1.0-alpha.1`)

> **STATUS: ALPHA SOFTWARE (EXPERIMENTAL)**
>
> This project is in an **early Alpha stage** (`v0.1.0-alpha.1`). Features, protocol mappings, and UI workflows are under active development and may change without notice.
>
> **Hardware Safety Notice:** Always export a full Flash/Data backup before writing presets to your physical pedal. Destructive Flash erase opcodes (`0x21`, `0x24`) are blocked at the protocol layer, and only verified `mem 5` preset writes and USB Loopback toggles are enabled, **but you use this Alpha software with physical hardware at your own risk.**

[🇧🇷 Ler em Português (Brasil)](README.pt-BR.md) · [Protocol Notes (Alpha)](docs/PROTOCOL.md) · [Architecture](docs/ARCHITECTURE.md) · [Changelog](CHANGELOG.md) · [Security & Hardware Safety](SECURITY.md)

---

## Overview

**ORION Cube Studio** is an open-source, browser-based **Web MIDI SysEx editor**, **48 kHz live Web Audio DSP studio**, and **reverse-engineering workbench** for the **Cuvave / M-Vave Cube Baby Guitar** multi-effects pedal (hardware ID `0x4F06`, SINCO USB-MIDI).

No native drivers or desktop installers are required — everything runs locally in a Chromium-based browser (Chrome, Edge, Brave, Opera) over HTTPS or `localhost`.

---

## Alpha Status & Hardware Verification Matrix

Because this is an **Alpha** build, features are separated by what has been verified on a physical Cuvave Cube Baby Guitar (`0x4F06`) versus what remains experimental:

| Capability | Status | Notes |
| --- | --- | --- |
| Auto-connect & manual disconnect (USB-MIDI + USB Audio) | **Alpha — Tested** | Strictly filters for Cuvave / Cube Baby ports (`0x11` identity check); blocks laptop microphones, webcams, OS `default` aliases, and other MIDI devices. |
| Read 3-preset bank (`A / B / C`) via `mem 5` | **Alpha — Tested** | Automatically loads slots A, B, and C from the pedal upon connection. |
| Live editing (`LIVE` mode) with real-time sync to pedal (`mem 5`) | **Alpha — Tested** | Live parameter changes mirror to the pedal when unlocked in `LIVE` mode. |
| Permanent save to pedal slots `A / B / C` (`mem 5`) | **Alpha — Tested** | Includes inline confirmation bar, pre-write snapshot backup, and 48-byte readback verification. |
| USB Loopback toggle (`mem 0 @0x3000`) | **Alpha — Tested** | Controls hardware USB loopback monitoring directly from the Studio or MIDI console. |
| 48 kHz Live Guitar DSP Engine & Minimum-Phase IR Loader | **Alpha — Experimental** | Real-time Web Audio monitoring chain with 48 kHz resampling and minimum-phase IR conversion. |
| Read-only Flash & Data Backup (`0x23`) + Variant Probe | **Alpha — Tested** | Exports verified SHA-256 / CRC-16 dumps without modifying Flash memory. |
| Other Cube Baby variants (Bass, Acoustic, Blackbox, etc.) | **Untested / Experimental** | Only tested on **Cube Baby Guitar (`0x4F06`)**. Please submit a [Hardware Report](.github/ISSUE_TEMPLATE/hardware_report.md) if you test another variant. |

---

## Key Features

- **Studio Linear (48 kHz DSP & Pedal Editor)**
  - Linear signal chain for Amp, Cab/IR, Modulation, Delay (with Tap Tempo), Reverb, plus ORION pre-FX extensions (Gate, Compressor, Boost, Drive).
  - Automatic `LIVE` mode synchronization with the physical pedal (`mem 5`), and clean `PRESET` mode (`A / B / C`) with permanent bank write (`Gravar A/B/C`) and automatic readback verification.
  - Strict Cuvave-only audio & MIDI device locking — if the USB cable is disconnected, audio stops cleanly and waits for the Cuvave to reconnect without falling back to system microphones or unrelated MIDI interfaces.
  - One-click **Conectar / Desconectar Pedal** toggle in the top bar and MIDI Console.
  - Built-in **Chromatic Tuner**, **Stage View**, **Footswitch Simulator**, and **Custom IR Loader** (48 kHz + Minimum-Phase processing).
- **Web MIDI SysEx Console & Safety Guardrails**
  - Real-time TX/RX SysEx monitor with hex inspection and JSON bank import/export.
  - Hardcoded block against destructive erase/write opcodes (`0x21`, `0x24`).
  - Read-only lock toggle (`Trava Somente-Leitura`) and non-destructive Flash/Data backup utility.
- **Reverse-Engineering Analysis & Memory Map Views**
  - Interactive memory layout explorer (`mem 0`, `mem 4`, `mem 5`) and 11-scenario engineering analysis reference.

---

## Requirements

- **Pedal:** Cuvave / M-Vave Cube Baby Guitar (`0x4F06`) connected via a **USB data cable** (charge-only cables will not work).
- **Browser:** Desktop **Google Chrome**, **Microsoft Edge**, or another Chromium browser with **Web MIDI SysEx** and **Web Audio** support.
  - *Note:* Firefox and Safari currently have limited or no Web MIDI SysEx support.
- **Important:** Close **CubeSuite** or any DAW holding the Cube Baby USB-MIDI port before connecting.
- **Security Context:** Web MIDI SysEx and `getUserMedia` require **HTTPS** or `http://localhost`.

---

## Quick Start (Local Development)

### Prerequisites

- **Node.js** `>= 20.x` (tested with Node 22)
- **npm** `>= 10.x`

### Install & Run

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/orion-cube-studio.git
cd orion-cube-studio

# 2. Install dependencies
npm install

# 3. Start the local development server (http://localhost:3000)
npm run dev
```

### Build & Type-Check

```bash
# Run TypeScript type check
npm run lint

# Build production bundle to dist/
npm run build

# Preview production build locally
npm run preview
```

### Deploy the Static Product Site (Vercel, GitHub Pages, Cloudflare Pages, Netlify)

The product landing page builds into a **pure static site** (`npm run build:site` → `dist-site/`) with **no live Studio runtime** hosted on it. Instead, it routes visitors directly to:
- **Test Online (Alpha):** the public Google AI Studio app URL (`VITE_LIVE_APP_URL`)
- **Download / Develop / Contribute:** this GitHub repository (`VITE_GITHUB_URL`)

Supported free static hosts:
- **GitHub Pages (included):** Enable **Settings → Pages → Source: GitHub Actions**; `.github/workflows/pages.yml` builds and publishes `dist-site/` automatically.
- **Vercel (included):** Import the repo — `vercel.json` automatically runs `npm run build:site` and serves `dist-site/`.
- **Cloudflare Pages / Netlify:** Set Build command to `npm run build:site` and Output directory to `dist-site`.

Optional environment variables: `VITE_LIVE_APP_URL` and `VITE_GITHUB_URL`.

---

## Project Structure

```text
.
├── docs/
│   ├── ARCHITECTURE.md       # System & audio/MIDI architecture (Alpha)
│   └── PROTOCOL.md           # Reverse-engineered SysEx protocol notes (Alpha)
├── src/
│   ├── audio/
│   │   └── dspEngine.ts      # 48 kHz Web Audio live engine & minimum-phase IR loader
│   ├── components/
│   │   ├── StudioLinearView.tsx
│   │   ├── MidiSysExView.tsx
│   │   ├── AnalysisView.tsx
│   │   ├── MemoryMapView.tsx
│   │   ├── TunerModal.tsx
│   │   ├── StageModal.tsx
│   │   ├── FootswitchModal.tsx
│   │   ├── Knob.tsx
│   │   └── PedalArt.tsx
│   ├── core/
│   │   └── protocol.ts       # SysEx codec, mem 0/4/5 builders, Cuvave device filters
│   ├── data/
│   │   └── reverseEngineeringData.ts
│   ├── types/
│   │   └── cubebaby.ts
│   └── App.tsx
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE
├── README.md
├── README.pt-BR.md
└── SECURITY.md
```

---

## Known Alpha Limitations

1. **Single Verified Hardware Variant:** Confirmed on Cube Baby Guitar (`0x4F06`). Other M-Vave / Cuvave hardware revisions may expose different MIDI port names, memory offsets, or SysEx responses.
2. **Browser Compatibility:** Requires a desktop Chromium-based browser with Web MIDI SysEx enabled. Mobile browsers generally do not support Web MIDI SysEx.
3. **Custom IRs & ORION Pre-FX:** Custom IRs and ORION pre-FX stages run in the browser's 48 kHz Web Audio DSP engine; flashing custom IR binaries directly into pedal Flash memory is intentionally **not** enabled in this Alpha release for hardware safety.
4. **UI Language:** The application interface is currently in **Brazilian Portuguese (`pt-BR`)**. Internationalization (i18n) is planned for a future release.

---

## Contributing & Feedback

As an **Alpha** project, bug reports, hardware compatibility logs, and pull requests are very welcome!

- Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.
- Use the [Hardware Report template](.github/ISSUE_TEMPLATE/hardware_report.md) if you test on a Cube Baby unit (especially different models or firmware revisions).
- Please check [SECURITY.md](SECURITY.md) for hardware safety policies.

---

## Disclaimer & Acknowledgments

- **Unofficial Community Project:** ORION Cube Studio is an independent open-source project and is **not** affiliated with, endorsed by, or sponsored by M-Vave, Cuvave, or SINCO.
- **Acknowledgments:** Inspired in part by open community reverse-engineering efforts around the Cube Baby ecosystem, including [walbertfreitas/cubebaby-editor](https://github.com/walbertfreitas/cubebaby-editor).

---

## License

Released under the [MIT License](LICENSE). Provided **"AS IS"**, without warranty of any kind — especially given its **Alpha** status.
