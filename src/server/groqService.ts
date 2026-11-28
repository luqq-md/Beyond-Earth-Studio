import {
  buildCleanSearchQuery,
  extractGroqErrorMessage,
  GROQ_API_URL,
  GROQ_AUDIO_TRANSCRIPTIONS_URL,
  GROQ_CHAT_MODEL,
  GROQ_VISION_MODEL,
  GROQ_WHISPER_MODEL,
  parseGroqJson,
  sanitizeAiMarkdown,
  type GroundedSourceContext,
} from './groqChatHelpers.ts';

function requireGroqApiKey(): string {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) {
    throw new Error(
      'GROQ_API_KEY is not configured on the server. Set GROQ_API_KEY in your environment variables to enable AI study tools.',
    );
  }
  return key;
}

type GroqContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

interface GroqCallOptions {
  system: string;
  user: string | GroqContentPart[];
  model?: string;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
}

async function callGroqCompletion(options: GroqCallOptions): Promise<string> {
  const apiKey = requireGroqApiKey();
  const model = options.model || GROQ_CHAT_MODEL;

  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: options.system },
      { role: 'user', content: options.user },
    ],
    temperature: options.temperature ?? (options.jsonMode ? 0.3 : 0.55),
    stream: false,
  };

  if (options.jsonMode) {
    body.response_format = { type: 'json_object' };
  }
  if (typeof options.maxTokens === 'number') {
    body.max_tokens = options.maxTokens;
  }

  const upstream = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(50000),
  });

  const rawBody = await upstream.text();
  if (!upstream.ok) {
    // If json_object format is rejected by a specific model, retry once without response_format
    if (options.jsonMode && upstream.status === 400) {
      delete body.response_format;
      const retry = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(50000),
      });
      const retryBody = await retry.text();
      if (!retry.ok) {
        throw new Error(extractGroqErrorMessage(retry.status, retryBody));
      }
      const parsedRetry = JSON.parse(retryBody) as {
        choices?: Array<{ message?: { content?: unknown } }>;
      };
      return typeof parsedRetry.choices?.[0]?.message?.content === 'string'
        ? parsedRetry.choices[0].message.content.trim()
        : '';
    }
    throw new Error(extractGroqErrorMessage(upstream.status, rawBody));
  }

  const parsed = JSON.parse(rawBody) as {
    choices?: Array<{ message?: { content?: unknown } }>;
  };
  const content = parsed.choices?.[0]?.message?.content;
  return typeof content === 'string' ? content.trim() : '';
}

