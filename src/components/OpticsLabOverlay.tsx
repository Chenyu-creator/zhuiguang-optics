import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  RotateCcw,
  Crosshair,
  SlidersHorizontal,
  BookOpen,
  ImageDown,
  Video,
  Square,
  X,
  Download,
  MessageSquare,
  Lightbulb,
  Sparkles,
  Send,
  Play,
  ExternalLink,
  Layers,
} from 'lucide-react';
import {
  OPTICS_LAB_PRESETS,
  ZHIHU_LAB_INSIGHTS,
  computeLabMetrics,
  getLabPreset,
  wavelengthToHex,
  type LabExperimentId,
  type LabParamDef,
  type LabParamValues,
} from '../data/opticsLabPresets';
import {
  queryAiMentor,
  getRecommendedQuestions,
  fetchLiveZhihuInsights,
  type AiMentorResponse,
  type AiMentorAction,
  type LiveZhihuInsightResponse,
  type LiveZhihuReference,
} from '../services/aiMentorService';
import { pickBestVideoMimeType } from '../utils/labMediaExport';
import { RichPhysicsText } from './RichPhysicsText';
import { LabPhenomenonScope } from './LabPhenomenonScope';

export interface DirectTuneTargetInfo {
  targetId: string;
  expId: string;
  label: string;
  subtitle: string;
  paramKeys: string[];
  partId?: string;
  experimentId?: LabExperimentId;
  hint?: string;
}

interface OpticsLabOverlayProps {
  visible: boolean;
  experimentId: LabExperimentId;
  params: LabParamValues;
  isOrbitOffset: boolean;
  isInspectorOpen: boolean;
  isExploded: boolean;
  explodeGuideVisible: boolean;
  directTuneTarget: DirectTuneTargetInfo | null;
  hoveredTarget: DirectTuneTargetInfo | null;
  hoveredTargetScreenPos?: { x: number; y: number };
  onCloseDirectTune: () => void;
  onDismissExplodeGuide: () => void;
  onToggleExploded: () => void;
  onExit: () => void;
  onSelectExperiment: (id: LabExperimentId) => void;
  onChangeParam: (key: string, value: number) => void;
  onResetParams: () => void;
  onResetCamera: () => void;
  onToggleInspector: () => void;
  onInspectScientist: (scientistId: string) => void;
  onExportPoster: (signature: string) => void;
  getRecordingCanvas: () => HTMLCanvasElement | null;
}

type InspectorTab = 'params' | 'zhihu' | 'ai';

function getSpectrumTrackGradient(minNm: number, maxNm: number): string {
  const stops = 8;
  const parts: string[] = [];
  for (let i = 0; i <= stops; i++) {
    const t = i / stops;
    const nm = minNm + (maxNm - minNm) * t;
    parts.push(`${wavelengthToHex(nm)} ${Math.round(t * 100)}%`);
  }
  return `linear-gradient(90deg, ${parts.join(', ')})`;
}

function formatRecTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function OpticsLabOverlay({
  visible,
  experimentId,
  params,
  isOrbitOffset,
  isInspectorOpen,
  isExploded,
  explodeGuideVisible,
  directTuneTarget,
  hoveredTarget,
  hoveredTargetScreenPos,
  onCloseDirectTune,
  onDismissExplodeGuide,
  onToggleExploded,
  onExit,
  onSelectExperiment,
  onChangeParam,
  onResetParams,
  onResetCamera,
  onToggleInspector,
  onInspectScientist,
  onExportPoster,
  getRecordingCanvas,
}: OpticsLabOverlayProps) {
  const preset = getLabPreset(experimentId);
  const zhihuInsight = ZHIHU_LAB_INSIGHTS[experimentId];
  const computed = useMemo(
    () => computeLabMetrics(experimentId, params),
    [experimentId, params],
  );


  // Inspector Tabs: 'params' | 'zhihu' | 'ai'
  const [activeTab, setActiveTab] = useState<InspectorTab>('params');

  // Poster export popover state
  const [posterPanelOpen, setPosterPanelOpen] = useState(false);
  const [posterSignature, setPosterSignature] = useState('追光 · Chasing Light');

  // Video recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Live Zhihu Open Platform search insights for current experiment
  const [liveZhihu, setLiveZhihu] = useState<LiveZhihuInsightResponse | null>(null);
  const [liveZhihuLoading, setLiveZhihuLoading] = useState(false);

  // AI Mentor Chat State
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    {
      role: 'user' | 'assistant';
      text: string;
      actions?: AiMentorAction[];
      formulas?: string[];
      zhihuReferences?: LiveZhihuReference[];
      sourceMode?: string;
    }[]
  >([]);

  // Fetch real-time Zhihu Open Platform search results when viewing 知乎思辨 tab
  useEffect(() => {
    if (!visible || activeTab !== 'zhihu') return;
    let cancelled = false;
    setLiveZhihuLoading(true);
    fetchLiveZhihuInsights(experimentId, preset.title, preset.scientistName)
      .then((res) => {
        if (!cancelled) setLiveZhihu(res);
      })
      .finally(() => {
        if (!cancelled) setLiveZhihuLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, activeTab, experimentId, preset.title, preset.scientistName]);

  // Dynamically sync AI mentor initial greeting with active experiment
  useEffect(() => {
    setChatMessages([
      {
        role: 'assistant',
        text: `**你好！我是「AI 追光导师」。**\n\n当前正在观察【${preset.title}】。你可以向我提出关于该实验物理机理的任何疑问，我还可以直接为你实时调节 3D 实验台参数进行验证！`,
      },
    ]);
  }, [experimentId, preset.title]);

  // Recommended questions
  const suggestedQuestions = useMemo(() => getRecommendedQuestions(experimentId), [experimentId]);

  // Keyboard shortcut (R for reset camera, H for inspector, Escape for exit)
  useEffect(() => {
    if (!visible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        onResetCamera();
      } else if (e.key === 'e' || e.key === 'E') {
        onToggleExploded();
      } else if (e.key === 'h' || e.key === 'H') {
        onToggleInspector();
      } else if (e.key === 'Escape') {
        if (directTuneTarget) onCloseDirectTune();
        else if (posterPanelOpen) setPosterPanelOpen(false);
        else onExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    visible,
    onResetCamera,
    onToggleExploded,
    onToggleInspector,
    onExit,
    directTuneTarget,
    posterPanelOpen,
    onCloseDirectTune,
  ]);

  // Clean up recording timer on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    };
  }, []);

  const handleStartRecording = () => {
    const canvas = getRecordingCanvas();
    if (!canvas) return;

    try {
      const stream = canvas.captureStream(30);
      const mime = pickBestVideoMimeType();
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recordedChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'video/webm',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ChasingLight-${preset.id}-${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      };

      recorder.start(100);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordSec(0);

      recordTimerRef.current = window.setInterval(() => {
        setRecordSec((s) => {
          if (s >= 59) {
            handleStopRecording();
            return 60;
          }
          return s + 1;
        });
      }, 1000);
    } catch (err) {
      console.warn('MediaRecorder error:', err);
      setIsRecording(false);
    }
  };

  const handleStopRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleSendAiQuestion = async (queryText?: string) => {
    const q = (queryText ?? aiInput).trim();
    if (!q || aiLoading) return;

    setChatMessages((prev) => [...prev, { role: 'user', text: q }]);
    setAiInput('');
    setAiLoading(true);

    try {
      const res: AiMentorResponse = await queryAiMentor(q, experimentId, params);
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          actions: res.actions,
          formulas: res.relatedFormulas,
          zhihuReferences: res.zhihuReferences,
          sourceMode: res.sourceMode,
        },
      ]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: '当前物理引擎推理已完成，建议直接尝试在 3D 实验台中微调参数进行直观验证！',
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  const handleExecuteAction = (action: AiMentorAction, overrideParams?: LabParamValues) => {
    if (action.targetLabId && action.targetLabId !== experimentId) {
      onSelectExperiment(action.targetLabId);
    }
    const toApply = overrideParams ?? action.params ?? action.compareParamsB ?? action.compareParamsA;
    if (toApply) {
      Object.entries(toApply).forEach(([k, v]) => {
        onChangeParam(k, v);
      });
    }
  };

  if (!visible) return null;

  return (
    <>
      {/* Top Floating Apple Vision / Zeiss Minimalist Glass Pill Toolbar */}
      <header
        aria-label="3D 光学实验台控制栏"
        className="fixed top-3 sm:top-4 left-3 sm:left-4 right-3 sm:right-4 z-40 flex items-center justify-between gap-2 sm:gap-3 pointer-events-none"
      >
        {/* Left: Compact Back Capsule & Truncated Title */}
        <div className="flex items-center pointer-events-auto max-w-[46vw] sm:max-w-[48vw] min-w-0">
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#060B16]/85 backdrop-blur-xl px-3 py-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.7)] min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 text-xs text-[#C8C1B4] hover:text-[#FFFDF7] transition-colors cursor-pointer shrink-0"
              title="返回 108 秒光学星河史诗大片 (ESC)"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span className="hidden sm:inline">星河</span>
            </button>
            <span className="h-3 w-px bg-white/16 shrink-0" aria-hidden="true" />
            <span className="font-editorial text-xs sm:text-sm font-semibold text-[#F5D38E] whitespace-nowrap shrink-0">
              追光
            </span>
            <span className="text-white/25 text-xs shrink-0">/</span>
            <span
              className="text-xs text-[#E5ECF6] font-medium truncate min-w-0"
              title={preset.title}
            >
              {preset.title}
            </span>
          </div>
        </div>

        {/* Right: Single-Row Compact Floating Pill (Zero Multi-Row Wrapping) */}
        <div className="relative flex items-center gap-1 pointer-events-auto rounded-full border border-white/10 bg-[#060B16]/85 backdrop-blur-xl p-1 shadow-[0_8px_32px_rgba(0,0,0,0.7)] shrink-0">
          {/* 3D Exploded View Toggle Button + Spotlight Opening Coachmark */}
          <div className="relative">
            <button
              type="button"
              onClick={onToggleExploded}
              className={`relative inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                isExploded
                  ? 'bg-[#F5D38E] text-[#060912] font-semibold shadow-[0_0_18px_rgba(245,211,142,0.6)]'
                  : explodeGuideVisible
                    ? 'bg-[#F5D38E]/22 text-[#FFFDF7] ring-2 ring-[#F5D38E] shadow-[0_0_20px_rgba(245,211,142,0.5)]'
                    : 'text-[#E5ECF6] hover:bg-white/[0.08] hover:text-[#FFFDF7]'
              }`}
              title="展开 / 合拢 3D 光学仪器爆炸拆解图 (快捷键 E)"
            >
              {explodeGuideVisible && (
                <span className="pointer-events-none absolute -inset-1 rounded-full border border-[#F5D38E]/80 animate-ping opacity-70" />
              )}
              <Layers className={`w-3.5 h-3.5 ${isExploded ? 'text-[#060912]' : 'text-[#F5D38E]'}`} />
              <span className="hidden sm:inline">{isExploded ? '合拢(E)' : '爆炸图(E)'}</span>
            </button>

            {explodeGuideVisible && (
              <div
                onClick={onDismissExplodeGuide}
                className="absolute left-1/2 -translate-x-1/2 top-full mt-2.5 z-50 w-max max-w-[260px] rounded-xl border border-[#F5D38E]/65 bg-[#070D1D]/96 backdrop-blur-xl px-3 py-2 text-[11px] text-[#FFFDF7] shadow-[0_12px_36px_rgba(0,0,0,0.9),0_0_20px_rgba(245,211,142,0.22)] cursor-pointer"
              >
                <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 border-l border-t border-[#F5D38E]/65 bg-[#070D1D]" />
                <div className="flex items-center gap-1.5 font-semibold text-[#F5D38E]">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>3D 仪器结构爆炸图</span>
                </div>
                <p className="mt-0.5 text-[10px] text-[#D8D2C5] leading-snug">
                  点上方「爆炸图(E)」可随时展开或合拢拆解结构
                </p>
              </div>
            )}
          </div>

          <span className="h-3 w-px bg-white/12 hidden sm:block" aria-hidden="true" />

          {/* Export Poster Button */}
          <button
            type="button"
            onClick={() => setPosterPanelOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-[#D8D2C5] hover:bg-white/[0.08] hover:text-[#FFFDF7] transition-colors cursor-pointer"
            title="导出 1920×1080 蔡司典藏光学海报"
          >
            <ImageDown className="w-3.5 h-3.5 text-[#F5D38E]" />
            <span className="hidden md:inline">海报</span>
          </button>

          {/* Video Recording Button */}
          {isRecording ? (
            <button
              type="button"
              onClick={handleStopRecording}
              className="inline-flex items-center gap-1 rounded-full bg-red-600/90 px-2.5 py-1 text-xs font-semibold text-white shadow-[0_0_12px_rgba(239,68,68,0.5)] cursor-pointer"
              title="点击停止录制并下载 .webm 视频"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>{formatRecTime(recordSec)}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartRecording}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-[#D8D2C5] hover:bg-white/[0.08] hover:text-[#FFFDF7] transition-colors cursor-pointer"
              title="录制 30fps .webm 实验演示视频"
            >
              <Video className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span className="hidden md:inline">录制</span>
            </button>
          )}

          <span className="h-3 w-px bg-white/12 hidden sm:block" aria-hidden="true" />

          {/* Reset Camera Orbit */}
          <button
            type="button"
            onClick={onResetCamera}
            disabled={!isOrbitOffset}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs transition-colors cursor-pointer ${
              isOrbitOffset
                ? 'text-[#F5D38E] hover:bg-white/[0.08]'
                : 'text-white/25 cursor-not-allowed'
            }`}
            title="双击画布或按 R 归位默认观察视角"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">归位(R)</span>
          </button>

          {/* Reset Parameters */}
          <button
            type="button"
            onClick={onResetParams}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-[#D8D2C5] hover:bg-white/[0.08] hover:text-[#FFFDF7] transition-colors cursor-pointer"
            title="恢复当前实验默认物理参数"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">重置</span>
          </button>

          {/* Toggle Inspector Panel */}
          <button
            type="button"
            onClick={onToggleInspector}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              isInspectorOpen
                ? 'bg-[#F5D38E] text-[#060912] font-semibold'
                : 'text-[#D8D2C5] hover:bg-white/[0.08] hover:text-[#FFFDF7]'
            }`}
            title="收起 / 展开右侧综合检查器 (H)"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isInspectorOpen ? '收起(H)' : '面板(H)'}</span>
          </button>
        </div>
      </header>

      {/* High-Definition Real-Time Optical Phenomenon Viewport for Labs 07-09 */}
      <LabPhenomenonScope experimentId={experimentId} params={params} />

      {/* Hover Reticle Tooltip Badge in 3D Canvas */}
      {hoveredTarget && hoveredTargetScreenPos && !directTuneTarget && (
        <div
          className="fixed pointer-events-none z-30 -translate-x-1/2 -translate-y-12 transition-transform duration-75"
          style={{
            left: hoveredTargetScreenPos.x,
            top: hoveredTargetScreenPos.y,
          }}
        >
          <div className="flex items-center gap-1.5 rounded-lg border border-[#F5D38E]/55 bg-[#060912]/92 px-2.5 py-1 shadow-[0_4px_16px_rgba(0,0,0,0.8)] backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F5D38E] animate-pulse" />
            <span className="text-[11px] font-medium text-[#FFFDF7]">
              {hoveredTarget.label}
            </span>
            <span className="text-[10px] text-[#A8C4E8]">点击直调</span>
          </div>
        </div>
      )}

      {/* Safe Bottom-Left Floating Panel: 3D 器件直调 (Zero Occlusion, Non-Conflicting Pointer/Wheel) */}
      {directTuneTarget && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="fixed left-4 sm:left-6 bottom-16 sm:bottom-20 z-30 w-76 sm:w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#F5D38E]/50 bg-[#060B16]/95 backdrop-blur-xl p-3.5 shadow-[0_16px_40px_rgba(0,0,0,0.9)] text-[#F5F2EB]"
        >
          <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2 mb-2.5">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5D38E] animate-pulse" />
                <h4 className="text-xs font-semibold text-[#FFFDF7]">
                  {directTuneTarget.label} · 3D 器件直调
                </h4>
              </div>
              <p className="text-[11px] text-[#A8C4E8] mt-0.5">
                {directTuneTarget.subtitle || directTuneTarget.hint}
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseDirectTune}
              className="text-white/40 hover:text-white transition-colors cursor-pointer p-1"
              title="关闭直调面板"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {preset.params
              .filter((p) => directTuneTarget.paramKeys.includes(p.key))
              .map((paramDef) => {
                const currentVal = params[paramDef.key] ?? paramDef.defaultValue;
                const isWavelength = paramDef.key === 'wavelength';
                return (
                  <div key={paramDef.key} className="space-y-1">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="text-[#C8C1B4]">{paramDef.label}</span>
                      <div className="flex items-baseline gap-1">
                        <span className="font-mono text-sm font-semibold text-[#F5D38E]">
                          {currentVal}
                        </span>
                        <span className="text-[10px] text-[#A8C4E8]">{paramDef.unit}</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={paramDef.min}
                      max={paramDef.max}
                      step={paramDef.step}
                      value={currentVal}
                      onChange={(e) => onChangeParam(paramDef.key, parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-[#F5D38E]"
                      style={
                        isWavelength
                          ? { background: getSpectrumTrackGradient(paramDef.min, paramDef.max) }
                          : undefined
                      }
                    />
                  </div>
                );
              })}
          </div>
          <div className="mt-2.5 text-[10px] text-center text-white/35">
            拖拽滑块已隔离镜头旋转 · 单击空白处关闭
          </div>
        </div>
      )}

      {/* Poster Export Popover Modal */}
      {posterPanelOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          onClick={() => setPosterPanelOpen(false)}
        >
          <div
            className="relative w-full max-w-md rounded-xl border border-white/16 bg-[#070B16] p-6 text-[#F5F2EB] shadow-[0_24px_80px_rgba(0,0,0,0.92)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <h3 className="font-editorial text-lg font-semibold text-[#FFFDF7]">
                导出 1920×1080 蔡司典藏光学海报
              </h3>
              <button
                type="button"
                onClick={() => setPosterPanelOpen(false)}
                className="text-white/40 hover:text-white transition-colors cursor-pointer p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#C8C1B4]">海报题词 / 观察者签名</label>
                <input
                  type="text"
                  value={posterSignature}
                  onChange={(e) => setPosterSignature(e.target.value)}
                  maxLength={32}
                  className="w-full rounded-lg border border-white/16 bg-white/[0.05] px-3 py-2 text-sm text-[#FFFDF7] focus:border-[#F5D38E] focus:outline-none"
                  placeholder="追光 · Chasing Light"
                />
              </div>

              <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs text-[#A8A196] space-y-1">
                <div>· 分辨率：1920 × 1080 蔡司暗室全高清渲染</div>
                <div>· 自动烙印当前精密物理读数、LaTeX 方程与时间戳</div>
                <div>· 导出时自动以纯净整屏居中捕捉，绝无 UI 遮挡</div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPosterPanelOpen(false);
                  onExportPoster(posterSignature.trim() || '追光 · Chasing Light');
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F5D38E] px-4 py-2.5 text-xs font-semibold text-[#060912] hover:bg-[#FCE3AE] transition-all cursor-pointer shadow-[0_0_20px_rgba(245,211,142,0.35)]"
              >
                <Download className="w-4 h-4" />
                <span>立即生成并下载海报 (.png)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Right Modern Glass Inspector Panel (Tabs: 参数调优 / 知乎思辨 / AI 追光导师) */}
      <aside
        aria-label="3D 光学实验综合检查器"
        className={`fixed top-16 bottom-16 sm:bottom-20 right-3 sm:right-4 z-30 w-[clamp(370px,26vw,400px)] max-w-[calc(100vw-1.5rem)] flex flex-col rounded-2xl border border-white/12 bg-[#060B16]/95 backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.92)] overflow-hidden transition-transform duration-300 ${
          isInspectorOpen ? 'translate-x-0' : 'translate-x-[110%]'
        }`}
      >
        {/* Inspector Header with Underline Tabs */}
        <div className="border-b border-white/10 px-4 pt-3.5 pb-0 bg-white/[0.02]">
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div className="min-w-0">
              <span className="text-[10px] tracking-[0.16em] uppercase text-[#F5D38E] font-medium block truncate">
                {preset.yearLabel} · 精密光学仪器
              </span>
              <h3 className="font-editorial text-sm sm:text-base font-semibold text-[#FFFDF7] mt-0.5 truncate">
                {preset.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={onToggleInspector}
              className="text-white/40 hover:text-white transition-colors cursor-pointer p-1 shrink-0"
              title="收起参数面板 (H)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Underline Tabs Header */}
          <div className="flex items-center gap-4 border-b border-white/10 -mx-4 px-4">
            <button
              type="button"
              onClick={() => setActiveTab('params')}
              className={`pb-2 text-xs font-semibold tracking-wide transition-all cursor-pointer relative ${
                activeTab === 'params'
                  ? 'text-[#F5D38E]'
                  : 'text-[#9E978B] hover:text-[#E5ECF6]'
              }`}
            >
              参数调优
              {activeTab === 'params' && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#F5D38E] rounded-full" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('zhihu')}
              className={`pb-2 text-xs font-semibold tracking-wide transition-all cursor-pointer relative ${
                activeTab === 'zhihu'
                  ? 'text-[#F5D38E]'
                  : 'text-[#9E978B] hover:text-[#E5ECF6]'
              }`}
            >
              知乎思辨
              {activeTab === 'zhihu' && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#F5D38E] rounded-full" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`pb-2 text-xs font-semibold tracking-wide transition-all cursor-pointer relative ${
                activeTab === 'ai'
                  ? 'text-[#F5D38E]'
                  : 'text-[#9E978B] hover:text-[#E5ECF6]'
              }`}
            >
              AI 导师
              {activeTab === 'ai' && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#F5D38E] rounded-full" />
              )}
            </button>
          </div>
        </div>

        {/* Tab 1: 参数调优 (Sliders, Real-time Formula, Computed Metrics) */}
        {activeTab === 'params' && (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="optics-scroll flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
              {/* KaTeX Mathematical Formula Card */}
              <div className="rounded-xl border border-white/10 bg-[#040712] p-3 text-center">
                <div className="text-[10px] tracking-[0.14em] text-[#A8A196] mb-1.5">
                  核心控制物理方程
                </div>
                <RichPhysicsText text={`$$${preset.latexFormula}$$`} />
              </div>

              {/* Real-time Computed Physical Readouts */}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
                <div className="text-[10px] tracking-[0.14em] uppercase text-[#A8A196]">
                  精密实验实时读数
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {computed.metrics.map((m) => (
                    <div key={m.label} className="space-y-0.5">
                      <span className="text-[11px] text-[#A8C4E8] block truncate">
                        {m.label}
                      </span>
                      <span className="font-mono text-sm font-semibold text-[#FFFDF7]">
                        {m.value} {m.unit}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Sliders */}
              <div className="space-y-3.5">
                <div className="text-[10px] tracking-[0.14em] uppercase text-[#A8A196]">
                  3D 光路实时交互参数
                </div>
                {preset.params.map((p) => {
                  const val = params[p.key] ?? p.defaultValue;
                  const isWavelength = p.key === 'wavelength';
                  return (
                    <div key={p.key} className="space-y-1">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="text-[#C8C1B4] font-medium">{p.label}</span>
                        <div className="flex items-baseline gap-1">
                          <span className="font-mono text-sm font-semibold text-[#F5D38E]">
                            {val}
                          </span>
                          <span className="text-[10px] text-[#A8C4E8]">{p.unit}</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={p.min}
                        max={p.max}
                        step={p.step}
                        value={val}
                        onChange={(e) => onChangeParam(p.key, parseFloat(e.target.value))}
                        className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-[#F5D38E]"
                        style={
                          isWavelength
                            ? { background: getSpectrumTrackGradient(p.min, p.max) }
                            : undefined
                        }
                      />
                      <div className="flex justify-between text-[10px] text-white/30 font-mono">
                        <span>{p.min} {p.unit}</span>
                        <span>{p.max} {p.unit}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Historical Origin Button */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onInspectScientist(preset.scientistId)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs text-[#D8D2C5] hover:text-[#FFFDF7] hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#F5D38E]" />
                  <span>查阅 {preset.scientistName} 完整历史档案</span>
                </button>
              </div>
            </div>

            {/* Bottom Fixed Action Area */}
            <div className="p-3 border-t border-white/10 bg-[#040712] shrink-0 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onResetParams}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] py-1.5 text-xs text-[#C8C1B4] hover:bg-white/[0.08] hover:text-[#FFFDF7] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重置参数</span>
              </button>
              <button
                type="button"
                onClick={() => setPosterPanelOpen(true)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F5D38E] py-1.5 text-xs font-semibold text-[#060912] hover:bg-[#FCE3AE] transition-all cursor-pointer shadow-[0_0_12px_rgba(245,211,142,0.25)]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>导出海报</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: 知乎思辨 (Zhihu High-vote Answers, Misconceptions, Thought Experiments) */}
        {activeTab === 'zhihu' && (
          <div className="optics-scroll flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {zhihuInsight ? (
              <>
                {/* Hot Discussion Card */}
                <div className="rounded-xl border border-white/12 bg-white/[0.03] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[#A8A196]">
                    <span className="text-[#38BDF8] font-medium">知乎热议思辨</span>
                    <span>{zhihuInsight.voteCount}</span>
                  </div>
                  <h4 className="text-xs font-semibold text-[#FFFDF7] leading-snug">
                    {zhihuInsight.question}
                  </h4>
                  <div className="text-xs text-[#D8D2C5] leading-relaxed">
                    <RichPhysicsText text={zhihuInsight.highVoteAnswer} />
                  </div>
                  <div className="text-[11px] text-white/40">
                    答主：{zhihuInsight.author} · {zhihuInsight.authorBio}
                  </div>
                </div>

                {/* Common Misconceptions Debunking */}
                {zhihuInsight.misconceptions.map((m, idx) => (
                  <div key={idx} className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3.5 space-y-2">
                    <div className="text-[11px] font-semibold text-amber-300">
                      误区排雷：{m.myth}
                    </div>
                    <div className="text-xs text-[#E5DFD3] leading-relaxed">
                      <RichPhysicsText text={m.reality} />
                    </div>
                  </div>
                ))}

                {/* Thought Experiment */}
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2">
                  <div className="text-[11px] font-semibold text-[#F5D38E]">
                    思想实验：{zhihuInsight.thoughtExperiment.title}
                  </div>
                  <div className="text-xs text-[#C8C1B4] leading-relaxed">
                    <RichPhysicsText text={zhihuInsight.thoughtExperiment.description} />
                  </div>
                </div>

                {/* Live Zhihu Open Platform Search References */}
                <div className="rounded-xl border border-sky-400/25 bg-sky-500/[0.05] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-sky-300">
                      知乎开放平台 · 实时高赞检索
                    </span>
                    <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-[10px] text-sky-200">
                      {liveZhihuLoading
                        ? '检索中...'
                        : liveZhihu?.sourceMode === 'zhihu-live'
                          ? '实时直连'
                          : '精选兜底'}
                    </span>
                  </div>
                  {liveZhihuLoading && !liveZhihu ? (
                    <div className="text-xs text-white/45 py-2">
                      正在调用知乎开放平台检索「{preset.shortTitle}」相关高赞讨论...
                    </div>
                  ) : liveZhihu && liveZhihu.references.length > 0 ? (
                    <div className="space-y-2">
                      {liveZhihu.references.slice(0, 4).map((ref, rIdx) => (
                        <a
                          key={rIdx}
                          href={ref.url || 'https://www.zhihu.com'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block rounded-lg border border-white/10 bg-[#050A16]/80 p-2.5 hover:border-sky-400/45 hover:bg-sky-500/[0.08] transition-colors space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-medium text-[#FFFDF7] leading-snug">
                              {ref.title}
                            </span>
                            <ExternalLink className="w-3 h-3 text-sky-300/80 shrink-0 mt-0.5" />
                          </div>
                          {ref.takeaway && (
                            <p className="text-[11px] text-[#C8C1B4] leading-relaxed line-clamp-2">
                              {ref.takeaway}
                            </p>
                          )}
                          <div className="flex items-center flex-wrap gap-2 text-[10px] text-white/45">
                            <span>{ref.author}</span>
                            {typeof ref.upvotes === 'number' && ref.upvotes > 0 && (
                              <span className="text-sky-300/85">{ref.upvotes} 赞同</span>
                            )}
                            {ref.channel === 'global_search' && (
                              <span className="text-amber-300/80">全网权威</span>
                            )}
                          </div>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-white/45">
                      暂未拉取到实时检索结果，可切换至「AI 导师」发起实时追问。
                    </div>
                  )}
                </div>

                {/* Suggested Questions */}
                <div className="space-y-2">
                  <div className="text-[10px] tracking-[0.14em] uppercase text-[#A8A196]">
                    点击快捷向 AI 导师提问或实操
                  </div>
                  <div className="space-y-1.5">
                    {zhihuInsight.suggestedQuestions.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setActiveTab('ai');
                          handleSendAiQuestion(q.text);
                        }}
                        className="w-full text-left rounded-lg border border-white/10 bg-white/[0.02] p-2 text-xs text-[#D8D2C5] hover:border-[#F5D38E]/40 hover:text-[#FFFDF7] hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        {q.text}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-8 text-xs text-white/40">
                知乎思辨数据加载中...
              </div>
            )}
          </div>
        )}

        {/* Tab 3: AI 追光导师 (Chat, Reasoning & Parameter Action Triggers) */}
        {activeTab === 'ai' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Suggested Question Chips (Adaptive Wrap Capsules, No Scrollbar) */}
            <div className="px-4 py-2 border-b border-white/10 bg-white/[0.02] flex flex-wrap gap-1.5">
              {suggestedQuestions.slice(0, 3).map((sq) => (
                <button
                  key={sq}
                  type="button"
                  onClick={() => handleSendAiQuestion(sq)}
                  className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-xs text-[#A8C4E8] hover:text-white hover:border-[#F5D38E]/50 transition-colors cursor-pointer"
                >
                  {sq}
                </button>
              ))}
            </div>

            {/* Chat History */}
            <div className="optics-scroll flex-1 overflow-y-auto px-4 py-3 pb-4 space-y-3">
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col space-y-1.5 ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-xs max-w-[92%] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#F5D38E] text-[#060912] font-medium'
                        : 'border border-white/12 bg-white/[0.05] text-[#F5F2EB]'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <div>{msg.text}</div>
                    ) : (
                      <>
                        {msg.sourceMode === 'zhihu-live' && (
                          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/12 px-2 py-0.5 text-[10px] text-sky-200">
                            <Sparkles className="w-2.5 h-2.5 text-sky-300" />
                            <span>知乎直答 + 知乎检索实时驱动</span>
                          </div>
                        )}
                        <RichPhysicsText text={msg.text} />
                      </>
                    )}

                    {/* Action Triggers in Assistant Replies */}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1.5">
                        {msg.actions.map((act, actIdx) =>
                          act.type === 'ab_compare' && act.compareParamsA && act.compareParamsB ? (
                            <div key={actIdx} className="space-y-1">
                              <div className="text-[10px] text-[#A8A196]">{act.label}</div>
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleExecuteAction(act, act.compareParamsA)}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-white/[0.06] border border-white/16 px-2 py-1.5 text-[11px] font-medium text-[#E5ECF6] hover:border-[#F5D38E]/60 hover:text-[#F5D38E] transition-colors cursor-pointer"
                                >
                                  <Play className="w-2.5 h-2.5 fill-current" />
                                  <span>对照组 A</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleExecuteAction(act, act.compareParamsB)}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#F5D38E]/18 border border-[#F5D38E]/40 px-2 py-1.5 text-[11px] font-semibold text-[#F5D38E] hover:bg-[#F5D38E] hover:text-[#060912] transition-colors cursor-pointer"
                                >
                                  <Play className="w-2.5 h-2.5 fill-current" />
                                  <span>对照组 B</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              key={actIdx}
                              type="button"
                              onClick={() => handleExecuteAction(act)}
                              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F5D38E]/18 border border-[#F5D38E]/40 px-3 py-1.5 text-xs font-semibold text-[#F5D38E] hover:bg-[#F5D38E] hover:text-[#060912] transition-colors cursor-pointer"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>{act.label}</span>
                            </button>
                          ),
                        )}
                      </div>
                    )}

                    {/* Live Zhihu UTM Citation Cards */}
                    {msg.zhihuReferences && msg.zhihuReferences.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1.5">
                        <div className="text-[10px] tracking-[0.1em] uppercase text-sky-300/90">
                          知乎开放平台溯源参考
                        </div>
                        {msg.zhihuReferences.slice(0, 3).map((ref, rIdx) => (
                          <a
                            key={rIdx}
                            href={ref.url || 'https://www.zhihu.com'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-start justify-between gap-2 rounded-lg border border-white/10 bg-[#050A16]/75 px-2.5 py-1.5 hover:border-sky-400/45 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-[#E5ECF6] truncate">
                                {ref.title}
                              </div>
                              <div className="text-[10px] text-white/45">
                                {ref.author}
                                {typeof ref.upvotes === 'number' && ref.upvotes > 0 ? ` · ${ref.upvotes} 赞同` : ''}
                              </div>
                            </div>
                            <ExternalLink className="w-3 h-3 text-sky-300/80 shrink-0 mt-0.5" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {aiLoading && (
                <div className="flex items-center gap-2 text-xs text-[#A8C4E8] italic py-1">
                  <Sparkles className="w-3.5 h-3.5 animate-spin text-[#F5D38E]" />
                  <span>AI 导师正在结合物理方程与知乎多维思辨推理中...</span>
                </div>
              )}
            </div>

            {/* Question Input Box */}
            <div className="p-3 border-t border-white/10 bg-[#040712]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendAiQuestion();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder="向 AI 导师提问光物理、公式或现象..."
                  className="flex-1 rounded-lg border border-white/16 bg-white/[0.04] px-3 py-2 text-xs text-[#FFFDF7] placeholder-white/30 focus:border-[#F5D38E] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!aiInput.trim() || aiLoading}
                  className="rounded-lg bg-[#F5D38E] px-3 py-2 text-xs font-semibold text-[#060912] hover:bg-[#FCE3AE] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        )}
      </aside>

      {/* Bottom Slim 9-Experiment Selector Dock (Single-Row Centered Glass Capsule, No Scrollbar) */}
      <nav
        aria-label="选择 3D 交互光学实验"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-max max-w-[96vw]"
      >
        <div className="flex flex-wrap justify-center items-center gap-1 sm:gap-1.5 rounded-2xl sm:rounded-full border border-white/12 bg-[#060B16]/92 backdrop-blur-xl p-1 sm:p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.8)]">
          {OPTICS_LAB_PRESETS.map((exp, idx) => {
            const isActive = exp.id === experimentId;
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() => onSelectExperiment(exp.id)}
                className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#F5D38E] text-[#060912] font-semibold shadow-[0_0_12px_rgba(245,211,142,0.3)]'
                    : 'text-[#C8C1B4] hover:bg-white/[0.08] hover:text-[#FFFDF7]'
                }`}
              >
                <span
                  className={`font-mono text-[9px] sm:text-[10px] ${
                    isActive ? 'text-[#060912]/80 font-bold' : 'text-[#F5D38E]/80'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span>{exp.shortTitle}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
