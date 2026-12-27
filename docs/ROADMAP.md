# Project Status & Engineering Roadmap (`v0.2.0-alpha`)

> **Purpose:** Single source of truth tracking **what is already implemented**, **what has been verified on real hardware vs. build-only**, **non-regression invariants**, and **what remains to be done** across Alpha, Beta, and future releases of **ORION Cube Studio**.
>
> **Last Updated:** 2026-12-27  
> **Current Release:** `v0.2.0-alpha` (Public Alpha — Phases P0–P3 verified on `0x4F06`)  
> **Repository:** `https://github.com/richardvcampos/Orion_CuvaveEditor`  
> **Static Product Site (GitHub Pages):** `https://richardvcampos.github.io/Orion_CuvaveEditor/`

---

## 1. Status Legend

- **VERIFIED (HARDWARE):** Implemented, compiled, and confirmed working on a physical **Cuvave Cube Baby Guitar (`0x4F06`)**.
- **IMPLEMENTED (BUILD/UNIT VERIFIED):** Implemented, type-checked (`npm run lint`), and compiled (`npm run build` / `npm run build:site`); awaiting final confirmation on physical hardware.
- **PENDING:** Not yet implemented or not yet tested on target hardware/platforms.
- **BLOCKED BY SAFETY POLICY:** Intentionally disabled to protect physical hardware until formal verification and recovery procedures exist.

---

## 2. What Has Already Been Done

### 2.1 Core Pedal Communication (Web MIDI SysEx)
| Item | Status | Notes |
| --- | --- | --- |
| Auto-connect Web MIDI SysEx & automatic `mem 5` 3-preset (`A / B / C`) read on startup | **VERIFIED (HARDWARE)** | Opens unlocked (`readOnlyLock = false`) and reads hardware slots automatically. |
| Live editing via atomic 16-byte `mem 5` sync (AMP, IR, MOD, DELAY, REVERB) | **VERIFIED (HARDWARE)** | Separate `PRESET | LIVE` toggle removed; edits sync live automatically when connected and unlocked. |
| Permanent save to pedal (`SAVE` per active slot via `mem 5` read-modify-write) | **VERIFIED (HARDWARE)** | Saves locally and writes only the active slot (`A`, `B`, or `C`) immediately while preserving the other two; retains pre-write snapshot backup and 48-byte readback check. Full-bank save remains available in MIDI SysEx Console. |
| Hardware USB Loopback read & toggle (`mem 0 @0x3000`) | **VERIFIED (HARDWARE)** | Accessible from both Studio Linear and MIDI SysEx Console. |
| Read-only Flash & Data backup (`0x23`) + SHA-256 / CRC-16 manifest + Variant Probe | **VERIFIED (HARDWARE)** | Non-destructive dump and variant identification (`0x4F06`). |
| Destructive opcode hard-block (`0x21` Erase, `0x24`) | **VERIFIED (CODE/BUILD)** | Enforced in `handleSendSysEx` (`src/App.tsx`). |
| Strict Cuvave-only MIDI filtering + `0x11` identity check (2.4 s timeout, 650 ms retry) | **VERIFIED (HARDWARE)** | Rejects loopback/non-Cuvave ports; covered by `npm test` and Phase P0 approved by project owner (2026-12-26). |
| Dual-function **Conectar Pedal / Desconectar** toggle button | **VERIFIED (HARDWARE)** | Disconnects both MIDI and live audio cleanly and sets `manualDisconnectRef` to prevent unintended auto-reconnect; Phase P0 approved (2026-12-26). |

### 2.2 Audio Engine (48 kHz Live Web Audio DSP)
| Item | Status | Notes |
| --- | --- | --- |
| 48 kHz stereo live guitar processing chain (Amp, Cab/IR, Mod, Delay, Reverb + ORION Pre-FX) | **VERIFIED (HARDWARE)** | Streamlined Alpha UI (removed synthetic 48 kHz riff player, manual live button, and DI `.wav` box; live guitar starts automatically). |
| Minimum-Phase + 48 kHz Impulse Response (`.wav`) loader & resampler | **VERIFIED (HARDWARE)** | Improves tone naturalness on PC headphone monitoring. |
| Strict Cuvave-only Web Audio input locking (Studio + Chromatic Tuner) | **VERIFIED (HARDWARE)** | Enforces `{ deviceId: { exact } }`, blocks `default`/`communications`, `Monitor of ...`, internal mic, webcam, Bluetooth/HDMI; stops immediately on `track.onended` / `devicechange`; Phase P0 approved (2026-12-26). |

