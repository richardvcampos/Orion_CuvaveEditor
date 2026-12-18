## Summary
Briefly describe the change and which issue it addresses.

## Type of Change
- [ ] Bug fix
- [ ] Alpha feature / enhancement
- [ ] Documentation update
- [ ] Protocol / Web MIDI change
- [ ] DSP / Web Audio change

## Verification
- [ ] `npm run lint` passes with zero errors
- [ ] `npm run build` succeeds
- [ ] Tested on physical Cuvave / Cube Baby hardware (specify model, OS, and browser below)
- [ ] Browser-only test (no physical pedal attached)

### Hardware Test Details (if applicable)
- **Pedal:**
- **OS / Browser:**
- **Tests performed:**

## Safety Checklist (Required for MIDI / Protocol / Audio Changes)
- [ ] Destructive opcodes (`0x21`, `0x24`) remain blocked
- [ ] Cuvave-only MIDI & Audio filters remain enforced (no fallback to default mic/other MIDI ports)
- [ ] No sensitive local dumps or credentials committed
