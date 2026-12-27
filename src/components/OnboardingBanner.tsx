import React from 'react';
import { X } from 'lucide-react';
import { TRANSLATIONS, type Locale } from '../core/i18n';

interface OnboardingBannerProps {
  locale: Locale;
  onDismiss: () => void;
}

export const OnboardingBanner: React.FC<OnboardingBannerProps> = ({
  locale,
  onDismiss,
}) => {
  const t = TRANSLATIONS[locale];
  const steps = [t.onbStepCable, t.onbStepCubeSuite, t.onbStepPermissions];

  return (
    <section
      aria-label={t.onbTitle}
      className="mb-4 rounded-xl border border-cyan-500/30 bg-[#101620] px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
    >
      <div className="space-y-1.5 min-w-0">
        <div className="text-xs font-semibold text-cyan-300">{t.onbTitle}</div>
        <ol className="flex flex-col sm:flex-row sm:flex-wrap gap-x-5 gap-y-1 text-xs text-[#CBD5E1]">
          {steps.map((label, idx) => (
            <li key={idx} className="flex items-start gap-1.5">
              <span className="font-mono-tab text-[11px] font-bold text-cyan-400 shrink-0">
                {idx + 1}.
              </span>
              <span>{label}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onDismiss}
          title={t.onbDismiss}
          aria-label={t.onbDismiss}
          className="h-8 w-8 rounded-lg border border-[#252E3F] bg-[#0B0E14] hover:border-[#36435B] text-[#8E9BAE] hover:text-white inline-flex items-center justify-center transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
};
