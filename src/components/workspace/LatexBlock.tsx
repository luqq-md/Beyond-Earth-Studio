import { memo, useMemo, type ReactNode } from 'react';
import katex from 'katex';

interface LatexBlockProps {
  expression: string;
  displayMode?: boolean;
  className?: string;
}

export const LatexBlock = memo(function LatexBlock({
  expression,
  displayMode = true,
  className = '',
}: LatexBlockProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(expression || '\\text{Enter LaTeX...}', {
        displayMode,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return '';
    }
  }, [expression, displayMode]);

  if (!html) {
    return (
      <code className="font-mono text-xs text-slate-700 dark:text-slate-300">{expression}</code>
    );
  }

  return (
    <div
      className={`w-full max-w-full overflow-x-auto overscroll-x-contain py-1 text-[0.82rem] sm:text-[0.95rem] text-slate-900 dark:text-slate-100 [&_.katex-display]:my-1 [&_.katex-display]:w-max [&_.katex-display]:min-w-full [&_.katex-display]:px-1.5 ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});

interface RichMathTextProps {
  text: string;
  clozeMode?: 'hide' | 'reveal' | 'plain';
  className?: string;
}

type Segment =
  | { kind: 'text'; value: string }
  | { kind: 'inline-math'; value: string; html: string | null }
  | { kind: 'block-math'; value: string; html: string | null }
  | { kind: 'cloze'; value: string };

function renderKatexSafe(expr: string, displayMode: boolean): string | null {
  try {
    return katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return null;
  }
}

/**
 * Tokenizes prose containing $$display math$$, $inline math$ (avoiding bare currency like $50),
 * and Anki-style cloze markers {{c1::answer}}, pre-rendering KaTeX HTML once per text change.
 */
function tokenizeRichMath(input: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /\$\$([\s\S]+?)\$\$|\{\{c\d+::([\s\S]+?)\}\}|(?<!\$)\$(?!\s|\d+(?:[.,]\d+)?(?:\s|$))([^$\n]+?)(?<!\s)\$(?!\$)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', value: input.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined) {
      const value = match[1].trim();
      segments.push({ kind: 'block-math', value, html: renderKatexSafe(value, true) });
    } else if (match[2] !== undefined) {
      segments.push({ kind: 'cloze', value: match[2].trim() });
    } else if (match[3] !== undefined) {
      const value = match[3].trim();
      segments.push({ kind: 'inline-math', value, html: renderKatexSafe(value, false) });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ kind: 'text', value: input.slice(lastIndex) });
  }

  return segments;
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const mdRegex = /\*\*([^*\n]+?)\*\*|`([^`\n]+?)`|\*([^*\n]+?)\*/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  let k = 0;

  while ((m = mdRegex.exec(text)) !== null) {
    if (m.index > lastIdx) {
      nodes.push(<span key={`t-${k++}`}>{text.slice(lastIdx, m.index)}</span>);
    }
    if (m[1] !== undefined) {
      nodes.push(
        <strong key={`b-${k++}`} className="font-semibold">
          {m[1]}
        </strong>,
      );
    } else if (m[2] !== undefined) {
      nodes.push(
        <code
          key={`c-${k++}`}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1B2536] font-mono text-[0.86em] text-slate-800 dark:text-emerald-300"
        >
          {m[2]}
        </code>,
      );
    } else if (m[3] !== undefined) {
      nodes.push(
        <em key={`i-${k++}`} className="italic">
          {m[3]}
        </em>,
      );
    }
    lastIdx = mdRegex.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push(<span key={`t-${k++}`}>{text.slice(lastIdx)}</span>);
  }
  return nodes;
}

export const RichMathText = memo(function RichMathText({
  text,
  clozeMode = 'plain',
  className = '',
}: RichMathTextProps) {
  const segments = useMemo(() => tokenizeRichMath(text || ''), [text]);

  return (
    <span className={`whitespace-pre-wrap break-words ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.kind === 'text') {
          return <span key={idx}>{renderInlineMarkdown(seg.value)}</span>;
        }
        if (seg.kind === 'cloze') {
          if (clozeMode === 'hide') {
            return (
              <span
                key={idx}
                className="inline-block mx-0.5 px-2 py-0.5 rounded bg-[#EEF6EA] dark:bg-[#172B1A] border border-[#B9E2A7] dark:border-[#2C5632] font-mono text-[0.85em] font-semibold text-[#2E7D10] dark:text-[#80FF3B]"
              >
                [ &hellip; ]
              </span>
            );
          }
          if (clozeMode === 'reveal') {
            return (
              <span
                key={idx}
                className="inline-block mx-0.5 px-1.5 py-0.5 rounded bg-[#EEF6EA] dark:bg-[#172B1A] font-semibold text-[#2E7D10] dark:text-[#80FF3B]"
              >
                <RichMathText text={seg.value} clozeMode="plain" />
              </span>
            );
          }
          return <span key={idx}>{seg.value}</span>;
        }
        if (!seg.html) {
          return (
            <code key={idx} className="font-mono text-[0.9em]">
              {seg.value}
            </code>
          );
        }
        if (seg.kind === 'block-math') {
          return (
            <span
              key={idx}
              className="block overflow-x-auto my-1.5"
              dangerouslySetInnerHTML={{ __html: seg.html }}
            />
          );
        }
        return (
          <span
            key={idx}
            className="inline-block align-middle mx-0.5"
            dangerouslySetInnerHTML={{ __html: seg.html }}
          />
        );
      })}
    </span>
  );
});
