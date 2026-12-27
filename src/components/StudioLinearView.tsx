import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Copy,
  FolderOpen,
  Lock,
  RotateCcw,
  Save,
  Sliders,
  Undo2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  AMP_MODELS,
  CAB_SLOTS,
  CB2_DLY_FIGS,
  CB2_DLY_TIPOS,
  CB2_KNOB_MAPS,
  CB2_LFO_FORMAS,
  CB2_MOD_TIPOS,
  CB2_REV_TIPOS,
  DRIVE_MODELS,
  cb2DelayEffectiveMs,
  cb2HasStereoBeforeMono,
  cb2MinimaxSplit,
  toggleCb2CoreBlock,
  type SlotDiffSummary,
} from '../core/protocol';
import { TRANSLATIONS, type Locale } from '../core/i18n';
import { normalizeIrTapsForFlash } from '../core/irFlashPrep';
import {
  decodeWavTo512Taps,
  type AudioDiagnostics,
  type AudioLatencyHint,
  type AudioOutputDevice,
  type EngineMeters,
  type RoundTripProbeResult,
} from '../audio/dspEngine';
import type {
  Cb2Preset,
  CoreBlockId,
  CustomIrSlot,
  DelayType,
  DriveModelId,
  ModType,
  OrionExtension,
  PickupProfile,
  ReverbType,
  StudioBlockKey,
} from '../types/cubebaby';
import { Knob } from './Knob';
import { PedalArt } from './PedalArt';

interface StudioLinearViewProps {
  slot: 0 | 1 | 2;
  onSlotChange: (s: 0 | 1 | 2) => void;
  presets: [Cb2Preset, Cb2Preset, Cb2Preset];
  activePreset: Cb2Preset;
  onChangePreset: (updater: (prev: Cb2Preset) => Cb2Preset) => void;
  orion: OrionExtension;
  onChangeOrion: (updater: (prev: OrionExtension) => OrionExtension) => void;
  masterGlobal: number;
  onChangeMasterGlobal: (v: number) => void;
  saidaMono: boolean;
  onToggleSaidaMono: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onSave: () => void;
  saveStatus: string;
  irSlots: CustomIrSlot[];
  onUpdateIrSlot: (slotObj: CustomIrSlot) => void;
  onResetIrSlot?: (slot: number) => void;
  latencyHint?: AudioLatencyHint;
  onChangeLatencyHint?: (hint: AudioLatencyHint) => void;
  audioDiagnostics?: AudioDiagnostics;
  audioOutputs?: AudioOutputDevice[];
  selectedAudioOutputId?: string;
  onSelectAudioOutput?: (deviceId: string) => void;
  sinkSelectionSupported?: boolean;
  roundTripBusy?: boolean;
  roundTripProbe?: RoundTripProbeResult | null;
  onMeasureRoundTripLatency?: () => void;
  isPlaying: boolean;
  liveInput: boolean;
  audioInputs: { deviceId: string; label: string }[];
  selectedAudioInputId: string;
  onSelectAudioInput: (deviceId: string) => void;
  liveInputError: string;
  meters: EngineMeters;
  onTapTempo: () => void;
  onOpenStage: () => void;
  onOpenTuner: () => void;
  onOpenFootswitches: () => void;
  onJumpToSituation: (sitId: string) => void;
  midiConnected: boolean;
  readOnlyLock: boolean;
  onToggleReadOnlyLock: () => void;
  onSaveMem5Bank?: () => void;
  onSaveActiveSlotToPedal?: () => void;
  usbLoopback: boolean | null;
  usbLoopbackBusy: boolean;
  onToggleUsbLoopback: () => void;
  onReadPedalBankMem5: () => void;
  pedalBankBusy: boolean;
  pedalBankMsg: string;
  slotDiffs?: [SlotDiffSummary, SlotDiffSummary, SlotDiffSummary] | null;
  onDuplicateSlot?: (fromSlot: 0 | 1 | 2, toSlot: 0 | 1 | 2) => void;
  onSwapSlots?: (slotA: 0 | 1 | 2, slotB: 0 | 1 | 2) => void;
  onRevertSlotFromPedal?: (targetSlot: 0 | 1 | 2) => void;
  onImportBankFile: (file: File) => void;
  locale?: Locale;
  irFlashBusy?: boolean;
  irWriteStatus?: { slot: number; ok: boolean; message: string } | null;
  lastIrSlotBackup?: { slot: number; crc16Hex: string; savedAt: string } | null;
  onWriteIrFlashSlot?: (slotNum: number, record2056: Uint8Array, sourceLabel: string) => void;
  onRestoreIrSlotBackup?: () => void;
}

const CORE_TO_KEY: Record<CoreBlockId, Exclude<StudioBlockKey, 'input' | 'prefx' | 'drive'>> = {
  0: 'amp',
  1: 'cab',
  2: 'mod',
  3: 'delay',
  4: 'reverb',
};

