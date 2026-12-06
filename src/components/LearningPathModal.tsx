import { useEffect, useState } from 'react';
import {
  X,
  Compass,
  Sparkles,
  FlaskConical,
  Orbit,
  Loader2,
  HelpCircle,
  Wand2,
} from 'lucide-react';
import type { LabExperimentId, LabParamValues } from '../data/opticsLabPresets';
import { getLabPreset } from '../data/opticsLabPresets';
import { getScientistById } from '../data/opticsScientists';
import type { LearningPathResult } from '../types/aiExplore';
import { requestLearningPath } from '../services/aiClient';

interface LearningPathModalProps {
  open: boolean;
  onClose: () => void;
  onLaunchLabStep: (
    experimentId: LabExperimentId,
    params?: LabParamValues,
  ) => void;
  onInspectScientist: (scientistId: string) => void;
  onAskAiAboutChallenge: (question: string) => void;
}

const AUDIENCE_TABS: Array<{
  key: 'highschool' | 'undergrad' | 'curious';
  label: string;
  desc: string;
}> = [
  { key: 'curious', label: '硬核科普探索', desc: '零门槛玩懂 2400 年光之革命' },
  { key: 'highschool', label: '高中物理冲刺', desc: '直击折射/干涉/光电高频易错点' },
  { key: 'undergrad', label: '光电/物理本科', desc: '衔接物理光学、波导与激光原理' },
];

export function LearningPathModal({
  open,
  onClose,
  onLaunchLabStep,
  onInspectScientist,
  onAskAiAboutChallenge,
}: LearningPathModalProps) {
  const [audienceKey, setAudienceKey] = useState<'highschool' | 'undergrad' | 'curious'>('curious');
  const [customGoal, setCustomGoal] = useState('');
  const [pathResult, setPathResult] = useState<LearningPathResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPath = async (
    key: 'highschool' | 'undergrad' | 'curious' | 'custom',
    goal?: string,
  ) => {
    setLoading(true);
    setError(null);
    try {
      const res = await requestLearningPath({ audienceKey: key, customGoal: goal });
      setPathResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成学习路径失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && !pathResult) {
      void loadPath('curious');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI 个性化追光星轨学习路径"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/72"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-[#F5D38E]/28 bg-[#070B16] text-[#F5F2EB] shadow-[0_24px_80px_rgba(0,0,0,0.9)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-[2px] w-full shrink-0"
          style={{
            background:
              'linear-gradient(90deg, #F5D38E 0%, #38BDF8 58%, rgba(245,211,142,0.18) 100%)',
          }}
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-white/10 bg-[#050811]">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs text-[#F5D38E] tracking-[0.14em] font-medium">
              <Compass className="w-4 h-4" />
              <span>AI 定制追光星轨 · 体系化探索路线</span>
            </div>
            <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-[#FFFDF7]">
              定制你的专属 3D 光学学习路径
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭学习路径弹窗"
            className="rounded-lg border border-white/12 p-2 text-[#B8B1A5] hover:text-[#FFFDF7] hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Audience Presets + Custom Goal Composer */}
        <div className="px-6 py-4 border-b border-white/10 bg-[#050914] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {AUDIENCE_TABS.map((tab) => {
              const active = audienceKey === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setAudienceKey(tab.key);
                    void loadPath(tab.key);
                  }}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#F5D38E]/75 bg-[#F5D38E]/14 text-[#FFFDF7]'
                      : 'border-white/10 bg-white/[0.03] text-[#C8C1B4] hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-semibold">{tab.label}</div>
                  <div className="mt-0.5 text-[11px] text-[#9E978B]">{tab.desc}</div>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!customGoal.trim()) return;
              void loadPath('custom', customGoal.trim());
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <input
              type="text"
              value={customGoal}
              onChange={(e) => setCustomGoal(e.target.value)}
              placeholder="或者输入你的自定义目标，例如：想搞懂光刻机衍射极限与激光原理..."
              className="flex-1 rounded-lg border border-white/14 bg-[#0B1224] px-3.5 py-2 text-xs text-[#FFFDF7] placeholder:text-[#788090] focus:border-[#38BDF8]/70 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !customGoal.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#040914] hover:bg-[#7DD3FC] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>AI 重新规划路线</span>
            </button>
          </form>
        </div>

        {/* Path Steps Body */}
        <div className="optics-scroll flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-[#BAE6FD]">
              <Loader2 className="w-6 h-6 animate-spin text-[#38BDF8]" />
              <span>AI 正在从 53 位光学群星与 6 组实验台中编排你的专属星轨...</span>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-400/30 bg-rose-950/30 p-4 text-xs text-rose-200">
              {error}
            </div>
          ) : pathResult ? (
            <>
              <div className="rounded-xl border border-[#F5D38E]/25 bg-[#0A1122] p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-editorial text-lg font-semibold text-[#FCE3AE]">
                    {pathResult.title}
                  </h3>
                  <span className="rounded-full border border-white/14 bg-white/[0.05] px-2.5 py-0.5 text-[10.5px] text-[#D8D1C4]">
                    {pathResult.audience}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#D2CBC0]">
                  {pathResult.summary}
                </p>
              </div>

              <div className="space-y-3">
                {pathResult.steps.map((step) => {
                  const expPreset = step.experimentId
                    ? getLabPreset(step.experimentId)
                    : null;
                  const sci = step.scientistId
                    ? getScientistById(step.scientistId)
                    : null;

                  return (
                    <article
                      key={step.order}
                      className="rounded-xl border border-white/10 bg-[#050914] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#F5D38E]/60 bg-[#F5D38E]/15 font-numeric text-xs font-semibold text-[#FCE3AE]">
                            0{step.order}
                          </div>
                          <div>
                            <h4 className="font-editorial text-base font-semibold text-[#FFFDF7]">
                              {step.title}
                            </h4>
                            <p className="mt-1 text-xs leading-relaxed text-[#C8C1B4]">
                              {step.rationale}
                            </p>
                          </div>
                        </div>
                      </div>

                      {step.challengeQuestion && (
                        <div className="flex items-start gap-2 rounded-lg border border-[#38BDF8]/25 bg-[#071526] px-3 py-2 text-xs text-[#E0F2FE]">
                          <HelpCircle className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5" />
                          <span>
                            <strong className="text-[#7DD3FC]">动手验证题：</strong>
                            {step.challengeQuestion}
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {step.experimentId && expPreset && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onLaunchLabStep(step.experimentId!, step.suggestedParams);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5D38E] px-3 py-1.5 text-xs font-semibold text-[#060912] hover:bg-[#FCE3AE] transition-colors cursor-pointer"
                          >
                            <FlaskConical className="w-3.5 h-3.5" />
                            <span>进入「{expPreset.shortTitle}」实演</span>
                          </button>
                        )}

                        {sci && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onInspectScientist(sci.id);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-1.5 text-xs text-[#E5DFD3] hover:border-[#F5D38E]/60 hover:text-[#FCE3AE] transition-colors cursor-pointer"
                          >
                            <Orbit className="w-3.5 h-3.5 text-[#F5D38E]" />
                            <span>{sci.name} 档案与知乎思辨</span>
                          </button>
                        )}

                        {step.challengeQuestion && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onAskAiAboutChallenge(step.challengeQuestion);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/40 bg-[#081A2E] px-3 py-1.5 text-xs text-[#BAE6FD] hover:bg-[#38BDF8]/20 transition-colors cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
                            <span>让 AI 导师演示这题</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
