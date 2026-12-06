import { useMemo } from 'react';
import katex from 'katex';
import {
  X,
  ChevronLeft,
  ChevronRight,
  PlayCircle,
  Orbit,
  FlaskConical,
  ArrowUpRight,
} from 'lucide-react';
import { OPTICS_SCIENTISTS, type OpticsScientist } from '../data/opticsScientists';
import { getLabPreset } from '../data/opticsLabPresets';
import { getScientist3DLabProfile } from '../data/scientist3DLabMap';
import { ZhihuInsightPanel } from './ZhihuInsightPanel';

interface ScientistDossierModalProps {
  scientist: OpticsScientist | null;
  onClose: () => void;
  onSelectScientist: (id: string) => void;
  onJumpToMoment: (scientist: OpticsScientist) => void;
  onInspectFootprint: (scientist: OpticsScientist) => void;
  onLaunchScientist3DLab: (scientistId: string) => void;
  onAskAi?: (question: string) => void;
}

export function ScientistDossierModal({
  scientist,
  onClose,
  onSelectScientist,
  onJumpToMoment,
  onInspectFootprint,
  onLaunchScientist3DLab,
  onAskAi,
}: ScientistDossierModalProps) {
  const renderedFormulaHtml = useMemo(() => {
    if (!scientist?.latexFormula) return null;
    return katex.renderToString(scientist.latexFormula, {
      displayMode: true,
      throwOnError: false,
      strict: 'ignore',
    });
  }, [scientist?.latexFormula]);

  if (!scientist) return null;

  const currentIndex = OPTICS_SCIENTISTS.findIndex((s) => s.id === scientist.id);
  const prevSci =
    OPTICS_SCIENTISTS[(currentIndex - 1 + OPTICS_SCIENTISTS.length) % OPTICS_SCIENTISTS.length];
  const nextSci = OPTICS_SCIENTISTS[(currentIndex + 1) % OPTICS_SCIENTISTS.length];

  const accentHex = scientist.spectralAccent ?? '#F5D38E';
  const labProfile = getScientist3DLabProfile(scientist.id);
  const labPreset = getLabPreset(labProfile.experimentId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dossier-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/72 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-white/[0.12] bg-[#060A15]/96 text-[#F5F2EB] shadow-[0_28px_90px_rgba(0,0,0,0.9)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top spectral / golden hairline */}
        <div
          className="h-[2px] w-full shrink-0"
          style={{
            background: scientist.spectralAccent
              ? `linear-gradient(90deg, #F5D38E 0%, ${scientist.spectralAccent} 60%, rgba(245,211,142,0.18) 100%)`
              : 'linear-gradient(90deg, #F5D38E 0%, rgba(245,211,142,0.16) 100%)',
          }}
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-white/[0.08]">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#C7C0B4]">
              <span>{scientist.country}</span>
              <span aria-hidden="true" className="text-[#F5D38E]/60">
                ·
              </span>
              <span className="text-[#F5D38E]">{scientist.branchLabel}</span>
              <span aria-hidden="true" className="text-[#F5D38E]/60">
                ·
              </span>
              <span className="font-numeric">{scientist.discoveryYearLabel}</span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2
                id="dossier-title"
                className="font-editorial text-2xl sm:text-3xl font-semibold tracking-wide text-[#FFFDF7]"
              >
                {scientist.name}
              </h2>
              <span className="font-editorial text-sm sm:text-base text-[#9F988C]">
                {scientist.englishName}
              </span>
            </div>

            <p className="text-xs text-[#A8A196]">
              <span>{scientist.title}</span>
              <span aria-hidden="true" className="mx-2 text-white/25">
                /
              </span>
              <span className="font-numeric">{scientist.lifespan}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭科学家档案"
            className="rounded-xl border border-white/12 p-2 text-[#B8B1A5] hover:text-[#FFFDF7] hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="optics-scroll flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Core Breakthrough */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-medium tracking-[0.14em] text-[#F5D38E]">
              核心光学成就
            </h3>
            <p className="font-editorial text-base sm:text-lg leading-relaxed text-[#FFFDF7]">
              {scientist.coreAchievement}
            </p>
          </section>

          {/* Luxury Direct Entry Card into Real 3D Optics Lab */}
          <section className="relative overflow-hidden rounded-2xl border border-[#F5D38E]/32 bg-gradient-to-br from-[#0B1325] via-[#070D1B] to-[#050914] p-4 sm:p-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full opacity-25 blur-2xl"
              style={{ backgroundColor: accentHex }}
            />
            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.14em] text-[#F5D38E]">
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>专属 3D 光学实验室 · {labPreset.shortTitle}</span>
                </div>
                <h3 className="font-editorial text-base sm:text-lg font-semibold text-[#FFFDF7]">
                  {labProfile.customTitle}
                </h3>
                <p className="text-xs leading-relaxed text-[#C8C1B4]">
                  {labProfile.focusNote}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLaunchScientist3DLab(scientist.id);
                }}
                className="group shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F5D38E] px-4 py-2.5 text-xs font-semibold text-[#060912] hover:bg-[#FCE3AE] transition-all cursor-pointer whitespace-nowrap shadow-[0_8px_24px_rgba(245,211,142,0.22)]"
              >
                <span>进入 3D 实验台</span>
                <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-medium tracking-[0.14em] text-[#F5D38E]">
              具体实验与研究经过
            </h3>
            <p className="text-sm sm:text-[15px] leading-[1.85] text-[#DED8CB]">
              {scientist.concreteWork}
            </p>
          </section>

          {/* Formula Plaque */}
          <section
            aria-label={renderedFormulaHtml ? '核心光学公式' : '代表实验装置'}
            className="relative overflow-hidden rounded-xl border border-white/12 bg-[#040712] px-5 py-4 sm:px-6 sm:py-5"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(ellipse 68% 72% at 50% 44%, ${accentHex}1A 0%, rgba(245, 211, 142, 0.04) 48%, rgba(4, 7, 18, 0) 82%)`,
              }}
            />
            <div className="relative space-y-3">
              <div className="flex items-center justify-between gap-3 text-[11px] tracking-[0.14em] text-[#A8A196]">
                <span>{renderedFormulaHtml ? '核心物理公式' : '代表实验装置与观测'}</span>
                <span className="font-numeric text-[#F5D38E]/75">
                  {scientist.discoveryYearLabel}
                </span>
              </div>

              {renderedFormulaHtml ? (
                <>
                  <div
                    className="optics-katex optics-scroll overflow-x-auto py-3 text-center"
                    dangerouslySetInnerHTML={{ __html: renderedFormulaHtml }}
                  />
                  <div className="border-t border-white/8 pt-2.5 text-center text-xs tracking-wide text-[#C9C2B5]">
                    {scientist.keyExperimentOrFormula}
                  </div>
                </>
              ) : (
                <div className="py-2 text-center font-editorial text-base sm:text-lg tracking-wide text-[#FCE3AE] gold-title-glow">
                  {scientist.keyExperimentOrFormula}
                </div>
              )}
            </div>
          </section>

          {/* Lasting Modern Impact */}
          <section className="space-y-2">
            <h3 className="text-xs font-medium tracking-[0.14em] text-[#F5D38E]">
              如何照亮现代世界
            </h3>
            <p className="text-sm sm:text-[15px] leading-[1.8] text-[#C8C1B4]">
              {scientist.modernImpact}
            </p>
          </section>

          {/* Zhihu Community Insights */}
          <ZhihuInsightPanel
            topic={labProfile.customTitle}
            experimentId={labProfile.experimentId}
            scientistName={scientist.name}
            contextSummary={scientist.coreAchievement}
            onAskAi={
              onAskAi
                ? (q) => {
                    onClose();
                    onAskAi(q);
                  }
                : undefined
            }
          />
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-white/[0.08] bg-[#050810]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectScientist(prevSci.id)}
              className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-[#D5CFC2] hover:text-[#FFFDF7] hover:bg-white/[0.09] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{prevSci.name}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectScientist(nextSci.id)}
              className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-[#D5CFC2] hover:text-[#FFFDF7] hover:bg-white/[0.09] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{nextSci.name}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onInspectFootprint(scientist)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5D38E]/45 bg-[#F5D38E]/10 px-3.5 py-1.5 text-xs font-medium text-[#FCE3AE] hover:bg-[#F5D38E]/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Orbit className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>查看 3D 星轨足迹</span>
            </button>
            <button
              type="button"
              onClick={() => onJumpToMoment(scientist)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5D38E] px-4 py-1.5 text-xs font-semibold text-[#060912] hover:bg-[#FCE3AE] transition-colors cursor-pointer whitespace-nowrap"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              <span>跳转闪耀时刻</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
