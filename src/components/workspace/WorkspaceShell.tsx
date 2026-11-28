import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { NOTE_TEMPLATES, type NoteTemplate } from '../../data/noteTemplates';
import { SUBJECT_STARTER_PACKS, SubjectStarterPack } from '../../data/starterPacks';
import { useAuth } from '../../context/AuthContext';
import { useNoteUndoRedo } from '../../hooks/useNoteUndoRedo';
import { useWorkspaceHistory, type WorkspaceNavEntry } from '../../hooks/useWorkspaceHistory';
import {
  cloudWorkspaceApi,
  computeWeakSpots,
  decodeSharedBundle,
  getSmartDuplicateTitle,
  loadLocalWorkspace,
  saveLocalWorkspace,
  SharedStudyBundle,
} from '../../services/workspaceStorage';
import type {
  CenterViewMode,
  Note,
  NoteBlock,
  QuizAttempt,
  StudioTabId,
  StudyLog,
  Subject,
  TrashedNoteEntry,
  WorkspaceSnapshot,
} from '../../types/workspace';
import { ActionToast, type ToastItem } from './ActionToast';
import { AIStudyStudio } from './AIStudyStudio';
import { FocusSoundboardModal, type FocusTimerSnapshot } from './FocusSoundboardModal';
import {
  applyDocumentTheme,
  clampStudioWidth,
  computeWorkspaceLayoutMode,
  evaluateSessionChecklist,
  getDefaultPaneState,
  getStudioWidthBounds,
  pickNextActiveNoteId,
  STUDIO_DEFAULT_WIDTH,
  STUDIO_EXPANDED_WIDTH,
  WORKSPACE_MEDIUM_MIN_WIDTH,
  WORKSPACE_WIDE_MIN_WIDTH,
  type WorkspaceLayoutMode,
} from '../../utils/workspaceHelpers';
import { LeftSidebar } from './LeftSidebar';
import { NextStepCoachBar, type StudyCoachStep } from './NextStepCoachBar';
import {
  loadStudyAtmosphere,
  saveStudyAtmosphere,
  type StudyAtmosphereId,
} from '../../services/atmosphere';
import { haptics } from '../../services/haptics';
import { SmartNoteEditor } from './SmartNoteEditor';
import { StudyAtmosphere } from './StudyAtmosphere';
import { WorkspaceTopBar } from './WorkspaceTopBar';
import { BeyondEarthSplash } from '../BeyondEarthSplash';

// Code-split secondary workspace views & heavy modals for instant workspace boot
const ProblemSolverView = lazy(() =>
  import('./ProblemSolverView').then((m) => ({ default: m.ProblemSolverView })),
);
const ResearchFactCheckView = lazy(() =>
  import('./ResearchFactCheckView').then((m) => ({ default: m.ResearchFactCheckView })),
);
const CheatSheetView = lazy(() =>
  import('./CheatSheetView').then((m) => ({ default: m.CheatSheetView })),
);
const ExamSimulatorView = lazy(() =>
  import('./MasteryToolsSuite').then((m) => ({ default: m.ExamSimulatorView })),
);
const FeynmanModeView = lazy(() =>
  import('./MasteryToolsSuite').then((m) => ({ default: m.FeynmanModeView })),
);
const RubricCheckerView = lazy(() =>
  import('./MasteryToolsSuite').then((m) => ({ default: m.RubricCheckerView })),
);
const FormulaVaultView = lazy(() =>
  import('./PlannerVaultAnalytics').then((m) => ({ default: m.FormulaVaultView })),
);
const ProgressAnalyticsView = lazy(() =>
  import('./PlannerVaultAnalytics').then((m) => ({ default: m.ProgressAnalyticsView })),
);
const WeakSpotsPlannerView = lazy(() =>
  import('./PlannerVaultAnalytics').then((m) => ({ default: m.WeakSpotsPlannerView })),
);
const CommandPalette = lazy(() =>
  import('./CommandPalette').then((m) => ({ default: m.CommandPalette })),
);
const CaptureImportModal = lazy(() =>
  import('./CaptureImportModal').then((m) => ({ default: m.CaptureImportModal })),
);
const ExportShareModal = lazy(() =>
  import('./FocusSoundboardModal').then((m) => ({ default: m.ExportShareModal })),
);
const SharedBundleModal = lazy(() =>
  import('./SharedBundleModal').then((m) => ({ default: m.SharedBundleModal })),
);
const GuidedOnboardingModal = lazy(() =>
  import('./GuidedOnboardingModal').then((m) => ({ default: m.GuidedOnboardingModal })),
);
const StarterPackModal = lazy(() =>
  import('./GuidedOnboardingModal').then((m) => ({ default: m.StarterPackModal })),
);
const KeyboardShortcutsModal = lazy(() =>
  import('./ProductionModals').then((m) => ({ default: m.KeyboardShortcutsModal })),
);
const TrashBinModal = lazy(() =>
  import('./ProductionModals').then((m) => ({ default: m.TrashBinModal })),
);
const AuthPortal = lazy(() =>
  import('../AuthModal').then((m) => ({ default: m.AuthPortal })),
);
const AccountSettingsModal = lazy(() =>
  import('../AccountSettingsModal').then((m) => ({ default: m.AccountSettingsModal })),
);

function ViewChunkFallback() {
  return <BeyondEarthSplash mode="inline" />;
}

interface WorkspaceShellProps {
  onBackToHero: () => void;
  initialView?: CenterViewMode;
  initialStarterPackId?: SubjectStarterPack['id'] | null;
  onConsumeLaunchOptions?: () => void;
}

const VIEW_LABELS: Record<CenterViewMode, string> = {
  editor: 'My Notes',
  'problem-solver': 'Problem Solver',
  research: 'Research & Fact-Check',
  'weak-spots': 'Study Planner',
  'cheat-sheet': '1-Page Cheat Sheet',
  feynman: 'Teach to Learn',
  'exam-simulator': 'Mock Exam',
  vault: 'Formula Vault',
  'rubric-checker': 'Essay Grader',
  analytics: 'My Progress',
};

const TRASH_STORAGE_KEY = 'be_study_trash_v1';

function loadTrashedNotes(): TrashedNoteEntry[] {
  try {
    const raw = localStorage.getItem(TRASH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TrashedNoteEntry[]) : [];
  } catch {
    return [];
  }
}

function readInitialLayoutMode(): WorkspaceLayoutMode {
  if (typeof window === 'undefined') return 'wide';
  return computeWorkspaceLayoutMode(window.innerWidth);
}