### 2.3 Repository, Documentation, CI & Public Product Website
| Item | Status | Notes |
| --- | --- | --- |
| Zero-latency `AudioWorklet` compressor, `ultra-low` (3 ms) mode, `setSinkId` output picker & loopback latency probe | **IMPLEMENTED (BUILD/UNIT VERIFIED)** | Eliminates the browser's `+6.0 ms` compressor look-ahead with automatic fallback, caches Cab/Reverb IR buffers, prevents `ctx.resume()` autoplay deadlock, and measures round-trip latency via cross-correlation. On Linux PipeWire, OS quantum (`clock.force-quantum 128/256`) governs lower bounds. |
| Bilingual Alpha documentation (`README.md`, `README.pt-BR.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`) | **DONE** | Explicit Alpha warnings (`v0.2.0-alpha`) across docs, HTML metadata, and Studio header. |
| Technical docs (`docs/PROTOCOL.md`, `docs/ARCHITECTURE.md`, `docs/RECOVERY_P3.md`, `docs/ROADMAP.md`) | **DONE** | Covers `mem 0/4/5`, `0x11/0x21/0x22/0x23`, Mode C recovery (`301a:2800`), safety rules, and SPA/site split. |
| GitHub templates (`.github/ISSUE_TEMPLATE/*`, `PULL_REQUEST_TEMPLATE.md`) | **DONE** | Includes dedicated Hardware Compatibility Report template. |
| Automated unit test suite (`tests/*.test.ts` via `npm test`) | **DONE** | 33 tests across 8 suites covering SysEx framing, `mem 5` codec/guards, Cuvave-only filters, hardware registry gating, i18n parity, P3 IR flash codec/whitelists, zero-latency compressor DSP math, and round-trip cross-correlation latency detection. |
| GitHub Actions CI (`.github/workflows/ci.yml`) | **DONE** | Runs `npm install`, `npm run lint`, `npm test`, `npm run build`, and `npm run build:site`. |
| Pure Static Product Landing Page (`landing.html`, `vite.site.config.ts` → `dist-site/`) | **DONE (LIVE ON GITHUB PAGES)** | Dark obsidian/emerald aesthetic, real Cuvave Cube Baby studio photo, all 5 real interactive interface screens, zero live MIDI/audio runtime; routes **Testar Online** to Google AI Studio and **Baixar / Contribuir** to GitHub. |
| GitHub Pages automated deployment (`.github/workflows/pages.yml`) | **DONE (LIVE ON GITHUB PAGES)** | Published free at `https://richardvcampos.github.io/Orion_CuvaveEditor/`. |

---

## 3. Non-Regression Invariants (Must Never Break)

Any future session or PR **must preserve**:
1. **Cuvave-Only Device Isolation:** Neither Web MIDI nor Web Audio (including `TunerModal`) may ever fall back to laptop microphones, OS `default` aliases, loopback monitors, or non-Cuvave MIDI ports.
2. **Manual Disconnect Authority:** When disconnected manually via **Desconectar**, no `devicechange`, `onstatechange`, or click/key gesture may silently reconnect until the user clicks **Conectar Pedal**.
3. **Protocol Safety Lock:** Opcode `0x24` and arbitrary/raw `0x21` remain hard-blocked in `handleSendSysEx`. Only the dedicated Gate 4 single-slot IR writer (`0x4F06` + `irBase 0x69000` + pre-write backup + 1 sector `0x69000..0x70FFF` + byte-by-byte readback) may issue whitelisted `0x21`/`0x22` frames. Permanent `mem 5` per-slot `SAVE` runs immediately (per owner decision) while preserving pre-write snapshot backup, reserved bytes, ACK check, and 48-byte readback verification.
4. **App vs. Static Site Separation:**
   - `npm run build` (`dist/`) serves the live **ORION Cube Studio** directly at `/` (for Google AI Studio and local `npm run dev`).
   - `npm run build:site` (`dist-site/`) builds **only** the static product landing page with `base: './'` and `publicDir: false` (for GitHub Pages).

---

## 4. What Needs To Be Done Next (Prioritized Roadmap)

