import React from 'react';
import type { StudioBlockKey } from '../types/cubebaby';

interface PedalArtProps {
  block: StudioBlockKey;
  active: boolean;
  labelTag?: string;
}

export const PedalArt: React.FC<PedalArtProps> = ({ block, active, labelTag }) => {
  if (block === 'amp') {
    return (
      <svg width="88" height="72" viewBox="0 0 88 72" aria-hidden="true" className="shrink-0">
        {/* Alca superior */}
        <path d="M32 7 H56 C58 7 59 9 59 11 H29 C29 9 30 7 32 7 Z" fill="#252E3F" stroke="#3B475E" strokeWidth="1" />
        {/* Gabinete do cabecote */}
        <rect x="6" y="11" width="76" height="54" rx="6" fill="#181D26" stroke={active ? '#46526A' : '#252E3F'} strokeWidth="1.5" />
        {/* Faceplate ambar */}
        <rect x="11" y="16" width="66" height="16" rx="2.5" fill={active ? '#D97706' : '#3A3228'} />
        {/* 4 knobs do cabecote */}
        {[20, 31, 42, 53].map((kx) => (
          <g key={kx}>
            <circle cx={kx} cy="24" r="3.8" fill="#131822" stroke="#F8FAFC" strokeWidth="0.6" strokeOpacity="0.4" />
            <line x1={kx} y1="24" x2={kx + 1.5} y2="21.5" stroke="#F8FAFC" strokeWidth="1" />
          </g>
        ))}
        {/* LED power */}
        <circle cx="68" cy="24" r="2.3" fill={active ? '#FEF08A' : '#4B5563'} />
        {/* Tela metalica inferior */}
        <rect x="11" y="36" width="66" height="24" rx="2" fill="#10141B" stroke="#263042" strokeWidth="1" />
        <rect x="27" y="42" width="34" height="12" rx="2" fill="#1D2432" stroke="#36435B" strokeWidth="0.8" />
        <text x="44" y="50.5" textAnchor="middle" fill="#CBD5E1" fontSize="6.8" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {labelTag || 'AMP'}
        </text>
      </svg>
    );
  }

  if (block === 'cab') {
    return (
      <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true" className="shrink-0">
        <rect x="6" y="6" width="60" height="60" rx="6" fill="#161B24" stroke={active ? '#46526A' : '#252E3F'} strokeWidth="1.5" />
        <rect x="11" y="11" width="50" height="50" rx="3" fill="#0F131A" stroke="#263042" strokeWidth="1" />
        {[
          [24, 24],
          [48, 24],
          [24, 48],
          [48, 48],
        ].map(([cx, cy], idx) => (
          <g key={idx}>
            <circle cx={cx} cy={cy} r="10" fill="#1B2230" stroke="#2E384B" strokeWidth="1" />
            <circle cx={cx} cy={cy} r="6.5" fill="#111620" />
            <circle cx={cx} cy={cy} r="2.7" fill={active ? '#DC2626' : '#334155'} />
          </g>
        ))}
        <rect x="29" y="30" width="14" height="12" rx="2" fill="#181F2C" stroke="#36435B" strokeWidth="0.8" />
        <text x="36" y="38.5" textAnchor="middle" fill="#E2E8F0" fontSize="7" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {labelTag || 'IR'}
        </text>
      </svg>
    );
  }

  const palette: Record<Exclude<StudioBlockKey, 'amp' | 'cab'>, { body: string; plate: string; led: string }> = {
    input: { body: '#1E293B', plate: '#0F172A', led: '#38BDF8' },
    prefx: { body: '#0E7490', plate: '#083344', led: '#67E8F9' },
    drive: { body: '#EA580C', plate: '#431407', led: '#FDBA74' },
    mod: { body: '#2563EB', plate: '#172554', led: '#93C5FD' },
    delay: { body: '#16A34A', plate: '#052E16', led: '#86EFAC' },
    reverb: { body: '#7C3AED', plate: '#2E1065', led: '#D8B4FE' },
  };

  const p = palette[block];
  const bodyFill = active ? p.body : '#1F2633';
  const plateFill = active ? p.plate : '#12161F';

  return (
    <svg width="56" height="72" viewBox="0 0 56 72" aria-hidden="true" className="shrink-0">
      <rect x="7" y="6" width="42" height="60" rx="6" fill={bodyFill} stroke={active ? '#64748B' : '#252E3F'} strokeWidth="1.2" />
      {/* 3 knobs superiores */}
      {[17, 28, 39].map((kx, i) => (
        <g key={kx}>
          <circle cx={kx} cy={i === 1 ? 15 : 18} r="4.2" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.7" strokeOpacity="0.5" />
          <line
            x1={kx}
            y1={i === 1 ? 15 : 18}
            x2={kx + (i === 0 ? -1.8 : 1.8)}
            y2={i === 1 ? 11.8 : 14.8}
            stroke="#F8FAFC"
            strokeWidth="1.2"
          />
        </g>
      ))}
      {/* Visor central */}
      <rect x="13" y="26" width="30" height="17" rx="2.5" fill={plateFill} />
      {block === 'input' && (
        <path d="M17 36 H22 L25 30 L28 40 L31 33 L34 36 H39" fill="none" stroke={active ? '#38BDF8' : '#475569'} strokeWidth="1.5" strokeLinecap="round" />
      )}
      {block === 'prefx' && (
        <path d="M17 38 L23 32 L28 36 L34 29 L39 34" fill="none" stroke={active ? '#67E8F9' : '#475569'} strokeWidth="1.5" strokeLinecap="round" />
      )}
      {block === 'drive' && (
        <path d="M16 36 L20 30 H25 L31 39 H36 L40 34" fill="none" stroke={active ? '#FDBA74' : '#475569'} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {block === 'mod' && (
        <path d="M16 35 Q22 28 28 35 T40 35" fill="none" stroke={active ? '#93C5FD' : '#475569'} strokeWidth="1.6" strokeLinecap="round" />
      )}
      {block === 'delay' && (
        <g stroke={active ? '#86EFAC' : '#475569'} strokeWidth="2" strokeLinecap="round">
          <line x1="19" y1="30" x2="19" y2="39" />
          <line x1="25" y1="32" x2="25" y2="39" />
          <line x1="31" y1="34" x2="31" y2="39" />
          <line x1="37" y1="36" x2="37" y2="39" />
        </g>
      )}
      {block === 'reverb' && (
        <g fill="none" stroke={active ? '#D8B4FE' : '#475569'} strokeWidth="1.3">
          <path d="M18 39 A10 10 0 0 1 38 39" />
          <path d="M21 39 A7 7 0 0 1 35 39" />
          <path d="M24 39 A4 4 0 0 1 32 39" />
        </g>
      )}
      {/* LED de estado */}
      <circle cx="28" cy="48" r="2.2" fill={active ? p.led : '#334155'} />
      {/* Footswitch metalico */}
      <circle cx="28" cy="57" r="5" fill="#94A3B8" stroke="#1E293B" strokeWidth="1.2" />
      <circle cx="28" cy="57" r="2.4" fill="#E2E8F0" />
    </svg>
  );
};
