import { memo, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { parseMarkdownBlocks } from '../../utils/markdownParser';
import { copyTextToClipboard } from '../../utils/workspaceHelpers';
import { LatexBlock, RichMathText } from './LatexBlock';

interface MarkdownMathRendererProps {
  text: string;
  compact?: boolean;
  className?: string;
}

function CodeFenceBlock({ language, content, compact }: { language: string; content: string; compact: boolean }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="rounded-lg border border-[#DCE3EC] dark:border-[#243044] bg-[#0F172A] overflow-hidden my-1.5">
      <div className="flex items-center justify-between px-2.5 py-1 border-b border-slate-800 bg-[#0B111E] text-[10px] font-mono text-slate-400">
        <span>{language || 'code'}</span>
        <button
          type="button"
          onClick={() => {
            void copyTextToClipboard(content);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          }}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-[#80FF3B]" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre
        className={`overflow-x-auto font-mono text-emerald-300 leading-relaxed ${
          compact ? 'p-2.5 text-[11px]' : 'p-3.5 text-xs'
        }`}
      >
        <code>{content}</code>
      </pre>
    </div>
  );
}

/**
 * Full block-level Markdown + KaTeX math renderer for AI Chat, Summaries, and Research.
 * Cleanly renders headings, responsive scrollable tables, lists, code blocks, quotes, and math.
 */
export const MarkdownMathRenderer = memo(function MarkdownMathRenderer({
  text,
  compact = false,
  className = '',
}: MarkdownMathRendererProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(text || ''), [text]);

  if (blocks.length === 0) return null;

  return (
    <div className={`${compact ? 'space-y-2 text-[12.5px] leading-[1.58]' : 'space-y-3 text-sm leading-relaxed'} ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const sizeCls =
            block.level === 1
              ? compact
                ? 'text-[14px] font-bold mt-2.5'
                : 'text-lg font-bold mt-4'
              : block.level === 2
                ? compact
                  ? 'text-[13px] font-bold mt-2.5'
                  : 'text-base font-bold mt-3.5 pt-2 border-t border-[#E5ECF4] dark:border-[#1E2738] first:border-t-0 first:pt-0'
                : compact
                  ? 'text-[12.5px] font-semibold mt-2'
                  : 'text-[15px] font-bold mt-3.5 pt-2 border-t border-[#E5ECF4] dark:border-[#1E2738] first:border-t-0 first:pt-0';
          return (
            <h3
              key={idx}
              className={`${sizeCls} text-slate-950 dark:text-white tracking-tight first:mt-0`}
            >
              <RichMathText text={block.content} />
            </h3>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <p key={idx} className="text-slate-800 dark:text-slate-100 break-words">
              <RichMathText text={block.content} />
            </p>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={idx} className="space-y-1.5 pl-4 list-disc marker:text-[#3F9E14] dark:marker:text-[#80FF3B]">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="text-slate-800 dark:text-slate-100 pl-0.5 break-words">
                  <RichMathText text={item} />
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={idx} className="space-y-1.5 pl-4.5 list-decimal marker:font-semibold marker:text-slate-500 dark:marker:text-slate-400">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="text-slate-800 dark:text-slate-100 pl-0.5 break-words">
                  <RichMathText text={item} />
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === 'table') {
          return (
            <div
              key={idx}
              className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg border border-[#DCE3EC] dark:border-[#243044] bg-[#FAFBFD] dark:bg-[#0E1522] my-1.5"
            >
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-[#EFF4FA] dark:bg-[#162032] border-b border-[#DCE3EC] dark:border-[#243044]">
                    {block.headers.map((header, hIdx) => (
                      <th
                        key={hIdx}
                        className={`${
                          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
                        } font-semibold text-slate-900 dark:text-white align-top min-w-[96px]`}
                      >
                        <RichMathText text={header} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5ECF4] dark:divide-[#1E293B]">
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className={
                        rIdx % 2 === 1
                          ? 'bg-white/70 dark:bg-[#121A28]/70'
                          : 'bg-transparent'
                      }
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`${
                            compact ? 'px-2.5 py-1.5 text-[11.5px]' : 'px-3 py-2 text-xs'
                          } text-slate-700 dark:text-slate-200 align-top leading-snug`}
                        >
                          <RichMathText text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === 'code') {
          return (
            <CodeFenceBlock
              key={idx}
              language={block.language}
              content={block.content}
              compact={compact}
            />
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="rounded-lg px-3 py-2 bg-[#F2F6FB] dark:bg-[#162032] border border-[#DCE3EC] dark:border-[#253247] text-slate-700 dark:text-slate-200"
            >
              <RichMathText text={block.content} />
            </blockquote>
          );
        }

        if (block.type === 'math') {
          return (
            <div
              key={idx}
              className="rounded-lg px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#0E1522] border border-[#E2E8F0] dark:border-[#222C3E]"
            >
              <LatexBlock expression={block.content} displayMode />
            </div>
          );
        }

        if (block.type === 'hr') {
          return <hr key={idx} className="border-t border-[#E2E8F0] dark:border-[#222C3E] my-2" />;
        }

        return null;
      })}
    </div>
  );
});