### Phase P0 — Immediate Alpha Physical Verification (APPROVED — 2026-12-26)
- [x] **Physical USB Unplug/Replug Test (Cuvave `0x4F06`):** Approved by project owner.
- [x] **Manual Connect/Disconnect Toggle Test:** Approved by project owner.
- [x] **End-to-End Link Check on GitHub Pages:** Approved by project owner (`https://richardvcampos.github.io/Orion_CuvaveEditor/`).
- [ ] **Cross-OS Verification (Ongoing with Community):** Collect tests on **Windows 10/11** (Chrome/Edge) and **macOS** (Chrome) in addition to **Ubuntu Linux** via `[HARDWARE]` reports.

### Phase P1 — Alpha Stabilization (`v0.2.0-alpha`)
- [x] **Automated Unit Tests in CI:** Added `npm test` (`tests/protocol.test.ts`, 18 passing tests) covering `enc7`/`dec7`, `sum8inv`, SysEx framing, `0x11`/`0x2100`/`0x3000`, `mem 5` encode/decode round-trip/bypass/diff/duplicate/swap/single-slot merge & guards, Cuvave-only filters, hardware variant registry gating, and i18n parity, wired into `.github/workflows/ci.yml`.
- [x] **Preset Bank Manager Polish:** Added compact **Banco** menu (A/B/C slot duplication, slot swap, and per-slot revert), inline preset renaming, visual diff indicators on `A/B/C`, direct per-slot `SAVE` (read-modify-write by default, replacing the separate `Gravar A/B/C` button), and `Refresh` rename comparing against the last read/saved `mem 5` pedal snapshot.
- [x] **48 kHz DSP Tuning & Latency Controls:** Added selectable `latencyHint` (`interactive` / `balanced` / `playback`) with live `baseLatency` / `outputLatency` readout and output routing feedback in `INPUT / ADC`, plus persistent IndexedDB storage for custom `.wav` IR slots (1–8) with **Restaurar fábrica** action.
- [x] **Bundle Code-Splitting:** Lazy-loaded `AnalysisView`, `MemoryMapView`, `MidiSysExView`, `StageModal`, `TunerModal`, and `FootswitchModal` in `App.tsx` (and all preview screens in `LandingPage.tsx`) via `React.lazy` + `Suspense`.

### Phase P2 — Multi-Hardware & Beta Preparation (`v0.5.0-beta`)
- [x] **Hardware Variant Registry:** Added `src/core/hardwareRegistry.ts` with verified profile for **Cube Baby Guitar (`0x4F06`)** and safe read-only profiles for **Bass (`0x76DF`)**, **Acoustic (`0x4FCE`)**, **Black/V2 (`0x5032`)**, and unknown chip IDs; auto-locks writes when `0x2100` reports an unverified variant and displays the registry table in `MidiSysExView`.
- [x] **Internationalization (`pt-BR` / `en`):** Added typed `src/core/i18n.ts` dictionary + persisted `PT | EN` switcher (`LanguageSwitcher`) in both Studio (`App.tsx` + `StudioLinearView.tsx`) and static Landing Page (`LandingPage.tsx`).
- [x] **Guided First-Time Onboarding:** Added lightweight, dismissible, bilingual (`pt-BR` / `en`) `OnboardingBanner` shown when no Cuvave is connected, covering data USB cable, closing CubeSuite/other MIDI apps, and browser MIDI/Audio permissions.

