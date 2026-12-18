import React, { useEffect, useState } from 'react';
import { X, Zap } from 'lucide-react';
import { AMP_MODELS, CAB_SLOTS, CB2_DLY_TIPOS, CB2_MOD_TIPOS, CB2_REV_TIPOS } from '../core/protocol';
import type { Cb2Preset, OrionExtension } from '../types/cubebaby';

interface StageModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'preset' | 'pedal';
  onModeChange: (m: 'preset' | 'pedal') => void;
  slot: 0 | 1 | 2;
  onSlotChange: (s: 0 | 1 | 2) => void;
  presets: [Cb2Preset, Cb2Preset, Cb2Preset];
  activePreset: Cb2Preset;
  orion: OrionExtension;
  onToggleBoost: () => void;
  onToggleBlockBit: (bit: number) => void;
  onTapTempo: () => void;
  onOpenTuner: () => void;
  meters: { inPeak: number; outL: number; outR: number; inClip: boolean };
}

export const StageModal: React.FC<StageModalProps> = ({
  open,
  onClose,
  mode,
  onModeChange,
  slot,
  onSlotChange,
  presets,
  activePreset,
  orion,
  onToggleBoost,
  onToggleBlockBit,
  onTapTempo,
  onOpenTuner,
  meters,
}) => {
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (!open) return;
    const ms = Math.round(60000 / Math.max(40, Math.min(240, activePreset.dlyBpm)));
    const id = window.setInterval(() => {
      setPulse(true);
      window.setTimeout(() => setPulse(false), 110);
    }, ms);
    return () => window.clearInterval(id);
  }, [open, activePreset.dlyBpm]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const amp = AMP_MODELS[activePreset.ampType];
  const cab = CAB_SLOTS[activePreset.cabSlot];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo Palco ORION"
      className="fixed inset-0 z-50 bg-[#07090E] flex flex-col justify-between p-6 md:p-10"
    >
      {/* Topo palco */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252E3F] pb-4">
        <div className="flex items-center gap-4">
          <span className="font-display text-lg font-bold tracking-wide text-amber-400">
            ORION STAGE
          </span>
          <div className="flex items-center bg-[#131822] border border-[#252E3F] rounded-lg p-1">
            <button
              type="button"
              onClick={() => onModeChange('preset')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'preset' ? 'bg-[#F1F5F9] text-[#0B0E14]' : 'text-[#8E9BAE] hover:text-white'
              }`}
            >
              PRESET
            </button>
            <button
              type="button"
              onClick={() => onModeChange('pedal')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'pedal' ? 'bg-[#F1F5F9] text-[#0B0E14]' : 'text-[#8E9BAE] hover:text-white'
              }`}
            >
              LIVE
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenTuner}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#131822] border border-[#252E3F] text-[#F1F5F9] hover:border-cyan-400 transition-colors whitespace-nowrap"
          >
            Afinador
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#1A212E] border border-[#252E3F] text-[#F1F5F9] hover:bg-[#252E3F] flex items-center gap-1.5 whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            Sair do Palco
          </button>
        </div>
      </div>

      {/* Centro gigante legivel a distancia */}
      <div className="flex-1 flex flex-col items-center justify-center gap-8 my-6 max-w-5xl mx-auto w-full">
        <div className="text-center space-y-2">
          <div className="text-xs font-mono-tab tracking-widest uppercase text-[#8E9BAE]">
            {mode === 'preset' ? `SLOT ${'ABC'[slot]} ATIVO` : 'MODO LIVE DIRETO'} · ENTRADA{' '}
            {meters.inClip ? (
              <span className="text-red-400 font-semibold">CLIP ADC</span>
            ) : (
              <span className="text-emerald-400">NOMINAL</span>
            )}
          </div>
          <h2 className="font-display text-5xl md:text-7xl font-bold text-[#F1F5F9] tracking-tight">
            {activePreset.nome || `Preset ${'ABC'[slot]}`}
          </h2>
          <p className="text-base md:text-lg text-[#8E9BAE]">
            {amp.name} · {cab.name} · {CB2_MOD_TIPOS[activePreset.modTipo]} ·{' '}
            {CB2_DLY_TIPOS[activePreset.dlyTipo]} · {CB2_REV_TIPOS[activePreset.revTipo]}
          </p>
        </div>

        {/* Seletor gigante A / B / C */}
        <div className="grid grid-cols-3 gap-4 w-full">
          {([0, 1, 2] as const).map((idx) => {
            const isSel = mode === 'preset' && slot === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onModeChange('preset');
                  onSlotChange(idx);
                }}
                className={`py-6 px-4 rounded-xl border text-left transition-all ${
                  isSel
                    ? 'bg-amber-500 text-[#0B0E14] border-amber-400 shadow-lg'
                    : 'bg-[#131822] text-[#F1F5F9] border-[#252E3F] hover:border-amber-500/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-3xl font-bold">{'ABC'[idx]}</span>
                  <span className={`text-xs font-mono-tab ${isSel ? 'text-[#0B0E14]/80' : 'text-[#8E9BAE]'}`}>
                    {AMP_MODELS[presets[idx].ampType].name}
                  </span>
                </div>
                <div className="mt-2 text-base font-semibold truncate">
                  {presets[idx].nome || `Preset ${'ABC'[idx]}`}
                </div>
              </button>
            );
          })}
        </div>

        {/* Botoes de palco: Boost + Bypass Mod/Delay/Reverb + Tap Tempo */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 w-full">
          <button
            type="button"
            onClick={onToggleBoost}
            className={`py-4 px-3 rounded-xl border text-sm font-semibold flex flex-col items-center justify-center gap-1 transition-colors ${
              orion.boostOn
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-[#131822] border-[#252E3F] text-[#8E9BAE] hover:text-white'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>Boost +{orion.boostDb} dB</span>
          </button>

          {[
            { label: 'MOD', bit: 2, sub: CB2_MOD_TIPOS[activePreset.modTipo] },
            { label: 'DELAY', bit: 3, sub: CB2_DLY_TIPOS[activePreset.dlyTipo] },
            { label: 'REVERB', bit: 4, sub: CB2_REV_TIPOS[activePreset.revTipo] },
          ].map((blk) => {
            const on = !!(activePreset.ativos & (1 << blk.bit));
            return (
              <button
                key={blk.bit}
                type="button"
                onClick={() => onToggleBlockBit(blk.bit)}
                className={`py-4 px-3 rounded-xl border text-sm font-semibold flex flex-col items-center justify-center gap-1 transition-colors ${
                  on
                    ? 'bg-[#1A212E] border-emerald-500/60 text-[#F1F5F9]'
                    : 'bg-[#0F131B] border-[#252E3F] text-[#64748B]'
                }`}
              >
                <span>{blk.label}</span>
                <span className="text-xs font-normal opacity-80">{on ? blk.sub : 'Bypass'}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onTapTempo}
            className="py-4 px-3 rounded-xl border border-amber-500/70 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-semibold flex flex-col items-center justify-center gap-1 transition-colors"
          >
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full transition-transform ${
                  pulse ? 'bg-amber-300 scale-125' : 'bg-amber-500/60 scale-100'
                }`}
              />
              <span>TAP TEMPO</span>
            </div>
            <span className="font-mono-tab text-base">{activePreset.dlyBpm} BPM</span>
          </button>
        </div>
      </div>

      {/* Medidores L/R no rodape do Palco */}
      <div className="max-w-5xl mx-auto w-full border-t border-[#252E3F] pt-4 flex items-center gap-6">
        <div className="flex-1 space-y-1.5">
          <div className="flex items-center gap-3 text-xs font-mono-tab text-[#8E9BAE]">
            <span className="w-6">L</span>
            <div className="flex-1 h-2 bg-[#131822] rounded overflow-hidden border border-[#252E3F]">
              <div
                className="h-full bg-emerald-500 transition-all duration-75"
                style={{ width: `${Math.round(meters.outL * 100)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono-tab text-[#8E9BAE]">
            <span className="w-6">R</span>
            <div className="flex-1 h-2 bg-[#131822] rounded overflow-hidden border border-[#252E3F]">
              <div
                className="h-full bg-cyan-400 transition-all duration-75"
                style={{ width: `${Math.round(meters.outR * 100)}%` }}
              />
            </div>
          </div>
        </div>
        <div className="text-xs text-[#8E9BAE] font-mono-tab whitespace-nowrap">
          Esc para sair · 48 kHz Estéreo
        </div>
      </div>
    </div>
  );
};
