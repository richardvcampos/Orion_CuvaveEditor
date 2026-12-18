import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Sliders,
  Terminal,
} from 'lucide-react';
import { buildFactoryIrSlots, type EngineMeters } from '../audio/dspEngine';
import {
  APP_VERSION,
  GITHUB_CLONE_URL,
  GITHUB_HARDWARE_REPORT_URL,
  GITHUB_ISSUES_URL,
  GITHUB_REPO_URL,
  LIVE_APP_URL,
} from '../config/site';
import {
  AMP_MODELS,
  ESTADO,
  cb2DefaultPreset,
  clampInt,
} from '../core/protocol';
import heroPedalImg from '../assets/images/cuvave-cube-baby-real.jpg';
import type { Cb2Preset, CustomIrSlot, OrionExtension } from '../types/cubebaby';
import { AnalysisView } from './AnalysisView';
import { MemoryMapView } from './MemoryMapView';
import { MidiSysExView, type FlashBackupState, type MidiLogEntry } from './MidiSysExView';
import { PedalArt } from './PedalArt';
import { StudioLinearView } from './StudioLinearView';

type ShowcaseScreenId = 'studio' | 'midi' | 'analysis' | 'memory' | 'stage';

const HERO_PEDAL_IMAGE = heroPedalImg;

const DEFAULT_PREVIEW_ORION: OrionExtension = {
  inputTrimDb: 0,
  adcCodecGain: 100,
  pickupProfile: 'humbucker',
  gateOn: true,
  gateThresholdDb: -54,
  compOn: false,
  compAmount: 35,
  compLevelDb: 0,
  boostOn: false,
  boostDb: 4,
  octOn: false,
  octSubMix: 0,
  octDryMix: 100,
  driveOn: true,
  driveModel: 'ts808',
  driveGain: 46,
  driveTone: 56,
  driveLevel: 72,
  delayWide: false,
  footswitches: {
    presetMode: {
      A: { tap: 'preset_a', hold: 'toggle_drive' },
      B: { tap: 'preset_b', hold: 'tap_tempo' },
      C: { tap: 'preset_c', hold: 'tuner' },
    },
    liveMode: {
      A: { tap: 'toggle_drive', hold: 'toggle_boost' },
      B: { tap: 'toggle_mod', hold: 'tap_tempo' },
      C: { tap: 'toggle_delay', hold: 'tuner' },
    },
    holdThresholdMs: 550,
  },
};

function createPreviewPresets(): [Cb2Preset, Cb2Preset, Cb2Preset] {
  const a = cb2DefaultPreset(0);
  a.nome = 'Preset A — Clean Studio';
  a.ampType = 1;
  a.ampGain = 32;
  a.ampBass = 56;
  a.ampMid = 54;
  a.ampTreble = 62;
  a.cabSlot = 2;
  a.ativos = 1 | 2 | 4 | 16;

  const b = cb2DefaultPreset(1);
  b.nome = 'Preset B — Crunch Emerald';
  b.ampType = 4;
  b.ampGain = 64;
  b.ampBass = 58;
  b.ampMid = 66;
  b.ampTreble = 60;
  b.cabSlot = 4;
  b.ativos = 1 | 2 | 8 | 16;

  const c = cb2DefaultPreset(2);
  c.nome = 'Preset C — Lead High Gain';
  c.ampType = 7;
  c.ampGain = 78;
  c.ampBass = 60;
  c.ampMid = 58;
  c.ampTreble = 64;
  c.cabSlot = 6;
  c.dlyMix = 34;
  c.ativos = 1 | 2 | 8 | 16;

  return [a, b, c];
}

const PREVIEW_METERS: EngineMeters = {
  inPeak: 0.44,
  outL: 0.52,
  outR: 0.49,
  inClip: false,
  outClip: false,
};

const PREVIEW_MIDI_LOGS: MidiLogEntry[] = [
  {
    id: 5,
    time: '14:22:09',
    dir: 'RX',
    summary: 'Banco mem 5 @0x0000 (48B) conferido: Slots A / B / C sincronizados',
    hex: 'F0 00 32 09 49 00 23 05 00 00 30 ... F7',
  },
  {
    id: 4,
    time: '14:22:08',
    dir: 'RX',
    summary: 'USB Loopback (mem 0 @0x3000): ON (0x01)',
    hex: 'F0 00 32 09 49 00 23 00 30 00 01 01 F7',
  },
  {
    id: 3,
    time: '14:22:08',
    dir: 'RX',
    summary: 'Info Modelo (mem 0 @0x2100): Cube Baby Guitar (0x4F06)',
    hex: 'F0 00 32 09 49 00 23 00 21 00 14 ... F7',
  },
  {
    id: 2,
    time: '14:22:07',
    dir: 'RX',
    summary: '0x11 Identidade verificada: "SINCO-CubeBaby" (Cuvave autorizada)',
    hex: 'F0 00 32 09 49 00 11 53 49 4E 43 4F 2D 43 75 62 65 42 61 62 79 F7',
  },
  {
    id: 1,
    time: '14:22:07',
    dir: 'INFO',
    summary: 'Conectado: IN="USB2.0 Device MIDI 1" · OUT="USB2.0 Device MIDI 1"',
  },
];

const PREVIEW_FLASH_BACKUP: FlashBackupState = {
  active: false,
  kind: null,
  phase: '',
  bytesDone: 0,
  bytesTotal: 0,
  error: '',
  probeReport: null,
  lastBackup: {
    fileName: 'cubebaby-dados-4f06-backup.bin',
    sizeBytes: 131072,
    crc16Hex: '0x9A4E',
    sha256Hex: 'a8510ac0f39e...c7b2',
    crcVariantMatch: 'Cube Baby Guitar 0x4F06 (leitura segura 0x23)',
  },
};

