import { useEffect, useRef, useState } from 'react';
import {
  X,
  Sparkles,
  Send,
  FlaskConical,
  ArrowLeftRight,
  Orbit,
  ExternalLink,
  Loader2,
  Cpu,
  Sliders,
  Info,
  ThumbsUp,
} from 'lucide-react';
import type { LabExperimentId, LabParamValues } from '../data/opticsLabPresets';
import type {
  AiExploreAction,
  AiExploreMessage,
  BackendHealthStatus,
  EngineSourceMode,
} from '../types/aiExplore';
import { requestAiExplore } from '../services/aiClient';
import { RichPhysicsText } from './RichPhysicsText';

interface AiExploreDrawerProps {
  open: boolean;
  onClose: () => void;
  currentExperimentId: LabExperimentId;
  currentParams: LabParamValues;
  isLabMode: boolean;
  selectedScientistId: string | null;
  health: BackendHealthStatus | null;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onApplyLabParams: (experimentId: LabExperimentId, params: LabParamValues) => void;
  onFocusScientist: (scientistId: string) => void;
}

const STARTER_PROMPTS = [
  '为什么红光再亮也打不出钠金属的光电子？',
  '把光纤弯太狠为什么会漏光断网？',
  '三棱镜里为什么紫光偏折比红光大？',
  '双缝干涉真的是“人类意识观察”导致坍缩吗？',
  '红宝石激光反射率调到 99% 功率为何反而变小？',
  'LIGO 引力波和迈克尔逊干涉仪有什么关系？',
];

function formatVotes(n?: number): string | null {
  if (typeof n !== 'number' || n <= 0) return null;
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w 赞同`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k 赞同`;
  return `${n} 赞同`;
}

function formatModeBadge(mode: EngineSourceMode | undefined): {
  label: string;
  tone: string;
} {
  switch (mode) {
    case 'gemini+zhihu':
      return {
        label: 'Gemini + 知乎双引擎直连',
        tone: 'border-emerald-400/40 bg-emerald-500/12 text-emerald-300',
      };
    case 'gemini-live':
      return {
        label: 'Gemini 实时直连',
        tone: 'border-sky-400/40 bg-sky-500/12 text-sky-300',
      };
    case 'zhihu-live':
      return {
        label: '知乎开放平台直连',
        tone: 'border-sky-400/40 bg-sky-500/12 text-sky-300',
      };
    case 'openai-live':
      return {
        label: '大模型实时直连',
        tone: 'border-sky-400/40 bg-sky-500/12 text-sky-300',
      };
    default:
      return {
        label: '物理引擎演练模式',
        tone: 'border-[#F5D38E]/35 bg-[#F5D38E]/10 text-[#FCE3AE]',
      };
  }
}

