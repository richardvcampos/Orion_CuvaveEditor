import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  HardDriveDownload,
  Lock,
  Power,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Terminal,
  Unlock,
  Upload,
  XCircle,
} from 'lucide-react';
import { GITHUB_HARDWARE_REPORT_URL } from '../config/site';
import {
  HARDWARE_VARIANTS,
  formatChipIdHex,
  getHardwareProfile,
} from '../core/hardwareRegistry';
import {
  analyzeIrFlashBinary,
  buildIrFlashWritePlan,
  buildP3ReadinessStatus,
  normalizeIrTapsForFlash,
  type IrFlashBinaryValidationReport,
  type IrFlashInspectionReport,
} from '../core/irFlashPrep';
import {
  CB2_CTRL,
  ESTADO,
  FACTORY_16_LABELS,
  cb2RamReadLocked,
  cb2ReadBancoRequest,
  cb2ReadHeaderRequest,
  cb2ReadLiveRequest,
  cb2ReadMeterRequest,
  cb2SendCmdRequest,
  cb2WriteBancoRequest,
  cb2WriteGlobalRequest,
  cb2WriteLiveRequest,
  dec7,
  decodeCb2Header,
  decodeCb2Preset,
  deviceInfoReadRequest,
  enc7,
  encodeCb2Preset,
  encodeFactory16Preset,
  estadoReadRequest,
  formatHex,
  identityRequest,
  irFlashEraseSectorRequest,
  masterRamReadRequest,
  masterRamWriteRequest,
  parseBankImportJson,
  parseSysEx,
  statusRequest,
  sum8inv,
  usbLoopbackReadRequest,
  type VariantProbeReport,
} from '../core/protocol';
import type {
  Cb2Header,
  Cb2Meter,
  Cb2Preset,
  CustomIrSlot,
  DeviceInfo20,
  OrionExtension,
} from '../types/cubebaby';

export interface MidiLogEntry {
  id: number;
  time: string;
  dir: 'TX' | 'RX' | 'INFO' | 'ERR';
  summary: string;
  hex?: string;
}

export interface FlashBackupState {
  active: boolean;
  kind: 'probe' | 'data' | 'full' | 'ir_prep' | null;
  phase: string;
  bytesDone: number;
  bytesTotal: number;
  error: string;
  probeReport: VariantProbeReport | null;
  lastBackup: {
    fileName: string;
    sizeBytes: number;
    crc16Hex: string;
    sha256Hex: string;
    crcVariantMatch: string;
  } | null;
}

interface MidiSysExViewProps {
  midiSupported: boolean;
  midiConnected: boolean;
  midiDeviceName: string;
  midiError: string;
  onConnectMidi: () => void;
  onDisconnectMidi: () => void;
  onSendSysEx: (bytes: number[], label: string) => boolean;
  readOnlyLock: boolean;
  onToggleReadOnlyLock: () => void;
  pedalHeader: Cb2Header | null;
  pedalMeter: Cb2Meter | null;
  pedalIdentity: string;
  activePreset: Cb2Preset;
  presets: [Cb2Preset, Cb2Preset, Cb2Preset];
  orion: OrionExtension;
  slot: 0 | 1 | 2;
  masterGlobal: number;
  saidaMono: boolean;
  logs: MidiLogEntry[];
  onClearLogs: () => void;
  onImportFullBank: (data: {
    presets: [Cb2Preset, Cb2Preset, Cb2Preset];
    orion?: OrionExtension;
    masterGlobal?: number;
    saidaMono?: boolean;
  }) => void;
  onJumpToSituation: (sitId: string) => void;
  flashBackup: FlashBackupState;
  onRunVariantProbe: () => void;
  onRunDataBackup: () => void;
  onRunFullFlashBackup: () => void;
  onCancelBackup: () => void;
  midiInputs: { id: string; name: string }[];
  midiOutputs: { id: string; name: string }[];
  selectedInId: string;
  selectedOutId: string;
  onSelectMidiPorts: (inId: string, outId: string) => void;
  mem4Base: number;
  deviceInfo: DeviceInfo20 | null;
  usbLoopback: boolean | null;
  usbLoopbackBusy: boolean;
  onReadDeviceInfo: () => void;
  onReadUsbLoopback: () => void;
  onToggleUsbLoopback: () => void;
  onSaveMem5Bank: () => void;
  onReadPedalBankMem5: () => void;
  pedalBankBusy: boolean;
  pedalBankMsg: string;
  irFlashReport?: IrFlashInspectionReport | null;
  irFlashBinaryReport?: IrFlashBinaryValidationReport | null;
  irFlashBusy?: boolean;
  onInspectIrFlash?: () => void;
  onExportIrFlashDump?: () => void;
  irSlots?: CustomIrSlot[];
  irWriteStatus?: { slot: number; ok: boolean; message: string } | null;
  lastIrSlotBackup?: { slot: number; crc16Hex: string; savedAt: string } | null;
  onWriteIrFlashSlot?: (slotNum: number, record2056: Uint8Array, sourceLabel: string) => void;
  onRestoreIrSlotBackup?: () => void;
}

