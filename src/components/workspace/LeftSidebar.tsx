import { memo, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Brain,
  Calculator,
  CalendarClock,
  Check,
  ChevronRight,
  ClipboardCheck,
  Copy,
  FilePlus2,
  FileSpreadsheet,
  FolderOpen,
  Globe,
  GraduationCap,
  Layers,
  Library,
  Link2,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Search,
  Settings,
  Star,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { haptics } from '../../services/haptics';
import type { CenterViewMode, Note, Subject } from '../../types/workspace';
import { PWAInstallButton } from '../PWAInstallButton';

interface LeftSidebarProps {
  subjects: Subject[];
  notes: Note[];
  activeSubjectId: string;
  activeNoteId: string;
  activeView: CenterViewMode;
  weakSpotCount: number;
  streakDays: number;
  xp: number;
  trashCount: number;
  isDrawer?: boolean;
  onCloseDrawer?: () => void;
  onSelectNote: (noteId: string) => void;
  onSelectSubject: (subjectId: string) => void;
  onCreateNote: (subjectId?: string) => void;
  onDuplicateNote: (noteId: string) => void;
  onRenameNote: (noteId: string, newTitle: string) => void;
  onDeleteNote: (noteId: string) => void;
  onCreateSubject: (name: string, examDate: string, examTitle: string) => void;
  onRenameSubject: (subjectId: string, newName: string) => void;
  onDeleteSubject: (subjectId: string) => void;
  onSwitchView: (view: CenterViewMode) => void;
  onOpenCommandPalette: () => void;
  onOpenImportModal: () => void;
  onOpenShareImport: () => void;
  onOpenStarterPacks: () => void;
  onOpenTrash: () => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
  onOpenAccountSettings?: () => void;
  onBackToHero: () => void;
}

function daysUntil(dateStr: string): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

export const LeftSidebar = memo(function LeftSidebar({
  subjects,
  notes,
  activeSubjectId,
  activeNoteId,
  activeView,
  weakSpotCount,
  streakDays,
  xp,
  trashCount,
  isDrawer = false,
  onCloseDrawer,
  onSelectNote,
  onSelectSubject,
  onCreateNote,
  onDuplicateNote,
  onRenameNote,
  onDeleteNote,
  onCreateSubject,
  onRenameSubject,
  onDeleteSubject,
  onSwitchView,
  onOpenCommandPalette,
  onOpenImportModal,
  onOpenShareImport,
  onOpenStarterPacks,
  onOpenTrash,
  onOpenAuth,
  onOpenAccountSettings,
  onBackToHero,
}: LeftSidebarProps) {
  const { user, loading: authLoading, signOutUser } = useAuth();
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(subjects.map((s) => [s.id, true])),
  );
  const [filterMode, setFilterMode] = useState<'all' | 'favorites'>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [addingSubject, setAddingSubject] = useState(false);
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjExam, setNewSubjExam] = useState('');

  // Inline rename & two-step confirm delete state (zero browser prompt/confirm popups)
  const [editingItem, setEditingItem] = useState<{
    kind: 'subject' | 'note';
    id: string;
    value: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'subject' | 'note';
    id: string;
  } | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => n.tags.forEach((t) => set.add(t)));
    return Array.from(set).slice(0, 8);
  }, [notes]);

  const upcomingExams = useMemo(() => {
    return subjects
      .map((s) => ({ subject: s, days: daysUntil(s.examDate) }))
      .filter((x): x is { subject: Subject; days: number } => x.days !== null)
      .sort((a, b) => a.days - b.days);
  }, [subjects]);

  const toggleSubject = (id: string) => {
    setExpandedSubjects((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjName.trim()) return;
    const fallbackDate = new Date(Date.now() + 86400000 * 14).toISOString().slice(0, 10);
    onCreateSubject(newSubjName.trim(), newSubjExam || fallbackDate, `${newSubjName.trim()} Exam`);
    setNewSubjName('');
    setNewSubjExam('');
    setAddingSubject(false);
  };

  const commitRename = () => {
    if (!editingItem) return;
    const trimmed = editingItem.value.trim();
    if (trimmed) {
      if (editingItem.kind === 'subject') {
        onRenameSubject(editingItem.id, trimmed);
      } else {
        onRenameNote(editingItem.id, trimmed);
      }
    }
    setEditingItem(null);
  };

  const masteryGroups: Array<{
    title: string;
    items: Array<{
      id: CenterViewMode;
      label: string;
      hint: string;
      icon: typeof Brain;
      meta?: string;
    }>;
  }> = [
    {
      title: 'Write & Solve',
      items: [
        { id: 'editor', label: 'My Notes', hint: 'Write notes, math, tables & split PDFs', icon: BookOpen },
        { id: 'problem-solver', label: 'Problem Solver', hint: 'Step-by-step math, science & code hints', icon: Calculator },
        { id: 'research', label: 'Research & Fact-Check', hint: 'Verify claims with live web sources', icon: Globe },
      ],
    },
    {
      title: 'Memorize & Test',
      items: [
        { id: 'feynman', label: 'Teach to Learn', hint: 'Explain in plain words to find gaps', icon: Brain },
        { id: 'exam-simulator', label: 'Mock Exam', hint: 'Timed test with partial-credit grading', icon: GraduationCap },
        { id: 'cheat-sheet', label: '1-Page Cheat Sheet', hint: 'Printable high-yield exam cram sheet', icon: FileSpreadsheet },
      ],
    },
    {
      title: 'Plan & Track',
      items: [
        {
          id: 'weak-spots',
          label: 'Study Planner',
          hint: 'Adaptive daily countdown & weak spots',
          icon: Target,
          meta: weakSpotCount > 0 ? `${weakSpotCount} focus` : undefined,
        },
        { id: 'vault', label: 'Formula Vault', hint: 'Auto-collected equations, code & dates', icon: Library },
        { id: 'rubric-checker', label: 'Essay Grader', hint: 'Check drafts against teacher rubrics', icon: ClipboardCheck },
        { id: 'analytics', label: 'My Progress', hint: 'Streak, mastery rings & study heatmap', icon: TrendingUp, meta: `${xp} XP` },
      ],
    },
  ];

  return (
    <aside
      className={`no-print w-[240px] max-w-[84vw] shrink-0 h-full flex flex-col border-r border-[#DCE3EC] dark:border-[#1E2738] select-none overflow-clip ${
        isDrawer
          ? 'bg-[var(--be-env-drawer)]'
          : 'bg-[var(--be-env-sidebar)]'
      }`}
    >
      {/* Compact Drawer Header (Mobile/Tablet only — Desktop already has Home/Back in TopBar) */}
      {isDrawer && (
        <div className="px-3 h-11 shrink-0 flex items-center justify-between border-b border-[#DCE3EC] dark:border-[#1E2738]">
          <button
            type="button"
            onClick={onBackToHero}
            title="Return to Home Page"
            className="inline-flex items-center gap-2 text-left cursor-pointer"
          >
            <span className="w-6 h-6 rounded-md bg-zinc-900 dark:bg-[#80FF3B] text-[#80FF3B] dark:text-zinc-950 flex items-center justify-center font-bold text-[11px] shrink-0">
              BE
            </span>
            <span className="text-[13px] font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              Beyond Earth
            </span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onBackToHero}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer"
              title="Back to Home Page"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Home</span>
            </button>
            {onCloseDrawer && (
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label="Close sidebar"
                className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Primary Quick Actions: Jump + New Note / Scan */}
      <div className="p-2.5 space-y-1.5 border-b border-[#DCE3EC] dark:border-[#1E2738]">
        <button
          type="button"
          onClick={() => {
            onOpenCommandPalette();
            onCloseDrawer?.();
          }}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#222C3E] text-xs text-slate-500 dark:text-slate-400 hover:border-[#3F9E14]/60 dark:hover:border-[#80FF3B]/50 hover:text-slate-800 dark:hover:text-slate-200 transition-all shadow-2xs cursor-pointer"
        >
          <span className="flex items-center gap-1.5 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>Quick jump...</span>
          </span>
          <kbd className="font-mono text-[10px] text-slate-400">⌘K</kbd>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              haptics.action();
              onCreateNote(activeSubjectId);
              onCloseDrawer?.();
            }}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] dark:hover:bg-[#96ff5d] text-white dark:text-zinc-950 text-[11px] font-semibold transition-all duration-150 active:scale-[0.97] shadow-2xs cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5 shrink-0" />
            <span>New Note</span>
          </button>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenImportModal();
              onCloseDrawer?.();
            }}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#222C3E] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-[#1B2536] text-[11px] font-medium transition-all duration-150 active:scale-[0.97] shadow-2xs cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>Scan / Audio</span>
          </button>
        </div>
      </div>

      {/* Scrollable Tree & Hubs */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-2 py-2 space-y-2.5">
        {/* Grouped Study Tools Navigation */}
        <div className="space-y-2">
          {masteryGroups.map((group, gIdx) => (
            <div key={group.title} className="space-y-0.5">
              <div className="px-2 pb-0.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                <span>{group.title}</span>
                {gIdx === 0 && (
                  <span className="font-mono-tabular normal-case tracking-normal text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {streakDays}d streak
                  </span>
                )}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.hint}
                    onClick={() => {
                      onSwitchView(item.id);
                      onCloseDrawer?.();
                    }}
                    className={`relative w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs transition-colors duration-150 cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
                      active
                        ? 'text-slate-950 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-[#141C29] hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={isDrawer ? 'sidebar-active-tool-drawer' : 'sidebar-active-tool-desktop'}
                        transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                        className="absolute inset-0 rounded-lg bg-white dark:bg-[#182233] border border-[#DCE3EC] dark:border-[#263348] shadow-2xs"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2 truncate">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                          active ? 'text-[#3F9E14] dark:text-[#80FF3B]' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.meta && (
                      <span className="relative z-10 font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                        {item.meta}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Compact Exam Countdown Tracker */}
        {upcomingExams.length > 0 && (
          <div className="px-1 space-y-1">
            <div className="px-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="w-3 h-3" />
                <span>Exam Countdown</span>
              </span>
            </div>
            <div className="space-y-1">
              {upcomingExams.slice(0, 2).map(({ subject, days }) => (
                <button
                  key={subject.id}
                  type="button"
                  title={`${subject.examTitle} (${subject.name} · ${subject.examDate})`}
                  onClick={() => {
                    onSelectSubject(subject.id);
                    onSwitchView('weak-spots');
                    onCloseDrawer?.();
                  }}
                  className="w-full text-left px-2 py-1.5 rounded-lg bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] hover:border-[#3F9E14]/60 dark:hover:border-[#80FF3B]/50 active:scale-[0.99] transition-all shadow-2xs cursor-pointer flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
                >
                  <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 truncate">
                    {subject.examTitle}
                  </span>
                  <span
                    className={`font-mono-tabular text-[11px] font-semibold shrink-0 ${
                      days <= 7
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-[#3F9E14] dark:text-[#80FF3B]'
                    }`}
                  >
                    {days >= 0 ? `${days}d` : 'Past'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Subjects & Folders Tree with Inline Rename & Delete */}
        <div className="space-y-1">
          <div className="px-2 flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Subjects &amp; Notes
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onOpenStarterPacks();
                  onCloseDrawer?.();
                }}
                title="Load Subject Starter Pack"
                aria-label="Load Subject Starter Pack"
                className="p-1 rounded text-slate-400 hover:text-[#3F9E14] dark:hover:text-[#80FF3B] hover:bg-white dark:hover:bg-[#182233] cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onOpenShareImport}
                title="Open shared study-group link"
                aria-label="Open shared study-group link"
                className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#182233] cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setFilterMode((m) => (m === 'all' ? 'favorites' : 'all'))}
                title="Filter favorites"
                aria-label="Filter favorite notes"
                className={`p-1 rounded hover:bg-white dark:hover:bg-[#182233] cursor-pointer ${
                  filterMode === 'favorites'
                    ? 'text-amber-500'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Star className="w-3.5 h-3.5" fill={filterMode === 'favorites' ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.soft();
                  setAddingSubject((v) => !v);
                }}
                title="Add new subject"
                aria-label="Add new subject"
                className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#182233] active:scale-90 transition-all cursor-pointer"
              >
                <Plus
                  className={`w-3.5 h-3.5 transition-transform duration-180 ${
                    addingSubject ? 'rotate-45 text-[#3F9E14] dark:text-[#80FF3B]' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {addingSubject && (
              <motion.form
                key="add-subject-form"
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                onSubmit={handleAddSubject}
                className="mx-1 p-2 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#222C3E] space-y-1.5 shadow-xs"
              >
                <input
                  autoFocus
                  value={newSubjName}
                  onChange={(e) => setNewSubjName(e.target.value)}
                  placeholder="Subject name..."
                  className="w-full px-2 py-1 text-xs rounded border border-[#DCE3EC] dark:border-[#283449] bg-transparent text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
                  required
                />
                <input
                  type="date"
                  value={newSubjExam}
                  onChange={(e) => setNewSubjExam(e.target.value)}
                  className="w-full px-2 py-1 text-xs rounded border border-[#DCE3EC] dark:border-[#283449] bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAddingSubject(false)}
                    className="px-2 py-0.5 text-[11px] text-slate-500 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 active:scale-95 transition-transform cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {subjects.map((subject) => {
            const isOpen = expandedSubjects[subject.id] ?? true;
            const subjectNotes = notes.filter((n) => {
              if (n.subjectId !== subject.id) return false;
              if (filterMode === 'favorites' && !n.isFavorite) return false;
              if (selectedTag && !n.tags.includes(selectedTag)) return false;
              return true;
            });
            const isEditingSubject =
              editingItem?.kind === 'subject' && editingItem.id === subject.id;
            const isDeletingSubject =
              confirmDelete?.kind === 'subject' && confirmDelete.id === subject.id;

            return (
              <motion.div
                key={subject.id}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -6 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-0.5"
              >
                <div className="flex items-center justify-between gap-1 group px-1.5 py-1 rounded-lg hover:bg-white/60 dark:hover:bg-[#141C29]">
                  {isEditingSubject ? (
                    <form
                      className="flex-1 flex items-center gap-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename();
                      }}
                    >
                      <input
                        autoFocus
                        value={editingItem.value}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, value: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingItem(null);
                        }}
                        className="w-full px-1.5 py-0.5 text-xs rounded bg-white dark:bg-[#0D131D] border border-[#3F9E14] text-slate-900 dark:text-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Save subject name"
                        className="p-0.5 text-[#3F9E14] dark:text-[#80FF3B] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : isDeletingSubject ? (
                    <div className="flex-1 flex items-center justify-between gap-1 text-[11px] bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 rounded">
                      <span className="text-red-700 dark:text-red-300 truncate">
                        Delete subject?
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSubject(subject.id);
                            setConfirmDelete(null);
                          }}
                          className="px-1.5 py-0.5 rounded bg-red-600 text-white font-semibold cursor-pointer"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(null)}
                          className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-1 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => {
                            haptics.soft();
                            toggleSubject(subject.id);
                          }}
                          aria-expanded={isOpen}
                          aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${subject.name}`}
                          className="p-0.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer shrink-0"
                        >
                          <ChevronRight
                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                              isOpen ? 'rotate-90' : ''
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            haptics.soft();
                            setExpandedSubjects((prev) => ({ ...prev, [subject.id]: true }));
                            onSelectSubject(subject.id);
                          }}
                          className={`flex items-center gap-1.5 text-xs truncate cursor-pointer flex-1 text-left ${
                            subject.id === activeSubjectId
                              ? 'font-semibold text-slate-950 dark:text-white'
                              : 'font-medium text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: subject.color }}
                          />
                          <span className="truncate">{subject.name}</span>
                        </button>
                      </div>
                      <div
                        className={`${
                          isDrawer
                            ? 'opacity-80'
                            : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                        } flex items-center gap-0.5 transition-opacity shrink-0`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setEditingItem({ kind: 'subject', id: subject.id, value: subject.name })
                          }
                          title="Rename subject"
                          className="p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onCreateNote(subject.id)}
                          title={`Add note in ${subject.name}`}
                          className="p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        {subjects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: 'subject', id: subject.id })}
                            title="Delete subject"
                            className="p-0.5 text-slate-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      className="pl-3.5 space-y-0.5"
                    >
                      {subjectNotes.length === 0 ? (
                        <div className="px-2 py-1 text-[11px] text-slate-400">No matching notes</div>
                      ) : (
                        <AnimatePresence initial={false}>
                          {subjectNotes.map((note) => {
                        const active = note.id === activeNoteId && activeView === 'editor';
                        const isEditingNote =
                          editingItem?.kind === 'note' && editingItem.id === note.id;
                        const isDeletingNote =
                          confirmDelete?.kind === 'note' && confirmDelete.id === note.id;

                        if (isEditingNote) {
                          return (
                            <form
                              key={note.id}
                              className="flex items-center gap-1 px-1.5 py-0.5"
                              onSubmit={(e) => {
                                e.preventDefault();
                                commitRename();
                              }}
                            >
                              <input
                                autoFocus
                                value={editingItem.value}
                                onChange={(e) =>
                                  setEditingItem({ ...editingItem, value: e.target.value })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') setEditingItem(null);
                                }}
                                className="w-full px-1.5 py-0.5 text-xs rounded bg-white dark:bg-[#0D131D] border border-[#3F9E14] text-slate-900 dark:text-white focus:outline-none"
                              />
                              <button
                                type="submit"
                                aria-label="Save note title"
                                className="p-0.5 text-[#3F9E14] dark:text-[#80FF3B] cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </form>
                          );
                        }

                        if (isDeletingNote) {
                          return (
                            <div
                              key={note.id}
                              className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/40 text-[11px]"
                            >
                              <span className="text-red-700 dark:text-red-300 truncate">
                                Delete note?
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteNote(note.id);
                                    setConfirmDelete(null);
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-red-600 text-white font-semibold cursor-pointer"
                                >
                                  Yes
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete(null)}
                                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <motion.div
                            key={note.id}
                            initial={{ opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -6 }}
                            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                            className={`group flex items-center justify-between gap-1 px-2 py-1 rounded-lg text-xs transition-colors ${
                              active
                                ? 'bg-white dark:bg-[#182233] text-slate-950 dark:text-white font-semibold border border-[#DCE3EC] dark:border-[#263348]'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white/60 dark:hover:bg-[#141C29]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onSelectNote(note.id);
                                onSwitchView('editor');
                                onCloseDrawer?.();
                              }}
                              className="flex items-center gap-1.5 truncate flex-1 text-left cursor-pointer"
                            >
                              <FolderOpen className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{note.title.trim() || 'Untitled'}</span>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0">
                              {note.isFavorite && (
                                <Star
                                  className={`w-2.5 h-2.5 text-amber-500 ${
                                    isDrawer && active ? 'hidden' : 'group-hover:hidden'
                                  }`}
                                  fill="currentColor"
                                />
                              )}
                              <div
                                className={`${
                                  isDrawer && active
                                    ? 'flex'
                                    : 'hidden group-hover:flex group-focus-within:flex'
                                } items-center gap-0.5`}
                              >
                                <button
                                  type="button"
                                  onClick={() => onDuplicateNote(note.id)}
                                  title="Duplicate note"
                                  className="p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingItem({ kind: 'note', id: note.id, value: note.title })
                                  }
                                  title="Rename note"
                                  className="p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ kind: 'note', id: note.id })}
                                  title="Move note to Trash"
                                  className="p-0.5 text-slate-400 hover:text-red-500 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                        </AnimatePresence>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
          </AnimatePresence>
        </div>

        {/* Clean Unboxed Tag Filter */}
        {allTags.length > 0 && (
          <div className="px-2 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Tags</span>
              {selectedTag && (
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  className="text-[11px] text-[#3F9E14] dark:text-[#80FF3B] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px]">
              {allTags.map((tag) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(active ? null : tag)}
                    className={`cursor-pointer transition-colors ${
                      active
                        ? 'text-[#3F9E14] dark:text-[#80FF3B] font-semibold underline underline-offset-4'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Trash Bin Quick Access */}
      <div className="px-2.5 py-1.5 border-t border-[#DCE3EC] dark:border-[#1E2738] bg-[#EEF2F8] dark:bg-[#0B111A]">
        <button
          type="button"
          onClick={() => {
            onOpenTrash();
            onCloseDrawer?.();
          }}
          className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#141C29] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Trash2 className="w-3.5 h-3.5 text-slate-400" />
            <span>Trash Bin</span>
          </span>
          <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
            {trashCount}
          </span>
        </button>
      </div>

      {/* Footer: Official Account & Cloud Sync Row + In-App PWA Install */}
      <div className="p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t border-[#DCE3EC] dark:border-[#1E2738] bg-[#EBF0F7] dark:bg-[#0A0F17] space-y-2">
        <PWAInstallButton variant="sidebar" onAction={onCloseDrawer} />
        {authLoading ? (
          <div className="flex items-center gap-2 px-1 py-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse shrink-0" />
            <span className="truncate">Checking account...</span>
          </div>
        ) : user ? (
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onOpenAccountSettings?.();
                onCloseDrawer?.();
              }}
              title="Open account settings"
              className="min-w-0 flex-1 flex items-center gap-2 p-1 -m-1 rounded-lg hover:bg-white/80 dark:hover:bg-[#141C29] transition-colors text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName}
                  className="w-7 h-7 rounded-lg object-cover shrink-0 border border-[#DCE3EC] dark:border-[#243044]"
                />
              ) : (
                <span className="w-7 h-7 rounded-lg bg-[#3F9E14]/15 dark:bg-[#80FF3B]/15 text-[#2E7A0D] dark:text-[#80FF3B] text-[11px] font-bold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'S')
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() || '')
                    .join('')}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {user.displayName || 'Student'}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </div>
              </div>
            </button>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onOpenAccountSettings?.();
                  onCloseDrawer?.();
                }}
                title="Account settings"
                aria-label="Account settings"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-white dark:hover:bg-[#182233] transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  void signOutUser();
                }}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-white dark:hover:bg-[#182233] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onOpenAuth?.('login');
                  onCloseDrawer?.();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#1B2536] transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                <span>Log In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onOpenAuth?.('signup');
                  onCloseDrawer?.();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#3F9E14] hover:bg-[#348710] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Sign Up</span>
              </button>
            </div>
            <p className="text-[10px] text-center text-slate-500 dark:text-slate-400 leading-tight">
              Sync notes &amp; progress to your account
            </p>
          </div>
        )}
      </div>
    </aside>
  );
});
