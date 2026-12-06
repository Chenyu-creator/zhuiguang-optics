import { Play, Volume2, FlaskConical, Sparkles, Compass } from 'lucide-react';

interface IntroCurtainProps {
  visible: boolean;
  scientistCount: number;
  onStart: () => void;
  onOpenLab: () => void;
  onOpenAiTutor: () => void;
  onOpenLearningPath: () => void;
}

export function IntroCurtain({
  visible,
  scientistCount,
  onStart,
  onOpenLab,
  onOpenAiTutor,
  onOpenLearningPath,
}: IntroCurtainProps) {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center px-6 text-center bg-[#020409]/60 transition-opacity duration-700">
      <div className="max-w-2xl space-y-6">
        <p className="text-xs tracking-[0.26em] text-[#F5D38E]/90 font-medium">
          知乎黑客松 S3 · AI × 知识与探索 · {scientistCount} 位光学群星独立星轨
        </p>

        <div className="space-y-2">
          <h1 className="font-editorial text-5xl sm:text-7xl font-semibold tracking-[0.22em] text-[#FFFDF7] gold-title-glow text-balance">
            追光
          </h1>
          <p className="font-editorial text-sm sm:text-base tracking-[0.22em] text-[#FCE3AE]/85">
            AI 光学交互探索与知乎社区思辨实验室
          </p>
        </div>

        <div className="mx-auto h-[1px] w-20 bg-[#F5D38E]/60" />

        <p className="mx-auto max-w-xl text-sm sm:text-base leading-relaxed text-[#DDD6C8]/92 star-text-shadow">
          一道光，是一位追光者。将 2400 年人类光学史与 6 组实时 Three.js 物理实验台接入 AI 导师与知乎社区思辨——提问即自动调参演示，边动手实验边对照知乎硬核洞察，定制你的专属追光星轨。
        </p>

        <div className="pt-3 flex flex-col items-center gap-3.5">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStart}
              className="group inline-flex items-center gap-2.5 rounded-lg border border-[#F5D38E]/80 bg-[#F5D38E] px-6 py-3 text-sm font-semibold tracking-[0.12em] text-[#060912] hover:bg-[#FCE3AE] transition-all duration-200 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F5D38E]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>开启 3D 光学星河</span>
            </button>

            <button
              type="button"
              onClick={onOpenLab}
              className="inline-flex items-center gap-2 rounded-lg border border-[#F5D38E]/65 bg-[#060912]/85 px-5 py-3 text-sm font-semibold tracking-[0.08em] text-[#FFFDF7] hover:bg-[#F5D38E]/18 hover:border-[#F5D38E] transition-all duration-200 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F5D38E]"
            >
              <FlaskConical className="w-4 h-4 text-[#F5D38E]" />
              <span>3D 交互实验台</span>
            </button>

            <button
              type="button"
              onClick={onOpenAiTutor}
              className="inline-flex items-center gap-2 rounded-lg border border-[#38BDF8]/55 bg-[#071424]/88 px-5 py-3 text-sm font-semibold tracking-[0.08em] text-[#E0F2FE] hover:bg-[#38BDF8]/18 hover:border-[#38BDF8] transition-all duration-200 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#38BDF8]"
            >
              <Sparkles className="w-4 h-4 text-[#38BDF8]" />
              <span>向 AI 追光导师提问</span>
            </button>

            <button
              type="button"
              onClick={onOpenLearningPath}
              className="inline-flex items-center gap-2 rounded-lg border border-white/18 bg-[#060912]/78 px-5 py-3 text-sm font-medium tracking-[0.06em] text-[#EFE8DB] hover:border-[#F5D38E]/60 hover:bg-[#F5D38E]/12 transition-all duration-200 cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-[#F5D38E]" />
              <span>定制 AI 追光路线</span>
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs text-[#ABA498]">
            <Volume2 className="w-3.5 h-3.5 text-[#F5D38E]/80" />
            <span>全部 6 组实验台与 53 位科学家全量开放 · 左键拖拽 360° 旋转 · 滚轮缩放 · 点击星核查阅档案与知乎思辨</span>
          </span>
        </div>
      </div>
    </div>
  );
}
