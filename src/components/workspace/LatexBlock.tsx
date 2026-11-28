import { memo, useMemo, type ReactNode } from 'react';
import katex from 'katex';
import {
  INLINE_TOKEN_PLACEHOLDER_RE,
  prepareInlineMathAndMarkdown,
  unescapeMarkdownProse,
  type ProtectedInlineToken,
} from '../../utils/markdownParser';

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
      className={`w-full max-w-full overflow-x-auto overscroll-x-contain py-1 text-[0.74rem] min-[400px]:text-[0.84rem] sm:text-[0.95rem] text-slate-900 dark:text-slate-100 [&_.katex-display]:my-1 [&_.katex-display]:w-max [&_.katex-display]:min-w-full [&_.katex-display]:px-1 ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});

interface RichMathTextProps {
  text: string;
  clozeMode?: 'hide' | 'reveal' | 'plain';
  className?: string;
}

interface CompiledToken {
  kind: ProtectedInlineToken['kind'];
  value: string;
  html: string | null;
}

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

function renderProtectedTokens(
  segment: string,
  tokens: CompiledToken[],
  clozeMode: 'hide' | 'reveal' | 'plain',
  keyPrefix: string,
): ReactNode[] {
  const out: ReactNode[] = [];
  const re = new RegExp(INLINE_TOKEN_PLACEHOLDER_RE.source, 'g');
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  let partIdx = 0;

  while ((m = re.exec(segment)) !== null) {
    if (m.index > lastIndex) {
      out.push(
        <span key={`${keyPrefix}-p-${partIdx++}`}>
          {unescapeMarkdownProse(segment.slice(lastIndex, m.index))}
        </span>,
      );
    }

    const token = tokens[Number(m[1])];
    if (token) {
      if (token.kind === 'code') {
        out.push(
          <code
            key={`${keyPrefix}-c-${partIdx++}`}
            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1B2536] font-mono text-[0.86em] text-slate-800 dark:text-emerald-300"
          >
            {token.value}
          </code>,
        );
      } else if (token.kind === 'cloze') {
        if (clozeMode === 'hide') {
          out.push(
            <span
              key={`${keyPrefix}-z-${partIdx++}`}
              className="inline-block mx-0.5 px-2 py-0.5 rounded bg-[#EEF6EA] dark:bg-[#172B1A] border border-[#B9E2A7] dark:border-[#2C5632] font-mono text-[0.85em] font-semibold text-[#2E7D10] dark:text-[#80FF3B]"
            >
              [ &hellip; ]
            </span>,
          );
        } else if (clozeMode === 'reveal') {
          out.push(
            <span
              key={`${keyPrefix}-z-${partIdx++}`}
              className="inline-block mx-0.5 px-1.5 py-0.5 rounded bg-[#EEF6EA] dark:bg-[#172B1A] font-semibold text-[#2E7D10] dark:text-[#80FF3B]"
            >
              <RichMathText text={token.value} clozeMode="plain" />
            </span>,
          );
        } else {
          out.push(<span key={`${keyPrefix}-z-${partIdx++}`}>{token.value}</span>);
        }
      } else if (!token.html) {
        out.push(
          <code key={`${keyPrefix}-m-${partIdx++}`} className="font-mono text-[0.9em]">
            {token.value}
          </code>,
        );
      } else if (token.kind === 'block-math') {
        out.push(
          <span
            key={`${keyPrefix}-bm-${partIdx++}`}
            className="block overflow-x-auto my-1.5"
            dangerouslySetInnerHTML={{ __html: token.html }}
          />,
        );
      } else {
        out.push(
          <span
            key={`${keyPrefix}-im-${partIdx++}`}
            className="inline-block align-baseline mx-0.5 [&_.katex]:text-[0.98em]"
            dangerouslySetInnerHTML={{ __html: token.html }}
          />,
        );
      }
    }

    lastIndex = re.lastIndex;
  }

  if (lastIndex < segment.length) {
    out.push(
      <span key={`${keyPrefix}-p-${partIdx++}`}>
        {unescapeMarkdownProse(segment.slice(lastIndex))}
      </span>,
    );
  }

  return out;
}

function renderMaskedMarkdown(
  maskedText: string,
  tokens: CompiledToken[],
  clozeMode: 'hide' | 'reveal' | 'plain',
): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Matches ***bold italic***, **bold**, ~~strike~~, [label](https://url), *italic*, and _italic_
  const mdRegex =
    /\*\*\*([^*\n]+?)\*\*\*|\*\*([^*\n]+?)\*\*|~~([^~\n]+?)~~|\[([^\]\n]+?)\]\((https?:\/\/[^\s)]+)\)|(?<!\w)\*([^*\n]+?)\*(?!\w)|(?<!\w)_([^_\n]+?)_(?!\w)/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  let k = 0;

  while ((m = mdRegex.exec(maskedText)) !== null) {
    if (m.index > lastIdx) {
      nodes.push(
        ...renderProtectedTokens(
          maskedText.slice(lastIdx, m.index),
          tokens,
          clozeMode,
          `t-${k++}`,
        ),
      );
    }

    if (m[1] !== undefined) {
      nodes.push(
        <strong key={`bi-${k++}`} className="font-semibold italic text-slate-900 dark:text-white">
          {renderProtectedTokens(m[1], tokens, clozeMode, `bis-${k}`)}
        </strong>,
      );
    } else if (m[2] !== undefined) {
      nodes.push(
        <strong key={`b-${k++}`} className="font-semibold text-slate-900 dark:text-white">
          {renderProtectedTokens(m[2], tokens, clozeMode, `bs-${k}`)}
        </strong>,
      );
    } else if (m[3] !== undefined) {
      nodes.push(
        <del key={`del-${k++}`} className="line-through opacity-75">
          {renderProtectedTokens(m[3], tokens, clozeMode, `dels-${k}`)}
        </del>,
      );
    } else if (m[4] !== undefined && m[5] !== undefined) {
      nodes.push(
        <a
          key={`a-${k++}`}
          href={m[5]}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-[#3F9E14]/60 dark:decoration-[#80FF3B]/60 underline-offset-2 text-[#2B770F] dark:text-[#80FF3B] hover:opacity-80"
        >
          {renderProtectedTokens(m[4], tokens, clozeMode, `as-${k}`)}
        </a>,
      );
    } else if (m[6] !== undefined) {
      nodes.push(
        <em key={`i-${k++}`} className="italic">
          {renderProtectedTokens(m[6], tokens, clozeMode, `is-${k}`)}
        </em>,
      );
    } else if (m[7] !== undefined) {
      nodes.push(
        <em key={`iu-${k++}`} className="italic">
          {renderProtectedTokens(m[7], tokens, clozeMode, `ius-${k}`)}
        </em>,
      );
    }
    lastIdx = mdRegex.lastIndex;
  }

  if (lastIdx < maskedText.length) {
    nodes.push(
      ...renderProtectedTokens(maskedText.slice(lastIdx), tokens, clozeMode, `t-${k++}`),
    );
  }
  return nodes;
}

export const RichMathText = memo(function RichMathText({
  text,
  clozeMode = 'plain',
  className = '',
}: RichMathTextProps) {
  const prepared = useMemo(() => {
    const { maskedText, tokens } = prepareInlineMathAndMarkdown(text || '');
    const compiled: CompiledToken[] = tokens.map((tok) => {
      if (tok.kind === 'block-math') {
        return { ...tok, html: renderKatexSafe(tok.value, true) };
      }
      if (tok.kind === 'inline-math') {
        return { ...tok, html: renderKatexSafe(tok.value, false) };
      }
      return { ...tok, html: null };
    });
    return { maskedText, compiled };
  }, [text]);

  return (
    <span className={`whitespace-pre-wrap break-words ${className}`}>
      {renderMaskedMarkdown(prepared.maskedText, prepared.compiled, clozeMode)}
    </span>
  );
});
