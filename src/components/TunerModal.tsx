import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2, X } from 'lucide-react';

interface TunerModalProps {
  open: boolean;
  onClose: () => void;
  audioDeviceId?: string;
}

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const GUITAR_STRINGS = [
  { label: '6ª E2', freq: 82.41 },
  { label: '5ª A2', freq: 110.0 },
  { label: '4ª D3', freq: 146.83 },
  { label: '3ª G3', freq: 196.0 },
  { label: '2ª B3', freq: 246.94 },
  { label: '1ª E4', freq: 329.63 },
];

// Autocorelacao simples robusta para frequencias de guitarra (65 Hz .. 1000 Hz)
function autoCorrelate(buf: Float32Array, sampleRate: number): number {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) {
    rms += buf[i] * buf[i];
  }
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.012) return -1;

  let r1 = 0;
  let r2 = buf.length - 1;
  const thres = 0.2;
  for (let i = 0; i < buf.length / 2; i++) {
    if (Math.abs(buf[i]) < thres) {
      r1 = i;
      break;
    }
  }
  for (let i = 1; i < buf.length / 2; i++) {
    if (Math.abs(buf[buf.length - i]) < thres) {
      r2 = buf.length - i;
      break;
    }
  }

  const trimmed = buf.slice(r1, r2);
  const size = trimmed.length;
  if (size < 64) return -1;

  const c = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    let sum = 0;
    for (let j = 0; j < size - i; j++) {
      sum += trimmed[j] * trimmed[j + i];
    }
    c[i] = sum;
  }

  let d = 0;
  while (d < size - 1 && c[d] > c[d + 1]) d++;
  let maxval = -1;
  let maxpos = -1;
  for (let i = d; i < size; i++) {
    if (c[i] > maxval) {
      maxval = c[i];
      maxpos = i;
    }
  }
  if (maxpos <= 0) return -1;

  let t0 = maxpos;
  if (maxpos > 0 && maxpos < size - 1) {
    const x1 = c[maxpos - 1];
    const x2 = c[maxpos];
    const x3 = c[maxpos + 1];
    const a = (x1 + x3 - 2 * x2) / 2;
    const b = (x3 - x1) / 2;
    if (a !== 0) t0 = t0 - b / (2 * a);
  }
  const freq = sampleRate / t0;
  if (freq < 60 || freq > 1100) return -1;
  return freq;
}