const SCREEN_TABS: {
  id: ShowcaseScreenId;
  label: string;
  shortTitle: string;
  summary: string;
}[] = [
  {
    id: 'studio',
    label: 'Studio Linear',
    shortTitle: 'Cadeia 48 kHz, LIVE mem 5 e Gravar A/B/C',
    summary:
      'Tela principal real do app: selecione blocos (Amp, Cab/IR, Mod, Delay, Reverb), gire os knobs, alterne entre modo LIVE com Sync Ao Vivo e modo PRESET com gravação A/B/C.',
  },
  {
    id: 'midi',
    label: 'Console MIDI SysEx',
    shortTitle: 'Verificação 0x11, USB Loopback e Backup Flash',
    summary:
      'Console real de comunicação Web MIDI SysEx com trava de segurança, controle de USB Loopback (mem 0 @0x3000), backup somente-leitura com SHA-256/CRC-16 e log TX/RX em hexadecimal.',
  },
  {
    id: 'analysis',
    label: 'Análise Técnica (11)',
    shortTitle: 'Engenharia reversa documentada em 11 cenários',
    summary:
      'Painel real de análise técnica detalhando evidências verificadas em bancada, restrições do DSP dual-core, protocolo SysEx e viabilidade de cada módulo.',
  },
  {
    id: 'memory',
    label: 'Memória & CPU',
    shortTitle: 'Mapa de mem 0 / mem 4 / mem 5 e orçamento DSP',
    summary:
      'Explorador real de regiões de memória Flash/RAM classificadas por nível de segurança e comparativo de carga de CPU dos blocos de áudio.',
  },
  {
    id: 'stage',
    label: 'Palco, Afinador & FS',
    shortTitle: 'Visão de palco, afinador Cuvave e footswitches',
    summary:
      'Ferramentas complementares integradas ao Studio: modo palco de alto contraste, afinador cromático travado na entrada USB da Cuvave e mapeamento dos 3 footswitches.',
  },
];

const VERIFICATION_ROWS = [
  {
    item: 'Conexão automática e desconexão manual (USB-MIDI + Áudio)',
    scope: 'Cube Baby Guitar (0x4F06)',
    status: 'Testado em Alpha',
    detail: 'Valida resposta 0x11 e bloqueia microfone interno, webcam e alias default.',
  },
  {
    item: 'Leitura automática dos 3 presets (A / B / C) via mem 5',
    scope: 'mem 5 @0x0000 (48 bytes)',
    status: 'Testado em Alpha',
    detail: 'Sincroniza os 3 bancos do pedal assim que a Cuvave é detectada.',
  },
  {
    item: 'Edição ao vivo (modo LIVE) e gravação permanente A / B / C',
    scope: 'mem 5 + readback 48B',
    status: 'Testado em Alpha',
    detail: 'Inclui barra de confirmação, snapshot pré-gravação e leitura de conferência.',
  },
  {
    item: 'Controle do USB Loopback de monitoramento',
    scope: 'mem 0 @0x3000',
    status: 'Testado em Alpha',
    detail: 'Alterna o loopback interno do pedal diretamente pela interface.',
  },
  {
    item: 'Backup somente-leitura de Flash/Dados com SHA-256 e CRC-16',
    scope: 'Opcode 0x23',
    status: 'Testado em Alpha',
    detail: 'Opcodes destrutivos 0x21 e 0x24 bloqueados em código.',
  },
  {
    item: 'Motor DSP 48 kHz ao vivo + conversão de IRs para Fase Mínima',
    scope: 'Web Audio API (Navegador)',
    status: 'Experimental',
    detail: 'Roda localmente no navegador; gravação de IR binário na Flash segue desabilitada.',
  },
  {
    item: 'Outras variantes (Cube Baby Bass, Acoustic, Blackbox)',
    scope: 'Não validado em bancada',
    status: 'Não testado',
    detail: 'Envie um Relato de Hardware no GitHub para ajudar a mapear outras revisões.',
  },
];