function stripHtmlEntities(html: string): string {
  return (html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fetches verified, clickable encyclopedic reference sources via MediaWiki Search API
 * with a fast non-blocking timeout fallback so Research, Fact-Check, and Web Chat
 * return genuine clickable sources without ever blocking or failing offline.
 */
export async function fetchGroundedWebSources(
  rawQuery: string,
  limit = 4,
): Promise<{ sources: GroundedSourceContext[]; searchQuery: string }> {
  const cleanQuery = buildCleanSearchQuery(rawQuery);
  if (!cleanQuery) return { sources: [], searchQuery: '' };

  const queryWikipedia = async (q: string): Promise<GroundedSourceContext[]> => {
    const url = new URL('https://en.wikipedia.org/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('list', 'search');
    url.searchParams.set('srsearch', q);
    url.searchParams.set('srlimit', String(Math.min(6, Math.max(2, limit))));
    url.searchParams.set('utf8', '1');
    url.searchParams.set('format', 'json');

    const res = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'BeyondEarthStudy/1.0 (https://beyondearth.study)',
      },
      signal: AbortSignal.timeout(3800),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { search?: Array<{ title?: string; snippet?: string }> };
    };
    const items = Array.isArray(data?.query?.search) ? data.query.search : [];
    const seen = new Set<string>();
    const out: GroundedSourceContext[] = [];
    for (const item of items) {
      const title = typeof item?.title === 'string' ? item.title.trim() : '';
      if (!title || seen.has(title.toLowerCase())) continue;
      seen.add(title.toLowerCase());
      const slug = encodeURIComponent(title.replace(/\s+/g, '_'));
      out.push({
        title,
        url: `https://en.wikipedia.org/wiki/${slug}`,
        domain: 'en.wikipedia.org',
        snippet: stripHtmlEntities(item.snippet || '').slice(0, 260),
      });
    }
    return out;
  };

  try {
    let sources = await queryWikipedia(cleanQuery);
    if (sources.length === 0) {
      const shorter = cleanQuery.split(' ').slice(0, 3).join(' ');
      if (shorter && shorter !== cleanQuery) {
        sources = await queryWikipedia(shorter);
      }
    }
    return { sources: sources.slice(0, limit), searchQuery: cleanQuery };
  } catch {
    return { sources: [], searchQuery: cleanQuery };
  }
}

export async function runInlineAction(params: {
  action: string;
  selection: string;
  noteContext: string;
  targetLanguage?: string;
}) {
  const actionMap: Record<string, string> = {
    'explain-simply':
      'Explain this passage in plain, intuitive language a first-year student immediately grasps. Keep it crisp and scannable.',
    'real-world-example':
      'Provide one concrete, memorable real-world analogy or industry example illustrating this concept.',
    translate: `Translate this passage accurately into ${params.targetLanguage || 'Spanish'}, preserving technical terms.`,
    'fix-grammar':
      'Rewrite this passage with crisp academic grammar, clarity, and concision without changing its meaning.',
    summarize: 'Write a crisp 2-3 sentence summary of the note so far.',
    diagram: 'Create a clean ASCII flow diagram showing how the core concepts in this note connect.',
    mnemonic:
      'Create a catchy acronym or vivid short-story memory hook for the hardest concept in this note.',
    formula:
      'Extract or derive the key LaTeX formula (pure LaTeX expression only, no $$ wrappers) for this note.',
    quiz: 'Write one sharp self-check exam question followed by a concise answer line.',
  };

  const instruction = actionMap[params.action] || actionMap['explain-simply'];

  const raw = await callGroqCompletion({
    system: instruction,
    user: `Note context:\n${(params.noteContext || '').slice(0, 3500)}\n\nTarget text:\n${params.selection || '(entire note)'}`,
  });

  return { result: sanitizeAiMarkdown(raw) };
}

export async function generateSummary(params: { context: string; mode: string }) {
  const modeGuides: Record<string, string> = {
    tldr: 'Produce a razor-sharp 3-Sentence TL;DR capturing the essence, core mechanism, and exam takeaway.',
    cornell:
      'Format cleanly as Cornell Notes with three clearly separated plain Markdown headings: ### Cues & Questions, ### Structured Notes, and ### Bottom Synthesis Summary.',
    eli5: 'Explain every core concept from the notes as if teaching a smart 12-year-old using vivid everyday analogies and concise bullet points.',
    definitions:
      'Extract a structured glossary of the most testable terms, laws, and definitions with **bold term** bullet points.',
    cram: 'Produce a dense, high-yield One-Page Cram Sheet organized with clear plain Markdown headings: ### Must-Know Facts, ### Pitfalls & Traps, ### Formulas & Rules, and ### Rapid Self-Check.',
  };

  const raw = await callGroqCompletion({
    system: `You are an expert academic summarizer grounded strictly in the provided notes. ${modeGuides[params.mode] || modeGuides.tldr}
Use clean plain Markdown headings (e.g. \`### Heading\` — NEVER wrap headings in bold asterisks like \`**### Heading**\`), concise bullet points, and inline LaTeX ($...$) where helpful. Never emit raw HTML tags like \`<br>\`. Avoid wide multi-column tables.`,
    user: `Source study notes:\n${params.context || ''}`,
  });

  return { markdown: sanitizeAiMarkdown(raw) };
}

export async function generateQuiz(params: {
  context: string;
  count: number;
  difficulty: string;
  questionTypes: string[];
}) {
  const count = Math.min(12, Math.max(2, Number(params.count) || 5));
  const types = Array.isArray(params.questionTypes) && params.questionTypes.length
    ? params.questionTypes.join(', ')
    : 'mcq, true-false, fill-blank';

  const raw = await callGroqCompletion({
    system: `Return a strict JSON object with the exact shape:
{
  "questions": [
    {
      "id": "q1",
      "type": "mcq" | "true-false" | "fill-blank" | "assertion-reason",
      "subtopic": "short subtopic name",
      "prompt": "clear question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "exact matching option or short phrase",
      "explanation": "brief plain-English explanation"
    }
  ]
}
Rules:
- Ground every question strictly in the provided notes.
- For "mcq" and "assertion-reason", include exactly 4 concise options and set correctAnswer to the exact text of the winning option.
- For "true-false", set options to ["True", "False"] and correctAnswer to "True" or "False".
- For "fill-blank", omit options (or use []) and set correctAnswer to a short exact term or phrase.`,
    user: `Generate ${count} ${params.difficulty || 'medium'} difficulty study questions using these types: ${types}.\n\nNOTES:\n${params.context || ''}`,
    jsonMode: true,
  });

  const parsed = parseGroqJson<{ questions?: unknown[] } | unknown[]>(
    raw,
    'Could not parse generated quiz questions.',
  );
  const questions = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.questions)
      ? parsed.questions
      : [];

  return { questions };
}

