export type Locale = 'pt-BR' | 'en';

export const LOCALE_STORAGE_KEY = 'orion_locale';

export interface Translations {
  appSubtitle: string;
  alphaTooltip: string;
  navStudio: string;
  navAnalysis: string;
  navMemory: string;
  navMidi: string;
  navMainAria: string;
  connectPedal: string;
  pedalConnected: string;
  disconnect: string;
  connectTitle: string;
  disconnectTitle: string;
  loadingModule: string;
  // Studio Linear key controls
  presetNamePlaceholder: string;
  bankBtn: string;
  bankTitle: string;
  readPedalBtn: string;
  readingPedalBtn: string;
  importJsonBtn: string;
  unlockPedal: string;
  pedalUnlocked: string;
  writeBankBtn: string;
  writingBankBtn: string;
  undoTitle: string;
  saveBtn: string;
  savedStatus: string;
  // Landing page core sections
  lpNavScreens: string;
  lpNavFeatures: string;
  lpNavSafety: string;
  lpNavTest: string;
  lpTryOnline: string;
  lpTryOnlineAlpha: string;
  lpGithubCta: string;
  lpLicense: string;
  lpHeroTitle: string;
  lpHeroSubtitle: string;
  lpAlphaDisclaimer: string;
  lpLoadingPreview: string;
  lpGithubAccess: string;
  lpIssuesLink: string;
  lpFooterDesc: string;
  onbTitle: string;
  onbStepCable: string;
  onbStepCubeSuite: string;
  onbStepPermissions: string;
  onbDismiss: string;
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  'pt-BR': {
    appSubtitle: 'v0.1.0-alpha.1 · 48 kHz Estéreo · Web MIDI SysEx (Cuvave)',
    alphaTooltip: 'Versão Alpha — uso experimental em hardware real',
    navStudio: 'Studio Linear',
    navAnalysis: 'Análise (11)',
    navMemory: 'Memória & CPU',
    navMidi: 'MIDI SysEx',
    navMainAria: 'Seções principais',
    connectPedal: 'Conectar Pedal',
    pedalConnected: 'Pedal Conectado',
    disconnect: 'Desconectar',
    connectTitle: 'Conectar à Cuvave / Cube Baby',
    disconnectTitle: 'Clique para desconectar do pedal',
    loadingModule: 'Carregando módulo...',
    presetNamePlaceholder: 'Nome do preset',
    bankBtn: 'Banco',
    bankTitle: 'Duplicar, trocar posição ou comparar slots A / B / C com o pedal',
    readPedalBtn: 'Refresh',
    readingPedalBtn: 'Refresh...',
    importJsonBtn: 'Importar .json',
    unlockPedal: 'Destravar Pedal',
    pedalUnlocked: 'Pedal Liberado',
    writeBankBtn: 'Gravar A/B/C',
    writingBankBtn: 'Gravando...',
    undoTitle: 'Desfazer última alteração',
    saveBtn: 'SAVE',
    savedStatus: 'Salvo',
    lpNavScreens: 'Telas Reais',
    lpNavFeatures: 'Recursos',
    lpNavSafety: 'Validação Alpha',
    lpNavTest: 'Como Testar',
    lpTryOnline: 'Testar Online',
    lpTryOnlineAlpha: 'Testar Online (Alpha)',
    lpGithubCta: 'Baixar / Contribuir no GitHub',
    lpLicense: 'Licença MIT',
    lpHeroTitle: 'Editor Web MIDI e estúdio DSP 48 kHz para a sua Cube Baby.',
    lpHeroSubtitle:
      'Edite presets ao vivo via mem 5, grave nos bancos A / B / C com leitura de conferência automática, controle o USB Loopback e monitore sua guitarra em 48 kHz com IRs de fase mínima direto no navegador — sem instalar drivers.',
    lpAlphaDisclaimer:
      'Software em fase Alpha experimental. Recomendamos exportar um backup somente-leitura da Flash/Dados antes de gravar novos presets no pedal físico.',
    lpLoadingPreview: 'Carregando prévia interativa...',
    lpGithubAccess: 'Acessar GitHub',
    lpIssuesLink: 'Issues & Relatos',
    lpFooterDesc:
      'Software experimental Alpha sob licença MIT. Projeto comunitário independente, sem vínculo oficial com M-Vave, Cuvave ou SINCO.',
    onbTitle: 'Primeira conexão com a Cuvave / Cube Baby',
    onbStepCable: 'Conecte o pedal com um cabo USB de dados (não apenas carga).',
    onbStepCubeSuite: 'Feche o CubeSuite ou outros apps MIDI abertos em segundo plano.',
    onbStepPermissions: 'Autorize MIDI e Áudio no navegador ao clicar em Conectar Pedal.',
    onbDismiss: 'Ocultar guia',
  },
  en: {
    appSubtitle: 'v0.1.0-alpha.1 · 48 kHz Stereo · Web MIDI SysEx (Cuvave)',
    alphaTooltip: 'Alpha release — experimental use on physical hardware',
    navStudio: 'Linear Studio',
    navAnalysis: 'Analysis (11)',
    navMemory: 'Memory & CPU',
    navMidi: 'MIDI SysEx',
    navMainAria: 'Main sections',
    connectPedal: 'Connect Pedal',
    pedalConnected: 'Pedal Connected',
    disconnect: 'Disconnect',
    connectTitle: 'Connect to Cuvave / Cube Baby',
    disconnectTitle: 'Click to disconnect from pedal',
    loadingModule: 'Loading module...',
    presetNamePlaceholder: 'Preset name',
    bankBtn: 'Bank',
    bankTitle: 'Duplicate, swap positions, or compare A / B / C slots with the pedal',
    readPedalBtn: 'Refresh',
    readingPedalBtn: 'Refresh...',
    importJsonBtn: 'Import .json',
    unlockPedal: 'Unlock Pedal',
    pedalUnlocked: 'Pedal Unlocked',
    writeBankBtn: 'Save A/B/C',
    writingBankBtn: 'Saving...',
    undoTitle: 'Undo last change',
    saveBtn: 'SAVE',
    savedStatus: 'Saved',
    lpNavScreens: 'Live Screens',
    lpNavFeatures: 'Features',
    lpNavSafety: 'Alpha Safety',
    lpNavTest: 'How to Test',
    lpTryOnline: 'Try Online',
    lpTryOnlineAlpha: 'Try Online (Alpha)',
    lpGithubCta: 'Download / Contribute on GitHub',
    lpLicense: 'MIT License',
    lpHeroTitle: 'Web MIDI editor and 48 kHz DSP studio for your Cube Baby.',
    lpHeroSubtitle:
      'Edit presets live via mem 5, save to A / B / C banks with automatic readback verification, toggle USB Loopback, and monitor your guitar at 48 kHz with minimum-phase IRs right in the browser — no drivers required.',
    lpAlphaDisclaimer:
      'Experimental Alpha software. We recommend exporting a read-only Flash/Data backup before writing new presets to physical hardware.',
    lpLoadingPreview: 'Loading interactive preview...',
    lpGithubAccess: 'Open GitHub',
    lpIssuesLink: 'Issues & Reports',
    lpFooterDesc:
      'Experimental Alpha software under the MIT license. Independent community project, not affiliated with M-Vave, Cuvave, or SINCO.',
    onbTitle: 'First-time Cuvave / Cube Baby connection',
    onbStepCable: 'Connect the pedal with a data USB cable (not charge-only).',
    onbStepCubeSuite: 'Close CubeSuite or any other MIDI apps running in the background.',
    onbStepPermissions: 'Allow MIDI and Audio browser permissions when clicking Connect Pedal.',
    onbDismiss: 'Hide guide',
  },
};

export function detectInitialLocale(
  stored?: string | null,
  browserLang?: string | null
): Locale {
  if (stored === 'pt-BR' || stored === 'en') return stored;
  if (typeof browserLang === 'string' && browserLang.toLowerCase().startsWith('en')) {
    return 'en';
  }
  return 'pt-BR';
}

export function loadSavedLocale(): Locale {
  try {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(LOCALE_STORAGE_KEY) : null;
    const navLang = typeof navigator !== 'undefined' ? navigator.language : null;
    return detectInitialLocale(stored, navLang);
  } catch {
    return 'pt-BR';
  }
}

export function saveLocale(locale: Locale): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    }
  } catch {
    // ignore storage errors
  }
}