### Phase P3 — Safety-Gated Future Research (BLOCKED Until Explicitly Authorized)
- [x] **Read-Only IR Flash Preparation Tooling (`src/core/irFlashPrep.ts` + `tests/irFlashPrep.test.ts` + `MidiSysExView`):** Added strictly read-only (`0x23`) 8-sector IR flash inspector (`0x69000..0x70FFF`, `recordLen = 2056` B, tail occupancy check, chip ID `0x4F06` & `irBase` check, CRC-16), dump + SHA-256 manifest export, and 4-gate safety readiness checklist (`writesAllowed: false`).
- [x] **Physical 8-Sector IR Scan on Hardware (`0x4F06`, 2026-12-27):** Confirmed on real Cube Baby Guitar — `0x69000..0x70FFF` (32,768 B, CRC-16 `0xF41A`, SHA-256 `F4B1F857...4B0F59F`), `irBaseMatches = true`, `blockSize = 128 B`, 8/8 sectors populated, 0 warnings, and **0 occupied tail bytes** (`2056..4095` clean in all 8 sectors). All 8 headers decode identically as `uint32 LE flag = 1` + `float32 LE gain` (`0.72`, `0.75`, `0.76`, `0.66`, `0.70`, `0.70`, `0.70`, `0.70`).
- [x] **Physical Data + Full Flash Backups Verified (`0x4F06`, 2026-12-27):**
  - Data Backup (`0x60000..0x72FFF`, `77,824 B`): CRC-16 `0x5FA4`, SHA-256 `0858F145...D034CA36`.
  - Full Flash Backup (`0xC00000..0xC7B217`, `504,344 B`, `mem 4` calibrated to `0x834724` / `+0xC4` matching `mem 0`): CRC-16 `0x6DFA`, SHA-256 `E220A7F9...E314DDE2`, Variant **`A_FACTORY`** confirmed (`vec700Match = true`, `hooksState = factory`, `patchAreaZero = true`, `cbp2Active = false`). `presetsMem5Hex` matches identically across both backups.
- [x] **Offline 512-Float32 IR Binary Codec & Validator (`src/core/irFlashPrep.ts` + `MidiSysExView`):** Added pure `decodeIrSlotRecord`, `encodeIrSlotRecord` (`2,056 B`: `uint32 LE flag=1` + `float32 LE gain` + `512 × float32 LE taps`), and `analyzeIrFlashBinary` (peak, RMS, DC offset, NaN/Inf check, clean tail check, exact byte-for-byte round-trip check), runnable automatically after `0x23` scan or offline via **Validar .bin IR (offline)**. **VERIFIED on real `0x4F06` `.bin` dump (`CRC-16 0xF41A`, 2026-12-27):** **8/8 slots OK, 8/8 exact byte-for-byte round-trip**, `flag = 1`, `gain = 0.6600..0.7600`, `peak = 0.9307..1.0000`, `RMS = 0.0858..0.1688`, `500..512` non-zero taps, 0 `NaN`/`Infinity`.
- [x] **Direct Hardware IR Upload to Pedal Flash (Gate 4 — VERIFIED ON HARDWARE `0x4F06`, 2026-12-27):** Explicitly authorized by project owner. Implemented strictly for **1 slot at a time** (`IR 1..8`) on verified `0x4F06` (`irBase 0x69000`), accessible both from the **MIDI SysEx** console (with Dry-Run frame preview and session backup requirement) and directly from the **Studio Linear → IR CAB** panel (**Gravar no Pedal (IR X)**, which auto-reads `0x2100`, keeps `.wav` auditioning live in the browser until clicked, automatically downloads the 4 KB pre-write sector `.bin` backup before erasing, verifies 4,096 B readback byte-by-byte, and shows **Restaurar Backup IR X**). Protected by `beforeunload` guard and strict `0x21`/`0x22` byte-level whitelists (generic `handleSendSysEx` still blocks raw `0x21` and ALL `0x24`). **Live hardware tests PASSED byte-for-byte:** initial `IR 8 / 0x70000` write (`DB FENDER JENP10R (Clean).wav`, `2,056/2,056 B` exact, clean tail `2056..4095`, CRC-16 **`0xAD4E`**, pre-write backup CRC-16 **`0x5D3D`** matching the initial dump manifest), followed by **3 additional IR writes across different slot positions via Studio Linear with zero errors**:
  1. ~~Verified sector map, erase boundaries, and exact binary payload format for `0x4F06`~~ (8/8 sectors, clean tails, and exact `2,056 B` byte-for-byte round-trip **VERIFIED**),
  2. ~~Mandatory pre-write full Flash backup verification (SHA-256 + CRC-16)~~ (verified on owner's `0x4F06` unit),
  3. ~~Proven recovery procedure in case of interrupted USB transfer~~ (Gate 3 — **VERIFIED on `0x4F06` / Linux, 2026-12-27**: runbook in `docs/RECOVERY_P3.md`; **Modo C** enters `301a:2800` Mass Storage / SCSI, 12M, `usb-storage`, and cleanly returns to normal `301a:5555` / `0x4F06`), and
  4. ~~Explicit authorization & live verification on `0x4F06`~~ (**AUTHORIZED & VERIFIED 2026-12-27** — initial `IR 8 / 0x70000` + 3 additional IR slot positions written and verified with zero errors).