export async function generateConceptGraph(params: { context: string }) {
  const raw = await callGroqCompletion({
    system: `Return a strict JSON object for an interactive concept graph with the exact shape:
{
  "nodes": [
    {
      "id": "n1",
      "label": "Short Concept Name",
      "group": "core" | "mechanism" | "formula" | "application",
      "keyword": "1-2 exact words from the notes",
      "summary": "1-2 clear sentences explaining this concept"
    }
  ],
  "edges": [
    { "source": "n1", "target": "n2", "relation": "short 1-3 word verb" }
  ]
}
Build 6 to 9 connected nodes where every edge's source and target match an existing node id.`,
    user: `Analyze these study notes and build the concept map:\n\nNOTES:\n${params.context || ''}`,
    jsonMode: true,
  });

  const parsed = parseGroqJson<{ nodes?: unknown[]; edges?: unknown[] }>(
    raw,
    'Could not parse concept map JSON.',
  );
  return {
    nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
    edges: Array.isArray(parsed.edges) ? parsed.edges : [],
  };
}

export async function generateAudioOverview(params: {
  context: string;
  mode: 'single' | 'podcast';
}) {
  if (params.mode === 'single') {
    const raw = await callGroqCompletion({
      system: `Return a strict JSON object with the exact shape:
{
  "turns": [
    { "speaker": "Narrator", "line": "Clean, natural spoken sentence ready for voice read-aloud." }
  ]
}
Write 4 to 5 crisp, natural spoken narration segments (total ~130 words) reviewing the key ideas cleanly with no markdown symbols, bullets, or raw LaTeX backslashes (spell out symbols like "O of V plus E log V").`,
      user: `Turn these study notes into an engaging spoken revision script:\n${params.context || ''}`,
      jsonMode: true,
    });

    const parsed = parseGroqJson<{ turns?: Array<{ speaker?: string; line?: string }> }>(
      raw,
      'Could not parse narration script.',
    );
    const script = (Array.isArray(parsed.turns) ? parsed.turns : [])
      .filter((t) => typeof t?.line === 'string' && t.line.trim().length > 0)
      .map((t) => ({
        speaker: 'Narrator',
        line: t.line!.trim(),
      }));

    if (script.length === 0) {
      throw new Error('Could not generate spoken narration lines from your notes.');
    }

    return {
      mode: 'single' as const,
      script,
      audioBase64: '',
      mimeType: '',
    };
  }

  // Two-Host Conversational Study Podcast (Alex & Sam)
  const raw = await callGroqCompletion({
    system: `Return a strict JSON object with the exact shape:
{
  "turns": [
    { "speaker": "Alex", "line": "Engaging spoken line..." },
    { "speaker": "Sam", "line": "Curious follow-up or sharp exam tip..." }
  ]
}
Write a lively 6-turn study podcast dialogue alternating between "Alex" and "Sam" (~160 words total).
Write purely conversational spoken English with NO markdown symbols, NO asterisks, and NO raw LaTeX backslashes so text-to-speech reads it smoothly.`,
    user: `Write a 6-turn study podcast reviewing these notes:\n\nNOTES:\n${params.context || ''}`,
    jsonMode: true,
  });

  const parsed = parseGroqJson<
    { turns?: Array<{ speaker?: string; line?: string }> } | Array<{ speaker?: string; line?: string }>
  >(raw, 'Could not parse podcast script.');

  const rawTurns = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.turns)
      ? parsed.turns
      : [];

  const normalizedTurns = rawTurns
    .filter((t) => typeof t?.line === 'string' && t.line.trim().length > 0)
    .slice(0, 8)
    .map((t, i) => ({
      speaker: i % 2 === 0 ? 'Alex' : 'Sam',
      line: t.line!.trim(),
    }));

  if (normalizedTurns.length === 0) {
    throw new Error('Could not generate podcast dialogue from your notes.');
  }

  return {
    mode: 'podcast' as const,
    script: normalizedTurns,
    audioBase64: '',
    mimeType: '',
  };
}

