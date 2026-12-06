import React, { useMemo } from 'react';
import katex from 'katex';

interface RichPhysicsTextProps {
  text: string;
  className?: string;
}

/**
 * Renders mathematical expressions via KaTeX safely with full error handling.
 */
function renderKaTeX(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex.trim(), {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
    });
  } catch {
    // Graceful fallback to clean text if KaTeX parser fails
    return displayMode ? `\n${latex}\n` : latex;
  }
}

/**
 * Parses inline formatting: inline math ($...$ or \(...\)), bold (**...**), and inline code (`...`).
 */
function renderInlineContent(content: string): React.ReactNode[] {
  // Regex matches:
  // 1. $...$ (inline math, not preceded or followed by $)
  // 2. \(...\) (inline math)
  // 3. **...** (bold)
  // 4. `...` (code)
  const regex = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$(?:\\.|[^\$\n])+\$|\\\([\s\S]*?\\\)|\*\*[^*]+?\*\*|`[^`]+?`)/g;
  const parts = content.split(regex);

  return parts.map((part, idx) => {
    if (!part) return null;

    // Block math embedded inline: $$...$$ or \[...\]
    if (
      (part.startsWith('$$') && part.endsWith('$$')) ||
      (part.startsWith('\\[') && part.endsWith('\\]'))
    ) {
      const raw = part.startsWith('$$') ? part.slice(2, -2) : part.slice(2, -2);
      const html = renderKaTeX(raw, true);
      return (
        <div
          key={idx}
          className="rich-math-block my-2"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    // Inline math: $...$ or \(...\)
    if (
      (part.startsWith('$') && part.endsWith('$') && part.length > 2) ||
      (part.startsWith('\\(') && part.endsWith('\\)'))
    ) {
      const raw = part.startsWith('$') ? part.slice(1, -1) : part.slice(2, -2);
      const html = renderKaTeX(raw, false);
      return (
        <span
          key={idx}
          className="rich-math-inline align-baseline mx-0.5"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    // Bold text: **text**
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      const inner = part.slice(2, -2);
      return (
        <strong key={idx} className="font-semibold text-[#FFFDF7]">
          {renderInlineContent(inner)}
        </strong>
      );
    }

    // Inline code: `code`
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      const inner = part.slice(1, -1);
      return (
        <code
          key={idx}
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-[#F5D38E]"
        >
          {inner}
        </code>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Unified Publication-Grade Rich Physics & KaTeX Component.
 * Parses Block Math ($$...$$ / \[...\]), Inline Math ($...$),
 * Markdown Bold (**text**), Headings (###), Bullet Points (- / *), and Paragraphs.
 * Completely eliminates raw LaTeX and unstyled text leakage!
 */
export const RichPhysicsText: React.FC<RichPhysicsTextProps> = React.memo(function RichPhysicsText({
  text,
  className = '',
}) {
  const elements = useMemo(() => {
    if (!text) return null;

    // Normalize Windows line endings and trim excess outer space
    const normalized = text.replace(/\r\n/g, '\n');

    // Split text by block math delimiter $$...$$ or \[...\]
    const blockMathRegex = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\])/g;
    const segments = normalized.split(blockMathRegex);

    const renderedNodes: React.ReactNode[] = [];

    segments.forEach((seg, segIdx) => {
      if (!seg) return;

      // Check if this segment is a full block math chunk
      if (
        (seg.startsWith('$$') && seg.endsWith('$$')) ||
        (seg.startsWith('\\[') && seg.endsWith('\\]'))
      ) {
        const rawLatex = seg.startsWith('$$') ? seg.slice(2, -2) : seg.slice(2, -2);
        const html = renderKaTeX(rawLatex, true);
        renderedNodes.push(
          <div
            key={`block-${segIdx}`}
            className="rich-math-block"
            dangerouslySetInnerHTML={{ __html: html }}
          />,
        );
        return;
      }

      // Normal text segment: parse paragraphs and list items
      const lines = seg.split('\n');
      let currentList: { type: 'ul' | 'ol'; items: string[] } | null = null;

      const flushList = (listKey: string) => {
        if (!currentList) return;
        if (currentList.type === 'ul') {
          renderedNodes.push(
            <ul key={listKey} className="my-2 space-y-1.5 pl-1.5 text-[13.5px] leading-[1.85] text-[#D8D2C5]">
              {currentList.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F5D38E]/80" />
                  <span className="flex-1">{renderInlineContent(item)}</span>
                </li>
              ))}
            </ul>,
          );
        } else {
          renderedNodes.push(
            <ol key={listKey} className="my-2 space-y-1.5 pl-1.5 text-[13.5px] leading-[1.85] text-[#D8D2C5]">
              {currentList.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="shrink-0 font-mono text-xs font-semibold text-[#F5D38E]">
                    {i + 1}.
                  </span>
                  <span className="flex-1">{renderInlineContent(item)}</span>
                </li>
              ))}
            </ol>,
          );
        }
        currentList = null;
      };

      for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
        const rawLine = lines[lineIdx];
        const trimmed = rawLine.trim();

        if (!trimmed) {
          flushList(`flush-${segIdx}-${lineIdx}`);
          continue;
        }

        // Headings: ###
        if (trimmed.startsWith('### ')) {
          flushList(`flush-${segIdx}-${lineIdx}`);
          renderedNodes.push(
            <h4
              key={`h3-${segIdx}-${lineIdx}`}
              className="mt-3 mb-1.5 font-editorial text-sm font-semibold tracking-wide text-[#F5D38E]"
            >
              {renderInlineContent(trimmed.slice(4))}
            </h4>,
          );
          continue;
        }

        // Unordered list item: - or *
        if (/^[-*]\s+/.test(trimmed)) {
          const itemText = trimmed.replace(/^[-*]\s+/, '');
          if (!currentList || currentList.type !== 'ul') {
            flushList(`flush-${segIdx}-${lineIdx}`);
            currentList = { type: 'ul', items: [itemText] };
          } else {
            currentList.items.push(itemText);
          }
          continue;
        }

        // Ordered list item: 1. 2. etc
        if (/^\d+\.\s+/.test(trimmed)) {
          const itemText = trimmed.replace(/^\d+\.\s+/, '');
          if (!currentList || currentList.type !== 'ol') {
            flushList(`flush-${segIdx}-${lineIdx}`);
            currentList = { type: 'ol', items: [itemText] };
          } else {
            currentList.items.push(itemText);
          }
          continue;
        }

        // Normal paragraph line
        flushList(`flush-${segIdx}-${lineIdx}`);
        renderedNodes.push(
          <p
            key={`p-${segIdx}-${lineIdx}`}
            className="my-1.5 text-[13.5px] leading-[1.85] text-[#D8D2C5]"
          >
            {renderInlineContent(trimmed)}
          </p>,
        );
      }

      flushList(`flush-end-${segIdx}`);
    });

    return renderedNodes;
  }, [text]);

  return <div className={`rich-physics-content ${className}`}>{elements}</div>;
});
