import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addTableColumn,
  clampStudioWidth,
  computeHorizontalScrollTarget,
  computeQuizProgress,
  computeVerticalScrollTarget,
  computeWorkspaceLayoutMode,
  countWords,
  cycleListIndex,
  estimateTextareaRows,
  evaluateSessionChecklist,
  filterSlashCommands,
  formatCheatSheetAsMarkdown,
  formatNoteAsPlainText,
  formatTimerClock,
  getDefaultPaneState,
  getStudioWidthBounds,
  getThemeColorScheme,
  isInteractiveClickElement,
  isSubmitShortcut,
  pickNextActiveNoteId,
  pruneActivePulses,
  removeTableRow,
  resolveSavedTheme,
  sanitizeTagInput,
  shouldSkipSplash,
  STUDIO_DEFAULT_WIDTH,
  STUDIO_MAX_WIDTH,
  STUDIO_MIN_WIDTH,
} from './workspaceHelpers';
import {
  computeWeakSpots,
  decodeSharedBundle,
  encodeSharedBundle,
  getSmartDuplicateTitle,
  stripCopySuffix,
} from '../services/workspaceStorage';
import type { Note, QuizAttempt } from '../types/workspace';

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
      usedSummaryOrMapThisSession: false,
      completedQuizOrExamThisSession: false,
      noteCount: 3,
    });
    assert.equal(fresh.completed, 0);
    assert.equal(fresh.total, 4);
    assert.equal(fresh.items[2].id, 'step-summary');
    assert.match(fresh.items[2].subtitle, /Summary or interactive Concept Map/i);

    const active = evaluateSessionChecklist({
      editedOrCreatedNoteThisSession: true,
      usedAiOrResearchThisSession: true,
      usedSummaryOrMapThisSession: false,
      completedQuizOrExamThisSession: true,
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
    assert.equal(getThemeColorScheme('light'), 'only light');
    assert.equal(getThemeColorScheme('dark'), 'dark');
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

  it('getStudioWidthBounds and clampStudioWidth respect min, max, and center-canvas limits', () => {
    // 1440px wide desktop with 240px left sidebar docked -> max = min(720, 1440 - 240 - 420) = 720
    const wideBounds = getStudioWidthBounds({
      viewportWidth: 1440,
      leftSidebarWidth: 240,
      isDrawer: false,
    });
    assert.equal(wideBounds.min, STUDIO_MIN_WIDTH);
    assert.equal(wideBounds.max, STUDIO_MAX_WIDTH);
    assert.equal(
      clampStudioWidth(999, { viewportWidth: 1440, leftSidebarWidth: 240, isDrawer: false }),
      STUDIO_MAX_WIDTH,
    );
    assert.equal(
      clampStudioWidth(180, { viewportWidth: 1440, leftSidebarWidth: 240, isDrawer: false }),
      STUDIO_MIN_WIDTH,
    );
    assert.equal(
      clampStudioWidth(Number.NaN, { viewportWidth: 1440, leftSidebarWidth: 240, isDrawer: false }),
      STUDIO_DEFAULT_WIDTH,
    );

    // 1360px docked with 240px sidebar -> leaves at least 420px center => max 700
    assert.equal(
      clampStudioWidth(720, { viewportWidth: 1360, leftSidebarWidth: 240, isDrawer: false }),
      700,
    );

    // Drawer mode on 390px phone -> caps at floor(390 * 0.92) = 358
    const phoneBounds = getStudioWidthBounds({
      viewportWidth: 390,
      leftSidebarWidth: 0,
      isDrawer: true,
    });
    assert.equal(phoneBounds.max, 358);
    assert.equal(
      clampStudioWidth(600, { viewportWidth: 390, leftSidebarWidth: 0, isDrawer: true }),
      358,
    );
  });

  it('computeHorizontalScrollTarget returns null when visible and computes scoped scrollLeft when clipped', () => {
    assert.equal(
      computeHorizontalScrollTarget({
        containerScrollLeft: 0,
        containerWidth: 400,
        itemOffsetLeft: 20,
        itemWidth: 120,
      }),
      null,
    );
    assert.equal(
      computeHorizontalScrollTarget({
        containerScrollLeft: 0,
        containerWidth: 400,
        itemOffsetLeft: 360,
        itemWidth: 120,
        padding: 8,
      }),
      88,
    );
    assert.equal(
      computeHorizontalScrollTarget({
        containerScrollLeft: 200,
        containerWidth: 400,
        itemOffsetLeft: 100,
        itemWidth: 100,
        padding: 8,
      }),
      92,
    );
    assert.equal(
      computeHorizontalScrollTarget({
        containerScrollLeft: 0,
        containerWidth: 0,
        itemOffsetLeft: 50,
        itemWidth: 80,
      }),
      null,
    );
  });

  it('computeVerticalScrollTarget computes nearest and centered container-only scrollTop safely', () => {
    assert.equal(
      computeVerticalScrollTarget({
        containerScrollTop: 100,
        containerHeight: 400,
        itemTopRelativeToContainer: 120,
        itemHeight: 48,
        align: 'nearest',
      }),
      null,
    );
    assert.equal(
      computeVerticalScrollTarget({
        containerScrollTop: 100,
        containerHeight: 400,
        itemTopRelativeToContainer: 380,
        itemHeight: 60,
        align: 'nearest',
        padding: 8,
      }),
      148,
    );
    assert.equal(
      computeVerticalScrollTarget({
        containerScrollTop: 200,
        containerHeight: 400,
        itemTopRelativeToContainer: -50,
        itemHeight: 40,
        align: 'nearest',
        padding: 8,
      }),
      142,
    );
    assert.equal(
      computeVerticalScrollTarget({
        containerScrollTop: 100,
        containerHeight: 500,
        itemTopRelativeToContainer: 400,
        itemHeight: 100,
        align: 'center',
      }),
      300,
    );
  });

  it('countWords handles empty strings, punctuation, and multi-line whitespace', () => {
    assert.equal(countWords(''), 0);
    assert.equal(countWords('   \n\t  '), 0);
    assert.equal(countWords('Dijkstra relaxes every outgoing edge.'), 5);
    assert.equal(countWords('Line one\n\nLine   two\tthree'), 5);
  });

  it('formatNoteAsPlainText extracts headings, paragraphs, formulas, and tables cleanly', () => {
    assert.equal(formatNoteAsPlainText(null), '');
    const text = formatNoteAsPlainText({
      title: 'Graph Review',
      blocks: [
        { type: 'heading', content: 'Shortest Paths' },
        { type: 'paragraph', content: 'Use a binary min-heap.' },
        { type: 'table', content: '', rows: [['Algo', 'Cost'], ['Dijkstra', 'O(E log V)']] },
        { type: 'paragraph', content: '   ' },
      ],
    });
    assert.match(text, /^Graph Review\n\nShortest Paths/);
    assert.match(text, /Algo \| Cost\nDijkstra \| O\(E log V\)/);
  });

  it('formatCheatSheetAsMarkdown formats formulas, definitions, traps, and checklists', () => {
    const md = formatCheatSheetAsMarkdown({
      title: 'Algorithms Midterm',
      subtitle: 'High-yield summary',
      keyFormulas: [{ name: 'Dijkstra', latex: 'O((V+E)\\log V)', whenToUse: 'Non-negative weights' }],
      coreDefinitions: [{ term: 'DAG', definition: 'Directed Acyclic Graph' }],
      comparisons: [{ topic: 'BFS vs Dijkstra', takeaway: 'Unweighted vs weighted' }],
      examTraps: ['Negative edges break greedy relaxation'],
      quickMemoryChecklist: ['Verify heap invariant'],
    });
    assert.match(md, /# Algorithms Midterm/);
    assert.match(md, /## Must-Know Formulas & Rules/);
    assert.match(md, /\*\*Dijkstra\*\*: \$O\(\(V\+E\)\\log V\)\$/);
    assert.match(md, /- \[ \] Verify heap invariant/);
  });

  it('isSubmitShortcut detects Cmd+Enter and Ctrl+Enter only', () => {
    assert.equal(isSubmitShortcut({ key: 'Enter', metaKey: true }), true);
    assert.equal(isSubmitShortcut({ key: 'Enter', ctrlKey: true }), true);
    assert.equal(isSubmitShortcut({ key: 'Enter' }), false);
    assert.equal(isSubmitShortcut({ key: 'k', metaKey: true }), false);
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

  it('computeWeakSpots ranks subtopics by quiz misses and accuracy and respects subject filter', () => {
    const attempts: QuizAttempt[] = [
      {
        id: 'qa1',
        subjectId: 's1',
        noteId: 'n1',
        scorePercent: 50,
        totalQuestions: 4,
        missedSubtopics: ['Dynamic Programming', 'Graphs'],
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'qa2',
        subjectId: 's1',
        noteId: 'n1',
        scorePercent: 25,
        totalQuestions: 4,
        missedSubtopics: ['Dynamic Programming'],
        createdAt: '2026-01-02T00:00:00.000Z',
      },
      {
        id: 'qa3',
        subjectId: 's2',
        noteId: 'n2',
        scorePercent: 40,
        totalQuestions: 5,
        missedSubtopics: ['Action Potentials'],
        createdAt: '2026-01-02T00:00:00.000Z',
      },
    ];
    const allSpots = computeWeakSpots(null, attempts);
    assert.equal(allSpots[0]?.subtopic, 'Dynamic Programming');
    assert.equal(allSpots[0]?.missedInQuizzes, 2);
    assert.equal(allSpots[0]?.weaknessScore, 76);
    assert.equal(allSpots.length, 3);

    const s2Only = computeWeakSpots('s2', attempts);
    assert.equal(s2Only.length, 1);
    assert.equal(s2Only[0]?.subtopic, 'Action Potentials');
    assert.deepEqual(computeWeakSpots('s1', []), []);
  });

  it('encodeSharedBundle and decodeSharedBundle round-trip notes safely', () => {
    const encoded = encodeSharedBundle(sampleNote);
    const decoded = decodeSharedBundle(encoded);
    assert.ok(decoded);
    assert.equal(decoded.note.title, 'Dijkstra Notes');
    assert.equal(decodeSharedBundle('!!!invalid!!!'), null);
  });
});