export async function scanNotesImage(params: { base64Data: string; mimeType: string }) {
  if (!params.base64Data) {
    throw new Error('Please upload a photo of your notes or whiteboard first.');
  }
  const mime = params.mimeType || 'image/jpeg';
  const dataUrl = `data:${mime};base64,${params.base64Data}`;

  const raw = await callGroqCompletion({
    model: GROQ_VISION_MODEL,
    system: `Return a strict JSON object with the exact shape:
{
  "title": "Descriptive note title",
  "tags": ["tag1", "tag2"],
  "blocks": [
    {
      "type": "heading" | "paragraph" | "checklist" | "callout" | "latex" | "code",
      "content": "clean extracted text or pure LaTeX without $$ wrappers",
      "calloutTone": "info" | "exam" | "tip"
    }
  ]
}
Read the handwritten notebook, textbook, or whiteboard image carefully. Organize into clear headings, paragraphs, checklists, and LaTeX equations.`,
    user: [
      { type: 'image_url', image_url: { url: dataUrl } },
      {
        type: 'text',
        text: 'Extract all text and formulas from this study image into structured JSON study blocks.',
      },
    ],
    jsonMode: true,
  });

  return parseGroqJson(raw, 'Could not extract structured notes from image.');
}

export async function transcribeLectureAudio(params: {
  base64Audio?: string;
  mimeType?: string;
  rawTranscript?: string;
}) {
  const apiKey = requireGroqApiKey();
  let transcript = (params.rawTranscript ?? '').trim();

  if (params.base64Audio) {
    const mime = params.mimeType || 'audio/webm';
    const ext = mime.includes('mp4')
      ? 'm4a'
      : mime.includes('mpeg') || mime.includes('mp3')
        ? 'mp3'
        : mime.includes('wav')
          ? 'wav'
          : mime.includes('ogg')
            ? 'ogg'
            : 'webm';
    const audioBuffer = Buffer.from(params.base64Audio, 'base64');
    const formData = new FormData();
    formData.append('file', new Blob([audioBuffer], { type: mime }), `lecture.${ext}`);
    formData.append('model', GROQ_WHISPER_MODEL);
    formData.append('response_format', 'json');

    const transRes = await fetch(GROQ_AUDIO_TRANSCRIPTIONS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    });

    const transBody = await transRes.text();
    if (!transRes.ok) {
      if (!transcript) {
        throw new Error(extractGroqErrorMessage(transRes.status, transBody));
      }
    } else {
      try {
        const parsedTrans = JSON.parse(transBody) as { text?: string };
        if (typeof parsedTrans.text === 'string' && parsedTrans.text.trim()) {
          transcript = parsedTrans.text.trim();
        }
      } catch {
        // Keep fallback transcript if available
      }
    }
  }

  if (!transcript) {
    throw new Error('No lecture speech was detected in the recording. Try speaking clearly or paste a transcript.');
  }

  const raw = await callGroqCompletion({
    system: `Return a strict JSON object with the exact shape:
{
  "title": "Clear lecture note title",
  "blocks": [
    {
      "type": "heading" | "paragraph" | "checklist" | "callout" | "latex",
      "content": "clean study block text",
      "calloutTone": "info" | "exam" | "tip"
    }
  ]
}
Whenever the speaker says something is "important for the exam", "will be tested", "don't forget", or "high-yield", make that point a block with type "callout" and calloutTone "exam".`,
    user: `Organize this lecture transcript into clean study blocks:\n\nTRANSCRIPT:\n${transcript}`,
    jsonMode: true,
  });

  const parsed = parseGroqJson<{ title?: string; blocks?: unknown[] }>(
    raw,
    'Could not structure lecture transcript.',
  );
  return {
    title: parsed.title || 'Structured Lecture Note',
    blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
    transcript,
  };
}

