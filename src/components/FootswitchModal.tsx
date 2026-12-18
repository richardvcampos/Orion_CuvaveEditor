import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { FootswitchAction, FootswitchMap } from '../types/cubebaby';

interface FootswitchModalProps {
  open: boolean;
  onClose: () => void;
  footswitches: FootswitchMap;
  onChange: (next: FootswitchMap) => void;
  onSimulateAction: (action: FootswitchAction) => void;
}

const ACTION_OPTIONS: { value: FootswitchAction; label: string }[] = [
  { value: 'preset_a', label: 'Carregar Preset A' },
  { value: 'preset_b', label: 'Carregar Preset B' },
  { value: 'preset_c', label: 'Carregar Preset C' },
  { value: 'toggle_boost', label: 'Ligar/Desligar Boost' },
  { value: 'toggle_drive', label: 'Ligar/Desligar Drive (OD/Dist)' },
  { value: 'toggle_prefx', label: 'Alternar Pré-FX (Gate/Comp)' },
  { value: 'toggle_amp', label: 'Bypass AMP' },
  { value: 'toggle_cab', label: 'Bypass IR CAB' },
  { value: 'toggle_mod', label: 'Bypass MOD' },
  { value: 'toggle_delay', label: 'Bypass DELAY' },
  { value: 'toggle_reverb', label: 'Bypass REVERB' },
  { value: 'tap_tempo', label: 'Tap Tempo (BPM)' },
  { value: 'tuner', label: 'Abrir Afinador (MODO 4)' },
  { value: 'toggle_live_preset', label: 'Alternar PRESET ↔ LIVE' },
  { value: 'reverb_hold', label: 'Freeze / Hold de Reverb' },
  { value: 'none', label: 'Sem função' },
];

export const FootswitchModal: React.FC<FootswitchModalProps> = ({
  open,
  onClose,
  footswitches,
  onChange,
  onSimulateAction,
}) => {
  const [tab, setTab] = useState<'presetMode' | 'liveMode'>('presetMode');
  const [lastTriggered, setLastTriggered] = useState<string>('Clique rápido (< limite) ou segure um pé abaixo para testar.');
  const [holdingKey, setHoldingKey] = useState<'A' | 'B' | 'C' | null>(null);
  const pressStartRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  if (!open) return null;

  const currentMap = footswitches[tab];

  const updatePair = (sw: 'A' | 'B' | 'C', kind: 'tap' | 'hold', action: FootswitchAction) => {
    onChange({
      ...footswitches,
      [tab]: {
        ...currentMap,
        [sw]: {
          ...currentMap[sw],
          [kind]: action,
        },
      },
    });
  };

  const handleSimDown = (sw: 'A' | 'B' | 'C') => {
    pressStartRef.current = performance.now();
    setHoldingKey(sw);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      const action = currentMap[sw].hold;
      const label = ACTION_OPTIONS.find((a) => a.value === action)?.label || action;
      setLastTriggered(`Pé ${sw} [SEGURAR ≥ ${footswitches.holdThresholdMs} ms] → ${label}`);
      onSimulateAction(action);
      setHoldingKey(null);
    }, footswitches.holdThresholdMs);
  };

  const handleSimUp = (sw: 'A' | 'B' | 'C') => {
    if (holdingKey !== sw) return;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const elapsed = Math.round(performance.now() - pressStartRef.current);
    setHoldingKey(null);
    if (elapsed < footswitches.holdThresholdMs) {
      const action = currentMap[sw].tap;
      const label = ACTION_OPTIONS.find((a) => a.value === action)?.label || action;
      setLastTriggered(`Pé ${sw} [TOQUE CURTO ${elapsed} ms] → ${label}`);
      onSimulateAction(action);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configurador de Pés com Duas Funções"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl bg-[#131822] border border-[#252E3F] rounded-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-[#252E3F] pb-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#F1F5F9]">
              Pés com Duas Funções (Toque Curto + Segurar)
            </h3>
            <p className="text-xs text-[#8E9BAE] mt-0.5">
              Extensão ORION v1 baseada no xTickCount (0x801528, tick 1 ms). Custo de CPU próximo de zero no Núcleo 0.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#8E9BAE] hover:text-white hover:bg-[#1A212E]"
            aria-label="Fechar configurador de pés"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Seletor de modo + threshold */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center bg-[#0B0E14] border border-[#252E3F] rounded-lg p-1">
            <button
              type="button"
              onClick={() => setTab('presetMode')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                tab === 'presetMode' ? 'bg-amber-500 text-[#0B0E14]' : 'text-[#8E9BAE] hover:text-white'
              }`}
            >
              Modo PRESET
            </button>
            <button
              type="button"
              onClick={() => setTab('liveMode')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                tab === 'liveMode' ? 'bg-amber-500 text-[#0B0E14]' : 'text-[#8E9BAE] hover:text-white'
              }`}
            >
              Modo LIVE
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#8E9BAE]">Tempo para Segurar:</span>
            {[350, 500, 700].map((ms) => (
              <button
                key={ms}
                type="button"
                onClick={() => onChange({ ...footswitches, holdThresholdMs: ms })}
                className={`px-2.5 py-1 rounded border font-mono-tab ${
                  footswitches.holdThresholdMs === ms
                    ? 'bg-[#1A212E] border-amber-500 text-amber-300'
                    : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                }`}
              >
                {ms} ms
              </button>
            ))}
          </div>
        </div>

        {/* Grid A / B / C */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['A', 'B', 'C'] as const).map((sw) => (
            <div key={sw} className="bg-[#0B0E14] border border-[#252E3F] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-bold text-[#F1F5F9]">Footswitch {sw}</span>
                <span className="text-[11px] font-mono-tab text-[#8E9BAE]">
                  {sw === 'A' ? 'bit 3' : sw === 'B' ? 'bit 0' : 'bit 10'}
                </span>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] text-[#8E9BAE] block">Toque curto (&lt; {footswitches.holdThresholdMs} ms)</span>
                <select
                  value={currentMap[sw].tap}
                  onChange={(e) => updatePair(sw, 'tap', e.target.value as FootswitchAction)}
                  className="w-full bg-[#131822] border border-[#252E3F] rounded-lg px-2.5 py-2 text-xs text-[#F1F5F9]"
                >
                  {ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-amber-400 block">Segurar (≥ {footswitches.holdThresholdMs} ms)</span>
                <select
                  value={currentMap[sw].hold}
                  onChange={(e) => updatePair(sw, 'hold', e.target.value as FootswitchAction)}
                  className="w-full bg-[#131822] border border-[#252E3F] rounded-lg px-2.5 py-2 text-xs text-[#F1F5F9]"
                >
                  {ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onPointerDown={() => handleSimDown(sw)}
                onPointerUp={() => handleSimUp(sw)}
                onPointerLeave={() => handleSimUp(sw)}
                className={`w-full py-2.5 rounded-lg border text-xs font-semibold transition-colors select-none ${
                  holdingKey === sw
                    ? 'bg-amber-500 text-[#0B0E14] border-amber-400'
                    : 'bg-[#1A212E] border-[#252E3F] text-[#F1F5F9] hover:border-amber-500/60'
                }`}
              >
                {holdingKey === sw ? 'Segurando...' : `Testar Pé ${sw}`}
              </button>
            </div>
          ))}
        </div>

        <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg px-4 py-2.5 text-xs font-mono-tab text-cyan-300">
          {lastTriggered}
        </div>
      </div>
    </div>
  );
};
