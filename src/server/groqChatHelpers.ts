/**
 * Pure, framework-free helpers for building Groq OpenAI-compatible chat payloads,
 * parsing SSE stream frames, extracting strict JSON from model output,
 * and formatting clear upstream error messages.
 */

export const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_AUDIO_TRANSCRIPTIONS_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
export const GROQ_CHAT_MODEL = 'openai/gpt-oss-20b';
export const GROQ_VISION_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';
export const GROQ_WHISPER_MODEL = 'whisper-large-v3-turbo';

export interface StudyChatHistoryEntry {
  role: 'user' | 'assistant';
  content: string;
}

export interface StudyChatRequestPayload {
  context?: unknown;
  history?: unknown;
  message?: unknown;
  socraticMode?: unknown;
  useWebSearch?: unknown;
}

export interface GroqChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GroundedSourceContext {
  title: string;
  url: string;
  domain: string;
  snippet?: string;
}

/**
 * Removes hidden model reasoning tags (<think>...</think>), including an unclosed
 * trailing <think> block if a response was truncated.
 */
export function stripModelReasoningTags(text: string): string {
  return (text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

/**
 * Stateful streaming filter that removes <think>...</think> blocks even when
 * opening/closing tags are split across arbitrary SSE chunks, while preserving
 * normal `<` comparisons (like `a < b`).
 */
export function createThinkTagStripper(): {
  push: (chunk: string) => string;
  flush: () => string;
} {
  let inThink = false;
  let pending = '';

  const findPartialTagIndex = (str: string, tag: string): number => {
    const lower = str.toLowerCase();
    const maxLen = Math.min(tag.length - 1, lower.length);
    for (let len = maxLen; len >= 1; len -= 1) {
      if (lower.endsWith(tag.slice(0, len))) {
        return lower.length - len;
      }
    }
    return -1;
  };

  return {
    push(chunk: string): string {
      if (!chunk) return '';
      let buf = pending + chunk;
      pending = '';
      let out = '';

      while (buf.length > 0) {
        if (!inThink) {
          const openIdx = buf.toLowerCase().indexOf('<think>');
          if (openIdx !== -1) {
            out += buf.slice(0, openIdx);
            buf = buf.slice(openIdx + '<think>'.length);
            inThink = true;
            continue;
          }
          const partialIdx = findPartialTagIndex(buf, '<think>');
          if (partialIdx !== -1) {
            out += buf.slice(0, partialIdx);
            pending = buf.slice(partialIdx);
            break;
          }
          out += buf;
          break;
        } else {
          const closeIdx = buf.toLowerCase().indexOf('</think>');
          if (closeIdx !== -1) {
            buf = buf.slice(closeIdx + '</think>'.length);
            inThink = false;
            continue;
          }
          const partialIdx = findPartialTagIndex(buf, '</think>');
          if (partialIdx !== -1) {
            pending = buf.slice(partialIdx);
          }
          break;
        }
      }

      return out;
    },
    flush(): string {
      const rem = inThink ? '' : pending;
      pending = '';
      return rem;
    },
  };
}

/**
 * Normalizes common LLM Markdown quirks (e.g. `**### Heading**`, `###Heading`,
 * `<br>` HTML tags in tables/prose, outer ```markdown wrappers, and `<think>` tags)
 * so every AI output renders cleanly with zero literal Markdown artifacts.
 */
export function sanitizeAiMarkdown(raw: string): string {
  let text = stripModelReasoningTags(raw).replace(/\r\n?/g, '\n');

  // Unwrap an accidental outer ```markdown ... ``` fence wrapping the entire reply
  const wholeFence = text.match(/^```(?:markdown|md)?\n([\s\S]+?)\n```\s*$/i);
  if (wholeFence) {
    text = wholeFence[1].trim();
  }

  let inFence = false;
  const fixedLines = text.split('\n').map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;

    // Convert bold/italic-wrapped headings like "**### Overall Accuracy Verdict**" -> "### Overall Accuracy Verdict"
    const wrappedHeading = trimmed.match(
      /^(?:\*\*|__|\*)\s*(#{1,6})\s*([^\n]+?)\s*(?:\*\*|__|\*)\s*$/,
    );
    if (wrappedHeading) {
      const cleanTitle = wrappedHeading[2].replace(/\s+#+\s*$/, '').trim();
      return `${wrappedHeading[1]} ${cleanTitle}`;
    }

    // Fix missing space after hashes (e.g. "###Summary" -> "### Summary") and strip redundant outer ** inside headings
    const rawHeading = trimmed.match(/^(#{1,6})\s*([^#\s][^\n]*)$/);
    if (rawHeading) {
      let title = rawHeading[2].replace(/\s+#+\s*$/, '').trim();
      const fullBold = title.match(/^\*\*([^*\n]+)\*\*$/);
      if (fullBold) {
        title = fullBold[1].trim();
      }
      return `${rawHeading[1]} ${title}`;
    }

    // Replace HTML <br> tags emitted inside tables or prose
    if (trimmed.includes('|') && /<br\s*\/?>/i.test(line)) {
      return line.replace(/\s*<br\s*\/?>\s*/gi, ' · ');
    }
    if (/<br\s*\/?>/i.test(line)) {
      return line.replace(/<br\s*\/?>/gi, '\n');
    }

    return line;
  });

  return fixedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Extracts concise academic search keywords from a natural-language student question
 * so web/encyclopedic search endpoints return relevant, authoritative citations.
 */
export function buildCleanSearchQuery(rawQuery: string): string {
  const stopWords = new Set([
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'best', 'brief', 'by', 'can', 'check',
    'common', 'compare', 'create', 'current', 'describe', 'do', 'does', 'double',
    'explain', 'fact', 'for', 'from', 'give', 'how', 'i', 'important', 'in', 'into',
    'is', 'it', 'key', 'list', 'main', 'make', 'me', 'modern', 'monitor', 'most',
    'my', 'note', 'notes', 'of', 'on', 'or', 'our', 'please', 'recent', 'research',
    'short', 'should', 'simply', 'some', 'sources', 'summarize', 'tell', 'that',
    'the', 'their', 'these', 'this', 'to', 'today', 'top', 'verify', 'vs', 'what',
    'when', 'where', 'which', 'who', 'why', 'with', 'work', 'works', 'would', 'you',
    'your', 'scientists', 'discoveries', 'made', 'using', 'used', 'about', 'all',
    'claims', 'dates', 'formulas', 'definitions', 'real-world', 'real', 'world',
  ]);

  const cleaned = (rawQuery || '')
    .replace(/[?!.,:;"'()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const words = cleaned.split(' ');
  const filtered = words.filter((w) => {
    const lower = w.toLowerCase();
    return lower.length > 1 && !stopWords.has(lower);
  });

  const chosen = (filtered.length >= 2 ? filtered : words).slice(0, 6);
  return chosen.join(' ').trim();
}

/**
 * Builds the Beyond Earth Study Tutor system prompt with crisp, sidebar-friendly
 * formatting instructions (preserving Socratic No-Spoilers mode and student notes grounding).
 */
export function buildStudyChatSystemPrompt(params: {
  context: string;
  socraticMode: boolean;
  useWebSearch?: boolean;
  webSources?: GroundedSourceContext[];
}): string {
  const sourcesBlock =
    params.webSources && params.webSources.length > 0
      ? `\nVERIFIED WEB REFERENCE EXCERPTS (cite naturally when helpful, never invent URLs):\n${params.webSources
          .map(
            (s, i) =>
              `[${i + 1}] ${s.title} (${s.domain})${s.snippet ? `: ${s.snippet}` : ''}`,
          )
          .join('\n')}`
      : '';

  const webInstruction = params.useWebSearch
    ? `\nWEB VERIFICATION MODE: Double-check facts carefully, cite the verified reference excerpts below when relevant, and clearly distinguish general reference facts from the student's notes.${sourcesBlock}`
    : '';

  const formatGuide = `FORMATTING RULES (CRITICAL — displayed inside a narrow study sidebar):
- Keep answers clean, scannable, and concise with short paragraphs (1–2 sentences) and clear bullet points.
- Use clean section headings like \`### Key Idea\` (NEVER wrap headings in bold asterisks like \`**### Key Idea**\`, and NEVER emit raw HTML tags like \`<br>\` or \`<think>\`).
- Use **bold lead-ins** for key ideas in bullet lists.
- Avoid wide multi-column Markdown tables (if comparing two concepts, use concise bullet pairs or at most a 2-column table with short cells).
- For math, write $...$ for inline formulas and $$...$$ for display equations (avoid \\(...\\) or \\[...\\] backslashes). Always keep normal spaces around *italic* and **bold** words.`;

  return params.socraticMode
    ? `You are a Socratic AI Study Tutor in NO-SPOILERS MODE grounded in the student's notes below.${webInstruction}
NEVER give away the final numerical answer, complete code solution, or direct conclusion on the first turn.
Instead, acknowledge what the student knows, ask one focused guiding question, and offer a progressive hint so they discover the answer step-by-step.
${formatGuide}

STUDENT NOTES CONTEXT:
${params.context}`
    : `You are an encouraging, precise academic study assistant grounded in the student's notes below.${webInstruction}
Answer clearly using concise bullet points, everyday examples, and LaTeX ($...$) when relevant. If a question goes beyond the notes, state that briefly before explaining.
${formatGuide}

STUDENT NOTES CONTEXT:
${params.context}`;
}

/**
 * Validates and converts an incoming /api/ai/chat* request body into a clean
 * Groq OpenAI-compatible `messages` array.
 */
export function buildGroqChatMessages(
  payload: StudyChatRequestPayload,
  webSources?: GroundedSourceContext[],
): {
  messages: GroqChatMessage[];
  error?: string;
} {
  const rawMessage = typeof payload.message === 'string' ? payload.message.trim() : '';
  if (!rawMessage) {
    return { messages: [], error: 'A non-empty chat message is required.' };
  }

  const context = typeof payload.context === 'string' ? payload.context : '';
  const socraticMode = Boolean(payload.socraticMode);
  const useWebSearch = Boolean(payload.useWebSearch);

  const systemPrompt = buildStudyChatSystemPrompt({
    context,
    socraticMode,
    useWebSearch,
    webSources,
  });

  const safeHistory: StudyChatHistoryEntry[] = Array.isArray(payload.history)
    ? payload.history
        .filter(
          (item): item is StudyChatHistoryEntry =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as { role?: unknown }).role === 'user' ||
              (item as { role?: unknown }).role === 'assistant') &&
            typeof (item as { content?: unknown }).content === 'string' &&
            (item as { content: string }).content.trim().length > 0 &&
            (item as { content: string }).content.trim() !== 'Generation stopped.',
        )
        .slice(-10)
        .map((item) => ({
          role: item.role,
          content: item.content.trim(),
        }))
    : [];

  // Prevent sending the current user turn twice if the caller included it at the end of history
  if (
    safeHistory.length > 0 &&
    safeHistory[safeHistory.length - 1].role === 'user' &&
    safeHistory[safeHistory.length - 1].content === rawMessage
  ) {
    safeHistory.pop();
  }

  const messages: GroqChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...safeHistory,
    { role: 'user', content: rawMessage },
  ];

  return { messages };
}

/**
 * Extracts a concise, safe, human-readable error message from a failed Groq HTTP response.
 */
export function extractGroqErrorMessage(status: number, bodyText: string): string {
  const trimmed = (bodyText || '').trim();
  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { message?: unknown } | string;
        message?: unknown;
      };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        return `Groq API error (${status}): ${parsed.error.trim()}`;
      }
      if (
        parsed.error &&
        typeof parsed.error === 'object' &&
        typeof parsed.error.message === 'string' &&
        parsed.error.message.trim()
      ) {
        return `Groq API error (${status}): ${parsed.error.message.trim()}`;
      }
      if (typeof parsed.message === 'string' && parsed.message.trim()) {
        return `Groq API error (${status}): ${parsed.message.trim()}`;
      }
    } catch {
      // Non-JSON upstream error body; avoid returning raw HTML pages
      if (!trimmed.startsWith('<')) {
        return `Groq API error (${status}): ${trimmed.slice(0, 240)}`;
      }
    }
  }
  return `Groq API request failed with status ${status}.`;
}

/**
 * Strips reasoning tags (<think>...</think>) or markdown code fences and extracts
 * valid JSON safely from a Groq completion response.
 */
export function parseGroqJson<T>(raw: string | undefined, fallbackMsg: string): T {
  const withoutThink = stripModelReasoningTags(raw ?? '');
  const unfenced = withoutThink
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(unfenced) as T;
  } catch {
    // Attempt extracting the outermost JSON object or array if prose surrounded it
    const firstObj = unfenced.indexOf('{');
    const lastObj = unfenced.lastIndexOf('}');
    const firstArr = unfenced.indexOf('[');
    const lastArr = unfenced.lastIndexOf(']');

    const candidates: string[] = [];
    if (firstObj !== -1 && lastObj > firstObj) {
      candidates.push(unfenced.slice(firstObj, lastObj + 1));
    }
    if (firstArr !== -1 && lastArr > firstArr) {
      candidates.push(unfenced.slice(firstArr, lastArr + 1));
    }

    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate) as T;
      } catch {
        // try next candidate
      }
    }

    throw new Error(fallbackMsg);
  }
}

/**
 * Parses a single SSE line from Groq's streaming chat completion response.
 * Detects content deltas, upstream stream errors, and [DONE] terminators.
 */
export function parseGroqStreamLine(rawLine: string): {
  delta?: string;
  done?: boolean;
  error?: string;
} {
  const line = rawLine.trim();
  if (!line.startsWith('data:')) return {};
  const payload = line.slice(5).trim();
  if (!payload) return {};
  if (payload === '[DONE]') return { done: true };

  try {
    const parsed = JSON.parse(payload) as {
      error?: { message?: unknown } | string;
      choices?: Array<{
        delta?: { content?: unknown };
        finish_reason?: unknown;
      }>;
    };
    if (parsed.error) {
      const msg =
        typeof parsed.error === 'string'
          ? parsed.error.trim()
          : typeof parsed.error.message === 'string'
            ? parsed.error.message.trim()
            : 'Upstream AI stream interrupted.';
      return { error: msg || 'Upstream AI stream interrupted.' };
    }
    const content = parsed.choices?.[0]?.delta?.content;
    if (typeof content === 'string' && content.length > 0) {
      return { delta: content };
    }
    return {};
  } catch {
    return {};
  }
}