export async function evaluateFeynmanTurn(params: {
  topic: string;
  noteContext: string;
  explanation: string;
  history: Array<{ role: string; content: string }>;
}) {
  const prev = (params.history || []).map((h) => `${h.role}: ${h.content}`).join('\n');

  const raw = await callGroqCompletion({
    system: `You are playing a curious, sharp beginner in Feynman Mode ("Teach to Learn").
Evaluate the student's explanation strictly against the reference notes and return a strict JSON object with the exact shape:
{
  "reply": "Warm 1-2 sentence response as a curious learner",
  "probingQuestion": "ONE targeted follow-up question exposing any fuzzy assumption",
  "gaps": ["specific logical gap or missing detail"],
  "strengths": ["what the student explained clearly"],
  "clarityScore": 78
}
clarityScore must be an integer from 0 to 100.`,
    user: `Topic being taught: ${params.topic}
Reference notes:\n${(params.noteContext || '').slice(0, 4000)}
Prior dialogue:\n${prev}
Student's explanation:\n${params.explanation}`,
    jsonMode: true,
  });

  return parseGroqJson(raw, 'Could not parse Feynman clarity evaluation.');
}

export async function generateMockExam(params: {
  subjectName: string;
  syllabus: string;
  notesContext: string;
  durationMinutes: number;
}) {
  const raw = await callGroqCompletion({
    system: `Return a strict JSON object representing a realistic university-level timed mock exam:
{
  "title": "Exam title",
  "durationMinutes": 30,
  "totalPoints": 70,
  "questions": [
    {
      "id": "q1",
      "kind": "mcq" | "short" | "essay",
      "points": 10,
      "subtopic": "subtopic name",
      "prompt": "exam question",
      "options": ["A", "B", "C", "D"],
      "correctAnswer": "exact option for mcq",
      "rubricCriteria": ["criterion 1", "criterion 2"]
    }
  ]
}
Include exactly 5 questions:
- 2 "mcq" questions (10 points each, 4 options, exact correctAnswer)
- 2 "short" answer questions (15 points each, explicit rubricCriteria)
- 1 "essay" synthesis question (20 points, explicit rubricCriteria)
Total: 70 points.`,
    user: `Subject: "${params.subjectName}"
Syllabus: ${params.syllabus}
Notes context:\n${(params.notesContext || '').slice(0, 6000)}`,
    jsonMode: true,
  });

  const exam = parseGroqJson<{ durationMinutes?: number }>(
    raw,
    'Could not parse generated mock exam.',
  );
  return { ...exam, durationMinutes: params.durationMinutes || exam.durationMinutes || 30 };
}

