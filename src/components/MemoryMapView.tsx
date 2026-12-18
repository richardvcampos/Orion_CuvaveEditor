import React, { useMemo, useState } from 'react';
import { AlertTriangle, Cpu, HardDrive, ShieldAlert } from 'lucide-react';
import { CPU_BENCHMARKS, MEMORY_REGIONS } from '../data/reverseEngineeringData';
import type { MemoryRegion } from '../types/cubebaby';

interface MemoryMapViewProps {
  onJumpToSituation: (sitId: string) => void;
}

const DOMAIN_STYLE: Record<MemoryRegion['safety'], { label: string; color: string; bg: string }> = {
  untouchable: {
    label: 'INTOCÁVEL',
    color: 'text-red-400',
    bg: 'border-red-500/35 bg-red-500/[0.04]',
  },
  'factory-reserved': {
    label: 'RESERVADO FÁBRICA',
    color: 'text-amber-400',
    bg: 'border-amber-500/35 bg-amber-500/[0.04]',
  },
  'cb2-ctrl': {
    label: 'CONTROLE CB2 / SEGURA',
    color: 'text-emerald-400',
    bg: 'border-emerald-500/40 bg-emerald-500/[0.05]',
  },
  'free-ram': {
    label: 'RAM LIVRE VERIFICADA',
    color: 'text-cyan-300',
    bg: 'border-cyan-500/40 bg-cyan-500/[0.05]',
  },
  'patch-flash': {
    label: 'FLASH PATCH (61 KB)',
    color: 'text-sky-300',
    bg: 'border-sky-500/40 bg-sky-500/[0.05]',
  },
  'presets-flash': {
    label: 'FLASH DADOS / PRESETS',
    color: 'text-purple-300',
    bg: 'border-purple-500/35 bg-purple-500/[0.04]',
  },
};

const HOOKS = [
  {
    name: 'no17 (Núcleo 0)',
    fileOffset: '0x49A60',
    origVal: '0x00809E81',
    newTarget: 'cb2_no17 | 1',
    role: 'Recebe bloco de 128 amostras do ADC em Q31, aplica Input Trim + Pré-FX + parte [0..corte-1] da cadeia e entrega para N1.',
  },
  {
    name: 'no13 (Núcleo 1)',
    fileOffset: '0x49A5C',
    origVal: '0x00809E71',
    newTarget: 'cb2_no13 | 1',
    role: 'Executa a segunda metade [corte..4] em estéreo (IR / Mod / Delay / Reverb) e grava canal R em r_buf[slot] (0x8358A8).',
  },
  {
    name: 'saida (DAC Estéreo)',
    fileOffset: '0x46480',
    origVal: '0x00809CE1',
    newTarget: 'cb2_saida | 1',
    role: 'Substitui a duplicação mono original no karaoke_ctx +0x000 por L/R intercalados (0x821AC0), protegendo USB Audio e Bluetooth.',
  },
];

