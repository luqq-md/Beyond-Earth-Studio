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

/**
 * Normalizes a user-entered tag: removes leading "#", trims whitespace,
 * collapses spaces to hyphens, strips unsafe symbols, and caps length at 24 chars.
 */
export function sanitizeTagInput(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 24);
}

/**
 * Appends a new column to a 2D table matrix up to `maxCols` (default 6).
 * Returns a fresh array or the original rows unchanged if already at the column cap.
 */
export function addTableColumn(rows: readonly (readonly string[])[], maxCols = 6): string[][] {
  if (rows.length === 0) return [['Column 1']];
  const currentCols = rows[0]?.length ?? 0;
  if (currentCols >= maxCols) return rows.map((r) => [...r]);
  const nextColNum = currentCols + 1;
  return rows.map((row, idx) => [...row, idx === 0 ? `Column ${nextColNum}` : '']);
}

/**
 * Removes a body row (rowIndex >= 1) while preserving the header row and at least one body row.
 */
export function removeTableRow(rows: readonly (readonly string[])[], rowIndex: number): string[][] {
  if (rows.length <= 2 || rowIndex <= 0 || rowIndex >= rows.length) {
    return rows.map((r) => [...r]);
  }
  return rows.filter((_, idx) => idx !== rowIndex).map((r) => [...r]);
}

/**
 * Returns true when URL query parameters request skipping the initial splash
 * (e.g. `?autostart=1` or `?skipSplash=1`).
 */
export function shouldSkipSplash(search: string): boolean {
  if (!search) return false;
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const auto = params.get('autostart');
  const skip = params.get('skipSplash');
  return auto === '1' || auto === 'true' || skip === '1' || skip === 'true';
}

/**
 * Resolves the persisted workspace theme ('light' | 'dark') from raw localStorage JSON,
 * falling back to system dark preference cleanly when absent or malformed.
 */
export function resolveSavedTheme(
  rawWorkspaceJson: string | null | undefined,
  systemPrefersDark = false,
): 'light' | 'dark' {
  if (rawWorkspaceJson) {
    try {
      const parsed = JSON.parse(rawWorkspaceJson) as {
        theme?: unknown;
        profile?: { theme?: unknown } | null;
      };
      const candidate = parsed?.profile?.theme ?? parsed?.theme;
      if (candidate === 'dark' || candidate === 'light') {
        return candidate;
      }
    } catch {
      // ignore malformed storage
    }
  }
  return systemPrefersDark ? 'dark' : 'light';
}

/**
 * Copies text reliably across desktop browsers, mobile WebViews, and sandboxed iframes
 * where navigator.clipboard may be unavailable or restricted.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

const INTERACTIVE_TAGS = new Set(['BUTTON', 'A', 'SUMMARY']);
const INTERACTIVE_ROLES = new Set(['button', 'tab', 'switch', 'menuitem', 'option', 'checkbox']);

/**
 * Pure predicate deciding whether a clicked element descriptor represents
 * an interactive UI control that should emit a tactile click ring.
 */
export function isInteractiveClickElement(info: {
  tagName?: string | null;
  role?: string | null;
  inputType?: string | null;
  disabled?: boolean;
  ariaDisabled?: string | null;
}): boolean {
  if (info.disabled || info.ariaDisabled === 'true') return false;
  const tag = (info.tagName || '').toUpperCase();
  if (INTERACTIVE_TAGS.has(tag)) return true;
  if (tag === 'INPUT') {
    const t = (info.inputType || '').toLowerCase();
    return t === 'checkbox' || t === 'radio' || t === 'button' || t === 'submit';
  }
  const role = (info.role || '').toLowerCase();
  return INTERACTIVE_ROLES.has(role);
}

/**
 * Keeps only unexpired tactile click pulses and enforces a strict concurrency cap.
 */
export function pruneActivePulses<T extends { createdAt: number }>(
  pulses: readonly T[],
  now: number,
  ttlMs = 340,
  maxActive = 5,
): T[] {
  const alive = pulses.filter((p) => now - p.createdAt < ttlMs);
  return alive.length > maxActive ? alive.slice(alive.length - maxActive) : alive;
}

export type WorkspaceLayoutMode = 'compact' | 'medium' | 'wide';

export const WORKSPACE_MEDIUM_MIN_WIDTH = 1024;
export const WORKSPACE_WIDE_MIN_WIDTH = 1360;

/**
 * Classifies viewport width into a 3-tier docking strategy so every device gets
 * a spacious, collision-free study canvas:
 * - compact (< 1024px: phone & portrait tablet): both panes slide over on demand
 * - medium (1024px–1359px: landscape tablet & 1280px laptop): left docks, right AI Buddy slides over
 * - wide (>= 1360px: 1440px laptop & desktop monitor): both left & right dock side-by-side
 */
export function computeWorkspaceLayoutMode(viewportWidth: number): WorkspaceLayoutMode {
  const width = Number.isFinite(viewportWidth) ? viewportWidth : WORKSPACE_WIDE_MIN_WIDTH;
  if (width >= WORKSPACE_WIDE_MIN_WIDTH) return 'wide';
  if (width >= WORKSPACE_MEDIUM_MIN_WIDTH) return 'medium';
  return 'compact';
}

/**
 * Returns default pane visibility and docking flags for a given layout mode.
 */
export function getDefaultPaneState(mode: WorkspaceLayoutMode): {
  leftOpen: boolean;
  rightOpen: boolean;
  leftDocked: boolean;
  rightDocked: boolean;
} {
  if (mode === 'wide') {
    return { leftOpen: true, rightOpen: true, leftDocked: true, rightDocked: true };
  }
  if (mode === 'medium') {
    return { leftOpen: true, rightOpen: false, leftDocked: true, rightDocked: false };
  }
  return { leftOpen: false, rightOpen: false, leftDocked: false, rightDocked: false };
}
