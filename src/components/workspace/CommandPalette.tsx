import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  Calculator,
  ClipboardCheck,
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
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { CenterViewMode, Note, Subject } from '../../types/workspace';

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
  onOpenTrash,
  onOpenShortcuts,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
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
        id: 'view-research',
        label: 'Open Research & Fact-Check (Live Google Search)',
        group: 'Study Tools',
        icon: Globe,
        run: () => onSwitchView('research'),
      },
      {
        id: 'view-solver',
        label: 'Open Step-by-Step Problem & Math Solver',
        group: 'Study Tools',
        icon: Calculator,
        run: () => onSwitchView('problem-solver'),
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
    [onCreateNote, onSwitchView, onToggleTheme, onToggleZen, onOpenTrash, onOpenShortcuts, trashCount, theme],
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

  if (!open) return null;

  const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[6dvh] sm:pt-[12vh] px-3 sm:px-4 bg-slate-950/55"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#111722] border border-slate-200 dark:border-[#222C3E] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-[#222C3E]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
            placeholder="Full-text search inside notes, formulas, or jump to any tool..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="text-[11px] font-mono text-slate-400 px-1.5 py-0.5 border border-slate-200 dark:border-slate-700 rounded shrink-0">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60dvh] overflow-y-auto overscroll-contain p-2 space-y-3">
          {matchedNotes.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Notes {q ? `(${matchedNotes.length} full-text match${matchedNotes.length === 1 ? '' : 'es'})` : ''}
              </div>
              {matchedNotes.map(({ note: n, snippet }) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    onSelectNote(n.id);
                    onSwitchView('editor');
                    onClose();
                  }}
                  className="w-full flex flex-col gap-0.5 px-3 py-2 rounded-xl text-left text-sm text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182030] transition-colors cursor-pointer"
                >
                  <div className="w-full flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2.5 truncate">
                      <BookOpen className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="truncate font-medium">{n.title}</span>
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
              ))}
            </div>
          )}

          {matchedActions.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Workspace &amp; Study Tools
              </div>
              {matchedActions.map((a) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      a.run();
                      onClose();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-sm text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182030] transition-colors cursor-pointer"
                  >
                    <Icon className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
                    <span className="truncate">{a.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {matchedNotes.length === 0 && matchedActions.length === 0 && (
            <div className="py-8 text-center text-sm text-slate-400">
              No matching notes or commands for &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