export async function gradeMockExam(params: {
  exam: unknown;
  answers: Record<string, string>;
  notesContext: string;
}) {
  const raw = await callGroqCompletion({
    system: `Grade the student's mock exam fairly against each question's rubric criteria and return a strict JSON object:
{
  "totalEarned": 54,
  "totalMax": 70,
  "percentage": 77,
  "overallSummary": "Encouraging, specific summary",
  "missedSubtopics": ["subtopic 1"],
  "items": [
    {
      "questionId": "q1",
      "earnedPoints": 10,
      "maxPoints": 10,
      "verdict": "Full Credit" | "Partial Credit" | "Needs Review",
      "missingCriteria": ["any missed point"],
      "upgradeToFullMarks": "Concrete advice to achieve 100%"
    }
  ]
}`,
    user: `EXAM:\n${JSON.stringify(params.exam)}\nSTUDENT ANSWERS:\n${JSON.stringify(params.answers)}\nREFERENCE NOTES:\n${(params.notesContext || '').slice(0, 4500)}`,
    jsonMode: true,
  });

  return parseGroqJson(raw, 'Could not parse exam grading report.');
}

export async function generateMnemonics(params: { listText: string; style: string }) {
  const raw = await callGroqCompletion({
    system: `Return a strict JSON object with memorable study hooks:
{
  "acronym": "MEMORABLE ACRONYM",
  "acronymBreakdown": ["M - item 1", "E - item 2"],
  "storyHook": "Short vivid story connecting every item in order",
  "visualCue": "Clear mental image to recall during the exam"
}`,
    user: `Create study hooks for this list or pathway:\n${params.listText}\nPreferred focus: ${params.style}`,
    jsonMode: true,
  });

  return parseGroqJson(raw, 'Could not parse mnemonics.');
}

export async function checkAssignmentRubric(params: {
  draft: string;
  rubric: string;
  citationStyle: 'APA' | 'MLA' | 'IEEE';
  rawSources: string;
}) {
  const raw = await callGroqCompletion({
    system: `Evaluate the student's draft strictly against the rubric, format all citations cleanly in ${params.citationStyle} style, and return a strict JSON object:
{
  "estimatedScore": 84,
  "maxScore": 100,
  "missingCriteria": ["criterion missing from draft"],
  "weakArguments": [
    { "excerpt": "short quote", "critique": "why it is weak", "revision": "stronger rewrite" }
  ],
  "formattedCitations": ["Properly formatted citation"],
  "summaryFeedback": "Actionable 2-3 sentence overview"
}`,
    user: `RUBRIC:\n${params.rubric}\nSTUDENT DRAFT:\n${params.draft}\nSOURCES TO FORMAT (${params.citationStyle}):\n${params.rawSources || '(extract any cited references from draft)'}`,
    jsonMode: true,
  });

  return parseGroqJson(raw, 'Could not parse rubric evaluation.');
}

