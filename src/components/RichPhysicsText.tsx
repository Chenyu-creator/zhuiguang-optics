import { Fragment, useMemo, type ReactNode } from 'react';
import katex from 'katex';

interface RichPhysicsTextProps {
  text: string;
  className?: string;
}

function renderLatexHtml(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
    });
  } catch {
    return expr;
  }
}

/**
 * 渲染行内片段：支持 **加粗**（允许内部嵌套 $...$ 公式）、行内公式 $...$ / \(...\)、`行内代码`
 */
function renderInlineNodes(input: string, keyPrefix: string) {
  const boldRegex = /\*\*([\s\S]+?)\*\*/g;
  const parts: Array<{ type: 'bold' | 'plain'; content: string }> = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = boldRegex.exec(input)) !== null) {
    if (match.index > lastIdx) {
      parts.push({ type: 'plain', content: input.slice(lastIdx, match.index) });
    }
    parts.push({ type: 'bold', content: match[1] });
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < input.length) {
    parts.push({ type: 'plain', content: input.slice(lastIdx) });
  }

  return parts.map((part, pIdx) => {
    const inner = renderMathAndCode(part.content, `${keyPrefix}-b${pIdx}`);
    if (part.type === 'bold') {
      return (
        <strong
          key={`${keyPrefix}-strong-${pIdx}`}
          className="font-semibold text-[#FFFDF7] tracking-[0.01em]"
        >
          {inner}
        </strong>
      );
    }
    return <Fragment key={`${keyPrefix}-plain-${pIdx}`}>{inner}</Fragment>;
  });
}

function renderMathAndCode(input: string, keyPrefix: string) {
  const tokenRegex = /(\$(?!\$)([^$\n]+?)\$|\\\((.+?)\\\)|`([^`\n]+?)`)/g;
  const nodes: ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(input.slice(lastIdx, match.index));
    }

    if (match[2] !== undefined || match[3] !== undefined) {
      const expr = match[2] ?? match[3] ?? '';
      const html = renderLatexHtml(expr, false);
      nodes.push(
        <span
          key={`${keyPrefix}-math-${idx}`}
          className="inline-block align-baseline mx-1 text-[#FCE3AE] [&_.katex]:text-[1.06em]"
          dangerouslySetInnerHTML={{ __html: html }}
        />,
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <code
          key={`${keyPrefix}-code-${idx}`}
          className="mx-1 rounded-md border border-white/12 bg-white/[0.06] px-1.5 py-0.5 font-numeric text-[0.88em] text-[#7DD3FC]"
        >
          {match[4]}
        </code>,
      );
    }

    lastIdx = match.index + match[0].length;
    idx++;
  }

  if (lastIdx < input.length) {
    nodes.push(input.slice(lastIdx));
  }

  return nodes;
}

/**
 * 杂志级物理与光学富文本排版组件：
 * - 大呼吸感行距与段落留白，杜绝密密麻麻
 * - $$...$$ / \[...\] 渲染为居中精装暗金 KaTeX 公式标本框
 * - **加粗** 与行内 $...$ 公式完美嵌套融合
 */
export function RichPhysicsText({ text, className = '' }: RichPhysicsTextProps) {
  const blocks = useMemo(() => {
    const normalized = text.replace(/\r\n/g, '\n').trim();
    const blockMathRegex = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\])/g;
    const rawSegments = normalized.split(blockMathRegex).filter((s) => s.trim().length > 0);

    return rawSegments.map((seg) => {
      const trimmed = seg.trim();
      if (
        (trimmed.startsWith('$$') && trimmed.endsWith('$$')) ||
        (trimmed.startsWith('\\[') && trimmed.endsWith('\\]'))
      ) {
        const expr = trimmed.slice(2, -2).trim();
        return { type: 'math-block' as const, content: expr };
      }
      return { type: 'text' as const, content: trimmed };
    });
  }, [text]);

  return (
    <div className={`space-y-3 text-[13.5px] sm:text-[14px] leading-[1.88] text-[#DED8CC] ${className}`}>
      {blocks.map((block, bIdx) => {
        if (block.type === 'math-block') {
          const html = renderLatexHtml(block.content, true);
          return (
            <div
              key={`mb-${bIdx}`}
              className="relative my-2 overflow-x-auto rounded-xl border border-[#F5D38E]/22 bg-[#040812] px-4 py-3 text-center text-[#FCE3AE] shadow-[inset_0_1px_0_rgba(245,211,142,0.08)]"
            >
              <div
                className="optics-katex optics-scroll [&_.katex-display]:my-0 [&_.katex]:text-[1.15em]"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </div>
          );
        }

        const lines = block.content.split('\n').filter((l) => l.trim().length > 0);
        return (
          <div key={`tb-${bIdx}`} className="space-y-2.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              const headingMatch = /^#{1,4}\s+(.+)$/.exec(trimmed);
              if (headingMatch) {
                return (
                  <h4
                    key={`h-${bIdx}-${lIdx}`}
                    className="pt-1 font-editorial text-[14.5px] font-semibold tracking-wide text-[#FCE3AE]"
                  >
                    {renderInlineNodes(headingMatch[1], `h-${bIdx}-${lIdx}`)}
                  </h4>
                );
              }

              const orderedMatch = /^(\d+)\.\s+(.+)$/.exec(trimmed);
              if (orderedMatch) {
                return (
                  <div key={`ol-${bIdx}-${lIdx}`} className="flex items-start gap-2.5">
                    <span className="mt-[5px] inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md border border-[#F5D38E]/28 bg-[#F5D38E]/12 px-1 font-numeric text-[11px] font-semibold text-[#FCE3AE]">
                      {orderedMatch[1]}
                    </span>
                    <div className="min-w-0 flex-1">
                      {renderInlineNodes(orderedMatch[2], `ol-${bIdx}-${lIdx}`)}
                    </div>
                  </div>
                );
              }

              const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
              if (bulletMatch) {
                return (
                  <div key={`ul-${bIdx}-${lIdx}`} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]"
                    />
                    <div className="min-w-0 flex-1">
                      {renderInlineNodes(bulletMatch[1], `ul-${bIdx}-${lIdx}`)}
                    </div>
                  </div>
                );
              }

              return (
                <p key={`p-${bIdx}-${lIdx}`} className="m-0">
                  {renderInlineNodes(trimmed, `p-${bIdx}-${lIdx}`)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
