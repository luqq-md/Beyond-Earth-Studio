import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  Brain,
  Calculator,
  Camera,
  ClipboardCheck,
  CornerDownLeft,
  Download,
  FilePlus2,
  FileSpreadsheet,
  Globe,
  GraduationCap,
  Keyboard,
  Library,
  Moon,
  Search,
  Sparkles,
  Sun,
  Target,
  Timer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { CenterViewMode, Note, Subject } from '../../types/workspace';
import { computeVerticalScrollTarget, cycleListIndex } from '../../utils/workspaceHelpers';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  notes: Note[];
  subjects: Subject[];
  theme: 'light' | 'dark';
  trashCount?: number;
  onSelectNote: (noteId: string) => void;
  onCreateNote: () => void;
  onSwitchView: (view: CenterViewMode) => void;
  onToggleTheme: () => void;
  onToggleZen: () => void;
  onOpenFocus?: () => void;
  onOpenCapture?: () => void;
  onOpenExport?: () => void;
  onOpenTrash?: () => void;
  onOpenShortcuts?: () => void;
}

function getBlockMatchSnippet(note: Note, q: string): string | null {
  if (!q) return null;
  for (const b of note.blocks) {
    const hay = b.rows
      ? `${b.content} ${b.rows.flat().join(' ')}`
      : b.content || '';
    const idx = hay.toLowerCase().indexOf(q);
    if (idx !== -1) {
      const start = Math.max(0, idx - 32);
      const end = Math.min(hay.length, idx + q.length + 52);
      const prefix = start > 0 ? '…' : '';
      const suffix = end < hay.length ? '…' : '';
      return `${prefix}${hay.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
    }
  }
  return null;
}

export function CommandPalette({
  open,
  onClose,
  notes,
  subjects,
  theme,
  trashCount = 0,
  onSelectNote,
  onCreateNote,
  onSwitchView,
  onToggleTheme,
  onToggleZen,
  onOpenFocus,
  onOpenCapture,
  onOpenExport,
  onOpenTrash,
  onOpenShortcuts,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const resultsListRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    const tid = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 20);
    return () => window.clearTimeout(tid);
  }, [open]);

  const actions = useMemo(
    () => [
      {
        id: 'new-note',
        label: 'Create New Note',
        group: 'Actions',
        icon: FilePlus2,
        run: () => onCreateNote(),
      },
      {
        id: 'view-solver',
        label: 'Open Step-by-Step Problem & Math Solver',
        group: 'Study Tools',
        icon: Calculator,
        run: () => onSwitchView('problem-solver'),
      },
      {
        id: 'view-research',
        label: 'Open Research & Fact-Check (Live Web Search)',
        group: 'Study Tools',
        icon: Globe,
        run: () => onSwitchView('research'),
      },
      {
        id: 'view-weak',
        label: 'Open Personalized Study Planner & Exam Schedule',
        group: 'Study Tools',
        icon: Target,
        run: () => onSwitchView('weak-spots'),
      },
      {
        id: 'view-cheat-sheet',
        label: 'Open One-Page Exam Cheat Sheet Generator',
        group: 'Study Tools',
        icon: FileSpreadsheet,
        run: () => onSwitchView('cheat-sheet'),
      },
      {
        id: 'view-feynman',
        label: 'Open Teach to Learn (Explain It Back)',
        group: 'Study Tools',
        icon: Brain,
        run: () => onSwitchView('feynman'),
      },
      {
        id: 'view-exam',
        label: 'Open Timed Mock Exam & AI Grader',
        group: 'Study Tools',
        icon: GraduationCap,
        run: () => onSwitchView('exam-simulator'),
      },
      {
        id: 'view-vault',
        label: 'Open Formula & Definition Vault',
        group: 'Study Tools',
        icon: Library,
        run: () => onSwitchView('vault'),
      },
      {
        id: 'view-rubric',
        label: 'Open Essay Grader & Citation Formatter',
        group: 'Study Tools',
        icon: ClipboardCheck,
        run: () => onSwitchView('rubric-checker'),
      },
      {
        id: 'view-analytics',
        label: 'Open My Progress, Streak & Heatmap',
        group: 'Study Tools',
        icon: TrendingUp,
        run: () => onSwitchView('analytics'),
      },
      ...(onOpenFocus
        ? [
            {
              id: 'open-focus',
              label: 'Open Focus Timer & Study Environment',
              group: 'Actions',
              icon: Timer,
              run: () => onOpenFocus(),
            },
          ]
        : []),
      ...(onOpenCapture
        ? [
            {
              id: 'open-capture',
              label: 'Scan Photo, Record Lecture, or Import Markdown',
              group: 'Actions',
              icon: Camera,
              run: () => onOpenCapture(),
            },
          ]
        : []),
      ...(onOpenExport
        ? [
            {
              id: 'open-export',
              label: 'Export or Share Current Note',
              group: 'Actions',
              icon: Download,
              run: () => onOpenExport(),
            },
          ]
        : []),
      ...(onOpenTrash
        ? [
            {
              id: 'open-trash',
              label: `Open Trash Bin (${trashCount} deleted)`,
              group: 'Actions',
              icon: Trash2,
              run: () => onOpenTrash(),
            },
          ]
        : []),
      ...(onOpenShortcuts
        ? [
            {
              id: 'open-shortcuts',
              label: 'View Keyboard Shortcuts Guide (?)',
              group: 'Actions',
              icon: Keyboard,
              run: () => onOpenShortcuts(),
            },
          ]
        : []),
      {
        id: 'toggle-zen',
        label: 'Toggle Distraction-Free Zen Mode',
        group: 'Actions',
        icon: Sparkles,
        run: () => onToggleZen(),
      },
      {
        id: 'toggle-theme',
        label: `Switch to ${theme === 'dark' ? 'Alpine Daylight (Light)' : 'Obsidian Studio (Dark)'}`,
        group: 'Actions',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => onToggleTheme(),
      },
    ],
    [
      onCreateNote,
      onSwitchView,
      onToggleTheme,
      onToggleZen,
      onOpenFocus,
      onOpenCapture,
      onOpenExport,
      onOpenTrash,
      onOpenShortcuts,
      trashCount,
      theme,
    ],
  );

  const q = query.trim().toLowerCase();
  const matchedNotes = useMemo(() => {
    const out: Array<{ note: Note; snippet: string | null }> = [];
    for (const n of notes) {
      if (!q) {
        out.push({ note: n, snippet: null });
        continue;
      }
      const metaMatch =
        n.title.toLowerCase().includes(q) ||
        n.folder.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q));
      const snippet = getBlockMatchSnippet(n, q);
      if (metaMatch || snippet) {
        out.push({ note: n, snippet });
      }
    }
    return out;
  }, [notes, q]);

  const matchedActions = useMemo(
    () => actions.filter((a) => !q || a.label.toLowerCase().includes(q)),
    [actions, q],
  );

  const flatRunners = useMemo(
    () => [
      ...matchedNotes.map(({ note: n }) => () => {
        onSelectNote(n.id);
        onSwitchView('editor');
        onClose();
      }),
      ...matchedActions.map((a) => () => {
        a.run();
        onClose();
      }),
    ],
    [matchedNotes, matchedActions, onSelectNote, onSwitchView, onClose],
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [q, open]);

  useEffect(() => {
    if (!open) return;
    const container = resultsListRef.current;
    const el = itemRefs.current[selectedIndex];
    if (!container || !el) return;
    const containerRect = container.getBoundingClientRect();
    const itemRect = el.getBoundingClientRect();
    const targetTop = computeVerticalScrollTarget({
      containerScrollTop: container.scrollTop,
      containerHeight: container.clientHeight,
      itemTopRelativeToContainer: itemRect.top - containerRect.top,
      itemHeight: itemRect.height,
      align: 'nearest',
      padding: 6,
    });
    if (targetTop !== null) {
      container.scrollTop = targetTop;
    }
  }, [selectedIndex, open]);

  if (!open) return null;

  const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => cycleListIndex(prev, 1, flatRunners.length));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => cycleListIndex(prev, -1, flatRunners.length));
      return;
    }
    if (e.key === 'Enter' && flatRunners[selectedIndex]) {
      e.preventDefault();
      flatRunners[selectedIndex]();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[6dvh] sm:pt-[12vh] px-3 sm:px-4 bg-slate-950/55"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: -6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#111722] border border-slate-200 dark:border-[#222C3E] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-[#222C3E]">
          <Search className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search notes, formulas, or jump to any study tool..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="text-[11px] font-mono text-slate-400 px-1.5 py-0.5 border border-slate-200 dark:border-slate-700 rounded shrink-0">
            ESC
          </kbd>
        </div>

        <div
          ref={resultsListRef}
          className="max-h-[56dvh] overflow-y-auto overscroll-contain p-2 space-y-3"
        >
          {matchedNotes.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Notes {q ? `(${matchedNotes.length} match${matchedNotes.length === 1 ? '' : 'es'})` : ''}
              </div>
              {matchedNotes.map(({ note: n, snippet }, idx) => {
                const isSelected = selectedIndex === idx;
                return (
                  <button
                    key={n.id}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => flatRunners[idx]?.()}
                    className={`w-full flex flex-col gap-0.5 px-3 py-2 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EEF6EA] dark:bg-[#152518] text-slate-950 dark:text-white'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182030]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2.5 truncate">
                        <BookOpen
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-[#3F9E14] dark:text-[#80FF3B]' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate font-medium">{n.title.trim() || 'Untitled'}</span>
                      </span>
                      <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                        {subjectMap.get(n.subjectId) || n.folder}
                      </span>
                    </div>
                    {snippet && (
                      <span className="pl-6.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {snippet}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {matchedActions.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Workspace &amp; Study Tools
              </div>
              {matchedActions.map((a, aIdx) => {
                const flatIdx = matchedNotes.length + aIdx;
                const isSelected = selectedIndex === flatIdx;
                const Icon = a.icon;
                return (
                  <button
                    key={a.id}
                    ref={(el) => {
                      itemRefs.current[flatIdx] = el;
                    }}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(flatIdx)}
                    onClick={() => flatRunners[flatIdx]?.()}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EEF6EA] dark:bg-[#152518] text-slate-950 dark:text-white font-medium'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182030]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
                      <span className="truncate">{a.label}</span>
                    </span>
                    {isSelected && (
                      <CornerDownLeft className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {flatRunners.length === 0 && (
            <div className="py-8 text-center text-sm text-slate-400">
              No matching notes or commands for &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 dark:border-[#1E2738] bg-[#F8FAFC] dark:bg-[#0C121C] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="font-mono px-1 py-0.2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A26]">
                ↑↓
              </kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="font-mono px-1 py-0.2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A26]">
                ↵
              </kbd>
              Open
            </span>
          </div>
          <span>{flatRunners.length} results</span>
        </div>
      </motion.div>
    </div>
  );
}
