import React from 'react';
import type { Locale } from '../core/i18n';

interface LanguageSwitcherProps {
  locale: Locale;
  onChange: (next: Locale) => void;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ locale, onChange }) => {
  return (
    <div
      role="group"
      aria-label="Language / Idioma"
      className="h-8 inline-flex items-center rounded-lg border border-[#252E3F] bg-[#0B0E14] p-0.5 text-[11px] font-mono-tab shrink-0"
    >
      <button
        type="button"
        onClick={() => onChange('pt-BR')}
        aria-pressed={locale === 'pt-BR'}
        className={`h-full px-2 rounded-md font-semibold transition-colors ${
          locale === 'pt-BR'
            ? 'bg-[#1A212E] text-emerald-300'
            : 'text-[#8E9BAE] hover:text-white'
        }`}
      >
        PT
      </button>
      <button
        type="button"
        onClick={() => onChange('en')}
        aria-pressed={locale === 'en'}
        className={`h-full px-2 rounded-md font-semibold transition-colors ${
          locale === 'en'
            ? 'bg-[#1A212E] text-emerald-300'
            : 'text-[#8E9BAE] hover:text-white'
        }`}
      >
        EN
      </button>
    </div>
  );
};