export function AiExploreDrawer({
  open,
  onClose,
  currentExperimentId,
  currentParams,
  isLabMode,
  selectedScientistId,
  health,
  initialPrompt,
  onConsumeInitialPrompt,
  onApplyLabParams,
  onFocusScientist,
}: AiExploreDrawerProps) {
  const [messages, setMessages] = useState<AiExploreMessage[]>([
    {
      role: 'assistant',
      content:
        '你好！我是 **追光 AI 光学探索导师**。\n\n向我抛出任意光学疑问，我会在简洁推导的同时 **直接操控 3D 实验台参数**，并附带知乎高赞讨论溯源。点一个灵感问题试试看：',
      followUps: STARTER_PROMPTS.slice(0, 3),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [autoApplyLab, setAutoApplyLab] = useState(true);
  const [zhidaModel, setZhidaModel] = useState<'zhida-fast-1p5' | 'zhida-thinking-1p5'>('zhida-fast-1p5');
  const [activeContrastChoice, setActiveContrastChoice] = useState<
    Record<string, 'A' | 'B'>
  >({});
  const [showKeyGuide, setShowKeyGuide] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, loading]);

  const sendQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || loading) return;

    const historyForApi = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setInput('');
    setLoading(true);

    try {
      const res = await requestAiExplore({
        question: q,
        zhidaModel,
        currentExperimentId: isLabMode ? currentExperimentId : undefined,
        currentParams: isLabMode ? currentParams : undefined,
        currentScientistId: selectedScientistId,
        history: historyForApi,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.answer,
          reasoningContent: res.reasoningContent,
          actions: res.actions,
          zhihuRefs: res.zhihuRefs,
          followUps: res.followUps,
          sourceMode: res.sourceMode,
          physicsSummary: res.physicsSummary,
          physicsCard: res.physicsCard,
        },
      ]);

      if (autoApplyLab && res.actions.length > 0) {
        const firstSet = res.actions.find((a) => a.type === 'set_lab');
        if (firstSet && firstSet.type === 'set_lab') {
          onApplyLabParams(firstSet.experimentId, firstSet.params);
        }
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `连接后端服务遇到小问题：${err instanceof Error ? err.message : '网络异常'}，请确认本地 API 服务（端口 3001）已启动。`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && initialPrompt) {
      const prompt = initialPrompt;
      onConsumeInitialPrompt?.();
      void sendQuestion(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt]);

  if (!open) return null;

  const badge = formatModeBadge(health?.activeMode);

  const renderActionsBlock = (actions: AiExploreAction[], msgIdx: number) => {
    const contrastAct = actions.find((a) => a.type === 'contrast_lab');
    const setAct = actions.find((a) => a.type === 'set_lab');
    const sciAct = actions.find((a) => a.type === 'focus_scientist');
    const contrastKey = `${msgIdx}-contrast`;
    const selectedSide = activeContrastChoice[contrastKey];

    return (
      <div className="w-full space-y-2.5">
        {/* A/B Contrast Control (Primary Interactive Highlight) */}
        {contrastAct && contrastAct.type === 'contrast_lab' && (
          <div className="rounded-xl border border-[#38BDF8]/28 bg-[#071324] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#BAE6FD]">
              <span className="inline-flex items-center gap-1.5">
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                <span>{contrastAct.label}</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveContrastChoice((prev) => ({ ...prev, [contrastKey]: 'A' }));
                  onApplyLabParams(contrastAct.experimentId, contrastAct.stepA.params);
                }}
                className={`rounded-lg border px-3 py-2 text-left transition-all cursor-pointer ${
                  selectedSide === 'A'
                    ? 'border-[#38BDF8] bg-[#38BDF8]/18 text-[#FFFDF7] shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                    : 'border-white/12 bg-white/[0.03] text-[#D8D1C4] hover:border-[#38BDF8]/55'
                }`}
              >
                <div className="text-[10px] font-numeric tracking-wider text-[#38BDF8]">
                  对照组 A
                </div>
                <div className="mt-0.5 text-xs font-medium truncate">
                  {contrastAct.stepA.label}
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveContrastChoice((prev) => ({ ...prev, [contrastKey]: 'B' }));
                  onApplyLabParams(contrastAct.experimentId, contrastAct.stepB.params);
                }}
                className={`rounded-lg border px-3 py-2 text-left transition-all cursor-pointer ${
                  selectedSide === 'B'
                    ? 'border-[#F5D38E] bg-[#F5D38E]/18 text-[#FFFDF7] shadow-[0_0_16px_rgba(245,211,142,0.18)]'
                    : 'border-white/12 bg-white/[0.03] text-[#D8D1C4] hover:border-[#F5D38E]/55'
                }`}
              >
                <div className="text-[10px] font-numeric tracking-wider text-[#F5D38E]">
                  对照组 B
                </div>
                <div className="mt-0.5 text-xs font-medium truncate">
                  {contrastAct.stepB.label}
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Compact Secondary Action Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {setAct && setAct.type === 'set_lab' && (
            <button
              type="button"
              onClick={() => onApplyLabParams(setAct.experimentId, setAct.params)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5D38E]/45 bg-[#F5D38E]/12 px-3 py-1.5 text-xs font-medium text-[#FCE3AE] hover:bg-[#F5D38E]/22 transition-colors cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>重置到演示参数</span>
            </button>
          )}
          {sciAct && sciAct.type === 'focus_scientist' && (
            <button
              type="button"
              onClick={() => onFocusScientist(sciAct.scientistId)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-1.5 text-xs text-[#DED8CC] hover:border-[#F5D38E]/55 hover:text-[#FCE3AE] transition-colors cursor-pointer"
            >
              <Orbit className="w-3.5 h-3.5 text-[#F5D38E]" />
              <span>{sciAct.label}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <aside
      role="dialog"
      aria-label="追光 AI 光学探索导师"
      className="fixed top-4 left-4 bottom-4 z-50 w-[min(94vw,468px)] flex flex-col rounded-2xl border border-white/14 bg-[#060A15]/96 text-[#F5F2EB] shadow-[0_28px_90px_rgba(0,0,0,0.9)] overflow-hidden"
    >
      {/* Top Hairline */}
      <div
        className="h-[2px] w-full shrink-0"
        style={{
          background:
            'linear-gradient(90deg, #38BDF8 0%, #F5D38E 55%, rgba(167,139,250,0.6) 100%)',
        }}
      />

      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#050812]">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#38BDF8] shrink-0" />
            <h2 className="font-editorial text-lg font-semibold tracking-wider text-[#FFFDF7]">
              追光 · AI 探索导师
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium ${badge.tone}`}
            >
              <Cpu className="w-3 h-3" />
              <span>{badge.label}</span>
            </span>
            {health && !health.zhihuConfigured && (
              <button
                type="button"
                onClick={() => setShowKeyGuide((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-[#FCE3AE] cursor-pointer"
              >
                <Info className="w-3 h-3" />
                <span>接入知乎 API</span>
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="关闭 AI 探索导师"
          className="rounded-lg border border-white/12 p-2 text-[#B8B1A5] hover:text-[#FFFDF7] hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Collapsible API Guide */}
      {showKeyGuide && (
        <div className="px-5 py-3 border-b border-[#F5D38E]/20 bg-[#0A1120] text-xs leading-relaxed text-[#D8D1C4] space-y-1.5">
          <p className="font-medium text-[#FCE3AE]">
            无需 Gemini API，仅填知乎密钥即可全量直连！
          </p>
          <p className="text-[#A8A196]">
            在项目根目录新建 <code className="text-[#38BDF8]">.env.local</code>，填入{' '}
            <code className="text-[#FCE3AE]">ZHIHU_ACCESS_SECRET</code> 并重启服务，即可切换为「知乎开放平台直连」。
          </p>
        </div>
      )}

      {/* Auto-Sync & Zhida Model Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-b border-white/[0.07] bg-[#070C19] text-xs">
        <div className="inline-flex items-center rounded-lg border border-white/12 bg-[#050812] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setZhidaModel('zhida-fast-1p5')}
            className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
              zhidaModel === 'zhida-fast-1p5'
                ? 'bg-[#38BDF8] text-[#040914] font-semibold'
                : 'text-[#9E978B] hover:text-[#FFFDF7]'
            }`}
          >
            快速直答
          </button>
          <button
            type="button"
            onClick={() => setZhidaModel('zhida-thinking-1p5')}
            className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
              zhidaModel === 'zhida-thinking-1p5'
                ? 'bg-[#F5D38E] text-[#060912] font-semibold'
                : 'text-[#9E978B] hover:text-[#FFFDF7]'
            }`}
          >
            深度思考
          </button>
        </div>

        <div className="inline-flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#B8B1A5]">
            <Sliders className="w-3.5 h-3.5 text-[#F5D38E]" />
            <span>自动调参</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={autoApplyLab}
            onClick={() => setAutoApplyLab((v) => !v)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
              autoApplyLab ? 'bg-[#38BDF8]' : 'bg-white/18'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#060912] transition-transform ${
                autoApplyLab ? 'translate-x-4.5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Conversation Stream (Airy Editorial Rhythm) */}
      <div className="optics-scroll flex-1 overflow-y-auto px-5 py-5 space-y-6">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex flex-col gap-3 ${
              msg.role === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            {msg.role === 'user' ? (
              <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-[#F5D38E] px-4 py-2.5 text-[13.5px] font-medium leading-relaxed text-[#060912] shadow-[0_6px_20px_rgba(245,211,142,0.16)]">
                {msg.content}
              </div>
            ) : (
              <div className="w-full rounded-2xl border border-white/10 bg-[#0A1020]/90 px-4 py-4 shadow-[0_10px_30px_rgba(0,0,0,0.35)] space-y-3">
                {msg.reasoningContent && (
                  <details className="rounded-xl border border-[#F5D38E]/22 bg-[#060B17] px-3 py-2 text-xs text-[#C7C0B4]">
                    <summary className="cursor-pointer select-none font-medium text-[#FCE3AE]">
                      查看知乎直答深度思考过程
                    </summary>
                    <p className="mt-2 whitespace-pre-line leading-relaxed text-[#A8A196]">
                      {msg.reasoningContent}
                    </p>
                  </details>
                )}
                <RichPhysicsText text={msg.content} />
              </div>
            )}

            {/* Museum-Grade Quantitative Readout Strip */}
            {msg.physicsCard && (
              <div className="w-full rounded-xl border border-white/10 bg-[#050914] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium tracking-[0.12em] text-[#F5D38E]">
                    {msg.physicsCard.experimentTitle} · 实时解算读数
                  </span>
                  <span className="font-numeric text-[10px] tracking-widest text-[#7E8899]">
                    LIVE
                  </span>
                </div>
                <div
                  className={`grid gap-2 ${
                    msg.physicsCard.metrics.length === 4 ? 'grid-cols-2' : 'grid-cols-3'
                  }`}
                >
                  {msg.physicsCard.metrics.map((m) => (
                    <div
                      key={m.label}
                      className={`rounded-lg border px-2.5 py-2 ${
                        m.highlight
                          ? 'border-[#F5D38E]/35 bg-[#0D1426]'
                          : 'border-white/[0.08] bg-[#070C18]'
                      }`}
                    >
                      <div className="text-[10.5px] text-[#9E978B] truncate">
                        {m.label}
                      </div>
                      <div
                        className={`mt-1 font-numeric text-[15px] font-semibold tracking-tight tabular-nums ${
                          m.highlight ? 'text-[#FCE3AE]' : 'text-[#FFFDF7]'
                        }`}
                      >
                        <span>{m.value}</span>
                        {m.unit && (
                          <span className="ml-1 text-[11px] font-normal text-[#94A3B8]">
                            {m.unit}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Interactive 3D Actions */}
            {msg.actions && msg.actions.length > 0 && renderActionsBlock(msg.actions, idx)}

            {/* Zhihu Community References (Clean & Traceable) */}
            {msg.zhihuRefs && msg.zhihuRefs.length > 0 && (
              <div className="w-full space-y-2 pt-0.5">
                <div className="text-[11px] font-medium tracking-[0.12em] text-[#7DD3FC]">
                  知乎高赞讨论溯源
                </div>
                <div className="space-y-2">
                  {msg.zhihuRefs.slice(0, 2).map((ref, rIdx) => {
                    const votesText = formatVotes(ref.voteCount);
                    return (
                      <a
                        key={rIdx}
                        href={ref.url}
                        target="_blank"
                        rel="noreferrer"
                        className="group block rounded-xl border border-white/10 bg-[#060C19] px-3.5 py-3 hover:border-[#38BDF8]/50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2.5 text-[13px] font-medium text-[#F2EDE3] group-hover:text-[#BAE6FD]">
                          <span className="leading-snug">{ref.title}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#38BDF8]" />
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#9C968B] line-clamp-2">
                          {ref.excerpt}
                        </p>
                        {(ref.author || votesText || ref.sourceChannel) && (
                          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#7E8796]">
                            {ref.sourceChannel === 'global_search' && (
                              <span className="rounded bg-[#38BDF8]/12 px-1.5 py-0.5 text-[10px] text-[#7DD3FC]">
                                全网搜索{ref.authorityLevel ? ` · 权威 Lv.${ref.authorityLevel}` : ''}
                              </span>
                            )}
                            {ref.sourceChannel === 'zhihu_search' && (
                              <span className="rounded bg-[#F5D38E]/12 px-1.5 py-0.5 text-[10px] text-[#FCE3AE]">
                                知乎站内
                              </span>
                            )}
                            {ref.author && <span>{ref.author}</span>}
                            {ref.authorBadgeText && (
                              <span className="text-[#38BDF8]/85">{ref.authorBadgeText}</span>
                            )}
                            {votesText && (
                              <span className="inline-flex items-center gap-1 font-numeric text-[#F5D38E]/85">
                                <ThumbsUp className="w-3 h-3" />
                                {votesText}
                              </span>
                            )}
                          </div>
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Follow-Up Question Chips */}
            {msg.followUps && msg.followUps.length > 0 && idx === messages.length - 1 && (
              <div className="w-full flex flex-wrap gap-2 pt-1">
                {msg.followUps.map((fq, fIdx) => (
                  <button
                    key={fIdx}
                    type="button"
                    disabled={loading}
                    onClick={() => void sendQuestion(fq)}
                    className="rounded-full border border-white/14 bg-white/[0.04] px-3 py-1.5 text-xs text-[#DED8CC] hover:border-[#F5D38E]/60 hover:text-[#FCE3AE] disabled:opacity-50 transition-colors cursor-pointer text-left"
                  >
                    {fq}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="inline-flex items-center gap-2.5 rounded-xl border border-[#38BDF8]/30 bg-[#081526] px-4 py-2.5 text-xs text-[#BAE6FD]">
            <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
            <span>正在解算物理方程、检索知乎高赞并同步 3D 实验台...</span>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Secondary Starter Prompts */}
      {messages.length === 1 && (
        <div className="px-5 pb-3 flex flex-wrap gap-2">
          {STARTER_PROMPTS.slice(3).map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendQuestion(prompt)}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-[#B8B1A5] hover:border-[#38BDF8]/50 hover:text-[#E0F2FE] transition-colors cursor-pointer text-left"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="shrink-0 border-t border-white/10 bg-[#050812] p-3.5"
      >
        <div className="flex items-center gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="输入光学问题，或说“演示光电效应截止频率”..."
            className="flex-1 rounded-xl border border-white/14 bg-[#0B1224] px-3.5 py-2.5 text-[13px] text-[#FFFDF7] placeholder:text-[#788090] focus:border-[#38BDF8]/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="发送问题"
            className="inline-flex items-center justify-center rounded-xl bg-[#38BDF8] px-4 py-2.5 text-xs font-semibold text-[#040914] hover:bg-[#7DD3FC] disabled:opacity-45 transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </aside>
  );
}
