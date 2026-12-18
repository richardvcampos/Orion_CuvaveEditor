import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Filter, Search } from 'lucide-react';
import { ANALYSIS_SITUATIONS } from '../data/reverseEngineeringData';
import type { AnalysisSituation, EvidenceLabel } from '../types/cubebaby';

interface AnalysisViewProps {
  selectedSituationId: string;
  onSelectSituation: (id: string) => void;
  onJumpToMemory: () => void;
  onJumpToStudio: () => void;
}

const CATEGORY_FILTERS: { id: 'all' | AnalysisSituation['category']; label: string }[] = [
  { id: 'all', label: 'Todas (11)' },
  { id: 'hardware', label: 'Hardware & Entrada' },
  { id: 'firmware', label: 'Firmware & Memória' },
  { id: 'dsp', label: 'DSP Dual-Core' },
  { id: 'viability', label: 'Viabilidade ORION' },
  { id: 'protocol', label: 'SysEx & Web' },
];

const EVIDENCE_TEXT_COLOR: Record<EvidenceLabel, string> = {
  VERIFICADO: 'text-emerald-400',
  RELATO: 'text-sky-400',
  SUPOSIÇÃO: 'text-amber-400',
  'BLOQUEIO ABERTO': 'text-red-400',
};

const EVIDENCE_LINE_COLOR: Record<EvidenceLabel, string> = {
  VERIFICADO: 'border-emerald-500/40 bg-emerald-500/[0.04]',
  RELATO: 'border-sky-500/40 bg-sky-500/[0.04]',
  SUPOSIÇÃO: 'border-amber-500/40 bg-amber-500/[0.04]',
  'BLOQUEIO ABERTO': 'border-red-500/50 bg-red-500/[0.05]',
};

