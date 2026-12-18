# Contributing to ORION Cube Studio (Alpha)

Thank you for your interest in contributing to **ORION Cube Studio**! Because this project is in **Alpha** (`v0.1.0-alpha.1`) and communicates directly with physical guitar pedals over Web MIDI SysEx, we prioritize **hardware safety**, **protocol accuracy**, and **reproducible testing**.

---

## Hardware Safety Rules (Mandatory)

Any contribution touching `src/core/protocol.ts` or MIDI transmission in `src/App.tsx` **must** follow these rules:

1. **Never enable destructive opcodes (`0x21` Flash Erase, `0x24`)** without explicit, peer-reviewed hardware verification and an opt-in multi-step safety workflow.
2. **Preserve Cuvave-only device filtering** for both Web MIDI (`0x11` identity check) and Web Audio (never fall back to system default microphones or unrelated MIDI ports).
3. **Preserve readback verification and confirmation prompts** before any permanent write to pedal memory.
4. **Never claim hardware compatibility without actual physical pedal testing.** Clearly state which Cube Baby model/revision, OS, and browser were tested.

---

## Development Workflow

```bash
# Install dependencies
npm install

# Run local dev server
npm run dev

# Type-check (must pass with zero errors)
npm run lint

# Production build (must pass with zero errors)
npm run build
```

### Pull Request Checklist

- Keep PRs focused on a single bug fix, documentation improvement, or feature.
- Run `npm run lint` and `npm run build` locally before opening a PR.
- Write code, TypeScript types, identifiers, and technical comments in **English**.
- User-facing UI strings should remain consistent with the existing `pt-BR` interface until full i18n is introduced.
- Fill out the [Pull Request Template](.github/PULL_REQUEST_TEMPLATE.md) and clearly state whether your changes were tested on physical hardware or in browser-only mode.

---

## Reporting Bugs & Hardware Compatibility

- **Bugs:** Use the [Bug Report](.github/ISSUE_TEMPLATE/bug_report.md) template and attach console errors or redacted SysEx TX/RX logs when applicable.
- **Hardware Reports:** If you tested on a Cube Baby unit (Guitar, Bass, Acoustic, or another revision), please submit a [Hardware Report](.github/ISSUE_TEMPLATE/hardware_report.md) with your OS, browser, MIDI port name, and `0x11` identity string.
- **Privacy:** Do not upload personal credentials or full proprietary firmware dumps if you do not have the right to redistribute them.
