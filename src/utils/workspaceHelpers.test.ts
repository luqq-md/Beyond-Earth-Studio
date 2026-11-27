import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addTableColumn,
  computeQuizProgress,
  computeWorkspaceLayoutMode,
  cycleListIndex,
  estimateTextareaRows,
  evaluateSessionChecklist,
  filterSlashCommands,
  formatTimerClock,
  getDefaultPaneState,
  isInteractiveClickElement,
  pickNextActiveNoteId,
  pruneActivePulses,
  removeTableRow,
  resolveSavedTheme,
  sanitizeTagInput,
  shouldSkipSplash,
} from './workspaceHelpers';
import {
  decodeSharedBundle,
  encodeSharedBundle,
  getSmartDuplicateTitle,
  scheduleSM2,
  stripCopySuffix,
} from '../services/workspaceStorage';
import type { Flashcard, Note } from '../types/workspace';

describe('workspaceHelpers', () => {
  it('cycleListIndex wraps forward and backward cleanly', () => {
    assert.equal(cycleListIndex(-1, 1, 5), 1);
    assert.equal(cycleListIndex(0, 1, 5), 1);
    assert.equal(cycleListIndex(4, 1, 5), 0);
    assert.equal(cycleListIndex(0, -1, 5), 4);
    assert.equal(cycleListIndex(2, -1, 5), 1);
    assert.equal(cycleListIndex(0, 1, 0), -1);
  });

  it('filterSlashCommands matches commands with or without leading slash', () => {
    const cmds = [
      { cmd: '/h2', label: 'Heading', hint: 'Section title' },
      { cmd: '/latex', label: 'LaTeX Math Block', hint: 'Rendered formula' },
      { cmd: '/summary', label: 'AI: Insert Summary', hint: '3-bullet recap' },
    ];
    assert.equal(filterSlashCommands(cmds, '').length, 3);
    assert.equal(filterSlashCommands(cmds, '/lat')[0]?.cmd, '/latex');
    assert.equal(filterSlashCommands(cmds, 'formula')[0]?.cmd, '/latex');
    assert.equal(filterSlashCommands(cmds, 'recap')[0]?.cmd, '/summary');
    assert.equal(filterSlashCommands(cmds, 'nonexistent').length, 0);
  });

  it('formatTimerClock safely formats seconds into MM:SS', () => {
    assert.equal(formatTimerClock(1500), '25:00');
    assert.equal(formatTimerClock(65), '01:05');
    assert.equal(formatTimerClock(0), '00:00');
    assert.equal(formatTimerClock(-10), '00:00');
    assert.equal(formatTimerClock(Number.NaN), '00:00');
  });

  it('computeQuizProgress counts only non-empty answers', () => {
    const prog = computeQuizProgress(['q1', 'q2', 'q3', 'q4'], {
      q1: 'BFS',
      q2: '   ',
      q3: 'True',
    });
    assert.deepEqual(prog, { answered: 2, total: 4, percent: 50 });
    assert.deepEqual(computeQuizProgress([], {}), { answered: 0, total: 0, percent: 0 });
  });

  it('evaluateSessionChecklist starts at 0/4 for fresh session and updates accurately', () => {
    const fresh = evaluateSessionChecklist({
      editedOrCreatedNoteThisSession: false,
      usedAiOrResearchThisSession: false,
      reviewedFlashcardThisSession: false,
      completedQuizOrExamThisSession: false,
      dueCardsCount: 4,
      noteCount: 3,
    });
    assert.equal(fresh.completed, 0);
    assert.equal(fresh.total, 4);
    assert.match(fresh.items[2].subtitle, /4 flashcards due/);

    const active = evaluateSessionChecklist({
      editedOrCreatedNoteThisSession: true,
      usedAiOrResearchThisSession: true,
      reviewedFlashcardThisSession: false,
      completedQuizOrExamThisSession: true,
      dueCardsCount: 0,
      noteCount: 4,
    });
    assert.equal(active.completed, 3);
    assert.equal(active.items[0].done, true);
    assert.equal(active.items[2].done, false);
  });

  it('estimateTextareaRows accounts for newlines and long wrapped lines', () => {
    assert.equal(estimateTextareaRows('', 72, 2), 2);
    assert.equal(estimateTextareaRows('a\nb\nc\nd', 72, 2), 4);
    assert.equal(estimateTextareaRows('x'.repeat(150), 72, 2), 3);
    assert.equal(estimateTextareaRows('a\n'.repeat(40), 72, 2, 12), 12);
  });

  it('pickNextActiveNoteId prefers another note in the same subject before falling back', () => {
    const notes = [
      { id: 'n1', subjectId: 'math' },
      { id: 'n2', subjectId: 'cs' },
      { id: 'n3', subjectId: 'cs' },
    ];
    assert.equal(pickNextActiveNoteId(notes, 'n2', 'cs'), 'n3');
    assert.equal(pickNextActiveNoteId(notes, 'n1', 'math'), 'n2');
    assert.equal(pickNextActiveNoteId([{ id: 'only', subjectId: 'cs' }], 'only', 'cs'), '');
  });

  it('sanitizeTagInput normalizes hashes, spaces, symbols, and length cleanly', () => {
    assert.equal(sanitizeTagInput('  ##Midterm Exam! '), 'midterm-exam');
    assert.equal(sanitizeTagInput('###'), '');
    assert.equal(sanitizeTagInput('a'.repeat(40)).length, 24);
  });

  it('addTableColumn and removeTableRow respect table invariants', () => {
    const base = [
      ['A', 'B'],
      ['1', '2'],
      ['3', '4'],
    ];
    const expanded = addTableColumn(base, 3);
    assert.deepEqual(expanded[0], ['A', 'B', 'Column 3']);
    assert.deepEqual(expanded[1], ['1', '2', '']);
    // Respects maxCols cap
    const capped = addTableColumn(expanded, 3);
    assert.equal(capped[0].length, 3);
    // Removes body row cleanly, never removes header or last body row
    const trimmed = removeTableRow(base, 1);
    assert.equal(trimmed.length, 2);
    assert.deepEqual(trimmed[1], ['3', '4']);
    assert.equal(removeTableRow(trimmed, 1).length, 2);
    assert.equal(removeTableRow(base, 0).length, 3);
  });

  it('shouldSkipSplash detects autostart and skipSplash query params accurately', () => {
    assert.equal(shouldSkipSplash(''), false);
    assert.equal(shouldSkipSplash('?foo=bar'), false);
    assert.equal(shouldSkipSplash('?autostart=1'), true);
    assert.equal(shouldSkipSplash('?tab=notes&autostart=true'), true);
    assert.equal(shouldSkipSplash('?skipSplash=1'), true);
    assert.equal(shouldSkipSplash('?autostart=0'), false);
  });

  it('resolveSavedTheme reads persisted theme safely and falls back to system preference', () => {
    assert.equal(resolveSavedTheme(JSON.stringify({ profile: { theme: 'dark' } }), false), 'dark');
    assert.equal(resolveSavedTheme(JSON.stringify({ profile: { theme: 'light' } }), true), 'light');
    assert.equal(resolveSavedTheme(JSON.stringify({ theme: 'dark' }), false), 'dark');
    assert.equal(resolveSavedTheme(JSON.stringify({ theme: 'light' }), true), 'light');
    assert.equal(resolveSavedTheme('not-json', true), 'dark');
    assert.equal(resolveSavedTheme(null, false), 'light');
    assert.equal(resolveSavedTheme(JSON.stringify({ profile: { theme: 'invalid' } }), true), 'dark');
  });

  it('isInteractiveClickElement detects enabled controls and ignores disabled or text inputs', () => {
    assert.equal(isInteractiveClickElement({ tagName: 'BUTTON' }), true);
    assert.equal(isInteractiveClickElement({ tagName: 'BUTTON', disabled: true }), false);
    assert.equal(isInteractiveClickElement({ tagName: 'a' }), true);
    assert.equal(isInteractiveClickElement({ tagName: 'DIV', role: 'tab' }), true);
    assert.equal(isInteractiveClickElement({ tagName: 'DIV', role: 'button', ariaDisabled: 'true' }), false);
    assert.equal(isInteractiveClickElement({ tagName: 'INPUT', inputType: 'checkbox' }), true);
    assert.equal(isInteractiveClickElement({ tagName: 'INPUT', inputType: 'text' }), false);
    assert.equal(isInteractiveClickElement({ tagName: 'DIV' }), false);
  });

  it('pruneActivePulses drops expired pulses and enforces concurrency cap', () => {
    const pulses = [
      { id: 1, createdAt: 100 },
      { id: 2, createdAt: 500 },
      { id: 3, createdAt: 550 },
      { id: 4, createdAt: 600 },
      { id: 5, createdAt: 650 },
    ];
    const pruned = pruneActivePulses(pulses, 700, 300, 3);
    assert.deepEqual(
      pruned.map((p) => p.id),
      [3, 4, 5],
    );
  });

  it('computeWorkspaceLayoutMode and getDefaultPaneState map phone, tablet, laptop, and monitor cleanly', () => {
    assert.equal(computeWorkspaceLayoutMode(390), 'compact');
    assert.equal(computeWorkspaceLayoutMode(768), 'compact');
    assert.equal(computeWorkspaceLayoutMode(1023), 'compact');
    assert.equal(computeWorkspaceLayoutMode(1024), 'medium');
    assert.equal(computeWorkspaceLayoutMode(1280), 'medium');
    assert.equal(computeWorkspaceLayoutMode(1359), 'medium');
    assert.equal(computeWorkspaceLayoutMode(1360), 'wide');
    assert.equal(computeWorkspaceLayoutMode(1440), 'wide');
    assert.equal(computeWorkspaceLayoutMode(1920), 'wide');
    assert.equal(computeWorkspaceLayoutMode(Number.NaN), 'wide');

    assert.deepEqual(getDefaultPaneState('compact'), {
      leftOpen: false,
      rightOpen: false,
      leftDocked: false,
      rightDocked: false,
    });
    assert.deepEqual(getDefaultPaneState('medium'), {
      leftOpen: true,
      rightOpen: false,
      leftDocked: true,
      rightDocked: false,
    });
    assert.deepEqual(getDefaultPaneState('wide'), {
      leftOpen: true,
      rightOpen: true,
      leftDocked: true,
      rightDocked: true,
    });
  });
});

