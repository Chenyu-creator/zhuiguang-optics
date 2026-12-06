import { Play, Volume2, Download, FlaskConical } from 'lucide-react';

interface IntroCurtainProps {
  visible: boolean;
  scientistCount: number;
  showDownloadStandalone?: boolean;
  isDownloadingStandalone?: boolean;
  onStart: () => void;
  onOpenLab: () => void;
  onDownloadStandalone?: () => void;
}

export function IntroCurtain({
  visible,
  scientistCount,
  showDownloadStandalone = false,
  isDownloadingStandalone = false,
  onStart,
  onOpenLab,
  onDownloadStandalone,
}: IntroCurtainProps) {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center px-6 text-center bg-[#020409]/56 transition-opacity duration-700">
      <div className="max-w-2xl space-y-6">
        <p className="text-xs tracking-[0.26em] text-[#F5D38E]/90 font-medium">
          知乎黑客松 S3 旗舰作品 · 公元前 400 年 — 2023 年 · {scientistCount} 位光学科学家独立星轨
        </p>

        <h1 className="font-editorial text-4xl sm:text-6xl font-semibold tracking-[0.16em] text-[#FFFDF7] gold-title-glow text-balance">
          追光 · OpticsAsk
        </h1>

        <div className="mx-auto h-[1px] w-20 bg-[#F5D38E]/60" />

        <p className="mx-auto max-w-lg text-sm sm:text-base leading-relaxed text-[#DDD6C8]/92 star-text-shadow">
          一道光，是一位追光者。全场景构建 {scientistCount} 条发光星轨、9 套经典 3D 物理光学实验室、知乎多维思辨与 AI 追光导师——随时拖拽 360° 交互探究，探索光的终极奥秘。
        </p>

        <div className="pt-3 flex flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStart}
              className="group inline-flex items-center gap-2.5 rounded-lg border border-[#F5D38E]/80 bg-[#F5D38E] px-7 py-3 text-sm font-semibold tracking-[0.12em] text-[#060912] hover:bg-[#FCE3AE] transition-all duration-200 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F5D38E]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>开启 3D 光学星河</span>
            </button>

            <button
              type="button"
              onClick={onOpenLab}
              className="inline-flex items-center gap-2 rounded-lg border border-[#F5D38E]/65 bg-[#060912]/82 px-6 py-3 text-sm font-semibold tracking-[0.1em] text-[#FFFDF7] hover:bg-[#F5D38E]/18 hover:border-[#F5D38E] transition-all duration-200 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F5D38E]"
            >
              <FlaskConical className="w-4 h-4 text-[#F5D38E]" />
              <span>3D 交互实验台</span>
            </button>

            {showDownloadStandalone && onDownloadStandalone && (
              <button
                type="button"
                onClick={onDownloadStandalone}
                disabled={isDownloadingStandalone}
                className="inline-flex items-center gap-2 rounded-lg border border-white/18 bg-[#060912]/75 px-5 py-3 text-sm font-medium tracking-wider text-[#FCE3AE] hover:border-[#F5D38E]/60 hover:bg-[#F5D38E]/12 disabled:opacity-60 transition-all duration-200 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-[#F5D38E]" />
                <span>{isDownloadingStandalone ? '正在下载离线网页...' : '下载离线单文件版 (.html)'}</span>
              </button>
            )}
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs text-[#ABA498]">
            <Volume2 className="w-3.5 h-3.5 text-[#F5D38E]/80" />
            <span>左键拖拽 360° 旋转 · 滚轮缩放 · 双击或按 R 归位 · 点击星核或姓名查阅实验详情</span>
          </span>
        </div>
      </div>
    </div>
  );
}
