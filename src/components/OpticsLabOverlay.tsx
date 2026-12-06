import { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import {
  ArrowLeft,
  RotateCcw,
  Crosshair,
  SlidersHorizontal,
  ChevronRight,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Ban,
  ImageDown,
  Video,
  Square,
  X,
  Download,
  Bot,
  MessageSquareQuote,
  Users,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  OPTICS_LAB_PRESETS,
  computeLabMetrics,
  getLabPreset,
  wavelengthToHex,
  type LabExperimentId,
  type LabParamDef,
  type LabParamValues,
} from '../data/opticsLabPresets';
import {
  OPTICS_ERAS,
  OPTICS_SCIENTISTS,
  getScientistById,
  type OpticalBranch,
} from '../data/opticsScientists';
import { getScientist3DLabProfile } from '../data/scientist3DLabMap';
import { pickBestVideoMimeType } from '../utils/labMediaExport';
import { ZhihuInsightPanel } from './ZhihuInsightPanel';
import type { LabInteractivePart } from '../scene/OpticsLab3D';

export interface ActiveLabPartPopup {
  part: LabInteractivePart;
  x: number;
  y: number;
}

interface OpticsLabOverlayProps {
  visible: boolean;
  experimentId: LabExperimentId;
  activeScientistId?: string | null;
  params: LabParamValues;
  isOrbitOffset: boolean;
  isInspectorOpen: boolean;
  hoveredPart?: ActiveLabPartPopup | null;
  activePartPopup?: ActiveLabPartPopup | null;
  onDismissPartPopup?: () => void;
  onExit: () => void;
  onSelectExperiment: (id: LabExperimentId) => void;
  onSelectScientistLab: (scientistId: string) => void;
  onChangeParam: (key: string, value: number) => void;
  onResetParams: () => void;
  onResetCamera: () => void;
  onToggleInspector: () => void;
  onInspectScientist: (scientistId: string) => void;
  onOpenAiTutor: (prompt?: string) => void;
  onExportPoster: (signature: string) => void;
  getRecordingCanvas: () => HTMLCanvasElement | null;
}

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
  activeScientistId,
  params,
  isOrbitOffset,
  isInspectorOpen,
  hoveredPart,
  activePartPopup,
  onDismissPartPopup,
  onExit,
  onSelectExperiment,
  onSelectScientistLab,
  onChangeParam,
  onResetParams,
  onResetCamera,
  onToggleInspector,
  onInspectScientist,
  onOpenAiTutor,
  onExportPoster,
  getRecordingCanvas,
}: OpticsLabOverlayProps) {
  const preset = getLabPreset(experimentId);
  const activeScientist = activeScientistId ? getScientistById(activeScientistId) : undefined;
  const sciProfile = activeScientist ? getScientist3DLabProfile(activeScientist.id) : null;

  const displayTitle =
    sciProfile && sciProfile.experimentId === experimentId
      ? sciProfile.customTitle
      : preset.title;
  const displayScientistName = activeScientist?.name ?? preset.scientistName;
  const displayYear = activeScientist?.discoveryYearLabel ?? preset.yearLabel;
  const displayNote =
    sciProfile && sciProfile.experimentId === experimentId
      ? sciProfile.focusNote
      : preset.summary;
  const targetScientistId = activeScientist?.id ?? preset.scientistId;

  const computed = useMemo(
    () => computeLabMetrics(experimentId, params),
    [experimentId, params],
  );

  const formulaHtml = useMemo(() => {
    const tex = activeScientist?.latexFormula || preset.latexFormula;
    return katex.renderToString(tex, {
      displayMode: true,
      throwOnError: false,
      strict: 'ignore',
    });
  }, [activeScientist?.latexFormula, preset.latexFormula]);

  const [inspectorTab, setInspectorTab] = useState<'controls' | 'zhihu'>('controls');
  const [scientistPickerOpen, setScientistPickerOpen] = useState(false);
  const [sciSearch, setSciSearch] = useState('');
  const [sciBranch, setSciBranch] = useState<'all' | OpticalBranch>('all');
  const [posterPanelOpen, setPosterPanelOpen] = useState(false);
  const [posterSignature, setPosterSignature] = useState('');
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Real-time 3D canvas WebM recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const activeTitleRef = useRef(preset.shortTitle);
  activeTitleRef.current = displayTitle;

  const filteredScientists = useMemo(() => {
    const q = sciSearch.trim().toLowerCase();
    return OPTICS_SCIENTISTS.filter((s) => {
      if (sciBranch !== 'all' && s.branch !== sciBranch) return false;
      if (!q) return true;
      const prof = getScientist3DLabProfile(s.id);
      return (
        s.name.toLowerCase().includes(q) ||
        s.englishName.toLowerCase().includes(q) ||
        prof.customTitle.toLowerCase().includes(q) ||
        s.keyExperimentOrFormula.toLowerCase().includes(q)
      );
    });
  }, [sciSearch, sciBranch]);

  const showToast = (msg: string) => {
    setActionToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setActionToast(null), 2800);
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    recorderRef.current = null;
    setIsRecording(false);
  };

  useEffect(() => {
    if (!visible) {
      setPosterPanelOpen(false);
      setScientistPickerOpen(false);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        stopRecording();
      }
    }
  }, [visible]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const handleToggleRecording = () => {
    if (isRecording) {
      stopRecording();
      return;
    }

    const canvas = getRecordingCanvas();
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      showToast('当前浏览器不支持 WebM 视频录制');
      return;
    }

    try {
      const stream = canvas.captureStream(30);
      const mimeType = pickBestVideoMimeType();
      const recorder = new MediaRecorder(
        stream,
        mimeType
          ? { mimeType, videoBitsPerSecond: 5_000_000 }
          : { videoBitsPerSecond: 5_000_000 },
      );

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType || 'video/webm' });
        chunksRef.current = [];
        stream.getTracks().forEach((t) => t.stop());
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
          a.href = url;
          a.download = `追光-${activeTitleRef.current}-${stamp}.webm`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 10000);
          showToast('已导出 3D 实验高清演示视频 (.webm)');
        }
      };

      recorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setIsRecording(false);
      showToast('视频录制启动失败，请重试');
    }
  };

  const handleConfirmExportPoster = () => {
    onExportPoster(posterSignature);
    setPosterPanelOpen(false);
    showToast('已生成 1920×1080 高清光学海报 (.png)');
  };

  if (!visible) return null;

  const formatParamValue = (def: LabParamDef, val: number) => {
    const fixed = val.toFixed(def.decimals ?? 0);
    return def.unit ? `${fixed} ${def.unit}` : fixed;
  };

  return (
    <>
      {/* Top-Left Minimal Editorial Masthead */}
      <header className="pointer-events-none fixed top-5 left-5 sm:top-6 sm:left-7 z-30 flex flex-col gap-2 max-w-[min(52vw,460px)]">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-[#060B16]/76 backdrop-blur-xl px-3.5 py-1.5 text-xs font-medium text-[#EFEAE0] hover:border-[#F5D38E]/55 hover:text-[#FFFDF7] transition-all cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#F5D38E]" />
            <span>返回星河</span>
          </button>

          <span className="hidden sm:inline text-[11px] tracking-[0.22em] text-[#F5D38E]/80 font-medium star-text-shadow whitespace-nowrap">
            追光 · 3D 光学实验室
          </span>
        </div>

        <div className="star-text-shadow space-y-1">
          <h1 className="font-editorial text-xl sm:text-2xl font-semibold tracking-[0.06em] text-[#FFFDF7] leading-snug">
            {displayTitle}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#C8C1B4]">
            <span className="font-numeric text-[#F5D38E]">{displayYear}</span>
            <span aria-hidden="true" className="text-white/25">
              /
            </span>
            <span>{displayScientistName}</span>
            <span aria-hidden="true" className="text-white/25">
              /
            </span>
            <span className="text-[#94A3B8]">点击 3D 光学器件可直接调参</span>
          </div>
        </div>
      </header>

      {/* Top-Right Single Unified Glass Studio Pill Toolbar */}
      <div className="fixed top-5 right-5 sm:top-6 sm:right-6 z-30 flex items-center rounded-full border border-white/[0.11] bg-[#060B16]/78 backdrop-blur-xl p-1 shadow-[0_14px_40px_rgba(0,0,0,0.55)]">
        <button
          type="button"
          onClick={() => onOpenAiTutor()}
          title="唤起 AI 追光导师，对话自动操控 3D 实验台"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#38BDF8]/18 border border-[#38BDF8]/40 px-3.5 py-1.5 text-xs font-semibold text-[#E0F2FE] hover:bg-[#38BDF8]/30 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Bot className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span>AI 追光</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setPosterPanelOpen(false);
            setScientistPickerOpen((v) => !v);
          }}
          title="按 53 位光学科学家切换专属 3D 代表实验"
          className={`ml-1 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            scientistPickerOpen
              ? 'bg-[#F5D38E] text-[#060912] font-semibold'
              : 'text-[#FCE3AE] hover:bg-white/[0.08]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>53 位科学家实验</span>
        </button>

        <div aria-hidden="true" className="mx-1.5 h-4 w-[1px] bg-white/[0.12]" />

        {isOrbitOffset && (
          <button
            type="button"
            onClick={onResetCamera}
            title="视角归位 (R)"
            className="rounded-full p-2 text-[#FCE3AE] hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setScientistPickerOpen(false);
            setPosterPanelOpen((v) => !v);
          }}
          title="导出 1920×1080 无水印光学海报"
          className={`rounded-full p-2 transition-colors cursor-pointer ${
            posterPanelOpen
              ? 'bg-[#F5D38E]/20 text-[#FCE3AE]'
              : 'text-[#D6CFC2] hover:bg-white/[0.08] hover:text-[#FFFDF7]'
          }`}
        >
          <ImageDown className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleToggleRecording}
          title={isRecording ? '停止录制并下载视频' : '录制 3D 实验短视频 (.webm)'}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
            isRecording
              ? 'bg-[#EF4444]/25 text-[#FECACA]'
              : 'text-[#D6CFC2] hover:bg-white/[0.08] hover:text-[#FFFDF7]'
          }`}
        >
          {isRecording ? (
            <>
              <Square className="w-3 h-3 fill-current text-[#F87171]" />
              <span className="font-numeric">{formatRecTime(recordingSeconds)}</span>
            </>
          ) : (
            <Video className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleInspector}
          aria-expanded={isInspectorOpen}
          title={isInspectorOpen ? '收起侧栏 (H)' : '展开侧栏 (H)'}
          className="rounded-full p-2 text-[#D6CFC2] hover:bg-white/[0.08] hover:text-[#FFFDF7] transition-colors cursor-pointer"
        >
          {isInspectorOpen ? (
            <ChevronRight className="w-4 h-4 text-[#F5D38E]" />
          ) : (
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#F5D38E]" />
          )}
        </button>
      </div>

      {/* 53 Scientists 3D Lab Switcher Glass Modal */}
      {scientistPickerOpen && (
        <div
          role="dialog"
          aria-label="选择 53 位光学科学家专属 3D 实验"
          className="fixed top-[68px] right-6 z-40 w-[min(92vw,420px)] max-h-[72vh] flex flex-col rounded-2xl border border-white/[0.12] bg-[#060B16]/94 backdrop-blur-2xl shadow-[0_28px_80px_rgba(0,0,0,0.88)] overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-white/[0.08]">
            <div>
              <h2 className="font-editorial text-base font-semibold text-[#FFFDF7]">
                53 位科学家专属 3D 实验库
              </h2>
              <p className="text-[11px] text-[#9E978B] mt-0.5">
                点选任意科学家，3D 装置自动切至其经典实验与历史参数
              </p>
            </div>
            <button
              type="button"
              onClick={() => setScientistPickerOpen(false)}
              className="rounded-lg p-1.5 text-[#A8A196] hover:bg-white/10 hover:text-[#FFFDF7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 py-3 space-y-2.5 border-b border-white/[0.08] bg-[#040811]/70">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#7E8796]" />
              <input
                type="text"
                value={sciSearch}
                onChange={(e) => setSciSearch(e.target.value)}
                placeholder="搜科学家或实验（如：墨子、沈括、法拉第、阿秒）..."
                className="w-full rounded-xl border border-white/[0.1] bg-white/[0.04] pl-9 pr-3 py-2 text-xs text-[#FFFDF7] placeholder:text-[#788090] focus:border-[#F5D38E]/55 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSciBranch('all')}
                className={`rounded-full px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                  sciBranch === 'all'
                    ? 'bg-[#F5D38E] text-[#060912] font-semibold'
                    : 'bg-white/[0.05] text-[#C8C1B4] hover:text-[#FFFDF7]'
                }`}
              >
                全部 53 位
              </button>
              {OPTICS_ERAS.map((era) => (
                <button
                  key={era.id}
                  type="button"
                  onClick={() => setSciBranch(era.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                    sciBranch === era.id
                      ? 'bg-[#F5D38E] text-[#060912] font-semibold'
                      : 'bg-white/[0.05] text-[#C8C1B4] hover:text-[#FFFDF7]'
                  }`}
                >
                  {era.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="optics-scroll flex-1 overflow-y-auto divide-y divide-white/[0.06]">
            {filteredScientists.map((sci) => {
              const prof = getScientist3DLabProfile(sci.id);
              const expPreset = getLabPreset(prof.experimentId);
              const isSelected = activeScientistId === sci.id;
              return (
                <button
                  key={sci.id}
                  type="button"
                  onClick={() => {
                    onSelectScientistLab(sci.id);
                    setScientistPickerOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#F5D38E]/12' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="font-editorial text-sm font-semibold text-[#FFFDF7] truncate">
                        {sci.name}
                      </span>
                      <span className="font-numeric text-[11px] text-[#F5D38E]/80 shrink-0">
                        {sci.discoveryYearLabel}
                      </span>
                    </div>
                    <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-[10px] text-[#BAE6FD] shrink-0">
                      3D · {expPreset.shortTitle}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#C8C1B4] truncate">{prof.customTitle}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Poster Export Popover */}
      {posterPanelOpen && (
        <div
          role="dialog"
          aria-label="导出 1920×1080 光学纪念海报"
          className="fixed top-[68px] right-6 z-40 w-[min(92vw,320px)] rounded-2xl border border-white/[0.12] bg-[#060B16]/94 backdrop-blur-2xl p-4 shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
            <div>
              <h2 className="font-editorial text-sm font-semibold text-[#FFFDF7]">
                导出 3D 光学纪念海报
              </h2>
              <p className="text-[11px] text-[#9E978B] mt-0.5">
                1920×1080 无水印高清原图 · 含实时读数
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPosterPanelOpen(false)}
              className="rounded-md p-1 text-[#A8A196] hover:bg-white/10 hover:text-[#FFFDF7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 space-y-3">
            <input
              type="text"
              maxLength={28}
              value={posterSignature}
              onChange={(e) => setPosterSignature(e.target.value)}
              placeholder="自定义追光者署名（可选）"
              className="w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-[#FFFDF7] placeholder:text-[#6E7685] focus:border-[#F5D38E]/65 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleConfirmExportPoster}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5D38E] px-3.5 py-2 text-xs font-semibold text-[#060912] hover:bg-[#FCE3AE] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>生成高清海报 (.png)</span>
            </button>
          </div>
        </div>
      )}

      {/* 3D 光学器件悬停定位提示标 */}
      {hoveredPart &&
        (!activePartPopup || activePartPopup.part.partId !== hoveredPart.part.partId) && (
          <div
            className="pointer-events-none fixed z-40 rounded-xl border border-[#F5D38E]/50 bg-[#050914]/90 backdrop-blur-xl px-3.5 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.75)]"
            style={{
              left: Math.min(window.innerWidth - 260, hoveredPart.x + 18),
              top: Math.max(72, hoveredPart.y - 52),
            }}
          >
            <div className="text-xs font-semibold text-[#FCE3AE]">
              点击调节 · {hoveredPart.part.label}
            </div>
            <div className="text-[11px] text-[#BEB7AA] mt-0.5">
              {hoveredPart.part.hint}
            </div>
          </div>
        )}

      {/* 3D 器件点击就地微调浮窗（智能停靠左下角不遮挡中央光路，且阻止冒泡不与 3D 旋转冲突） */}
      {activePartPopup && activePartPopup.part.experimentId === experimentId && (
        <div
          role="dialog"
          aria-label={`调节器件：${activePartPopup.part.label}`}
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-[84px] left-5 sm:left-7 z-40 w-[min(90vw,312px)] rounded-2xl border border-[#F5D38E]/45 bg-[#060B16]/90 backdrop-blur-2xl p-4 shadow-[0_24px_70px_rgba(0,0,0,0.85)] space-y-3"
        >
          <div className="flex items-start justify-between gap-2 border-b border-white/[0.08] pb-2.5">
            <div>
              <div className="text-[10px] tracking-[0.16em] text-[#F5D38E]">
                3D 器件直调 · 点击画面空白处关闭
              </div>
              <h3 className="font-editorial text-sm font-semibold text-[#FFFDF7] mt-0.5">
                {activePartPopup.part.label}
              </h3>
            </div>
            <button
              type="button"
              onClick={onDismissPartPopup}
              className="rounded-lg p-1 text-[#A8A196] hover:bg-white/10 hover:text-[#FFFDF7] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3.5">
            {preset.params
              .filter((def) => activePartPopup.part.paramKeys.includes(def.key))
              .map((def) => {
                const rawVal = params[def.key] ?? def.defaultValue;
                const effectiveMax =
                  experimentId === 'fiber-optic' && def.key === 'claddingIndex'
                    ? Math.min(def.max, Number(((params.coreIndex ?? 1.52) - 0.02).toFixed(2)))
                    : def.max;
                const val = Math.min(effectiveMax, Math.max(def.min, rawVal));
                const pct =
                  effectiveMax > def.min
                    ? ((val - def.min) / (effectiveMax - def.min)) * 100
                    : 0;
                const swatchHex = def.isWavelength ? wavelengthToHex(val) : null;

                return (
                  <div key={def.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#E6E0D4] font-medium">{def.label}</span>
                      <span className="inline-flex items-center gap-1.5 font-numeric text-xs font-semibold text-[#FCE3AE]">
                        {swatchHex && (
                          <span
                            aria-hidden="true"
                            className="inline-block h-2.5 w-2.5 rounded-sm border border-white/30"
                            style={{ backgroundColor: swatchHex }}
                          />
                        )}
                        {formatParamValue(def, val)}
                      </span>
                    </div>

                    <div className="relative flex items-center h-4">
                      <div
                        className="w-full h-[4px] rounded-full overflow-hidden pointer-events-none"
                        style={{
                          background: def.isWavelength
                            ? getSpectrumTrackGradient(def.min, effectiveMax)
                            : 'rgba(255,255,255,0.16)',
                        }}
                      >
                        {!def.isWavelength && (
                          <div
                            className="h-full rounded-full bg-[#F5D38E]"
                            style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                          />
                        )}
                      </div>
                      <input
                        type="range"
                        min={def.min}
                        max={effectiveMax}
                        step={def.step}
                        value={val}
                        onChange={(e) => onChangeParam(def.key, Number(e.target.value))}
                        className="optics-range absolute inset-0 w-full h-full"
                      />
                    </div>

                    {def.presets && def.presets.length > 0 && (
                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        {def.presets.map((opt) => {
                          const active = Math.abs(val - opt.value) < 0.015;
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => onChangeParam(def.key, opt.value)}
                              className={`rounded-lg border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#F5D38E]/80 bg-[#F5D38E]/20 text-[#FFFDF7] font-semibold'
                                  : 'border-white/10 bg-white/[0.04] text-[#C8C1B4] hover:border-white/25'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Toast */}
      {actionToast && (
        <div
          role="status"
          className="pointer-events-none fixed top-[68px] left-1/2 -translate-x-1/2 z-40 rounded-full border border-[#F5D38E]/40 bg-[#070C17]/92 backdrop-blur-xl px-4 py-2 text-xs font-medium text-[#FCE3AE] shadow-[0_12px_32px_rgba(0,0,0,0.75)]"
        >
          {actionToast}
        </div>
      )}

      {/* Right Airy Floating Glass Inspector */}
      <aside
        aria-label="3D 光学实验参数与知乎思辨面板"
        className={`fixed top-[68px] right-5 sm:right-6 bottom-[76px] z-30 w-[min(92vw,356px)] transition-transform duration-300 ease-out ${
          isInspectorOpen ? 'translate-x-0' : 'translate-x-[calc(100%+36px)] pointer-events-none'
        }`}
      >
        <div className="flex h-full flex-col rounded-2xl border border-white/[0.1] bg-[#050914]/82 backdrop-blur-2xl shadow-[0_24px_70px_rgba(0,0,0,0.72)] overflow-hidden">
          {/* Minimalist Underline Tabs */}
          <div className="grid grid-cols-2 border-b border-white/[0.08] px-3 pt-1 shrink-0">
            <button
              type="button"
              onClick={() => setInspectorTab('controls')}
              className={`inline-flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                inspectorTab === 'controls'
                  ? 'border-[#F5D38E] text-[#FFFDF7]'
                  : 'border-transparent text-[#8F96A3] hover:text-[#E5DFD3]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>参数调优</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('zhihu')}
              className={`inline-flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                inspectorTab === 'zhihu'
                  ? 'border-[#38BDF8] text-[#E0F2FE]'
                  : 'border-transparent text-[#8F96A3] hover:text-[#E0F2FE]'
              }`}
            >
              <MessageSquareQuote className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>知乎思辨</span>
            </button>
          </div>

          {inspectorTab === 'controls' ? (
            <div className="optics-scroll flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-4">
              {/* Quiet Status Strip */}
              <div
                className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                  computed.statusKind === 'blocked'
                    ? 'border-[#FB7185]/30 bg-[#1B0B12]/70 text-[#FECDD3]'
                    : computed.statusKind === 'warning'
                      ? 'border-[#F59E0B]/35 bg-[#1B1307]/70 text-[#FDE68A]'
                      : 'border-white/[0.08] bg-white/[0.03] text-[#EFE8DB]'
                }`}
              >
                {computed.statusKind === 'blocked' ? (
                  <Ban className="w-3.5 h-3.5 text-[#FB7185] shrink-0 mt-0.5" />
                ) : computed.statusKind === 'warning' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#F5D38E] shrink-0 mt-0.5" />
                )}
                <span>{computed.statusText}</span>
              </div>

              {/* Clean Borderless Quantitative Readouts */}
              <section aria-label="实时物理测量读数">
                <div
                  className={`grid gap-3 border-y border-white/[0.07] py-3 ${
                    computed.metrics.length === 4 ? 'grid-cols-2' : 'grid-cols-3'
                  }`}
                >
                  {computed.metrics.map((m) => (
                    <div key={m.label} className="min-w-0">
                      <div className="text-[10.5px] text-[#8E95A2] truncate">{m.label}</div>
                      <div
                        className={`mt-1 font-numeric text-[15px] font-semibold tracking-tight tabular-nums whitespace-nowrap ${
                          m.highlight ? 'text-[#FCE3AE]' : 'text-[#FFFDF7]'
                        }`}
                      >
                        <span>{m.value}</span>
                        {m.unit && (
                          <span className="ml-0.5 text-[10.5px] font-normal text-[#94A3B8]">
                            {m.unit}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Airy Sliders */}
              <section aria-label="实验参数调节" className="space-y-3.5">
                {preset.params.map((def) => {
                  const rawVal = params[def.key] ?? def.defaultValue;
                  const effectiveMax =
                    experimentId === 'fiber-optic' && def.key === 'claddingIndex'
                      ? Math.min(def.max, Number(((params.coreIndex ?? 1.52) - 0.02).toFixed(2)))
                      : def.max;
                  const val = Math.min(effectiveMax, Math.max(def.min, rawVal));
                  const pct =
                    effectiveMax > def.min
                      ? ((val - def.min) / (effectiveMax - def.min)) * 100
                      : 0;
                  const swatchHex = def.isWavelength ? wavelengthToHex(val) : null;

                  return (
                    <div key={def.key} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label
                          htmlFor={`lab-param-${def.key}`}
                          className="text-[#E6E0D4] font-medium"
                        >
                          {def.label}
                        </label>
                        <span className="inline-flex items-center gap-1.5 font-numeric text-xs font-semibold text-[#FCE3AE]">
                          {swatchHex && (
                            <span
                              aria-hidden="true"
                              className="inline-block h-2.5 w-2.5 rounded-sm border border-white/30"
                              style={{ backgroundColor: swatchHex }}
                            />
                          )}
                          <span>{formatParamValue(def, val)}</span>
                        </span>
                      </div>

                      <div className="relative flex items-center h-4">
                        <div
                          className="w-full h-[3.5px] rounded-full overflow-hidden pointer-events-none"
                          style={{
                            background: def.isWavelength
                              ? getSpectrumTrackGradient(def.min, effectiveMax)
                              : 'rgba(255,255,255,0.14)',
                          }}
                        >
                          {!def.isWavelength && (
                            <div
                              className="h-full rounded-full bg-[#F5D38E]"
                              style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                            />
                          )}
                        </div>
                        <input
                          id={`lab-param-${def.key}`}
                          type="range"
                          min={def.min}
                          max={effectiveMax}
                          step={def.step}
                          value={val}
                          onChange={(e) => onChangeParam(def.key, Number(e.target.value))}
                          className="optics-range absolute inset-0 w-full h-full"
                        />
                      </div>

                      {def.presets && def.presets.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {def.presets.map((opt) => {
                            const active = Math.abs(val - opt.value) < 0.015;
                            return (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => onChangeParam(def.key, opt.value)}
                                className={`rounded-full border px-2.5 py-0.5 text-[10.5px] transition-colors cursor-pointer ${
                                  active
                                    ? 'border-[#F5D38E]/75 bg-[#F5D38E]/18 text-[#FFFDF7] font-medium'
                                    : 'border-white/[0.1] bg-white/[0.03] text-[#BEB7AA] hover:border-white/25'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>

              {/* KaTeX Core Formula */}
              <section
                aria-label="实验物理方程"
                className="rounded-xl border border-white/[0.08] bg-[#03060E]/85 px-3 py-2.5"
              >
                <div
                  className="optics-katex optics-katex-compact flex items-center justify-center overflow-x-auto py-0.5 text-center text-[#FCE3AE]"
                  dangerouslySetInnerHTML={{ __html: formulaHtml }}
                />
              </section>

              {/* Concise Note */}
              <p className="text-xs leading-relaxed text-[#A8A196]">{displayNote}</p>
            </div>
          ) : (
            <div className="optics-scroll flex-1 min-h-0 overflow-y-auto px-3.5 py-3">
              <ZhihuInsightPanel
                topic={displayTitle}
                experimentId={preset.id}
                scientistName={displayScientistName}
                contextSummary={displayNote}
                compact
                onAskAi={(q) => onOpenAiTutor(q)}
              />
            </div>
          )}

          {/* Clean Pinned Footer */}
          <footer className="shrink-0 border-t border-white/[0.08] bg-[#040711]/75 px-3.5 py-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onInspectScientist(targetScientistId)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#F5D38E]/35 bg-[#F5D38E]/10 px-3 py-2 text-xs font-medium text-[#FCE3AE] hover:bg-[#F5D38E]/20 transition-colors cursor-pointer truncate"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{displayScientistName} 档案</span>
            </button>
            <button
              type="button"
              onClick={onResetParams}
              title="重置默认参数"
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-xs text-[#D6CFC2] hover:border-[#F5D38E]/45 hover:text-[#FFFDF7] transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>重置</span>
            </button>
          </footer>
        </div>
      </aside>

      {/* Bottom Sleek Floating 10-Apparatus Glass Dock */}
      <nav
        aria-label="选择 3D 交互光学实验"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[96vw]"
      >
        <div className="flex items-center gap-1 overflow-x-auto rounded-full border border-white/[0.11] bg-[#060B16]/82 backdrop-blur-xl p-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.72)]">
          {OPTICS_LAB_PRESETS.map((exp, idx) => {
            const isActive = exp.id === experimentId;
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() => onSelectExperiment(exp.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#F5D38E] text-[#060912] font-semibold shadow-[0_4px_16px_rgba(245,211,142,0.28)]'
                    : 'text-[#C8C1B4] hover:bg-white/[0.08] hover:text-[#FFFDF7]'
                }`}
              >
                <span
                  className={`font-numeric text-[10px] ${
                    isActive ? 'text-[#060912]/70' : 'text-[#F5D38E]/75'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span>{exp.shortTitle}</span>
              </button>
            );
          })}

          <div aria-hidden="true" className="mx-1 h-4 w-[1px] bg-white/[0.14] shrink-0" />

          <button
            type="button"
            onClick={() => setScientistPickerOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-3 py-1.5 text-xs font-medium text-[#BAE6FD] hover:bg-[#38BDF8]/24 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>全 53 位</span>
          </button>
        </div>
      </nav>
    </>
  );
}
