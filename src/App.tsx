import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Power, Radio } from 'lucide-react';
import {
  buildFactoryIrSlots,
  dspEngine,
  type AudioDiagnostics,
  type AudioLatencyHint,
  type AudioOutputDevice,
  type EngineMeters,
  type RoundTripProbeResult,
} from './audio/dspEngine';
import {
  deleteCustomIrSlot,
  loadCustomIrSlots,
  saveCustomIrSlot,
} from './audio/irStorage';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { OnboardingBanner } from './components/OnboardingBanner';
import type { FlashBackupState, MidiLogEntry } from './components/MidiSysExView';
import { StudioLinearView } from './components/StudioLinearView';
import {
  TRANSLATIONS,
  loadSavedLocale,
  saveLocale,
  type Locale,
} from './core/i18n';

const AnalysisView = lazy(() =>
  import('./components/AnalysisView').then((m) => ({ default: m.AnalysisView }))
);
const MemoryMapView = lazy(() =>
  import('./components/MemoryMapView').then((m) => ({ default: m.MemoryMapView }))
);
const MidiSysExView = lazy(() =>
  import('./components/MidiSysExView').then((m) => ({ default: m.MidiSysExView }))
);
const StageModal = lazy(() =>
  import('./components/StageModal').then((m) => ({ default: m.StageModal }))
);
const TunerModal = lazy(() =>
  import('./components/TunerModal').then((m) => ({ default: m.TunerModal }))
);
const FootswitchModal = lazy(() =>
  import('./components/FootswitchModal').then((m) => ({ default: m.FootswitchModal }))
);
import {
  checkWriteAllowedForDevice,
  formatChipIdHex,
  getHardwareProfile,
} from './core/hardwareRegistry';
import {
  IR_FLASH_MAP,
  analyzeIrFlashBinary,
  buildIrDumpManifest,
  buildIrFlashWritePlan,
  inspectIrFlashRegion,
  verifyIrSectorReadback,
  type IrFlashBinaryValidationReport,
  type IrFlashInspectionReport,
} from './core/irFlashPrep';
import {
  AMP_MODELS,
  CB2_CTRL,
  DEVICE_INFO_ADDR,
  ESTADO,
  ESTADO_CANDIDATES,
  FLASH_BACKUP,
  MASTER_CTRL,
  MEM5_LIVE_FLAG,
  USB_LOOPBACK_ADDR,
  analyzeVariantProbe,
  cb2DefaultPreset,
  cb2ReadHeaderRequest,
  clampInt,
  crc16CcittFalse,
  decodeCb2Header,
  decodeCb2Meter,
  decodeCb2Preset,
  decodeDeviceInfo20,
  decodeFactory16Bank,
  decodeMasterCtrl,
  defaultOrionExtension,
  deviceInfoReadRequest,
  diffFactory16Banks,
  duplicatePresetSlot,
  encodeFactory16Bank,
  encodeFactory16Preset,
  extractMidiBaseName,
  flashDataReadMem0Request,
  flashReadMem4Request,
  formatHex,
  identityRequest,
  irFlashEraseSectorRequest,
  irFlashWriteChunkRequest,
  isCuvaveAudioInput,
  isCuvaveIdentityResponse,
  isCuvaveMidiPortName,
  isWhitelistedIrFlashEraseFrame,
  isWhitelistedIrFlashWriteFrame,
  mem5LiveWritePresetRequest,
  mem5SaveBankRequest,
  mergeSlotIntoBank48,
  parseBankImportJson,
  parseSysEx,
  presetBankReadMem5Request,
  readRequest,
  swapPresetSlots,
  toggleCb2CoreBlock,
  usbLoopbackReadRequest,
  usbLoopbackWriteRequest,
} from './core/protocol';
import type {
  AppTab,
  Cb2Header,
  Cb2Meter,
  Cb2Preset,
  CoreBlockId,
  CustomIrSlot,
  DeviceInfo20,
  FootswitchAction,
  OrionExtension,
} from './types/cubebaby';

const STORAGE_KEY = 'orion-cube-studio-v1';

interface SavedStudioState {
  slot: 0 | 1 | 2;
  presets: [Cb2Preset, Cb2Preset, Cb2Preset];
  orion: OrionExtension;
  masterGlobal: number;
  saidaMono: boolean;
}

function createInitialState(): SavedStudioState {
  const defaults: SavedStudioState = {
    slot: 0,
    presets: [cb2DefaultPreset(0), cb2DefaultPreset(1), cb2DefaultPreset(2)],
    orion: defaultOrionExtension(0),
    masterGlobal: 105,
    saidaMono: false,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedStudioState>;
    if (Array.isArray(parsed.presets) && parsed.presets.length === 3) {
      return {
        slot: parsed.slot === 1 || parsed.slot === 2 ? parsed.slot : 0,
        presets: [
          { ...defaults.presets[0], ...parsed.presets[0] },
          { ...defaults.presets[1], ...parsed.presets[1] },
          { ...defaults.presets[2], ...parsed.presets[2] },
        ],
        orion: parsed.orion
          ? {
              ...defaults.orion,
              ...parsed.orion,
              footswitches: {
                ...defaults.orion.footswitches,
                ...(parsed.orion.footswitches || {}),
              },
            }
          : defaults.orion,
        masterGlobal:
          typeof parsed.masterGlobal === 'number'
            ? clampInt(parsed.masterGlobal, 0, 127)
            : defaults.masterGlobal,
        saidaMono: Boolean(parsed.saidaMono),
      };
    }
  } catch {
    // ignore corrupted localStorage
  }
  return defaults;
}

const ZERO_METERS: EngineMeters = {
  inPeak: 0,
  outL: 0,
  outR: 0,
  inClip: false,
  outClip: false,
};

