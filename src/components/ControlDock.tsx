import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Sparkles,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Layers,
  Crosshair,
  FlaskConical,
  Compass,
  Bot,
} from 'lucide-react';
import { OPTICS_ERAS } from '../data/opticsScientists';

interface ControlDockProps {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isOrbitOffset: boolean;
  spectralMode: boolean;
  showPhenomena: boolean;
  isCollapsed: boolean;
  scientistCount: number;
  onTogglePlay: () => void;
  onReplay: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onResetOrbitView: () => void;
  onToggleSpectralMode: () => void;
  onTogglePhenomena: () => void;
  onOpenDirectory: () => void;
  onOpenLab: () => void;
  onOpenAiTutor: () => void;
  onOpenLearningPath: () => void;
  onToggleCollapse: () => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ControlDock({
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  isOrbitOffset,
  spectralMode,
  showPhenomena,
  isCollapsed,
  scientistCount,
  onTogglePlay,
  onReplay,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onResetOrbitView,
  onToggleSpectralMode,
  onTogglePhenomena,
  onOpenDirectory,
  onOpenLab,
  onOpenAiTutor,
  onOpenLearningPath,
  onToggleCollapse,
}: ControlDockProps) {
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-30 w-[min(95vw,1000px)] transition-transform duration-300 ease-out ${
        isCollapsed ? 'bottom-0 translate-y-[calc(100%-34px)]' : 'bottom-4 translate-y-0'
      }`}
    >
      {/* Top Collapse / Expand Handle */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!isCollapsed}
          title="快捷键 H 收起或展开控制栏"
          className="inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/12 bg-[#060912]/90 px-3.5 py-1 text-[11px] font-medium tracking-wider text-[#D2CBC0] hover:text-[#FFFDF7] transition-colors cursor-pointer whitespace-nowrap"
        >
          {isCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>展开控制栏</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>收起控制栏 (H)</span>
            </>
          )}
        </button>
      </div>

      {/* Main Unified Control Surface */}
      <div className="rounded-xl border border-white/12 bg-[#060912]/92 px-4 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.72)]">
        {/* Era Quick Jump + Scrubber Row */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#ABA498]">
            <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => onSeek(0)}
                className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  currentTime < 5.9
                    ? 'bg-[#F5D38E]/18 text-[#F5D38E] font-medium'
                    : 'text-[#9F988C] hover:text-[#FFFDF7]'
                }`}
              >
                序幕
              </button>
              {OPTICS_ERAS.map((era, idx) => {
                const nextStart = OPTICS_ERAS[idx + 1]?.startTime ?? 75.56;
                const isActive = currentTime >= era.startTime && currentTime < nextStart;
                return (
                  <button
                    key={era.id}
                    type="button"
                    onClick={() => onSeek(era.startTime + 0.15)}
                    className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#F5D38E]/18 text-[#F5D38E] font-medium'
                        : 'text-[#9F988C] hover:text-[#FFFDF7]'
                    }`}
                  >
                    {era.shortLabel}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onSeek(75.56)}
                className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  currentTime >= 75.56 && currentTime < 88.64
                    ? 'bg-[#F5D38E]/18 text-[#F5D38E] font-medium'
                    : 'text-[#9F988C] hover:text-[#FFFDF7]'
                }`}
              >
                群星回望
              </button>
              <button
                type="button"
                onClick={() => onSeek(93.6)}
                className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  currentTime >= 88.64
                    ? 'bg-[#F5D38E]/18 text-[#F5D38E] font-medium'
                    : 'text-[#9F988C] hover:text-[#FFFDF7]'
                }`}
              >
                引力·终章
              </button>
            </div>

            <span className="font-numeric text-[11px] text-[#D8D1C4] whitespace-nowrap shrink-0">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* Interactive Timeline Range */}
          <div className="relative flex items-center h-4">
            <div className="w-full h-[3px] rounded-full bg-white/14 overflow-hidden pointer-events-none">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${progressPct}%`,
                  background: spectralMode
                    ? 'linear-gradient(90deg, #C8994B 0%, #F5D38E 28%, #38BDF8 52%, #A78BFA 74%, #F43F5E 100%)'
                    : 'linear-gradient(90deg, #9C7A3C 0%, #F5D38E 70%, #FFFDF7 100%)',
                }}
              />
            </div>
            <input
              type="range"
              aria-label="播放进度时间轴"
              min={0}
              max={duration}
              step={0.1}
              value={Math.min(currentTime, duration)}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="optics-range absolute inset-0 w-full h-full opacity-100"
            />
          </div>
        </div>

        {/* Action Controls Row */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          {/* Left: Transport & Audio */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? '暂停播放' : '继续播放'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5D38E] px-3.5 py-1.5 text-xs font-semibold text-[#060912] hover:bg-[#FCE3AE] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? '暂停' : '播放'}</span>
            </button>

            <button
              type="button"
              onClick={onReplay}
              title="从头播放"
              aria-label="从头重播"
              className="inline-flex items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] p-1.5 text-[#D8D1C4] hover:text-[#FFFDF7] hover:bg-white/[0.09] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            {/* Volume Control */}
            <div className="flex items-center gap-1.5 pl-1">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? '取消静音' : '静音'}
                className="p-1 text-[#C8C1B4] hover:text-[#FFFDF7] transition-colors cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-[#9F988C]" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#F5D38E]" />
                )}
              </button>
              <div className="relative hidden sm:flex items-center w-16 h-4">
                <div className="w-full h-[2px] rounded-full bg-white/16 pointer-events-none">
                  <div
                    className="h-full rounded-full bg-[#F5D38E]"
                    style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
                  />
                </div>
                <input
                  type="range"
                  aria-label="背景音乐音量"
                  min={0}
                  max={1}
                  step={0.02}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  className="optics-range absolute inset-0 w-full h-full"
                />
              </div>
            </div>
          </div>

          {/* Right: 3D Controls, AI Tutor, Learning Path & Directory */}
          <div className="flex flex-wrap items-center gap-1.5">
            {isOrbitOffset && (
              <button
                type="button"
                onClick={onResetOrbitView}
                title="平滑恢复跟随视角（也可双击画面或按 R 复位）"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5D38E]/50 bg-[#F5D38E]/14 px-2.5 py-1.5 text-xs font-medium text-[#F5D38E] hover:bg-[#F5D38E]/22 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>视角归位</span>
              </button>
            )}

            <button
              type="button"
              onClick={onTogglePhenomena}
              title="显示或隐藏实时 3D 光学实验几何建模"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showPhenomena
                  ? 'border-white/20 bg-white/[0.08] text-[#FFFDF7]'
                  : 'border-white/10 bg-white/[0.03] text-[#9F988C] hover:text-[#FFFDF7]'
              }`}
            >
              <Layers className={`w-3.5 h-3.5 ${showPhenomena ? 'text-[#F5D38E]' : 'text-[#7F796E]'}`} />
              <span>3D 模型</span>
            </button>

            <button
              type="button"
              onClick={onToggleSpectralMode}
              title="切换光谱色散与纯粹暖金配色"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                spectralMode
                  ? 'border-white/20 bg-white/[0.08] text-[#FFFDF7]'
                  : 'border-white/10 bg-white/[0.03] text-[#B8B1A5] hover:text-[#FFFDF7]'
              }`}
            >
              <Sparkles
                className={`w-3.5 h-3.5 ${spectralMode ? 'text-[#38BDF8]' : 'text-[#F5D38E]'}`}
              />
              <span>{spectralMode ? '光谱色散' : '纯粹暖金'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenLab}
              title="进入 3D 交互光学实验台，亲手调节物理参数实时观察光路与干涉变化"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5D38E]/45 bg-[#F5D38E]/12 px-2.5 py-1.5 text-xs font-medium text-[#FCE3AE] hover:bg-[#F5D38E]/22 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>3D 实验台</span>
            </button>

            <button
              type="button"
              onClick={onOpenAiTutor}
              title="打开 AI 追光导师：提问自动调节 3D 实验台并联动知乎思辨"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/50 bg-[#081A2E]/90 px-2.5 py-1.5 text-xs font-semibold text-[#E0F2FE] hover:bg-[#38BDF8]/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bot className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>AI 追光导师</span>
            </button>

            <button
              type="button"
              onClick={onOpenLearningPath}
              title="让 AI 根据你的背景定制专属光学星轨学习路线"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-[#F5F2EB] hover:border-[#F5D38E]/50 hover:bg-white/[0.1] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>AI 路径</span>
            </button>

            <button
              type="button"
              onClick={onOpenDirectory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-[#F5F2EB] hover:bg-white/[0.11] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>群星 ({scientistCount})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