describe('workspaceStorage pure helpers', () => {
  const sampleNote: Note = {
    id: 'n1',
    subjectId: 's1',
    folder: 'Unit 1',
    title: 'Dijkstra Notes',
    tags: ['graphs'],
    isFavorite: false,
    blocks: [{ id: 'b1', type: 'paragraph', content: 'Shortest paths.' }],
    splitSource: null,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('stripCopySuffix and getSmartDuplicateTitle avoid stacked (Copy) suffixes', () => {
    assert.equal(stripCopySuffix('Lecture 1 (Copy) (Copy 2)'), 'Lecture 1');
    const first = getSmartDuplicateTitle('Dijkstra Notes', [sampleNote]);
    assert.equal(first, 'Dijkstra Notes (Copy)');
    const second = getSmartDuplicateTitle('Dijkstra Notes (Copy)', [
      sampleNote,
      { ...sampleNote, id: 'n2', title: 'Dijkstra Notes (Copy)' },
    ]);
    assert.equal(second, 'Dijkstra Notes (Copy 2)');
  });

  it('scheduleSM2 updates repetitions, intervals, and lapses correctly', () => {
    const baseCard: Flashcard = {
      id: 'fc1',
      subjectId: 's1',
      noteId: 'n1',
      cardType: 'basic',
      front: 'Q',
      back: 'A',
      subtopic: 'Graphs',
      easeFactor: 2.5,
      intervalDays: 1,
      repetitions: 0,
      lapses: 0,
      nextReviewAt: '2026-01-01',
    };
    const good1 = scheduleSM2(baseCard, 'good');
    assert.equal(good1.repetitions, 1);
    assert.equal(good1.intervalDays, 1);
    assert.equal(good1.lapses, 0);

    const good2 = scheduleSM2(good1, 'good');
    assert.equal(good2.repetitions, 2);
    assert.equal(good2.intervalDays, 6);

    const lapsed = scheduleSM2(good2, 'again');
    assert.equal(lapsed.repetitions, 0);
    assert.equal(lapsed.intervalDays, 1);
    assert.equal(lapsed.lapses, 1);
  });

  it('encodeSharedBundle and decodeSharedBundle round-trip notes safely', () => {
    const encoded = encodeSharedBundle(sampleNote, []);
    const decoded = decodeSharedBundle(encoded);
    assert.ok(decoded);
    assert.equal(decoded.note.title, 'Dijkstra Notes');
    assert.equal(decodeSharedBundle('!!!invalid!!!'), null);
  });
});
