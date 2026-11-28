import type {
  CheatSheetResult,
  ConceptGraphData,
  FeynmanFeedback,
  GradedExamResult,
  GroundedWebSource,
  MockExam,
  NoteBlock,
  PersonalizedStudyPlan,
  QuizQuestion,
  ResearchResult,
  RubricCheckResult,
  SolvedProblemResult,
  SummaryMode,
} from '../types/workspace';

const LONG_ENDPOINTS = new Set(['audio', 'exam-generate', 'exam-grade', 'study-plan', 'transcribe-lecture']);

async function postAi<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = LONG_ENDPOINTS.has(endpoint) ? 65000 : 45000;
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`/api/ai/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Study assistant returned an error (${res.status}).`);
    }
    return data as T;
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out — please try again in a moment.');
    }
    if (err instanceof TypeError) {
      throw new Error('Could not reach the study server. Check your connection and try again.');
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

export const aiClient = {
  chat: (payload: {
    context: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    message: string;
    socraticMode: boolean;
    useWebSearch?: boolean;
  }) => postAi<{ reply: string; sources?: GroundedWebSource[] }>('chat', payload),

  async chatStream(
    payload: {
      context: string;
      history: Array<{ role: 'user' | 'assistant'; content: string }>;
      message: string;
      socraticMode: boolean;
      useWebSearch?: boolean;
    },
    options: {
      onDelta: (delta: string) => void;
      onSources?: (sources: GroundedWebSource[]) => void;
      signal?: AbortSignal;
    },
  ): Promise<void> {
    const streamController = new AbortController();
    let timedOut = false;

    const onCallerAbort = () => streamController.abort();
    if (options.signal) {
      if (options.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      options.signal.addEventListener('abort', onCallerAbort, { once: true });
    }

    let inactivityTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
    const resetInactivityTimer = () => {
      if (inactivityTimer !== null) globalThis.clearTimeout(inactivityTimer);
      inactivityTimer = globalThis.setTimeout(() => {
        timedOut = true;
        streamController.abort();
      }, 50000);
    };
    resetInactivityTimer();

    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    try {
      const res = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: streamController.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `AI chat returned an error (${res.status}).`);
      }
      if (!res.body) {
        throw new Error('Streaming response body unavailable.');
      }

      reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedAnyContent = false;

      const processFrame = (frame: string): boolean => {
        const dataLines = frame
          .split(/\r?\n/)
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim())
          .filter(Boolean);
        if (dataLines.length === 0) return false;

        for (const jsonStr of dataLines) {
          let parsed: {
            delta?: string;
            sources?: GroundedWebSource[];
            done?: boolean;
            error?: string;
          };
          try {
            parsed = JSON.parse(jsonStr);
          } catch {
            continue;
          }
          if (parsed.error) {
            throw new Error(parsed.error);
          }
          if (parsed.delta) {
            receivedAnyContent = true;
            options.onDelta(parsed.delta);
          }
          if (Array.isArray(parsed.sources) && parsed.sources.length > 0) {
            options.onSources?.(parsed.sources);
          }
          if (parsed.done) {
            return true;
          }
        }
        return false;
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        resetInactivityTimer();
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          if (processFrame(frame)) {
            if (!receivedAnyContent) {
              throw new Error('The AI returned an empty response. Click Retry to try again.');
            }
            return;
          }
        }
      }

      const tail = buffer + decoder.decode();
      if (tail.trim()) {
        processFrame(tail);
      }

      if (!receivedAnyContent) {
        throw new Error('The AI returned an empty response. Click Retry to try again.');
      }
    } catch (err: unknown) {
      if (timedOut) {
        throw new Error('Response timed out — please click Retry.');
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw err;
      }
      if (err instanceof TypeError) {
        throw new Error('Could not reach the study server. Check your connection and try again.');
      }
      throw err;
    } finally {
      if (inactivityTimer !== null) globalThis.clearTimeout(inactivityTimer);
      if (options.signal) {
        options.signal.removeEventListener('abort', onCallerAbort);
      }
      if (reader) {
        try {
          reader.releaseLock();
        } catch {
          // Ignore already-released reader
        }
      }
    }
  },

  inlineAction: (payload: {
    action: string;
    selection: string;
    noteContext: string;
    targetLanguage?: string;
  }) =>
    postAi<{
      result: string;
    }>('inline', payload),

  summarize: (payload: { context: string; mode: SummaryMode }) =>
    postAi<{ markdown: string }>('summarize', payload),

  generateQuiz: (payload: {
    context: string;
    count: number;
    difficulty: 'easy' | 'medium' | 'hard';
    questionTypes: string[];
  }) => postAi<{ questions: QuizQuestion[] }>('quiz', payload),

  generateConceptGraph: (payload: { context: string }) =>
    postAi<ConceptGraphData>('mindmap', payload),

  generateAudioOverview: (payload: { context: string; mode: 'single' | 'podcast' }) =>
    postAi<{
      mode: 'single' | 'podcast';
      script: Array<{ speaker: string; line: string }>;
      audioBase64: string;
      mimeType: string;
    }>('audio', payload),

  scanNotesImage: (payload: { base64Data: string; mimeType: string }) =>
    postAi<{
      title: string;
      tags: string[];
      blocks: Array<{ type: NoteBlock['type']; content: string; calloutTone?: 'info' | 'exam' | 'tip' }>;
    }>('scan-notes', payload),

  transcribeLecture: (payload: {
    base64Audio?: string;
    mimeType?: string;
    rawTranscript?: string;
  }) =>
    postAi<{
      title: string;
      transcript: string;
      blocks: Array<{ type: NoteBlock['type']; content: string; calloutTone?: 'info' | 'exam' | 'tip' }>;
    }>('transcribe-lecture', payload),

  feynmanEvaluate: (payload: {
    topic: string;
    noteContext: string;
    explanation: string;
    history: Array<{ role: string; content: string }>;
  }) => postAi<FeynmanFeedback>('feynman', payload),

  generateMockExam: (payload: {
    subjectName: string;
    syllabus: string;
    notesContext: string;
    durationMinutes: number;
  }) => postAi<MockExam>('exam-generate', payload),

  gradeMockExam: (payload: {
    exam: MockExam;
    answers: Record<string, string>;
    notesContext: string;
  }) => postAi<GradedExamResult>('exam-grade', payload),

  generateMnemonics: (payload: { listText: string; style: string }) =>
    postAi<{
      acronym: string;
      acronymBreakdown: string[];
      storyHook: string;
      visualCue: string;
    }>('mnemonics', payload),

  checkRubric: (payload: {
    draft: string;
    rubric: string;
    citationStyle: 'APA' | 'MLA' | 'IEEE';
    rawSources: string;
  }) => postAi<RubricCheckResult>('rubric-check', payload),

  solveProblem: (payload: {
    problemText?: string;
    subjectHint?: string;
    base64Image?: string;
    mimeType?: string;
  }) => postAi<SolvedProblemResult>('solve-problem', payload),

  generateStudyPlan: (payload: {
    subjectName: string;
    examTitle: string;
    examDate: string;
    dailyHours: number;
    comfortLevel: 'starting-fresh' | 'somewhat-familiar' | 'final-review';
    syllabus: string;
    weakTopics: string[];
  }) => postAi<PersonalizedStudyPlan>('study-plan', payload),

  generateCheatSheet: (payload: { title: string; context: string }) =>
    postAi<CheatSheetResult>('cheat-sheet', payload),

  researchWithSearch: (payload: {
    mode: 'research' | 'fact-check';
    query: string;
    noteContext?: string;
  }) => postAi<ResearchResult>('research', payload),
};
