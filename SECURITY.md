# Security & Hardware Safety Policy (Alpha)

## Alpha Software Warning

**ORION Cube Studio** (`v0.1.0-alpha.1`) is experimental **Alpha** software that exchanges low-level Web MIDI SysEx packets with physical Cuvave / M-Vave Cube Baby hardware. While multiple layers of defensive checks are built in, **all use with physical hardware is at the user's own risk.**

---

## Built-in Hardware & MIDI Guardrails

To minimize the risk of corrupting a pedal or connecting to unintended devices, ORION Cube Studio enforces the following protections:

1. **Destructive Opcode Blocklist:** Opcodes `0x21` (Flash Erase) and `0x24` are explicitly rejected inside the SysEx send pipeline (`src/App.tsx`).
2. **Strict Device Identification:**
   - Web MIDI connections filter for Cuvave / Cube Baby port names and require a valid `0x11` SINCO / Cube Baby identity response within 2.4 seconds; unrecognized ports are automatically disconnected.
   - Web Audio live input and the Chromatic Tuner strictly filter for Cuvave / Cube Baby USB audio inputs and reject system `default` aliases, internal microphones, webcams, and loopback monitors.
3. **Permanent Write Safeguards:** Saving the 3-preset bank (`mem 5`) requires an explicit confirmation click, creates an in-memory pre-write snapshot, and performs a 48-byte readback check.
4. **No External Data Exfiltration:** All MIDI SysEx traffic, DSP audio processing, and Flash backups stay **100% local in your browser**. No audio or SysEx data is uploaded to remote servers.

---

## Reporting a Security or Hardware-Safety Issue

If you discover a bug that could cause:
- Unintended writes to Flash/RAM memory on a Cube Baby pedal,
- Bypass of the Cuvave-only MIDI or audio input filter, or
- A web security vulnerability (XSS, unsafe file import, etc.),

please **do not** disclose an exploit publicly before maintainers can review it. Open a private security advisory via GitHub's **Security → Advisories → Report a vulnerability** tab (once enabled on the repository), or open an issue marked `[SAFETY]` describing the reproduction steps without destructive payloads.