export const TunerModal: React.FC<TunerModalProps> = ({ open, onClose, audioDeviceId }) => {
  const [a4, setA4] = useState(440);
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState('');
  const [detectedFreq, setDetectedFreq] = useState<number | null>(null);
  const [playingRefFreq, setPlayingRefFreq] = useState<number | null>(null);

  const micStreamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);

  const stopMic = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    if (ctxRef.current) {
      void ctxRef.current.close();
      ctxRef.current = null;
    }
    setMicActive(false);
  };

  const stopRefTone = () => {
    try {
      oscRef.current?.stop();
    } catch {
      // ignore
    }
    oscRef.current?.disconnect();
    oscRef.current = null;
    setPlayingRefFreq(null);
  };

  useEffect(() => {
    if (!open) {
      stopMic();
      stopRefTone();
    }
  }, [open]);

  const startMic = async () => {
    setMicError('');
    if (!audioDeviceId) {
      setMicError('Cuvave / Cube Baby não detectada na entrada de áudio USB. Conecte a pedaleira para usar o afinador.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: audioDeviceId },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      const ctx = new AudioContext({ sampleRate: 48000 });
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      src.connect(analyser);

      micStreamRef.current = stream;
      ctxRef.current = ctx;
      setMicActive(true);
      for (const track of stream.getAudioTracks()) {
        track.onended = () => {
          stopMic();
          setMicError('Conexão com a Cuvave perdida.');
        };
      }

      const buf = new Float32Array(analyser.fftSize);
      const loop = () => {
        analyser.getFloatTimeDomainData(buf);
        const f = autoCorrelate(buf, ctx.sampleRate);
        if (f > 0) setDetectedFreq(f);
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch {
      setMicError('Não foi possível abrir a entrada de áudio da Cuvave neste navegador.');
    }
  };

  const playReferenceTone = async (freq: number) => {
    if (playingRefFreq === freq) {
      stopRefTone();
      return;
    }
    stopRefTone();
    const ctx = new AudioContext({ sampleRate: 48000 });
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.value = 0.16;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    oscRef.current = osc;
    setPlayingRefFreq(freq);
    setDetectedFreq(freq);
    window.setTimeout(() => {
      if (oscRef.current === osc) {
        stopRefTone();
        void ctx.close();
      }
    }, 2200);
  };

  if (!open) return null;

  let noteName = '--';
  let octave = '';
  let cents = 0;

  if (detectedFreq && detectedFreq > 0) {
    const midi = 12 * Math.log2(detectedFreq / a4) + 69;
    const rounded = Math.round(midi);
    cents = Math.round((midi - rounded) * 100);
    noteName = NOTES[((rounded % 12) + 12) % 12];
    octave = String(Math.floor(rounded / 12) - 1);
  }

  const inTune = detectedFreq !== null && Math.abs(cents) <= 4;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Afinador Cromático ORION"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xl bg-[#131822] border border-[#252E3F] rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#252E3F] pb-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#F1F5F9]">
              Afinador Cromático (MODO_DSP 4)
            </h3>
            <p className="text-xs text-[#8E9BAE]">
              No hardware real, B+C (segurar) entra no afinador nativo 0x833DC4 silenciando a saída.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#8E9BAE] hover:text-white hover:bg-[#1A212E]"
            aria-label="Fechar afinador"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Display do afinador */}
        <div className="bg-[#0B0E14] border border-[#252E3F] rounded-xl p-6 text-center space-y-4">
          <div className="flex items-baseline justify-center gap-1">
            <span
              className={`font-display text-6xl font-bold ${
                inTune ? 'text-emerald-400' : detectedFreq ? 'text-[#F1F5F9]' : 'text-[#475569]'
              }`}
            >
              {noteName}
            </span>
            <span className="text-xl font-mono-tab text-[#8E9BAE]">{octave}</span>
          </div>

          <div className="text-xs font-mono-tab text-[#8E9BAE]">
            {detectedFreq ? `${detectedFreq.toFixed(2)} Hz · ${cents >= 0 ? '+' : ''}${cents} cents` : 'Aguardando sinal...'}
          </div>

          {/* Barra de cents -50..+50 */}
          <div className="relative h-6 bg-[#131822] border border-[#252E3F] rounded-lg overflow-hidden">
            <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-emerald-500/60" />
            {detectedFreq !== null && (
              <div
                className={`absolute top-1 bottom-1 w-2.5 rounded transition-all duration-75 ${
                  inTune ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                style={{ left: `calc(${Math.max(4, Math.min(96, 50 + cents))}% - 5px)` }}
              />
            )}
          </div>
          <div className="flex justify-between text-[11px] font-mono-tab text-[#64748B]">
            <span>-50 bemol</span>
            <span className={inTune ? 'text-emerald-400 font-semibold' : ''}>0 afinação exata</span>
            <span>+50 sustenido</span>
          </div>
        </div>

        {/* Controles Mic + A4 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={micActive ? stopMic : () => void startMic()}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 border transition-colors ${
              micActive
                ? 'bg-red-500/15 border-red-500/50 text-red-300'
                : 'bg-amber-500 text-[#0B0E14] border-amber-400 hover:bg-amber-400'
            }`}
          >
            {micActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {micActive ? 'Parar Afinador Cuvave' : 'Ativar Entrada Cuvave'}
          </button>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#8E9BAE]">Calibração A4:</span>
            {[432, 440, 442].map((hz) => (
              <button
                key={hz}
                type="button"
                onClick={() => setA4(hz)}
                className={`px-2.5 py-1 rounded border font-mono-tab ${
                  a4 === hz
                    ? 'bg-[#1A212E] border-amber-500 text-amber-300'
                    : 'bg-[#0B0E14] border-[#252E3F] text-[#8E9BAE]'
                }`}
              >
                {hz} Hz
              </button>
            ))}
          </div>
        </div>

        {micError && (
          <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
            {micError}
          </div>
        )}

        {/* Gerador de cordas de referencia */}
        <div className="space-y-2 pt-2 border-t border-[#252E3F]">
          <div className="text-xs text-[#8E9BAE]">
            Tons de referência (clique para ouvir e testar o detector):
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {GUITAR_STRINGS.map((st) => (
              <button
                key={st.label}
                type="button"
                onClick={() => void playReferenceTone(st.freq)}
                className={`px-2 py-2 rounded-lg border text-xs font-mono-tab flex items-center justify-center gap-1 transition-colors ${
                  playingRefFreq === st.freq
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-[#0B0E14] border-[#252E3F] text-[#F1F5F9] hover:border-cyan-400/50'
                }`}
              >
                <Volume2 className="w-3 h-3" />
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
