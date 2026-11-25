/**
 * Pure, framework-free helper functions for keyboard navigation, timers,
 * slash-command filtering, quiz progress, and study checklist state.
 */

export interface SlashCommandItem {
  cmd: string;
  label: string;
  hint: string;
  kind: 'block' | 'ai';
  blockType?: 'heading' | 'paragraph' | 'checklist' | 'callout' | 'latex' | 'code' | 'table' | 'anchor';
  aiAction?: 'diagram' | 'summary' | 'formula';
}

/**
 * Cycles an active selection index cleanly through a list of length `total`
 * (wrapping around at both ends for ArrowUp / ArrowDown keyboard navigation).
 */
export function cycleListIndex(currentIndex: number, delta: number, total: number): number {
  if (total <= 0) return -1;
  const normalized = ((currentIndex < 0 ? 0 : currentIndex) + delta) % total;
  return normalized < 0 ? normalized + total : normalized;
}

/**
 * Filters slash commands against a user-typed query (with or without leading "/").
 */
export function filterSlashCommands<T extends Pick<SlashCommandItem, 'cmd' | 'label' | 'hint'>>(
  commands: readonly T[],
  rawQuery: string,
): T[] {
  const q = rawQuery.trim().replace(/^\/+/, '').toLowerCase();
  if (!q) return [...commands];
  return commands.filter(
    (c) =>
      c.cmd.toLowerCase().includes(q) ||
      c.label.toLowerCase().includes(q) ||
      c.hint.toLowerCase().includes(q),
  );
}

/**
 * Formats a countdown timer in seconds into zero-padded MM:SS display.
 */
export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes how many quiz questions have a non-empty answer so progress bars stay accurate.
 */
export function computeQuizProgress(
  questionIds: readonly string[],
  answers: Readonly<Record<string, string>>,
): { answered: number; total: number; percent: number } {
  const total = questionIds.length;
  if (total === 0) return { answered: 0, total: 0, percent: 0 };
  let answered = 0;
  for (const id of questionIds) {
    if ((answers[id] || '').trim().length > 0) {
      answered += 1;
    }
  }
  return {
    answered,
    total,
    percent: Math.round((answered / total) * 100),
  };
}

export interface SessionChecklistSignals {
  editedOrCreatedNoteThisSession: boolean;
  usedAiOrResearchThisSession: boolean;
  reviewedFlashcardThisSession: boolean;
  completedQuizOrExamThisSession: boolean;
  dueCardsCount: number;
  noteCount: number;
}

export interface ChecklistStepStatus {
  id: 'step-notes' | 'step-ai' | 'step-cards' | 'step-quiz';
  done: boolean;
  subtitle: string;
}

/**
 * Evaluates today's interactive session checklist so first-time visitors see
 * genuine next actions instead of pre-completed seed data.
 */
export function evaluateSessionChecklist(
  signals: SessionChecklistSignals,
): { completed: number; total: number; items: ChecklistStepStatus[] } {
  const items: ChecklistStepStatus[] = [
    {
      id: 'step-notes',
      done: signals.editedOrCreatedNoteThisSession,
      subtitle: signals.editedOrCreatedNoteThisSession
        ? `Updated your notes (${signals.noteCount} total in workspace).`
        : `Click any paragraph to edit, type "/" for blocks, or add a new page.`,
    },
    {
      id: 'step-ai',
      done: signals.usedAiOrResearchThisSession,
      subtitle: signals.usedAiOrResearchThisSession
        ? 'Asked your AI Study Buddy or verified facts online.'
        : 'Try a 1-click prompt in AI Studio on the right or open Problem Solver.',
    },
    {
      id: 'step-cards',
      done: signals.reviewedFlashcardThisSession,
      subtitle: signals.reviewedFlashcardThisSession
        ? 'Completed active recall flashcard practice this session.'
        : signals.dueCardsCount > 0
          ? `${signals.dueCardsCount} flashcard${signals.dueCardsCount === 1 ? '' : 's'} due — flip with Space, rate 1–4.`
          : 'Generate 5 instant flashcards from your active note.',
    },
    {
      id: 'step-quiz',
      done: signals.completedQuizOrExamThisSession,
      subtitle: signals.completedQuizOrExamThisSession
        ? 'Tested your mastery with a graded quiz or mock exam.'
        : 'Run a quick 5-question quiz or timed mock exam to catch weak spots.',
    },
  ];

  const completed = items.filter((item) => item.done).length;
  return { completed, total: items.length, items };
}

/**
 * Estimates visible textarea rows accounting for both explicit newlines and
 * soft-wrapped line lengths so multi-paragraph blocks expand without cramped scrollbars.
 */
export function estimateTextareaRows(
  text: string,
  charsPerLine = 72,
  minRows = 2,
  maxRows = 18,
): number {
  if (!text) return minRows;
  const safeWidth = Math.max(20, charsPerLine);
  const lines = text.split('\n');
  let totalRows = 0;
  for (const line of lines) {
    totalRows += Math.max(1, Math.ceil(line.length / safeWidth));
  }
  return Math.min(maxRows, Math.max(minRows, totalRows));
}

/**
 * Selects the best next active note ID after deleting a note:
 * prefers another note in the same subject before falling back to any other note.
 */
export function pickNextActiveNoteId(
  notes: ReadonlyArray<{ id: string; subjectId: string }>,
  deletedNoteId: string,
  preferredSubjectId: string | null | undefined,
): string {
  const remaining = notes.filter((n) => n.id !== deletedNoteId);
  if (remaining.length === 0) return '';
  if (preferredSubjectId) {
    const sameSubject = remaining.find((n) => n.subjectId === preferredSubjectId);
    if (sameSubject) return sameSubject.id;
  }
  return remaining[0].id;
}