export async function solveStudyProblem(params: {
  problemText?: string;
  subjectHint?: string;
  base64Image?: string;
  mimeType?: string;
}) {
  const hasImage = Boolean(params.base64Image && params.mimeType);
  const promptText = `Subject hint: ${params.subjectHint || 'General Academics / STEM'}.
Problem statement: ${params.problemText || '(Read the problem carefully from the attached photo)'}

Break the solution into 3 to 6 crystal-clear steps with a gentle hint, plain-English explanation, and optional pure LaTeX in mathLatex (no $$ delimiters). Use $...$ for inline math inside text strings where helpful.`;

  const userPayload: string | GroqContentPart[] = hasImage
    ? [
        {
          type: 'image_url',
          image_url: { url: `data:${params.mimeType};base64,${params.base64Image}` },
        },
        { type: 'text', text: promptText },
      ]
    : promptText;

  const raw = await callGroqCompletion({
    model: hasImage ? GROQ_VISION_MODEL : GROQ_CHAT_MODEL,
    system: `Return a strict JSON object representing a step-by-step tutor solution:
{
  "problemTitle": "Short clear title",
  "subjectArea": "Calculus / Physics / Algorithms / etc.",
  "difficulty": "Beginner" | "Intermediate" | "Advanced",
  "keyConcepts": ["Concept 1", "Concept 2"],
  "steps": [
    {
      "stepNumber": 1,
      "title": "Short step title",
      "hint": "Gentle hint without giving away the step",
      "explanation": "Clear plain-English explanation",
      "mathLatex": "optional pure LaTeX equation without $$"
    }
  ],
  "finalAnswer": "Clear final answer (inline $...$ allowed)",
  "commonMistakes": ["Mistake 1", "Mistake 2"]
}`,
    user: userPayload,
    jsonMode: true,
  });

  return parseGroqJson(raw, 'Could not parse step-by-step solution.');
}

export async function generatePersonalizedStudyPlan(params: {
  subjectName: string;
  examTitle: string;
  examDate: string;
  dailyHours: number;
  comfortLevel: 'starting-fresh' | 'somewhat-familiar' | 'final-review';
  syllabus: string;
  weakTopics: string[];
}) {
  const today = new Date().toISOString().slice(0, 10);
  const dailyMins = Math.round((Number(params.dailyHours) || 2) * 60);

  const raw = await callGroqCompletion({
    system: `Return a strict JSON object for a focused 5-to-7 day student exam study plan:
{
  "planTitle": "Plan title",
  "summary": "1-2 encouraging sentences",
  "dailyHours": 2,
  "days": [
    {
      "dayNumber": 1,
      "dateLabel": "Day 1 · Foundation",
      "focusTopic": "Main topic for the day",
      "goal": "One short encouraging goal sentence",
      "tasks": [
        {
          "id": "d1-t1",
          "label": "Concrete study task",
          "durationMinutes": 35,
          "activity": "review" | "practice" | "quiz" | "mock" | "rest"
        }
      ]
    }
  ]
}
Make each day have 3 to 4 concrete tasks whose total durationMinutes fits roughly within ${dailyMins} minutes.`,
    user: `Today's Date: ${today}
Subject: ${params.subjectName}
Exam: ${params.examTitle}
Exam Date: ${params.examDate}
Available Daily Study Time: ${params.dailyHours} hours/day
Current Comfort Level: ${params.comfortLevel}
Syllabus / Topics: ${params.syllabus || `Core topics of ${params.subjectName}`}
Known Weak Topics: ${params.weakTopics?.length ? params.weakTopics.join(', ') : 'None identified yet'}`,
    jsonMode: true,
  });

  return parseGroqJson(raw, 'Could not parse personalized study plan.');
}

export async function generateOnePageCheatSheet(params: {
  title: string;
  context: string;
}) {
  const raw = await callGroqCompletion({
    system: `Distill the student's study notes into a crisp ONE-PAGE EXAM CHEAT SHEET and return a strict JSON object:
{
  "title": "Cheat sheet title",
  "subtitle": "One-line exam scope summary",
  "keyFormulas": [
    { "name": "Formula or rule name", "latex": "pure LaTeX without $$", "whenToUse": "Plain-English trigger" }
  ],
  "coreDefinitions": [
    { "term": "Term", "definition": "Crisp testable definition" }
  ],
  "comparisons": [
    { "topic": "A vs B", "takeaway": "Key distinction students mix up" }
  ],
  "examTraps": ["Classic exam mistake to avoid"],
  "quickMemoryChecklist": ["Rapid self-check item"]
}
Include 3-5 keyFormulas, 4-6 coreDefinitions, 3-5 comparisons, 3-4 examTraps, and 4-6 quickMemoryChecklist items.`,
    user: `Title focus: ${params.title || 'Study Notes'}\n\nSTUDY NOTES:\n${params.context || ''}`,
    jsonMode: true,
  });

  return parseGroqJson(raw, 'Could not parse one-page cheat sheet.');
}