export const MidiSysExView: React.FC<MidiSysExViewProps> = ({
  midiSupported,
  midiConnected,
  midiDeviceName,
  midiError,
  onConnectMidi,
  onDisconnectMidi,
  onSendSysEx,
  readOnlyLock,
  onToggleReadOnlyLock,
  pedalHeader,
  pedalMeter,
  pedalIdentity,
  activePreset,
  presets,
  orion,
  slot,
  masterGlobal,
  saidaMono,
  logs,
  onClearLogs,
  onImportFullBank,
  onJumpToSituation,
  flashBackup,
  onRunVariantProbe,
  onRunDataBackup,
  onRunFullFlashBackup,
  onCancelBackup,
  midiInputs,
  midiOutputs,
  selectedInId,
  selectedOutId,
  onSelectMidiPorts,
  mem4Base,
  deviceInfo,
  usbLoopback,
  usbLoopbackBusy,
  onReadDeviceInfo,
  onReadUsbLoopback,
  onToggleUsbLoopback,
  onSaveMem5Bank,
  onReadPedalBankMem5,
  pedalBankBusy,
  pedalBankMsg,
  irFlashReport = null,
  irFlashBinaryReport = null,
  irFlashBusy = false,
  onInspectIrFlash,
  onExportIrFlashDump,
  irSlots = [],
  irWriteStatus = null,
  lastIrSlotBackup = null,
  onWriteIrFlashSlot,
  onRestoreIrSlotBackup,
}) => {
  const [codecInput, setCodecInput] = useState('00 59 11 00 00 00 FF');
  const [customReadHex, setCustomReadHex] = useState('0x80BE00');
  const [customReadLen, setCustomReadLen] = useState(32);
  const [importMsg, setImportMsg] = useState('');
  const [localIrBinReport, setLocalIrBinReport] =
    useState<IrFlashBinaryValidationReport | null>(null);
  const [localIrBinName, setLocalIrBinName] = useState('');
  const [localIrBinErr, setLocalIrBinErr] = useState('');
  const [irTargetSlot, setIrTargetSlot] = useState<number>(8);
  const [irSourceSlot, setIrSourceSlot] = useState<number>(8);
  const [irHeaderGain, setIrHeaderGain] = useState<number>(0.7);
  const [irWriteAckChecked, setIrWriteAckChecked] = useState(false);
  const [irDryRunInfo, setIrDryRunInfo] = useState<{
    slot: number;
    eraseHex: string;
    chunkCount: number;
    peakAfter: number;
    rmsAfter: number;
    crc16Hex: string;
    sourceLabel: string;
  } | null>(null);
  const [irDryRunErr, setIrDryRunErr] = useState('');
  const bankImportRef = useRef<HTMLInputElement | null>(null);
  const irBinInputRef = useRef<HTMLInputElement | null>(null);

  const liveBytes64 = useMemo(() => encodeCb2Preset(activePreset), [activePreset]);
  const factoryBytes16 = useMemo(() => encodeFactory16Preset(activePreset), [activePreset]);
  const presetRoundtripOk = useMemo(() => {
    const decoded = decodeCb2Preset(liveBytes64);
    const reencoded = encodeCb2Preset(decoded);
    return liveBytes64.every((v, i) => v === reencoded[i]);
  }, [liveBytes64]);

  const codecAnalysis = useMemo(() => {
    const tokens = codecInput
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean);
    const raw = tokens.map((t) => parseInt(t, 16)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 255);
    const encoded7 = enc7(raw);
    const decoded7 = dec7(encoded7);
    const parsed = raw[0] === 0xf0 && raw[raw.length - 1] === 0xf7 ? parseSysEx(raw) : null;
    const sum = raw.length > 0 ? sum8inv(raw) : 0;
    return { raw, encoded7, decoded7, parsed, sum };
  }, [codecInput]);

  const handleSafeCustomRead = () => {
    try {
      const addr = parseInt(customReadHex, 16);
      const bytes = cb2RamReadLocked(addr, customReadLen, mem4Base);
      onSendSysEx(bytes, `Leitura segura ${customReadHex} (${customReadLen} B)`);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Endereço bloqueado pela trava');
    }
  };

  const handleExportJson = () => {
    const payload = {
      app: 'ORION Cube Studio',
      schema: 'cb2-orion-v1',
      exportedAt: new Date().toISOString(),
      masterGlobal,
      saidaMono,
      presets,
      orion,
      presetHex64: presets.map((p) => formatHex(encodeCb2Preset(p))),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orion-cube-presets-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const txt = await file.text();
      const imported = parseBankImportJson(txt);
      onImportFullBank({
        presets: imported.presets,
        orion: imported.orion,
        masterGlobal: imported.masterGlobal,
        saidaMono: imported.saidaMono,
      });
      setImportMsg(`${imported.sourceLabel} carregado: ${file.name}`);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Erro ao ler JSON do banco.');
    }
  };

  // Exemplo de validacao offline dos decoders de header/meter/MV01
  const previewHeader = useMemo(() => {
    const buf = new Array(32).fill(0);
    buf[0] = 0x43;
    buf[1] = 0x42;
    buf[2] = 0x50;
    buf[3] = 0x32;
    buf[6] = 0x02;
    buf[8] = saidaMono ? 1 : 0;
    return decodeCb2Header(buf);
  }, [saidaMono]);

  return (
    <div className="space-y-4">
      {/* 1. CABECALHO DE CONEXAO & TRAVA DE SEGURANCA */}
      <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Radio className={`w-4 h-4 ${midiConnected ? 'text-emerald-400' : 'text-[#64748B]'}`} />
            <h2 className="font-display text-lg font-bold text-[#F1F5F9]">
              Console Web MIDI SysEx &amp; Trava de Segurança RAM
            </h2>
          </div>
          <p className="text-xs text-[#8E9BAE]">
            {midiSupported
              ? midiConnected
                ? `Conectado ao dispositivo: ${midiDeviceName}${
                    pedalIdentity ? ` · ID: ${pedalIdentity}` : ''
                  } · Base mem 4: 0x${mem4Base.toString(16).toUpperCase()}`
                : 'Navegador compatível com Web MIDI SysEx. Conecte o pedal na porta USB de dados e feche CubeSuite/DAWs.'
              : 'Este navegador não expõe Web MIDI SysEx. Use Chrome ou Edge em HTTPS/localhost (Situação 11).'}
          </p>
          {midiError && <p className="text-xs text-red-400 font-medium">{midiError}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleReadOnlyLock}
            className={`h-9 px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors ${
              readOnlyLock
                ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500 text-amber-300'
            }`}
          >
            {readOnlyLock ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            {readOnlyLock ? 'Trava Somente-Leitura: ATIVA' : 'Escrita Autorizada (RAM / mem 5)'}
          </button>

          <button
            type="button"
            onClick={midiConnected ? onDisconnectMidi : onConnectMidi}
            disabled={!midiSupported}
            className={`h-9 px-4 rounded-lg text-xs font-bold flex items-center gap-2 border transition-colors disabled:opacity-40 ${
              midiConnected
                ? 'bg-red-500/15 hover:bg-red-500/25 border-red-500/60 text-red-300'
                : 'bg-[#F1F5F9] hover:bg-white border-transparent text-[#0B0E14]'
            }`}
          >
            {midiConnected ? <Power className="w-3.5 h-3.5" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {midiConnected ? 'Desconectar Pedal' : 'Conectar Pedal'}
          </button>
        </div>

        {(midiInputs.length > 0 || midiOutputs.length > 0) && (
          <div className="w-full pt-3 border-t border-[#252E3F] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label className="flex items-center gap-2">
              <span className="text-[#8E9BAE] shrink-0">Porta Entrada (RX):</span>
              <select
                value={selectedInId}
                onChange={(e) => onSelectMidiPorts(e.target.value, selectedOutId)}
                className="flex-1 bg-[#0B0E14] border border-[#252E3F] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9] font-mono-tab"
              >
                <option value="">-- Selecione --</option>
                {midiInputs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-[#8E9BAE] shrink-0">Porta Saída (TX):</span>
              <select
                value={selectedOutId}
                onChange={(e) => onSelectMidiPorts(selectedInId, e.target.value)}
                className="flex-1 bg-[#0B0E14] border border-[#252E3F] rounded-lg px-2.5 py-1.5 text-xs text-[#F1F5F9] font-mono-tab"
              >
                <option value="">-- Selecione --</option>
                {midiOutputs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </section>

      {/* Aviso de integridade e politicas */}
      <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[#CBD5E1]">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            Bloqueios em código: opcode <span className="font-mono-tab text-red-400">0x21</span> (erase) e escritas{' '}
            <span className="font-mono-tab text-red-400">mem 0</span> (flash) desativados no navegador.
            Apenas <span className="font-mono-tab text-cyan-300">0x80BE00..0x80BF4F</span> é gravável via{' '}
            <span className="font-mono-tab">mem 4</span>.
          </span>
        </div>
        <button
          type="button"
          onClick={() => onJumpToSituation('sit-07')}
          className="text-cyan-300 hover:underline font-medium shrink-0"
        >
          Ver protocolo completo (Situação 07) →
        </button>
      </section>

      {/* BACKUP SOMENTE-LEITURA DA FLASH & DETECTOR DE PLACA (A / B / C) */}
      <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <HardDriveDownload className="w-4 h-4 text-cyan-300" />
              <h3 className="font-display text-base font-bold text-[#F1F5F9]">
                Backup Somente-Leitura da Flash &amp; Detector de Placa (Risco 0%)
              </h3>
            </div>
            <p className="text-xs text-[#8E9BAE]">
              Usa exclusivamente comandos <span className="font-mono-tab text-[#CBD5E1]">0x23</span> em lotes de 112 B.
              Não grava nem apaga nenhum bit na pedaleira; ideal para conferir se o seu hardware é a{' '}
              <span className="font-mono-tab text-emerald-300">Variante A (WS102)</span> e salvar o backup antes de qualquer modificação.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!midiConnected || flashBackup.active}
              onClick={onRunVariantProbe}
              className="h-9 px-3.5 rounded-lg bg-[#0B0E14] border border-cyan-500/50 hover:border-cyan-400 disabled:opacity-40 text-xs font-semibold text-cyan-200 flex items-center gap-1.5"
            >
              <Cpu className="w-3.5 h-3.5" />
              Detectar Variante (~1s)
            </button>

            <button
              type="button"
              disabled={!midiConnected || flashBackup.active}
              onClick={onRunDataBackup}
              className="h-9 px-3.5 rounded-lg bg-[#0B0E14] border border-[#36435B] hover:border-amber-400 disabled:opacity-40 text-xs font-semibold text-[#F1F5F9] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Backup Dados (Amps + IRs · 76 KB)
            </button>

            <button
              type="button"
              disabled={!midiConnected || flashBackup.active}
              onClick={onRunFullFlashBackup}
              className="h-9 px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-xs font-bold text-[#0B0E14] flex items-center gap-1.5"
            >
              <HardDriveDownload className="w-3.5 h-3.5" />
              Backup Completo da Flash (504 KB)
            </button>

            {flashBackup.active && (
              <button
                type="button"
                onClick={onCancelBackup}
                className="h-9 px-3 rounded-lg bg-red-500/20 border border-red-500/60 text-xs font-semibold text-red-300 flex items-center gap-1.5"
              >
                <XCircle className="w-3.5 h-3.5" />
                Cancelar
              </button>
            )}
          </div>
        </div>

        {/* Barra de progresso ativa */}
        {(flashBackup.active || flashBackup.bytesTotal > 0) && (
          <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg p-3 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#CBD5E1]">{flashBackup.phase || 'Pronto'}</span>
              <span className="font-mono-tab text-cyan-300">
                {flashBackup.bytesDone.toLocaleString('pt-BR')} /{' '}
                {flashBackup.bytesTotal.toLocaleString('pt-BR')} B (
                {flashBackup.bytesTotal > 0
                  ? Math.round((flashBackup.bytesDone / flashBackup.bytesTotal) * 100)
                  : 0}
                %)
              </span>
            </div>
            <div className="h-2 bg-[#1A212E] rounded overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all duration-150"
                style={{
                  width: `${
                    flashBackup.bytesTotal > 0
                      ? Math.min(100, Math.round((flashBackup.bytesDone / flashBackup.bytesTotal) * 100))
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {flashBackup.error && (
          <div className="bg-red-500/10 border border-red-500/40 rounded-lg px-3 py-2 text-xs text-red-300">
            {flashBackup.error}
          </div>
        )}

        {/* Resultado do Detector + Ultimo Backup */}
        {(flashBackup.probeReport || flashBackup.lastBackup) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {flashBackup.probeReport && (
              <div
                className={`border rounded-lg p-3.5 space-y-1.5 text-xs ${
                  flashBackup.probeReport.compatibleWithWs102A
                    ? 'border-emerald-500/40 bg-emerald-500/[0.05]'
                    : 'border-red-500/50 bg-red-500/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-bold ${
                      flashBackup.probeReport.compatibleWithWs102A ? 'text-emerald-300' : 'text-red-300'
                    }`}
                  >
                    {flashBackup.probeReport.title}
                  </span>
                  <span className="font-mono-tab text-[10px] text-[#8E9BAE]">
                    0xC00700: {flashBackup.probeReport.vec700Match ? 'OK (.up A)' : 'DIFERENTE'}
                  </span>
                </div>
                <p className="text-[#CBD5E1] leading-relaxed">{flashBackup.probeReport.summary}</p>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">
                  {flashBackup.probeReport.hooksHex}
                </div>
                {flashBackup.probeReport.diagnostics && flashBackup.probeReport.diagnostics.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-[#252E3F] space-y-1 font-mono-tab text-[10px]">
                    {flashBackup.probeReport.diagnostics.map((line, i) => (
                      <div
                        key={i}
                        className={
                          line.startsWith('FALHOU')
                            ? 'text-red-300 break-all'
                            : line.startsWith('OK')
                            ? 'text-emerald-300 break-all'
                            : 'text-cyan-300 break-all'
                        }
                      >
                        {line}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {flashBackup.lastBackup && (
              <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg p-3.5 space-y-1.5 text-xs font-mono-tab">
                <div className="text-amber-300 font-semibold">{flashBackup.lastBackup.fileName}</div>
                <div className="text-[#CBD5E1]">
                  Tamanho: {flashBackup.lastBackup.sizeBytes.toLocaleString('pt-BR')} B · CRC-16:{' '}
                  {flashBackup.lastBackup.crc16Hex}
                </div>
                <div className="text-emerald-300">{flashBackup.lastBackup.crcVariantMatch}</div>
                <div className="text-[10px] text-[#8E9BAE] break-all">
                  SHA-256: {flashBackup.lastBackup.sha256Hex}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* PREPARAÇÃO FASE P3 — MAPA DE IR NA FLASH (0x69000..0x70FFF) */}
      {(() => {
        const p3Status = buildP3ReadinessStatus({
          deviceInfo,
          irReport: irFlashReport,
          hasVerifiedBackup: !!flashBackup.lastBackup,
          hasRecoveryProcedure: deviceInfo?.chipId === 0x4f06,
          ownerAuthorized: true,
        });
        const hardwareReadyForIrWrite =
          deviceInfo?.chipId === 0x4f06 && deviceInfo.irBase === 0x69000;
        const hasSessionBackup = !!flashBackup.lastBackup || !!irFlashReport;
        const selectedSource = irSlots.find((s) => s.slot === irSourceSlot) ?? irSlots[0] ?? null;
        return (
          <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-300" />
                  <h3 className="font-display text-base font-bold text-[#F1F5F9]">
                    Fase P3 · Mapa &amp; Gravação Controlada de IR (0x69000..0x70FFF)
                  </h3>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 font-mono-tab text-[10px] font-bold text-amber-300">
                    <Lock className="w-3 h-3" />
                    0x21: 1 slot (0x4F06) · 0x24: BLOQUEADA
                  </span>
                </div>
                <p className="text-xs text-[#8E9BAE]">
                  Inspeção exclusivamente somente-leitura (<span className="font-mono-tab text-[#CBD5E1]">0x23</span>) dos
                  8 setores de 4 KB para validar cabeçalhos, cauda após{' '}
                  <span className="font-mono-tab text-[#CBD5E1]">2.056 B</span> e CRC-16 antes de qualquer futura
                  liberação de escrita.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!midiConnected || flashBackup.active || irFlashBusy || !onInspectIrFlash}
                  onClick={onInspectIrFlash}
                  className="h-9 px-3.5 rounded-lg bg-[#0B0E14] border border-cyan-500/50 hover:border-cyan-400 disabled:opacity-40 text-xs font-semibold text-cyan-200 flex items-center gap-1.5"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  {irFlashBusy ? 'Lendo 32 KB...' : 'Inspecionar 8 Setores de IR (32 KB)'}
                </button>

                {irFlashReport && onExportIrFlashDump && (
                  <button
                    type="button"
                    onClick={onExportIrFlashDump}
                    className="h-9 px-3.5 rounded-lg bg-[#0B0E14] border border-amber-500/50 hover:border-amber-400 text-xs font-semibold text-amber-200 flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar Dump IR + Manifesto
                  </button>
                )}

                <input
                  ref={irBinInputRef}
                  type="file"
                  accept=".bin,application/octet-stream"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setLocalIrBinErr('');
                    try {
                      const bytes = new Uint8Array(await file.arrayBuffer());
                      const rep = analyzeIrFlashBinary(bytes);
                      setLocalIrBinReport(rep);
                      setLocalIrBinName(file.name);
                    } catch (err) {
                      setLocalIrBinReport(null);
                      setLocalIrBinName('');
                      setLocalIrBinErr(
                        err instanceof Error ? err.message : 'Falha ao validar arquivo .bin'
                      );
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => irBinInputRef.current?.click()}
                  className="h-9 px-3.5 rounded-lg bg-[#0B0E14] border border-[#36435B] hover:border-emerald-400 text-xs font-semibold text-emerald-200 flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Validar .bin IR (offline)
                </button>
              </div>
            </div>

            {/* Checklist dos 4 portões de segurança */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {p3Status.gates.map((gate) => {
                const isDone = gate.status === 'done';
                const isBlocked = gate.status === 'blocked';
                return (
                  <div
                    key={gate.id}
                    className={`rounded-lg border p-2.5 text-xs space-y-1 ${
                      isDone
                        ? 'border-emerald-500/40 bg-emerald-500/[0.06]'
                        : isBlocked
                        ? 'border-red-500/35 bg-red-500/[0.05]'
                        : 'border-amber-500/35 bg-amber-500/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      {isDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : isBlocked ? (
                        <Lock className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      <span
                        className={
                          isDone ? 'text-emerald-200' : isBlocked ? 'text-red-200' : 'text-amber-200'
                        }
                      >
                        {gate.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] leading-snug">{gate.detail}</p>
                  </div>
                );
              })}
            </div>

            {/* Alertas da inspeção */}
            {irFlashReport && irFlashReport.warnings.length > 0 && (
              <div className="rounded-lg border border-amber-500/45 bg-amber-500/10 px-3 py-2 space-y-1">
                {irFlashReport.warnings.map((warn, idx) => (
                  <div key={idx} className="text-xs text-amber-200 flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>{warn}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Tabela dos 8 setores de IR */}
            {irFlashReport && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tab text-[#94A3B8]">
                  <span>
                    Faixa: {irFlashReport.baseAddrHex}..{irFlashReport.endAddrHex} (
                    {irFlashReport.totalBytes.toLocaleString('pt-BR')} B) · Chip:{' '}
                    {irFlashReport.chipIdHex ?? 'não lido (0x2100)'}
                  </span>
                  <span>
                    CRC-16 total: <strong className="text-cyan-300">{irFlashReport.crc16Hex}</strong> ·{' '}
                    {irFlashReport.populatedCount} ocupados / {irFlashReport.blankCount} vazios /{' '}
                    {irFlashReport.unexpectedTailCount} cauda inesperada
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[#252E3F] bg-[#0B0E14]">
                  <table className="w-full text-left font-mono-tab text-[11px]">
                    <thead className="border-b border-[#252E3F] bg-[#131822]/80 text-[#8E9BAE]">
                      <tr>
                        <th className="px-2.5 py-2 font-semibold">Slot</th>
                        <th className="px-2.5 py-2 font-semibold">Endereço</th>
                        <th className="px-2.5 py-2 font-semibold">Status</th>
                        <th className="px-2.5 py-2 font-semibold">Cabeçalho (8 B)</th>
                        <th className="px-2.5 py-2 font-semibold">Cauda (2056..4095)</th>
                        <th className="px-2.5 py-2 font-semibold text-right">CRC-16</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1A212E]">
                      {irFlashReport.slots.map((row) => {
                        const startHex = `0x${row.startAddr.toString(16).toUpperCase().padStart(5, '0')}`;
                        const endHex = `0x${row.endAddr.toString(16).toUpperCase().padStart(5, '0')}`;
                        const statusLabel =
                          row.status === 'populated'
                            ? 'ocupado'
                            : row.status === 'blank'
                            ? 'vazio'
                            : 'cauda inesperada';
                        const statusCls =
                          row.status === 'populated'
                            ? 'text-emerald-300'
                            : row.status === 'blank'
                            ? 'text-[#8E9BAE]'
                            : 'text-amber-300 font-bold';
                        return (
                          <tr key={row.slot} className="hover:bg-[#131822]/60">
                            <td className="px-2.5 py-1.5 text-[#F1F5F9]">IR {row.slot}</td>
                            <td className="px-2.5 py-1.5 text-cyan-300">
                              {startHex}–{endHex}
                            </td>
                            <td className={`px-2.5 py-1.5 ${statusCls}`}>{statusLabel}</td>
                            <td className="px-2.5 py-1.5 text-[#CBD5E1] whitespace-nowrap">
                              {row.headerHex}
                            </td>
                            <td
                              className={`px-2.5 py-1.5 ${
                                row.tailNonBlankBytes > 0 ? 'text-amber-300' : 'text-emerald-300/80'
                              }`}
                            >
                              {row.tailNonBlankBytes === 0
                                ? 'livre (0 B)'
                                : `${row.tailNonBlankBytes} B ocupados`}
                            </td>
                            <td className="px-2.5 py-1.5 text-right text-[#CBD5E1]">
                              {row.crc16Hex}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Validação offline do payload 512 float32 LE */}
            {localIrBinErr && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {localIrBinErr}
              </div>
            )}

            {(() => {
              const activeBin = localIrBinReport ?? irFlashBinaryReport;
              if (!activeBin) return null;
              return (
                <div className="space-y-2 pt-2 border-t border-[#252E3F]">
                  <div
                    className={`rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
                      activeBin.allSlotsValidFormat
                        ? 'border-emerald-500/40 bg-emerald-500/[0.06] text-emerald-200'
                        : 'border-amber-500/45 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    <span>
                      <strong>Validação 512 float32 LE:</strong> {activeBin.summary}
                    </span>
                    <span className="font-mono-tab text-[10px] text-[#CBD5E1]">
                      {localIrBinReport ? localIrBinName : 'leitura ao vivo 0x23'} · CRC-16{' '}
                      {activeBin.crc16Hex}
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-[#252E3F] bg-[#0B0E14]">
                    <table className="w-full text-left font-mono-tab text-[11px]">
                      <thead className="border-b border-[#252E3F] bg-[#131822]/80 text-[#8E9BAE]">
                        <tr>
                          <th className="px-2.5 py-2 font-semibold">Slot</th>
                          <th className="px-2.5 py-2 font-semibold">Flag</th>
                          <th className="px-2.5 py-2 font-semibold">Ganho (f32)</th>
                          <th className="px-2.5 py-2 font-semibold">Pico |x|</th>
                          <th className="px-2.5 py-2 font-semibold">RMS</th>
                          <th className="px-2.5 py-2 font-semibold">Taps ≠ 0</th>
                          <th className="px-2.5 py-2 font-semibold">Round-trip</th>
                          <th className="px-2.5 py-2 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1A212E]">
                        {activeBin.slots.map((row) => (
                          <tr key={row.slot} className="hover:bg-[#131822]/60">
                            <td className="px-2.5 py-1.5 text-[#F1F5F9]">IR {row.slot}</td>
                            <td
                              className={`px-2.5 py-1.5 ${
                                row.flag === 1 ? 'text-emerald-300' : 'text-amber-300 font-bold'
                              }`}
                            >
                              {row.flag}
                            </td>
                            <td className="px-2.5 py-1.5 text-cyan-300">{row.gain.toFixed(4)}</td>
                            <td className="px-2.5 py-1.5 text-[#CBD5E1]">{row.peakAbs.toFixed(4)}</td>
                            <td className="px-2.5 py-1.5 text-[#CBD5E1]">{row.rms.toFixed(4)}</td>
                            <td className="px-2.5 py-1.5 text-[#CBD5E1]">{row.nonzeroTaps}/512</td>
                            <td
                              className={`px-2.5 py-1.5 ${
                                row.roundTripExact ? 'text-emerald-300' : 'text-red-300 font-bold'
                              }`}
                            >
                              {row.roundTripExact ? 'exato' : 'divergiu'}
                            </td>
                            <td
                              className={`px-2.5 py-1.5 ${
                                row.formatOk ? 'text-emerald-300' : 'text-amber-300'
                              }`}
                            >
                              {row.formatOk ? 'OK' : row.issues.join(' · ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {/* Gravação controlada de 1 único slot de IR (Portão 4 autorizado em 0x4F06) */}
            {onWriteIrFlashSlot && irSlots.length > 0 && (
              <div className="rounded-lg border border-amber-500/40 bg-[#0B0E14] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-amber-200">
                      Gravar 1 Slot de IR no Pedal (Portão 4 · Somente 0x4F06)
                    </div>
                    <p className="text-[11px] text-[#8E9BAE]">
                      Fluxo seguro: 1) backup automático de 4 KB (.bin), 2) erase{' '}
                      <span className="font-mono-tab text-[#CBD5E1]">0x21</span> de 1 setor, 3) escrita{' '}
                      <span className="font-mono-tab text-[#CBD5E1]">0x22</span> (33 × 64 B), 4) readback{' '}
                      <span className="font-mono-tab text-[#CBD5E1]">0x23</span> byte a byte.
                    </p>
                  </div>
                  {lastIrSlotBackup && onRestoreIrSlotBackup && (
                    <button
                      type="button"
                      disabled={!midiConnected || readOnlyLock || flashBackup.active || irFlashBusy}
                      onClick={onRestoreIrSlotBackup}
                      className="h-8 px-3 rounded-lg bg-cyan-500/15 border border-cyan-500/50 hover:border-cyan-400 disabled:opacity-40 text-[11px] font-semibold text-cyan-200"
                    >
                      Restaurar Backup IR {lastIrSlotBackup.slot} ({lastIrSlotBackup.crc16Hex})
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#94A3B8]">Destino no pedal (1 setor)</span>
                    <select
                      value={irTargetSlot}
                      onChange={(e) => {
                        setIrTargetSlot(Number(e.target.value));
                        setIrDryRunInfo(null);
                      }}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#131822] border border-[#252E3F] text-[#F1F5F9] font-mono-tab text-xs"
                    >
                      {[8, 7, 6, 5, 4, 3, 2, 1].map((n) => {
                        const addrHex = (0x69000 + (n - 1) * 0x1000).toString(16).toUpperCase();
                        return (
                          <option key={n} value={n}>
                            IR {n} (0x{addrHex}){n === 8 ? ' · recomendado' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-[#94A3B8]">Origem (IR carregado no Studio)</span>
                    <select
                      value={selectedSource?.slot ?? 1}
                      onChange={(e) => {
                        setIrSourceSlot(Number(e.target.value));
                        setIrDryRunInfo(null);
                      }}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#131822] border border-[#252E3F] text-[#F1F5F9] text-xs"
                    >
                      {irSlots.map((s) => (
                        <option key={s.slot} value={s.slot}>
                          Slot {s.slot}: {s.name}
                          {s.isCustomWav ? ' [.wav]' : ' [fábrica]'}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-[#94A3B8]">
                      Ganho no cabeçalho (float32 · padrão 0.70)
                    </span>
                    <input
                      type="number"
                      min={0.1}
                      max={1.5}
                      step={0.01}
                      value={irHeaderGain}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) {
                          setIrHeaderGain(Math.max(0.1, Math.min(1.5, v)));
                          setIrDryRunInfo(null);
                        }
                      }}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#131822] border border-[#252E3F] text-[#F1F5F9] font-mono-tab text-xs"
                    />
                  </label>
                </div>

                <label className="flex items-start gap-2 text-[11px] text-amber-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={irWriteAckChecked}
                    onChange={(e) => setIrWriteAckChecked(e.target.checked)}
                    className="mt-0.5 accent-amber-400"
                  />
                  <span>
                    Confirmo que tenho backup salvo fora do navegador e autorizo apagar e regravar{' '}
                    <strong>apenas 1 setor de 4 KB</strong> (
                    <span className="font-mono-tab">0x21 + 0x22</span>) no slot selecionado do{' '}
                    <span className="font-mono-tab">0x4F06</span> (recuperação Modo C:{' '}
                    <span className="font-mono-tab">301a:2800</span>).
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIrDryRunErr('');
                      if (!selectedSource) {
                        setIrDryRunErr('Nenhum IR carregado no Studio.');
                        return;
                      }
                      try {
                        const norm = normalizeIrTapsForFlash(selectedSource.taps, 0.95, irHeaderGain);
                        const plan = buildIrFlashWritePlan(irTargetSlot, norm.record2056);
                        const eraseFrame = irFlashEraseSectorRequest(irTargetSlot);
                        setIrDryRunInfo({
                          slot: plan.slot,
                          eraseHex: formatHex(eraseFrame),
                          chunkCount: plan.chunks.length,
                          peakAfter: norm.peakAfter,
                          rmsAfter: norm.rmsAfter,
                          crc16Hex: norm.crc16Hex,
                          sourceLabel: selectedSource.fileName || selectedSource.name,
                        });
                      } catch (err) {
                        setIrDryRunInfo(null);
                        setIrDryRunErr(
                          err instanceof Error ? err.message : 'Falha ao simular pacotes de IR.'
                        );
                      }
                    }}
                    className="h-9 px-3.5 rounded-lg bg-[#131822] border border-[#36435B] hover:border-cyan-400 text-xs font-semibold text-cyan-200"
                  >
                    Dry-Run (Simular Quadros)
                  </button>

                  <button
                    type="button"
                    disabled={
                      !midiConnected ||
                      readOnlyLock ||
                      !hardwareReadyForIrWrite ||
                      !hasSessionBackup ||
                      !irWriteAckChecked ||
                      flashBackup.active ||
                      irFlashBusy ||
                      !selectedSource
                    }
                    onClick={() => {
                      setIrDryRunErr('');
                      if (!selectedSource) return;
                      try {
                        const norm = normalizeIrTapsForFlash(selectedSource.taps, 0.95, irHeaderGain);
                        onWriteIrFlashSlot(
                          irTargetSlot,
                          norm.record2056,
                          selectedSource.fileName || selectedSource.name
                        );
                      } catch (err) {
                        setIrDryRunErr(
                          err instanceof Error ? err.message : 'Falha ao preparar gravação de IR.'
                        );
                      }
                    }}
                    className="h-9 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-xs font-bold text-[#0B0E14]"
                  >
                    {irFlashBusy ? 'Processando...' : `Gravar IR ${irTargetSlot} no Pedal (1 setor)`}
                  </button>

                  {(() => {
                    const blockers: string[] = [];
                    if (!midiConnected) blockers.push('Conecte o pedal via USB-MIDI');
                    else {
                      if (readOnlyLock) blockers.push('Desative a Trava Somente-Leitura no topo da aba');
                      if (!hardwareReadyForIrWrite)
                        blockers.push('Confirme 0x2100 = 0x4F06 e irBase = 0x69000 (clique em Inspecionar 8 Setores)');
                      if (!hasSessionBackup)
                        blockers.push('Execute a Inspeção de 8 Setores ou o Backup da Flash nesta sessão');
                      if (!irWriteAckChecked) blockers.push('Marque a caixa de confirmação acima');
                      if (flashBackup.active || irFlashBusy) blockers.push('Aguarde a leitura/operação atual terminar');
                      if (!selectedSource) blockers.push('Selecione um IR de origem');
                    }
                    if (blockers.length === 0) return null;
                    return (
                      <span className="text-[11px] text-amber-300">
                        Bloqueado: {blockers.join(' · ')}.
                      </span>
                    );
                  })()}
                </div>

                {irDryRunErr && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {irDryRunErr}
                  </div>
                )}

                {irDryRunInfo && (
                  <div className="rounded-lg border border-cyan-500/35 bg-[#131822] px-3 py-2 text-[11px] font-mono-tab space-y-1 text-[#CBD5E1]">
                    <div className="text-cyan-300 font-bold">
                      Dry-Run IR {irDryRunInfo.slot} ({irDryRunInfo.sourceLabel}) — 0 bytes enviados
                    </div>
                    <div>
                      Registro 2.056 B · CRC-16 {irDryRunInfo.crc16Hex} · Pico{' '}
                      {irDryRunInfo.peakAfter.toFixed(4)} · RMS {irDryRunInfo.rmsAfter.toFixed(4)} ·{' '}
                      {irDryRunInfo.chunkCount} × 0x22 (64 B máx)
                    </div>
                    <div className="text-[10px] text-[#8E9BAE] break-all">
                      Quadro 0x21 (erase 4 KB): {irDryRunInfo.eraseHex}
                    </div>
                  </div>
                )}

                {irWriteStatus && (
                  <div
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      irWriteStatus.ok
                        ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200'
                        : 'border-red-500/45 bg-red-500/10 text-red-200'
                    }`}
                  >
                    {irWriteStatus.message}
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })()}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* 2. COMANDOS REAIS (LEITURA & ESCRITA CONTROLADA) */}
        <div className="lg:col-span-6 space-y-4">
          <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
              Leituras Seguras (Não alteram o pedal)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onSendSysEx(identityRequest(), '0x11 Identidade SINCO')}
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-left"
              >
                <div className="font-semibold text-[#F1F5F9]">Identidade 0x11</div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">SINCO-CubeBaby</div>
              </button>

              <button
                type="button"
                onClick={() => onSendSysEx(cb2ReadHeaderRequest(mem4Base), 'Ler Header CBP2 (0x80BE00)')}
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-left"
              >
                <div className="font-semibold text-[#F1F5F9]">Header CBP2</div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">0x80BE00 · 32 B</div>
              </button>

              <button
                type="button"
                onClick={() => onSendSysEx(cb2ReadMeterRequest(mem4Base), 'Ler Meter (0x80BF30)')}
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-left"
              >
                <div className="font-semibold text-[#F1F5F9]">Meters + CPU µs</div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">0x80BF30 · 8 B</div>
              </button>

              <button
                type="button"
                onClick={() => onSendSysEx(cb2ReadLiveRequest(mem4Base), 'Ler LIVE CB2 (0x80BE20)')}
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-left"
              >
                <div className="font-semibold text-[#F1F5F9]">Ler Bloco LIVE</div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">0x80BE20 · 64 B</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  onSendSysEx(cb2ReadBancoRequest(slot, mem4Base), `Ler Banco ${'ABC'[slot]} Plus 2.0`)
                }
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-left"
              >
                <div className="font-semibold text-[#F1F5F9]">Ler Banco {'ABC'[slot]}</div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">
                  0x{(CB2_CTRL.banco + slot * 64).toString(16).toUpperCase()}
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSendSysEx(masterRamReadRequest(mem4Base), 'Ler MV01 (0x80BF40)')}
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-left"
              >
                <div className="font-semibold text-[#F1F5F9]">Master MV01</div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">0x80BF40 · 16 B</div>
              </button>

              <button
                type="button"
                onClick={() => onSendSysEx(estadoReadRequest(mem4Base), 'Ler ESTADO fábrica (0x80CB00)')}
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-left"
              >
                <div className="font-semibold text-[#F1F5F9]">ESTADO Fábrica</div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">
                  0x{ESTADO.ini.toString(16).toUpperCase()} · 112 B
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSendSysEx(statusRequest(), '0x12 Status do Pedal')}
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-left"
              >
                <div className="font-semibold text-[#F1F5F9]">Status 0x12</div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">Estado USB/Pedal</div>
              </button>

              <button
                type="button"
                disabled={!midiConnected}
                onClick={onReadDeviceInfo}
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 disabled:opacity-40 text-left"
              >
                <div className="font-semibold text-[#F1F5F9]">Info Modelo (0x2100)</div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">
                  {deviceInfo ? `0x${deviceInfo.chipId.toString(16).toUpperCase()} · ${deviceInfo.chipName.replace('Cube Baby ', '')}` : 'mem 0 @0x2100 · 20 B'}
                </div>
              </button>

              <button
                type="button"
                disabled={!midiConnected || usbLoopbackBusy}
                onClick={onReadUsbLoopback}
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 disabled:opacity-40 text-left"
              >
                <div className="font-semibold text-[#F1F5F9]">Ler USB Loopback</div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">
                  {usbLoopback === null
                    ? 'mem 0 @0x3000 · 1 B'
                    : `Atual: ${usbLoopback ? 'LIGADO (1)' : 'DESLIGADO (0)'}`}
                </div>
              </button>

              <button
                type="button"
                disabled={!midiConnected || pedalBankBusy}
                onClick={onReadPedalBankMem5}
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-amber-500/50 hover:border-amber-400 disabled:opacity-40 text-left col-span-2 sm:col-span-3"
              >
                <div className="font-semibold text-amber-300">
                  {pedalBankBusy ? 'Lendo mem 5...' : 'Carregar 3 Presets do Pedal (mem 5 → Studio A/B/C)'}
                </div>
                <div className="font-mono-tab text-[10px] text-[#8E9BAE]">
                  {pedalBankMsg || 'mem 5 @0x0 · 48 B (lê os 3 timbres atuais sem gravar no pedal)'}
                </div>
              </button>
            </div>

            {/* Sonda travada na faixa CB2 */}
            <div className="pt-2 border-t border-[#252E3F] flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#8E9BAE]">Sonda CB2:</span>
              <input
                type="text"
                value={customReadHex}
                onChange={(e) => setCustomReadHex(e.target.value)}
                className="w-24 bg-[#0B0E14] border border-[#252E3F] rounded px-2 py-1 font-mono-tab text-[#F1F5F9]"
              />
              <input
                type="number"
                min={1}
                max={112}
                value={customReadLen}
                onChange={(e) => setCustomReadLen(Number(e.target.value))}
                className="w-16 bg-[#0B0E14] border border-[#252E3F] rounded px-2 py-1 font-mono-tab text-[#F1F5F9]"
              />
              <button
                type="button"
                onClick={handleSafeCustomRead}
                className="px-3 py-1 rounded bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-[#F1F5F9]"
              >
                Ler Faixa Travada
              </button>
            </div>
          </section>

          {/* Controle direto do Firmware Original (Loopback 0x3000 + mem 5 @ 0x80000000) */}
          <section className="bg-[#131822] border border-cyan-500/35 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                  Pedal Original: USB Loopback &amp; Presets (mem 5)
                </h3>
                <p className="text-[11px] text-[#8E9BAE]">
                  {deviceInfo ? (
                    <>
                      {deviceInfo.chipName} ({formatChipIdHex(deviceInfo.chipId)}) · IR Base 0x
                      {deviceInfo.irBase.toString(16).toUpperCase()} · Bloco {deviceInfo.blockSize} B ·{' '}
                      <span
                        className={
                          getHardwareProfile(deviceInfo.chipId).status === 'verified'
                            ? 'text-emerald-400 font-semibold'
                            : 'text-amber-300 font-semibold'
                        }
                      >
                        {getHardwareProfile(deviceInfo.chipId).status === 'verified'
                          ? 'Verificado (leitura/escrita)'
                          : 'Não verificado (somente-leitura)'}
                      </span>
                    </>
                  ) : (
                    'Conecte e leia 0x2100 para identificar o modelo do chip e a área de IRs.'
                  )}
                </p>
              </div>
              {readOnlyLock && (
                <span className="text-[11px] font-mono-tab text-emerald-400">
                  DESTRAVE ACIMA PARA TESTAR ESCRITA
                </span>
              )}
            </div>

            {/* USB Loopback 0x3000 */}
            <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-[#F1F5F9]">
                  USB Loopback (<span className="font-mono-tab text-cyan-300">mem 0 @0x3000</span>)
                </div>
                <div className="text-[11px] text-[#8E9BAE]">
                  Controla se o áudio enviado do computador volta misturado na saída do pedal. Estado atual:{' '}
                  <span className="font-mono-tab text-[#F1F5F9]">
                    {usbLoopback === null ? 'Não lido' : usbLoopback ? 'LIGADO (1)' : 'DESLIGADO (0)'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!midiConnected || usbLoopbackBusy}
                  onClick={onReadUsbLoopback}
                  className="px-2.5 py-1.5 rounded bg-[#131822] border border-[#252E3F] hover:border-cyan-400 disabled:opacity-40 text-xs text-[#CBD5E1]"
                >
                  Ler
                </button>
                <button
                  type="button"
                  disabled={!midiConnected || readOnlyLock || usbLoopbackBusy}
                  onClick={onToggleUsbLoopback}
                  className={`px-3 py-1.5 rounded border text-xs font-semibold disabled:opacity-40 ${
                    usbLoopback
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-amber-500/15 border-amber-500/60 text-amber-200'
                  }`}
                >
                  {usbLoopbackBusy
                    ? 'Aplicando...'
                    : usbLoopback
                    ? 'Desligar Loopback'
                    : 'Ligar Loopback'}
                </button>
              </div>
            </div>

            {/* 16 bytes mem 5 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#CBD5E1] font-medium">
                  Quadro de Fábrica 16 B · Slot {'ABC'[slot]} (<span className="font-mono-tab text-emerald-300">mem 5 + 0x80000000</span>)
                </span>
                <span className="font-mono-tab text-[10px] text-[#8E9BAE]">
                  Sincronizado ao editar com pedal destravado
                </span>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                {Array.from(factoryBytes16).slice(0, 13).map((val, idx) => (
                  <div
                    key={idx}
                    className="bg-[#0B0E14] border border-[#252E3F] rounded px-1.5 py-1 text-center font-mono-tab"
                  >
                    <div className="text-[9px] text-[#8E9BAE] truncate">{FACTORY_16_LABELS[idx]}</div>
                    <div className="text-[11px] text-amber-300 font-semibold">
                      {val.toString(16).padStart(2, '0').toUpperCase()} <span className="text-[#64748B]">({val})</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="text-xs pt-1">
                <button
                  type="button"
                  disabled={!midiConnected || readOnlyLock || pedalBankBusy}
                  onClick={onSaveMem5Bank}
                  className="w-full p-2.5 rounded-lg bg-[#0B0E14] border border-amber-500/50 hover:border-amber-400 disabled:opacity-40 flex items-center justify-between"
                >
                  <span className="font-semibold text-amber-300">
                    Salvar 3 Presets (A/B/C) na Memória Permanente do Pedal (mem 5 @0 + conferência)
                  </span>
                  <Send className="w-3.5 h-3.5 text-amber-400" />
                </button>
              </div>
            </div>

            {/* Registro de Variantes de Hardware */}
            <div className="pt-3 border-t border-[#252E3F] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#F1F5F9]">
                  Registro de Variantes (bloqueio automático por modelo)
                </span>
                <a
                  href={GITHUB_HARDWARE_REPORT_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-cyan-300 hover:underline"
                >
                  Enviar relatório [HARDWARE] →
                </a>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {HARDWARE_VARIANTS.map((variant) => {
                  const isCurrent = deviceInfo?.chipId === variant.chipId;
                  return (
                    <div
                      key={variant.chipId}
                      className={`rounded-lg border px-2.5 py-2 text-[11px] ${
                        isCurrent
                          ? 'bg-[#1A212E] border-cyan-400/70'
                          : 'bg-[#0B0E14] border-[#252E3F]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#F1F5F9] truncate">
                          {variant.name}
                        </span>
                        <span className="font-mono-tab text-[10px] text-[#8E9BAE] shrink-0">
                          {formatChipIdHex(variant.chipId)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span
                          className={
                            variant.status === 'verified'
                              ? 'text-emerald-400 font-medium'
                              : 'text-amber-300/90'
                          }
                        >
                          {variant.status === 'verified'
                            ? 'Verificado · Escrita liberada'
                            : 'Somente-leitura · Aguarda teste'}
                        </span>
                        <span className="font-mono-tab text-[10px] text-[#64748B]">
                          {variant.blockSize} B
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Escritas controladas */}
          <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                Escritas em RAM / Comandos (Exige destravar Somente-Leitura)
              </h3>
              {readOnlyLock && (
                <span className="text-[11px] font-mono-tab text-emerald-400">BLOQUEADO</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                disabled={readOnlyLock}
                onClick={() =>
                  onSendSysEx(cb2WriteLiveRequest(liveBytes64, mem4Base), 'Enviar LIVE (64 B) → 0x80BE20')
                }
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-amber-400 disabled:opacity-40 flex items-center justify-between"
              >
                <span className="font-semibold text-[#F1F5F9]">Enviar Preset p/ LIVE</span>
                <Send className="w-3.5 h-3.5 text-amber-400" />
              </button>

              <button
                type="button"
                disabled={readOnlyLock}
                onClick={() =>
                  onSendSysEx(
                    cb2WriteBancoRequest(slot, liveBytes64, mem4Base),
                    `Enviar p/ Banco ${'ABC'[slot]} RAM`
                  )
                }
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-amber-400 disabled:opacity-40 flex items-center justify-between"
              >
                <span className="font-semibold text-[#F1F5F9]">Gravar Banco {'ABC'[slot]} RAM</span>
                <Send className="w-3.5 h-3.5 text-amber-400" />
              </button>

              <button
                type="button"
                disabled={readOnlyLock}
                onClick={() =>
                  onSendSysEx(
                    masterRamWriteRequest(masterGlobal, mem4Base),
                    `Enviar MV01 = ${masterGlobal}`
                  )
                }
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-amber-400 disabled:opacity-40 flex items-center justify-between"
              >
                <span className="font-semibold text-[#F1F5F9]">
                  Atualizar Master MV01 ({masterGlobal})
                </span>
                <Send className="w-3.5 h-3.5 text-amber-400" />
              </button>

              <button
                type="button"
                disabled={readOnlyLock}
                onClick={() =>
                  onSendSysEx(
                    cb2WriteGlobalRequest(saidaMono ? 1 : 0, mem4Base),
                    `Enviar globalFlags=${saidaMono ? 1 : 0}`
                  )
                }
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-amber-400 disabled:opacity-40 flex items-center justify-between"
              >
                <span className="font-semibold text-[#F1F5F9]">
                  Chave Global ({saidaMono ? 'MONO' : 'ST'})
                </span>
                <Send className="w-3.5 h-3.5 text-amber-400" />
              </button>

              <button
                type="button"
                disabled={readOnlyLock}
                onClick={() =>
                  onSendSysEx(
                    cb2SendCmdRequest(1, 0xff, mem4Base),
                    'CMD 1: Salvar 0x5F000 (Trampolim)'
                  )
                }
                className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-amber-400 disabled:opacity-40 flex items-center justify-between sm:col-span-2"
              >
                <span className="font-semibold text-amber-300">
                  CMD 1 · Persistir Bancos na Flash 0x5F000 (via Trampolim Núcleo 1)
                </span>
                <Send className="w-3.5 h-3.5 text-amber-400" />
              </button>
            </div>
          </section>

          {/* Inspetor de 64 bytes do Preset Atual + Export/Import JSON */}
          <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                Contrato Binário 64 Bytes (Banco {'ABC'[slot]})
              </h3>
              <span
                className={`text-[11px] font-mono-tab ${
                  presetRoundtripOk ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                Roundtrip encode/decode: {presetRoundtripOk ? 'IDÊNTICO (64 B)' : 'DIVERGENTE'}
              </span>
            </div>

            <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg p-3 font-mono-tab text-[11px] text-cyan-300 leading-relaxed break-all">
              {formatHex(liveBytes64)}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="h-8 px-3 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-cyan-400 text-xs text-[#F1F5F9] flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar Banco JSON
                </button>
                <button
                  type="button"
                  onClick={() => bankImportRef.current?.click()}
                  className="h-8 px-3 rounded-lg bg-[#0B0E14] border border-[#252E3F] hover:border-amber-400 text-xs text-[#F1F5F9] flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importar Banco JSON
                </button>
                <input
                  ref={bankImportRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </div>
              {importMsg && <span className="text-xs text-emerald-300">{importMsg}</span>}
            </div>
          </section>
        </div>

        {/* 3. MONITOR RX/TX & TESTADOR DE CODEC enc7/dec7 */}
        <div className="lg:col-span-6 space-y-4">
          {/* Status do Header CBP2 lido (ou preview) */}
          <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
              Estado Reportado pelo Firmware ({pedalHeader ? 'Hardware Ao Vivo' : 'Contrato Esperado'})
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-tab">
              <div className="bg-[#0B0E14] border border-[#252E3F] rounded p-2">
                <div className="text-[10px] text-[#8E9BAE]">MAGIC</div>
                <div className="text-[#F1F5F9]">
                  {(pedalHeader || previewHeader).suportado ? 'CBP2 (OK)' : 'FÁBRICA'}
                </div>
              </div>
              <div className="bg-[#0B0E14] border border-[#252E3F] rounded p-2">
                <div className="text-[10px] text-[#8E9BAE]">CORTE N0/N1</div>
                <div className="text-[#F1F5F9]">{(pedalHeader || previewHeader).corte}</div>
              </div>
              <div className="bg-[#0B0E14] border border-[#252E3F] rounded p-2">
                <div className="text-[10px] text-[#8E9BAE]">CPU N0 / N1</div>
                <div className="text-cyan-300">
                  {pedalMeter
                    ? `${pedalMeter.cpuN0Us} / ${pedalMeter.cpuN1Us} µs`
                    : `${(pedalHeader || previewHeader).cpuN0Us} / ${(pedalHeader || previewHeader).cpuN1Us} µs`}
                </div>
              </div>
              <div className="bg-[#0B0E14] border border-[#252E3F] rounded p-2">
                <div className="text-[10px] text-[#8E9BAE]">
                  {pedalMeter ? 'ADC IN / CLIP' : 'FLASH 0x5F000'}
                </div>
                <div className={pedalMeter?.inClip ? 'text-red-400' : 'text-[#F1F5F9]'}>
                  {pedalMeter
                    ? `${Math.round(pedalMeter.inPeak * 255)}/255 ${pedalMeter.inClip ? 'CLIP' : 'OK'}`
                    : (pedalHeader || previewHeader).flashOk
                    ? 'VÁLIDA'
                    : 'SEM GRAVAÇÃO'}
                </div>
              </div>
            </div>
          </section>

          {/* Bancada de Codec enc7 / dec7 / sum8inv */}
          <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
              Inspetor de Enquadramento SysEx (enc7 / dec7 / ~sum8)
            </h3>
            <input
              type="text"
              value={codecInput}
              onChange={(e) => setCodecInput(e.target.value)}
              placeholder="Digite bytes hex (ex: 00 59 11 00 00 00 FF ou F0 ... F7)"
              className="w-full bg-[#0B0E14] border border-[#252E3F] rounded-lg px-3 py-2 font-mono-tab text-xs text-[#F1F5F9]"
            />
            <div className="grid grid-cols-1 gap-1.5 text-[11px] font-mono-tab bg-[#0B0E14] border border-[#252E3F] rounded-lg p-3">
              <div>
                <span className="text-[#8E9BAE]">~sum8(entrada): </span>
                <span className="text-amber-300">
                  0x{codecAnalysis.sum.toString(16).padStart(2, '0').toUpperCase()}
                </span>
              </div>
              <div className="break-all">
                <span className="text-[#8E9BAE]">enc7: </span>
                <span className="text-emerald-300">{formatHex(codecAnalysis.encoded7)}</span>
              </div>
              {codecAnalysis.parsed && (
                <div className="break-all text-cyan-300">
                  Quadro válido tipo 0x{codecAnalysis.parsed.type.toString(16)} · payload:{' '}
                  {formatHex(codecAnalysis.parsed.content)}
                </div>
              )}
            </div>
          </section>

          {/* Log de trafego SysEx */}
          <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#8E9BAE]" />
                <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                  Registro TX / RX Web MIDI
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const text = logs
                      .map((l) => `[${l.time}] [${l.dir}] ${l.summary}${l.hex ? `\n  ${l.hex}` : ''}`)
                      .join('\n');
                    void navigator.clipboard?.writeText(text);
                  }}
                  className="text-xs text-cyan-300 hover:underline"
                >
                  Copiar log
                </button>
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="text-xs text-[#8E9BAE] hover:text-white"
                >
                  Limpar log
                </button>
              </div>
            </div>

            <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg h-64 overflow-y-auto p-3 space-y-2 font-mono-tab text-[11px]">
              {logs.length === 0 ? (
                <div className="text-[#64748B] flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Nenhuma mensagem trocada ainda. Clique em "Conectar Pedal" ou teste as leituras.
                </div>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="border-b border-[#252E3F]/50 pb-1.5 last:border-b-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={
                          entry.dir === 'ERR'
                            ? 'text-red-400 font-bold'
                            : entry.dir === 'TX'
                            ? 'text-amber-400 font-bold'
                            : entry.dir === 'RX'
                            ? 'text-emerald-400 font-bold'
                            : 'text-cyan-300 font-bold'
                        }
                      >
                        [{entry.dir}] {entry.summary}
                      </span>
                      <span className="text-[10px] text-[#64748B]">{entry.time}</span>
                    </div>
                    {entry.hex && (
                      <div className="text-[10px] text-[#8E9BAE] break-all mt-0.5">{entry.hex}</div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