export const AnalysisView: React.FC<AnalysisViewProps> = ({
  selectedSituationId,
  onSelectSituation,
  onJumpToMemory,
  onJumpToStudio,
}) => {
  const [category, setCategory] = useState<'all' | AnalysisSituation['category']>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ANALYSIS_SITUATIONS.filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.verdict.toLowerCase().includes(q) ||
        s.evidences.some(
          (e) =>
            e.title.toLowerCase().includes(q) ||
            e.detail.toLowerCase().includes(q) ||
            e.source.toLowerCase().includes(q)
        )
      );
    });
  }, [category, query]);

  const active =
    ANALYSIS_SITUATIONS.find((s) => s.id === selectedSituationId) ||
    filtered[0] ||
    ANALYSIS_SITUATIONS[0];

  const counts = useMemo(() => {
    let verificado = 0;
    let relato = 0;
    let suposicao = 0;
    let bloqueio = 0;
    for (const s of ANALYSIS_SITUATIONS) {
      for (const e of s.evidences) {
        if (e.label === 'VERIFICADO') verificado++;
        else if (e.label === 'RELATO') relato++;
        else if (e.label === 'SUPOSIÇÃO') suposicao++;
        else bloqueio++;
      }
    }
    return { verificado, relato, suposicao, bloqueio };
  }, []);

  return (
    <div className="space-y-4">
      {/* Cabecalho de Resumo & Filtros */}
      <section className="bg-[#131822] border border-[#252E3F] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F1F5F9]">
            Dossiê Técnico de Engenharia Reversa — 11 Situações Auditadas
          </h2>
          <p className="text-xs text-[#8E9BAE] mt-0.5">
            Fonte concreta: <span className="font-mono-tab text-[#CBD5E1]">prestesgabriel/REA_Cubebaby_Workspace</span> e decompilação do firmware <span className="font-mono-tab text-[#CBD5E1]">.up A</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tab">
          <div className="text-emerald-400">{counts.verificado} Verificados</div>
          <div className="text-sky-400">{counts.relato} Relato</div>
          <div className="text-amber-400">{counts.suposicao} Suposições</div>
          <div className="text-red-400">{counts.bloqueio} Bloqueios Abertos</div>
        </div>
      </section>

      {/* Filtros + Busca */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-[#131822] border border-[#252E3F] rounded-lg p-1">
          <Filter className="w-3.5 h-3.5 text-[#64748B] ml-2 mr-1" />
          {CATEGORY_FILTERS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                category === cat.id
                  ? 'bg-amber-500 text-[#0B0E14] font-semibold'
                  : 'text-[#8E9BAE] hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar endereço, opcode, módulo..."
            className="w-full bg-[#131822] border border-[#252E3F] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-amber-500"
          />
        </div>
      </section>

      {/* Grid Assimetrico: Lista (4 cols) + Detalhe (8 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside
          aria-label="Lista de Situações"
          className="lg:col-span-4 bg-[#131822] border border-[#252E3F] rounded-xl divide-y divide-[#252E3F] overflow-hidden"
        >
          {filtered.length === 0 ? (
            <div className="p-6 text-xs text-[#8E9BAE] text-center">
              Nenhuma situação corresponde à busca.
            </div>
          ) : (
            filtered.map((sit) => {
              const isSelected = sit.id === active.id;
              const hasBlocker = sit.evidences.some((e) => e.label === 'BLOQUEIO ABERTO');
              return (
                <button
                  key={sit.id}
                  type="button"
                  onClick={() => onSelectSituation(sit.id)}
                  className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 ${
                    isSelected ? 'bg-[#1A212E]' : 'hover:bg-[#161C28]'
                  }`}
                >
                  <span
                    className={`font-mono-tab text-xs font-bold pt-0.5 shrink-0 ${
                      isSelected ? 'text-amber-400' : 'text-[#64748B]'
                    }`}
                  >
                    {sit.number}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold leading-snug ${
                          isSelected ? 'text-[#F1F5F9]' : 'text-[#CBD5E1]'
                        }`}
                      >
                        {sit.title}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#8E9BAE]">
                      <span className="truncate">{sit.evidences.length} evidência(s)</span>
                      {hasBlocker && (
                        <span className="font-mono-tab text-[10px] text-red-400 font-semibold shrink-0">
                          BLOQUEIO
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Painel de Analise Detalhada */}
        <article className="lg:col-span-8 bg-[#131822] border border-[#252E3F] rounded-xl p-5 space-y-5">
          <header className="border-b border-[#252E3F] pb-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono-tab uppercase tracking-wider text-amber-400">
                Situação {active.number} · {active.category.toUpperCase()}
              </span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={onJumpToMemory}
                  className="text-cyan-300 hover:underline inline-flex items-center gap-1"
                >
                  Ver no Mapa de Memória <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onJumpToStudio}
                  className="text-amber-300 hover:underline inline-flex items-center gap-1"
                >
                  Testar no Studio <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <h3 className="font-display text-xl font-bold text-[#F1F5F9]">{active.title}</h3>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">{active.summary}</p>
          </header>

          {/* Veredito Técnico */}
          <div className="bg-[#0B0E14] border border-[#252E3F] rounded-lg p-4 space-y-1.5">
            <div className="text-[11px] font-mono-tab uppercase tracking-wider text-[#8E9BAE]">
              Veredito Técnico Consolidado
            </div>
            <p className="text-sm font-medium text-[#F1F5F9] leading-relaxed">{active.verdict}</p>
          </div>

          {/* Tabela de Especificacoes Concretas */}
          {active.specsTable && active.specsTable.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-mono-tab uppercase tracking-wider text-[#8E9BAE]">
                Parâmetros &amp; Descobertas Verificadas
              </h4>
              <div className="border border-[#252E3F] rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#0B0E14] text-[#8E9BAE] border-b border-[#252E3F]">
                    <tr>
                      <th className="py-2 px-3 font-medium">Item</th>
                      <th className="py-2 px-3 font-medium">Valor / Endereço</th>
                      <th className="py-2 px-3 font-medium">Nota Técnica</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252E3F]">
                    {active.specsTable.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#161C28]">
                        <td className="py-2.5 px-3 font-medium text-[#CBD5E1] whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tab text-cyan-300">{row.value}</td>
                        <td className="py-2.5 px-3 text-[#8E9BAE]">{row.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Evidencias Auditadas */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-mono-tab uppercase tracking-wider text-[#8E9BAE]">
              Evidências &amp; Fontes
            </h4>
            <div className="space-y-2.5">
              {active.evidences.map((ev, idx) => (
                <div
                  key={idx}
                  className={`border rounded-lg p-3.5 space-y-1.5 ${EVIDENCE_LINE_COLOR[ev.label]}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`text-[11px] font-mono-tab font-bold ${EVIDENCE_TEXT_COLOR[ev.label]}`}>
                      {ev.label}
                    </span>
                    <span className="text-[11px] font-mono-tab text-[#8E9BAE]">{ev.source}</span>
                  </div>
                  <div className="text-sm font-semibold text-[#F1F5F9]">{ev.title}</div>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">{ev.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Direcao de Arquitetura ORION */}
          <div className="bg-amber-500/[0.06] border border-amber-500/30 rounded-lg p-4 space-y-1">
            <div className="text-[11px] font-mono-tab uppercase tracking-wider text-amber-400 font-semibold">
              Diretriz para o Firmware ORION
            </div>
            <p className="text-xs text-[#F1F5F9] leading-relaxed">{active.orionAction}</p>
          </div>
        </article>
      </div>
    </div>
  );
};