export const MemoryMapView: React.FC<MemoryMapViewProps> = ({ onJumpToSituation }) => {
  const [domainFilter, setDomainFilter] = useState<'ALL' | 'ROM' | 'RAM' | 'FLASH'>('ALL');
  const [selectedRegionId, setSelectedRegionId] = useState<string>('ram1-cb2-ctrl');
  const [selectedRunId, setSelectedRunId] = useState<string>('build-548ca9ef');

  const filteredRegions = useMemo(
    () => MEMORY_REGIONS.filter((r) => domainFilter === 'ALL' || r.domain === domainFilter),
    [domainFilter]
  );

  const selectedRegion =
    MEMORY_REGIONS.find((r) => r.id === selectedRegionId) || MEMORY_REGIONS[0];
  const selectedRun =
    CPU_BENCHMARKS.find((b) => b.id === selectedRunId) || CPU_BENCHMARKS[2];

  const BUDGET_US = 2667;

  return (
    <div className="space-y-4">
      {/* 1. DIAGRAMACAO DOS 3 HOOKS + TRAMPOLIM */}
      <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F1F5F9]">
              Arquitetura Dual-Core, 3 Hooks no .up A e Orçamento de 2.667 µs
            </h2>
            <p className="text-xs text-[#8E9BAE]">
              Injeção sem alteração do boot HLKJ: apenas 3 ponteiros literais desviados para{' '}
              <span className="font-mono-tab text-[#CBD5E1]">0xC50000..0xC5EFFF</span> (zero .data / zero .bss).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJumpToSituation('sit-03')}
            className="text-xs text-cyan-300 hover:underline font-medium"
          >
            Ler análise dos 3 hooks →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {HOOKS.map((hk) => (
            <div
              key={hk.name}
              className="bg-[#0B0E14] border border-[#252E3F] rounded-lg p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-400">{hk.name}</span>
                <span className="font-mono-tab text-[11px] text-[#8E9BAE]">
                  .up {hk.fileOffset}
                </span>
              </div>
              <div className="font-mono-tab text-[11px] flex items-center gap-2 text-[#CBD5E1]">
                <span className="text-[#64748B] line-through">{hk.origVal}</span>
                <span>→</span>
                <span className="text-emerald-400">{hk.newTarget}</span>
              </div>
              <p className="text-xs text-[#8E9BAE] leading-relaxed">{hk.role}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. SIMULADOR DE ORCAMENTO CPU (2.667 us @ 48 kHz) */}
      <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-300" />
            <h3 className="font-display text-base font-bold text-[#F1F5F9]">
              Comparador de Orçamento Dual-Core (Teto Real = 2.667 µs por 128 amostras @ 48 kHz)
            </h3>
          </div>

          <button
            type="button"
            onClick={() => onJumpToSituation('sit-06')}
            className="text-xs text-red-400 hover:underline font-medium"
          >
            Ver bloqueio XIP &amp; Opcode 4 (Situação 06) →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {CPU_BENCHMARKS.map((run) => {
            const active = run.id === selectedRun.id;
            return (
              <button
                key={run.id}
                type="button"
                onClick={() => setSelectedRunId(run.id)}
                className={`text-left p-3 rounded-lg border transition-colors space-y-1 ${
                  active
                    ? 'bg-[#1A212E] border-amber-400'
                    : 'bg-[#0B0E14] border-[#252E3F] hover:border-[#36435B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono-tab text-[#8E9BAE]">{run.date}</span>
                  <span
                    className={`text-[10px] font-mono-tab font-bold ${
                      run.status === 'ok' ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {run.status === 'ok' ? '< 2.667 µs' : 'ESTOUROU'}
                  </span>
                </div>
                <div className="text-xs font-semibold text-[#F1F5F9]">{run.name}</div>
                <div className="font-mono-tab text-[11px] text-[#CBD5E1]">
                  N0: {run.n0Us} µs · N1: {run.n1Us} µs
                </div>
              </button>
            );
          })}
        </div>

        {/* Detalhe visual do benchmark selecionado */}
        <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-[#F1F5F9]">{selectedRun.name}</div>
              <div className="text-xs text-[#8E9BAE]">{selectedRun.scenario}</div>
            </div>
            <div className="text-xs font-mono-tab text-[#CBD5E1]">
              Teto de Fusível: <span className="text-amber-400">2.600 µs</span> / Absoluto:{' '}
              <span className="text-red-400">2.667 µs</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Nucleo 0 */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono-tab">
                <span className="text-[#CBD5E1]">Núcleo 0 (FreeRTOS + AMP + Pré-FX)</span>
                <span className={selectedRun.n0Us > BUDGET_US ? 'text-red-400' : 'text-emerald-400'}>
                  {selectedRun.n0Us.toLocaleString('pt-BR')} µs (
                  {Math.round((selectedRun.n0Us / BUDGET_US) * 100)}%)
                </span>
              </div>
              <div className="h-3 bg-[#1A212E] rounded overflow-hidden relative">
                <div
                  className={`h-full transition-all ${
                    selectedRun.n0Us > BUDGET_US
                      ? 'bg-red-500'
                      : selectedRun.n0Us > 2400
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, (selectedRun.n0Us / BUDGET_US) * 100)}%` }}
                />
              </div>
            </div>

            {/* Nucleo 1 */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono-tab">
                <span className="text-[#CBD5E1]">Núcleo 1 (IR + MOD + DLY + REV)</span>
                <span className={selectedRun.n1Us > BUDGET_US ? 'text-red-400' : 'text-cyan-300'}>
                  {selectedRun.n1Us.toLocaleString('pt-BR')} µs (
                  {Math.round((selectedRun.n1Us / BUDGET_US) * 100)}%)
                </span>
              </div>
              <div className="h-3 bg-[#1A212E] rounded overflow-hidden relative">
                <div
                  className={`h-full transition-all ${
                    selectedRun.n1Us > BUDGET_US
                      ? 'bg-red-500'
                      : selectedRun.n1Us > 2400
                      ? 'bg-amber-400'
                      : 'bg-cyan-400'
                  }`}
                  style={{ width: `${Math.min(100, (selectedRun.n1Us / BUDGET_US) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Decomposicao por bloco */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1 text-center font-mono-tab">
            {[
              { k: 'AMP', v: selectedRun.breakdown.amp },
              { k: 'IR 512', v: selectedRun.breakdown.ir },
              { k: 'MOD', v: selectedRun.breakdown.mod },
              { k: 'DELAY', v: selectedRun.breakdown.dly },
              { k: 'REVERB', v: selectedRun.breakdown.rev },
              { k: 'SAÍDA', v: selectedRun.breakdown.out },
            ].map((b) => (
              <div key={b.k} className="bg-[#131822] border border-[#252E3F] rounded-lg p-2">
                <div className="text-[10px] text-[#8E9BAE]">{b.k}</div>
                <div
                  className={`text-xs font-bold mt-0.5 ${
                    b.v > 1800 ? 'text-red-400' : b.v > 900 ? 'text-amber-300' : 'text-[#F1F5F9]'
                  }`}
                >
                  {b.v.toLocaleString('pt-BR')} µs
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-start gap-2 text-xs text-[#CBD5E1] pt-1">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{selectedRun.note}</span>
          </div>
        </div>
      </section>

      {/* 3. MAPA INTERATIVO DE MEMORIA (ROM / RAM / FLASH) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 bg-[#131822] border border-[#252E3F] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-amber-400" />
              <h3 className="font-display text-base font-bold text-[#F1F5F9]">
                Mapa Verificado de Endereços (WS102 · ~224 KB RAM + Flash)
              </h3>
            </div>
            <div className="flex items-center gap-1 bg-[#0B0E14] border border-[#252E3F] rounded-lg p-0.5 text-xs">
              {(['ALL', 'ROM', 'RAM', 'FLASH'] as const).map((dom) => (
                <button
                  key={dom}
                  type="button"
                  onClick={() => setDomainFilter(dom)}
                  className={`px-2.5 py-1 rounded-md font-mono-tab ${
                    domainFilter === dom
                      ? 'bg-[#F1F5F9] text-[#0B0E14] font-bold'
                      : 'text-[#8E9BAE] hover:text-white'
                  }`}
                >
                  {dom}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {filteredRegions.map((reg) => {
              const st = DOMAIN_STYLE[reg.safety];
              const isSel = reg.id === selectedRegion.id;
              return (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => setSelectedRegionId(reg.id)}
                  className={`w-full text-left border rounded-lg p-3 transition-all ${st.bg} ${
                    isSel ? 'ring-1 ring-[#F1F5F9]' : 'hover:brightness-110'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tab text-xs font-bold text-[#F1F5F9]">
                      {reg.startHex} .. {reg.endHex}
                    </span>
                    <div className="flex items-center gap-3 text-[10px] font-mono-tab">
                      <span className="text-[#8E9BAE]">{reg.sizeLabel}</span>
                      <span className={`font-bold ${st.color}`}>{st.label}</span>
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-[#F1F5F9] mt-1">{reg.name}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Inspetor Lateral da Regiao */}
        <aside className="lg:col-span-5 bg-[#131822] border border-[#252E3F] rounded-xl p-5 space-y-4">
          <div className="space-y-1 border-b border-[#252E3F] pb-3">
            <div className="flex items-center justify-between text-xs font-mono-tab">
              <span className="text-cyan-300">{selectedRegion.domain}</span>
              <span className={DOMAIN_STYLE[selectedRegion.safety].color}>
                {DOMAIN_STYLE[selectedRegion.safety].label}
              </span>
            </div>
            <h4 className="font-display text-lg font-bold text-[#F1F5F9]">
              {selectedRegion.name}
            </h4>
            <div className="font-mono-tab text-xs text-[#8E9BAE]">
              Faixa: {selectedRegion.startHex} — {selectedRegion.endHex} ({selectedRegion.sizeLabel})
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-mono-tab uppercase text-[#8E9BAE]">Função na Arquitetura</div>
            <p className="text-xs text-[#CBD5E1] leading-relaxed">{selectedRegion.summary}</p>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-mono-tab uppercase text-[#8E9BAE]">Evidência / Teste</div>
            <p className="text-xs font-mono-tab text-emerald-300">{selectedRegion.verifiedBy}</p>
          </div>

          <div className="bg-red-500/[0.06] border border-red-500/30 rounded-lg p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-mono-tab uppercase text-red-400 font-bold">
              <ShieldAlert className="w-3.5 h-3.5" />
              Regra de Segurança
            </div>
            <p className="text-xs text-[#F1F5F9] leading-relaxed">{selectedRegion.riskNote}</p>
          </div>
        </aside>
      </section>
    </div>
  );
};
