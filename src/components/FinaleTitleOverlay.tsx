import { RotateCcw, Compass, FlaskConical, Sparkles } from 'lucide-react';
import type { OpticalPhenomenonId } from '../data/opticsScientists';

interface FinaleTitleOverlayProps {
  phenomenon: OpticalPhenomenonId;
  localTime: number;
  visible: boolean;
  showActions: boolean;
  onReplay: () => void;
  onExploreFree: () => void;
  onOpenLab?: () => void;
  onOpenAiTutor?: () => void;
}

export function FinaleTitleOverlay({
  phenomenon,
  localTime,
  visible,
  showActions,
  onReplay,
  onExploreFree,
  onOpenLab,
  onOpenAiTutor,
}: FinaleTitleOverlayProps) {
  if (!visible) return null;

  if (phenomenon === 'gravitational-lensing') {
    const q1 = localTime >= 0.0;
    const q2 = localTime >= 1.24;
    const q3 = localTime >= 2.48;
    const q4 = localTime >= 3.32;

    const cardAnim = (shown: boolean) =>
      `transition-all duration-300 ease-out ${
        shown ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-95'
      }`;

    return (
      <div className="pointer-events-none fixed inset-0 z-20">
        <div
          className={`absolute top-[23%] left-[7%] sm:left-[14%] max-w-[240px] text-left star-text-shadow ${cardAnim(q1)}`}
        >
          <p className="font-editorial text-xs sm:text-sm tracking-wider text-[#FFFDF7]">
            引力透镜 · 时空如何弯曲星光？
          </p>
        </div>

        <div
          className={`absolute top-[23%] right-[7%] sm:right-[14%] max-w-[240px] text-right star-text-shadow ${cardAnim(q2)}`}
        >
          <p className="font-editorial text-xs sm:text-sm tracking-wider text-[#FFFDF7]">
            阿秒之后，能否触及仄秒极限？
          </p>
        </div>

        <div
          className={`absolute bottom-[30%] left-[7%] sm:left-[14%] max-w-[250px] text-left star-text-shadow ${cardAnim(q3)}`}
        >
          <p className="font-editorial text-xs sm:text-sm tracking-wider text-[#FFFDF7]">
            宇宙微波背景 · 第一缕自由之光
          </p>
        </div>

        <div
          className={`absolute bottom-[30%] right-[7%] sm:right-[14%] max-w-[250px] text-right star-text-shadow ${cardAnim(q4)}`}
        >
          <p className="font-editorial text-xs sm:text-sm tracking-wider text-[#FFFDF7]">
            量子纠缠 · 跨越光年的非局域关联
          </p>
        </div>
      </div>
    );
  }

  if (phenomenon === 'finale-rainbow-halo') {
    const titleSlam = localTime >= 0.04;
    const epilogueReveal = localTime >= 2.48;
    const isClimaxSurge =
      (localTime >= 6.64 && localTime <= 7.2) || (localTime >= 7.88 && localTime <= 8.5);

    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center px-6 pb-16 sm:pb-20 text-center">
        <div
          className={`relative px-8 py-8 sm:px-14 sm:py-10 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(2,4,9,0.82)_0%,rgba(2,4,9,0.52)_52%,rgba(2,4,9,0)_78%)] flex flex-col items-center transition-all duration-500 ease-out ${
            titleSlam ? 'opacity-100 scale-100' : 'opacity-0 scale-110'
          }`}
        >
          <h2
            className={`font-editorial text-4xl sm:text-6xl md:text-7xl font-semibold tracking-[0.22em] text-[#FFFDF7] transition-all duration-300 ${
              isClimaxSurge
                ? 'scale-[1.035] [text-shadow:0_4px_24px_rgba(2,4,9,0.98),0_0_32px_rgba(245,211,142,0.78)]'
                : 'scale-100 [text-shadow:0_4px_24px_rgba(2,4,9,0.98),0_0_18px_rgba(245,211,142,0.38)]'
            }`}
          >
            追光
          </h2>

          <div
            aria-hidden="true"
            className={`mt-5 h-[1px] bg-gradient-to-r from-transparent via-[#F5D38E] to-transparent transition-all duration-500 ease-out ${
              epilogueReveal ? 'w-32 sm:w-44 opacity-90' : 'w-0 opacity-0'
            }`}
          />

          <p
            className={`pt-4 font-editorial text-sm sm:text-lg tracking-[0.15em] text-[#FFFDF7] [text-shadow:0_2px_14px_rgba(2,4,9,0.98),0_0_22px_rgba(2,4,9,0.95)] transition-all duration-500 ease-out ${
              epilogueReveal ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
            }`}
          >
            光从未止步，下一个改写光之法则的人，会是谁？
          </p>
        </div>

        {showActions && (
          <div className="pointer-events-auto mt-4 flex flex-wrap items-center justify-center gap-3 transition-opacity duration-500">
            <button
              type="button"
              onClick={onReplay}
              className="inline-flex items-center gap-2 rounded-lg bg-[#F5D38E] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#060912] hover:bg-[#FCE3AE] transition-colors cursor-pointer whitespace-nowrap shadow-[0_6px_22px_rgba(2,4,9,0.75)]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>重播光学星河</span>
            </button>
            <button
              type="button"
              onClick={onExploreFree}
              className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-[#060912]/90 px-5 py-2.5 text-xs sm:text-sm font-medium text-[#FFFDF7] hover:bg-[#101829] transition-colors cursor-pointer whitespace-nowrap shadow-[0_6px_22px_rgba(2,4,9,0.75)]"
            >
              <Compass className="w-4 h-4 text-[#F5D38E]" />
              <span>自由漫游 3D 星河</span>
            </button>
            {onOpenLab && (
              <button
                type="button"
                onClick={onOpenLab}
                className="inline-flex items-center gap-2 rounded-lg border border-[#F5D38E]/55 bg-[#0A1120]/94 px-5 py-2.5 text-xs sm:text-sm font-medium text-[#FCE3AE] hover:border-[#F5D38E] hover:bg-[#131F36] transition-colors cursor-pointer whitespace-nowrap shadow-[0_6px_22px_rgba(2,4,9,0.75)]"
              >
                <FlaskConical className="w-4 h-4 text-[#F5D38E]" />
                <span>进入 3D 光学实验台</span>
              </button>
            )}
            {onOpenAiTutor && (
              <button
                type="button"
                onClick={onOpenAiTutor}
                className="inline-flex items-center gap-2 rounded-lg border border-[#38BDF8]/65 bg-[#071525]/92 px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#E0F2FE] hover:bg-[#38BDF8]/20 transition-colors cursor-pointer whitespace-nowrap shadow-[0_6px_22px_rgba(2,4,9,0.75)]"
              >
                <Sparkles className="w-4 h-4 text-[#38BDF8]" />
                <span>开启 AI 追光探索</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return null;
}