export default function App() {
  const [studio, setStudio] = useState<SavedStudioState>(() => createInitialState());
  const [undoStack, setUndoStack] = useState<SavedStudioState[]>([]);
  const [saveStatus, setSaveStatus] = useState('');
  const [irSlots, setIrSlots] = useState<CustomIrSlot[]>(() => buildFactoryIrSlots());

  const [activeTab, setActiveTab] = useState<AppTab>('studio');
  const [selectedSituationId, setSelectedSituationId] = useState<string>('sit-01');
  const [locale, setLocale] = useState<Locale>(() => loadSavedLocale());
  const t = TRANSLATIONS[locale];
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('orion_onboarding_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const handleDismissOnboarding = useCallback(() => {
    setOnboardingDismissed(true);
    try {
      localStorage.setItem('orion_onboarding_dismissed', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleChangeLocale = useCallback((next: Locale) => {
    setLocale(next);
    saveLocale(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const [stageOpen, setStageOpen] = useState(false);
  const [tunerOpen, setTunerOpen] = useState(false);
  const [footswitchOpen, setFootswitchOpen] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [liveInput, setLiveInput] = useState(false);
  const [audioInputs, setAudioInputs] = useState<{ deviceId: string; label: string }[]>([]);
  const [selectedAudioInputId, setSelectedAudioInputId] = useState('');
  const [liveInputError, setLiveInputError] = useState('');
  const [meters, setMeters] = useState<EngineMeters>(ZERO_METERS);
  const [latencyHint, setLatencyHint] = useState<AudioLatencyHint>(() => {
    try {
      const saved = localStorage.getItem('orion_audio_latency_hint');
      if (
        saved === 'ultra-low' ||
        saved === 'interactive' ||
        saved === 'balanced' ||
        saved === 'playback'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'ultra-low';
  });
  const [audioDiagnostics, setAudioDiagnostics] = useState<AudioDiagnostics>(() =>
    dspEngine.getAudioDiagnostics()
  );
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputDevice[]>([]);
  const [selectedAudioOutputId, setSelectedAudioOutputId] = useState<string>(() => {
    try {
      return localStorage.getItem('orion_audio_output_id') || '';
    } catch {
      return '';
    }
  });
  const [sinkSelectionSupported, setSinkSelectionSupported] = useState<boolean>(() =>
    dspEngine.supportsSinkSelection()
  );
  const [roundTripBusy, setRoundTripBusy] = useState(false);
  const [roundTripProbe, setRoundTripProbe] = useState<RoundTripProbeResult | null>(null);

  // Web MIDI SysEx state
  const midiSupported =
    typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  const [midiConnected, setMidiConnected] = useState(false);
  const [midiDeviceName, setMidiDeviceName] = useState('');
  const [midiError, setMidiError] = useState('');
  const [readOnlyLock, setReadOnlyLock] = useState(false);
  const [pedalHeader, setPedalHeader] = useState<Cb2Header | null>(null);
  const [pedalMeter, setPedalMeter] = useState<Cb2Meter | null>(null);
  const [pedalIdentity, setPedalIdentity] = useState<string>('');
  const [midiLogs, setMidiLogs] = useState<MidiLogEntry[]>([]);
  const [midiInputs, setMidiInputs] = useState<{ id: string; name: string }[]>([]);
  const [midiOutputs, setMidiOutputs] = useState<{ id: string; name: string }[]>([]);
  const [selectedInId, setSelectedInId] = useState('');
  const [selectedOutId, setSelectedOutId] = useState('');
  const [mem4Base, setMem4Base] = useState<number>(ESTADO.base);
  const [flashBackup, setFlashBackup] = useState<FlashBackupState>({
    active: false,
    kind: null,
    phase: '',
    bytesDone: 0,
    bytesTotal: 0,
    error: '',
    probeReport: null,
    lastBackup: null,
  });
  const [pedalBankBusy, setPedalBankBusy] = useState(false);
  const [pedalBankMsg, setPedalBankMsg] = useState('');
  const [lastPedalBank, setLastPedalBank] = useState<{
    bytes48: Uint8Array;
    presets: [Cb2Preset, Cb2Preset, Cb2Preset];
  } | null>(null);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo20 | null>(null);
  const [usbLoopback, setUsbLoopback] = useState<boolean | null>(null);
  const [usbLoopbackBusy, setUsbLoopbackBusy] = useState(false);
  const [irFlashReport, setIrFlashReport] = useState<IrFlashInspectionReport | null>(null);
  const [irFlashBinaryReport, setIrFlashBinaryReport] =
    useState<IrFlashBinaryValidationReport | null>(null);
  const [irFlashBusy, setIrFlashBusy] = useState(false);
  const [irWriteStatus, setIrWriteStatus] = useState<{
    slot: number;
    ok: boolean;
    message: string;
  } | null>(null);
  const [lastIrSlotBackup, setLastIrSlotBackup] = useState<{
    slot: number;
    crc16Hex: string;
    savedAt: string;
  } | null>(null);

  const midiAccessRef = useRef<MIDIAccess | null>(null);
  const midiInputRef = useRef<MIDIInput | null>(null);
  const midiOutputRef = useRef<MIDIOutput | null>(null);
  const prevLiveMem5Ref = useRef<{ slot: number; bytes: Uint8Array } | null>(null);
  const midiWaiterRef = useRef<{
    mem: number;
    addr: number;
    len: number;
    resolve: (data: number[]) => void;
    reject: (err: Error) => void;
  } | null>(null);
  const midiAckWaiterRef = useRef<{
    resolve: (status: number | null) => void;
  } | null>(null);
  const backupAbortRef = useRef(false);
  const irFlashBytesRef = useRef<Uint8Array | null>(null);
  const lastIrSlotBackupRef = useRef<{
    slot: number;
    sectorBytes: Uint8Array;
    crc16Hex: string;
    savedAt: string;
  } | null>(null);
  const logSeqRef = useRef(1);
  const tapTimesRef = useRef<number[]>([]);
  const selectedAudioInputIdRef = useRef('');
  const activeAudioDeviceIdRef = useRef('');
  const isPlayingRef = useRef(false);
  const liveDeniedRef = useRef(false);
  const liveStartingRef = useRef(false);
  const audioPermissionProbedRef = useRef(false);
  const midiConnectedRef = useRef(false);
  const midiIdentityVerifiedRef = useRef(false);
  const midiVerifyTimerRef = useRef<number | null>(null);
  const midiRetryIdTimerRef = useRef<number | null>(null);
  const verifiedMidiBaseNameRef = useRef('');
  const midiGestureTriedRef = useRef(false);
  const midiDeniedRef = useRef(false);
  const manualDisconnectRef = useRef(false);
  const readOnlyLockRef = useRef(readOnlyLock);
  const pedalBankBusyRef = useRef(pedalBankBusy);
  const syncCuvaveAudioRef = useRef<((requestPerm?: boolean) => Promise<void>) | null>(null);

  readOnlyLockRef.current = readOnlyLock;
  pedalBankBusyRef.current = pedalBankBusy;

  const activePreset = useMemo(() => studio.presets[studio.slot], [studio.presets, studio.slot]);

  const appendMidiLog = useCallback(
    (dir: MidiLogEntry['dir'], summary: string, hex?: string) => {
      const time = new Date().toLocaleTimeString('pt-BR', { hour12: false });
      const id = logSeqRef.current++;
      setMidiLogs((prev) => [{ id, time, dir, summary, hex }, ...prev].slice(0, 120));
    },
    []
  );

  // Persist changes locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(studio));
    } catch {
      // ignore storage quota errors
    }
  }, [studio]);

  const audioChainRef = useRef({
    activePreset,
    orion: studio.orion,
    masterGlobal: studio.masterGlobal,
    saidaMono: studio.saidaMono,
    irSlots,
  });

  // Sync audio DSP graph whenever active parameters change
  useEffect(() => {
    audioChainRef.current = {
      activePreset,
      orion: studio.orion,
      masterGlobal: studio.masterGlobal,
      saidaMono: studio.saidaMono,
      irSlots,
    };
    dspEngine.update(activePreset, studio.orion, studio.masterGlobal, studio.saidaMono, irSlots);
  }, [activePreset, studio.orion, studio.masterGlobal, studio.saidaMono, irSlots]);

  // Poll meters at ~15 fps only while audio is active (and refresh latency diagnostics every ~530ms)
  useEffect(() => {
    if (!isPlaying) {
      setMeters(ZERO_METERS);
      return;
    }
    let tick = 0;
    setAudioDiagnostics(dspEngine.getAudioDiagnostics());
    const id = window.setInterval(() => {
      setMeters(dspEngine.readMeters());
      tick += 1;
      if (tick % 8 === 0) {
        setAudioDiagnostics(dspEngine.getAudioDiagnostics());
      }
    }, 66);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  // Global Escape key closes modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStageOpen(false);
        setTunerOpen(false);
        setFootswitchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const pushUndoSnapshot = useCallback((snapshot: SavedStudioState) => {
    setUndoStack((prev) => [snapshot, ...prev].slice(0, 25));
  }, []);

  const updateStudioWithUndo = useCallback(
    (updater: (prev: SavedStudioState) => SavedStudioState) => {
      setStudio((prev) => {
        pushUndoSnapshot(prev);
        return updater(prev);
      });
    },
    [pushUndoSnapshot]
  );

  const handleChangePreset = useCallback(
    (updater: (prev: Cb2Preset) => Cb2Preset) => {
      updateStudioWithUndo((prev) => {
        const nextPresets: [Cb2Preset, Cb2Preset, Cb2Preset] = [
          prev.presets[0],
          prev.presets[1],
          prev.presets[2],
        ];
        nextPresets[prev.slot] = updater(prev.presets[prev.slot]);
        return { ...prev, presets: nextPresets };
      });
    },
    [updateStudioWithUndo]
  );

  const handleChangeOrion = useCallback(
    (updater: (prev: OrionExtension) => OrionExtension) => {
      updateStudioWithUndo((prev) => ({
        ...prev,
        orion: updater(prev.orion),
      }));
    },
    [updateStudioWithUndo]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const [latest, ...rest] = prev;
      setStudio(latest);
      return rest;
    });
  }, []);

  const handleSave = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(studio));
      setSaveStatus('Salvo');
      window.setTimeout(() => setSaveStatus(''), 1800);
    } catch {
      setSaveStatus('Erro ao salvar');
      window.setTimeout(() => setSaveStatus(''), 2200);
    }
  }, [studio]);

  const stopLiveAudio = useCallback((reasonMsg: string) => {
    dspEngine.stop();
    isPlayingRef.current = false;
    activeAudioDeviceIdRef.current = '';
    selectedAudioInputIdRef.current = '';
    setSelectedAudioInputId('');
    setLiveInput(false);
    setIsPlaying(false);
    setLiveInputError(reasonMsg);
  }, []);

  const startLiveWithCuvaveDevice = useCallback(
    async (deviceId: string) => {
      if (!deviceId || liveStartingRef.current || manualDisconnectRef.current) return;
      liveStartingRef.current = true;
      setLiveInputError('');
      try {
        const snap = audioChainRef.current;
        await dspEngine.startLiveInput(
          snap.activePreset,
          snap.orion,
          snap.masterGlobal,
          snap.saidaMono,
          snap.irSlots,
          deviceId,
          () => {
            isPlayingRef.current = false;
            activeAudioDeviceIdRef.current = '';
            selectedAudioInputIdRef.current = '';
            setSelectedAudioInputId('');
            setAudioInputs([]);
            setLiveInput(false);
            setIsPlaying(false);
            setLiveInputError(
              'Conexão de áudio com a Cuvave perdida. Aguardando reconexão do pedal via USB (outras entradas bloqueadas).'
            );
          }
        );
        if (manualDisconnectRef.current) {
          dspEngine.stop();
          return;
        }
        liveDeniedRef.current = false;
        isPlayingRef.current = true;
        activeAudioDeviceIdRef.current = deviceId;
        selectedAudioInputIdRef.current = deviceId;
        setSelectedAudioInputId(deviceId);
        setLiveInput(true);
        setIsPlaying(true);
        setAudioDiagnostics(dspEngine.getAudioDiagnostics());
      } catch (err) {
        const denied = err instanceof Error && /denied|NotAllowed/i.test(err.name + err.message);
        if (denied) liveDeniedRef.current = true;
        const msg = denied
          ? 'Permissão de áudio negada no navegador. Libere o acesso na barra de endereço para detectar a Cuvave.'
          : 'Não foi possível abrir a entrada de áudio da Cuvave / Cube Baby. Confira o cabo USB.';
        dspEngine.stop();
        isPlayingRef.current = false;
        activeAudioDeviceIdRef.current = '';
        setLiveInput(false);
        setIsPlaying(false);
        setLiveInputError(msg);
      } finally {
        liveStartingRef.current = false;
      }
    },
    []
  );

  const syncCuvaveAudioInput = useCallback(
    async (requestPermissionIfHidden = false) => {
      if (manualDisconnectRef.current) return;
      try {
        let all = await dspEngine.listAudioInputs();
        const labelsHidden = all.length > 0 && all.every((d) => !d.label);

        if (labelsHidden && requestPermissionIfHidden && !liveDeniedRef.current) {
          audioPermissionProbedRef.current = true;
          try {
            await dspEngine.probeAudioPermission();
            all = await dspEngine.listAudioInputs();
          } catch (err) {
            const denied = err instanceof Error && /denied|NotAllowed/i.test(err.name + err.message);
            if (denied) {
              liveDeniedRef.current = true;
              stopLiveAudio(
                'Permissão de áudio negada no navegador. Libere o acesso para detectar a entrada USB da Cuvave.'
              );
              return;
            }
          }
        }

        const stillHidden = all.length > 0 && all.every((d) => !d.label);
        if (stillHidden) {
          setAudioInputs([]);
          if (isPlayingRef.current) {
            stopLiveAudio(
              'Clique em "Verificar Cuvave" e autorize o navegador para localizar a entrada USB da Cuvave.'
            );
          } else {
            setLiveInputError(
              'Autorize o navegador (clique na tela ou em "Verificar Cuvave") para localizar somente a entrada USB da Cuvave.'
            );
          }
          return;
        }

        const cuvaveList = all.filter((d) =>
          isCuvaveAudioInput(d, verifiedMidiBaseNameRef.current)
        );
        setAudioInputs(cuvaveList);

        if (cuvaveList.length === 0) {
          const wasConnected = isPlayingRef.current || Boolean(activeAudioDeviceIdRef.current);
          stopLiveAudio(
            wasConnected
              ? 'Conexão de áudio com a Cuvave perdida. Aguardando reconexão do pedal via USB (outras entradas bloqueadas).'
              : 'Cuvave / Cube Baby não detectada na entrada de áudio USB. Conecte a pedaleira (o app não conecta em microfone ou outras entradas).'
          );
          return;
        }

        const currentId = selectedAudioInputIdRef.current;
        const targetId = cuvaveList.some((d) => d.deviceId === currentId)
          ? currentId
          : cuvaveList[0].deviceId;

        selectedAudioInputIdRef.current = targetId;
        setSelectedAudioInputId(targetId);

        if (!isPlayingRef.current || activeAudioDeviceIdRef.current !== targetId) {
          await startLiveWithCuvaveDevice(targetId);
        }
      } catch {
        stopLiveAudio('Erro ao verificar a entrada de áudio USB da Cuvave.');
      }
    },
    [startLiveWithCuvaveDevice, stopLiveAudio]
  );

  syncCuvaveAudioRef.current = syncCuvaveAudioInput;

  useEffect(() => {
    void syncCuvaveAudioInput(true);
    const refreshOutputs = () => {
      void dspEngine.listAudioOutputs().then((outs) => {
        setAudioOutputs(outs);
        setSinkSelectionSupported(dspEngine.supportsSinkSelection());
      });
    };
    refreshOutputs();
    try {
      const savedOut = localStorage.getItem('orion_audio_output_id') || '';
      if (savedOut) {
        void dspEngine.setOutputSinkId(savedOut);
      }
    } catch {
      // ignore storage errors
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) return;
    const onDevChange = () => {
      refreshOutputs();
      if (!manualDisconnectRef.current) {
        void syncCuvaveAudioInput(false);
      }
    };
    navigator.mediaDevices.addEventListener('devicechange', onDevChange);
    return () => navigator.mediaDevices.removeEventListener('devicechange', onDevChange);
  }, [syncCuvaveAudioInput]);

  // Acorda AudioContext ou tenta detectar a Cuvave no primeiro clique/tecla (nunca conecta em outra entrada)
  useEffect(() => {
    const onGesture = () => {
      if (manualDisconnectRef.current) return;
      if (isPlayingRef.current) {
        void dspEngine.resumeIfNeeded();
      } else if (!liveDeniedRef.current && !liveStartingRef.current) {
        const shouldProbe = !audioPermissionProbedRef.current;
        if (shouldProbe || selectedAudioInputIdRef.current) {
          void syncCuvaveAudioInput(shouldProbe);
        }
      }
    };
    window.addEventListener('pointerdown', onGesture);
    window.addEventListener('keydown', onGesture);
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, [syncCuvaveAudioInput]);

  const handleSelectAudioInput = useCallback(
    async (deviceId: string) => {
      manualDisconnectRef.current = false;
      liveDeniedRef.current = false;
      if (!deviceId) {
        await syncCuvaveAudioInput(true);
        return;
      }
      const all = await dspEngine.listAudioInputs();
      const chosen = all.find((d) => d.deviceId === deviceId);
      if (!chosen || !isCuvaveAudioInput(chosen, verifiedMidiBaseNameRef.current)) {
        stopLiveAudio('Apenas entradas de áudio da Cuvave / Cube Baby são permitidas.');
        return;
      }
      selectedAudioInputIdRef.current = deviceId;
      setSelectedAudioInputId(deviceId);
      await startLiveWithCuvaveDevice(deviceId);
    },
    [syncCuvaveAudioInput, startLiveWithCuvaveDevice, stopLiveAudio]
  );

  useEffect(() => {
    let cancelled = false;
    void dspEngine.setLatencyHint(latencyHint).then(() => {
      if (!cancelled) setAudioDiagnostics(dspEngine.getAudioDiagnostics());
    });
    return () => {
      cancelled = true;
    };
  }, [latencyHint]);

  useEffect(() => {
    let cancelled = false;
    void loadCustomIrSlots().then((savedSlots) => {
      if (cancelled || savedSlots.length === 0) return;
      setIrSlots((prev) => {
        const bySlot = new Map(savedSlots.map((s) => [s.slot, s]));
        return prev.map((item) => bySlot.get(item.slot) ?? item);
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUpdateIrSlot = useCallback((slotObj: CustomIrSlot) => {
    setIrSlots((prev) => prev.map((item) => (item.slot === slotObj.slot ? slotObj : item)));
    if (slotObj.isCustomWav) {
      void saveCustomIrSlot(slotObj);
    }
  }, []);

  const handleResetIrSlot = useCallback((slotNum: number) => {
    const factory = buildFactoryIrSlots().find((item) => item.slot === slotNum);
    if (!factory) return;
    setIrSlots((prev) => prev.map((item) => (item.slot === slotNum ? factory : item)));
    void deleteCustomIrSlot(slotNum);
  }, []);

  const handleChangeLatencyHint = useCallback((nextHint: AudioLatencyHint) => {
    setLatencyHint(nextHint);
    try {
      localStorage.setItem('orion_audio_latency_hint', nextHint);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSelectAudioOutput = useCallback(async (deviceId: string) => {
    setSelectedAudioOutputId(deviceId);
    try {
      if (deviceId) {
        localStorage.setItem('orion_audio_output_id', deviceId);
      } else {
        localStorage.removeItem('orion_audio_output_id');
      }
    } catch {
      // ignore storage errors
    }
    await dspEngine.setOutputSinkId(deviceId);
    setSinkSelectionSupported(dspEngine.supportsSinkSelection());
    setAudioDiagnostics(dspEngine.getAudioDiagnostics());
  }, []);

  const handleMeasureRoundTripLatency = useCallback(async () => {
    if (roundTripBusy) return;
    setRoundTripBusy(true);
    setRoundTripProbe(null);
    try {
      const res = await dspEngine.measureRoundTripLatency();
      setRoundTripProbe(res);
    } finally {
      setRoundTripBusy(false);
    }
  }, [roundTripBusy]);

  const handleTapTempo = useCallback(() => {
    const now = performance.now();
    const list = tapTimesRef.current;
    if (list.length > 0 && now - list[list.length - 1] > 2000) {
      list.length = 0;
    }
    list.push(now);
    if (list.length >= 2) {
      const recent = list.slice(-5);
      let sum = 0;
      for (let i = 1; i < recent.length; i++) {
        sum += recent[i] - recent[i - 1];
      }
      const avgMs = sum / (recent.length - 1);
      const bpm = clampInt(60000 / Math.max(250, avgMs), 40, 240);
      handleChangePreset((p) => ({
        ...p,
        dlyBpm: bpm,
        dlyFlags: p.dlyFlags | 2,
      }));
    }
  }, [handleChangePreset]);

  const handleToggleBlockBit = useCallback(
    (bit: number) => {
      handleChangePreset((p) => toggleCb2CoreBlock(p, bit as CoreBlockId));
    },
    [handleChangePreset]
  );

  const handleSimulateFootswitchAction = useCallback(
    (action: FootswitchAction) => {
      if (action === 'preset_a') {
        updateStudioWithUndo((p) => ({ ...p, slot: 0 }));
      } else if (action === 'preset_b') {
        updateStudioWithUndo((p) => ({ ...p, slot: 1 }));
      } else if (action === 'preset_c') {
        updateStudioWithUndo((p) => ({ ...p, slot: 2 }));
      } else if (action === 'toggle_boost') {
        handleChangeOrion((o) => ({ ...o, boostOn: !o.boostOn }));
      } else if (action === 'toggle_prefx') {
        handleChangeOrion((o) => ({ ...o, gateOn: !o.gateOn, compOn: !o.compOn }));
      } else if (action === 'toggle_drive') {
        handleChangeOrion((o) => ({ ...o, driveOn: !o.driveOn }));
      } else if (action === 'toggle_amp') {
        handleToggleBlockBit(0);
      } else if (action === 'toggle_cab') {
        handleToggleBlockBit(1);
      } else if (action === 'toggle_mod') {
        handleToggleBlockBit(2);
      } else if (action === 'toggle_delay') {
        handleToggleBlockBit(3);
      } else if (action === 'toggle_reverb') {
        handleToggleBlockBit(4);
      } else if (action === 'tap_tempo') {
        handleTapTempo();
      } else if (action === 'tuner') {
        setFootswitchOpen(false);
        setTunerOpen(true);
      } else if (action === 'toggle_live_preset') {
        // Modo LIVE separado removido: a edição dos presets A/B/C já carrega ao vivo no pedal via mem 5.
      } else if (action === 'reverb_hold') {
        handleChangePreset((p) => ({
          ...p,
          ativos: p.ativos | 16,
          revDecay: Math.min(100, Math.max(85, p.revDecay)),
        }));
      }
    },
    [
      updateStudioWithUndo,
      handleChangeOrion,
      handleToggleBlockBit,
      handleTapTempo,
      handleChangePreset,
    ]
  );

  const disconnectMidiPorts = useCallback((errorReason?: string) => {
    if (midiVerifyTimerRef.current !== null) {
      window.clearTimeout(midiVerifyTimerRef.current);
      midiVerifyTimerRef.current = null;
    }
    if (midiRetryIdTimerRef.current !== null) {
      window.clearTimeout(midiRetryIdTimerRef.current);
      midiRetryIdTimerRef.current = null;
    }
    if (midiInputRef.current) {
      midiInputRef.current.onmidimessage = null;
    }
    midiInputRef.current = null;
    midiOutputRef.current = null;
    midiConnectedRef.current = false;
    midiIdentityVerifiedRef.current = false;
    verifiedMidiBaseNameRef.current = '';
    setMidiConnected(false);
    setMidiDeviceName('');
    setSelectedInId('');
    setSelectedOutId('');
    setPedalIdentity('');
    setDeviceInfo(null);
    setUsbLoopback(null);
    setLastPedalBank(null);
    if (errorReason) {
      setMidiError(errorReason);
      appendMidiLog('ERR', errorReason);
    }
  }, [appendMidiLog]);

  // Incoming Web MIDI message decoder
  const handleMidiMessage = useCallback(
    (ev: MIDIMessageEvent) => {
      if (!ev.data) return;
      const bytes = Array.from(ev.data);
      const parsed = parseSysEx(bytes);
      if (!parsed) {
        appendMidiLog('RX', 'Mensagem não-SysEx ou checksum inválido', formatHex(bytes));
        return;
      }

      if (parsed.type === 0x11) {
        if (parsed.content.length === 0) {
          disconnectMidiPorts(
            'Eco loopback detectado (0x11 voltou vazio). Conexão encerrada — apenas a Cuvave / Cube Baby é aceita.'
          );
          return;
        }
        const ascii = parsed.content
          .map((c) => (c >= 32 && c <= 126 ? String.fromCharCode(c) : '.'))
          .join('');
        if (!isCuvaveIdentityResponse(ascii)) {
          disconnectMidiPorts(
            `Dispositivo MIDI incompatível ("${ascii.trim()}"). O app aceita apenas a Cuvave / Cube Baby.`
          );
          return;
        }
        midiIdentityVerifiedRef.current = true;
        if (midiVerifyTimerRef.current !== null) {
          window.clearTimeout(midiVerifyTimerRef.current);
          midiVerifyTimerRef.current = null;
        }
        if (midiRetryIdTimerRef.current !== null) {
          window.clearTimeout(midiRetryIdTimerRef.current);
          midiRetryIdTimerRef.current = null;
        }
        const portName = midiOutputRef.current?.name || '';
        const baseName = extractMidiBaseName(portName);
        if (baseName) {
          verifiedMidiBaseNameRef.current = baseName;
          void syncCuvaveAudioRef.current?.(false);
        }
        setPedalIdentity(`${ascii} (${formatHex(parsed.content)})`);
        appendMidiLog('RX', `Identidade 0x11 confirmada: ${ascii}`, formatHex(bytes));
        return;
      }

      if (parsed.type === 0x23 && parsed.content.length >= 8) {
        const rMem = parsed.content[0] & 0xff;
        const rAddr =
          (parsed.content[1] |
            (parsed.content[2] << 8) |
            (parsed.content[3] << 16) |
            (parsed.content[4] << 24)) >>>
          0;
        const waiter = midiWaiterRef.current;
        if (waiter && waiter.mem === rMem && waiter.addr === rAddr) {
          midiWaiterRef.current = null;
          waiter.resolve(parsed.content.slice(8, 8 + waiter.len));
          return;
        }
        // Resposta de leitura manual (fora de lote sequencial)
        const payload = parsed.content.slice(8);
        if (
          payload.length >= CB2_CTRL.headerLen &&
          payload[0] === 0x43 &&
          payload[1] === 0x42 &&
          payload[2] === 0x50 &&
          payload[3] === 0x32
        ) {
          const hdr = decodeCb2Header(payload);
          setPedalHeader(hdr);
          appendMidiLog(
            'RX',
            `Header CBP2 recebido (corte=${hdr.corte}, N0=${hdr.cpuN0Us}µs, N1=${hdr.cpuN1Us}µs)`,
            formatHex(payload)
          );
          return;
        }
        if (payload.length === CB2_CTRL.meterLen) {
          const mtr = decodeCb2Meter(payload);
          if (mtr) setPedalMeter(mtr);
          appendMidiLog(
            'RX',
            `Meter 0x80BF30 (ADC=${Math.round((mtr?.inPeak ?? 0) * 255)}, N0=${mtr?.cpuN0Us}µs, N1=${mtr?.cpuN1Us}µs)`,
            formatHex(payload)
          );
          return;
        }
        if (
          payload.length >= 16 &&
          payload[0] === 0x31 &&
          payload[1] === 0x30 &&
          payload[2] === 0x56 &&
          payload[3] === 0x4d
        ) {
          const mv = decodeMasterCtrl(payload);
          appendMidiLog('RX', `Master MV01 = ${mv.valor}/127`, formatHex(payload));
          return;
        }
        if (rMem === 0 && rAddr === DEVICE_INFO_ADDR && payload.length >= 20) {
          const info = decodeDeviceInfo20(payload);
          if (info) {
            setDeviceInfo(info);
            const profile = getHardwareProfile(info.chipId);
            if (profile.status !== 'verified') {
              setReadOnlyLock(true);
              setPedalBankMsg(
                `Variante ${profile.name} (${formatChipIdHex(info.chipId)}) ainda não verificada — modo somente-leitura ativado por segurança.`
              );
              appendMidiLog(
                'INFO',
                `Trava automática ativada: ${profile.name} (${formatChipIdHex(info.chipId)}) aguardando verificação [HARDWARE]`
              );
            }
            appendMidiLog(
              'RX',
              `Info Modelo 0x2100: ${info.chipName} (${formatChipIdHex(info.chipId)}) · Status: ${profile.status} · IR Base 0x${info.irBase.toString(16).toUpperCase()} · Bloco ${info.blockSize} B`,
              formatHex(payload)
            );
            return;
          }
        }
        if (rMem === 0 && rAddr === USB_LOOPBACK_ADDR && payload.length >= 1) {
          const on = payload[0] !== 0;
          setUsbLoopback(on);
          appendMidiLog('RX', `USB Loopback (0x3000) = ${on ? 'LIGADO (1)' : 'DESLIGADO (0)'}`, formatHex(payload));
          return;
        }
        if (rMem === 5 && rAddr === 0 && payload.length >= 48) {
          try {
            const decoded = decodeFactory16Bank(payload.slice(0, 48));
            setStudio((prev) => ({
              ...prev,
              presets: decoded,
            }));
            setLastPedalBank({
              bytes48: encodeFactory16Bank(decoded),
              presets: decoded,
            });
            const summary = decoded
              .map((p, idx) => `${'ABC'[idx]}: ${AMP_MODELS[p.ampType]?.name ?? `Amp ${p.ampType}`}`)
              .join(' · ');
            appendMidiLog(
              'RX',
              `3 presets do pedal lidos automaticamente (mem 5): ${summary}`,
              formatHex(payload)
            );
            setPedalBankMsg(`Presets do pedal carregados automaticamente (A/B/C): ${summary}`);
          } catch (err) {
            appendMidiLog('ERR', err instanceof Error ? err.message : 'Erro ao decodificar mem 5');
          }
          return;
        }
        if (payload.length === 64) {
          const p = decodeCb2Preset(payload);
          appendMidiLog('RX', `Preset CB2 64 B decodificado: "${p.nome}"`, formatHex(payload));
          return;
        }
        appendMidiLog('RX', `Leitura 0x23 (${payload.length} B)`, formatHex(payload));
        return;
      }

      if (parsed.type === 0x00) {
        const st = parsed.content[0] ?? 0;
        const ackWaiter = midiAckWaiterRef.current;
        if (ackWaiter) {
          midiAckWaiterRef.current = null;
          ackWaiter.resolve(st);
        }
        appendMidiLog(
          st === 0 ? 'RX' : 'ERR',
          st === 0 ? 'ACK 0x00 (Comando aceito pelo pedal)' : `ACK 0x00 com erro (${st})`,
          formatHex(bytes)
        );
        return;
      }

      if (parsed.type === 0x12) {
        appendMidiLog('RX', `Status 0x12: ${formatHex(parsed.content)}`, formatHex(bytes));
        return;
      }

      appendMidiLog(
        'RX',
        `SysEx tipo 0x${parsed.type.toString(16).toUpperCase()} (${parsed.content.length} B)`,
        formatHex(bytes)
      );
    },
    [appendMidiLog, disconnectMidiPorts]
  );

  const bindMidiPorts = useCallback(
    (inPort: MIDIInput | null, outPort: MIDIOutput | null) => {
      if (midiVerifyTimerRef.current !== null) {
        window.clearTimeout(midiVerifyTimerRef.current);
        midiVerifyTimerRef.current = null;
      }
      if (midiRetryIdTimerRef.current !== null) {
        window.clearTimeout(midiRetryIdTimerRef.current);
        midiRetryIdTimerRef.current = null;
      }
      if (midiInputRef.current && midiInputRef.current !== inPort) {
        midiInputRef.current.onmidimessage = null;
      }
      if (!inPort || !outPort) {
        disconnectMidiPorts();
        return;
      }
      inPort.onmidimessage = handleMidiMessage;
      midiInputRef.current = inPort;
      midiOutputRef.current = outPort;
      midiConnectedRef.current = true;
      midiIdentityVerifiedRef.current = false;
      setSelectedInId(inPort.id);
      setSelectedOutId(outPort.id);
      setMidiDeviceName(outPort.name || 'Cuvave / Cube Baby');
      setPedalIdentity('');
      setDeviceInfo(null);
      setUsbLoopback(null);
      setMem4Base(ESTADO.base);
      setMidiConnected(true);
      appendMidiLog('INFO', `Conectado: IN="${inPort.name}" · OUT="${outPort.name}"`);

      const idReq = identityRequest();
      outPort.send(idReq);
      appendMidiLog('TX', '0x11 Identidade SINCO (verificação Cuvave)', formatHex(idReq));

      // Reenvia 0x11 uma vez se nao responder rapido e desconecta se nao for Cuvave / Cube Baby
      midiRetryIdTimerRef.current = window.setTimeout(() => {
        if (midiOutputRef.current === outPort && !midiIdentityVerifiedRef.current) {
          outPort.send(identityRequest());
        }
      }, 650);

      midiVerifyTimerRef.current = window.setTimeout(() => {
        if (midiOutputRef.current === outPort && !midiIdentityVerifiedRef.current) {
          disconnectMidiPorts(
            `Porta "${outPort.name}" não respondeu como Cuvave / Cube Baby (0x11). Conexão encerrada.`
          );
        }
      }, 2400);

      window.setTimeout(() => {
        if (midiOutputRef.current !== outPort) return;
        const infoReq = deviceInfoReadRequest();
        outPort.send(infoReq);
        appendMidiLog('TX', '0x23 Info Modelo (mem 0 @0x2100)', formatHex(infoReq));
      }, 90);

      window.setTimeout(() => {
        if (midiOutputRef.current !== outPort) return;
        const lbReq = usbLoopbackReadRequest();
        outPort.send(lbReq);
        appendMidiLog('TX', '0x23 Ler USB Loopback (mem 0 @0x3000)', formatHex(lbReq));
      }, 180);

      window.setTimeout(() => {
        if (midiOutputRef.current !== outPort) return;
        const bankReq = presetBankReadMem5Request();
        outPort.send(bankReq);
        appendMidiLog('TX', '0x23 Ler 3 Presets do Pedal (mem 5 @0 auto)', formatHex(bankReq));
      }, 280);
    },
    [handleMidiMessage, appendMidiLog, disconnectMidiPorts]
  );

  const syncPortsFromAccess = useCallback(
    (access: MIDIAccess, silentIfNoPort: boolean) => {
      const outputs = Array.from(access.outputs.values()).filter(
        (p) => p.state === 'connected' && isCuvaveMidiPortName(p.name || '')
      );
      const inputs = Array.from(access.inputs.values()).filter(
        (p) => p.state === 'connected' && isCuvaveMidiPortName(p.name || '')
      );

      setMidiInputs(inputs.map((p) => ({ id: p.id, name: p.name || p.id })));
      setMidiOutputs(outputs.map((p) => ({ id: p.id, name: p.name || p.id })));

      if (manualDisconnectRef.current) return;

      const activeIn = midiInputRef.current;
      const activeOut = midiOutputRef.current;
      const stillConnected =
        activeIn &&
        activeOut &&
        inputs.some((p) => p.id === activeIn.id) &&
        outputs.some((p) => p.id === activeOut.id);
      if (stillConnected) return;

      const outPort = outputs[0] || null;
      const inPort = inputs[0] || null;

      if (!outPort || !inPort) {
        const wasConnected = midiConnectedRef.current;
        disconnectMidiPorts();
        if (wasConnected) {
          const msg =
            'Conexão USB-MIDI com a Cuvave perdida. Aguardando reconexão do pedal (outras portas MIDI bloqueadas).';
          setMidiError(msg);
          appendMidiLog('INFO', msg);
        } else if (!silentIfNoPort) {
          const msg =
            'Pedal Cuvave / Cube Baby não encontrado via USB-MIDI. Conecte o cabo de dados e feche o CubeSuite (outras entradas MIDI não são aceitas).';
          setMidiError(msg);
          appendMidiLog('ERR', msg);
        }
        return;
      }

      setMidiError('');
      bindMidiPorts(inPort, outPort);
    },
    [bindMidiPorts, disconnectMidiPorts, appendMidiLog]
  );

  const connectMidiPorts = useCallback(
    async (silentIfNoPort = false, fromGesture = false) => {
      if (!silentIfNoPort) setMidiError('');
      if (!midiSupported) {
        if (!silentIfNoPort) {
          setMidiError('Web MIDI SysEx não suportado neste navegador. Use Chrome ou Edge.');
        }
        return;
      }
      try {
        const access = await navigator.requestMIDIAccess({ sysex: true });
        midiDeniedRef.current = false;
        midiAccessRef.current = access;
        access.onstatechange = () => syncPortsFromAccess(access, true);
        syncPortsFromAccess(access, silentIfNoPort);
      } catch (err) {
        const denied = err instanceof Error && /denied|NotAllowed|Security/i.test(err.name + err.message);
        if (denied && (fromGesture || !silentIfNoPort)) {
          midiDeniedRef.current = true;
        }
        if (!silentIfNoPort) {
          const msg = err instanceof Error ? err.message : 'Permissão Web MIDI negada.';
          setMidiError(msg);
          midiConnectedRef.current = false;
          setMidiConnected(false);
          appendMidiLog('ERR', `Falha ao abrir Web MIDI: ${msg}`);
        }
      }
    },
    [midiSupported, syncPortsFromAccess, appendMidiLog]
  );

  const handleConnectMidi = useCallback(() => {
    manualDisconnectRef.current = false;
    midiDeniedRef.current = false;
    liveDeniedRef.current = false;
    void syncCuvaveAudioInput(true);
    return connectMidiPorts(false, true);
  }, [connectMidiPorts, syncCuvaveAudioInput]);

  const handleDisconnectPedal = useCallback(() => {
    manualDisconnectRef.current = true;
    backupAbortRef.current = true;
    if (midiWaiterRef.current) {
      midiWaiterRef.current.reject(new Error('Pedal desconectado manualmente.'));
      midiWaiterRef.current = null;
    }
    disconnectMidiPorts();
    setMidiError('');
    appendMidiLog('INFO', 'Pedal desconectado manualmente pelo usuário.');
    stopLiveAudio('Pedal desconectado manualmente. Clique em "Conectar Pedal" para reconectar.');
  }, [disconnectMidiPorts, appendMidiLog, stopLiveAudio]);

  // Auto-conecta e le o pedal automaticamente ao abrir a pagina e, se o navegador exigir clique, na 1a interacao
  useEffect(() => {
    if (!midiSupported) return;
    void connectMidiPorts(true, false);

    const onMidiGesture = () => {
      if (
        !manualDisconnectRef.current &&
        !midiConnectedRef.current &&
        !midiGestureTriedRef.current &&
        !midiDeniedRef.current
      ) {
        midiGestureTriedRef.current = true;
        void connectMidiPorts(true, true);
      }
    };
    window.addEventListener('pointerdown', onMidiGesture);
    window.addEventListener('keydown', onMidiGesture);
    return () => {
      window.removeEventListener('pointerdown', onMidiGesture);
      window.removeEventListener('keydown', onMidiGesture);
    };
  }, [midiSupported, connectMidiPorts]);

  const handleSelectMidiPorts = useCallback(
    (inId: string, outId: string) => {
      manualDisconnectRef.current = false;
      setMidiError('');
      const access = midiAccessRef.current;
      if (!access) return;
      const inPort = access.inputs.get(inId) || null;
      const outPort = access.outputs.get(outId) || null;
      if (
        (inPort && !isCuvaveMidiPortName(inPort.name || '')) ||
        (outPort && !isCuvaveMidiPortName(outPort.name || ''))
      ) {
        disconnectMidiPorts('Apenas portas USB-MIDI da Cuvave / Cube Baby são permitidas.');
        return;
      }
      bindMidiPorts(inPort, outPort);
    },
    [bindMidiPorts, disconnectMidiPorts]
  );

  const handleSendSysEx = useCallback(
    (bytes: number[], label: string): boolean => {
      // Trava adicional contra opcode 0x21 (erase), 0x24 ou escritas fora das faixas autorizadas
      const parsed = parseSysEx(bytes);
      if (!parsed || parsed.type === 0x21 || parsed.type === 0x24) {
        appendMidiLog('ERR', `Bloqueado pela segurança: ${label}`);
        return false;
      }
      if (parsed.type === 0x22) {
        if (readOnlyLock) {
          appendMidiLog('ERR', `Escrita bloqueada (Trava Somente-Leitura ativa): ${label}`);
          return false;
        }
        const c = parsed.content;
        if (c.length < 9) {
          appendMidiLog('ERR', `Quadro 0x22 inválido: ${label}`);
          return false;
        }
        const wMem = c[0] & 0xff;
        const wAddr = (c[1] | (c[2] << 8) | (c[3] << 16) | (c[4] << 24)) >>> 0;
        const wLen = (c[5] | (c[6] << 8) | (c[7] << 16)) >>> 0;
        const allowMem4 =
          wMem === 4 &&
          ((wAddr + mem4Base) >>> 0) >= CB2_CTRL.base &&
          ((wAddr + mem4Base) >>> 0) + wLen <= MASTER_CTRL.addr + MASTER_CTRL.len;
        const allowLoopback = wMem === 0 && wAddr === USB_LOOPBACK_ADDR && wLen === 1;
        const allowMem5Save = wMem === 5 && wAddr === 0 && wLen === 48;
        const allowMem5Live =
          wMem === 5 &&
          (wAddr & MEM5_LIVE_FLAG) !== 0 &&
          wLen >= 1 &&
          wLen <= 16 &&
          (wAddr & 0x7fffffff) + wLen <= 48;
        if (!allowMem4 && !allowLoopback && !allowMem5Save && !allowMem5Live) {
          appendMidiLog(
            'ERR',
            `Escrita bloqueada fora da área segura (mem ${wMem} @0x${wAddr.toString(16)}, ${wLen} B): ${label}`
          );
          return false;
        }
      }
      const out = midiOutputRef.current;
      if (!out || !midiConnected) {
        appendMidiLog('INFO', `[Simulado offline — sem pedal conectado] ${label}`, formatHex(bytes));
        return false;
      }
      out.send(bytes);
      appendMidiLog('TX', label, formatHex(bytes));
      return true;
    },
    [midiConnected, readOnlyLock, mem4Base, appendMidiLog]
  );

  // Envia 1 quadro 0x23 (somente-leitura) e aguarda resposta exata, com ate 3 tentativas
  const requestReadChunk = useCallback(
    async (frameBytes: number[], mem: number, addr: number, len: number): Promise<number[]> => {
      const out = midiOutputRef.current;
      if (!out || !midiConnected) {
        throw new Error('Pedal desconectado. Clique em "Conectar Pedal" primeiro.');
      }
      for (let attempt = 0; attempt < 3; attempt++) {
        if (backupAbortRef.current) {
          throw new Error('Operação cancelada pelo usuário.');
        }
        try {
          const data = await new Promise<number[]>((resolve, reject) => {
            const timer = window.setTimeout(() => {
              if (midiWaiterRef.current?.addr === addr && midiWaiterRef.current?.mem === mem) {
                midiWaiterRef.current = null;
              }
              reject(new Error(`Timeout mem ${mem} @0x${addr.toString(16)}`));
            }, 1500);
            midiWaiterRef.current = {
              mem,
              addr,
              len,
              resolve: (bytes) => {
                window.clearTimeout(timer);
                resolve(bytes);
              },
              reject: (err) => {
                window.clearTimeout(timer);
                reject(err);
              },
            };
            out.send(frameBytes);
          });
          if (data.length === len) return data;
          appendMidiLog(
            'ERR',
            `mem ${mem} @0x${addr.toString(16)} devolveu ${data.length} B (esperado ${len} B)`,
            formatHex(data)
          );
          if (attempt === 2) {
            throw new Error(
              `mem ${mem} @0x${addr.toString(16)} devolveu ${data.length} B em vez de ${len} B`
            );
          }
        } catch (err) {
          if (attempt === 2) throw err;
        }
      }
      throw new Error(`Falha ao ler mem ${mem} @0x${addr.toString(16)}`);
    },
    [midiConnected, appendMidiLog]
  );

  const computeSha256Hex = async (bytes: Uint8Array): Promise<string> => {
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle) {
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
        return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase();
      }
    } catch {
      // ignore if subtle crypto unavailable
    }
    return 'INDISPONÍVEL';
  };

  const triggerDownload = (fileName: string, data: BlobPart, mime: string) => {
    const blob = new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCancelBackup = useCallback(() => {
    backupAbortRef.current = true;
    if (midiWaiterRef.current) {
      midiWaiterRef.current.reject(new Error('Cancelado pelo usuário.'));
      midiWaiterRef.current = null;
    }
  }, []);

  const calibrateMem4Base = useCallback(async (): Promise<{
    base: number;
    anchorMem0: number[];
    matched: boolean;
  }> => {
    const anchorMem0 = await requestReadChunk(
      flashDataReadMem0Request(0x60000, 16),
      0,
      0x60000,
      16
    );
    for (const candidate of ESTADO_CANDIDATES) {
      try {
        const relOff = (0xc60000 - candidate) >>> 0;
        const probe = await requestReadChunk(
          flashReadMem4Request(0xc60000, 16, candidate),
          4,
          relOff,
          16
        );
        if (probe.length === 16 && anchorMem0.every((b, i) => b === probe[i])) {
          setMem4Base(candidate);
          appendMidiLog(
            'INFO',
            `Calibração mem 4 confirmada: base 0x${candidate.toString(16).toUpperCase()} (16/16 B idênticos a mem 0 @0x60000)`
          );
          return { base: candidate, anchorMem0, matched: true };
        }
      } catch {
        // tenta próximo candidato
      }
    }
    setMem4Base(ESTADO.base);
    appendMidiLog(
      'ERR',
      'Calibração mem 4 não casou 16/16 B com mem 0 @0x60000; mantendo base padrão 0x834660.'
    );
    return { base: ESTADO.base, anchorMem0, matched: false };
  }, [requestReadChunk, appendMidiLog]);

  const handleRunVariantProbe = useCallback(async () => {
    if (!midiConnected) {
      setFlashBackup((s) => ({
        ...s,
        error: 'Conecte o pedal via USB-MIDI antes de detectar a variante.',
      }));
      return;
    }
    backupAbortRef.current = false;
    setFlashBackup((s) => ({
      ...s,
      active: true,
      kind: 'probe',
      phase: 'Calibrando base RAM mem 4 e lendo assinatura, hooks e área 0xC50000...',
      bytesDone: 0,
      bytesTotal: 172,
      error: '',
    }));
    appendMidiLog('INFO', 'Iniciando Diagnóstico & Detector de Variante (0x23 somente-leitura)...');
    const diagnostics: string[] = [];
    if (pedalIdentity) diagnostics.push(`0x11 Identidade: ${pedalIdentity}`);

    const safeRead = async (label: string, fn: () => Promise<number[]>): Promise<number[] | null> => {
      try {
        const res = await fn();
        diagnostics.push(`OK · ${label}: ${formatHex(res.slice(0, 16))}${res.length > 16 ? ' ...' : ''}`);
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        diagnostics.push(`FALHOU · ${label}: ${msg}`);
        return null;
      }
    };

    try {
      const cal = await calibrateMem4Base();
      const activeBase = cal.base;
      const mem4Off = (cpu: number) => (cpu - activeBase) >>> 0;
      diagnostics.push(
        `${cal.matched ? 'OK' : 'FALHOU'} · Calibração mem 4: base 0x${activeBase
          .toString(16)
          .toUpperCase()} (${cal.matched ? 'casou 16/16 B com mem 0 @0x60000' : 'sem match exato'})`
      );
      diagnostics.push(
        `OK · mem 0 @0x60000 (Amp 0 Flash): ${formatHex(cal.anchorMem0)}`
      );

      await safeRead('mem 0 @0x2100 (Config)', () =>
        requestReadChunk(readRequest(0, 0x2100, 20), 0, 0x2100, 20)
      );
      setFlashBackup((s) => ({ ...s, bytesDone: 36 }));

      const presetsMem5 = await safeRead('mem 5 @0 (Presets A/B/C)', () =>
        requestReadChunk(presetBankReadMem5Request(), 5, 0, 48)
      );
      setFlashBackup((s) => ({ ...s, bytesDone: 84 }));

      await safeRead('mem 4 @0x000000 (RAM ESTADO base)', () =>
        requestReadChunk(readRequest(4, 0, 16), 4, 0, 16)
      );
      setFlashBackup((s) => ({ ...s, bytesDone: 100 }));

      await safeRead('mem 4 @0xC00000 (Flash Início / HLKJ)', () =>
        requestReadChunk(flashReadMem4Request(0xc00000, 16, activeBase), 4, mem4Off(0xc00000), 16)
      );
      await safeRead('mem 4 @0xC00200 (PMUCF)', () =>
        requestReadChunk(flashReadMem4Request(0xc00200, 16, activeBase), 4, mem4Off(0xc00200), 16)
      );
      const vec700 = await safeRead('mem 4 @0xC00700 (Vetores Boot)', () =>
        requestReadChunk(flashReadMem4Request(0xc00700, 16, activeBase), 4, mem4Off(0xc00700), 16)
      );

      if (!vec700) {
        const report = {
          variant: 'OTHER_REVISION' as const,
          title: 'Leitura mem 4 em 0xC00700 bloqueada ou incompatível neste pedal',
          compatibleWithWs102A: false,
          vec700Match: false,
          hooksState: 'other' as const,
          patchAreaZero: false,
          cbp2Active: false,
          mem4BaseHex: `0x${activeBase.toString(16).toUpperCase()}`,
          hooksHex: 'Não lido (mem 4 @0xC00700 indisponível)',
          summary:
            'O firmware dentro deste pedal não devolveu os 16 bytes esperados em mem 4 @0xC00700. NÃO grave firmware da Variante A. Confira abaixo quais leituras responderam e tente "Backup Dados (Amps + IRs · 76 KB)".',
          diagnostics,
        };
        setFlashBackup((s) => ({
          ...s,
          active: false,
          kind: null,
          phase: 'Diagnóstico concluído com restrições de leitura',
          bytesDone: 172,
          bytesTotal: 172,
          probeReport: report,
        }));
        return;
      }

      const hooksN13N17 =
        (await safeRead('mem 4 @0xC4995C (Hooks no13/no17)', () =>
          requestReadChunk(flashReadMem4Request(0xc4995c, 8, activeBase), 4, mem4Off(0xc4995c), 8)
        )) || [];
      const hookSaida =
        (await safeRead('mem 4 @0xC46380 (Hook saida)', () =>
          requestReadChunk(flashReadMem4Request(0xc46380, 4, activeBase), 4, mem4Off(0xc46380), 4)
        )) || [];
      const patchArea =
        (await safeRead('mem 4 @0xC50000 (Flash Patch 61 KB)', () =>
          requestReadChunk(flashReadMem4Request(0xc50000, 32, activeBase), 4, mem4Off(0xc50000), 32)
        )) || [];
      const headerCbp2 =
        (await safeRead('mem 4 @0x80BE00 (Header CBP2)', () =>
          requestReadChunk(
            cb2ReadHeaderRequest(activeBase),
            4,
            mem4Off(CB2_CTRL.base),
            CB2_CTRL.headerLen
          )
        )) || [];

      const report = {
        ...analyzeVariantProbe({
          vec700,
          hooksN13N17,
          hookSaida,
          patchArea,
          headerCbp2,
          presetsMem5: presetsMem5 || undefined,
          mem4Base: activeBase,
        }),
        diagnostics,
      };
      if (report.cbp2Active) {
        setPedalHeader(decodeCb2Header(headerCbp2));
      }
      appendMidiLog('RX', `Detector de Placa: ${report.title} (${report.hooksHex})`);
      setFlashBackup((s) => ({
        ...s,
        active: false,
        kind: null,
        phase: 'Detecção concluída',
        bytesDone: 172,
        bytesTotal: 172,
        probeReport: report,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao sondar pedal';
      appendMidiLog('ERR', `Detector de Placa falhou: ${msg}`);
      setFlashBackup((s) => ({ ...s, active: false, kind: null, error: msg }));
    }
  }, [midiConnected, pedalIdentity, calibrateMem4Base, requestReadChunk, appendMidiLog]);

  const handleRunDataBackup = useCallback(async () => {
    if (!midiConnected) {
      setFlashBackup((s) => ({
        ...s,
        error: 'Conecte o pedal via USB-MIDI antes de fazer o backup.',
      }));
      return;
    }
    backupAbortRef.current = false;
    const total = FLASH_BACKUP.dataLen;
    const out = new Uint8Array(total);
    setFlashBackup((s) => ({
      ...s,
      active: true,
      kind: 'data',
      phase: 'Lendo 9 Amps, 8 IRs e Presets de fábrica (0x60000..0x72FFF)...',
      bytesDone: 0,
      bytesTotal: total,
      error: '',
    }));
    appendMidiLog('INFO', 'Iniciando backup de Dados (0x60000..0x72FFF + mem 5)...');
    try {
      const presetsMem5 = await requestReadChunk(presetBankReadMem5Request(), 5, 0, 48);
      for (let off = 0; off < total; off += FLASH_BACKUP.chunk) {
        const len = Math.min(FLASH_BACKUP.chunk, total - off);
        const flashAddr = FLASH_BACKUP.dataStart + off;
        const chunk = await requestReadChunk(flashDataReadMem0Request(flashAddr, len), 0, flashAddr, len);
        out.set(chunk, off);
        if (off % (FLASH_BACKUP.chunk * 8) === 0 || off + len === total) {
          setFlashBackup((s) => ({ ...s, bytesDone: off + len }));
        }
      }
      const crc16 = crc16CcittFalse(out);
      const crc16Hex = `0x${crc16.toString(16).padStart(4, '0').toUpperCase()}`;
      const sha256Hex = await computeSha256Hex(out);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const binName = `cubebaby-dados-amps-irs-${stamp}.bin`;
      triggerDownload(binName, out.buffer, 'application/octet-stream');
      triggerDownload(
        `cubebaby-dados-amps-irs-${stamp}.manifest.json`,
        JSON.stringify(
          {
            tipo: 'dados-amps-irs-presets',
            faixaFlash: '0x60000..0x72FFF',
            tamanhoBytes: total,
            crc16CcittFalse: crc16Hex,
            sha256: sha256Hex,
            presetsMem5Hex: formatHex(presetsMem5),
            criadoEm: new Date().toISOString(),
          },
          null,
          2
        ),
        'application/json'
      );
      appendMidiLog('RX', `Backup de Dados salvo: ${binName} (CRC-16 ${crc16Hex})`);
      setFlashBackup((s) => ({
        ...s,
        active: false,
        kind: null,
        phase: 'Backup de dados concluído',
        bytesDone: total,
        lastBackup: {
          fileName: binName,
          sizeBytes: total,
          crc16Hex,
          sha256Hex,
          crcVariantMatch: 'Setores 0x60000..0x72FFF (Amps/IRs/Presets)',
        },
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha no backup de dados';
      appendMidiLog('ERR', msg);
      setFlashBackup((s) => ({ ...s, active: false, kind: null, error: msg }));
    }
  }, [midiConnected, requestReadChunk, appendMidiLog]);

  const handleInspectIrFlashRegion = useCallback(async () => {
    if (!midiConnected) {
      setFlashBackup((s) => ({
        ...s,
        error: 'Conecte o pedal via USB-MIDI antes de inspecionar os setores de IR.',
      }));
      return;
    }
    backupAbortRef.current = false;
    setIrFlashBusy(true);
    const total = IR_FLASH_MAP.totalSpanBytes;
    const out = new Uint8Array(total);
    setFlashBackup((s) => ({
      ...s,
      active: true,
      kind: 'ir_prep',
      phase: 'Inspecionando 8 setores de IR (0x69000..0x70FFF via 0x23 somente-leitura)...',
      bytesDone: 0,
      bytesTotal: total,
      error: '',
    }));
    appendMidiLog(
      'INFO',
      'Iniciando inspeção P3 somente-leitura dos 8 setores de IR (0x69000..0x70FFF · 32 KB via 0x23)...'
    );
    try {
      let activeInfo = deviceInfo;
      if (!activeInfo) {
        try {
          const raw20 = await requestReadChunk(deviceInfoReadRequest(), 0, DEVICE_INFO_ADDR, 20);
          activeInfo = decodeDeviceInfo20(raw20);
          if (activeInfo) {
            setDeviceInfo(activeInfo);
          }
        } catch {
          // Segue sem 0x2100; o relatório sinaliza a ausência.
        }
      }
      for (let off = 0; off < total; off += FLASH_BACKUP.chunk) {
        if (backupAbortRef.current) {
          throw new Error('Cancelado pelo usuário.');
        }
        const len = Math.min(FLASH_BACKUP.chunk, total - off);
        const flashAddr = IR_FLASH_MAP.baseAddr + off;
        const chunk = await requestReadChunk(flashDataReadMem0Request(flashAddr, len), 0, flashAddr, len);
        out.set(chunk, off);
        if (off % (FLASH_BACKUP.chunk * 4) === 0 || off + len === total) {
          setFlashBackup((s) => ({ ...s, bytesDone: off + len }));
        }
      }
      const report = inspectIrFlashRegion(out, activeInfo);
      const binReport = analyzeIrFlashBinary(out);
      irFlashBytesRef.current = out;
      setIrFlashReport(report);
      setIrFlashBinaryReport(binReport);
      appendMidiLog(
        'RX',
        `Inspeção P3 IR concluída: ${report.populatedCount} ocupados, ${report.blankCount} vazios, ${report.unexpectedTailCount} cauda inesperada (CRC-16 ${report.crc16Hex}).`
      );
      appendMidiLog(
        binReport.allSlotsValidFormat ? 'RX' : 'ERR',
        `Validação binária P3 (512 float32): ${binReport.summary}`
      );
      if (report.warnings.length > 0) {
        report.warnings.forEach((w) => appendMidiLog('ERR', `Alerta P3: ${w}`));
      }
      setFlashBackup((s) => ({
        ...s,
        active: false,
        kind: null,
        phase: 'Inspeção de IR (0x69000..0x70FFF) concluída — somente leitura',
        bytesDone: total,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao inspecionar setores de IR';
      appendMidiLog('ERR', `Inspeção P3 falhou: ${msg}`);
      setFlashBackup((s) => ({ ...s, active: false, kind: null, error: msg }));
    } finally {
      setIrFlashBusy(false);
    }
  }, [midiConnected, deviceInfo, requestReadChunk, appendMidiLog]);

  const handleExportIrFlashDump = useCallback(async () => {
    const raw = irFlashBytesRef.current;
    if (!raw || !irFlashReport) return;
    try {
      const sha256Hex = await computeSha256Hex(raw);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const binName = `cubebaby-ir-flash-0x69000-${stamp}.bin`;
      triggerDownload(binName, raw.slice().buffer, 'application/octet-stream');
      triggerDownload(
        `cubebaby-ir-flash-0x69000-${stamp}.manifest.json`,
        buildIrDumpManifest(irFlashReport, sha256Hex),
        'application/json'
      );
      appendMidiLog('INFO', `Dump IR P3 exportado: ${binName} (SHA-256 ${sha256Hex.slice(0, 16)}...)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao exportar dump IR';
      appendMidiLog('ERR', msg);
    }
  }, [irFlashReport, appendMidiLog]);

  const handleRunFullFlashBackup = useCallback(async () => {
    if (!midiConnected) {
      setFlashBackup((s) => ({
        ...s,
        error: 'Conecte o pedal via USB-MIDI antes de fazer o backup completo.',
      }));
      return;
    }
    backupAbortRef.current = false;
    const total = FLASH_BACKUP.totalLen;
    const out = new Uint8Array(total);
    setFlashBackup((s) => ({
      ...s,
      active: true,
      kind: 'full',
      phase: 'Lendo imagem completa da Flash (0xC00000..0xC7B217 via mem 4)...',
      bytesDone: 0,
      bytesTotal: total,
      error: '',
    }));
    appendMidiLog('INFO', 'Iniciando backup completo da Flash (504.344 B via 0x23 mem 4)...');
    try {
      const cal = await calibrateMem4Base();
      const activeBase = cal.base;
      const presetsMem5 = await requestReadChunk(presetBankReadMem5Request(), 5, 0, 48);
      for (let off = 0; off < total; off += FLASH_BACKUP.chunk) {
        const len = Math.min(FLASH_BACKUP.chunk, total - off);
        const cpuAddr = FLASH_BACKUP.cpuBase + off;
        const relOff = (cpuAddr - activeBase) >>> 0;
        const chunk = await requestReadChunk(
          flashReadMem4Request(cpuAddr, len, activeBase),
          4,
          relOff,
          len
        );
        out.set(chunk, off);
        if (off % (FLASH_BACKUP.chunk * 16) === 0 || off + len === total) {
          setFlashBackup((s) => ({ ...s, bytesDone: off + len }));
        }
      }
      const crc16 = crc16CcittFalse(out);
      const crc16Hex = `0x${crc16.toString(16).padStart(4, '0').toUpperCase()}`;
      const sha256Hex = await computeSha256Hex(out);
      const crcVariantMatch =
        crc16 === FLASH_BACKUP.crcVarianteA
          ? 'Idêntico ao .up A original (0xACDE)'
          : crc16 === FLASH_BACKUP.crcVarianteB
          ? 'Idêntico ao .up B original (0xC873)'
          : crc16 === FLASH_BACKUP.crcVarianteC
          ? 'Idêntico ao .up C original (0x97D1)'
          : 'CRC diferente do .up puro (esperado se você editou presets/IRs)';

      const headerCbp2 = await requestReadChunk(
        cb2ReadHeaderRequest(activeBase),
        4,
        (CB2_CTRL.base - activeBase) >>> 0,
        CB2_CTRL.headerLen
      );
      const probeReport = analyzeVariantProbe({
        vec700: Array.from(out.slice(0x0700, 0x0710)),
        hooksN13N17: Array.from(out.slice(0x4995c, 0x49964)),
        hookSaida: Array.from(out.slice(0x46380, 0x46384)),
        patchArea: Array.from(out.slice(0x50000, 0x50020)),
        headerCbp2,
        presetsMem5,
        mem4Base: activeBase,
      });

      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const binName = `cubebaby-flash-completa-${stamp}.bin`;
      triggerDownload(binName, out.buffer, 'application/octet-stream');
      triggerDownload(
        `cubebaby-flash-completa-${stamp}.manifest.json`,
        JSON.stringify(
          {
            tipo: 'flash-completa-mem4',
            mem4BaseCalibrada: `0x${activeBase.toString(16).toUpperCase()}`,
            mem4CalibradoPorMem0: cal.matched,
            faixaCpu: '0xC00000..0xC7B217',
            tamanhoBytes: total,
            crc16CcittFalse: crc16Hex,
            crcMatchOficial: crcVariantMatch,
            sha256: sha256Hex,
            detectorVariante: probeReport,
            presetsMem5Hex: formatHex(presetsMem5),
            criadoEm: new Date().toISOString(),
          },
          null,
          2
        ),
        'application/json'
      );
      appendMidiLog('RX', `Backup completo salvo: ${binName} (${crcVariantMatch})`);
      setFlashBackup({
        active: false,
        kind: null,
        phase: 'Backup completo da Flash concluído',
        bytesDone: total,
        bytesTotal: total,
        error: '',
        probeReport,
        lastBackup: {
          fileName: binName,
          sizeBytes: total,
          crc16Hex,
          sha256Hex,
          crcVariantMatch,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha no backup completo';
      appendMidiLog('ERR', msg);
      setFlashBackup((s) => ({ ...s, active: false, kind: null, error: msg }));
    }
  }, [midiConnected, calibrateMem4Base, requestReadChunk, appendMidiLog]);

  const handleImportFullBank = useCallback(
    (data: {
      presets: [Cb2Preset, Cb2Preset, Cb2Preset];
      orion?: OrionExtension;
      masterGlobal?: number;
      saidaMono?: boolean;
    }) => {
      updateStudioWithUndo((prev) => ({
        ...prev,
        presets: [
          { ...prev.presets[0], ...data.presets[0] },
          { ...prev.presets[1], ...data.presets[1] },
          { ...prev.presets[2], ...data.presets[2] },
        ],
        orion: data.orion
          ? {
              ...prev.orion,
              ...data.orion,
              footswitches: {
                ...prev.orion.footswitches,
                ...(data.orion.footswitches || {}),
              },
            }
          : prev.orion,
        masterGlobal:
          typeof data.masterGlobal === 'number'
            ? clampInt(data.masterGlobal, 0, 127)
            : prev.masterGlobal,
        saidaMono: typeof data.saidaMono === 'boolean' ? data.saidaMono : prev.saidaMono,
      }));
    },
    [updateStudioWithUndo]
  );

  const summarizeBankAmps = (presets: [Cb2Preset, Cb2Preset, Cb2Preset]) =>
    presets
      .map((p, idx) => {
        const letter = 'ABC'[idx];
        const ampName = AMP_MODELS[p.ampType]?.name ?? `Amp ${p.ampType}`;
        return `${letter}: ${ampName}`;
      })
      .join(' · ');

  const handleReadPedalBankMem5 = useCallback(async () => {
    if (!midiConnected) {
      setPedalBankMsg(
        'Conecte o pedal via USB-MIDI (ou use "Importar .json" com seu backup cubebaby-presets-*.json / .manifest.json).'
      );
      return;
    }
    backupAbortRef.current = false;
    setPedalBankBusy(true);
    setPedalBankMsg('Lendo os 3 presets atuais do pedal (mem 5 @0, 48 B)...');
    try {
      const raw48 = await requestReadChunk(presetBankReadMem5Request(), 5, 0, 48);
      const decoded = decodeFactory16Bank(raw48);
      updateStudioWithUndo((prev) => ({
        ...prev,
        presets: decoded,
      }));
      setLastPedalBank({
        bytes48: encodeFactory16Bank(decoded),
        presets: decoded,
      });
      const summary = summarizeBankAmps(decoded);
      appendMidiLog('RX', `3 presets atuais do pedal carregados (mem 5): ${summary}`, formatHex(raw48));
      setPedalBankMsg(`Presets do pedal carregados no Studio (A/B/C): ${summary}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao ler mem 5 do pedal.';
      appendMidiLog('ERR', `Leitura mem 5 falhou: ${msg}`);
      setPedalBankMsg(`Erro ao ler pedal: ${msg}`);
    } finally {
      setPedalBankBusy(false);
    }
  }, [midiConnected, requestReadChunk, updateStudioWithUndo, appendMidiLog]);

  const handleImportBankFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const imported = parseBankImportJson(text);
        handleImportFullBank(imported);
        const summary = summarizeBankAmps(imported.presets);
        setPedalBankMsg(`${imported.sourceLabel} carregado em A/B/C: ${summary}`);
        appendMidiLog('INFO', `Importado ${file.name}: ${summary}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Arquivo JSON inválido.';
        setPedalBankMsg(`Erro ao importar JSON: ${msg}`);
      }
    },
    [handleImportFullBank, appendMidiLog]
  );

  const handleReadDeviceInfo = useCallback(async () => {
    if (!midiConnected) return;
    backupAbortRef.current = false;
    try {
      const raw20 = await requestReadChunk(deviceInfoReadRequest(), 0, DEVICE_INFO_ADDR, 20);
      const info = decodeDeviceInfo20(raw20);
      if (info) {
        setDeviceInfo(info);
        const profile = getHardwareProfile(info.chipId);
        if (profile.status !== 'verified') {
          setReadOnlyLock(true);
          setPedalBankMsg(
            `Variante ${profile.name} (${formatChipIdHex(info.chipId)}) ainda não verificada — modo somente-leitura ativado por segurança.`
          );
        }
        appendMidiLog(
          'RX',
          `Info Modelo 0x2100: ${info.chipName} (${formatChipIdHex(info.chipId)}) · Status: ${profile.status} · IR Base 0x${info.irBase.toString(16).toUpperCase()}`,
          formatHex(raw20)
        );
      }
    } catch (err) {
      appendMidiLog('ERR', err instanceof Error ? err.message : 'Falha ao ler 0x2100');
    }
  }, [midiConnected, requestReadChunk, appendMidiLog]);

  const handleReadUsbLoopback = useCallback(async () => {
    if (!midiConnected) return;
    backupAbortRef.current = false;
    setUsbLoopbackBusy(true);
    try {
      const raw1 = await requestReadChunk(usbLoopbackReadRequest(), 0, USB_LOOPBACK_ADDR, 1);
      const on = raw1[0] !== 0;
      setUsbLoopback(on);
      appendMidiLog('RX', `USB Loopback (0x3000) = ${on ? 'LIGADO (1)' : 'DESLIGADO (0)'}`, formatHex(raw1));
    } catch (err) {
      appendMidiLog('ERR', err instanceof Error ? err.message : 'Falha ao ler USB Loopback');
    } finally {
      setUsbLoopbackBusy(false);
    }
  }, [midiConnected, requestReadChunk, appendMidiLog]);

  const handleToggleUsbLoopback = useCallback(async () => {
    if (!midiConnected) {
      setPedalBankMsg('Conecte o pedal via USB-MIDI para ler ou alternar o USB Loopback.');
      return;
    }
    if (readOnlyLock) {
      setPedalBankMsg('Trava Somente-Leitura ativa: clique em "Destravar Pedal" ao lado para alternar o USB Loopback.');
      return;
    }
    const gate = checkWriteAllowedForDevice(deviceInfo, 'usb_loopback');
    if (!gate.allowed) {
      setReadOnlyLock(true);
      setPedalBankMsg(gate.reason);
      appendMidiLog('ERR', gate.reason);
      return;
    }
    backupAbortRef.current = false;
    const nextState = !(usbLoopback ?? false);
    setUsbLoopbackBusy(true);
    try {
      const ok = handleSendSysEx(
        usbLoopbackWriteRequest(nextState),
        `USB Loopback → ${nextState ? 'LIGADO (1)' : 'DESLIGADO (0)'} (mem 0 @0x3000)`
      );
      if (!ok) return;
      await new Promise((r) => window.setTimeout(r, 90));
      const verify = await requestReadChunk(usbLoopbackReadRequest(), 0, USB_LOOPBACK_ADDR, 1);
      const confirmed = verify[0] !== 0;
      setUsbLoopback(confirmed);
      setPedalBankMsg(
        `USB Loopback ${confirmed ? 'LIGADO' : 'DESLIGADO'} e confirmado por leitura (mem 0 @0x3000 = ${verify[0]}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao alternar USB Loopback.';
      appendMidiLog('ERR', msg);
      setPedalBankMsg(`Erro no USB Loopback: ${msg}`);
    } finally {
      setUsbLoopbackBusy(false);
    }
  }, [midiConnected, readOnlyLock, deviceInfo, usbLoopback, handleSendSysEx, requestReadChunk, appendMidiLog]);

  const handleToggleReadOnlyLock = useCallback(() => {
    setReadOnlyLock((prev) => {
      const next = !prev;
      if (!next) {
        setPedalBankMsg(
          'Pedal liberado para edição segura (Loopback e sincronização ao vivo dos presets A/B/C). Flash do firmware segue protegida.'
        );
      } else {
        setPedalBankMsg('Trava Somente-Leitura reativada.');
      }
      return next;
    });
  }, []);

  const waitForMidiAck = useCallback((timeoutMs = 900): Promise<number | null> => {
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        if (midiAckWaiterRef.current === entry) {
          midiAckWaiterRef.current = null;
        }
        resolve(null);
      }, timeoutMs);
      const entry = {
        resolve: (status: number | null) => {
          window.clearTimeout(timer);
          resolve(status);
        },
      };
      midiAckWaiterRef.current = entry;
    });
  }, []);

  const handleWriteIrFlashSlot = useCallback(
    async (
      slotNum: number,
      record2056: Uint8Array,
      sourceLabel: string,
      opts?: { requireFullSessionBackup?: boolean }
    ) => {
      const out = midiOutputRef.current;
      if (!midiConnected || !out) {
        setIrWriteStatus({
          slot: slotNum,
          ok: false,
          message: 'Conecte o pedal Cube Baby via USB-MIDI antes de gravar.',
        });
        return;
      }
      if (readOnlyLock) {
        setIrWriteStatus({
          slot: slotNum,
          ok: false,
          message: 'Trava Somente-Leitura ativa. Destrave o pedal antes de gravar.',
        });
        return;
      }
      if (pedalBankBusyRef.current || irFlashBusy) {
        setIrWriteStatus({
          slot: slotNum,
          ok: false,
          message: 'Aguarde a operação MIDI atual terminar.',
        });
        return;
      }
      let activeInfo = deviceInfo;
      if (!activeInfo) {
        try {
          const raw20 = await requestReadChunk(deviceInfoReadRequest(), 0, DEVICE_INFO_ADDR, 20);
          activeInfo = decodeDeviceInfo20(raw20);
          if (activeInfo) setDeviceInfo(activeInfo);
        } catch {
          activeInfo = null;
        }
      }
      if (!activeInfo || activeInfo.chipId !== 0x4f06 || activeInfo.irBase !== IR_FLASH_MAP.baseAddr) {
        setIrWriteStatus({
          slot: slotNum,
          ok: false,
          message:
            'Gravação bloqueada: exige hardware verificado 0x4F06 com IR Base 0x69000 (leia 0x2100 primeiro).',
        });
        return;
      }
      const requireFull = opts?.requireFullSessionBackup ?? true;
      if (requireFull && !flashBackup.lastBackup && !irFlashReport) {
        setIrWriteStatus({
          slot: slotNum,
          ok: false,
          message:
            'Backup prévio obrigatório: rode o Backup da Flash ou a Inspeção de 8 Setores antes de gravar.',
        });
        return;
      }

      let plan;
      try {
        plan = buildIrFlashWritePlan(slotNum, record2056);
      } catch (err) {
        setIrWriteStatus({
          slot: slotNum,
          ok: false,
          message: err instanceof Error ? err.message : 'Plano de gravação inválido.',
        });
        return;
      }

      const eraseFrame = irFlashEraseSectorRequest(plan.slot);
      if (!isWhitelistedIrFlashEraseFrame(eraseFrame)) {
        appendMidiLog('ERR', `Abortado: quadro 0x21 fora da whitelist para IR ${plan.slot}.`);
        setIrWriteStatus({
          slot: plan.slot,
          ok: false,
          message: 'Abortado pela trava de segurança: quadro 0x21 fora da whitelist.',
        });
        return;
      }

      const beforeUnloadHandler = (e: BeforeUnloadEvent) => {
        e.preventDefault();
        e.returnValue = '';
      };

      pedalBankBusyRef.current = true;
      setIrFlashBusy(true);
      setIrWriteStatus(null);
      window.addEventListener('beforeunload', beforeUnloadHandler);

      const sectorBackup = new Uint8Array(IR_FLASH_MAP.sectorStride);
      const readback = new Uint8Array(IR_FLASH_MAP.sectorStride);
      const totalProgress = IR_FLASH_MAP.sectorStride + IR_FLASH_MAP.recordLen + IR_FLASH_MAP.sectorStride;
      let done = 0;

      try {
        setFlashBackup((s) => ({
          ...s,
          active: true,
          kind: 'ir_prep',
          phase: `IR ${plan.slot}: 1/4 backup automático do setor 0x${plan.sectorAddr.toString(16).toUpperCase()}...`,
          bytesDone: 0,
          bytesTotal: totalProgress,
          error: '',
        }));

        // 1) Backup obrigatório de 4 KB do setor alvo
        for (let off = 0; off < IR_FLASH_MAP.sectorStride; off += FLASH_BACKUP.chunk) {
          const len = Math.min(FLASH_BACKUP.chunk, IR_FLASH_MAP.sectorStride - off);
          const addr = plan.sectorAddr + off;
          const chunk = await requestReadChunk(flashDataReadMem0Request(addr, len), 0, addr, len);
          sectorBackup.set(chunk, off);
          done += len;
          if (off % (FLASH_BACKUP.chunk * 4) === 0 || off + len === IR_FLASH_MAP.sectorStride) {
            setFlashBackup((s) => ({ ...s, bytesDone: done }));
          }
        }
        const bkpCrc = `0x${crc16CcittFalse(sectorBackup).toString(16).toUpperCase().padStart(4, '0')}`;
        const savedAt = new Date().toISOString();
        lastIrSlotBackupRef.current = {
          slot: plan.slot,
          sectorBytes: sectorBackup.slice(),
          crc16Hex: bkpCrc,
          savedAt,
        };
        setLastIrSlotBackup({ slot: plan.slot, crc16Hex: bkpCrc, savedAt });
        const stamp = savedAt.replace(/[:.]/g, '-').slice(0, 19);
        const bkpName = `cubebaby-ir-slot${plan.slot}-backup-${stamp}.bin`;
        triggerDownload(bkpName, sectorBackup.slice().buffer, 'application/octet-stream');
        appendMidiLog(
          'INFO',
          `Backup pré-gravação salvo: ${bkpName} (CRC-16 ${bkpCrc}) — iniciando erase 0x21 de IR ${plan.slot}.`
        );

        await new Promise((r) => window.setTimeout(r, 120));

        // 2) Erase de exatamente 1 setor de 4 KB (0x21 whitelisted)
        setFlashBackup((s) => ({
          ...s,
          phase: `IR ${plan.slot}: 2/4 apagando setor 0x${plan.sectorAddr.toString(16).toUpperCase()} (0x21 · 4 KB)...`,
        }));
        const eraseAckPromise = waitForMidiAck(2500);
        out.send(eraseFrame);
        appendMidiLog(
          'TX',
          `0x21 Erase Setor IR ${plan.slot} (0x${plan.sectorAddr.toString(16).toUpperCase()} · 4 KB)`,
          formatHex(eraseFrame)
        );
        const eraseAck = await eraseAckPromise;
        if (eraseAck !== null && eraseAck !== 0) {
          throw new Error(
            `O pedal recusou o erase 0x21 do IR ${plan.slot} (ACK 0x${eraseAck
              .toString(16)
              .toUpperCase()
              .padStart(2, '0')}). Nenhum byte de IR foi gravado.`
          );
        }
        appendMidiLog(
          eraseAck === 0 ? 'RX' : 'INFO',
          eraseAck === 0
            ? `ACK 0x00 recebido para erase 0x21 (IR ${plan.slot}).`
            : `Sem ACK explícito no timeout de 2,5 s para 0x21 (aguardando 250 ms e prosseguindo com verificação via readback).`
        );
        await new Promise((r) => window.setTimeout(r, 250));

        // 3) Escrita de 2.056 B em 33 chunks de até 64 B (0x22 whitelisted)
        setFlashBackup((s) => ({
          ...s,
          phase: `IR ${plan.slot}: 3/4 gravando ${plan.chunks.length} pacotes (${sourceLabel})...`,
        }));
        for (const chunk of plan.chunks) {
          const wFrame = irFlashWriteChunkRequest(plan.slot, chunk.offset, chunk.data);
          if (!isWhitelistedIrFlashWriteFrame(wFrame)) {
            throw new Error(`Abortado: chunk ${chunk.index} fora da whitelist segura.`);
          }
          const ackPromise = waitForMidiAck(900);
          out.send(wFrame);
          const ack = await ackPromise;
          if (ack !== null && ack !== 0) {
            throw new Error(
              `Erro na gravação do chunk ${chunk.index + 1}/${plan.chunks.length} (offset ${
                chunk.offset
              }, ACK 0x${ack.toString(16).toUpperCase().padStart(2, '0')}). Use "Restaurar Backup do Slot ${
                plan.slot
              }".`
            );
          }
          done += chunk.data.length;
          if (chunk.index % 4 === 0 || chunk.index === plan.chunks.length - 1) {
            setFlashBackup((s) => ({ ...s, bytesDone: done }));
          }
          await new Promise((r) => window.setTimeout(r, 35));
        }

        await new Promise((r) => window.setTimeout(r, 220));

        // 4) Readback obrigatório de 4.096 B + comparação byte a byte
        setFlashBackup((s) => ({
          ...s,
          phase: `IR ${plan.slot}: 4/4 conferindo readback byte a byte (4.096 B via 0x23)...`,
        }));
        for (let off = 0; off < IR_FLASH_MAP.sectorStride; off += FLASH_BACKUP.chunk) {
          const len = Math.min(FLASH_BACKUP.chunk, IR_FLASH_MAP.sectorStride - off);
          const addr = plan.sectorAddr + off;
          const chunk = await requestReadChunk(flashDataReadMem0Request(addr, len), 0, addr, len);
          readback.set(chunk, off);
          done += len;
          if (off % (FLASH_BACKUP.chunk * 4) === 0 || off + len === IR_FLASH_MAP.sectorStride) {
            setFlashBackup((s) => ({ ...s, bytesDone: done }));
          }
        }

        const check = verifyIrSectorReadback(record2056, readback);
        if (!check.ok) {
          const detail =
            check.recordMismatches > 0
              ? `${check.recordMismatches} byte(s) divergentes (1º no offset ${
                  check.firstMismatchOffset
                }: enviado 0x${(check.expectedByte ?? 0)
                  .toString(16)
                  .toUpperCase()
                  .padStart(2, '0')} vs lido 0x${(check.actualByte ?? 0)
                  .toString(16)
                  .toUpperCase()
                  .padStart(2, '0')})`
              : `${check.tailNonBlankBytes} B ocupados na cauda (2056..4095)`;
          const msg = `Readback divergente em IR ${plan.slot}: ${detail}. O backup prévio (${bkpCrc}) está pronto para restauração.`;
          appendMidiLog('ERR', msg);
          setIrWriteStatus({ slot: plan.slot, ok: false, message: msg });
          setFlashBackup((s) => ({ ...s, active: false, kind: null, error: msg }));
          return;
        }

        // Atualiza relatório de 32 KB em memória, se já tiver sido lido nesta sessão
        if (irFlashBytesRef.current && irFlashBytesRef.current.length === IR_FLASH_MAP.totalSpanBytes) {
          const updated = irFlashBytesRef.current.slice();
          updated.set(readback, (plan.slot - 1) * IR_FLASH_MAP.sectorStride);
          irFlashBytesRef.current = updated;
          setIrFlashReport(inspectIrFlashRegion(updated, deviceInfo));
          setIrFlashBinaryReport(analyzeIrFlashBinary(updated));
        }

        const okMsg = `IR ${plan.slot} (0x${plan.sectorAddr.toString(16).toUpperCase()}) gravado e confirmado byte a byte (2.056/2.056 B · cauda livre · CRC-16 ${check.readbackCrc16Hex}). Backup anterior: ${bkpCrc}.`;
        appendMidiLog('RX', okMsg);
        setIrWriteStatus({ slot: plan.slot, ok: true, message: okMsg });
        setFlashBackup((s) => ({
          ...s,
          active: false,
          kind: null,
          phase: `IR ${plan.slot} gravado e verificado byte a byte`,
          bytesDone: totalProgress,
          error: '',
        }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : `Falha ao gravar IR ${plan.slot}.`;
        appendMidiLog('ERR', msg);
        setIrWriteStatus({ slot: plan.slot, ok: false, message: msg });
        setFlashBackup((s) => ({ ...s, active: false, kind: null, error: msg }));
      } finally {
        midiAckWaiterRef.current = null;
        window.removeEventListener('beforeunload', beforeUnloadHandler);
        pedalBankBusyRef.current = false;
        setIrFlashBusy(false);
      }
    },
    [
      midiConnected,
      readOnlyLock,
      deviceInfo,
      flashBackup.lastBackup,
      irFlashReport,
      irFlashBusy,
      requestReadChunk,
      waitForMidiAck,
      appendMidiLog,
    ]
  );

  const handleRestoreIrSlotBackup = useCallback(async () => {
    const bkp = lastIrSlotBackupRef.current;
    if (!bkp) return;
    const record2056 = bkp.sectorBytes.slice(0, IR_FLASH_MAP.recordLen);
    await handleWriteIrFlashSlot(bkp.slot, record2056, `Restauração backup ${bkp.crc16Hex}`);
  }, [handleWriteIrFlashSlot]);

  const flashSaveStatus = useCallback((label: string, durationMs = 1800) => {
    setSaveStatus(label);
    window.setTimeout(() => setSaveStatus(''), durationMs);
  }, []);

  const handleSaveMem5Bank = useCallback(async () => {
    if (!midiConnected) {
      setPedalBankMsg('Conecte o pedal via USB-MIDI para gravar os 3 presets.');
      return;
    }
    if (readOnlyLock) {
      setPedalBankMsg(
        'Trava Somente-Leitura ativa: clique em "Destravar Pedal" ao lado para liberar a gravação.'
      );
      return;
    }
    const gate = checkWriteAllowedForDevice(deviceInfo, 'mem5_save');
    if (!gate.allowed) {
      setReadOnlyLock(true);
      setPedalBankMsg(gate.reason);
      appendMidiLog('ERR', gate.reason);
      return;
    }
    backupAbortRef.current = false;
    pedalBankBusyRef.current = true;
    setPedalBankBusy(true);
    setPedalBankMsg('Lendo backup de segurança e gravando 3 presets (A/B/C · 48 B) no pedal...');
    try {
      const preBackup = await requestReadChunk(presetBankReadMem5Request(), 5, 0, 48);
      appendMidiLog('INFO', 'Snapshot pré-gravação mem 5 @0 (48 B)', formatHex(preBackup));

      const bytes48 = encodeFactory16Bank(studio.presets);
      // Preserva bytes reservados (13..15) originais de cada slot
      for (let s = 0; s < 3; s++) {
        const off = s * 16;
        bytes48[off + 13] = preBackup[off + 13] & 0xff;
        bytes48[off + 14] = preBackup[off + 14] & 0xff;
        bytes48[off + 15] = preBackup[off + 15] & 0xff;
      }

      await new Promise((r) => window.setTimeout(r, 80));
      const ackPromise = waitForMidiAck(900);
      const ok = handleSendSysEx(mem5SaveBankRequest(bytes48), 'Salvar 3 Presets (mem 5 @0 · 48 B)');
      if (!ok) {
        midiAckWaiterRef.current = null;
        setPedalBankMsg('Envio bloqueado ou pedal desconectado. Confira o log MIDI.');
        return;
      }

      const ackStatus = await ackPromise;
      if (ackStatus !== null && ackStatus !== 0) {
        appendMidiLog('ERR', `Pedal recusou gravação mem 5 @0 (ACK erro=${ackStatus})`);
        setPedalBankMsg(`Pedal recusou a gravação mem 5 (ACK erro ${ackStatus}). Confira o log MIDI.`);
        return;
      }

      await new Promise((r) => window.setTimeout(r, 420));
      const readback = await requestReadChunk(presetBankReadMem5Request(), 5, 0, 48);
      const matched = readback.length === 48 && readback.every((v, i) => v === bytes48[i]);
      if (matched) {
        setLastPedalBank({
          bytes48,
          presets: [
            { ...studio.presets[0], ordem: [...studio.presets[0].ordem] },
            { ...studio.presets[1], ordem: [...studio.presets[1].ordem] },
            { ...studio.presets[2], ordem: [...studio.presets[2].ordem] },
          ],
        });
        appendMidiLog(
          'RX',
          `Conferência mem 5 @0: 48/48 bytes gravados e confirmados (ACK=${ackStatus === null ? 'sem resposta' : ackStatus})`
        );
        setPedalBankMsg(
          '3 presets (A/B/C) gravados e confirmados no pedal (48/48 bytes idênticos)!'
        );
      } else {
        const diffs = Array.from(bytes48)
          .map((v, i) => (readback[i] !== v ? i : -1))
          .filter((i) => i >= 0);
        appendMidiLog(
          'ERR',
          `Conferência mem 5 @0 divergiu (ACK=${ackStatus === null ? 'sem resposta' : ackStatus}, bytes: ${diffs.join(',')})`,
          `ENVIADO: ${formatHex(bytes48)} | LIDO: ${formatHex(readback)}`
        );
        setPedalBankMsg(
          `Não gravado no pedal: ${diffs.length} byte(s) divergiram na leitura de conferência (ACK=${ackStatus === null ? 'sem resposta' : ackStatus}). Confira o log MIDI.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao salvar mem 5.';
      appendMidiLog('ERR', msg);
      setPedalBankMsg(`Erro ao salvar no pedal: ${msg}`);
    } finally {
      midiAckWaiterRef.current = null;
      pedalBankBusyRef.current = false;
      setPedalBankBusy(false);
    }
  }, [
    midiConnected,
    readOnlyLock,
    deviceInfo,
    studio.presets,
    handleSendSysEx,
    requestReadChunk,
    waitForMidiAck,
    appendMidiLog,
  ]);

  // Salva apenas o preset ativo (A, B ou C) na memoria permanente via leitura-mescla-escrita (48 B)
  const handleSaveActiveSlotToPedal = useCallback(async () => {
    // Persiste localmente primeiro sem exibir falso-positivo "Salvo" antes da confirmacao do pedal
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(studio));
    } catch {
      // ignore storage quota errors
    }

    if (!midiConnected) {
      flashSaveStatus('Salvo');
      setPedalBankMsg('Salvo no navegador. Conecte o pedal via USB-MIDI para gravar neste slot.');
      return;
    }
    if (readOnlyLock) {
      flashSaveStatus('Salvo');
      setPedalBankMsg(
        'Salvo no navegador. Destrave o pedal para gravar este slot na memória permanente.'
      );
      return;
    }
    const gate = checkWriteAllowedForDevice(deviceInfo, 'mem5_save');
    if (!gate.allowed) {
      setReadOnlyLock(true);
      flashSaveStatus('Bloqueado', 2200);
      setPedalBankMsg(gate.reason);
      appendMidiLog('ERR', gate.reason);
      return;
    }

    const targetSlot = studio.slot;
    const targetLetter = 'ABC'[targetSlot];
    const presetToSave: Cb2Preset = {
      ...studio.presets[targetSlot],
      ordem: [...studio.presets[targetSlot].ordem],
    };

    backupAbortRef.current = false;
    pedalBankBusyRef.current = true;
    setPedalBankBusy(true);
    setSaveStatus('');
    setPedalBankMsg(
      `Gravando apenas o slot ${targetLetter} no pedal (lendo backup de segurança e preservando os outros 2)...`
    );
    try {
      const preBackup = await requestReadChunk(presetBankReadMem5Request(), 5, 0, 48);
      appendMidiLog(
        'INFO',
        `Snapshot pré-gravação mem 5 @0 (48 B) · slot ${targetLetter}`,
        formatHex(preBackup)
      );

      const preset16 = encodeFactory16Preset(presetToSave);
      // Preserva bytes reservados (13..15) originais do firmware neste slot
      const slotOff = targetSlot * 16;
      preset16[13] = preBackup[slotOff + 13] & 0xff;
      preset16[14] = preBackup[slotOff + 14] & 0xff;
      preset16[15] = preBackup[slotOff + 15] & 0xff;
      const merged48 = mergeSlotIntoBank48(preBackup, targetSlot, preset16);

      await new Promise((r) => window.setTimeout(r, 80));
      const ackPromise = waitForMidiAck(900);
      const ok = handleSendSysEx(
        mem5SaveBankRequest(merged48),
        `Salvar Preset ${targetLetter} (mem 5 @0 · preserva demais)`
      );
      if (!ok) {
        midiAckWaiterRef.current = null;
        flashSaveStatus('Erro', 2200);
        setPedalBankMsg(
          `Não foi possível enviar o slot ${targetLetter} ao pedal. Confira a trava e o log MIDI.`
        );
        return;
      }

      const ackStatus = await ackPromise;
      if (ackStatus !== null && ackStatus !== 0) {
        flashSaveStatus('Erro', 2200);
        appendMidiLog(
          'ERR',
          `Pedal recusou gravação do slot ${targetLetter} (ACK erro=${ackStatus})`
        );
        setPedalBankMsg(
          `Pedal recusou gravar o slot ${targetLetter} (ACK erro ${ackStatus}). Confira o log MIDI.`
        );
        return;
      }

      await new Promise((r) => window.setTimeout(r, 420));
      const readback = await requestReadChunk(presetBankReadMem5Request(), 5, 0, 48);
      const matched = readback.length === 48 && readback.every((v, i) => v === merged48[i]);
      if (matched) {
        setLastPedalBank((prev) => {
          const basePresets: [Cb2Preset, Cb2Preset, Cb2Preset] = prev
            ? [
                { ...prev.presets[0], ordem: [...prev.presets[0].ordem] },
                { ...prev.presets[1], ordem: [...prev.presets[1].ordem] },
                { ...prev.presets[2], ordem: [...prev.presets[2].ordem] },
              ]
            : decodeFactory16Bank(Array.from(preBackup));
          basePresets[targetSlot] = presetToSave;
          return {
            bytes48: merged48,
            presets: basePresets,
          };
        });
        flashSaveStatus('Salvo');
        appendMidiLog(
          'RX',
          `Conferência mem 5 @0 (slot ${targetLetter}): 48/48 bytes confirmados (ACK=${ackStatus === null ? 'sem resposta' : ackStatus})`
        );
        setPedalBankMsg(
          `Preset ${targetLetter} gravado e confirmado no pedal (os outros 2 slots foram preservados intactos).`
        );
      } else {
        const slotSent = Array.from(merged48.slice(slotOff, slotOff + 13));
        const slotRead = readback.slice(slotOff, slotOff + 13);
        const diffs = Array.from(merged48)
          .map((v, i) => (readback[i] !== v ? i : -1))
          .filter((i) => i >= 0);
        flashSaveStatus('Falhou', 2600);
        appendMidiLog(
          'ERR',
          `Conferência mem 5 @0 (slot ${targetLetter}) divergiu (ACK=${ackStatus === null ? 'sem resposta' : ackStatus}, bytes: ${diffs.join(',')})`,
          `SLOT ${targetLetter} ENVIADO: ${formatHex(slotSent)} | LIDO: ${formatHex(slotRead)}`
        );
        setPedalBankMsg(
          `Não gravado no pedal: o slot ${targetLetter} voltou diferente na conferência (ACK=${ackStatus === null ? 'sem resposta' : ackStatus}). Enviado [${formatHex(slotSent)}] · Lido [${formatHex(slotRead)}].`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Falha ao salvar slot ${targetLetter}.`;
      flashSaveStatus('Erro', 2400);
      appendMidiLog('ERR', msg);
      setPedalBankMsg(`Erro ao salvar slot ${targetLetter} no pedal: ${msg}`);
    } finally {
      midiAckWaiterRef.current = null;
      pedalBankBusyRef.current = false;
      setPedalBankBusy(false);
    }
  }, [
    studio,
    midiConnected,
    readOnlyLock,
    deviceInfo,
    handleSendSysEx,
    requestReadChunk,
    waitForMidiAck,
    flashSaveStatus,
    appendMidiLog,
  ]);

  // Auto-sync em tempo real via mem 5 + 0x80000000 (bloqueado automaticamente em variantes não verificadas)
  useEffect(() => {
    const liveGate = checkWriteAllowedForDevice(deviceInfo, 'mem5_live');
    if (!midiConnected || readOnlyLock || !liveGate.allowed) {
      prevLiveMem5Ref.current = null;
      return;
    }
    const targetSlot = studio.slot;
    const next16 = encodeFactory16Preset(activePreset);
    const prev = prevLiveMem5Ref.current;

    const timer = window.setTimeout(() => {
      if (pedalBankBusyRef.current) return;
      if (!prev || prev.slot !== targetSlot) {
        const ok = handleSendSysEx(
          mem5LiveWritePresetRequest(targetSlot, next16),
          `Sync mem 5 Slot ${'ABC'[targetSlot]} (16 B)`
        );
        if (ok) prevLiveMem5Ref.current = { slot: targetSlot, bytes: next16 };
        return;
      }

      let changedCount = 0;
      for (let i = 0; i < 16; i++) {
        if (prev.bytes[i] !== next16[i]) changedCount++;
      }
      if (changedCount === 0) return;

      // Envia o quadro completo de 16 B em uma única transação SysEx para evitar
      // perda de pacotes ou dessincronia entre REV/DLY e as chaves SW IR/REV e SW MOD/DLY.
      const ok = handleSendSysEx(
        mem5LiveWritePresetRequest(targetSlot, next16),
        `Sync mem 5 Slot ${'ABC'[targetSlot]} (16 B · ${changedCount} alt.)`
      );
      if (ok) prevLiveMem5Ref.current = { slot: targetSlot, bytes: next16 };
    }, 65);

    return () => window.clearTimeout(timer);
  }, [midiConnected, readOnlyLock, deviceInfo, studio.slot, activePreset, handleSendSysEx]);

  const slotDiffs = useMemo(
    () => (lastPedalBank ? diffFactory16Banks(studio.presets, lastPedalBank.bytes48) : null),
    [studio.presets, lastPedalBank]
  );

  const handleDuplicateSlot = useCallback(
    (fromSlot: 0 | 1 | 2, toSlot: 0 | 1 | 2) => {
      if (fromSlot === toSlot) return;
      updateStudioWithUndo((prev) => ({
        ...prev,
        presets: duplicatePresetSlot(prev.presets, fromSlot, toSlot),
        slot: toSlot,
      }));
      setPedalBankMsg(
        `Slot ${'ABC'[fromSlot]} duplicado para ${'ABC'[toSlot]}. Use Desfazer para reverter.`
      );
    },
    [updateStudioWithUndo]
  );

  const handleSwapSlots = useCallback(
    (slotA: 0 | 1 | 2, slotB: 0 | 1 | 2) => {
      if (slotA === slotB) return;
      updateStudioWithUndo((prev) => ({
        ...prev,
        presets: swapPresetSlots(prev.presets, slotA, slotB),
      }));
      setPedalBankMsg(
        `Slots ${'ABC'[slotA]} e ${'ABC'[slotB]} trocados de posição. Use Desfazer para reverter.`
      );
    },
    [updateStudioWithUndo]
  );

  const handleRevertSlotFromPedal = useCallback(
    (targetSlot: 0 | 1 | 2) => {
      if (!lastPedalBank) return;
      const savedPreset = lastPedalBank.presets[targetSlot];
      updateStudioWithUndo((prev) => {
        const nextPresets: [Cb2Preset, Cb2Preset, Cb2Preset] = [
          prev.presets[0],
          prev.presets[1],
          prev.presets[2],
        ];
        nextPresets[targetSlot] = { ...savedPreset, ordem: [...savedPreset.ordem] };
        return { ...prev, presets: nextPresets };
      });
      setPedalBankMsg(
        `Slot ${'ABC'[targetSlot]} restaurado para o último estado lido/gravado do pedal (mem 5).`
      );
    },
    [lastPedalBank, updateStudioWithUndo]
  );

  const jumpToSituation = useCallback((sitId: string) => {
    setSelectedSituationId(sitId);
    setActiveTab('analysis');
  }, []);

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F1F5F9] flex flex-col">
      {/* TOP BAR (3 zonas limpas: Marca | Navegacao | Conectar Pedal) */}
      <header className="sticky top-0 z-30 bg-[#0B0E14]/95 backdrop-blur border-b border-[#252E3F]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 text-[#05120D] font-display font-bold flex items-center justify-center text-sm shrink-0">
              OR
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display font-bold text-sm sm:text-base tracking-tight truncate">
                  ORION Cube Studio
                </span>
                <span
                  title={t.alphaTooltip}
                  className="text-[10px] font-mono-tab font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-300 shrink-0"
                >
                  ALPHA
                </span>
              </div>
              <div className="text-[10px] font-mono-tab text-[#8E9BAE] hidden sm:block">
                {t.appSubtitle}
              </div>
            </div>
          </div>

          <nav aria-label={t.navMainAria} className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'studio', label: t.navStudio },
                { id: 'analysis', label: t.navAnalysis },
                { id: 'memory', label: t.navMemory },
                { id: 'midi', label: t.navMidi },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#1A212E] text-[#F1F5F9] border border-[#36435B]'
                      : 'text-[#8E9BAE] hover:text-white border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher locale={locale} onChange={handleChangeLocale} />
            <button
              type="button"
              onClick={() => {
                if (!midiConnected) {
                  void handleConnectMidi();
                } else {
                  handleDisconnectPedal();
                }
              }}
              title={midiConnected ? t.disconnectTitle : t.connectTitle}
              aria-label={midiConnected ? t.disconnect : t.connectPedal}
              className={`group h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors ${
                midiConnected
                  ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300 hover:bg-red-500/15 hover:border-red-500/60 hover:text-red-300'
                  : 'bg-[#F1F5F9] hover:bg-white border-transparent text-[#0B0E14]'
              }`}
            >
              {midiConnected ? (
                <span className="inline-grid items-center">
                  <span className="[grid-area:1/1] flex items-center gap-1.5 group-hover:opacity-0 transition-opacity">
                    <Radio className="w-3.5 h-3.5" />
                    {t.pedalConnected}
                  </span>
                  <span className="[grid-area:1/1] flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Power className="w-3.5 h-3.5" />
                    {t.disconnect}
                  </span>
                </span>
              ) : (
                <>
                  <Radio className="w-3.5 h-3.5" />
                  {t.connectPedal}
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* CONTEUDO PRINCIPAL */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4">
        {!midiConnected && !liveInput && !onboardingDismissed && (
          <OnboardingBanner
            locale={locale}
            onDismiss={handleDismissOnboarding}
          />
        )}
        {activeTab === 'studio' && (
          <StudioLinearView
            slot={studio.slot}
            onSlotChange={(s) => updateStudioWithUndo((p) => ({ ...p, slot: s }))}
            presets={studio.presets}
            activePreset={activePreset}
            onChangePreset={handleChangePreset}
            orion={studio.orion}
            onChangeOrion={handleChangeOrion}
            masterGlobal={studio.masterGlobal}
            onChangeMasterGlobal={(v) =>
              updateStudioWithUndo((p) => ({ ...p, masterGlobal: clampInt(v, 0, 127) }))
            }
            saidaMono={studio.saidaMono}
            onToggleSaidaMono={() =>
              updateStudioWithUndo((p) => ({ ...p, saidaMono: !p.saidaMono }))
            }
            canUndo={undoStack.length > 0}
            onUndo={handleUndo}
            onSave={handleSave}
            saveStatus={saveStatus}
            irSlots={irSlots}
            onUpdateIrSlot={handleUpdateIrSlot}
            onResetIrSlot={handleResetIrSlot}
            latencyHint={latencyHint}
            onChangeLatencyHint={handleChangeLatencyHint}
            audioDiagnostics={audioDiagnostics}
            audioOutputs={audioOutputs}
            selectedAudioOutputId={selectedAudioOutputId}
            onSelectAudioOutput={(id) => void handleSelectAudioOutput(id)}
            sinkSelectionSupported={sinkSelectionSupported}
            roundTripBusy={roundTripBusy}
            roundTripProbe={roundTripProbe}
            onMeasureRoundTripLatency={() => void handleMeasureRoundTripLatency()}
            isPlaying={isPlaying}
            liveInput={liveInput}
            audioInputs={audioInputs}
            selectedAudioInputId={selectedAudioInputId}
            onSelectAudioInput={(id) => void handleSelectAudioInput(id)}
            liveInputError={liveInputError}
            meters={meters}
            onTapTempo={handleTapTempo}
            onOpenStage={() => setStageOpen(true)}
            onOpenTuner={() => setTunerOpen(true)}
            onOpenFootswitches={() => setFootswitchOpen(true)}
            onJumpToSituation={jumpToSituation}
            midiConnected={midiConnected}
            readOnlyLock={readOnlyLock}
            onToggleReadOnlyLock={handleToggleReadOnlyLock}
            onSaveMem5Bank={() => void handleSaveMem5Bank()}
            onSaveActiveSlotToPedal={() => void handleSaveActiveSlotToPedal()}
            usbLoopback={usbLoopback}
            usbLoopbackBusy={usbLoopbackBusy}
            onToggleUsbLoopback={() => void handleToggleUsbLoopback()}
            onReadPedalBankMem5={() => void handleReadPedalBankMem5()}
            pedalBankBusy={pedalBankBusy}
            pedalBankMsg={pedalBankMsg}
            slotDiffs={slotDiffs}
            onDuplicateSlot={handleDuplicateSlot}
            onSwapSlots={handleSwapSlots}
            onRevertSlotFromPedal={lastPedalBank ? handleRevertSlotFromPedal : undefined}
            onImportBankFile={(f) => void handleImportBankFile(f)}
            locale={locale}
            irFlashBusy={irFlashBusy}
            irWriteStatus={irWriteStatus}
            lastIrSlotBackup={lastIrSlotBackup}
            onWriteIrFlashSlot={(slotNum, rec, label) =>
              void handleWriteIrFlashSlot(slotNum, rec, label, {
                requireFullSessionBackup: false,
              })
            }
            onRestoreIrSlotBackup={() => void handleRestoreIrSlotBackup()}
          />
        )}

        <Suspense
          fallback={
            <div className="bg-[#131822] border border-[#252E3F] rounded-xl p-8 text-center text-xs text-[#8E9BAE]">
              {t.loadingModule}
            </div>
          }
        >
          {activeTab === 'analysis' && (
            <AnalysisView
              selectedSituationId={selectedSituationId}
              onSelectSituation={setSelectedSituationId}
              onJumpToMemory={() => setActiveTab('memory')}
              onJumpToStudio={() => setActiveTab('studio')}
            />
          )}

          {activeTab === 'memory' && <MemoryMapView onJumpToSituation={jumpToSituation} />}

          {activeTab === 'midi' && (
            <MidiSysExView
              midiSupported={midiSupported}
              midiConnected={midiConnected}
              midiDeviceName={midiDeviceName}
              midiError={midiError}
              onConnectMidi={() => void handleConnectMidi()}
              onDisconnectMidi={handleDisconnectPedal}
              onSendSysEx={handleSendSysEx}
              readOnlyLock={readOnlyLock}
              onToggleReadOnlyLock={handleToggleReadOnlyLock}
              pedalHeader={pedalHeader}
              pedalMeter={pedalMeter}
              pedalIdentity={pedalIdentity}
              activePreset={activePreset}
              presets={studio.presets}
              orion={studio.orion}
              slot={studio.slot}
              masterGlobal={studio.masterGlobal}
              saidaMono={studio.saidaMono}
              logs={midiLogs}
              onClearLogs={() => setMidiLogs([])}
              onImportFullBank={handleImportFullBank}
              onJumpToSituation={jumpToSituation}
              flashBackup={flashBackup}
              onRunVariantProbe={() => void handleRunVariantProbe()}
              onRunDataBackup={() => void handleRunDataBackup()}
              onRunFullFlashBackup={() => void handleRunFullFlashBackup()}
              onCancelBackup={handleCancelBackup}
              midiInputs={midiInputs}
              midiOutputs={midiOutputs}
              selectedInId={selectedInId}
              selectedOutId={selectedOutId}
              onSelectMidiPorts={handleSelectMidiPorts}
              mem4Base={mem4Base}
              deviceInfo={deviceInfo}
              usbLoopback={usbLoopback}
              usbLoopbackBusy={usbLoopbackBusy}
              onReadDeviceInfo={() => void handleReadDeviceInfo()}
              onReadUsbLoopback={() => void handleReadUsbLoopback()}
              onToggleUsbLoopback={() => void handleToggleUsbLoopback()}
              onSaveMem5Bank={() => void handleSaveMem5Bank()}
              onReadPedalBankMem5={() => void handleReadPedalBankMem5()}
              pedalBankBusy={pedalBankBusy}
              pedalBankMsg={pedalBankMsg}
              irFlashReport={irFlashReport}
              irFlashBinaryReport={irFlashBinaryReport}
              irFlashBusy={irFlashBusy}
              onInspectIrFlash={() => void handleInspectIrFlashRegion()}
              onExportIrFlashDump={() => void handleExportIrFlashDump()}
              irSlots={irSlots}
              irWriteStatus={irWriteStatus}
              lastIrSlotBackup={lastIrSlotBackup}
              onWriteIrFlashSlot={(slotNum, rec, label) =>
                void handleWriteIrFlashSlot(slotNum, rec, label)
              }
              onRestoreIrSlotBackup={() => void handleRestoreIrSlotBackup()}
            />
          )}
        </Suspense>
      </main>

      {/* MODAIS DE PALCO, AFINADOR E PES (carregados sob demanda) */}
      <Suspense fallback={null}>
        {stageOpen && (
          <StageModal
            open={stageOpen}
            onClose={() => setStageOpen(false)}
            slot={studio.slot}
            onSlotChange={(s) => updateStudioWithUndo((p) => ({ ...p, slot: s }))}
            presets={studio.presets}
            activePreset={activePreset}
            orion={studio.orion}
            onToggleBoost={() => handleChangeOrion((o) => ({ ...o, boostOn: !o.boostOn }))}
            onToggleBlockBit={handleToggleBlockBit}
            onTapTempo={handleTapTempo}
            onOpenTuner={() => {
              setStageOpen(false);
              setTunerOpen(true);
            }}
            meters={meters}
          />
        )}

        {tunerOpen && (
          <TunerModal
            open={tunerOpen}
            onClose={() => setTunerOpen(false)}
            audioDeviceId={selectedAudioInputId}
          />
        )}

        {footswitchOpen && (
          <FootswitchModal
            open={footswitchOpen}
            onClose={() => setFootswitchOpen(false)}
            footswitches={studio.orion.footswitches}
            onChange={(nextFs) => handleChangeOrion((o) => ({ ...o, footswitches: nextFs }))}
            onSimulateAction={handleSimulateFootswitchAction}
          />
        )}
      </Suspense>
    </div>
  );
}
