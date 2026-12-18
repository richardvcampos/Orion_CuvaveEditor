import React, { useCallback, useEffect, useRef, useState } from 'react';

interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  formatValue?: (val: number) => string;
  onChange: (val: number) => void;
  accent?: 'amber' | 'cyan' | 'emerald' | 'violet' | 'rose';
  size?: 'sm' | 'lg';
  disabled?: boolean;
}

const ACCENT_HEX = {
  amber: '#F59E0B',
  cyan: '#38BDF8',
  emerald: '#22C55E',
  violet: '#A855F7',
  rose: '#EF4444',
} as const;

export const Knob: React.FC<KnobProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  defaultValue,
  formatValue,
  onChange,
  accent = 'amber',
  size = 'lg',
  disabled = false,
}) => {
  const [dragging, setDragging] = useState(false);
  const startY = useRef(0);
  const startVal = useRef(value);

  const clamped = Math.max(min, Math.min(max, value));
  const norm = max === min ? 0 : (clamped - min) / (max - min);
  const angle = -135 + norm * 270;

  const px = size === 'sm' ? 40 : 68;
  const r = size === 'sm' ? 16 : 27;
  const cx = px / 2;
  const cy = px / 2;

  // Arc math (-135 deg to +135 deg)
  const startAngleRad = ((-135 - 90) * Math.PI) / 180;
  const endAngleRad = ((angle - 90) * Math.PI) / 180;
  const fullEndRad = ((135 - 90) * Math.PI) / 180;

  const polar = (rad: number) => ({
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  });

  const bgStart = polar(startAngleRad);
  const bgEnd = polar(fullEndRad);
  const valEnd = polar(endAngleRad);
  const largeBg = 1;
  const largeVal = angle - -135 > 180 ? 1 : 0;

  const bgPath = `M ${bgStart.x} ${bgStart.y} A ${r} ${r} 0 ${largeBg} 1 ${bgEnd.x} ${bgEnd.y}`;
  const valPath =
    norm > 0.005 ? `M ${bgStart.x} ${bgStart.y} A ${r} ${r} 0 ${largeVal} 1 ${valEnd.x} ${valEnd.y}` : '';

  const quantize = useCallback(
    (v: number) => {
      const q = Math.round(v / step) * step;
      return Math.max(min, Math.min(max, Number(q.toFixed(4))));
    },
    [min, max, step]
  );

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    startY.current = e.clientY;
    startVal.current = clamped;
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      const dy = startY.current - e.clientY;
      const range = max - min;
      const next = quantize(startVal.current + (dy / 140) * range);
      if (next !== clamped) onChange(next);
    };
    const onUp = () => setDragging(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragging, max, min, quantize, onChange, clamped]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const delta = e.shiftKey ? step * 5 : step;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(quantize(clamped + delta));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(quantize(clamped - delta));
    }
  };

  const handleDoubleClick = () => {
    if (disabled || defaultValue === undefined) return;
    onChange(quantize(defaultValue));
  };

  const displayStr = formatValue ? formatValue(clamped) : String(clamped);

  if (size === 'sm') {
    return (
      <div className="flex items-center gap-2 select-none">
        <div
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={clamped}
          onPointerDown={onPointerDown}
          onKeyDown={onKeyDown}
          onDoubleClick={handleDoubleClick}
          className={`relative cursor-ns-resize rounded-full ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
          style={{ width: px, height: px }}
          title="Arraste verticalmente ou dê duplo clique para resetar"
        >
          <svg width={px} height={px} viewBox={`0 0 ${px} ${px}`}>
            <path d={bgPath} fill="none" stroke="#252E3F" strokeWidth={3} strokeLinecap="round" />
            {valPath && (
              <path
                d={valPath}
                fill="none"
                stroke={ACCENT_HEX[accent]}
                strokeWidth={3}
                strokeLinecap="round"
              />
            )}
            <circle cx={cx} cy={cy} r={11.5} fill="#181F2C" stroke="#2D374B" strokeWidth={1} />
            <g transform={`rotate(${angle} ${cx} ${cy})`}>
              <line x1={cx} y1={cy - 3} x2={cx} y2={cy - 9.5} stroke="#F1F5F9" strokeWidth={2} strokeLinecap="round" />
            </g>
          </svg>
        </div>
        <div className="leading-tight">
          <div className="text-[11px] text-[#8E9BAE] whitespace-nowrap">{label}</div>
          <div className="text-xs font-semibold font-mono-tab text-[#F1F5F9]">{displayStr}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1.5 select-none min-w-[82px]">
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        onDoubleClick={handleDoubleClick}
        className={`relative cursor-ns-resize rounded-full transition-transform duration-150 ${
          dragging ? 'scale-105' : ''
        } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
        style={{ width: px, height: px }}
        title="Arraste para cima/baixo · Setas ajustam · Duplo clique reseta"
      >
        <svg width={px} height={px} viewBox={`0 0 ${px} ${px}`}>
          <path d={bgPath} fill="none" stroke="#252E3F" strokeWidth={4} strokeLinecap="round" />
          {valPath && (
            <path
              d={valPath}
              fill="none"
              stroke={ACCENT_HEX[accent]}
              strokeWidth={4}
              strokeLinecap="round"
            />
          )}
          <circle cx={cx} cy={cy} r={20} fill="#161C27" stroke="#2D374B" strokeWidth={1.2} />
          <circle cx={cx} cy={cy} r={16.5} fill="#1D2432" />
          <g transform={`rotate(${angle} ${cx} ${cy})`}>
            <line x1={cx} y1={cy - 5} x2={cx} y2={cy - 16} stroke="#F8FAFC" strokeWidth={2.4} strokeLinecap="round" />
          </g>
        </svg>
      </div>
      <div className="text-center leading-tight">
        <div className="text-xs font-semibold font-mono-tab text-[#F1F5F9]">{displayStr}</div>
        <div className="text-[11px] text-[#8E9BAE] whitespace-nowrap">{label}</div>
      </div>
    </div>
  );
};
