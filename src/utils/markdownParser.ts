/**
 * Pure, framework-free Markdown block parser, inline math/markdown tokenizer,
 * speech chunker, and plain-English flashcard interval formatter.
 * Decoupled from React/DOM for deterministic testing.
 */

import type { NoteBlock } from '../types/workspace';

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; content: string }
  | { type: 'paragraph'; content: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'code'; language: string; content: string }
  | { type: 'blockquote'; content: string }
  | { type: 'math'; content: string }
  | { type: 'hr' };

export type ProtectedInlineToken =
  | { kind: 'code'; value: string }
  | { kind: 'block-math'; value: string }
  | { kind: 'inline-math'; value: string }
  | { kind: 'cloze'; value: string };

export interface InlinePreparationResult {
  maskedText: string;
  tokens: ProtectedInlineToken[];
}

const TABLE_SEPARATOR_RE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/;
const UL_ITEM_RE = /^\s*[-*•]\s+(.*)$/;
const OL_ITEM_RE = /^\s*\d+[.)]\s+(.*)$/;
const HEADING_RE = /^(#{1,6})\s*(.+?)\s*#*$/;
const WRAPPED_HEADING_RE = /^(?:\*\*|__|\*)\s*(#{1,6})\s*(.+?)\s*#*\s*(?:\*\*|__|\*)\s*:?\s*$/;
const HR_RE = /^\s*(?:---+|\*\*\*+|___+)\s*$/;

export const INLINE_TOKEN_PLACEHOLDER_RE = /\uE000T(\d+)\uE001/g;

function cleanHeadingContent(raw: string): string {
  let text = raw.trim().replace(/\s+#+$/, '').trim();
  // Unwrap redundant outer **...** or __...__ on a heading line (headings are already bold)
  if (
    (text.startsWith('**') && text.endsWith('**') && text.length > 4 && !text.slice(2, -2).includes('**')) ||
    (text.startsWith('__') && text.endsWith('__') && text.length > 4 && !text.slice(2, -2).includes('__'))
  ) {
    text = text.slice(2, -2).trim();
  }
  return text;
}

function matchHeadingLine(trimmedLine: string): { level: 1 | 2 | 3 | 4; content: string } | null {
  // Handle LLM quirks like "**### Overall Accuracy Verdict**" or "__## Key Facts__"
  const wrapped = trimmedLine.match(WRAPPED_HEADING_RE);
  if (wrapped) {
    const content = cleanHeadingContent(wrapped[2]);
    if (content) {
      const level = Math.min(4, Math.max(1, wrapped[1].length)) as 1 | 2 | 3 | 4;
      return { level, content };
    }
  }

  // Standard ATX heading (#..######) plus missing-space recovery (e.g., "###Summary" but not "#hashtag")
  const direct = trimmedLine.match(HEADING_RE);
  if (direct) {
    const hashes = direct[1];
    const hasSpaceAfterHashes = trimmedLine.slice(hashes.length, hashes.length + 1) === ' ';
    const rest = direct[2].trim();
    // Require either whitespace after # or >= 2 hashes followed by uppercase/digit (avoid breaking "#graphs" tags)
    if (hasSpaceAfterHashes || (hashes.length >= 2 && /^[A-Z0-9*([]/.test(rest))) {
      const content = cleanHeadingContent(rest);
      if (content) {
        const level = Math.min(4, Math.max(1, hashes.length)) as 1 | 2 | 3 | 4;
        return { level, content };
      }
    }
  }

  return null;
}

/**
 * Normalizes common LLM Markdown glitches before parsing so raw syntax
 * (<think> blocks, outer ```markdown fences, **### Heading**, HTML <br> tags)
 * never leaks into the UI.
 */
export function normalizeAiMarkdown(input: string): string {
  let text = (input || '').replace(/\r\n?/g, '\n');
  if (!text.trim()) return '';

  // 1. Strip complete and trailing-unclosed reasoning blocks
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  text = text.replace(/<think>[\s\S]*$/gi, '');

  const trimmed = text.trim();
  // 2. Unwrap accidental outer ```markdown ... ``` fence wrapping the entire message
  const outerMdFence = trimmed.match(/^```(?:markdown|md)\s*\n([\s\S]*?)\n```\s*$/i);
  if (outerMdFence) {
    text = outerMdFence[1];
  }

  // 3. Clean HTML <br> tags safely (inside Markdown table rows keep row intact; outside use newline)
  let inCodeFence = false;
  const cleanedLines = text.split('\n').map((line) => {
    const t = line.trim();
    if (t.startsWith('```')) {
      inCodeFence = !inCodeFence;
      return line;
    }
    if (inCodeFence) return line;

    // Normalize bold/italic wrapped headings like "**### Overall Accuracy Verdict**"
    const heading = matchHeadingLine(t);
    if (heading && WRAPPED_HEADING_RE.test(t)) {
      return `${'#'.repeat(heading.level)} ${heading.content}`;
    }

    // Replace <br> / <br/> in table rows with a clean separator so the table structure stays valid
    if (t.includes('|') && /<br\s*\/?>/i.test(line)) {
      return line.replace(/\s*<br\s*\/?>\s*/gi, ' · ');
    }
    if (/<br\s*\/?>/i.test(line)) {
      return line.replace(/<br\s*\/?>/gi, '\n');
    }
    return line;
  });

  return cleanedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Extracts inline code, display math ($$...$$ and \[...\]), inline math (\(...\) and $...$),
 * and Anki cloze markers ({{c1::...}}) into an ordered token table, replacing each with a
 * private-use-area sentinel so outer Markdown (**bold**, *italic*, links) can wrap math
 * cleanly without splitting delimiters or leaking raw LaTeX slashes.
 */
export function prepareInlineMathAndMarkdown(input: string): InlinePreparationResult {
  const tokens: ProtectedInlineToken[] = [];
  const pushToken = (token: ProtectedInlineToken): string => {
    const id = tokens.length;
    tokens.push(token);
    return `\uE000T${id}\uE001`;
  };

  // Match in strict precedence order:
  // 1) `inline code` (never parse LaTeX inside backticks)
  // 2) $$...$$ display math
  // 3) \[...\] display math (standard OpenAI/Groq LaTeX output)
  // 4) \(...\) inline math (handles nested parens & brackets like \(O((V+E)\log V)\))
  // 5) {{c1::answer}} Anki cloze
  // 6) $...$ inline math (avoiding bare currency like $50 or $12.50)
  const tokenRegex =
    /`([^`\n]+?)`|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\{\{c\d+::([\s\S]+?)\}\}|(?<!\\|\$)\$(?!\s|\d+(?:[.,]\d+)?(?:\s|[,.;:!?)]|$))([^$\n]+?)(?<!\s|\\)\$(?!\$)/g;

  const preCleaned = (input || '').replace(/<br\s*\/?>/gi, '\n');

  let masked = preCleaned.replace(
    tokenRegex,
    (
      _full,
      codeVal?: string,
      dollarDisplay?: string,
      bracketDisplay?: string,
      parenInline?: string,
      clozeVal?: string,
      dollarInline?: string,
    ) => {
      if (codeVal !== undefined) {
        return pushToken({ kind: 'code', value: codeVal });
      }
      if (dollarDisplay !== undefined) {
        return pushToken({ kind: 'block-math', value: dollarDisplay.trim() });
      }
      if (bracketDisplay !== undefined) {
        return pushToken({ kind: 'block-math', value: bracketDisplay.trim() });
      }
      if (parenInline !== undefined) {
        return pushToken({ kind: 'inline-math', value: parenInline.trim() });
      }
      if (clozeVal !== undefined) {
        return pushToken({ kind: 'cloze', value: clozeVal.trim() });
      }
      if (dollarInline !== undefined) {
        return pushToken({ kind: 'inline-math', value: dollarInline.trim() });
      }
      return _full;
    },
  );

  // Repair glued LLM emphasis like "*But*if" or "**Note**this" without breaking URLs or mid-word asterisks
  masked = masked
    .replace(/(\*\*[^*\n]+?\*\*)([A-Za-z0-9])/g, '$1 $2')
    .replace(/(^|[\s([{"'])(\*[^*\s][^*\n]*?\*)([A-Za-z0-9])/g, '$1$2 $3');

  return { maskedText: masked, tokens };
}

/**
 * Unescapes harmless Markdown punctuation escapes (\*, \_, \$, \#) in plain prose
 * after code and math tokens have already been protected.
 */
export function unescapeMarkdownProse(text: string): string {
  return text.replace(/\\([*_#$[\]()~|])/g, '$1');
}

/**
 * Splits a Markdown table row into trimmed cell strings, respecting escaped pipes.
 */
export function parseTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i += 1;
    } else if (trimmed[i] === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += trimmed[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

function isTableHeaderStart(lines: string[], idx: number): boolean {
  if (idx + 1 >= lines.length) return false;
  const headerLine = lines[idx];
  const sepLine = lines[idx + 1];
  if (!headerLine.includes('|')) return false;
  return TABLE_SEPARATOR_RE.test(sepLine);
}

/**
 * Parses Markdown (including GFM tables, fenced code blocks, display math $$...$$ and \[...\],
 * headings including **### Heading** LLM quirks, ordered/unordered lists, blockquotes, and paragraphs)
 * into clean blocks.
 */
export function parseMarkdownBlocks(input: string): MarkdownBlock[] {
  const normalized = normalizeAiMarkdown(input);
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 1. Fenced code block (```lang ... ```)
    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_+#.-]*)\s*$/);
    if (fenceMatch) {
      const language = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      blocks.push({ type: 'code', language, content: codeLines.join('\n') });
      continue;
    }

    // 2a. Display math block ($$...$$ single-line or multi-line)
    if (trimmed.startsWith('$$')) {
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        blocks.push({ type: 'math', content: trimmed.slice(2, -2).trim() });
        i += 1;
        continue;
      }
      const mathLines: string[] = [trimmed.slice(2)];
      i += 1;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.endsWith('$$')) {
          mathLines.push(cur.slice(0, -2));
          i += 1;
          break;
        }
        mathLines.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: 'math', content: mathLines.join('\n').trim() });
      continue;
    }

    // 2b. LaTeX bracket display math block (\[...\] single-line or multi-line)
    if (trimmed.startsWith('\\[')) {
      if (trimmed.length > 4 && trimmed.endsWith('\\]')) {
        blocks.push({ type: 'math', content: trimmed.slice(2, -2).trim() });
        i += 1;
        continue;
      }
      const mathLines: string[] = [trimmed.slice(2)];
      i += 1;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.endsWith('\\]')) {
          mathLines.push(cur.slice(0, -2));
          i += 1;
          break;
        }
        mathLines.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: 'math', content: mathLines.join('\n').trim() });
      continue;
    }

    // 3. Horizontal rule
    if (HR_RE.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // 4. Headings (# .. ######, including **### Heading** wrapped quirks)
    const headingMatch = matchHeadingLine(trimmed);
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch.level, content: headingMatch.content });
      i += 1;
      continue;
    }

    // 5. Markdown Table
    if (isTableHeaderStart(lines, i)) {
      const headers = parseTableRow(lines[i]);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowTrimmed = lines[i].trim();
        if (!rowTrimmed || !rowTrimmed.includes('|')) break;
        if (TABLE_SEPARATOR_RE.test(rowTrimmed)) {
          i += 1;
          continue;
        }
        const cells = parseTableRow(lines[i]);
        // Normalize column count to header width
        while (cells.length < headers.length) cells.push('');
        rows.push(cells.slice(0, Math.max(headers.length, cells.length)));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // 6. Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', content: quoteLines.join('\n').trim() });
      continue;
    }

    // 7. Unordered list
    if (UL_ITEM_RE.test(raw)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(UL_ITEM_RE);
        if (m) {
          items.push(m[1].trim());
          i += 1;
        } else if (
          lines[i].trim() &&
          /^\s{2,}/.test(lines[i]) &&
          !OL_ITEM_RE.test(lines[i]) &&
          items.length > 0
        ) {
          // Indented continuation line of previous bullet
          items[items.length - 1] += ` ${lines[i].trim()}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // 8. Ordered list
    if (OL_ITEM_RE.test(raw)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(OL_ITEM_RE);
        if (m) {
          items.push(m[1].trim());
          i += 1;
        } else if (
          lines[i].trim() &&
          /^\s{2,}/.test(lines[i]) &&
          !UL_ITEM_RE.test(lines[i]) &&
          items.length > 0
        ) {
          items[items.length - 1] += ` ${lines[i].trim()}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // 9. Paragraph (collect contiguous plain lines until blank or another block syntax)
    const paraLines: string[] = [raw.trim()];
    i += 1;
    while (i < lines.length) {
      const next = lines[i];
      const nextTrim = next.trim();
      if (
        !nextTrim ||
        nextTrim.startsWith('```') ||
        nextTrim.startsWith('$$') ||
        nextTrim.startsWith('\\[') ||
        nextTrim.startsWith('>') ||
        HR_RE.test(nextTrim) ||
        matchHeadingLine(nextTrim) !== null ||
        UL_ITEM_RE.test(next) ||
        OL_ITEM_RE.test(next) ||
        isTableHeaderStart(lines, i)
      ) {
        break;
      }
      paraLines.push(nextTrim);
      i += 1;
    }
    blocks.push({ type: 'paragraph', content: paraLines.join('\n') });
  }

  return blocks;
}

/**
 * Converts AI-generated Markdown into structured native NoteBlock[] entries so
 * "Save to Note" / "Insert Into Active Note" produces clean headings, math blocks,
 * code blocks, callouts, and lists instead of raw ### markdown inside one paragraph.
 */
export function markdownToNoteBlocks(markdown: string, idPrefix = 'md'): NoteBlock[] {
  const parsed = parseMarkdownBlocks(markdown);
  const out: NoteBlock[] = [];
  let idx = 0;

  for (const block of parsed) {
    if (block.type === 'hr') continue;
    const id = `${idPrefix}-${idx++}`;

    if (block.type === 'heading') {
      out.push({ id, type: 'heading', content: block.content });
    } else if (block.type === 'math') {
      out.push({ id, type: 'latex', content: block.content });
    } else if (block.type === 'code') {
      out.push({ id, type: 'code', language: block.language || 'text', content: block.content });
    } else if (block.type === 'blockquote') {
      out.push({ id, type: 'callout', calloutTone: 'tip', content: block.content });
    } else if (block.type === 'ul') {
      const regularBullets: string[] = [];
      const flushRegularBullets = () => {
        if (regularBullets.length === 0) return;
        out.push({
          id: `${idPrefix}-${idx++}`,
          type: 'paragraph',
          content: regularBullets.map((item) => `• ${item}`).join('\n'),
        });
        regularBullets.length = 0;
      };

      for (const item of block.items) {
        const checkMatch = item.match(/^\[( |x|X)\]\s+(.*)$/);
        if (checkMatch) {
          flushRegularBullets();
          out.push({
            id: `${idPrefix}-${idx++}`,
            type: 'checklist',
            checked: checkMatch[1].toLowerCase() === 'x',
            content: checkMatch[2].trim(),
          });
        } else {
          regularBullets.push(item);
        }
      }
      flushRegularBullets();
    } else if (block.type === 'ol') {
      out.push({
        id,
        type: 'paragraph',
        content: block.items.map((item, i) => `${i + 1}. ${item}`).join('\n'),
      });
    } else if (block.type === 'table') {
      const headerLine = `| ${block.headers.join(' | ')} |`;
      const sepLine = `| ${block.headers.map(() => '---').join(' | ')} |`;
      const bodyLines = block.rows.map((row) => `| ${row.join(' | ')} |`);
      out.push({
        id,
        type: 'paragraph',
        content: [headerLine, sepLine, ...bodyLines].join('\n'),
      });
    } else if (block.type === 'paragraph') {
      out.push({ id, type: 'paragraph', content: block.content });
    }
  }

  return out;
}

/**
 * Returns true when a note block contains block-level Markdown structures
 * (headings, bullet lists, tables, code fences, or display math) that should
 * be rendered via MarkdownMathRenderer rather than inline-only RichMathText.
 */
export function hasBlockMarkdownSyntax(text: string): boolean {
  const t = (text || '').trim();
  if (!t) return false;
  return (
    /(?:^|\n)\s*(?:\*\*|__)?#{1,6}\s*\S/.test(t) ||
    /(?:^|\n)\s*[-*•]\s+\S/.test(t) ||
    /(?:^|\n)\s*\d+[.)]\s+\S/.test(t) ||
    /(?:^|\n)\s*```/.test(t) ||
    TABLE_SEPARATOR_RE.test(t.split('\n')[1] || '') ||
    t.split('\n').some((line) => TABLE_SEPARATOR_RE.test(line))
  );
}

/**
 * Splits long prose into natural sentence chunks (<= maxLen chars) so browser
 * SpeechSynthesis never hits Chromium's ~15-second silent cutoff bug or reads raw LaTeX slashes.
 */
export function chunkSpeechText(text: string, maxLen = 190): string[] {
  const cleaned = (text || '')
    .replace(/\\\[([\s\S]+?)\\\]/g, '$1')
    .replace(/\\\(([\s\S]+?)\\\)/g, '$1')
    .replace(/\$\$?([^$]+)\$\$?/g, '$1')
    .replace(/\\(?:rightarrow|to|implies)\b/g, ' to ')
    .replace(/\\(?:leftarrow)\b/g, ' from ')
    .replace(/\\(?:leq|le)\b/g, ' less than or equal to ')
    .replace(/\\(?:geq|ge)\b/g, ' greater than or equal to ')
    .replace(/\\(?:neq|ne)\b/g, ' not equal to ')
    .replace(/\\(?:times|cdot)\b/g, ' times ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[*_`#>|{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      const words = sentence.split(/\s+/);
      let piece = '';
      for (const w of words) {
        if (piece && piece.length + 1 + w.length > maxLen) {
          chunks.push(piece);
          piece = w;
        } else {
          piece = piece ? `${piece} ${w}` : w;
        }
      }
      if (piece) chunks.push(piece);
      continue;
    }

    if (current && current.length + 1 + sentence.length > maxLen) {
      chunks.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

/**
 * Formats spaced-repetition interval days into friendly, jargon-free labels for students.
 */
export function formatNextIntervalLabel(days: number): string {
  const d = Math.max(0, Math.round(days));
  if (d <= 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d < 7) return `In ${d} days`;
  if (d === 7) return 'In 1 week';
  if (d < 30) {
    const weeks = Math.round(d / 7);
    return weeks === 1 ? 'In 1 week' : `In ${weeks} weeks`;
  }
  const months = Math.round(d / 30);
  return months === 1 ? 'In 1 month' : `In ${months} months`;
}