export function WorkspaceShell({
  onBackToHero,
  initialView,
  initialStarterPackId,
  onConsumeLaunchOptions,
}: WorkspaceShellProps) {
  const { user, getToken } = useAuth();
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(() => loadLocalWorkspace());
  const [activeSubjectId, setActiveSubjectId] = useState<string>(
    () => workspace.subjects[0]?.id || '',
  );
  const [activeNoteId, setActiveNoteId] = useState<string>(() => workspace.notes[0]?.id || '');
  const [activeView, setActiveView] = useState<CenterViewMode>(initialView || 'editor');

  // 3-tier responsive layout: compact (<1024px drawers), medium (1024–1359px left docked + right drawer), wide (>=1360px both docked)
  const [layoutMode, setLayoutMode] = useState<WorkspaceLayoutMode>(readInitialLayoutMode);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window === 'undefined' ? 1440 : window.innerWidth,
  );
  const [leftOpen, setLeftOpen] = useState<boolean>(
    () => getDefaultPaneState(readInitialLayoutMode()).leftOpen,
  );
  const [rightOpen, setRightOpen] = useState<boolean>(
    () => getDefaultPaneState(readInitialLayoutMode()).rightOpen,
  );
  const leftDocked = layoutMode !== 'compact';
  const rightDocked = layoutMode === 'wide';
  const [preferredStudioWidth, setPreferredStudioWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('be_study_studio_width_v1'));
      return Number.isFinite(saved) && saved >= 320 ? saved : STUDIO_DEFAULT_WIDTH;
    } catch {
      return STUDIO_DEFAULT_WIDTH;
    }
  });
  const [isResizingStudio, setIsResizingStudio] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [atmosphere, setAtmosphere] = useState<StudyAtmosphereId>(() => loadStudyAtmosphere());
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(() => haptics.isEnabled());

  // Modals, Coach Roadmap & notifications
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [focusModalOpen, setFocusModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [starterPacksOpen, setStarterPacksOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [authModal, setAuthModal] = useState<{ open: boolean; mode: 'login' | 'signup' }>({
    open: false,
    mode: 'login',
  });
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const [requestedStudioTab, setRequestedStudioTab] = useState<{
    tab: StudioTabId;
    nonce: number;
  } | null>(null);
  const [feynmanTopic, setFeynmanTopic] = useState<{
    topic: string;
    nonce: number;
  } | null>(null);
  const [trashedNotes, setTrashedNotes] = useState<TrashedNoteEntry[]>(() => loadTrashedNotes());
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');

  // StrictMode-safe per-note Undo / Redo hook
  const { recordSnapshot, popUndo, popRedo, canUndo, canRedo } = useNoteUndoRedo();

  // Always-fresh ref to workspace snapshot to prevent stale closures in async callbacks
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  // Never block first-time arrival with a modal popup; Tour remains 1 click away in the top menu
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [focusTimer, setFocusTimer] = useState<FocusTimerSnapshot>({
    running: false,
    secondsLeft: 25 * 60,
    phase: 'focus',
  });
  const [sessionProgress, setSessionProgress] = useState({
    editedNote: false,
    usedAi: false,
    usedSummaryOrMap: false,
    completedQuiz: false,
  });
  const [shareModal, setShareModal] = useState<{
    open: boolean;
    bundle: SharedStudyBundle | null;
  }>({ open: false, bundle: null });
  const [captureModal, setCaptureModal] = useState<{
    open: boolean;
    tab: 'scan' | 'lecture' | 'markdown';
  }>({ open: false, tab: 'scan' });
  const [highlightedKeyword, setHighlightedKeyword] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastItem | null>(null);

  // Per-note debounced auto-save timers so rapid note switching never drops an edit
  const noteSaveTimersRef = useRef<Map<string, number>>(new Map());
  const saveIndicatorTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(trashedNotes));
    } catch {
      // ignore storage quota
    }
  }, [trashedNotes]);

  useEffect(() => {
    const timers = noteSaveTimersRef.current;
    return () => {
      timers.forEach((tid) => window.clearTimeout(tid));
      timers.clear();
      if (saveIndicatorTimerRef.current) {
        window.clearTimeout(saveIndicatorTimerRef.current);
      }
    };
  }, []);

  const notify = useCallback(
    (msg: string, action?: { label: string; onAction: () => void }) => {
      setToast({
        id: Date.now(),
        message: msg,
        actionLabel: action?.label,
        onAction: action?.onAction,
      });
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const duration = toast.actionLabel ? 5500 : 3200;
    const t = window.setTimeout(() => setToast(null), duration);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Official-app Back / Forward navigation history across views, notes, and subjects
  const applyHistoryEntry = useCallback((entry: WorkspaceNavEntry) => {
    setActiveView(entry.view);
    if (entry.subjectId) setActiveSubjectId(entry.subjectId);
    if (entry.noteId) setActiveNoteId(entry.noteId);
  }, []);

  const {
    pushEntry,
    goBack,
    goForward,
    canGoBackInWorkspace,
    canGoForward,
    previousEntry,
    nextEntry,
  } = useWorkspaceHistory({
    initialEntry: {
      view: initialView || 'editor',
      subjectId: workspace.subjects[0]?.id || '',
      noteId: workspace.notes[0]?.id || '',
    },
    onApplyEntry: applyHistoryEntry,
    onBackAtRoot: onBackToHero,
  });

  const navigateWorkspace = useCallback(
    (next: Partial<WorkspaceNavEntry>) => {
      const targetView = next.view ?? activeView;
      const targetSubjectId = next.subjectId ?? activeSubjectId;
      const targetNoteId = next.noteId ?? activeNoteId;
      setActiveView(targetView);
      if (next.subjectId !== undefined) setActiveSubjectId(targetSubjectId);
      if (next.noteId !== undefined) setActiveNoteId(targetNoteId);
      pushEntry({
        view: targetView,
        subjectId: targetSubjectId,
        noteId: targetNoteId,
      });
    },
    [activeView, activeSubjectId, activeNoteId, pushEntry],
  );

  const handleSwitchView = useCallback(
    (view: CenterViewMode) => {
      haptics.tap();
      navigateWorkspace({ view });
    },
    [navigateWorkspace],
  );

  const handlePracticeWeakTopic = useCallback(
    (topic: string) => {
      haptics.tap();
      setFeynmanTopic({ topic, nonce: Date.now() });
      navigateWorkspace({ view: 'feynman' });
    },
    [navigateWorkspace],
  );

  const handleSelectNote = useCallback(
    (noteId: string, switchToEditor = true) => {
      const found = workspaceRef.current.notes.find((n) => n.id === noteId);
      navigateWorkspace({
        noteId,
        subjectId: found?.subjectId ?? activeSubjectId,
        view: switchToEditor ? 'editor' : activeView,
      });
    },
    [activeSubjectId, activeView, navigateWorkspace],
  );

  // Fix: Selecting a subject immediately opens its first note so header & editor sync cleanly
  const handleSelectSubject = useCallback(
    (subjectId: string) => {
      const firstNoteInSubject = workspaceRef.current.notes.find((n) => n.subjectId === subjectId);
      navigateWorkspace({
        subjectId,
        noteId: firstNoteInSubject ? firstNoteInSubject.id : activeNoteId,
      });
    },
    [activeNoteId, navigateWorkspace],
  );

  // 3-tier responsive viewport listener for phones, portrait/landscape tablets, laptops, and monitors
  useEffect(() => {
    const mqMedium = window.matchMedia(`(min-width: ${WORKSPACE_MEDIUM_MIN_WIDTH}px)`);
    const mqWide = window.matchMedia(`(min-width: ${WORKSPACE_WIDE_MIN_WIDTH}px)`);
    const syncViewport = () => {
      const w = window.innerWidth;
      setViewportWidth(w);
      const nextMode = computeWorkspaceLayoutMode(w);
      setLayoutMode((prev) => {
        if (prev === nextMode) return prev;
        const defaults = getDefaultPaneState(nextMode);
        setLeftOpen(defaults.leftOpen);
        setRightOpen(defaults.rightOpen);
        return nextMode;
      });
    };
    syncViewport();
    mqMedium.addEventListener('change', syncViewport);
    mqWide.addEventListener('change', syncViewport);
    window.addEventListener('resize', syncViewport, { passive: true });
    return () => {
      mqMedium.removeEventListener('change', syncViewport);
      mqWide.removeEventListener('change', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, []);

  // Detect incoming #share=... study-group links on load or hashchange
  useEffect(() => {
    const checkHashForShare = () => {
      const hash = window.location.hash || '';
      if (!hash.startsWith('#share=')) return;
      const encoded = hash.slice(7);
      const decoded = decodeSharedBundle(encoded);
      if (decoded) {
        setShareModal({ open: true, bundle: decoded });
      } else {
        notify('Shared study-group link was incomplete or invalid.');
      }
    };
    checkHashForShare();
    window.addEventListener('hashchange', checkHashForShare);
    return () => window.removeEventListener('hashchange', checkHashForShare);
  }, [notify]);

  // Debounced localStorage snapshot persistence (with pagehide flush so zero edits are lost)
  useEffect(() => {
    const tid = window.setTimeout(() => {
      saveLocalWorkspace(workspaceRef.current);
    }, 280);
    return () => window.clearTimeout(tid);
  }, [workspace]);

  useEffect(() => {
    const flushLocal = () => saveLocalWorkspace(workspaceRef.current);
    window.addEventListener('pagehide', flushLocal);
    return () => {
      window.removeEventListener('pagehide', flushLocal);
      saveLocalWorkspace(workspaceRef.current);
    };
  }, []);

  // Sync Tailwind dark mode class + color-scheme meta/style atomically in one frame
  useEffect(() => {
    const root = document.documentElement;
    const targetTheme = workspace.profile.theme === 'dark' ? 'dark' : 'light';
    const isDark = targetTheme === 'dark';
    const currentlyDark = root.classList.contains('dark');

    if (currentlyDark === isDark) {
      applyDocumentTheme(targetTheme);
      return;
    }

    root.classList.add('theme-switching');
    applyDocumentTheme(targetTheme);
    // Force style recalculation so all backgrounds snap together before restoring micro-transitions
    void root.offsetHeight;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      root.classList.remove('theme-switching');
    };
  }, [workspace.profile.theme]);

  useEffect(() => {
    return () => {
      applyDocumentTheme('light');
      document.documentElement.classList.remove('theme-switching');
    };
  }, []);

  // Sync workspace with signed-in account
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setWorkspace((prev) =>
      prev.profile.displayName === user.displayName
        ? prev
        : { ...prev, profile: { ...prev.profile, displayName: user.displayName } },
    );
    (async () => {
      const token = await getToken();
      if (!token || cancelled) return;
      try {
        const remote = await cloudWorkspaceApi.load(token);
        if (!cancelled && remote.subjects?.length) {
          setWorkspace({
            ...remote,
            profile: {
              ...remote.profile,
              displayName: user.displayName || remote.profile.displayName,
            },
          });
          setActiveSubjectId((prev) =>
            remote.subjects.some((s) => s.id === prev) ? prev : remote.subjects[0].id,
          );
          setActiveNoteId((prev) =>
            remote.notes.some((n) => n.id === prev) ? prev : remote.notes[0]?.id || '',
          );
          notify('Synced workspace with your account.');
        }
      } catch (err) {
        console.warn('Workspace sync fallback to local cache:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, getToken, notify]);

  // Global keyboard shortcuts: Cmd/Ctrl+K (Search), Cmd/Ctrl+\ (Zen), ? or Cmd/Ctrl+/ (Shortcuts)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setZenMode((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (!isTyping && e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (authModal.open) setAuthModal((prev) => ({ ...prev, open: false }));
        else if (accountSettingsOpen) setAccountSettingsOpen(false);
        else if (paletteOpen) setPaletteOpen(false);
        else if (trashOpen) setTrashOpen(false);
        else if (shortcutsOpen) setShortcutsOpen(false);
        else if (focusModalOpen) setFocusModalOpen(false);
        else if (exportModalOpen) setExportModalOpen(false);
        else if (starterPacksOpen) setStarterPacksOpen(false);
        else if (tourOpen) setTourOpen(false);
        else if (captureModal.open) setCaptureModal((prev) => ({ ...prev, open: false }));
        else if (shareModal.open) setShareModal({ open: false, bundle: null });
        else if ((!leftDocked && leftOpen) || (!rightDocked && rightOpen)) {
          if (!leftDocked) setLeftOpen(false);
          if (!rightDocked) setRightOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    leftDocked,
    rightDocked,
    leftOpen,
    rightOpen,
    authModal.open,
    accountSettingsOpen,
    paletteOpen,
    trashOpen,
    shortcutsOpen,
    focusModalOpen,
    exportModalOpen,
    starterPacksOpen,
    tourOpen,
    captureModal.open,
    shareModal.open,
  ]);

  const activeNote = useMemo(
    () => workspace.notes.find((n) => n.id === activeNoteId) || workspace.notes[0] || null,
    [workspace.notes, activeNoteId],
  );

  const activeSubject = useMemo(
    () =>
      workspace.subjects.find((s) => s.id === (activeNote?.subjectId || activeSubjectId)) ||
      workspace.subjects[0] ||
      null,
    [workspace.subjects, activeNote?.subjectId, activeSubjectId],
  );

  const allWeakSpots = useMemo(
    () => computeWeakSpots(null, workspace.quizAttempts),
    [workspace.quizAttempts],
  );

  // ---------------- MUTATION HANDLERS ----------------
  const syncCloud = useCallback(
    async (action: (token: string) => Promise<void>) => {
      if (!user) return;
      const token = await getToken();
      if (!token) return;
      try {
        await action(token);
      } catch (err) {
        console.warn('Background cloud sync deferred:', err);
      }
    },
    [user, getToken],
  );

  const scheduleNoteAutoSave = useCallback(
    (noteToSave: Note) => {
      setSaveStatus('saving');
      const existing = noteSaveTimersRef.current.get(noteToSave.id);
      if (existing) window.clearTimeout(existing);

      const tid = window.setTimeout(() => {
        noteSaveTimersRef.current.delete(noteToSave.id);
        void syncCloud((t) => cloudWorkspaceApi.saveNote(t, noteToSave)).finally(() => {
          if (noteSaveTimersRef.current.size === 0) {
            setSaveStatus('saved');
          }
        });
      }, 650);
      noteSaveTimersRef.current.set(noteToSave.id, tid);

      if (saveIndicatorTimerRef.current) window.clearTimeout(saveIndicatorTimerRef.current);
      if (!user) {
        saveIndicatorTimerRef.current = window.setTimeout(() => {
          setSaveStatus('saved');
        }, 700);
      }
    },
    [syncCloud, user],
  );

  const handleUpdateNote = useCallback(
    (updated: Note, options?: { skipHistory?: boolean }) => {
      const previousNote = workspaceRef.current.notes.find((n) => n.id === updated.id);
      if (previousNote && !options?.skipHistory) {
        recordSnapshot(previousNote, updated);
      }
      setWorkspace((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === updated.id ? updated : n)),
      }));
      scheduleNoteAutoSave(updated);
    },
    [recordSnapshot, scheduleNoteAutoSave],
  );

  const canUndoActiveNote = canUndo(activeNote?.id);
  const canRedoActiveNote = canRedo(activeNote?.id);

  const handleUndoNote = useCallback(() => {
    const previous = popUndo(activeNote);
    if (!previous) return;
    handleUpdateNote(previous, { skipHistory: true });
    notify('Undid last change.');
  }, [activeNote, popUndo, handleUpdateNote, notify]);

  const handleRedoNote = useCallback(() => {
    const next = popRedo(activeNote);
    if (!next) return;
    handleUpdateNote(next, { skipHistory: true });
    notify('Redid change.');
  }, [activeNote, popRedo, handleUpdateNote, notify]);

  // Global Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z for note undo/redo when not inside native input typing
  useEffect(() => {
    const onUndoRedoKey = (e: KeyboardEvent) => {
      if (activeView !== 'editor') return;
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      const target = e.target as HTMLElement | null;
      const isNativeField =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (isNativeField) return;
      e.preventDefault();
      if (e.shiftKey) {
        handleRedoNote();
      } else {
        handleUndoNote();
      }
    };
    window.addEventListener('keydown', onUndoRedoKey);
    return () => window.removeEventListener('keydown', onUndoRedoKey);
  }, [activeView, handleUndoNote, handleRedoNote]);

  const handleCreateNote = useCallback(
    (subjectIdOverride?: string) => {
      const sid =
        subjectIdOverride ||
        activeSubjectId ||
        workspaceRef.current.subjects[0]?.id ||
        'subj-dsa';
      const ts = Date.now();
      const newNote: Note = {
        id: `note-${ts}`,
        subjectId: sid,
        folder: 'General Notes',
        title: '',
        tags: [],
        isFavorite: false,
        blocks: [{ id: `b-${ts}-1`, type: 'paragraph', content: '' }],
        splitSource: null,
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({ ...prev, notes: [newNote, ...prev.notes] }));
      navigateWorkspace({ subjectId: sid, noteId: newNote.id, view: 'editor' });
      void syncCloud((t) => cloudWorkspaceApi.saveNote(t, newNote));
      notify('Created a blank page.');
    },
    [activeSubjectId, navigateWorkspace, syncCloud, notify],
  );

  const handleCreateNoteFromTemplate = useCallback(
    (templateId: NoteTemplate['id'], subjectIdOverride?: string) => {
      const tpl = NOTE_TEMPLATES.find((t) => t.id === templateId) || NOTE_TEMPLATES[0];
      const sid =
        subjectIdOverride || activeSubjectId || workspaceRef.current.subjects[0]?.id || 'subj-dsa';
      const newNote: Note = {
        id: `note-${Date.now()}`,
        subjectId: sid,
        folder: tpl.folder,
        title: tpl.defaultTitle,
        tags: [...tpl.tags],
        isFavorite: false,
        blocks: tpl.buildBlocks(),
        splitSource: null,
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({ ...prev, notes: [newNote, ...prev.notes] }));
      navigateWorkspace({ subjectId: sid, noteId: newNote.id, view: 'editor' });
      void syncCloud((t) => cloudWorkspaceApi.saveNote(t, newNote));
      notify(`Created "${tpl.name}" page.`);
    },
    [activeSubjectId, navigateWorkspace, syncCloud, notify],
  );

  const handleDuplicateNote = useCallback(
    (noteId: string) => {
      const source = workspaceRef.current.notes.find((n) => n.id === noteId);
      if (!source) return;
      const ts = Date.now();
      const smartTitle = getSmartDuplicateTitle(
        source.title.trim() || 'Untitled',
        workspaceRef.current.notes,
      );
      const copyNote: Note = {
        ...source,
        id: `note-copy-${ts}`,
        title: smartTitle,
        blocks: source.blocks.map((b, idx) => ({
          ...b,
          id: `blk-copy-${ts}-${idx}`,
          rows: b.rows ? b.rows.map((r) => [...r]) : undefined,
        })),
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({ ...prev, notes: [copyNote, ...prev.notes] }));
      navigateWorkspace({
        subjectId: copyNote.subjectId,
        noteId: copyNote.id,
        view: 'editor',
      });
      void syncCloud((t) => cloudWorkspaceApi.saveNote(t, copyNote));
      notify(`Duplicated as "${smartTitle}".`);
    },
    [navigateWorkspace, syncCloud, notify],
  );

  const handleMoveNoteToSubject = useCallback(
    (noteId: string, targetSubjectId: string) => {
      const targetNote = workspaceRef.current.notes.find((n) => n.id === noteId);
      const targetSubject = workspaceRef.current.subjects.find((s) => s.id === targetSubjectId);
      if (!targetNote || !targetSubject || targetNote.subjectId === targetSubjectId) return;
      const movedNote: Note = {
        ...targetNote,
        subjectId: targetSubjectId,
        updatedAt: new Date().toISOString(),
      };

      setWorkspace((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === noteId ? movedNote : n)),
      }));
      navigateWorkspace({
        subjectId: targetSubjectId,
        noteId: movedNote.id,
        view: 'editor',
      });
      void syncCloud(async (t) => {
        await cloudWorkspaceApi.saveNote(t, movedNote);
      });
      notify(`Moved "${movedNote.title}" to ${targetSubject.name}.`);
    },
    [navigateWorkspace, syncCloud, notify],
  );

  const handleRenameNote = useCallback(
    (noteId: string, newTitle: string) => {
      const target = workspaceRef.current.notes.find((n) => n.id === noteId);
      if (!target) return;
      const updated = { ...target, title: newTitle, updatedAt: new Date().toISOString() };
      setWorkspace((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === noteId ? updated : n)),
      }));
      void syncCloud((t) => cloudWorkspaceApi.saveNote(t, updated));
      notify(`Renamed note to "${newTitle}".`);
    },
    [syncCloud, notify],
  );

  const handleRestoreNote = useCallback(
    (noteId: string, directEntry?: TrashedNoteEntry) => {
      const entry = directEntry || trashedNotes.find((e) => e.note.id === noteId);
      if (!entry) return;
      const subjects = workspaceRef.current.subjects;
      const targetSubjectExists = subjects.some((s) => s.id === entry.note.subjectId);
      const restoredSubjectId = targetSubjectExists
        ? entry.note.subjectId
        : subjects[0]?.id || entry.note.subjectId;
      const restoredNote: Note = {
        ...entry.note,
        subjectId: restoredSubjectId,
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        notes: [restoredNote, ...prev.notes.filter((n) => n.id !== restoredNote.id)],
      }));
      setTrashedNotes((prev) => prev.filter((e) => e.note.id !== noteId));
      navigateWorkspace({
        subjectId: restoredSubjectId,
        noteId: restoredNote.id,
        view: 'editor',
      });
      void syncCloud(async (t) => {
        await cloudWorkspaceApi.saveNote(t, restoredNote);
      });
      notify(`Restored "${restoredNote.title}" from Trash.`);
    },
    [trashedNotes, navigateWorkspace, syncCloud, notify],
  );

  const handleDeleteNote = useCallback(
    (noteId: string) => {
      const target = workspaceRef.current.notes.find((n) => n.id === noteId);
      let trashedEntry: TrashedNoteEntry | undefined;
      if (target) {
        trashedEntry = {
          note: target,
          deletedAt: new Date().toISOString(),
        };
        setTrashedNotes((prev) => [trashedEntry!, ...prev.filter((e) => e.note.id !== noteId)]);
      }
      const nextNoteId = pickNextActiveNoteId(
        workspaceRef.current.notes,
        noteId,
        target?.subjectId || activeSubjectId,
      );
      const nextNoteObj = workspaceRef.current.notes.find((n) => n.id === nextNoteId);
      setWorkspace((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== noteId),
      }));
      if (activeNoteId === noteId) {
        setActiveNoteId(nextNoteId);
        if (nextNoteObj?.subjectId) {
          setActiveSubjectId(nextNoteObj.subjectId);
        }
      }
      void syncCloud((t) => cloudWorkspaceApi.deleteNote(t, noteId));
      haptics.warning();
      notify(
        `Moved "${target?.title?.trim() || 'Untitled'}" to Trash.`,
        trashedEntry
          ? {
              label: 'Undo',
              onAction: () => handleRestoreNote(noteId, trashedEntry),
            }
          : undefined,
      );
    },
    [activeNoteId, activeSubjectId, syncCloud, notify, handleRestoreNote],
  );

  const handlePermanentDeleteNote = useCallback(
    (noteId: string) => {
      setTrashedNotes((prev) => prev.filter((e) => e.note.id !== noteId));
      notify('Permanently deleted note from Trash.');
    },
    [notify],
  );

  const handleEmptyTrash = useCallback(() => {
    setTrashedNotes([]);
    notify('Emptied Trash Bin.');
  }, [notify]);

  const handleCreateNoteFromCapture = useCallback(
    (newNote: Note) => {
      setWorkspace((prev) => ({ ...prev, notes: [newNote, ...prev.notes] }));
      navigateWorkspace({
        subjectId: newNote.subjectId,
        noteId: newNote.id,
        view: 'editor',
      });
      void syncCloud((t) => cloudWorkspaceApi.saveNote(t, newNote));
      notify(`Saved "${newNote.title}" to your workspace.`);
    },
    [navigateWorkspace, syncCloud, notify],
  );

  const handleCreateSubject = useCallback(
    (name: string, examDate: string, examTitle: string) => {
      const palette = ['#2563EB', '#E11D48', '#7C3AED', '#0D9488', '#D97706'];
      const newSubject: Subject = {
        id: `subj-${Date.now()}`,
        name,
        color: palette[workspaceRef.current.subjects.length % palette.length],
        icon: 'book',
        examDate,
        examTitle,
        syllabus: name,
      };
      setWorkspace((prev) => ({ ...prev, subjects: [...prev.subjects, newSubject] }));
      setActiveSubjectId(newSubject.id);
      void syncCloud((t) => cloudWorkspaceApi.saveSubject(t, newSubject));
      notify(`Added subject "${name}".`);
    },
    [syncCloud, notify],
  );

  const handleUpdateSubject = useCallback(
    (updated: Subject) => {
      setWorkspace((prev) => ({
        ...prev,
        subjects: prev.subjects.map((s) => (s.id === updated.id ? updated : s)),
      }));
      void syncCloud((t) => cloudWorkspaceApi.saveSubject(t, updated));
    },
    [syncCloud],
  );

  const handleRenameSubject = useCallback(
    (subjectId: string, newName: string) => {
      const target = workspaceRef.current.subjects.find((s) => s.id === subjectId);
      if (!target) return;
      const updated = { ...target, name: newName };
      handleUpdateSubject(updated);
      notify(`Renamed subject to "${newName}".`);
    },
    [handleUpdateSubject, notify],
  );

  const handleDeleteSubject = useCallback(
    (subjectId: string) => {
      const current = workspaceRef.current;
      if (current.subjects.length <= 1) return;
      const nextSubjects = current.subjects.filter((s) => s.id !== subjectId);
      const nextNotes = current.notes.filter((n) => n.subjectId !== subjectId);
      setWorkspace((prev) => ({
        ...prev,
        subjects: prev.subjects.filter((s) => s.id !== subjectId),
        notes: prev.notes.filter((n) => n.subjectId !== subjectId),
        quizAttempts: prev.quizAttempts.filter((q) => q.subjectId !== subjectId),
      }));
      if (activeSubjectId === subjectId) {
        setActiveSubjectId(nextSubjects[0]?.id || '');
      }
      if (!nextNotes.some((n) => n.id === activeNoteId)) {
        setActiveNoteId(nextNotes[0]?.id || '');
      }
      void syncCloud((t) => cloudWorkspaceApi.deleteSubject(t, subjectId));
      notify('Deleted subject and its notes.');
    },
    [activeSubjectId, activeNoteId, syncCloud, notify],
  );

  const handleImportSharedBundle = useCallback(
    (bundle: SharedStudyBundle, targetSubjectId: string) => {
      const newNoteId = `note-shared-${Date.now()}`;
      const importedNote: Note = {
        ...bundle.note,
        id: newNoteId,
        subjectId: targetSubjectId,
        folder: bundle.note.folder || 'Shared Imports',
        updatedAt: new Date().toISOString(),
      };

      setWorkspace((prev) => ({
        ...prev,
        notes: [importedNote, ...prev.notes],
      }));
      navigateWorkspace({
        subjectId: targetSubjectId,
        noteId: newNoteId,
        view: 'editor',
      });

      // Clear #share=... hash cleanly
      if (window.location.hash.startsWith('#share=')) {
        window.history.replaceState({}, '', window.location.pathname);
      }

      void syncCloud(async (t) => {
        await cloudWorkspaceApi.saveNote(t, importedNote);
      });

      notify(`Imported "${importedNote.title}".`);
    },
    [navigateWorkspace, syncCloud, notify],
  );

  const handleInsertBlockToActiveNote = useCallback(
    (block: NoteBlock) => {
      if (!activeNote) return;
      handleUpdateNote({
        ...activeNote,
        updatedAt: new Date().toISOString(),
        blocks: [...activeNote.blocks, block],
      });
    },
    [activeNote, handleUpdateNote],
  );

  const handleInsertBlocksToActiveNote = useCallback(
    (blocks: NoteBlock[]) => {
      if (!activeNote || blocks.length === 0) return;
      handleUpdateNote({
        ...activeNote,
        updatedAt: new Date().toISOString(),
        blocks: [...activeNote.blocks, ...blocks],
      });
    },
    [activeNote, handleUpdateNote],
  );

  const handleAwardXp = useCallback(
    (xpDelta: number, activityType: StudyLog['activityType'], subjectId: string, minutes = 15) => {
      const log: StudyLog = {
        id: `log-${Date.now()}`,
        subjectId,
        date: new Date().toISOString().slice(0, 10),
        minutes,
        xpEarned: xpDelta,
        activityType,
      };
      const nextXp = workspaceRef.current.profile.xp + xpDelta;
      setWorkspace((prev) => ({
        ...prev,
        profile: { ...prev.profile, xp: prev.profile.xp + xpDelta },
        studyLogs: [log, ...prev.studyLogs],
      }));
      void syncCloud(async (t) => {
        await cloudWorkspaceApi.recordStudyLog(t, log);
        await cloudWorkspaceApi.updateProfile(t, { xp: nextXp });
      });
    },
    [syncCloud],
  );

  const handleRecordQuizAttempt = useCallback(
    (attempt: QuizAttempt, xpBonus: number) => {
      setWorkspace((prev) => ({
        ...prev,
        quizAttempts: [attempt, ...prev.quizAttempts],
      }));
      setSessionProgress((p) => (p.completedQuiz ? p : { ...p, completedQuiz: true }));
      void syncCloud((t) => cloudWorkspaceApi.recordQuizAttempt(t, attempt));
      handleAwardXp(xpBonus, 'quiz', attempt.subjectId, 12);
    },
    [syncCloud, handleAwardXp],
  );

  const handleToggleTheme = useCallback(() => {
    const nextTheme: 'light' | 'dark' =
      workspaceRef.current.profile.theme === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    root.classList.add('theme-switching');
    applyDocumentTheme(nextTheme);
    void root.offsetHeight;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
    const nextSnapshot: WorkspaceSnapshot = {
      ...workspaceRef.current,
      profile: { ...workspaceRef.current.profile, theme: nextTheme },
    };
    workspaceRef.current = nextSnapshot;
    saveLocalWorkspace(nextSnapshot);
    setWorkspace(nextSnapshot);
    void syncCloud((t) => cloudWorkspaceApi.updateProfile(t, { theme: nextTheme }));
  }, [syncCloud]);

  const handleHighlightConcept = useCallback(
    (keyword: string) => {
      setActiveView('editor');
      setHighlightedKeyword(keyword);
      if (!rightDocked) setRightOpen(false);
      window.setTimeout(() => setHighlightedKeyword(null), 5000);
    },
    [rightDocked],
  );

  const handleImportStarterPack = useCallback(
    (packId: SubjectStarterPack['id']) => {
      const pack = SUBJECT_STARTER_PACKS.find((p) => p.id === packId);
      if (!pack) return;
      const built = pack.build();
      setWorkspace((prev) => ({
        ...prev,
        subjects: [built.subject, ...prev.subjects],
        notes: [...built.notes, ...prev.notes],
      }));
      setActiveSubjectId(built.subject.id);
      if (built.notes[0]) setActiveNoteId(built.notes[0].id);
      setActiveView('editor');
      void syncCloud(async (token) => {
        await cloudWorkspaceApi.saveSubject(token, built.subject);
        for (const n of built.notes) {
          await cloudWorkspaceApi.saveNote(token, n);
        }
      });
      notify(`Loaded "${pack.title}" starter pack into your workspace!`);
    },
    [syncCloud, notify],
  );

  const handleSaveGeneratedNote = useCallback(
    (title: string, blocks: NoteBlock[]) => {
      const sid = activeSubject?.id || workspaceRef.current.subjects[0]?.id || 'subj-dsa';
      const created: Note = {
        id: `note-gen-${Date.now()}`,
        subjectId: sid,
        folder: 'Saved Study Guides',
        title,
        tags: ['ai-guide'],
        isFavorite: false,
        blocks,
        splitSource: null,
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        notes: [created, ...prev.notes],
      }));
      setActiveNoteId(created.id);
      void syncCloud((t) => cloudWorkspaceApi.saveNote(t, created));
      notify(`Saved "${title}" to your notes.`, {
        label: 'Open Note',
        onAction: () =>
          navigateWorkspace({
            view: 'editor',
            subjectId: sid,
            noteId: created.id,
          }),
      });
    },
    [activeSubject?.id, syncCloud, notify, navigateWorkspace],
  );

  // Apply launch options from Landing Page (e.g., clicking a Starter Pack or specific tool)
  const consumedStarterRef = useRef<string | null>(null);
  useEffect(() => {
    if (initialView) {
      setActiveView(initialView);
    }
    if (initialStarterPackId && consumedStarterRef.current !== initialStarterPackId) {
      consumedStarterRef.current = initialStarterPackId;
      handleImportStarterPack(initialStarterPackId);
    }
    if (initialView || initialStarterPackId) {
      onConsumeLaunchOptions?.();
    }
  }, [initialView, initialStarterPackId, handleImportStarterPack, onConsumeLaunchOptions]);

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
    try {
      localStorage.setItem('be_study_tour_done', '1');
    } catch {
      // ignore
    }
  }, []);

  const openStudioToTab = useCallback(
    (studioTab: StudioTabId) => {
      if (zenMode) setZenMode(false);
      setRightOpen(true);
      if (!leftDocked) setLeftOpen(false);
      setRequestedStudioTab({ tab: studioTab, nonce: Date.now() });
    },
    [leftDocked, zenMode],
  );

  // Live interactive Study Roadmap checklist driven by genuine session actions (never stale 4/4 on arrival)
  const studyCoachSteps: StudyCoachStep[] = useMemo(() => {
    const evaluated = evaluateSessionChecklist({
      editedOrCreatedNoteThisSession: sessionProgress.editedNote,
      usedAiOrResearchThisSession: sessionProgress.usedAi,
      usedSummaryOrMapThisSession: sessionProgress.usedSummaryOrMap,
      completedQuizOrExamThisSession: sessionProgress.completedQuiz,
      noteCount: workspace.notes.length,
    });

    const stepConfigs: Record<
      (typeof evaluated.items)[number]['id'],
      { title: string; actionLabel: string; onAction: () => void }
    > = {
      'step-notes': {
        title: 'Write or edit a note',
        actionLabel: 'Open My Notes',
        onAction: () => handleSwitchView('editor'),
      },
      'step-ai': {
        title: 'Ask AI or solve a problem',
        actionLabel: 'Open AI Buddy',
        onAction: () => {
          setSessionProgress((p) => (p.usedAi ? p : { ...p, usedAi: true }));
          openStudioToTab('chat');
        },
      },
      'step-summary': {
        title: 'Summarize or map key ideas',
        actionLabel: 'Open Summary',
        onAction: () => {
          setSessionProgress((p) => (p.usedSummaryOrMap ? p : { ...p, usedSummaryOrMap: true }));
          openStudioToTab('summary');
        },
      },
      'step-quiz': {
        title: 'Test yourself with a quiz',
        actionLabel: 'Start Quick Quiz',
        onAction: () => openStudioToTab('quiz'),
      },
    };

    return evaluated.items.map((item) => ({
      id: item.id,
      title: stepConfigs[item.id].title,
      description: item.subtitle,
      actionLabel: stepConfigs[item.id].actionLabel,
      done: item.done,
      onAction: stepConfigs[item.id].onAction,
    }));
  }, [
    workspace.notes.length,
    sessionProgress,
    handleSwitchView,
    openStudioToTab,
  ]);

  const completedChecklistCount = useMemo(
    () => studyCoachSteps.filter((s) => s.done).length,
    [studyCoachSteps],
  );

  // Human-readable Back / Forward tooltips for official-app clarity
  const describeHistoryTarget = useCallback(
    (entry: WorkspaceNavEntry | null, fallback: string) => {
      if (!entry) return fallback;
      if (entry.view === 'editor') {
        const noteMatch = workspace.notes.find((n) => n.id === entry.noteId);
        return noteMatch ? `My Notes · ${noteMatch.title}` : 'My Notes';
      }
      return VIEW_LABELS[entry.view];
    },
    [workspace.notes],
  );

  const backTooltip = canGoBackInWorkspace
    ? `Back to ${describeHistoryTarget(previousEntry, 'previous page')}`
    : 'Back to Home Page';
  const forwardTooltip = canGoForward
    ? `Forward to ${describeHistoryTarget(nextEntry, 'next page')}`
    : 'No forward page';

  const activeSubjectNotes = useMemo(
    () =>
      workspace.notes.filter(
        (n) => n.subjectId === (activeSubject?.id || activeNote?.subjectId),
      ),
    [workspace.notes, activeSubject?.id, activeNote?.subjectId],
  );

  // Stable callbacks so React.memo on TopBar, LeftSidebar, SmartNoteEditor & AIStudyStudio
  // prevents unnecessary re-renders during typing
  const handleToggleLeft = useCallback(() => {
    haptics.tap();
    setLeftOpen((v) => !v);
    if (!rightDocked) setRightOpen(false);
  }, [rightDocked]);

  const handleToggleRight = useCallback(() => {
    haptics.tap();
    setRightOpen((v) => !v);
    if (!leftDocked) setLeftOpen(false);
  }, [leftDocked]);

  const handleCloseLeftDrawer = useCallback(() => setLeftOpen(false), []);
  const handleCloseRightDrawer = useCallback(() => setRightOpen(false), []);
  const handleCloseMobileDrawers = useCallback(() => {
    if (!leftDocked) setLeftOpen(false);
    if (!rightDocked) setRightOpen(false);
  }, [leftDocked, rightDocked]);

  const handleChangeAtmosphere = useCallback((next: StudyAtmosphereId) => {
    setAtmosphere(next);
    saveStudyAtmosphere(next);
  }, []);

  const handleToggleHaptics = useCallback(() => {
    setHapticsEnabled((prev) => {
      const next = !prev;
      haptics.setEnabled(next);
      if (next) {
        haptics.toggle();
      }
      return next;
    });
  }, []);

  const handleToggleThemeWithHaptic = useCallback(() => {
    haptics.toggle();
    handleToggleTheme();
  }, [handleToggleTheme]);

  const handleCreateDefaultNote = useCallback(() => {
    haptics.action();
    handleCreateNote();
  }, [handleCreateNote]);

  const handleOpenPalette = useCallback(() => {
    haptics.soft();
    setPaletteOpen(true);
  }, []);

  const handleToggleCoach = useCallback(() => {
    haptics.soft();
    setCoachOpen((v) => !v);
  }, []);

  const handleOpenShortcuts = useCallback(() => setShortcutsOpen(true), []);
  const handleOpenTour = useCallback(() => setTourOpen(true), []);
  const handleOpenStarterPacks = useCallback(() => setStarterPacksOpen(true), []);
  const handleOpenTrash = useCallback(() => setTrashOpen(true), []);
  const handleOpenImportScan = useCallback(
    () => setCaptureModal({ open: true, tab: 'scan' }),
    [],
  );
  const handleOpenShareImport = useCallback(
    () => setShareModal({ open: true, bundle: null }),
    [],
  );

  const handleOpenFocus = useCallback(() => {
    haptics.tap();
    setFocusModalOpen(true);
  }, []);

  const handleCloseFocus = useCallback(() => setFocusModalOpen(false), []);
  const handleClosePalette = useCallback(() => setPaletteOpen(false), []);

  const handleOpenExport = useCallback(() => {
    haptics.soft();
    setExportModalOpen(true);
  }, []);

  const handleToggleZen = useCallback(() => {
    haptics.toggle();
    setZenMode((z) => !z);
  }, []);

  const handleSelectNoteEditor = useCallback(
    (id: string) => {
      haptics.soft();
      handleSelectNote(id, true);
    },
    [handleSelectNote],
  );

  const handleCreateTemplateDefault = useCallback(
    (tplId: NoteTemplate['id']) => handleCreateNoteFromTemplate(tplId),
    [handleCreateNoteFromTemplate],
  );

  const handleDuplicateActiveNote = useCallback(() => {
    if (activeNote) handleDuplicateNote(activeNote.id);
  }, [activeNote, handleDuplicateNote]);

  const handleDeleteActiveNote = useCallback(() => {
    if (activeNote) handleDeleteNote(activeNote.id);
  }, [activeNote, handleDeleteNote]);

  const handleMoveActiveNote = useCallback(
    (targetSubjId: string) => {
      if (activeNote) handleMoveNoteToSubject(activeNote.id, targetSubjId);
    },
    [activeNote, handleMoveNoteToSubject],
  );

  const handleEditorUpdateNote = useCallback(
    (updated: Note) => {
      setSessionProgress((p) => (p.editedNote ? p : { ...p, editedNote: true }));
      handleUpdateNote(updated);
    },
    [handleUpdateNote],
  );

  const handleStudioInsertBlock = useCallback(
    (block: NoteBlock) => {
      setSessionProgress((p) => (p.usedAi ? p : { ...p, usedAi: true }));
      handleInsertBlockToActiveNote(block);
    },
    [handleInsertBlockToActiveNote],
  );

  const handleStudioSummaryOrMapUsed = useCallback(() => {
    setSessionProgress((p) => (p.usedSummaryOrMap ? p : { ...p, usedSummaryOrMap: true }));
  }, []);

  const handleOpenCaptureTab = useCallback(
    (tab: 'scan' | 'lecture') => setCaptureModal({ open: true, tab }),
    [],
  );

  const handlePomodoroComplete = useCallback(
    (mins: number) => {
      haptics.success();
      handleAwardXp(35, 'pomodoro', activeSubject?.id || 'general', mins);
      notify(`Completed ${mins}-minute focus block! +35 XP earned.`);
    },
    [handleAwardXp, activeSubject?.id, notify],
  );

  const handleOpenAuth = useCallback((mode: 'login' | 'signup') => {
    setAuthModal({ open: true, mode });
  }, []);

  const handleOpenAccountSettings = useCallback(() => {
    setAccountSettingsOpen(true);
  }, []);

  const sidebarNode = (
    <LeftSidebar
      subjects={workspace.subjects}
      notes={workspace.notes}
      activeSubjectId={activeSubject?.id || ''}
      activeNoteId={activeNote?.id || ''}
      activeView={activeView}
      weakSpotCount={allWeakSpots.length}
      streakDays={workspace.profile.streakDays}
      xp={workspace.profile.xp}
      trashCount={trashedNotes.length}
      isDrawer={!leftDocked}
      onCloseDrawer={!leftDocked ? handleCloseLeftDrawer : undefined}
      onSelectNote={handleSelectNoteEditor}
      onSelectSubject={handleSelectSubject}
      onCreateNote={handleCreateNote}
      onDuplicateNote={handleDuplicateNote}
      onRenameNote={handleRenameNote}
      onDeleteNote={handleDeleteNote}
      onCreateSubject={handleCreateSubject}
      onRenameSubject={handleRenameSubject}
      onDeleteSubject={handleDeleteSubject}
      onSwitchView={handleSwitchView}
      onOpenCommandPalette={handleOpenPalette}
      onOpenImportModal={handleOpenImportScan}
      onOpenShareImport={handleOpenShareImport}
      onOpenStarterPacks={handleOpenStarterPacks}
      onOpenTrash={handleOpenTrash}
      onOpenAuth={handleOpenAuth}
      onOpenAccountSettings={handleOpenAccountSettings}
      onBackToHero={onBackToHero}
    />
  );

  const studioBounds = useMemo(
    () =>
      getStudioWidthBounds({
        viewportWidth,
        leftSidebarWidth: !zenMode && leftDocked && leftOpen ? 240 : 0,
        isDrawer: !rightDocked,
      }),
    [viewportWidth, zenMode, leftDocked, leftOpen, rightDocked],
  );

  const effectiveStudioWidth = useMemo(
    () =>
      clampStudioWidth(preferredStudioWidth, {
        viewportWidth,
        leftSidebarWidth: !zenMode && leftDocked && leftOpen ? 240 : 0,
        isDrawer: !rightDocked,
      }),
    [preferredStudioWidth, viewportWidth, zenMode, leftDocked, leftOpen, rightDocked],
  );

  const handleResizeStudioWidth = useCallback(
    (nextWidth: number) => {
      const clamped = Math.round(
        Math.min(studioBounds.max, Math.max(studioBounds.min, nextWidth)),
      );
      setPreferredStudioWidth(clamped);
    },
    [studioBounds.min, studioBounds.max],
  );

  const handleResizeStudioStart = useCallback(() => {
    setIsResizingStudio(true);
  }, []);

  const handleResizeStudioEnd = useCallback(
    (finalWidth: number) => {
      setIsResizingStudio(false);
      const clamped = Math.round(
        Math.min(studioBounds.max, Math.max(studioBounds.min, finalWidth)),
      );
      setPreferredStudioWidth(clamped);
      try {
        localStorage.setItem('be_study_studio_width_v1', String(clamped));
      } catch {
        // ignore storage quota
      }
    },
    [studioBounds.min, studioBounds.max],
  );

  const handleToggleExpandStudio = useCallback(() => {
    haptics.soft();
    const isCurrentlyWide = effectiveStudioWidth >= Math.min(studioBounds.max, STUDIO_EXPANDED_WIDTH - 40);
    const nextTarget = isCurrentlyWide
      ? STUDIO_DEFAULT_WIDTH
      : Math.min(studioBounds.max, STUDIO_EXPANDED_WIDTH);
    const clamped = Math.round(Math.min(studioBounds.max, Math.max(studioBounds.min, nextTarget)));
    setPreferredStudioWidth(clamped);
    try {
      localStorage.setItem('be_study_studio_width_v1', String(clamped));
    } catch {
      // ignore storage quota
    }
  }, [effectiveStudioWidth, studioBounds.min, studioBounds.max]);

  const handleResetStudioWidth = useCallback(() => {
    haptics.soft();
    const clamped = Math.round(
      Math.min(studioBounds.max, Math.max(studioBounds.min, STUDIO_DEFAULT_WIDTH)),
    );
    setPreferredStudioWidth(clamped);
    try {
      localStorage.setItem('be_study_studio_width_v1', String(clamped));
    } catch {
      // ignore storage quota
    }
  }, [studioBounds.min, studioBounds.max]);

  const studioNode = (
    <AIStudyStudio
      activeNote={activeNote}
      activeSubject={activeSubject}
      allNotes={workspace.notes}
      isDrawer={!rightDocked}
      isVisible={rightOpen && !zenMode}
      panelWidth={effectiveStudioWidth}
      minWidth={studioBounds.min}
      maxWidth={studioBounds.max}
      isResizing={isResizingStudio}
      onResizeStart={handleResizeStudioStart}
      onResizeWidth={handleResizeStudioWidth}
      onResizeEnd={handleResizeStudioEnd}
      onToggleExpandWidth={handleToggleExpandStudio}
      onResetWidth={handleResetStudioWidth}
      requestedTab={requestedStudioTab}
      onCloseDrawer={!rightDocked ? handleCloseRightDrawer : undefined}
      onInsertBlock={handleStudioInsertBlock}
      onInsertBlocks={handleInsertBlocksToActiveNote}
      onSummaryOrMapUsed={handleStudioSummaryOrMapUsed}
      onRecordQuizAttempt={handleRecordQuizAttempt}
      onHighlightConcept={handleHighlightConcept}
      onNotify={notify}
    />
  );

  return (
    <div
      data-atmosphere={atmosphere}
      className="relative w-full h-full flex flex-col overflow-clip pt-safe pl-safe pr-safe bg-[var(--be-env-canvas)] text-slate-900 dark:text-slate-100"
    >
      {/* Subtle Ambient Study Environment Backdrop */}
      <StudyAtmosphere atmosphere={atmosphere} />

      {/* Streamlined Top Navigation Bar */}
      <WorkspaceTopBar
        subjects={workspace.subjects}
        activeSubject={activeSubject}
        activeNote={activeNote}
        activeView={activeView}
        activeViewLabel={VIEW_LABELS[activeView]}
        saveStatus={saveStatus}
        theme={workspace.profile.theme}
        atmosphere={atmosphere}
        zenMode={zenMode}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        canGoBackInWorkspace={canGoBackInWorkspace}
        canGoForward={canGoForward}
        backTooltip={backTooltip}
        forwardTooltip={forwardTooltip}
        completedChecklistCount={completedChecklistCount}
        totalChecklistCount={studyCoachSteps.length}
        coachOpen={coachOpen}
        focusTimer={focusTimer}
        hapticsEnabled={hapticsEnabled}
        onGoBack={goBack}
        onGoForward={goForward}
        onGoHome={onBackToHero}
        onSelectSubject={handleSelectSubject}
        onToggleLeft={handleToggleLeft}
        onToggleRight={handleToggleRight}
        onOpenCommandPalette={handleOpenPalette}
        onToggleCoach={handleToggleCoach}
        onOpenStarterPacks={handleOpenStarterPacks}
        onOpenShortcuts={handleOpenShortcuts}
        onOpenTour={handleOpenTour}
        onOpenFocus={handleOpenFocus}
        onOpenExport={handleOpenExport}
        onToggleZen={handleToggleZen}
        onToggleTheme={handleToggleThemeWithHaptic}
        onChangeAtmosphere={handleChangeAtmosphere}
        onToggleHaptics={handleToggleHaptics}
        onCloseMobileDrawers={handleCloseMobileDrawers}
      />

      {/* Collapsible Study Roadmap */}
      <AnimatePresence>
        {coachOpen && !zenMode && (
          <NextStepCoachBar
            steps={studyCoachSteps}
            onClose={() => setCoachOpen(false)}
            onJumpView={handleSwitchView}
          />
        )}
      </AnimatePresence>

      {/* Main 3-Pane Body (Responsive Docked Panes + Smooth Compositor Slide-Over Drawers) */}
      <div className="relative z-10 flex-1 flex min-h-0 overflow-clip">
        {/* Docked Left Sidebar (>= 1024px: Landscape Tablets, Laptops & Monitors) */}
        <AnimatePresence initial={false}>
          {!zenMode && leftDocked && leftOpen && (
            <motion.div
              key="desktop-left-sidebar"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 240, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="no-print shrink-0 h-full overflow-hidden [contain:layout_style]"
            >
              {sidebarNode}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Compact Left Slide-Over Drawer (< 1024px: Phones & Portrait Tablets) */}
        {!zenMode && !leftDocked && (
          <>
            <div
              onClick={handleCloseLeftDrawer}
              className={`no-print fixed inset-0 top-[calc(3rem+env(safe-area-inset-top,0px))] z-30 bg-slate-950/45 transition-opacity duration-150 ${
                leftOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
              }`}
              aria-hidden="true"
            />
            <div
              aria-hidden={!leftOpen}
              inert={!leftOpen ? true : undefined}
              className={`no-print fixed top-[calc(3rem+env(safe-area-inset-top,0px))] bottom-0 left-0 z-40 shadow-2xl will-change-transform transition-[transform,visibility] duration-180 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                leftOpen ? 'translate-x-0 visible pointer-events-auto' : '-translate-x-full invisible pointer-events-none'
              }`}
            >
              {sidebarNode}
            </div>
          </>
        )}

        {/* Center Canvas (Editor or Lazy-Loaded Mastery Suite Views — instant zero-wait view switching) */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-clip">
          <Suspense fallback={<ViewChunkFallback />}>
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 flex flex-col min-w-0 min-h-0 overflow-clip will-change-transform"
            >
                {activeView === 'editor' && (
                  <SmartNoteEditor
                    note={activeNote}
                    subjectNotes={activeSubjectNotes}
                    subjects={workspace.subjects}
                    highlightedKeyword={highlightedKeyword}
                    canUndo={canUndoActiveNote}
                    canRedo={canRedoActiveNote}
                    onUndo={handleUndoNote}
                    onRedo={handleRedoNote}
                    onSelectNote={handleSelectNoteEditor}
                    onCreateNote={handleCreateDefaultNote}
                    onCreateFromTemplate={handleCreateTemplateDefault}
                    onDuplicateNote={activeNote ? handleDuplicateActiveNote : undefined}
                    onDeleteNote={activeNote ? handleDeleteActiveNote : undefined}
                    onMoveNoteToSubject={activeNote ? handleMoveActiveNote : undefined}
                    onOpenExport={handleOpenExport}
                    onImportFileNote={handleSaveGeneratedNote}
                    onUpdateNote={handleEditorUpdateNote}
                    onOpenCaptureModal={handleOpenCaptureTab}
                    onNotify={notify}
                  />
                )}

                {activeView === 'problem-solver' && (
                  <ProblemSolverView
                    activeSubjectName={activeSubject?.name || 'Math & Science'}
                    onSaveAsNote={handleSaveGeneratedNote}
                    onAwardXp={(xpDelta) =>
                      handleAwardXp(xpDelta, 'notes', activeSubject?.id || 'general', 10)
                    }
                    onNotify={notify}
                  />
                )}

                {activeView === 'research' && (
                  <ResearchFactCheckView
                    activeNote={activeNote}
                    onInsertIntoActiveNote={handleInsertBlocksToActiveNote}
                    onSaveAsNewNote={handleSaveGeneratedNote}
                    onAwardXp={(xpDelta) =>
                      handleAwardXp(xpDelta, 'notes', activeSubject?.id || 'general', 8)
                    }
                    onNotify={notify}
                  />
                )}

                {activeView === 'cheat-sheet' && (
                  <CheatSheetView
                    activeNote={activeNote}
                    allNotes={workspace.notes}
                    activeSubjectName={activeSubject?.name || 'Study Notes'}
                    onSaveAsNote={handleSaveGeneratedNote}
                    onNotify={notify}
                  />
                )}

                {activeView === 'feynman' && (
                  <FeynmanModeView
                    activeNote={activeNote}
                    allNotes={workspace.notes}
                    initialTopic={feynmanTopic}
                    onAwardXp={(xpDelta, act, sid) => handleAwardXp(xpDelta, act, sid, 15)}
                    onNotify={notify}
                  />
                )}

                {activeView === 'exam-simulator' && (
                  <ExamSimulatorView
                    subjects={workspace.subjects}
                    activeSubjectId={activeSubject?.id || ''}
                    allNotes={workspace.notes}
                    onRecordExamAttempt={handleRecordQuizAttempt}
                    onNotify={notify}
                  />
                )}

                {activeView === 'weak-spots' && (
                  <WeakSpotsPlannerView
                    subjects={workspace.subjects}
                    activeSubjectId={activeSubject?.id || ''}
                    notes={workspace.notes}
                    quizAttempts={workspace.quizAttempts}
                    onUpdateSubject={handleUpdateSubject}
                    onJumpToView={handleSwitchView}
                    onPracticeTopic={handlePracticeWeakTopic}
                  />
                )}

                {activeView === 'vault' && (
                  <FormulaVaultView
                    subjects={workspace.subjects}
                    activeSubjectId={activeSubject?.id || ''}
                    notes={workspace.notes}
                    onOpenNote={(noteId) => handleSelectNote(noteId, true)}
                  />
                )}

                {activeView === 'rubric-checker' && <RubricCheckerView activeNote={activeNote} />}

                {activeView === 'analytics' && (
                  <ProgressAnalyticsView
                    subjects={workspace.subjects}
                    notes={workspace.notes}
                    quizAttempts={workspace.quizAttempts}
                    studyLogs={workspace.studyLogs}
                    streakDays={workspace.profile.streakDays}
                    xp={workspace.profile.xp}
                  />
                )}
            </motion.div>
          </Suspense>
        </main>

        {/* Docked Right AI Study Studio (>= 1360px: Wide Laptops & Monitors, smoothly resizable) */}
        <AnimatePresence initial={false}>
          {!zenMode && rightDocked && rightOpen && (
            <motion.div
              key="desktop-right-studio"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: effectiveStudioWidth, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={
                isResizingStudio
                  ? { duration: 0 }
                  : { duration: 0.16, ease: [0.16, 1, 0.3, 1] }
              }
              className="no-print shrink-0 h-full overflow-hidden [contain:layout_style]"
            >
              {studioNode}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Slide-Over Right AI Study Studio Drawer (< 1360px: Phones, Tablets & 1280px Laptops) */}
        {!zenMode && !rightDocked && (
          <>
            <div
              onClick={handleCloseRightDrawer}
              className={`no-print fixed inset-0 top-[calc(3rem+env(safe-area-inset-top,0px))] z-30 bg-slate-950/45 transition-opacity duration-150 ${
                rightOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
              }`}
              aria-hidden="true"
            />
            <div
              aria-hidden={!rightOpen}
              inert={!rightOpen ? true : undefined}
              className={`no-print fixed top-[calc(3rem+env(safe-area-inset-top,0px))] bottom-0 right-0 max-w-[min(92vw,720px)] z-40 shadow-2xl will-change-transform transition-[transform,visibility] duration-180 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                rightOpen ? 'translate-x-0 visible pointer-events-auto' : 'translate-x-full invisible pointer-events-none'
              }`}
            >
              {studioNode}
            </div>
          </>
        )}
      </div>

      {/* Persistent Focus Timer & Study Environment Modal (stays mounted so live countdown persists) */}
      <FocusSoundboardModal
        open={focusModalOpen}
        onClose={handleCloseFocus}
        onTimerStateChange={setFocusTimer}
        atmosphere={atmosphere}
        onChangeAtmosphere={handleChangeAtmosphere}
        hapticsEnabled={hapticsEnabled}
        onToggleHaptics={handleToggleHaptics}
        onPomodoroComplete={handlePomodoroComplete}
      />

      {/* Lazy-Mounted Modals (zero idle DOM overhead when closed) */}
      <Suspense fallback={null}>
        {paletteOpen && (
          <CommandPalette
            open={paletteOpen}
            onClose={handleClosePalette}
            notes={workspace.notes}
            subjects={workspace.subjects}
            theme={workspace.profile.theme}
            trashCount={trashedNotes.length}
            onSelectNote={handleSelectNoteEditor}
            onCreateNote={handleCreateDefaultNote}
            onSwitchView={handleSwitchView}
            onToggleTheme={handleToggleThemeWithHaptic}
            onToggleZen={handleToggleZen}
            onOpenFocus={handleOpenFocus}
            onOpenCapture={handleOpenImportScan}
            onOpenExport={handleOpenExport}
            onOpenTrash={handleOpenTrash}
            onOpenShortcuts={handleOpenShortcuts}
          />
        )}

        {captureModal.open && (
          <CaptureImportModal
            open={captureModal.open}
            initialTab={captureModal.tab}
            subjectId={activeSubject?.id || workspace.subjects[0]?.id || 'subj-dsa'}
            onClose={() => setCaptureModal((prev) => ({ ...prev, open: false }))}
            onCreateNoteFromCapture={handleCreateNoteFromCapture}
          />
        )}

        {exportModalOpen && (
          <ExportShareModal
            open={exportModalOpen}
            onClose={() => setExportModalOpen(false)}
            activeNote={activeNote}
            onOpenShareImport={() => {
              setExportModalOpen(false);
              setShareModal({ open: true, bundle: null });
            }}
          />
        )}

        {shareModal.open && (
          <SharedBundleModal
            open={shareModal.open}
            bundle={shareModal.bundle}
            subjects={workspace.subjects}
            defaultSubjectId={activeSubject?.id || workspace.subjects[0]?.id || ''}
            onClose={() => {
              setShareModal({ open: false, bundle: null });
              if (window.location.hash.startsWith('#share=')) {
                window.history.replaceState({}, '', window.location.pathname);
              }
            }}
            onImport={handleImportSharedBundle}
          />
        )}

        {tourOpen && (
          <GuidedOnboardingModal
            open={tourOpen}
            onClose={handleCloseTour}
            onSelectView={handleSwitchView}
            onOpenStarterPacks={handleOpenStarterPacks}
          />
        )}

        {starterPacksOpen && (
          <StarterPackModal
            open={starterPacksOpen}
            onClose={() => setStarterPacksOpen(false)}
            onImportPack={handleImportStarterPack}
          />
        )}

        {shortcutsOpen && (
          <KeyboardShortcutsModal
            open={shortcutsOpen}
            onClose={() => setShortcutsOpen(false)}
          />
        )}

        {trashOpen && (
          <TrashBinModal
            open={trashOpen}
            onClose={() => setTrashOpen(false)}
            trashedNotes={trashedNotes}
            onRestore={(noteId) => handleRestoreNote(noteId)}
            onPermanentDelete={handlePermanentDeleteNote}
            onEmptyTrash={handleEmptyTrash}
          />
        )}

        {authModal.open && (
          <AuthPortal
            mode={authModal.mode}
            variant="modal"
            open={authModal.open}
            onModeChange={(nextMode) => setAuthModal({ open: true, mode: nextMode })}
            onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
            onSuccess={(signedInUser) => {
              setAuthModal((prev) => ({ ...prev, open: false }));
              notify(`Welcome, ${signedInUser.displayName}!`);
            }}
          />
        )}

        {accountSettingsOpen && (
          <AccountSettingsModal
            open={accountSettingsOpen}
            onClose={() => setAccountSettingsOpen(false)}
            onNotify={notify}
          />
        )}
      </Suspense>

      {/* Smooth Animated Action Toast */}
      <ActionToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
