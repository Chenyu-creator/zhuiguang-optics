import { useEffect, useState } from 'react';
import {
  MessageSquareQuote,
  AlertTriangle,
  ExternalLink,
  Loader2,
  Sparkles,
  CheckCircle2,
  ThumbsUp,
} from 'lucide-react';
import type { LabExperimentId } from '../data/opticsLabPresets';
import type { ZhihuInsightBundle } from '../types/aiExplore';
import { requestZhihuInsights } from '../services/aiClient';
import { RichPhysicsText } from './RichPhysicsText';

interface ZhihuInsightPanelProps {
  topic: string;
  experimentId?: LabExperimentId;
  scientistName?: string;
  contextSummary?: string;
  compact?: boolean;
  onAskAi?: (question: string) => void;
}

function formatVotes(n?: number): string | null {
  if (typeof n !== 'number' || n <= 0) return null;
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w 赞同`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k 赞同`;
  return `${n} 赞同`;
}

export function ZhihuInsightPanel({
  topic,
  experimentId,
  scientistName,
  contextSummary,
  compact = false,
  onAskAi,
}: ZhihuInsightPanelProps) {
  const [data, setData] = useState<ZhihuInsightBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    void requestZhihuInsights({
      topic,
      experimentId,
      scientistName,
      contextSummary,
    })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '加载知乎思辨失败');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [topic, experimentId, scientistName, contextSummary]);

  if (loading) {
    return (
      <div className="rounded-xl border border-[#38BDF8]/25 bg-[#060E1D] p-4 flex items-center gap-2.5 text-xs text-[#BAE6FD]">
        <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8] shrink-0" />
        <span>正在同步知乎社区多视角思辨与误区对照...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#060B17] p-4 text-xs text-[#A8A196]">
        {error || '暂未获取到思辨内容，请稍后重试。'}
      </div>
    );
  }

  return (
    <section
      aria-label="知乎社区视角与思辨对照"
      className={`rounded-xl border border-[#38BDF8]/25 bg-[#050B18] ${
        compact ? 'p-3.5 space-y-4' : 'p-5 space-y-5'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <MessageSquareQuote className="w-4 h-4 text-[#38BDF8] shrink-0" />
          <h3 className="text-[13px] font-semibold tracking-[0.1em] text-[#E0F2FE]">
            知乎社区视角与思辨对照
          </h3>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium ${
            data.sourceMode === 'zhihu-live'
              ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-300'
              : 'border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#BAE6FD]'
          }`}
        >
          {data.sourceMode === 'zhihu-live'
            ? '知乎开放平台实时直连'
            : '知乎精选光学思辨库'}
        </span>
      </div>

      {/* Consensus */}
      <div className="rounded-xl border border-white/10 bg-[#081224] px-3.5 py-3 space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#F5D38E]">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#F5D38E]" />
          <span>物理核心共识</span>
        </div>
        <RichPhysicsText
          text={data.consensus}
          className="!text-[12.5px] !leading-[1.82] !text-[#E5DFD3]"
        />
      </div>

      {/* Multi-Perspective Contrast Grid */}
      <div className="space-y-2.5">
        <div className="text-[11px] font-medium tracking-[0.12em] text-[#94A3B8]">
          多维视角对照
        </div>
        <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
          {data.perspectives.map((p, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5 space-y-2"
            >
              <div className="text-[10.5px] font-medium text-[#38BDF8]">{p.stance}</div>
              <div className="text-[13px] font-semibold text-[#FFFDF7] leading-snug">
                {p.title}
              </div>
              <RichPhysicsText
                text={p.summary}
                className="!text-[12px] !leading-[1.8] !text-[#C8C1B4]"
              />
              {p.tags && p.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {p.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] text-[#A8A196]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Common Misconceptions */}
      {data.misconceptions.length > 0 && (
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.12em] text-[#FDE68A]">
            <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>知乎高赞常见误区排雷</span>
          </div>
          <div className="space-y-2.5">
            {data.misconceptions.map((m, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#F59E0B]/28 bg-[#171106] px-3.5 py-3 space-y-1.5"
              >
                <p className="text-xs font-semibold leading-relaxed text-[#FDE68A]">
                  误区：{m.myth}
                </p>
                <RichPhysicsText
                  text={`**纠偏**：${m.correction}`}
                  className="!text-[12px] !leading-[1.8] !text-[#E5DFD3]"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Traceable Zhihu References */}
      {data.references.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-medium tracking-[0.12em] text-[#94A3B8]">
            知乎高赞讨论溯源
          </div>
          <div className="space-y-2">
            {data.references.slice(0, compact ? 2 : 3).map((ref, idx) => {
              const votesText = formatVotes(ref.voteCount);
              return (
                <a
                  key={idx}
                  href={ref.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group block rounded-xl border border-white/[0.09] bg-white/[0.02] px-3.5 py-3 hover:border-[#38BDF8]/50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="text-[12.5px] font-medium text-[#EFEAE0] group-hover:text-[#7DD3FC] leading-snug">
                      {ref.title}
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5" />
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#9F988C] line-clamp-2">
                    {ref.excerpt}
                  </p>
                  {(ref.author || votesText) && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] text-[#7E8796]">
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

      {/* One-Click Ask AI Tutor */}
      {onAskAi && (
        <button
          type="button"
          onClick={() =>
            onAskAi(`请结合 3D 实验台帮我深入拆解「${topic}」的核心物理机制和常见误区`)
          }
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#38BDF8]/45 bg-[#081A2E] px-3.5 py-2.5 text-xs font-medium text-[#E0F2FE] hover:bg-[#38BDF8]/20 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span>向 AI 追光导师追问并 3D 实演</span>
        </button>
      )}
    </section>
  );
}