export const StudioLinearView: React.FC<StudioLinearViewProps> = ({
  slot,
  onSlotChange,
  presets,
  activePreset,
  onChangePreset,
  orion,
  onChangeOrion,
  masterGlobal,
  onChangeMasterGlobal,
  saidaMono,
  onToggleSaidaMono,
  canUndo,
  onUndo,
  onSave,
  saveStatus,
  irSlots,
  onUpdateIrSlot,
  onResetIrSlot,
  latencyHint = 'ultra-low',
  onChangeLatencyHint,
  audioDiagnostics,
  audioOutputs = [],
  selectedAudioOutputId = '',
  onSelectAudioOutput,
  sinkSelectionSupported = false,
  roundTripBusy = false,
  roundTripProbe = null,
  onMeasureRoundTripLatency,
  isPlaying,
  liveInput,
  audioInputs,
  selectedAudioInputId,
  onSelectAudioInput,
  liveInputError,
  meters,
  onTapTempo,
  onOpenStage,
  onOpenTuner,
  onOpenFootswitches,
  onJumpToSituation,
  midiConnected,
  readOnlyLock,
  onToggleReadOnlyLock,
  onSaveMem5Bank,
  onSaveActiveSlotToPedal,
  usbLoopback,
  usbLoopbackBusy,
  onToggleUsbLoopback,
  onReadPedalBankMem5,
  pedalBankBusy,
  pedalBankMsg,
  slotDiffs = null,
  onDuplicateSlot,
  onSwapSlots,
  onRevertSlotFromPedal,
  onImportBankFile,
  locale = 'pt-BR',
  irFlashBusy = false,
  irWriteStatus = null,
  lastIrSlotBackup = null,
  onWriteIrFlashSlot,
  onRestoreIrSlotBackup,
}) => {
  const t = TRANSLATIONS[locale];
  const [selectedBlock, setSelectedBlock] = useState<StudioBlockKey>('amp');
  const [dragCoreIdx, setDragCoreIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [irMinPhase, setIrMinPhase] = useState<boolean>(true);
  const [irUploadMsg, setIrUploadMsg] = useState<string>('');
  const [bankMenuOpen, setBankMenuOpen] = useState<boolean>(false);
  const irInputRef = useRef<HTMLInputElement | null>(null);
  const bankFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeSlotDiff = slotDiffs?.[slot] ?? null;
  const isActiveSlotDirty = !!activeSlotDiff?.changed;

  const minimax = useMemo(() => cb2MinimaxSplit(activePreset), [activePreset]);
  const stereoWarn = useMemo(() => cb2HasStereoBeforeMono(activePreset), [activePreset]);
  const delayEff = useMemo(() => cb2DelayEffectiveMs(activePreset), [activePreset]);

  const activeDriveSpec = useMemo(
    () => DRIVE_MODELS.find((m) => m.id === orion.driveModel) ?? DRIVE_MODELS[0],
    [orion.driveModel]
  );

  // Percentual realista do orcamento de 2.667 us baseado nos pesos + extensao ORION Pre-FX/Drive no N0
  const preFxWeight =
    (orion.gateOn ? 4 : 0) +
    (orion.compOn ? 7 : 0) +
    (orion.boostOn ? 2 : 0) +
    (orion.octOn ? 9 : 0) +
    (orion.driveOn ? Math.round(activeDriveSpec.cpuUs / 10) : 0);
  const n0Pct = Math.min(115, Math.round(((minimax.n0Peso + preFxWeight) / 100) * 100));
  const n1Pct = Math.min(115, Math.round((minimax.n1Peso / 100) * 100));

  const isCoreOn = (blk: CoreBlockId): boolean => {
    if (blk === 1) return !!(activePreset.ativos & 2) && activePreset.cabSlot > 0;
    return !!(activePreset.ativos & (1 << blk));
  };

  const toggleCoreBypass = (blk: CoreBlockId) => {
    onChangePreset((prev) => toggleCb2CoreBlock(prev, blk));
  };

  const moveCoreBlock = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx > 4) return;
    onChangePreset((prev) => {
      const next = [...prev.ordem] as [
        CoreBlockId,
        CoreBlockId,
        CoreBlockId,
        CoreBlockId,
        CoreBlockId,
      ];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, ordem: next };
    });
  };

  const handleIrWavSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetSlot = activePreset.cabSlot > 0 ? activePreset.cabSlot : 4;
    try {
      setIrUploadMsg(
        irMinPhase
          ? 'Reamostrando para 48 kHz e aplicando Fase Mínima (512 taps)...'
          : 'Decodificando e reamostrando para 48 kHz (512 taps)...'
      );
      const irObj = await decodeWavTo512Taps(file, targetSlot, { minPhase: irMinPhase });
      onUpdateIrSlot(irObj);
      onChangePreset((p) => ({ ...p, cabSlot: targetSlot, ativos: p.ativos | 2 }));
      const energyTxt =
        typeof irObj.energyKeptPct === 'number' ? ` · ${irObj.energyKeptPct}% da energia` : '';
      const phaseTxt = irObj.minPhase ? ' · Fase Mínima' : ' · Corte Linear';
      setIrUploadMsg(
        `Slot ${targetSlot}: ${irObj.fileName} (${irObj.sampleRateOriginal} Hz → 48 kHz${phaseTxt}${energyTxt})`
      );
    } catch {
      setIrUploadMsg('Não foi possível decodificar este arquivo WAV. Verifique se é PCM válido.');
    }
  };

  const activeIrObj = irSlots.find((s) => s.slot === activePreset.cabSlot) || irSlots[0];

  const getCoreSubtitle = (blk: CoreBlockId): string => {
    const on = isCoreOn(blk);
    if (!on) return 'Bypass';
    if (blk === 0) return `${activePreset.ampType + 1}. ${AMP_MODELS[activePreset.ampType].name}`;
    if (blk === 1) return `${activePreset.cabSlot}. ${activeIrObj?.name.replace(/^IR \d+ · /, '') || 'IR'}`;
    if (blk === 2) {
      const st = activePreset.modFlags & 1 ? 'Estéreo' : 'Mono';
      return `${CB2_MOD_TIPOS[activePreset.modTipo]} · ${st}`;
    }
    if (blk === 3) {
      const modeTxt = activePreset.dlyFlags & 1 ? 'PP' : orion.delayWide ? 'Largo' : 'Mono';
      return `${CB2_DLY_TIPOS[activePreset.dlyTipo]} · ${Math.round(delayEff.ms)} ms · ${modeTxt}`;
    }
    const st = activePreset.revFlags & 1 ? 'Estéreo' : 'Mono';
    return `${CB2_REV_TIPOS[activePreset.revTipo]} · ${st}`;
  };

  const preFxActiveCount =
    (orion.gateOn ? 1 : 0) +
    (orion.compOn ? 1 : 0) +
    (orion.boostOn ? 1 : 0) +
    (orion.octOn ? 1 : 0);

  return (
    <div className="space-y-4">
      {/* 1. RACK BAR SUPERIOR (espelhando a referencia visual) */}
      <section
        aria-label="Controles do Rack"
        className="bg-[#131822] border border-[#252E3F] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {/* A | B | C */}
          <div className="flex items-center gap-1">
            {([0, 1, 2] as const).map((idx) => {
              const active = slot === idx;
              const diff = slotDiffs?.[idx];
              const isDirty = Boolean(diff?.changed);
              const presetTitle = presets[idx]?.nome || `Preset ${'ABC'[idx]}`;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSlotChange(idx)}
                  title={
                    isDirty && diff
                      ? `${presetTitle} — alterado vs. pedal: ${diff.changedLabels.join(', ')}`
                      : presetTitle
                  }
                  className={`relative w-9 h-8 rounded-lg text-xs font-bold border transition-colors ${
                    active
                      ? 'bg-amber-500 text-[#0B0E14] border-amber-400'
                      : 'bg-[#0B0E14] text-[#F1F5F9] border-[#252E3F] hover:border-amber-500/50'
                  }`}
                >
                  {'ABC'[idx]}
                  {isDirty && (
                    <span
                      aria-label={`Slot ${'ABC'[idx]} com alterações não gravadas`}
                      className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border ${
                        active
                          ? 'bg-[#0B0E14] border-amber-200'
                          : 'bg-amber-400 border-[#131822]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Nome do Preset */}
          <input
            type="text"
            aria-label="Nome do preset"
            maxLength={15}
            value={activePreset.nome}
            onChange={(e) =>
              onChangePreset((prev) => ({ ...prev, nome: e.target.value.slice(0, 15) }))
            }
            placeholder={t.presetNamePlaceholder}
            className="w-36 sm:w-44 bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-1.5 text-xs font-medium text-[#F1F5F9] focus:border-amber-500"
          />

          {/* Gerenciador do Banco (Duplicar / Trocar / Diff) */}
          {(onDuplicateSlot || onSwapSlots) && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setBankMenuOpen((v) => !v)}
                title={t.bankTitle}
                className={`h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1 whitespace-nowrap transition-colors ${
                  bankMenuOpen
                    ? 'bg-[#1A212E] border-amber-400 text-amber-200'
                    : 'bg-[#0B0E14] border-[#252E3F] text-[#CBD5E1] hover:border-amber-500/60'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{t.bankBtn}</span>
              </button>

              {bankMenuOpen && (
                <div className="absolute left-0 top-10 z-40 w-72 bg-[#131822] border border-[#36435B] rounded-xl shadow-2xl p-3 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#F1F5F9]">
                      Gerenciar Slots A / B / C
                    </span>
                    <button
                      type="button"
                      onClick={() => setBankMenuOpen(false)}
                      className="text-[11px] text-[#8E9BAE] hover:text-white"
                    >
                      Fechar
                    </button>
                  </div>

                  {onDuplicateSlot && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-[#8E9BAE] flex items-center gap-1">
                        <Copy className="w-3 h-3" />
                        <span>Copiar slot {'ABC'[slot]} para:</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {([0, 1, 2] as const)
                          .filter((target) => target !== slot)
                          .map((target) => (
                            <button
                              key={target}
                              type="button"
                              onClick={() => {
                                onDuplicateSlot(slot, target);
                                setBankMenuOpen(false);
                              }}
                              className="h-7 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-amber-400 text-[#F1F5F9] font-semibold"
                            >
                              {'ABC'[slot]} → {'ABC'[target]}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}

                  {onSwapSlots && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-[#8E9BAE] flex items-center gap-1">
                        <ArrowLeftRight className="w-3 h-3" />
                        <span>Trocar posição:</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            [0, 1],
                            [0, 2],
                            [1, 2],
                          ] as const
                        ).map(([a, b]) => (
                          <button
                            key={`${a}-${b}`}
                            type="button"
                            onClick={() => {
                              onSwapSlots(a, b);
                              setBankMenuOpen(false);
                            }}
                            className="h-7 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-[#CBD5E1] font-mono-tab"
                          >
                            {'ABC'[a]} ↔ {'ABC'[b]}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {slotDiffs && (
                    <div className="pt-2 border-t border-[#252E3F] space-y-1.5">
                      <div className="text-[11px] text-[#8E9BAE]">
                        Diferenças vs. último mem 5 do pedal:
                      </div>
                      {slotDiffs.map((d) => (
                        <div
                          key={d.slot}
                          className="flex items-center justify-between gap-2 bg-[#0B0E14] border border-[#252E3F] rounded-lg px-2 py-1"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-bold text-[#F1F5F9] mr-1.5">
                              {'ABC'[d.slot]}:
                            </span>
                            {d.changed ? (
                              <span className="text-amber-300 font-mono-tab text-[10px]">
                                {d.changedLabels.join(', ')}
                              </span>
                            ) : (
                              <span className="text-emerald-400 text-[11px]">igual</span>
                            )}
                          </div>
                          {d.changed && onRevertSlotFromPedal && (
                            <button
                              type="button"
                              onClick={() => {
                                onRevertSlotFromPedal(d.slot);
                                setBankMenuOpen(false);
                              }}
                              title={`Restaurar slot ${'ABC'[d.slot]} para o estado do pedal`}
                              className="shrink-0 text-[10px] text-[#CBD5E1] hover:text-amber-300 flex items-center gap-0.5"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reverter
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Undo */}
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title={t.undoTitle}
            className="h-8 px-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] text-[#8E9BAE] hover:text-white disabled:opacity-35 flex items-center gap-1 text-xs"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>

          {/* Carregar 3 presets reais do pedal (USB mem 5 ou JSON) */}
          <button
            type="button"
            onClick={onReadPedalBankMem5}
            disabled={!midiConnected || pedalBankBusy}
            title={
              midiConnected
                ? 'Refresh: recarregar os 3 presets atuais (A/B/C) do Cube Baby via mem 5'
                : 'Conecte o pedal via USB-MIDI para ler ao vivo, ou use Importar .json ao lado'
            }
            className="h-8 px-2.5 rounded-lg bg-[#0B0E14] border border-amber-500/50 hover:border-amber-400 disabled:opacity-40 text-amber-300 text-xs font-semibold whitespace-nowrap"
          >
            {pedalBankBusy ? t.readingPedalBtn : t.readPedalBtn}
          </button>

          <button
            type="button"
            onClick={() => bankFileInputRef.current?.click()}
            title="Carregar arquivo cubebaby-presets-*.json ou .manifest.json"
            className="h-8 px-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-[#CBD5E1] text-xs font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            {t.importJsonBtn}
          </button>
          <input
            ref={bankFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onImportBankFile(f);
            }}
            className="hidden"
          />

          {/* Trava Somente-Leitura acessivel direto no Studio quando conectado */}
          {midiConnected && (
            <button
              type="button"
              onClick={onToggleReadOnlyLock}
              title={
                readOnlyLock
                  ? 'Clique para liberar escrita segura (Loopback 0x3000, sincronização ao vivo mem 5 e SAVE no pedal)'
                  : 'Clique para reativar a Trava Somente-Leitura'
              }
              className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                readOnlyLock
                  ? 'bg-amber-500/15 border-amber-500/60 text-amber-300 hover:bg-amber-500/25'
                  : 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300 hover:bg-emerald-500/25'
              }`}
            >
              {readOnlyLock ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              {readOnlyLock ? t.unlockPedal : t.pedalUnlocked}
            </button>
          )}

          {midiConnected && (
            <button
              type="button"
              disabled={usbLoopbackBusy}
              onClick={onToggleUsbLoopback}
              title={
                readOnlyLock
                  ? 'USB Loopback (mem 0 @0x3000) — clique em "Destravar Pedal" ao lado para alternar'
                  : 'Alternar USB Loopback no pedal (mem 0 @0x3000)'
              }
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-mono-tab flex items-center whitespace-nowrap transition-colors disabled:opacity-45 ${
                usbLoopback
                  ? readOnlyLock
                    ? 'bg-cyan-500/10 border-cyan-500/35 text-cyan-300/75 hover:border-amber-500/60'
                    : 'bg-cyan-500/15 border-cyan-500/60 text-cyan-300 hover:border-cyan-400'
                  : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE] hover:text-white'
              }`}
            >
              {usbLoopbackBusy
                ? 'Loopback...'
                : usbLoopback === null
                ? 'Loopback: --'
                : `Loopback: ${usbLoopback ? 'ON' : 'OFF'}`}
            </button>
          )}
        </div>

        {/* Medidores IN / L / R + Dual-Core N0 / N1 */}
        <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-1.5 flex items-center gap-4">
          <div className="space-y-1 w-28">
            <div className="flex items-center gap-1.5 text-[10px] font-mono-tab">
              <span className="w-4 text-[#8E9BAE]">IN</span>
              <div className="flex-1 h-1.5 bg-[#1A212E] rounded overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${
                    meters.inClip ? 'bg-red-500' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${Math.round(meters.inPeak * 100)}%` }}
                />
              </div>
              <span
                title="Indicador de clipping na entrada ADC (>= 250)"
                className={`w-2 h-2 rounded-full ${
                  meters.inClip ? 'bg-red-500' : 'bg-[#252E3F]'
                }`}
              />
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono-tab">
              <span className="w-4 text-[#8E9BAE]">L</span>
              <div className="flex-1 h-1.5 bg-[#1A212E] rounded overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-75"
                  style={{ width: `${Math.round(meters.outL * 100)}%` }}
                />
              </div>
              <span className={`w-2 h-2 rounded-full ${meters.outClip ? 'bg-red-500' : 'bg-[#252E3F]'}`} />
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono-tab">
              <span className="w-4 text-[#8E9BAE]">R</span>
              <div className="flex-1 h-1.5 bg-[#1A212E] rounded overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-75"
                  style={{ width: `${Math.round(meters.outR * 100)}%` }}
                />
              </div>
              <span className={`w-2 h-2 rounded-full ${meters.outClip ? 'bg-red-500' : 'bg-[#252E3F]'}`} />
            </div>
          </div>

          <div className="space-y-1 w-28 border-l border-[#252E3F] pl-3">
            <div className="flex items-center gap-1.5 text-[10px] font-mono-tab">
              <span className="w-5 text-[#8E9BAE]">N0</span>
              <div className="flex-1 h-1.5 bg-[#1A212E] rounded overflow-hidden">
                <div
                  className={`h-full ${
                    n0Pct > 95 ? 'bg-red-500' : n0Pct > 75 ? 'bg-amber-400' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, n0Pct)}%` }}
                />
              </div>
              <span className="w-7 text-right text-[#F1F5F9]">{n0Pct}%</span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono-tab">
              <span className="w-5 text-[#8E9BAE]">N1</span>
              <div className="flex-1 h-1.5 bg-[#1A212E] rounded overflow-hidden">
                <div
                  className={`h-full ${
                    n1Pct > 95 ? 'bg-red-500' : n1Pct > 75 ? 'bg-amber-400' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, n1Pct)}%` }}
                />
              </div>
              <span className="w-7 text-right text-[#F1F5F9]">{n1Pct}%</span>
            </div>
          </div>
        </div>

        {/* Knobs Vol. preset + Volume geral + ST/MONO */}
        <div className="flex flex-wrap items-center gap-4">
          <Knob
            size="sm"
            label="Vol. preset"
            value={Math.round((activePreset.presetVol / 127) * 100)}
            min={0}
            max={100}
            defaultValue={55}
            formatValue={(v) => `${v}%`}
            onChange={(pct) =>
              onChangePreset((p) => ({ ...p, presetVol: Math.round((pct / 100) * 127) }))
            }
            accent="cyan"
          />
          <Knob
            size="sm"
            label="Volume geral"
            value={Math.round((masterGlobal / 127) * 100)}
            min={0}
            max={100}
            defaultValue={83}
            formatValue={(v) => (midiConnected ? `${v}%` : `${v}%`)}
            onChange={(pct) => onChangeMasterGlobal(Math.round((pct / 100) * 127))}
            accent="amber"
          />

          <button
            type="button"
            role="switch"
            aria-checked={saidaMono}
            onClick={onToggleSaidaMono}
            title="Alterna saída global Estéreo (fone/TRS) vs. Mono somado (L+R)*0.5f (1 cabo P10)"
            className="flex items-center gap-2 bg-[#0B0E14] border border-[#252E3F] rounded-lg px-2.5 py-1.5 text-[11px] font-mono-tab hover:border-cyan-500/60"
          >
            <span className={!saidaMono ? 'text-cyan-300 font-semibold' : 'text-[#64748B]'}>ST</span>
            <span className="w-7 h-4 rounded-full bg-[#1A212E] border border-[#36435B] relative inline-flex items-center px-0.5">
              <span
                className={`w-2.5 h-2.5 rounded-full transition-transform ${
                  saidaMono ? 'translate-x-3 bg-amber-400' : 'translate-x-0 bg-cyan-400'
                }`}
              />
            </span>
            <span className={saidaMono ? 'text-amber-300 font-semibold' : 'text-[#64748B]'}>MONO</span>
          </button>
        </div>
      </section>

      {pedalBankMsg && (
        <div className="bg-[#131822] border border-amber-500/40 rounded-xl px-4 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
          <span>{pedalBankMsg}</span>
          <span className="font-mono-tab text-[11px] text-[#8E9BAE]">
            Use A / B / C acima para comparar e Desfazer para restaurar
          </span>
        </div>
      )}

      {/* 2. CADEIA HORIZONTAL LINEAR */}
      <section
        aria-label="Cadeia de Sinal Linear"
        className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-3"
      >
        {/* Linha de blocos com cabos conectores */}
        <div className="overflow-x-auto pb-2">
          <div className="min-w-[1060px] flex items-start justify-between gap-1 px-2 pt-1">
            {/* Jack IN */}
            <div className="flex items-center gap-1.5 mt-8 shrink-0">
              <span className="text-[11px] font-mono-tab text-[#8E9BAE]">IN</span>
              <div className="w-5 h-0.5 bg-[#36435B]" />
            </div>

            {/* Bloco fixo de Entrada / ADC Trim */}
            <div className="flex items-start shrink-0">
              <button
                type="button"
                onClick={() => setSelectedBlock('input')}
                className={`group flex flex-col items-center p-2 rounded-xl border transition-all w-[112px] ${
                  selectedBlock === 'input'
                    ? 'border-[#F1F5F9] bg-[#1A212E]'
                    : 'border-transparent hover:border-[#36435B]'
                }`}
              >
                <PedalArt block="input" active={true} />
                <span className="mt-2 text-xs font-semibold text-cyan-300 whitespace-nowrap">
                  INPUT / ADC
                </span>
                <span className="text-[11px] font-mono-tab text-[#8E9BAE] truncate max-w-full">
                  {orion.inputTrimDb >= 0 ? `+${orion.inputTrimDb}` : orion.inputTrimDb} dB ·{' '}
                  {meters.inClip ? 'CLIP!' : `PGA ${orion.adcCodecGain}`}
                </span>
              </button>
              <div className="w-5 h-0.5 bg-[#36435B] mt-9 shrink-0" />
            </div>

            {/* Bloco Pre-FX ORION */}
            <div className="flex items-start shrink-0">
              <button
                type="button"
                onClick={() => setSelectedBlock('prefx')}
                onDoubleClick={() =>
                  onChangeOrion((o) => ({
                    ...o,
                    gateOn: preFxActiveCount === 0,
                    compOn: preFxActiveCount === 0,
                    boostOn: false,
                    octOn: false,
                  }))
                }
                className={`group flex flex-col items-center p-2 rounded-xl border transition-all w-[112px] ${
                  selectedBlock === 'prefx'
                    ? 'border-[#F1F5F9] bg-[#1A212E]'
                    : 'border-transparent hover:border-[#36435B]'
                }`}
              >
                <PedalArt block="prefx" active={preFxActiveCount > 0} />
                <span
                  className={`mt-2 text-xs font-semibold whitespace-nowrap ${
                    preFxActiveCount > 0 ? 'text-cyan-300' : 'text-[#64748B]'
                  }`}
                >
                  PRÉ-FX
                </span>
                <span className="text-[11px] text-[#8E9BAE] truncate max-w-full">
                  {preFxActiveCount > 0 ? `${preFxActiveCount} ativos` : 'Bypass'}
                </span>
              </button>
              <div className="w-4 h-0.5 bg-[#36435B] mt-9 shrink-0" />
            </div>

            {/* Bloco Overdrive / Distortion ORION */}
            <div className="flex items-start shrink-0">
              <button
                type="button"
                onClick={() => setSelectedBlock('drive')}
                onDoubleClick={() => onChangeOrion((o) => ({ ...o, driveOn: !o.driveOn }))}
                onKeyDown={(e) => {
                  if (e.key === ' ') {
                    e.preventDefault();
                    onChangeOrion((o) => ({ ...o, driveOn: !o.driveOn }));
                  }
                }}
                className={`group flex flex-col items-center p-2 rounded-xl border transition-all w-[108px] ${
                  selectedBlock === 'drive'
                    ? 'border-[#F1F5F9] bg-[#1A212E]'
                    : 'border-transparent hover:border-[#36435B]'
                }`}
              >
                <PedalArt block="drive" active={orion.driveOn} />
                <span
                  className={`mt-2 text-xs font-semibold whitespace-nowrap ${
                    orion.driveOn ? 'text-orange-400' : 'text-[#64748B]'
                  }`}
                >
                  OD / DIST
                </span>
                <span className="text-[11px] text-[#8E9BAE] truncate max-w-full">
                  {orion.driveOn ? `${activeDriveSpec.short} · ${orion.driveGain}%` : 'Bypass'}
                </span>
              </button>
              <div className="w-4 h-0.5 bg-[#36435B] mt-9 shrink-0" />
            </div>

            {/* 5 BLOCOS LIVRES REORDENAVEIS (Plus 2.0) */}
            {activePreset.ordem.map((blk, pos) => {
              const key = CORE_TO_KEY[blk];
              const on = isCoreOn(blk);
              const isSel = selectedBlock === key;
              const coreOwner = pos < minimax.corte ? 'N0' : 'N1';
              const isDropTarget = dragOverIdx === pos;

              return (
                <React.Fragment key={blk}>
                  <div
                    draggable
                    onDragStart={() => setDragCoreIdx(pos)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverIdx(pos);
                    }}
                    onDragLeave={() => setDragOverIdx(null)}
                    onDrop={() => {
                      if (dragCoreIdx !== null) moveCoreBlock(dragCoreIdx, pos);
                      setDragCoreIdx(null);
                      setDragOverIdx(null);
                    }}
                    onDragEnd={() => {
                      setDragCoreIdx(null);
                      setDragOverIdx(null);
                    }}
                    className={`relative flex flex-col items-center shrink-0 rounded-xl border transition-all ${
                      isDropTarget
                        ? 'border-amber-400 bg-amber-500/10'
                        : isSel
                        ? 'border-[#F1F5F9] bg-[#1A212E]'
                        : 'border-transparent hover:border-[#36435B]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedBlock(key)}
                      onDoubleClick={() => toggleCoreBypass(blk)}
                      onKeyDown={(e) => {
                        if (e.key === ' ') {
                          e.preventDefault();
                          toggleCoreBypass(blk);
                        } else if (e.altKey && e.key === 'ArrowLeft') {
                          e.preventDefault();
                          moveCoreBlock(pos, pos - 1);
                        } else if (e.altKey && e.key === 'ArrowRight') {
                          e.preventDefault();
                          moveCoreBlock(pos, pos + 1);
                        }
                      }}
                      className="flex flex-col items-center p-2 cursor-grab active:cursor-grabbing focus:outline-none"
                      style={{ width: blk === 0 ? 132 : blk === 1 ? 116 : 108 }}
                    >
                      <PedalArt
                        block={key}
                        active={on}
                        labelTag={
                          blk === 0
                            ? `TYPE ${activePreset.ampType + 1}`
                            : blk === 1
                            ? String(activePreset.cabSlot || '-')
                            : undefined
                        }
                      />
                      <span
                        className={`mt-2 text-xs font-semibold whitespace-nowrap ${
                          on
                            ? blk === 0
                              ? 'text-amber-400'
                              : blk === 1
                              ? 'text-slate-100'
                              : blk === 2
                              ? 'text-sky-400'
                              : blk === 3
                              ? 'text-emerald-400'
                              : 'text-purple-400'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {blk === 0
                          ? 'AMP / Drive'
                          : blk === 1
                          ? 'IR CAB'
                          : blk === 2
                          ? 'MOD'
                          : blk === 3
                          ? 'DELAY'
                          : 'REVERB'}
                      </span>
                      <span className="text-[11px] text-[#8E9BAE] truncate max-w-full">
                        {getCoreSubtitle(blk)}
                      </span>
                    </button>

                    {/* Setas discretas para reordenar sem precisar de mouse drag */}
                    <div className="flex items-center gap-1 pb-1.5 text-[10px] font-mono-tab text-[#64748B]">
                      <button
                        type="button"
                        disabled={pos === 0}
                        onClick={() => moveCoreBlock(pos, pos - 1)}
                        className="p-0.5 hover:text-white disabled:opacity-20"
                        title="Mover bloco para a esquerda"
                        aria-label="Mover para a esquerda"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <span className={coreOwner === 'N0' ? 'text-amber-400/90' : 'text-cyan-400/90'}>
                        {coreOwner}
                      </span>
                      <button
                        type="button"
                        disabled={pos === 4}
                        onClick={() => moveCoreBlock(pos, pos + 1)}
                        className="p-0.5 hover:text-white disabled:opacity-20"
                        title="Mover bloco para a direita"
                        aria-label="Mover para a direita"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {pos < 4 && <div className="w-4 h-0.5 bg-[#36435B] mt-9 shrink-0" />}
                </React.Fragment>
              );
            })}

            {/* Jack OUT */}
            <div className="flex items-center gap-1.5 mt-8 shrink-0">
              <div className="w-5 h-0.5 bg-[#36435B]" />
              <span className="text-[11px] font-mono-tab text-[#8E9BAE]">OUT</span>
            </div>
          </div>
        </div>

        {/* Aviso automatico de estereo antes de bloco mono */}
        {stereoWarn.aviso && (
          <div className="bg-amber-500/10 border border-amber-500/40 rounded-lg px-3 py-2 flex items-center gap-2 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Colapso estéreo→mono:</strong> {stereoWarn.blocos.join(', ')} em estéreo antes de{' '}
              {stereoWarn.destinoMono} será somado em <span className="font-mono-tab">(L+R)×0.5</span>.
              Mova Mod/Delay/Reverb para depois do IR para preservar estéreo real.
            </span>
          </div>
        )}

        {/* Faixa inferior da cadeia: Entrada ao vivo automatica + TEMPO + TAP + AFINADOR + PES + SAVE + STAGE */}
        <div className="pt-2 border-t border-[#252E3F]/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#8E9BAE]">
            {audioInputs.length > 0 ? (
              <label className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-emerald-300 whitespace-nowrap">
                  Entrada Cuvave (48 kHz):
                </span>
                <select
                  aria-label="Entrada de áudio da Cuvave / Cube Baby"
                  value={selectedAudioInputId}
                  onChange={(e) => onSelectAudioInput(e.target.value)}
                  className="h-8 max-w-[230px] bg-[#0B0E14] border border-emerald-500/40 rounded-lg px-2 text-xs text-[#F1F5F9]"
                >
                  {audioInputs.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span className="h-8 px-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] text-[11px] text-amber-300/90 flex items-center whitespace-nowrap">
                Entrada Cuvave: Aguardando pedal USB...
              </span>
            )}

            <span className="hidden xl:inline text-[11px] text-[#64748B]">
              1 clique seleciona · Duplo clique/Espaço alterna Bypass · Arraste ou Alt+← → reordena
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-[#8E9BAE]">
              <span>TEMPO</span>
              <div className="h-8 px-2.5 bg-[#0B0E14] border border-[#252E3F] rounded-lg flex items-center font-mono-tab text-xs text-[#F1F5F9]">
                {activePreset.dlyBpm} BPM
              </div>
            </div>

            <button
              type="button"
              onClick={onTapTempo}
              className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0E14] font-bold text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="w-2 h-2 rounded-full bg-[#0B0E14]" />
              TAP
            </button>

            <button
              type="button"
              onClick={onOpenTuner}
              className="h-8 px-3 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-[#F1F5F9] font-semibold text-xs whitespace-nowrap"
            >
              AFINADOR
            </button>

            <button
              type="button"
              onClick={onOpenFootswitches}
              className="h-8 px-3 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-amber-400 text-[#F1F5F9] font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5" />
              PÉS
            </button>

            <button
              type="button"
              disabled={pedalBankBusy}
              onClick={() => {
                if (midiConnected && !readOnlyLock && onSaveActiveSlotToPedal) {
                  onSaveActiveSlotToPedal();
                } else if (midiConnected && !readOnlyLock && onSaveMem5Bank) {
                  onSave();
                  onSaveMem5Bank();
                } else {
                  onSave();
                }
              }}
              title={
                !midiConnected
                  ? 'Salvar presets localmente no navegador'
                  : readOnlyLock
                  ? 'Salvar no navegador (destrave o pedal para gravar este slot na memória permanente)'
                  : isActiveSlotDirty
                  ? `Alterações não gravadas no slot ${'ABC'[slot]} — clique para gravar apenas este slot no pedal`
                  : `Salvar no navegador e gravar apenas o slot ${'ABC'[slot]} no pedal (preserva os outros 2 slots)`
              }
              className="h-8 px-3.5 rounded-lg bg-[#F1F5F9] hover:bg-white text-[#0B0E14] font-bold text-xs flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 transition-colors"
            >
              {saveStatus === 'Salvo' ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : saveStatus ? (
                <AlertTriangle className="w-3.5 h-3.5 text-red-700" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {pedalBankBusy && midiConnected ? t.writingBankBtn : saveStatus || t.saveBtn}
              {midiConnected && !readOnlyLock && isActiveSlotDirty && !pedalBankBusy && (
                <span
                  aria-label={`Slot ${'ABC'[slot]} possui alterações não gravadas no pedal`}
                  className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenStage}
              className="h-8 px-3 rounded-lg bg-[#1A212E] border border-[#36435B] hover:border-amber-400 text-[#F1F5F9] font-semibold text-xs whitespace-nowrap"
            >
              STAGE
            </button>
          </div>
        </div>

        {liveInputError && (
          <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <span>{liveInputError}</span>
            <button
              type="button"
              onClick={() => onSelectAudioInput(selectedAudioInputId)}
              className="px-2.5 py-1 rounded bg-red-500/20 border border-red-500/50 hover:bg-red-500/30 text-red-200 font-semibold"
            >
              Verificar Cuvave
            </button>
          </div>
        )}

        {liveInput && isPlaying && (
          <div className="text-xs text-cyan-200 bg-cyan-500/10 border border-cyan-500/30 rounded-lg px-3 py-2">
            <strong>Entrada ao vivo ativa:</strong> use fones de ouvido para evitar microfonia. Se estiver
            entrando pelo USB do próprio Cube Baby (firmware de fábrica), desligue os efeitos internos do pedal
            ou zere o mix para ouvir apenas o som do Studio Linear.
          </div>
        )}
      </section>

      {/* 3. PAINEL LINEAR DO BLOCO SELECIONADO */}
      <section
        aria-label="Editor Linear de Parâmetros"
        className="bg-[#131822] border border-[#252E3F] rounded-xl p-5 min-h-[290px]"
      >
        {/* EDITOR: INPUT / ADC */}
        {selectedBlock === 'input' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-4 lg:border-r lg:border-[#252E3F] lg:pr-6">
              <div>
                <h3 className="font-display text-lg font-bold text-cyan-300">
                  Entrada Analógica &amp; ADC (WS102)
                </h3>
                <p className="text-xs text-[#8E9BAE] mt-1">
                  Inspeção do estágio inicial onde o firmware original crava o ganho em 100.
                </p>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-[#8E9BAE]">
                  {liveInput && isPlaying
                    ? 'Simular Captador (desativado no modo Guitarra ao Vivo)'
                    : 'Simular Captador da Guitarra'}
                </span>
                <select
                  value={orion.pickupProfile}
                  disabled={liveInput && isPlaying}
                  onChange={(e) =>
                    onChangeOrion((o) => ({ ...o, pickupProfile: e.target.value as PickupProfile }))
                  }
                  className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs text-[#F1F5F9] disabled:opacity-50"
                >
                  <option value="single">Single-Coil Vintage (Strat/Tele)</option>
                  <option value="humbucker">Humbucker Alto Ganho (Passivo)</option>
                  <option value="active">Captador Ativo / Pré-Amp Externo (Quente)</option>
                </select>
              </label>

              <div className="text-xs text-[#8E9BAE] space-y-2 pt-1">
                <div>
                  <div className="text-[#CBD5E1] font-semibold">Descoberta verificada no .up A</div>
                  <p>
                    O construtor <span className="font-mono-tab">FUN_00c24350</span> (+0x76) e o boot
                    (<span className="font-mono-tab">FUN_00c4cf80 / d20c</span>) iniciam todos os
                    ganhos em <span className="font-mono-tab text-amber-300">100</span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToSituation('sit-10')}
                  className="text-xs text-cyan-300 hover:underline font-medium"
                >
                  Abrir análise completa da Situação 10 →
                </button>
              </div>

              {onChangeLatencyHint && (
                <div className="pt-3 border-t border-[#252E3F] space-y-2">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#8E9BAE]">
                      Buffer / Latência Web Audio (48 kHz)
                    </span>
                    <select
                      aria-label="Latência Web Audio"
                      value={latencyHint}
                      onChange={(e) =>
                        onChangeLatencyHint(e.target.value as AudioLatencyHint)
                      }
                      className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs text-[#F1F5F9]"
                    >
                      <option value="ultra-low">Ultra-baixa (3 ms · sem oversampling)</option>
                      <option value="interactive">Mínima (interactive · tocar ao vivo)</option>
                      <option value="balanced">Equilibrada (balanced · menos estalos)</option>
                      <option value="playback">Estável (playback · maior folga)</option>
                    </select>
                  </label>

                  <div className="text-[11px] font-mono-tab text-[#8E9BAE] bg-[#0B0E14] border border-[#252E3F] rounded-lg px-2.5 py-2 space-y-0.5">
                    <div className="flex items-center justify-between text-[#CBD5E1]">
                      <span>
                        Saída: {Math.round((audioDiagnostics?.sampleRate ?? 48000) / 1000)} kHz ·
                        OS: {audioDiagnostics?.oversampleMode === 'none' ? 'direto' : '2x'}
                      </span>
                      {audioDiagnostics?.totalLatencyMs != null && (
                        <span
                          className={
                            audioDiagnostics.totalLatencyMs <= 16
                              ? 'text-emerald-400 font-semibold'
                              : audioDiagnostics.totalLatencyMs <= 28
                              ? 'text-amber-300 font-semibold'
                              : 'text-red-400 font-semibold'
                          }
                        >
                          Total ~{audioDiagnostics.totalLatencyMs.toFixed(1)} ms
                        </span>
                      )}
                    </div>
                    <div>
                      Base:{' '}
                      {audioDiagnostics?.baseLatencyMs != null
                        ? `${audioDiagnostics.baseLatencyMs.toFixed(1)} ms`
                        : '--'}
                      {' · '}saída:{' '}
                      {audioDiagnostics?.outputLatencyMs != null
                        ? `${audioDiagnostics.outputLatencyMs.toFixed(1)} ms`
                        : '--'}
                      {audioDiagnostics?.captureLatencyMs != null
                        ? ` · cap: ${audioDiagnostics.captureLatencyMs.toFixed(1)} ms`
                        : ''}
                    </div>
                    {audioDiagnostics?.state === 'suspended' && (
                      <div className="text-amber-300 font-medium">
                        Áudio pausado pelo navegador — clique em qualquer lugar da tela para liberar.
                      </div>
                    )}
                    {audioDiagnostics?.compressorMode === 'worklet-zero-latency' && (
                      <div className="text-emerald-400/90">
                        Compressor ativo: 0.0 ms (AudioWorklet zero-latência)
                      </div>
                    )}
                    {audioDiagnostics?.compressorMode === 'native-fallback' &&
                      (audioDiagnostics?.compressorLookaheadMs ?? 0) > 0 && (
                        <div className="text-amber-300/90">
                          Compressor fallback: +{audioDiagnostics!.compressorLookaheadMs.toFixed(1)} ms
                          (look-ahead nativo do navegador)
                        </div>
                      )}
                  </div>

                  {onSelectAudioOutput && (
                    <label className="block space-y-1 pt-1">
                      <span className="text-xs text-[#8E9BAE]">
                        Saída de Áudio (monitor/fone)
                      </span>
                      <select
                        aria-label="Saída de Áudio"
                        value={selectedAudioOutputId}
                        disabled={!sinkSelectionSupported}
                        onChange={(e) => onSelectAudioOutput(e.target.value)}
                        className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs text-[#F1F5F9] disabled:opacity-50"
                      >
                        <option value="">Padrão do sistema</option>
                        {audioOutputs
                          .filter((o) => o.deviceId && o.deviceId !== 'default' && o.deviceId !== 'communications')
                          .map((out, idx) => (
                            <option key={out.deviceId} value={out.deviceId}>
                              {out.label || `Saída de áudio ${idx + 1}`}
                            </option>
                          ))}
                      </select>
                      {!sinkSelectionSupported && (
                        <span className="block text-[10px] text-[#64748B]">
                          Seleção de saída disponível no Chrome/Edge desktop.
                        </span>
                      )}
                    </label>
                  )}

                  {onMeasureRoundTripLatency && (
                    <div className="space-y-1.5 pt-1">
                      <button
                        type="button"
                        onClick={onMeasureRoundTripLatency}
                        disabled={!liveInput || roundTripBusy}
                        className="w-full px-3 py-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 disabled:opacity-40 text-xs font-medium text-cyan-200 transition-colors"
                      >
                        {roundTripBusy
                          ? 'Medindo ida-e-volta...'
                          : 'Medir latência real (loopback)'}
                      </button>
                      {roundTripProbe && (
                        <div
                          className={`text-[11px] font-mono-tab rounded-lg px-2.5 py-1.5 border ${
                            roundTripProbe.ok
                              ? roundTripProbe.latencyMs != null && roundTripProbe.latencyMs <= 16
                                ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                                : 'bg-amber-950/30 border-amber-500/30 text-amber-200'
                              : 'bg-[#0B0E14] border-[#252E3F] text-[#94A3B8]'
                          }`}
                        >
                          {roundTripProbe.message}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-8 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-base font-semibold text-[#F1F5F9]">
                  Calibração de Headroom: PGA do Codec vs. Input Trim Digital
                </h4>
                <span
                  className={`text-xs font-mono-tab font-semibold ${
                    meters.inClip ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  Pico ADC: {Math.round(meters.inPeak * 255)} / 255{' '}
                  {meters.inClip ? '(CLIP >= 250!)' : '(OK)'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-8">
                <div className="flex flex-col items-center gap-2 border-t border-[#252E3F] pt-3 px-4">
                  <span className="text-[10px] font-mono-tab tracking-wider text-[#8E9BAE] -mt-5 bg-[#131822] px-2">
                    HARDWARE CODEC (PRÉ-ADC)
                  </span>
                  <Knob
                    label="Ganho PGA"
                    value={orion.adcCodecGain}
                    min={30}
                    max={100}
                    defaultValue={75}
                    formatValue={(v) => (v === 100 ? '100 (Fáb.)' : String(v))}
                    onChange={(v) => onChangeOrion((o) => ({ ...o, adcCodecGain: v }))}
                    accent={orion.adcCodecGain >= 95 ? 'rose' : 'cyan'}
                  />
                </div>

                <div className="flex flex-col items-center gap-2 border-t border-[#252E3F] pt-3 px-4">
                  <span className="text-[10px] font-mono-tab tracking-wider text-[#8E9BAE] -mt-5 bg-[#131822] px-2">
                    TRIM DIGITAL (N0 cb2_no17)
                  </span>
                  <Knob
                    label="Input Trim"
                    value={orion.inputTrimDb}
                    min={-18}
                    max={12}
                    step={0.5}
                    defaultValue={-3}
                    formatValue={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)} dB`}
                    onChange={(v) => onChangeOrion((o) => ({ ...o, inputTrimDb: v }))}
                    accent="amber"
                  />
                </div>
              </div>

              <div className="text-xs text-[#8E9BAE] bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3.5 py-2.5">
                Teste prático: selecione <strong>Captador Ativo</strong> com <strong>PGA = 100</strong> e toque
                o áudio 48 kHz — observe o LED de <span className="text-red-400">CLIP ADC</span> acender.
                Baixar o PGA para <strong>65–75</strong> limpa a onda antes do conversor A/D; o{' '}
                <strong>Input Trim</strong> ajusta o ganho que entra nos Amps.
              </div>
            </div>
          </div>
        )}

        {/* EDITOR: PRE-FX (GATE / COMP / BOOST / SUB-OCTAVER) */}
        {selectedBlock === 'prefx' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3 lg:border-r lg:border-[#252E3F] lg:pr-6">
              <div>
                <h3 className="font-display text-lg font-bold text-cyan-300">
                  Pré-FX ORION (Núcleo 0)
                </h3>
                <p className="text-xs text-[#8E9BAE] mt-1">
                  Estágio de dinâmica e oitava antes do Amp (Extensão ORION v1 · 96 B).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {[
                  { key: 'gateOn' as const, label: 'Noise Gate', sub: '~30 µs' },
                  { key: 'compOn' as const, label: 'Compressor', sub: '~75 µs' },
                  { key: 'boostOn' as const, label: 'Clean Boost', sub: '~10 µs' },
                  { key: 'octOn' as const, label: 'Sub-Oitava OC-2', sub: '~70 µs (Mono)' },
                ].map((item) => {
                  const active = orion[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onChangeOrion((o) => ({ ...o, [item.key]: !o[item.key] }))}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-400/70 text-[#F1F5F9]'
                          : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{item.label}</div>
                      <div className="text-[10px] font-mono-tab opacity-80">{item.sub}</div>
                    </button>
                  );
                })}
              </div>

              <div className="text-xs text-[#8E9BAE] pt-1">
                <strong className="text-[#CBD5E1]">Nota sobre Oitavador:</strong> No chip WS102 apenas{' '}
                <strong>Sub-Oitava Monofônica</strong> (1 nota por vez) cabe em RAM e CPU. Oitavador
                polifônico para acordes está fora do orçamento de 2.667 µs.
              </div>
            </div>

            <div className="lg:col-span-8 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-base font-semibold text-[#F1F5F9]">
                  Dinâmica, Ganho Limpo e Sub-Oitavador
                </h4>
                <span className="text-xs font-mono-tab text-[#8E9BAE]">
                  Orçamento extra N0: ~{(orion.gateOn ? 30 : 0) + (orion.compOn ? 75 : 0) + (orion.boostOn ? 10 : 0) + (orion.octOn ? 70 : 0)} µs
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <Knob
                  label="Gate Thresh"
                  value={orion.gateThresholdDb}
                  min={-75}
                  max={-20}
                  defaultValue={-54}
                  disabled={!orion.gateOn}
                  formatValue={(v) => `${v} dB`}
                  onChange={(v) => onChangeOrion((o) => ({ ...o, gateThresholdDb: v }))}
                  accent="cyan"
                />
                <Knob
                  label="Comp Sustain"
                  value={orion.compAmount}
                  min={0}
                  max={100}
                  defaultValue={42}
                  disabled={!orion.compOn}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangeOrion((o) => ({ ...o, compAmount: v }))}
                  accent="cyan"
                />
                <Knob
                  label="Comp Level"
                  value={orion.compLevelDb}
                  min={-6}
                  max={12}
                  defaultValue={1}
                  disabled={!orion.compOn}
                  formatValue={(v) => `${v >= 0 ? '+' : ''}${v} dB`}
                  onChange={(v) => onChangeOrion((o) => ({ ...o, compLevelDb: v }))}
                  accent="cyan"
                />
                <Knob
                  label="Boost Ganho"
                  value={orion.boostDb}
                  min={0}
                  max={15}
                  defaultValue={5}
                  disabled={!orion.boostOn}
                  formatValue={(v) => `+${v} dB`}
                  onChange={(v) => onChangeOrion((o) => ({ ...o, boostDb: v }))}
                  accent="amber"
                />
                <Knob
                  label="Sub -1 Oct"
                  value={orion.octSubMix}
                  min={0}
                  max={100}
                  defaultValue={45}
                  disabled={!orion.octOn}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangeOrion((o) => ({ ...o, octSubMix: v }))}
                  accent="violet"
                />
                <Knob
                  label="Oct Dry"
                  value={orion.octDryMix}
                  min={0}
                  max={100}
                  defaultValue={85}
                  disabled={!orion.octOn}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangeOrion((o) => ({ ...o, octDryMix: v }))}
                  accent="violet"
                />
              </div>
            </div>
          </div>
        )}

        {/* EDITOR: OVERDRIVE / DISTORTION / FUZZ */}
        {selectedBlock === 'drive' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3.5 lg:border-r lg:border-[#252E3F] lg:pr-6">
              <div>
                <h3 className="font-display text-lg font-bold text-orange-400">
                  Overdrive &amp; Distortion (Núcleo 0)
                </h3>
                <p className="text-xs text-[#8E9BAE] mt-1">
                  Pedal de saturação antes do Amp (Extensão ORION v1 · roda ao vivo no Studio 48 kHz).
                </p>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-[#8E9BAE]">Modelo de Pedal (5 circuitos)</span>
                <select
                  value={orion.driveModel}
                  onChange={(e) =>
                    onChangeOrion((o) => ({ ...o, driveModel: e.target.value as DriveModelId }))
                  }
                  className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs text-[#F1F5F9]"
                >
                  {DRIVE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.kind})
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2 text-xs pt-1">
                <div>
                  <div className="text-[#8E9BAE]">Topologia simulada</div>
                  <div className="font-semibold text-[#F1F5F9]">{activeDriveSpec.ref}</div>
                </div>
                <div>
                  <div className="text-[#8E9BAE]">Comportamento na cadeia</div>
                  <div className="text-[#CBD5E1] leading-relaxed">{activeDriveSpec.desc}</div>
                </div>
                <div className="text-[11px] text-[#8E9BAE] font-mono-tab">
                  Custo estimado no hardware N0: ~{activeDriveSpec.cpuUs} µs (Waveshaper + Biquad antes do Amp)
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 flex flex-col justify-between gap-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-display text-base font-semibold text-[#F1F5F9]">
                  {activeDriveSpec.name} ({activeDriveSpec.kind})
                </h4>
                <span className="text-xs font-mono-tab text-[#8E9BAE]">
                  Roteamento: Pré-FX → OD/Dist → Cadeia 5 Blocos
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                {/* Switch ON/OFF */}
                <div className="flex flex-col items-center gap-2 pr-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={orion.driveOn}
                    onClick={() => onChangeOrion((o) => ({ ...o, driveOn: !o.driveOn }))}
                    className={`w-14 h-8 rounded-full p-1 transition-colors flex items-center ${
                      orion.driveOn ? 'bg-orange-500 justify-end' : 'bg-[#252E3F] justify-start'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-full bg-[#0B0E14]" />
                  </button>
                  <div className="text-center leading-tight">
                    <div className="text-xs font-bold text-[#F1F5F9]">
                      {orion.driveOn ? 'ON' : 'OFF'}
                    </div>
                    <div className="text-[11px] text-[#8E9BAE]">Pedal</div>
                  </div>
                </div>

                <Knob
                  label="Drive"
                  value={orion.driveGain}
                  min={0}
                  max={100}
                  defaultValue={55}
                  disabled={!orion.driveOn}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangeOrion((o) => ({ ...o, driveGain: v }))}
                  accent="amber"
                />
                <Knob
                  label="Tone"
                  value={orion.driveTone}
                  min={0}
                  max={100}
                  defaultValue={55}
                  disabled={!orion.driveOn}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangeOrion((o) => ({ ...o, driveTone: v }))}
                  accent="amber"
                />
                <Knob
                  label="Level"
                  value={orion.driveLevel}
                  min={0}
                  max={100}
                  defaultValue={65}
                  disabled={!orion.driveOn}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangeOrion((o) => ({ ...o, driveLevel: v }))}
                  accent="amber"
                />
              </div>

              <div className="text-xs text-[#8E9BAE] bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3.5 py-2.5">
                Dica de timbre: ligue o <strong>TS808</strong> com <strong>Drive 15–25%</strong> e{' '}
                <strong>Level 75–90%</strong> antes do Amp <strong>Cali JP B</strong> ou{' '}
                <strong>Power-Zone Dist</strong> para apertar os graves; ou use <strong>DS-1 / RAT / Fuzz</strong>{' '}
                sobre um Amp <strong>Clean</strong> (ex.: US Gold 50 B ou Power-Zone Clean).
              </div>
            </div>
          </div>
        )}

        {/* EDITOR: AMP */}
        {selectedBlock === 'amp' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3.5 lg:border-r lg:border-[#252E3F] lg:pr-6">
              <h3 className="font-display text-lg font-bold text-amber-400">Amp</h3>

              <label className="block space-y-1">
                <span className="text-xs text-[#8E9BAE]">Tipo de amp</span>
                <select
                  value={activePreset.ampType}
                  onChange={(e) =>
                    onChangePreset((p) => ({ ...p, ampType: Number(e.target.value) }))
                  }
                  className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs text-[#F1F5F9]"
                >
                  {AMP_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      TYPE {m.id + 1}: {m.name} ({m.kind})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#8E9BAE]">Knob TONE no pedal</span>
                <select
                  value={activePreset.ampKnobMap}
                  onChange={(e) =>
                    onChangePreset((p) => ({ ...p, ampKnobMap: Number(e.target.value) }))
                  }
                  className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs text-[#F1F5F9]"
                >
                  {CB2_KNOB_MAPS.tone.map((nome, idx) => (
                    <option key={nome} value={idx}>
                      {nome}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2 text-xs pt-1">
                <div>
                  <div className="text-[#8E9BAE]">Baseado em (provável, não confirmado)</div>
                  <div className="font-semibold text-[#F1F5F9]">
                    {AMP_MODELS[activePreset.ampType].ref}
                  </div>
                </div>
                <div>
                  <div className="text-[#8E9BAE]">Perfil de timbre (esperado pela referência)</div>
                  <div className="text-[#CBD5E1] leading-relaxed">
                    {AMP_MODELS[activePreset.ampType].desc}
                  </div>
                </div>
                <div className="text-[11px] text-[#8E9BAE]">
                  Plus 2.0 (base 100% original): sempre processado em mono com EQ de 3 bandas (±12 dB) e Master.
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 flex flex-col justify-between gap-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-display text-base font-semibold text-[#F1F5F9]">
                  TYPE {activePreset.ampType + 1}: {AMP_MODELS[activePreset.ampType].name}
                </h4>

                <div className="flex items-center bg-[#0B0E14] border border-[#252E3F] rounded-lg p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => onChangePreset((p) => ({ ...p, ampFlags: 1 }))}
                    className={`px-2.5 py-1 rounded-md font-medium ${
                      activePreset.ampFlags & 1
                        ? 'bg-amber-500 text-[#0B0E14]'
                        : 'text-[#8E9BAE] hover:text-white'
                    }`}
                  >
                    EQ 3 Bandas
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangePreset((p) => ({ ...p, ampFlags: 0 }))}
                    className={`px-2.5 py-1 rounded-md font-medium ${
                      !(activePreset.ampFlags & 1)
                        ? 'bg-amber-500 text-[#0B0E14]'
                        : 'text-[#8E9BAE] hover:text-white'
                    }`}
                  >
                    Tone Fábrica
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                {/* Switch ON/OFF estilo referencia */}
                <div className="flex flex-col items-center gap-2 pr-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isCoreOn(0)}
                    onClick={() => toggleCoreBypass(0)}
                    className={`w-14 h-8 rounded-full p-1 transition-colors flex items-center ${
                      isCoreOn(0) ? 'bg-amber-500 justify-end' : 'bg-[#252E3F] justify-start'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-full bg-[#0B0E14]" />
                  </button>
                  <div className="text-center leading-tight">
                    <div className="text-xs font-bold text-[#F1F5F9]">
                      {isCoreOn(0) ? 'ON' : 'OFF'}
                    </div>
                    <div className="text-[11px] text-[#8E9BAE]">Módulo</div>
                  </div>
                </div>

                {/* PRÉ */}
                <div className="flex flex-col items-center border-t border-[#252E3F] pt-3 px-3">
                  <span className="text-[10px] font-mono-tab tracking-wider text-[#8E9BAE] -mt-5 mb-2 bg-[#131822] px-2">
                    PRÉ
                  </span>
                  <Knob
                    label="Gain"
                    value={Math.round((activePreset.ampGain / 100) * 7)}
                    min={0}
                    max={7}
                    step={1}
                    defaultValue={2}
                    formatValue={(v) => `${v}/7`}
                    onChange={(stepVal) =>
                      onChangePreset((p) => ({
                        ...p,
                        ampGain: Math.round((stepVal / 7) * 100),
                      }))
                    }
                    accent="amber"
                  />
                </div>

                {/* EQ 3 BANDAS OU TONE FABRICA */}
                {activePreset.ampFlags & 1 ? (
                  <div className="flex flex-col items-center border-t border-[#252E3F] pt-3 px-3">
                    <span className="text-[10px] font-mono-tab tracking-wider text-[#8E9BAE] -mt-5 mb-2 bg-[#131822] px-2">
                      EQ 3 BANDAS (120 / 750 / 3K HZ)
                    </span>
                    <div className="flex items-center gap-4">
                      <Knob
                        label="Bass"
                        value={activePreset.ampBass}
                        min={0}
                        max={100}
                        defaultValue={50}
                        formatValue={(v) => `${((v - 50) * 0.24).toFixed(1)} dB`}
                        onChange={(v) => onChangePreset((p) => ({ ...p, ampBass: v }))}
                        accent="amber"
                      />
                      <Knob
                        label="Middle"
                        value={activePreset.ampMid}
                        min={0}
                        max={100}
                        defaultValue={50}
                        formatValue={(v) => `${((v - 50) * 0.24).toFixed(1)} dB`}
                        onChange={(v) => onChangePreset((p) => ({ ...p, ampMid: v }))}
                        accent="amber"
                      />
                      <Knob
                        label="Treble"
                        value={activePreset.ampTreble}
                        min={0}
                        max={100}
                        defaultValue={50}
                        formatValue={(v) => `${((v - 50) * 0.24).toFixed(1)} dB`}
                        onChange={(v) => onChangePreset((p) => ({ ...p, ampTreble: v }))}
                        accent="amber"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center border-t border-[#252E3F] pt-3 px-3">
                    <span className="text-[10px] font-mono-tab tracking-wider text-[#8E9BAE] -mt-5 mb-2 bg-[#131822] px-2">
                      TABELA FÁBRICA (0xC488C0)
                    </span>
                    <Knob
                      label="Tone Pos."
                      value={activePreset.ampToneFab}
                      min={0}
                      max={15}
                      defaultValue={7}
                      formatValue={(v) => `Pos ${v}`}
                      onChange={(v) => onChangePreset((p) => ({ ...p, ampToneFab: v }))}
                      accent="amber"
                    />
                  </div>
                )}

                {/* POWER */}
                <div className="flex flex-col items-center border-t border-[#252E3F] pt-3 px-3">
                  <span className="text-[10px] font-mono-tab tracking-wider text-[#8E9BAE] -mt-5 mb-2 bg-[#131822] px-2">
                    POWER
                  </span>
                  <Knob
                    label="Master"
                    value={activePreset.ampMaster}
                    min={0}
                    max={100}
                    defaultValue={50}
                    formatValue={(v) => {
                      const db = v <= 50 ? (v - 50) * 0.48 : (v - 50) * 0.24;
                      return `${db.toFixed(1)} dB`;
                    }}
                    onChange={(v) => onChangePreset((p) => ({ ...p, ampMaster: v }))}
                    accent="amber"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* EDITOR: IR CAB + IMPORTACAO .WAV */}
        {selectedBlock === 'cab' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3.5 lg:border-r lg:border-[#252E3F] lg:pr-6">
              <h3 className="font-display text-lg font-bold text-[#F1F5F9]">Gabinete (IR Cab)</h3>
              <label className="block space-y-1">
                <span className="text-xs text-[#8E9BAE]">Slot de IR (1..8 · 512 taps 48 kHz)</span>
                <select
                  value={activePreset.cabSlot}
                  onChange={(e) => {
                    const s = Number(e.target.value);
                    onChangePreset((p) => ({
                      ...p,
                      cabSlot: s,
                      ativos: s === 0 ? p.ativos & ~2 : p.ativos | 2,
                    }));
                  }}
                  className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs text-[#F1F5F9]"
                >
                  {CAB_SLOTS.map((c) => {
                    const custom = irSlots.find((x) => x.slot === c.slot);
                    return (
                      <option key={c.slot} value={c.slot}>
                        {c.slot === 0 ? c.name : custom ? custom.name : c.name}
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="flex items-start gap-2.5 bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={irMinPhase}
                  onChange={(e) => setIrMinPhase(e.target.checked)}
                  className="mt-0.5 accent-amber-500"
                />
                <span>
                  <span className="font-semibold text-[#F1F5F9] block">
                    Fase Mínima + 48 kHz (Recomendado)
                  </span>
                  <span className="text-[11px] text-[#8E9BAE]">
                    Concentra a energia do WAV no início antes do corte em 512 taps, preservando graves e corpo.
                  </span>
                </span>
              </label>

              <button
                type="button"
                onClick={() => irInputRef.current?.click()}
                className="w-full py-2.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0E14] font-semibold text-xs flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4" />
                Importar IR próprio (.wav)
              </button>
              <input
                ref={irInputRef}
                type="file"
                accept=".wav,audio/wav"
                onChange={(e) => void handleIrWavSelect(e)}
                className="hidden"
              />

              {irUploadMsg && (
                <div className="text-xs text-cyan-300 bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2">
                  {irUploadMsg}
                </div>
              )}

              {activeIrObj?.isCustomWav && onResetIrSlot && (
                <div className="flex items-center justify-between gap-2 bg-[#0B0E14] border border-emerald-500/35 rounded-lg px-3 py-2 text-[11px]">
                  <span className="text-emerald-300">IR salvo neste navegador</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetIrSlot(activeIrObj.slot);
                      setIrUploadMsg(`Slot ${activeIrObj.slot} restaurado para o IR de fábrica.`);
                    }}
                    className="text-[#CBD5E1] hover:text-amber-300 flex items-center gap-1 font-medium"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restaurar fábrica
                  </button>
                </div>
              )}

              {onWriteIrFlashSlot && activePreset.cabSlot >= 1 && activeIrObj ? (
                <div className="bg-[#0B0E14] border border-amber-500/35 rounded-lg px-3 py-2.5 space-y-2">
                  <button
                    type="button"
                    disabled={!midiConnected || readOnlyLock || irFlashBusy}
                    onClick={() => {
                      setIrUploadMsg('');
                      try {
                        const norm = normalizeIrTapsForFlash(activeIrObj.taps, 0.95, 0.7);
                        onWriteIrFlashSlot(
                          activeIrObj.slot,
                          norm.record2056,
                          activeIrObj.fileName || activeIrObj.name
                        );
                      } catch (err) {
                        setIrUploadMsg(
                          err instanceof Error ? err.message : 'Falha ao preparar IR para o pedal.'
                        );
                      }
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-emerald-500/20 border border-emerald-500/60 hover:bg-emerald-500/30 disabled:opacity-40 text-emerald-200 font-semibold text-xs flex items-center justify-center gap-2"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {irFlashBusy
                      ? 'Fazendo backup e gravando...'
                      : `Gravar no Pedal (IR ${activeIrObj.slot} · 0x${(
                          0x69000 +
                          (activeIrObj.slot - 1) * 0x1000
                        )
                          .toString(16)
                          .toUpperCase()})`}
                  </button>

                  <p className="text-[11px] text-[#8E9BAE] leading-snug">
                    {!midiConnected
                      ? 'Conecte o Cube Baby para gravar no hardware. Até lá, o .wav atua só no monitor do navegador.'
                      : readOnlyLock
                      ? 'Destrave o pedal (Somente-Leitura ativa) para gravar este IR na flash.'
                      : `Sobrescreve apenas o IR ${activeIrObj.slot}: salva backup automático de 4 KB (.bin) antes e confere byte a byte.`}
                  </p>

                  {lastIrSlotBackup && onRestoreIrSlotBackup && (
                    <button
                      type="button"
                      disabled={!midiConnected || readOnlyLock || irFlashBusy}
                      onClick={onRestoreIrSlotBackup}
                      className="w-full py-1.5 px-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/40 hover:border-cyan-400 disabled:opacity-40 text-cyan-200 text-[11px] font-semibold flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restaurar Backup IR {lastIrSlotBackup.slot} ({lastIrSlotBackup.crc16Hex})
                    </button>
                  )}

                  {irWriteStatus && (
                    <div
                      className={`text-[11px] rounded-md border px-2.5 py-1.5 leading-snug ${
                        irWriteStatus.ok
                          ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200'
                          : 'border-red-500/45 bg-red-500/10 text-red-200'
                      }`}
                    >
                      {irWriteStatus.message}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-[11px] text-[#8E9BAE] bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2">
                  Selecione um slot <strong className="text-[#CBD5E1]">IR 1..8</strong> para gravar no Cube Baby físico.
                </div>
              )}
            </div>

            <div className="lg:col-span-8 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-display text-base font-semibold text-[#F1F5F9]">
                    {activePreset.cabSlot === 0 ? 'Bypass (Sem Gabinete)' : activeIrObj?.name}
                  </h4>
                  <span className="text-xs font-mono-tab text-[#8E9BAE]">
                    {activePreset.cabSlot === 0
                      ? 'Sinal cru'
                      : `${activeIrObj?.fileName} · ${activeIrObj?.sampleRateOriginal} Hz → 48 kHz${
                          activeIrObj?.minPhase ? ' · Fase Mínima' : ''
                        }${
                          typeof activeIrObj?.energyKeptPct === 'number'
                            ? ` · ${activeIrObj.energyKeptPct}% energia`
                            : ''
                        }`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleCoreBypass(1)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    isCoreOn(1)
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                      : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                  }`}
                >
                  {isCoreOn(1) ? 'IR Ativo' : 'IR Bypass'}
                </button>
              </div>

              {/* Grafico real da resposta de frequencia + forma de onda 512 taps */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg p-3">
                  <div className="text-[11px] font-mono-tab text-[#8E9BAE] mb-2">
                    RESPOSTA EM FREQUÊNCIA (60 Hz – 16 kHz)
                  </div>
                  <svg viewBox="0 0 320 110" className="w-full h-28">
                    <line x1="0" y1="55" x2="320" y2="55" stroke="#1E293B" strokeDasharray="3 3" />
                    {activeIrObj && (
                      <polyline
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="2"
                        points={activeIrObj.spectrumDb
                          .map((db, idx) => {
                            const x = (idx / 31) * 310 + 5;
                            const y = 95 - ((db + 36) / 48) * 85;
                            return `${x},${Math.max(5, Math.min(105, y))}`;
                          })
                          .join(' ')}
                      />
                    )}
                  </svg>
                </div>

                <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg p-3">
                  <div className="text-[11px] font-mono-tab text-[#8E9BAE] mb-2">
                    IMPULSO (512 TAPS @ 48 kHz)
                  </div>
                  <svg viewBox="0 0 320 110" className="w-full h-28">
                    <line x1="0" y1="55" x2="320" y2="55" stroke="#1E293B" />
                    {activeIrObj && (
                      <polyline
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth="1.5"
                        points={Array.from({ length: 128 }, (_, i) => {
                          const s = activeIrObj.taps[i * 4] || 0;
                          const x = (i / 127) * 310 + 5;
                          const y = 55 - Math.max(-1, Math.min(1, s * 2.2)) * 45;
                          return `${x},${y}`;
                        }).join(' ')}
                      />
                    )}
                  </svg>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* EDITOR: MODULACAO (7 TIPOS INCL. TREMOLO & DIMENSION) */}
        {selectedBlock === 'mod' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3.5 lg:border-r lg:border-[#252E3F] lg:pr-6">
              <h3 className="font-display text-lg font-bold text-sky-400">Modulação</h3>
              <label className="block space-y-1">
                <span className="text-xs text-[#8E9BAE]">Tipo de Efeito (7 modelos)</span>
                <select
                  value={activePreset.modTipo}
                  onChange={(e) =>
                    onChangePreset((p) => ({ ...p, modTipo: Number(e.target.value) as ModType }))
                  }
                  className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs text-[#F1F5F9]"
                >
                  {CB2_MOD_TIPOS.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangePreset((p) => ({ ...p, modFlags: p.modFlags ^ 1 }))}
                  className={`flex-1 py-2 px-3 rounded-lg border text-xs font-semibold ${
                    activePreset.modFlags & 1
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                  }`}
                >
                  {activePreset.modFlags & 1 ? 'Estéreo Real' : 'Mono'}
                </button>
                <select
                  aria-label="Knob MOD no pedal"
                  value={activePreset.modKnobMap}
                  onChange={(e) =>
                    onChangePreset((p) => ({ ...p, modKnobMap: Number(e.target.value) }))
                  }
                  className="flex-1 bg-[#0B0E14] border border-[#252E3F] rounded-lg px-2.5 py-2 text-xs text-[#F1F5F9]"
                >
                  {CB2_KNOB_MAPS.mod.map((k, idx) => (
                    <option key={k} value={idx}>
                      Knob: {k}
                    </option>
                  ))}
                </select>
              </div>

              {activePreset.modTipo === 6 && (
                <div className="space-y-1.5">
                  <span className="text-xs text-[#8E9BAE]">Dimension C · 4 Modos</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[0, 1, 2, 3].map((m) => {
                      const activeMode = (activePreset.modFlags >> 4) & 3;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            onChangePreset((p) => ({
                              ...p,
                              modFlags: (p.modFlags & ~0x30) | (m << 4),
                            }))
                          }
                          className={`py-2 rounded-lg border text-xs font-mono-tab font-semibold ${
                            activeMode === m
                              ? 'bg-sky-500 text-[#0B0E14] border-sky-400'
                              : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                          }`}
                        >
                          M{m + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activePreset.modTipo === 2 && (
                <div className="space-y-1.5">
                  <span className="text-xs text-[#8E9BAE]">Estágios do Phaser</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0, 1, 2].map((st) => {
                      const curSt = (activePreset.modFlags >> 4) & 3;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            onChangePreset((p) => ({
                              ...p,
                              modFlags: (p.modFlags & ~0x30) | (st << 4),
                            }))
                          }
                          className={`py-2 rounded-lg border text-xs font-mono-tab ${
                            curSt === st
                              ? 'bg-sky-500 text-[#0B0E14] border-sky-400'
                              : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                          }`}
                        >
                          {(st + 1) * 2} stg
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-8 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-base font-semibold text-[#F1F5F9]">
                  {CB2_MOD_TIPOS[activePreset.modTipo]}
                </h4>
                <button
                  type="button"
                  onClick={() => toggleCoreBypass(2)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    isCoreOn(2)
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                  }`}
                >
                  {isCoreOn(2) ? 'ON' : 'Bypass'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                {activePreset.modTipo !== 6 && (
                  <>
                    <Knob
                      label="Rate"
                      value={Math.max(
                        0,
                        Math.min(6, Math.round(((activePreset.modRate - 20) / 65) * 6))
                      )}
                      min={0}
                      max={6}
                      step={1}
                      defaultValue={2}
                      formatValue={(v) => `${v}/6`}
                      onChange={(stepVal) =>
                        onChangePreset((p) => ({
                          ...p,
                          modRate: Math.round(20 + (stepVal / 6) * 65),
                        }))
                      }
                      accent="cyan"
                    />
                    <Knob
                      label="Depth"
                      value={activePreset.modDepth}
                      min={0}
                      max={100}
                      defaultValue={50}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => onChangePreset((p) => ({ ...p, modDepth: v }))}
                      accent="cyan"
                    />
                  </>
                )}
                <Knob
                  label="Mix"
                  value={activePreset.modMix}
                  min={0}
                  max={100}
                  defaultValue={60}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangePreset((p) => ({ ...p, modMix: v }))}
                  accent="cyan"
                />
                {activePreset.modTipo !== 6 && (
                  <>
                    <Knob
                      label="Feedback"
                      value={activePreset.modFb}
                      min={0}
                      max={100}
                      defaultValue={15}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => onChangePreset((p) => ({ ...p, modFb: v }))}
                      accent="cyan"
                    />
                    <Knob
                      label="LFO Forma"
                      value={activePreset.modLfoForma}
                      min={0}
                      max={100}
                      defaultValue={0}
                      formatValue={(v) =>
                        v <= 25 ? CB2_LFO_FORMAS[0] : v <= 75 ? CB2_LFO_FORMAS[1] : CB2_LFO_FORMAS[2]
                      }
                      onChange={(v) => onChangePreset((p) => ({ ...p, modLfoForma: v }))}
                      accent="cyan"
                    />
                  </>
                )}
              </div>

              <p className="text-[11px] text-[#8E9BAE]">
                No pedal (<span className="font-mono-tab text-cyan-300">mem 5</span>): apenas o tipo
                (Chorus/Phaser) e <span className="font-mono-tab text-[#F1F5F9]">Rate (0/6–6/6)</span> são
                gravados. Depth, Mix, Feedback e LFO atuam apenas no áudio local.
              </p>
            </div>
          </div>
        )}

        {/* EDITOR: DELAY (PING-PONG & LARGO) */}
        {selectedBlock === 'delay' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3.5 lg:border-r lg:border-[#252E3F] lg:pr-6">
              <h3 className="font-display text-lg font-bold text-emerald-400">Delay</h3>

              <label className="block space-y-1">
                <span className="text-xs text-[#8E9BAE]">Motor de Delay</span>
                <select
                  value={activePreset.dlyTipo}
                  onChange={(e) =>
                    onChangePreset((p) => ({ ...p, dlyTipo: Number(e.target.value) as DelayType }))
                  }
                  className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs text-[#F1F5F9]"
                >
                  {CB2_DLY_TIPOS.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              {/* Mono / Ping-Pong / Largo */}
              <div className="space-y-1">
                <span className="text-xs text-[#8E9BAE]">Imagem Estéreo</span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onChangePreset((p) => ({ ...p, dlyFlags: p.dlyFlags & ~1 }));
                      onChangeOrion((o) => ({ ...o, delayWide: false }));
                    }}
                    className={`py-2 rounded-lg border text-xs font-semibold ${
                      !(activePreset.dlyFlags & 1) && !orion.delayWide
                        ? 'bg-emerald-500 text-[#0B0E14] border-emerald-400'
                        : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                    }`}
                  >
                    Mono
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangePreset((p) => ({ ...p, dlyFlags: p.dlyFlags | 1 }));
                      onChangeOrion((o) => ({ ...o, delayWide: false }));
                    }}
                    className={`py-2 rounded-lg border text-xs font-semibold ${
                      activePreset.dlyFlags & 1
                        ? 'bg-emerald-500 text-[#0B0E14] border-emerald-400'
                        : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                    }`}
                  >
                    Ping-Pong
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangePreset((p) => ({ ...p, dlyFlags: p.dlyFlags & ~1 }));
                      onChangeOrion((o) => ({ ...o, delayWide: true }));
                    }}
                    className={`py-2 rounded-lg border text-xs font-semibold ${
                      !(activePreset.dlyFlags & 1) && orion.delayWide
                        ? 'bg-emerald-500 text-[#0B0E14] border-emerald-400'
                        : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                    }`}
                  >
                    Largo
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangePreset((p) => ({ ...p, dlyFlags: p.dlyFlags ^ 2 }))}
                  className={`flex-1 py-2 rounded-lg border text-xs font-semibold ${
                    activePreset.dlyFlags & 2
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                  }`}
                >
                  {activePreset.dlyFlags & 2 ? 'Sync BPM' : 'Tempo Livre (ms)'}
                </button>
                {!!(activePreset.dlyFlags & 2) && (
                  <select
                    aria-label="Figura rítmica"
                    value={activePreset.dlyFigura}
                    onChange={(e) =>
                      onChangePreset((p) => ({ ...p, dlyFigura: Number(e.target.value) }))
                    }
                    className="flex-1 bg-[#0B0E14] border border-[#252E3F] rounded-lg px-2.5 py-2 text-xs text-[#F1F5F9]"
                  >
                    {CB2_DLY_FIGS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.curto}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <p className="text-[11px] text-[#8E9BAE] font-mono-tab">
                Efetivo: {delayEff.ms} ms ({delayEff.amostras} amostras @ 24 kHz)
                {delayEff.capado ? ` · Teto ${delayEff.tetoMs} ms` : ''}
              </p>
            </div>

            <div className="lg:col-span-8 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-base font-semibold text-[#F1F5F9]">
                  {CB2_DLY_TIPOS[activePreset.dlyTipo]} Delay
                </h4>
                <button
                  type="button"
                  onClick={() => toggleCoreBypass(3)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    isCoreOn(3)
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                  }`}
                >
                  {isCoreOn(3) ? 'ON' : 'Bypass'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                {activePreset.dlyFlags & 2 ? (
                  <Knob
                    label="BPM"
                    value={activePreset.dlyBpm}
                    min={40}
                    max={240}
                    defaultValue={120}
                    formatValue={(v) => `${v}`}
                    onChange={(v) => onChangePreset((p) => ({ ...p, dlyBpm: v }))}
                    accent="emerald"
                  />
                ) : (
                  (() => {
                    const timeStep = Math.max(
                      0,
                      Math.min(31, Math.round((activePreset.dlyTimeMs * 48 - 2400) / 450))
                    );
                    const stepMs = Math.round((2400 + timeStep * 450) / 48);
                    return (
                      <Knob
                        label={`Time · ${stepMs} ms`}
                        value={timeStep}
                        min={0}
                        max={31}
                        step={1}
                        defaultValue={22}
                        formatValue={(v) => `${v}/31`}
                        onChange={(stepVal) =>
                          onChangePreset((p) => ({
                            ...p,
                            dlyTimeMs: Math.round((2400 + stepVal * 450) / 48),
                          }))
                        }
                        accent="emerald"
                      />
                    );
                  })()
                )}
                <Knob
                  label="Feedback"
                  value={activePreset.dlyFb}
                  min={0}
                  max={100}
                  defaultValue={40}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangePreset((p) => ({ ...p, dlyFb: v }))}
                  accent="emerald"
                />
                <Knob
                  label="Mix"
                  value={activePreset.dlyMix}
                  min={0}
                  max={100}
                  defaultValue={25}
                  formatValue={(v) => (v === 0 ? 'OFF (0%)' : `${v}%`)}
                  onChange={(v) =>
                    onChangePreset((p) => ({
                      ...p,
                      dlyMix: v,
                      ativos: v > 0 ? p.ativos | 8 : p.ativos & ~8,
                    }))
                  }
                  accent="emerald"
                />
                <Knob
                  label="Mod Rate"
                  value={activePreset.dlyModRate}
                  min={0}
                  max={100}
                  defaultValue={30}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangePreset((p) => ({ ...p, dlyModRate: v }))}
                  accent="emerald"
                />
                <Knob
                  label="Mod Depth"
                  value={activePreset.dlyModDepth}
                  min={0}
                  max={100}
                  defaultValue={0}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangePreset((p) => ({ ...p, dlyModDepth: v }))}
                  accent="emerald"
                />
              </div>

              <p className="text-[11px] text-[#8E9BAE]">
                No pedal (<span className="font-mono-tab text-emerald-300">mem 5</span>):{' '}
                <span className="font-mono-tab text-[#F1F5F9]">Time (0/31–31/31 · 50–341 ms)</span>,{' '}
                Feedback e Mix (0–100%) gravam exatamente o valor exibido. Mod Rate/Depth atuam apenas
                no áudio local.
              </p>
            </div>
          </div>
        )}

        {/* EDITOR: REVERB ESTEREO LARGO */}
        {selectedBlock === 'reverb' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3.5 lg:border-r lg:border-[#252E3F] lg:pr-6">
              <h3 className="font-display text-lg font-bold text-purple-400">Reverb</h3>
              <label className="block space-y-1">
                <span className="text-xs text-[#8E9BAE]">Algoritmo (5 perfis)</span>
                <select
                  value={activePreset.revTipo}
                  onChange={(e) =>
                    onChangePreset((p) => ({ ...p, revTipo: Number(e.target.value) as ReverbType }))
                  }
                  className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 text-xs text-[#F1F5F9]"
                >
                  {CB2_REV_TIPOS.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangePreset((p) => ({ ...p, revFlags: p.revFlags ^ 1 }))}
                  className={`flex-1 py-2 px-3 rounded-lg border text-xs font-semibold ${
                    activePreset.revFlags & 1
                      ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                      : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                  }`}
                >
                  {activePreset.revFlags & 1 ? 'Estéreo Largo (3L/3R)' : 'Mono'}
                </button>
                <select
                  aria-label="Knob REVERB no pedal"
                  value={activePreset.revKnobMap}
                  onChange={(e) =>
                    onChangePreset((p) => ({ ...p, revKnobMap: Number(e.target.value) }))
                  }
                  className="flex-1 bg-[#0B0E14] border border-[#252E3F] rounded-lg px-2.5 py-2 text-xs text-[#F1F5F9]"
                >
                  {CB2_KNOB_MAPS.reverb.map((k, idx) => (
                    <option key={k} value={idx}>
                      Knob: {k}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-xs text-[#8E9BAE]">
                Pool de 22.528 B a 24 kHz em <span className="font-mono-tab">0x8194A0</span>. Modo Estéreo
                separa combs pares em L e ímpares em R com all-pass modulados em oposição de fase.
              </p>
            </div>

            <div className="lg:col-span-8 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-base font-semibold text-[#F1F5F9]">
                  {CB2_REV_TIPOS[activePreset.revTipo]} Reverb
                </h4>
                <button
                  type="button"
                  onClick={() => toggleCoreBypass(4)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    isCoreOn(4)
                      ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                      : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                  }`}
                >
                  {isCoreOn(4) ? 'ON' : 'Bypass'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <Knob
                  label="Decay"
                  value={activePreset.revDecay}
                  min={0}
                  max={100}
                  defaultValue={55}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangePreset((p) => ({ ...p, revDecay: v }))}
                  accent="violet"
                />
                <Knob
                  label="Mix"
                  value={Math.round((activePreset.revMix / 100) * 9)}
                  min={0}
                  max={9}
                  step={1}
                  defaultValue={3}
                  formatValue={(v) => (v === 0 ? 'OFF (0/9)' : `${v}/9`)}
                  onChange={(stepVal) => {
                    const nextMix = Math.round((stepVal / 9) * 100);
                    onChangePreset((p) => ({
                      ...p,
                      revMix: nextMix,
                      ativos: stepVal > 0 ? p.ativos | 16 : p.ativos & ~16,
                    }));
                  }}
                  accent="violet"
                />
                <Knob
                  label="Tone"
                  value={activePreset.revTone}
                  min={0}
                  max={100}
                  defaultValue={65}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangePreset((p) => ({ ...p, revTone: v }))}
                  accent="violet"
                />
                <Knob
                  label="Modulação"
                  value={activePreset.revMod}
                  min={0}
                  max={100}
                  defaultValue={35}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => onChangePreset((p) => ({ ...p, revMod: v }))}
                  accent="violet"
                />
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