export async function runGroundedResearch(params: {
  mode: 'research' | 'fact-check';
  query: string;
  noteContext?: string;
}) {
  // Determine best web search target: explicit query or the first line (title) of the attached note
  const firstNoteLine = (params.noteContext || '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 3) || '';
  const searchSeed =
    params.mode === 'fact-check' &&
    (!params.query?.trim() || /^fact-check all key claims/i.test(params.query.trim())) &&
    firstNoteLine
      ? firstNoteLine
      : params.query || firstNoteLine;

  const { sources: groundedSources, searchQuery } = await fetchGroundedWebSources(searchSeed, 5);

  const webContextBlock =
    groundedSources.length > 0
      ? `\n\nVERIFIED REFERENCE EXCERPTS (use to verify accuracy; do not fabricate extra URLs):\n${groundedSources
          .map(
            (s, i) =>
              `[${i + 1}] ${s.title} (${s.domain})${s.snippet ? ` — ${s.snippet}` : ''}`,
          )
          .join('\n')}`
      : '';

  const markdownRules = `STRICT FORMATTING RULES:
- Use plain Markdown headings like \`### Overall Accuracy Verdict\` on their own line.
- NEVER wrap headings in bold asterisks (do NOT write \`**### Heading**\`).
- NEVER emit raw HTML tags such as \`<br>\` or \`<think>\`.
- Use concise bullet points with **bold lead-ins** and inline LaTeX ($...$) for formulas.
- Never invent or fabricate URLs.`;

  const system =
    params.mode === 'fact-check'
      ? `You are a rigorous academic fact-checker.
Review the student's notes or claim carefully and format cleanly in Markdown with these exact section headings:
### Overall Accuracy Verdict
State Verified, Needs Clarification, or Outdated/Incorrect with a concise explanation.
### Checked Claims
Concise bullet list confirming what is accurate and correcting any mistakes.
### Key Updates to Add
Short actionable points for the student's notes.
${markdownRules}`
      : `You are a clear, student-friendly academic research assistant.
Give an accurate, beginner-friendly answer structured cleanly in Markdown with these exact section headings:
### Direct Summary
2–3 plain-English sentences.
### Key Facts & Details
Concise bullet points with dates, mechanisms, or formulas using $...$ where relevant.
### Study Takeaway
1 short takeaway the student can save into their notes.
${markdownRules}`;

  const user =
    params.mode === 'fact-check'
      ? `Fact-check this student query and/or study notes:\n\nUSER QUESTION / FOCUS:\n${params.query || 'Verify the key facts and formulas in these study notes.'}\n\nSTUDENT NOTES TO CHECK:\n${params.noteContext || '(No notes attached)'}${webContextBlock}`
      : `Research this study question:\n\nQUESTION:\n${params.query}${params.noteContext ? `\n\nOPTIONAL CONTEXT FROM STUDENT'S CURRENT NOTE:\n${params.noteContext.slice(0, 2000)}` : ''}${webContextBlock}`;

  const raw = await callGroqCompletion({ system, user });
  return {
    answerMarkdown: sanitizeAiMarkdown(raw),
    sources: groundedSources.map(({ title, url, domain }) => ({ title, url, domain })),
    searchQueries: [searchQuery || params.query].filter((q) => Boolean(q && q.trim())),
  };
}
