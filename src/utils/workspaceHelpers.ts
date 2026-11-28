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
  usedSummaryOrMapThisSession: boolean;
  completedQuizOrExamThisSession: boolean;
  noteCount: number;
}

export interface ChecklistStepStatus {
  id: 'step-notes' | 'step-ai' | 'step-summary' | 'step-quiz';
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
        : 'Try a 1-click prompt in AI Buddy on the right or open Problem Solver.',
    },
    {
      id: 'step-summary',
      done: signals.usedSummaryOrMapThisSession,
      subtitle: signals.usedSummaryOrMapThisSession
        ? 'Distilled your notes into a visual summary or concept map.'
        : 'Generate a clean Summary or interactive Concept Map from your active note.',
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
 * Returns the W3C HTML/CSS `color-scheme` value for a workspace theme.
 * Using `only light` (with `only` first per the HTML Living Standard and Blink)
 * opts out of browser Force Dark / Auto Dark Mode engines so Bright Mode stays bright.
 */
export function getThemeColorScheme(theme: 'light' | 'dark'): 'only light' | 'dark' {
  return theme === 'dark' ? 'dark' : 'only light';
}

/**
 * Synchronizes `<html class="dark">`, `data-theme`, `style.colorScheme`, explicit root/body
 * background colors, `<meta name="color-scheme">`, and `<meta name="darkreader-lock">`
 * atomically so Bright Mode stays crisp white even on dark-OS or auto-darkening browsers,
 * and Dark Mode activates cleanly on demand.
 */
export function applyDocumentTheme(theme: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = theme === 'dark';
  const colorScheme = getThemeColorScheme(theme);
  const bg = isDark ? '#090D12' : '#FFFFFF';

  root.classList.toggle('dark', isDark);
  document.body?.classList.remove('dark');
  root.dataset.theme = theme;
  root.style.colorScheme = colorScheme;
  root.style.backgroundColor = bg;
  if (document.body) {
    document.body.style.colorScheme = colorScheme;
    document.body.style.backgroundColor = bg;
  }

  let meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'color-scheme');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', colorScheme);

  let themeMeta = document.querySelector('meta[name="theme-color"]');
  if (!themeMeta) {
    themeMeta = document.createElement('meta');
    themeMeta.setAttribute('name', 'theme-color');
    document.head.appendChild(themeMeta);
  }
  themeMeta.setAttribute('content', bg);

  if (!document.querySelector('meta[name="darkreader-lock"]')) {
    const drLock = document.createElement('meta');
    drLock.setAttribute('name', 'darkreader-lock');
    document.head.appendChild(drLock);
  }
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
    textarea.focus({ preventScroll: true });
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

export const STUDIO_MIN_WIDTH = 320;
export const STUDIO_DEFAULT_WIDTH = 380;
export const STUDIO_EXPANDED_WIDTH = 560;
export const STUDIO_MAX_WIDTH = 720;
export const STUDIO_MIN_CENTER_CANVAS = 420;

/**
 * Computes safe minimum and maximum widths for the resizable AI Study Buddy panel
 * so students can widen the chatbar to read tables, formulas, and explanations comfortably
 * without ever crushing the main note canvas or overflowing narrow viewports.
 */
export function getStudioWidthBounds(params: {
  viewportWidth: number;
  leftSidebarWidth: number;
  isDrawer: boolean;
}): { min: number; max: number } {
  const safeViewport = Number.isFinite(params.viewportWidth) && params.viewportWidth > 0
    ? params.viewportWidth
    : 1440;
  const safeLeft = Math.max(0, Number.isFinite(params.leftSidebarWidth) ? params.leftSidebarWidth : 0);

  if (params.isDrawer) {
    const maxDrawer = Math.min(STUDIO_MAX_WIDTH, Math.floor(safeViewport * 0.92));
    const minDrawer = Math.min(STUDIO_MIN_WIDTH, maxDrawer);
    return { min: minDrawer, max: Math.max(minDrawer, maxDrawer) };
  }

  const availableForStudio = Math.floor(safeViewport - safeLeft - STUDIO_MIN_CENTER_CANVAS);
  const maxDocked = Math.min(STUDIO_MAX_WIDTH, Math.max(STUDIO_MIN_WIDTH, availableForStudio));
  return { min: STUDIO_MIN_WIDTH, max: maxDocked };
}

/**
 * Clamps any requested AI Study Buddy panel width to safe viewport-aware limits.
 */
export function clampStudioWidth(
  requestedWidth: number,
  params: {
    viewportWidth: number;
    leftSidebarWidth: number;
    isDrawer: boolean;
  },
): number {
  const { min, max } = getStudioWidthBounds(params);
  const candidate = Number.isFinite(requestedWidth) ? requestedWidth : STUDIO_DEFAULT_WIDTH;
  return Math.round(Math.min(max, Math.max(min, candidate)));
}

/**
 * Computes the minimum horizontal scrollLeft adjustment needed to keep a tab or pill
 * visible inside a horizontally scrollable strip without ever using Element.scrollIntoView
 * (which leaks vertical/horizontal scroll into outer workspace containers and iframes).
 * Returns null if the item is already comfortably inside the visible viewport.
 */
export function computeHorizontalScrollTarget(params: {
  containerScrollLeft: number;
  containerWidth: number;
  itemOffsetLeft: number;
  itemWidth: number;
  padding?: number;
}): number | null {
  const { containerScrollLeft, containerWidth, itemOffsetLeft, itemWidth } = params;
  const pad = Math.max(0, params.padding ?? 8);
  if (containerWidth <= 0 || itemWidth <= 0) return null;

  const visibleStart = containerScrollLeft;
  const visibleEnd = containerScrollLeft + containerWidth;
  const itemStart = itemOffsetLeft;
  const itemEnd = itemOffsetLeft + itemWidth;

  if (itemStart >= visibleStart + pad && itemEnd <= visibleEnd - pad) {
    return null;
  }
  if (itemStart < visibleStart + pad) {
    return Math.max(0, Math.round(itemStart - pad));
  }
  return Math.max(0, Math.round(itemEnd - containerWidth + pad));
}

/**
 * Computes a container-scoped vertical scrollTop target so an inner item becomes visible
 * without calling Element.scrollIntoView (preventing unwanted outer viewport/iframe jumps).
 * Returns null when align === 'nearest' and the item is already fully visible.
 */
export function computeVerticalScrollTarget(params: {
  containerScrollTop: number;
  containerHeight: number;
  itemTopRelativeToContainer: number;
  itemHeight: number;
  align?: 'nearest' | 'center';
  padding?: number;
}): number | null {
  const {
    containerScrollTop,
    containerHeight,
    itemTopRelativeToContainer,
    itemHeight,
    align = 'nearest',
  } = params;
  const pad = Math.max(0, params.padding ?? 8);
  if (containerHeight <= 0 || itemHeight <= 0) return null;

  const absoluteItemTop = containerScrollTop + itemTopRelativeToContainer;
  const absoluteItemBottom = absoluteItemTop + itemHeight;

  if (align === 'center') {
    const centered = absoluteItemTop - (containerHeight - itemHeight) / 2;
    return Math.max(0, Math.round(centered));
  }

  const visibleTop = containerScrollTop + pad;
  const visibleBottom = containerScrollTop + containerHeight - pad;

  if (absoluteItemTop >= visibleTop && absoluteItemBottom <= visibleBottom) {
    return null;
  }
  if (absoluteItemTop < visibleTop) {
    return Math.max(0, Math.round(absoluteItemTop - pad));
  }
  return Math.max(0, Math.round(absoluteItemBottom - containerHeight + pad));
}

/**
 * Counts human words in a text block cleanly (ignores empty whitespace).
 */
export function countWords(text: string | null | undefined): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Formats a structured workspace Note (headings, paragraphs, tables, formulas, code)
 * into clean plain text ready for 1-click loading into Essay Grader or clipboard copy.
 */
export function formatNoteAsPlainText(
  note: {
    title?: string;
    blocks?: ReadonlyArray<{ type: string; content?: string; rows?: string[][] }>;
  } | null | undefined,
): string {
  if (!note) return '';
  const parts: string[] = [];
  const title = (note.title || '').trim();
  if (title) parts.push(title);

  for (const block of note.blocks || []) {
    if (block.type === 'table' && Array.isArray(block.rows) && block.rows.length > 0) {
      const tableText = block.rows
        .map((row) => row.map((cell) => cell.trim()).join(' | '))
        .filter((line) => line.replace(/\|/g, '').trim().length > 0)
        .join('\n');
      if (tableText) parts.push(tableText);
      continue;
    }
    const content = (block.content || '').trim();
    if (content) parts.push(content);
  }
  return parts.join('\n\n').trim();
}

/**
 * Converts a generated 1-Page Exam Cheat Sheet into clean, copy-ready Markdown
 * so students can paste it straight into Docs, Notion, or Messages.
 */
export function formatCheatSheetAsMarkdown(sheet: {
  title?: string;
  subtitle?: string;
  keyFormulas?: ReadonlyArray<{ name: string; latex: string; whenToUse: string }>;
  coreDefinitions?: ReadonlyArray<{ term: string; definition: string }>;
  comparisons?: ReadonlyArray<{ topic: string; takeaway: string }>;
  examTraps?: readonly string[];
  quickMemoryChecklist?: readonly string[];
}): string {
  const lines: string[] = [];
  if (sheet.title?.trim()) lines.push(`# ${sheet.title.trim()}`);
  if (sheet.subtitle?.trim()) lines.push(sheet.subtitle.trim());

  const formulas = Array.isArray(sheet.keyFormulas) ? sheet.keyFormulas : [];
  if (formulas.length > 0) {
    lines.push('', '## Must-Know Formulas & Rules');
    for (const f of formulas) {
      lines.push(`- **${f.name}**: $${f.latex}$ — ${f.whenToUse}`);
    }
  }

  const definitions = Array.isArray(sheet.coreDefinitions) ? sheet.coreDefinitions : [];
  if (definitions.length > 0) {
    lines.push('', '## Core Definitions');
    for (const d of definitions) {
      lines.push(`- **${d.term}**: ${d.definition}`);
    }
  }

  const comparisons = Array.isArray(sheet.comparisons) ? sheet.comparisons : [];
  if (comparisons.length > 0) {
    lines.push('', '## Key Comparisons & Mechanisms');
    for (const c of comparisons) {
      lines.push(`- **${c.topic}**: ${c.takeaway}`);
    }
  }

  const traps = Array.isArray(sheet.examTraps) ? sheet.examTraps : [];
  if (traps.length > 0) {
    lines.push('', '## Classic Exam Traps');
    for (const t of traps) {
      lines.push(`- ${t}`);
    }
  }

  const checklist = Array.isArray(sheet.quickMemoryChecklist) ? sheet.quickMemoryChecklist : [];
  if (checklist.length > 0) {
    lines.push('', '## Pre-Exam Self-Check');
    for (const item of checklist) {
      lines.push(`- [ ] ${item}`);
    }
  }

  return lines.join('\n').trim();
}

/**
 * Returns true when the student presses Cmd+Enter (macOS) or Ctrl+Enter (Windows/Linux)
 * inside a textarea to submit immediately without reaching for the mouse.
 */
export function isSubmitShortcut(e: { key: string; metaKey?: boolean; ctrlKey?: boolean }): boolean {
  return e.key === 'Enter' && Boolean(e.metaKey || e.ctrlKey);
}