export const LandingPage: React.FC = () => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [activeScreen, setActiveScreen] = useState<ShowcaseScreenId>('studio');
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Interactive local-only demo state for the real embedded screens (never touches hardware)
  const [previewMode, setPreviewMode] = useState<'preset' | 'pedal'>('pedal');
  const [previewSlot, setPreviewSlot] = useState<0 | 1 | 2>(1);
  const [previewPresets, setPreviewPresets] = useState<[Cb2Preset, Cb2Preset, Cb2Preset]>(() =>
    createPreviewPresets()
  );
  const [previewOrion, setPreviewOrion] = useState<OrionExtension>(DEFAULT_PREVIEW_ORION);
  const [previewMaster, setPreviewMaster] = useState(104);
  const [previewMono, setPreviewMono] = useState(false);
  const [previewIrSlots, setPreviewIrSlots] = useState<CustomIrSlot[]>(() => buildFactoryIrSlots());
  const [previewLock, setPreviewLock] = useState(false);
  const [previewLiveSync, setPreviewLiveSync] = useState(true);
  const [previewLoopback, setPreviewLoopback] = useState<boolean>(true);
  const [previewBankMsg, setPreviewBankMsg] = useState(
    'Prévia visual interativa — clique em "Testar Online (Alpha)" para conectar sua Cuvave no app oficial.'
  );
  const [previewSituationId, setPreviewSituationId] = useState('sit-01');
  const [previewTunerNote, setPreviewTunerNote] = useState<'E2' | 'A2' | 'D3' | 'G3' | 'B3' | 'E4'>('A2');

  const activePreviewPreset = previewPresets[previewSlot];
  const currentScreenMeta = useMemo(
    () => SCREEN_TABS.find((s) => s.id === activeScreen) ?? SCREEN_TABS[0],
    [activeScreen]
  );

  const cloneCommands = `git clone ${GITHUB_CLONE_URL}\ncd Orion_CuvaveEditor\nnpm install && npm run dev`;

  const handleCopyCommands = async () => {
    try {
      await navigator.clipboard.writeText(cloneCommands);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      setCopiedCmd(false);
    }
  };

  const handlePreviewPresetChange = (updater: (prev: Cb2Preset) => Cb2Preset) => {
    setPreviewPresets((prev) => {
      const next: [Cb2Preset, Cb2Preset, Cb2Preset] = [prev[0], prev[1], prev[2]];
      next[previewSlot] = updater(prev[previewSlot]);
      return next;
    });
  };

  const previewAmpName =
    AMP_MODELS.find((m) => m.id === activePreviewPreset.ampType)?.name || 'Cali JP B';

  return (
    <div className="min-h-screen bg-[#070B0A] text-[#ECFDF5] selection:bg-emerald-500/30 selection:text-emerald-100">
      {/* TOP BAR — Strict 3-zone contract: Wordmark | 4 single-line links | 1 Primary CTA */}
      <header className="sticky top-0 z-40 bg-[#070B0A]/92 backdrop-blur border-b border-[#1A2923]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#topo"
            className="font-display font-bold text-base sm:text-lg tracking-tight text-[#ECFDF5] whitespace-nowrap shrink-0"
          >
            ORION Cube Studio
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#94A89F]"
          >
            <a
              href="#telas"
              className="hover:text-[#ECFDF5] hover:underline underline-offset-4 decoration-emerald-500/70 transition-colors whitespace-nowrap shrink-0"
            >
              Telas Reais
            </a>
            <a
              href="#recursos"
              className="hover:text-[#ECFDF5] hover:underline underline-offset-4 decoration-emerald-500/70 transition-colors whitespace-nowrap shrink-0"
            >
              Recursos
            </a>
            <a
              href="#seguranca"
              className="hover:text-[#ECFDF5] hover:underline underline-offset-4 decoration-emerald-500/70 transition-colors whitespace-nowrap shrink-0"
            >
              Validação Alpha
            </a>
            <a
              href="#como-testar"
              className="hover:text-[#ECFDF5] hover:underline underline-offset-4 decoration-emerald-500/70 transition-colors whitespace-nowrap shrink-0"
            >
              Como Testar
            </a>
          </nav>

          <a
            href={LIVE_APP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120D] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            Testar Online
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      <main id="topo">
        {/* HERO — Split 2-column with dominant focal hardware visual + 4-column quantitative spec strip */}
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tab text-[#8FA89E] mb-5">
                <span className="text-amber-300 font-medium">Alpha {APP_VERSION}</span>
                <span aria-hidden="true">·</span>
                <span>Cuvave / M-Vave Cube Baby (0x4F06)</span>
                <span aria-hidden="true">·</span>
                <span>Licença MIT</span>
              </div>

              <h1
                className="font-display font-bold tracking-tight text-[#F3FAF7] leading-[1.08] mb-5"
                style={{
                  fontSize: 'clamp(2.25rem, 4.1vw, 3.6rem)',
                  textWrap: 'balance',
                }}
              >
                Editor Web MIDI e estúdio DSP 48 kHz para a sua Cube Baby.
              </h1>

              <p className="text-base text-[#A2B5AD] leading-relaxed max-w-[60ch] mb-8">
                Edite presets ao vivo via <span className="font-mono-tab text-[#DCEEE7]">mem 5</span>,
                grave nos bancos <span className="font-mono-tab text-[#DCEEE7]">A / B / C</span> com
                leitura de conferência automática, controle o USB Loopback e monitore sua guitarra em
                48 kHz com IRs de fase mínima direto no navegador — sem instalar drivers.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={LIVE_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-6 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120D] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  Testar Online (Alpha)
                  <ExternalLink className="w-4 h-4" />
                </a>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-5 rounded-lg border border-[#243830] bg-[#0D1512] hover:border-emerald-500/60 hover:text-white text-[#D2E4DC] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  Baixar / Contribuir no GitHub
                  <ArrowUpRight className="w-4 h-4" />
                </a>
              </div>

              <p className="mt-5 text-xs text-[#7D948B] max-w-[58ch]">
                Software em fase Alpha experimental. Recomendamos exportar um backup somente-leitura
                da Flash/Dados antes de gravar novos presets no pedal físico.
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] sm:min-h-[350px] rounded-2xl overflow-hidden border border-[#1E2E28] bg-[#0D1512] flex flex-col">
                <div className="flex-1 bg-white flex items-center justify-center p-4 sm:p-6">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_PEDAL_IMAGE}
                      alt="Foto real da pedaleira Cuvave Cube Baby com os controles Volume, IR Cab, Reverb, Mix, FB, Time, Mod, Tone, Gain, Type e footswitches A, B e C"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full max-h-[290px] sm:max-h-[320px] object-contain"
                    />
                  ) : (
                    <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center p-8 bg-[#0A110F] text-center">
                      <Sliders className="w-10 h-10 text-emerald-400 mb-3" />
                      <div className="font-display font-bold text-lg text-[#ECFDF5]">
                        ORION Cube Studio
                      </div>
                      <p className="text-xs text-[#8FA89E] mt-1">
                        Bancada Web MIDI SysEx &amp; DSP 48 kHz para Cuvave Cube Baby
                      </p>
                    </div>
                  )}
                </div>

                <div className="bg-[#0B1210] border-t border-[#1E2E28] px-5 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tab">
                    <span className="text-[#E6F4EE] font-medium">
                      Cuvave Cube Baby Guitar · 0x4F06
                    </span>
                    <span className="text-emerald-300">Web MIDI SysEx + Áudio USB 48 kHz</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column quantitative specification strip */}
          <div className="mt-10 pt-8 border-t border-[#1A2923] grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <div className="font-mono-tab text-lg sm:text-xl font-semibold text-[#ECFDF5]">
                48 kHz Estéreo
              </div>
              <p className="text-xs text-[#8FA89E] mt-1">
                Motor DSP ao vivo no navegador com suporte a IRs de fase mínima.
              </p>
            </div>
            <div>
              <div className="font-mono-tab text-lg sm:text-xl font-semibold text-[#ECFDF5]">
                mem 5 · 48 bytes
              </div>
              <p className="text-xs text-[#8FA89E] mt-1">
                Leitura automática, edição ao vivo e gravação A/B/C com readback.
              </p>
            </div>
            <div>
              <div className="font-mono-tab text-lg sm:text-xl font-semibold text-emerald-400">
                0x11 Verificado
              </div>
              <p className="text-xs text-[#8FA89E] mt-1">
                Conexão exclusiva para Cuvave; bloqueia microfone e outras portas.
              </p>
            </div>
            <div>
              <div className="font-mono-tab text-lg sm:text-xl font-semibold text-[#ECFDF5]">
                0x21 / 0x24 Bloqueados
              </div>
              <p className="text-xs text-[#8FA89E] mt-1">
                Opcodes destrutivos de apagamento travados na camada de protocolo.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 01 — TODAS AS TELAS REAIS DA INTERFACE (Live Interactive Real Components) */}
        <section id="telas" className="border-t border-[#1A2923] bg-[#0A100E] py-16 lg:py-24">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
              <div>
                <p className="text-xs font-mono-tab text-emerald-400 mb-2">
                  Interface real em execução · Sem mockups estáticos
                </p>
                <h2
                  className="font-display font-bold tracking-tight text-[#F3FAF7] text-2xl sm:text-4xl"
                  style={{ textWrap: 'balance' }}
                >
                  01. Todas as telas reais do ORION Cube Studio
                </h2>
                <p className="text-sm sm:text-base text-[#9BB0A7] mt-2 max-w-[68ch]">
                  Explore abaixo as cinco telas reais da aplicação em modo de prévia interativa.
                  Você pode alternar abas, clicar nos pedais e girar knobs sem alterar o pedal
                  físico.
                </p>
              </div>

              <a
                href={LIVE_APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-4 rounded-lg border border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start lg:self-auto transition-colors"
              >
                Testar app completo online
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>

            {/* Interactive Segmented Control for All 5 Real Screens */}
            <div
              role="tablist"
              aria-label="Telas reais da interface"
              className="flex items-center gap-1.5 p-1.5 rounded-xl bg-[#0D1512] border border-[#1E2E28] overflow-x-auto mb-6"
            >
              {SCREEN_TABS.map((screen) => {
                const active = activeScreen === screen.id;
                return (
                  <button
                    key={screen.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveScreen(screen.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-emerald-500 text-[#05120D] font-semibold'
                        : 'text-[#9BB0A7] hover:text-[#ECFDF5] hover:bg-[#14201C]'
                    }`}
                  >
                    {screen.label}
                  </button>
                );
              })}
            </div>

            {/* Real Application Screen Frame */}
            <div className="rounded-2xl border border-[#1E2E28] bg-[#0B0E14] overflow-hidden">
              <div className="px-4 sm:px-5 py-3 border-b border-[#1E2B26] bg-[#0E1513] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-[#ECFDF5] truncate">
                    {currentScreenMeta.label} — {currentScreenMeta.shortTitle}
                  </div>
                  <p className="text-xs text-[#8FA89E] mt-0.5">{currentScreenMeta.summary}</p>
                </div>
                <span className="text-xs font-mono-tab text-emerald-300 whitespace-nowrap shrink-0">
                  Prévia Interativa · {APP_VERSION}
                </span>
              </div>

              <div className="p-4 sm:p-5 max-h-[760px] overflow-y-auto bg-[#0B0E14]">
                {activeScreen === 'studio' && (
                  <StudioLinearView
                    mode={previewMode}
                    onModeChange={(m) => {
                      setPreviewMode(m);
                      setPreviewLiveSync(m === 'pedal');
                    }}
                    slot={previewSlot}
                    onSlotChange={setPreviewSlot}
                    presets={previewPresets}
                    activePreset={activePreviewPreset}
                    onChangePreset={handlePreviewPresetChange}
                    orion={previewOrion}
                    onChangeOrion={(updater) => setPreviewOrion((prev) => updater(prev))}
                    masterGlobal={previewMaster}
                    onChangeMasterGlobal={(v) => setPreviewMaster(clampInt(v, 0, 127))}
                    saidaMono={previewMono}
                    onToggleSaidaMono={() => setPreviewMono((v) => !v)}
                    canUndo={false}
                    onUndo={() => {}}
                    onSave={() =>
                      setPreviewBankMsg(
                        'Preset salvo na prévia local. Para salvar na pedaleira, abra o Studio ou rode via GitHub.'
                      )
                    }
                    saveStatus=""
                    irSlots={previewIrSlots}
                    onUpdateIrSlot={(slotObj) =>
                      setPreviewIrSlots((prev) =>
                        prev.map((item) => (item.slot === slotObj.slot ? slotObj : item))
                      )
                    }
                    isPlaying={true}
                    liveInput={true}
                    audioInputs={[{ deviceId: 'preview-cuvave', label: 'USB2.0 Device Analog Stereo (Cuvave)' }]}
                    selectedAudioInputId="preview-cuvave"
                    onSelectAudioInput={() => {}}
                    liveInputError=""
                    meters={PREVIEW_METERS}
                    onTapTempo={() =>
                      handlePreviewPresetChange((p) => ({
                        ...p,
                        dlyBpm: p.dlyBpm >= 140 ? 96 : p.dlyBpm + 8,
                        dlyFlags: p.dlyFlags | 2,
                      }))
                    }
                    onOpenStage={() => setActiveScreen('stage')}
                    onOpenTuner={() => setActiveScreen('stage')}
                    onOpenFootswitches={() => setActiveScreen('stage')}
                    onJumpToSituation={(id) => {
                      setPreviewSituationId(id);
                      setActiveScreen('analysis');
                    }}
                    midiConnected={true}
                    readOnlyLock={previewLock}
                    onToggleReadOnlyLock={() => setPreviewLock((v) => !v)}
                    pedalLiveSync={previewLiveSync}
                    onTogglePedalLiveSync={() => setPreviewLiveSync((v) => !v)}
                    onSendMem5LiveNow={() =>
                      setPreviewBankMsg('Simulação: pacote mem 5 ao vivo preparado para envio ao pedal.')
                    }
                    onSaveMem5Bank={() =>
                      setPreviewBankMsg(
                        'Simulação de gravação A/B/C concluída. Conecte a Cuvave no Studio para gravar no hardware.'
                      )
                    }
                    usbLoopback={previewLoopback}
                    usbLoopbackBusy={false}
                    onToggleUsbLoopback={() => setPreviewLoopback((v) => !v)}
                    onReadPedalBankMem5={() =>
                      setPreviewBankMsg('Simulação: 3 presets (A / B / C) lidos de mem 5 @0x0000.')
                    }
                    pedalBankBusy={false}
                    pedalBankMsg={previewBankMsg}
                    onImportBankFile={() => {}}
                  />
                )}

                {activeScreen === 'midi' && (
                  <MidiSysExView
                    midiSupported={true}
                    midiConnected={true}
                    midiDeviceName="USB2.0 Device MIDI 1"
                    midiError=""
                    onConnectMidi={() => {}}
                    onDisconnectMidi={() => {}}
                    onSendSysEx={() => true}
                    readOnlyLock={previewLock}
                    onToggleReadOnlyLock={() => setPreviewLock((v) => !v)}
                    pedalHeader={null}
                    pedalMeter={null}
                    pedalIdentity="SINCO-CubeBaby"
                    activePreset={activePreviewPreset}
                    presets={previewPresets}
                    orion={previewOrion}
                    slot={previewSlot}
                    mode={previewMode}
                    masterGlobal={previewMaster}
                    saidaMono={previewMono}
                    logs={PREVIEW_MIDI_LOGS}
                    onClearLogs={() => {}}
                    onImportFullBank={() => {}}
                    onJumpToSituation={(id) => {
                      setPreviewSituationId(id);
                      setActiveScreen('analysis');
                    }}
                    flashBackup={PREVIEW_FLASH_BACKUP}
                    onRunVariantProbe={() => {}}
                    onRunDataBackup={() => {}}
                    onRunFullFlashBackup={() => {}}
                    onCancelBackup={() => {}}
                    midiInputs={[{ id: 'in-1', name: 'USB2.0 Device MIDI 1' }]}
                    midiOutputs={[{ id: 'out-1', name: 'USB2.0 Device MIDI 1' }]}
                    selectedInId="in-1"
                    selectedOutId="out-1"
                    onSelectMidiPorts={() => {}}
                    mem4Base={ESTADO.base}
                    deviceInfo={{
                      version: 1,
                      chipId: 0x4f06,
                      chipName: 'Cube Baby Guitar (0x4F06)',
                      blockSize: 4096,
                      layoutA: 0x000000,
                      layoutB: 0x010000,
                      irBase: 0x020000,
                    }}
                    usbLoopback={previewLoopback}
                    usbLoopbackBusy={false}
                    pedalLiveSync={previewLiveSync}
                    onTogglePedalLiveSync={() => setPreviewLiveSync((v) => !v)}
                    onReadDeviceInfo={() => {}}
                    onReadUsbLoopback={() => {}}
                    onToggleUsbLoopback={() => setPreviewLoopback((v) => !v)}
                    onSendMem5LiveNow={() => {}}
                    onSaveMem5Bank={() => {}}
                    onReadPedalBankMem5={() => {}}
                    pedalBankBusy={false}
                    pedalBankMsg={previewBankMsg}
                  />
                )}

                {activeScreen === 'analysis' && (
                  <AnalysisView
                    selectedSituationId={previewSituationId}
                    onSelectSituation={setPreviewSituationId}
                    onJumpToMemory={() => setActiveScreen('memory')}
                    onJumpToStudio={() => setActiveScreen('studio')}
                  />
                )}

                {activeScreen === 'memory' && (
                  <MemoryMapView
                    onJumpToSituation={(id) => {
                      setPreviewSituationId(id);
                      setActiveScreen('analysis');
                    }}
                  />
                )}

                {activeScreen === 'stage' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Stage Mode real visual */}
                    <div className="lg:col-span-7 rounded-xl border border-[#252E3F] bg-[#131822] p-5 flex flex-col justify-between gap-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-mono-tab text-emerald-400">
                            Modo Palco · Alto Contraste
                          </div>
                          <h3 className="font-display text-2xl font-bold text-[#F1F5F9] mt-1">
                            {activePreviewPreset.nome}
                          </h3>
                          <p className="text-xs text-[#8E9BAE] mt-0.5">
                            Amp: {previewAmpName} · IR Slot #{activePreviewPreset.cabSlot} ·{' '}
                            {activePreviewPreset.dlyBpm} BPM
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(['A', 'B', 'C'] as const).map((letter, idx) => (
                            <button
                              key={letter}
                              type="button"
                              onClick={() => setPreviewSlot(idx as 0 | 1 | 2)}
                              className={`w-10 h-10 rounded-lg font-display font-bold text-base border transition-colors ${
                                previewSlot === idx
                                  ? 'bg-emerald-500 border-emerald-400 text-[#05120D]'
                                  : 'bg-[#0B0E14] border-[#252E3F] text-[#94A3B8] hover:text-white'
                              }`}
                            >
                              {letter}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 overflow-x-auto py-3 px-2 rounded-xl bg-[#0B0E14] border border-[#1E2736]">
                        <PedalArt
                          block="amp"
                          active={Boolean(activePreviewPreset.ativos & 1)}
                          labelTag={`AMP ${activePreviewPreset.ampType}`}
                        />
                        <PedalArt
                          block="cab"
                          active={Boolean(activePreviewPreset.ativos & 2)}
                          labelTag={`IR ${activePreviewPreset.cabSlot}`}
                        />
                        <PedalArt
                          block="mod"
                          active={Boolean(activePreviewPreset.ativos & 4)}
                          labelTag="MOD"
                        />
                        <PedalArt
                          block="delay"
                          active={Boolean(activePreviewPreset.ativos & 8)}
                          labelTag="DLY"
                        />
                        <PedalArt
                          block="reverb"
                          active={Boolean(activePreviewPreset.ativos & 16)}
                          labelTag="REV"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-center">
                        {[
                          { fs: 'FS 1', short: 'Preset A', long: 'Drive On/Off' },
                          { fs: 'FS 2', short: 'Preset B', long: 'Tap Tempo' },
                          { fs: 'FS 3', short: 'Preset C', long: 'Afinador' },
                        ].map((item) => (
                          <div
                            key={item.fs}
                            className="rounded-lg bg-[#0B0E14] border border-[#252E3F] p-3"
                          >
                            <div className="font-mono-tab text-xs text-emerald-400 font-semibold">
                              {item.fs}
                            </div>
                            <div className="text-xs font-semibold text-[#F1F5F9] mt-1">
                              {item.short}
                            </div>
                            <div className="text-[11px] text-[#8E9BAE] mt-0.5">
                              Segurar: {item.long}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Chromatic Tuner preview */}
                    <div className="lg:col-span-5 rounded-xl border border-[#252E3F] bg-[#131822] p-5 flex flex-col justify-between gap-5">
                      <div>
                        <div className="text-xs font-mono-tab text-emerald-400">
                          Afinador Cromático (Entrada Cuvave)
                        </div>
                        <p className="text-xs text-[#8E9BAE] mt-1">
                          Usa exclusivamente a entrada USB da Cuvave (48 kHz) com detecção de pitch
                          por autocorrelação.
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#0B0E14] border border-[#252E3F] py-6 px-4 text-center">
                        <div className="font-display text-5xl font-bold text-emerald-400 font-mono-tab">
                          {previewTunerNote}
                        </div>
                        <div className="text-xs font-mono-tab text-[#9BB0A7] mt-2">
                          0.0 cents · Afinado (440 Hz)
                        </div>
                        <div className="mt-4 h-2 rounded-full bg-[#18222C] relative overflow-hidden">
                          <div className="absolute left-1/2 top-0 bottom-0 w-1 -translate-x-1/2 bg-emerald-400" />
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-[#8E9BAE] mb-2">
                          Simule uma corda de referência:
                        </div>
                        <div className="grid grid-cols-6 gap-1.5">
                          {(['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] as const).map((note) => (
                            <button
                              key={note}
                              type="button"
                              onClick={() => setPreviewTunerNote(note)}
                              className={`h-9 rounded-lg font-mono-tab text-xs font-semibold border transition-colors ${
                                previewTunerNote === note
                                  ? 'bg-emerald-500 border-emerald-400 text-[#05120D]'
                                  : 'bg-[#0B0E14] border-[#252E3F] text-[#CBD5E1] hover:border-emerald-500/50'
                              }`}
                            >
                              {note}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 5-Screen Quick Overview Index */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {SCREEN_TABS.map((screen, index) => {
                const selected = activeScreen === screen.id;
                return (
                  <button
                    key={screen.id}
                    type="button"
                    onClick={() => setActiveScreen(screen.id)}
                    className={`text-left p-4 rounded-xl border transition-colors ${
                      selected
                        ? 'bg-[#101C18] border-emerald-500/60 text-[#ECFDF5]'
                        : 'bg-[#0D1512] border-[#1B2A24] text-[#9BB0A7] hover:border-[#2C4239] hover:text-[#ECFDF5]'
                    }`}
                  >
                    <div className="text-xs font-mono-tab text-emerald-400">
                      0{index + 1}. {screen.label}
                    </div>
                    <div className="text-xs mt-1.5 leading-snug text-[#B8CBC3]">
                      {screen.shortTitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 02 — RECURSOS DO PRODUTO (Asymmetric Bento Grid) */}
        <section id="recursos" className="border-t border-[#1A2923] py-16 lg:py-24">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-mono-tab text-emerald-400 mb-2">
                Construído a partir do protocolo real da Cube Baby
              </p>
              <h2
                className="font-display font-bold tracking-tight text-[#F3FAF7] text-2xl sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                02. Recursos pensados para bancada e guitarra ao vivo
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <article className="lg:col-span-7 rounded-2xl border border-[#1E2E28] bg-[#0D1512] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="text-xs font-mono-tab text-emerald-400 mb-2">
                    01. Edição ao vivo &amp; Banco A / B / C
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F3FAF7]">
                    Sincronização em tempo real no modo LIVE e gravação segura com readback
                  </h3>
                  <p className="text-sm text-[#9BB0A7] leading-relaxed mt-3 max-w-[60ch]">
                    Ao conectar a Cuvave, o aplicativo lê automaticamente os 3 presets (A, B e C) em{' '}
                    <span className="font-mono-tab text-[#DCEEE7]">mem 5</span>. No modo LIVE, cada
                    ajuste de knob pode ser refletido ao vivo no pedal; no modo PRESET, o botão{' '}
                    <strong className="text-[#ECFDF5] font-semibold">Gravar A/B/C</strong> faz
                    snapshot prévio, grava o banco e confere os 48 bytes de volta.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tab text-[#8FA89E] pt-4 border-t border-[#1A2923]">
                  <span>Leitura automática ao conectar</span>
                  <span aria-hidden="true">·</span>
                  <span>Confirmação explícita</span>
                  <span aria-hidden="true">·</span>
                  <span>Conferência de 48 bytes</span>
                </div>
              </article>

              <article className="lg:col-span-5 rounded-2xl border border-[#1E2E28] bg-[#0D1512] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="text-xs font-mono-tab text-emerald-400 mb-2">
                    02. Conexão exclusiva Cuvave
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F3FAF7]">
                    Zero fallback para microfone ou outra interface
                  </h3>
                  <p className="text-sm text-[#9BB0A7] leading-relaxed mt-3">
                    Tanto o USB-MIDI (com verificação de identidade{' '}
                    <span className="font-mono-tab text-[#DCEEE7]">0x11</span>) quanto o áudio ao
                    vivo aceitam exclusivamente a Cuvave / Cube Baby. Se o cabo soltar, o áudio para
                    na hora e aguarda o retorno da pedaleira. Um clique no botão superior desconecta
                    tudo manualmente.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tab text-[#8FA89E] pt-4 border-t border-[#1A2923]">
                  <span>Handshake 0x11</span>
                  <span aria-hidden="true">·</span>
                  <span>Conectar / Desconectar</span>
                </div>
              </article>

              <article className="lg:col-span-5 rounded-2xl border border-[#1E2E28] bg-[#0D1512] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="text-xs font-mono-tab text-emerald-400 mb-2">
                    03. Áudio 48 kHz &amp; Fase Mínima
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F3FAF7]">
                    Motor DSP linear no navegador com loader de IRs
                  </h3>
                  <p className="text-sm text-[#9BB0A7] leading-relaxed mt-3">
                    Processa sua guitarra ao vivo em 48 kHz estéreo com reamostragem e conversão
                    para fase mínima em Impulse Responses <span className="font-mono-tab">.wav</span>,
                    além de extensões pré-FX ORION (Gate, Compressor, Boost e Drive) e afinador
                    cromático dedicado.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tab text-[#8FA89E] pt-4 border-t border-[#1A2923]">
                  <span>Web Audio 48 kHz</span>
                  <span aria-hidden="true">·</span>
                  <span>IR Fase Mínima</span>
                  <span aria-hidden="true">·</span>
                  <span>Afinador Cuvave</span>
                </div>
              </article>

              <article className="lg:col-span-7 rounded-2xl border border-[#1E2E28] bg-[#0D1512] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="text-xs font-mono-tab text-emerald-400 mb-2">
                    04. USB Loopback, Backup &amp; Trava de Protocolo
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F3FAF7]">
                    Controle do registro 0x3000 e backup somente-leitura com integridade SHA-256
                  </h3>
                  <p className="text-sm text-[#9BB0A7] leading-relaxed mt-3 max-w-[62ch]">
                    Ligue ou desligue o USB Loopback (
                    <span className="font-mono-tab text-[#DCEEE7]">mem 0 @0x3000</span>) sem abrir o
                    CubeSuite, faça dump completo ou de dados da Flash em modo somente-leitura (
                    <span className="font-mono-tab text-[#DCEEE7]">0x23</span>) com manifesto
                    CRC-16/SHA-256 e conte com bloqueio fixo em código contra os opcodes destrutivos{' '}
                    <span className="font-mono-tab text-[#DCEEE7]">0x21</span> e{' '}
                    <span className="font-mono-tab text-[#DCEEE7]">0x24</span>.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tab text-[#8FA89E] pt-4 border-t border-[#1A2923]">
                  <span>mem 0 @0x3000</span>
                  <span aria-hidden="true">·</span>
                  <span>Backup SHA-256 / CRC-16</span>
                  <span aria-hidden="true">·</span>
                  <span>100% local no navegador</span>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* SECTION 03 — TRANSPARÊNCIA ALPHA & MATRIZ DE VALIDAÇÃO EM HARDWARE */}
        <section id="seguranca" className="border-t border-[#1A2923] bg-[#0A100E] py-16 lg:py-24">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
              <div className="max-w-2xl">
                <p className="text-xs font-mono-tab text-amber-300 mb-2">
                  Transparência total · Release {APP_VERSION}
                </p>
                <h2
                  className="font-display font-bold tracking-tight text-[#F3FAF7] text-2xl sm:text-4xl"
                  style={{ textWrap: 'balance' }}
                >
                  03. O que já foi validado em pedal real nesta fase Alpha
                </h2>
                <p className="text-sm sm:text-base text-[#9BB0A7] mt-2">
                  Todos os testes de hardware até o momento foram conduzidos em uma{' '}
                  <strong className="text-[#ECFDF5] font-semibold">
                    Cuvave Cube Baby Guitar (0x4F06)
                  </strong>
                  . Outras revisões de hardware ainda precisam de relatos da comunidade.
                </p>
              </div>
              <a
                href={GITHUB_HARDWARE_REPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-emerald-400 hover:text-emerald-300 hover:underline underline-offset-4 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                Enviar relato do seu pedal no GitHub
                <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>

            <div className="rounded-2xl border border-[#1E2E28] bg-[#0D1512] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#1E2E28] text-xs font-mono-tab text-[#8FA89E]">
                      <th className="py-3.5 px-5 font-medium">Capacidade</th>
                      <th className="py-3.5 px-5 font-medium">Escopo Técnico</th>
                      <th className="py-3.5 px-5 font-medium">Status Alpha</th>
                      <th className="py-3.5 px-5 font-medium">Observação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#182520] text-sm">
                    {VERIFICATION_ROWS.map((row) => (
                      <tr key={row.item} className="hover:bg-[#111C18] transition-colors">
                        <td className="py-3.5 px-5 font-medium text-[#ECFDF5]">{row.item}</td>
                        <td className="py-3.5 px-5 font-mono-tab text-xs text-[#9BB0A7] whitespace-nowrap">
                          {row.scope}
                        </td>
                        <td className="py-3.5 px-5 font-mono-tab text-xs whitespace-nowrap">
                          <span
                            className={
                              row.status === 'Testado em Alpha'
                                ? 'text-emerald-400 font-semibold'
                                : row.status === 'Experimental'
                                  ? 'text-amber-300 font-semibold'
                                  : 'text-[#8FA89E]'
                            }
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-xs text-[#9BB0A7]">{row.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 04 — TESTAR ONLINE OU BAIXAR NO GITHUB (Conversion Block) */}
        <section id="como-testar" className="border-t border-[#1A2923] py-16 lg:py-24">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-mono-tab text-emerald-400 mb-2">
                Dois caminhos simples · Tudo a partir daqui
              </p>
              <h2
                className="font-display font-bold tracking-tight text-[#F3FAF7] text-2xl sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                04. Teste online agora ou baixe o código no GitHub
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Path 1: Test Online directly via Google AI Studio public link */}
              <div className="lg:col-span-6 rounded-2xl border border-emerald-500/35 bg-[#0D1512] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="text-xs font-mono-tab text-emerald-400 mb-2">
                    01. Testar sem instalar nada
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#F3FAF7]">
                    Abrir o ORION Cube Studio Online
                  </h3>
                  <p className="text-sm text-[#9BB0A7] leading-relaxed mt-3">
                    Acesse o link público do aplicativo Alpha direto no navegador, conecte sua
                    Cuvave Cube Baby via cabo USB de dados e comece a testar imediatamente.
                  </p>

                  <ol className="mt-6 space-y-3.5 text-sm text-[#A2B5AD]">
                    <li className="pb-3 border-b border-[#182520]">
                      <div className="font-semibold text-[#ECFDF5]">
                        Navegador Chromium Desktop
                      </div>
                      <p className="text-xs text-[#8FA89E] mt-0.5">
                        Google Chrome, Microsoft Edge ou Brave (obrigatório para Web MIDI SysEx).
                      </p>
                    </li>
                    <li className="pb-3 border-b border-[#182520]">
                      <div className="font-semibold text-[#ECFDF5]">
                        Cabo USB de dados + CubeSuite fechado
                      </div>
                      <p className="text-xs text-[#8FA89E] mt-0.5">
                        Feche o CubeSuite ou DAWs antes de conectar para liberar a porta USB-MIDI.
                      </p>
                    </li>
                    <li>
                      <div className="font-semibold text-[#ECFDF5]">
                        Faça backup na aba MIDI SysEx
                      </div>
                      <p className="text-xs text-[#8FA89E] mt-0.5">
                        Por ser uma versão Alpha, exporte seu backup de Dados/Flash antes de gravar
                        nos slots A, B ou C.
                      </p>
                    </li>
                  </ol>
                </div>

                <a
                  href={LIVE_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 px-6 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120D] text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                >
                  Testar Online (Alpha)
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>

              {/* Path 2: Download, run locally, develop, or contribute via GitHub */}
              <div className="lg:col-span-6 rounded-2xl border border-[#1E2E28] bg-[#0D1512] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="text-xs font-mono-tab text-emerald-400 mb-2">
                    02. Rodar local, desenvolver ou contribuir
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#F3FAF7]">
                    Código-fonte aberto no GitHub
                  </h3>
                  <p className="text-sm text-[#9BB0A7] leading-relaxed mt-3">
                    Baixe o projeto para rodar localmente na sua máquina, estudar a documentação do
                    protocolo SysEx, reportar bugs de hardware ou enviar Pull Requests.
                  </p>

                  <div className="mt-6 rounded-xl border border-[#1E2E28] bg-[#070B0A] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-[#182520] flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-xs font-mono-tab text-[#8FA89E]">
                        <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                        Rodar localmente (Node.js 20+)
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCommands()}
                        className="text-xs font-mono-tab text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {copiedCmd ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copiar comandos
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-4 text-xs sm:text-sm font-mono-tab text-[#DCEEE7] overflow-x-auto leading-relaxed">
                      <code>{cloneCommands}</code>
                    </pre>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={GITHUB_REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 h-11 px-5 rounded-lg border border-[#243830] bg-[#0A110F] hover:border-emerald-500/60 hover:text-white text-[#ECFDF5] text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                  >
                    Acessar GitHub
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                  <a
                    href={GITHUB_ISSUES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-11 px-5 rounded-lg border border-[#243830] hover:border-emerald-500/50 text-[#A2B5AD] hover:text-white text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                  >
                    Issues &amp; Relatos
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* QUIET FOOTER */}
      <footer className="border-t border-[#1A2923] bg-[#060908] py-10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-[#7D948B]">
          <div>
            <div className="font-display font-bold text-sm text-[#ECFDF5]">ORION Cube Studio</div>
            <p className="mt-1 max-w-[60ch]">
              {APP_VERSION} · Software experimental Alpha sob licença MIT. Projeto comunitário
              independente, sem vínculo oficial com M-Vave, Cuvave ou SINCO.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#telas" className="hover:text-[#ECFDF5] transition-colors whitespace-nowrap">
              Telas Reais
            </a>
            <a href="#recursos" className="hover:text-[#ECFDF5] transition-colors whitespace-nowrap">
              Recursos
            </a>
            <a
              href={LIVE_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
            >
              Testar Online
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#ECFDF5] transition-colors whitespace-nowrap"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
