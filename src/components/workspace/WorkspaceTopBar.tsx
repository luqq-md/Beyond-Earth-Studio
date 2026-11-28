import { memo, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  Download,
  Home,
  Keyboard,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  MoreHorizontal,
  Search,
  Sparkles,
  Sun,
  Timer,
  Vibrate,
} from 'lucide-react';
import {
  STUDY_ATMOSPHERES,
  type StudyAtmosphereId,
} from '../../services/atmosphere';
import { haptics } from '../../services/haptics';
import type { CenterViewMode, Note, Subject } from '../../types/workspace';
import { formatTimerClock } from '../../utils/workspaceHelpers';
import type { FocusTimerSnapshot } from './FocusSoundboardModal';
import { AIBuddyTriggerIcon, StudyToolsTriggerIcon } from './WorkspaceBrandIcons';

const ATMOSPHERE_SHORT_LABELS: Record<StudyAtmosphereId, string> = {
  clean: 'Clean',
  alpine: 'Alpine',
  library: 'Library',
  aurora: 'Aurora',
};

interface WorkspaceTopBarProps {
  subjects: Subject[];
  activeSubject: Subject | null;
  activeNote: Note | null;
  activeView: CenterViewMode;
  activeViewLabel: string;
  saveStatus: 'saved' | 'saving';
  theme: 'light' | 'dark';
  zenMode: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  canGoBackInWorkspace: boolean;
  canGoForward: boolean;
  backTooltip: string;
  forwardTooltip: string;
  completedChecklistCount: number;
  totalChecklistCount: number;
  coachOpen: boolean;
  focusTimer?: FocusTimerSnapshot;
  atmosphere?: StudyAtmosphereId;
  hapticsEnabled?: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  onGoHome: () => void;
  onSelectSubject: (subjectId: string) => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenCommandPalette: () => void;
  onToggleCoach: () => void;
  onOpenStarterPacks?: () => void;
  onOpenShortcuts: () => void;
  onOpenTour: () => void;
  onOpenFocus: () => void;
  onOpenExport: () => void;
  onToggleZen: () => void;
  onToggleTheme: () => void;
  onChangeAtmosphere?: (id: StudyAtmosphereId) => void;
  onToggleHaptics?: () => void;
  onCloseMobileDrawers?: () => void;
}

export const WorkspaceTopBar = memo(function WorkspaceTopBar({
  subjects,
  activeSubject,
  activeNote,
  activeView,
  activeViewLabel,
  saveStatus,
  theme,
  zenMode,
  leftOpen,
  rightOpen,
  canGoBackInWorkspace,
  canGoForward,
  backTooltip,
  forwardTooltip,
  completedChecklistCount,
  totalChecklistCount,
  coachOpen,
  focusTimer,
  atmosphere = 'alpine',
  hapticsEnabled = true,
  onGoBack,
  onGoForward,
  onGoHome,
  onSelectSubject,
  onToggleLeft,
  onToggleRight,
  onOpenCommandPalette,
  onToggleCoach,
  onOpenStarterPacks,
  onOpenShortcuts,
  onOpenTour,
  onOpenFocus,
  onOpenExport,
  onToggleZen,
  onToggleTheme,
  onChangeAtmosphere,
  onToggleHaptics,
  onCloseMobileDrawers,
}: WorkspaceTopBarProps) {
  const [subjectMenuOpen, setSubjectMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const subjectMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!subjectMenuOpen && !moreMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (subjectMenuOpen && subjectMenuRef.current && !subjectMenuRef.current.contains(target)) {
        setSubjectMenuOpen(false);
      }
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSubjectMenuOpen(false);
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [subjectMenuOpen, moreMenuOpen]);

  return (
    <header className="no-print relative h-12 shrink-0 px-2 sm:px-3.5 border-b border-[#DCE3EC]/90 dark:border-[#1E2738]/90 bg-[var(--be-env-chrome)] transition-colors duration-300 flex items-center justify-between gap-2 z-[45]">
      {/* LEFT ZONE: Strictly bounded flex-1 min-w-0 so it NEVER collides with right controls */}
      <div className="flex-1 min-w-0 flex items-center gap-1 sm:gap-1.5">
        {!zenMode && (
          <button
            type="button"
            onClick={onToggleLeft}
            aria-expanded={leftOpen}
            title={leftOpen ? 'Hide Study Tools & Subjects' : 'Open Study Tools & Subjects'}
            aria-label={leftOpen ? 'Hide Study Tools and Subjects' : 'Open Study Tools and Subjects'}
            className={`group inline-flex items-center justify-center gap-1.5 h-9 min-w-[36px] sm:h-8 sm:min-w-0 px-2 rounded-lg border text-xs font-semibold cursor-pointer transition-all duration-150 active:scale-95 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
              leftOpen
                ? 'border-[#B9E2A8] dark:border-[#26462A] bg-[#EEF7EA] dark:bg-[#132316] text-slate-900 dark:text-white shadow-2xs'
                : 'border-[#DCE3EC] dark:border-[#222C3E] bg-[#F8FAFC] dark:bg-[#131A26] text-slate-700 dark:text-slate-200 hover:border-[#3F9E14]/60 dark:hover:border-[#80FF3B]/50 hover:bg-white dark:hover:bg-[#182233]'
            }`}
          >
            <StudyToolsTriggerIcon active={leftOpen} className="w-4 h-4 shrink-0" />
            <span className="hidden xl:inline">Tools</span>
          </button>
        )}

        {/* Official-App Style Top Back & Forward Cluster (compact Back on mobile, Back+Forward on sm+) */}
        <div
          className="inline-flex items-center rounded-lg border border-[#DCE3EC] dark:border-[#222C3E] bg-[#F8FAFC] dark:bg-[#131A26] p-0.5 shrink-0"
          role="group"
          aria-label="History navigation"
        >
          <button
            type="button"
            onClick={() => {
              haptics.soft();
              onGoBack();
            }}
            title={`${backTooltip} (Alt + ←)`}
            aria-label={backTooltip}
            className="inline-flex items-center justify-center gap-1 h-8 min-w-[32px] sm:h-7 sm:min-w-0 px-1.5 sm:px-2 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#1D2738] hover:text-slate-950 dark:hover:text-white transition-all duration-150 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">
              {canGoBackInWorkspace ? 'Back' : 'Home'}
            </span>
          </button>

          <span
            aria-hidden="true"
            className="hidden sm:inline-block w-px h-3.5 bg-[#DCE3EC] dark:bg-[#243044] mx-0.5"
          />

          <button
            type="button"
            onClick={() => {
              haptics.soft();
              onGoForward();
            }}
            disabled={!canGoForward}
            title={canGoForward ? `${forwardTooltip} (Alt + →)` : 'No forward page'}
            aria-label={canGoForward ? forwardTooltip : 'No forward page'}
            className="hidden sm:inline-flex p-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#1D2738] hover:text-slate-950 dark:hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-all duration-150 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Clickable Official-App Breadcrumb Trail (gracefully truncates on every viewport width) */}
        <nav
          aria-label="Workspace breadcrumb"
          className="flex items-center gap-1 text-xs min-w-0 flex-1 ml-0.5"
        >
          <button
            type="button"
            onClick={onGoHome}
            title="Return to Home Page"
            aria-label="Return to Home Page"
            className="hidden lg:inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#172030] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
          >
            <Home className="w-3.5 h-3.5" />
          </button>
          <span className="hidden lg:inline text-slate-300 dark:text-slate-700 select-none shrink-0">
            /
          </span>

          {/* Interactive Subject Switcher Dropdown (shrinkable so it NEVER spills into right toolbar) */}
          <div className="relative min-w-0 max-w-full sm:max-w-[190px]" ref={subjectMenuRef}>
            <button
              type="button"
              onClick={() => {
                haptics.soft();
                onCloseMobileDrawers?.();
                setSubjectMenuOpen((v) => !v);
                setMoreMenuOpen(false);
              }}
              aria-expanded={subjectMenuOpen}
              title="Switch active subject"
              className="w-full inline-flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-md font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#172030] transition-colors cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
            >
              <span className="truncate">{activeSubject?.name || 'Study Studio'}</span>
              <ChevronDown
                className={`w-3 h-3 text-slate-400 shrink-0 transition-transform duration-150 ${
                  subjectMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence>
              {subjectMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute left-0 top-full mt-1.5 w-60 max-w-[calc(100vw-6.5rem)] sm:max-w-[calc(100vw-1.5rem)] max-h-[min(70dvh,320px)] overflow-y-auto overscroll-contain rounded-xl border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#111827] shadow-2xl py-1.5 z-50 origin-top-left"
                >
                  <div className="px-3 py-1 text-[11px] font-medium text-slate-400">
                    Switch Subject
                  </div>
                  {subjects.map((subj) => {
                    const isCurrent = subj.id === activeSubject?.id;
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onSelectSubject(subj.id);
                          setSubjectMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs text-left transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-[#EEF6EA] dark:bg-[#152518] text-[#2E7D10] dark:text-[#80FF3B] font-semibold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172030]'
                        }`}
                      >
                        <span className="truncate">{subj.name}</span>
                        {isCurrent && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <span className="hidden md:inline text-slate-300 dark:text-slate-700 select-none shrink-0">
            /
          </span>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Click to jump to any note or tool (⌘K)"
            className="hidden md:inline-block px-1.5 py-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#172030] transition-colors truncate cursor-pointer min-w-0 max-w-[220px] xl:max-w-[300px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
          >
            {activeView === 'editor' ? activeNote?.title?.trim() || 'Untitled' : activeViewLabel}
          </button>
        </nav>
      </div>

      {/* RIGHT ZONE: Minimal, executive progressive disclosure */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Quiet Auto-Save Status (only shown on wide screens or while saving) */}
        <span
          title={
            saveStatus === 'saving'
              ? 'Auto-saving your latest changes...'
              : 'All notes safely saved'
          }
          className={`items-center gap-1 px-1.5 py-1 text-[11px] font-medium text-slate-400 whitespace-nowrap ${
            saveStatus === 'saving' ? 'hidden sm:inline-flex' : 'hidden 2xl:inline-flex'
          }`}
        >
          {saveStatus === 'saving' ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin text-[#3F9E14] dark:text-[#80FF3B]" />
              <span>Saving</span>
            </>
          ) : (
            <>
              <Check className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B] be-check-pop" />
              <span>Saved</span>
            </>
          )}
        </span>

        {/* Quick Search Trigger (Desktop) */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Search notes, formulas, and tools (⌘K)"
          className="group hidden lg:inline-flex items-center gap-2 h-8 px-2.5 rounded-lg border border-[#DCE3EC] dark:border-[#222C3E] bg-[#F8FAFC] dark:bg-[#131A26] text-xs text-slate-500 dark:text-slate-400 hover:border-[#3F9E14]/50 dark:hover:border-[#80FF3B]/45 hover:text-slate-800 dark:hover:text-slate-200 active:scale-[0.97] transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
        >
          <Search className="w-3.5 h-3.5 transition-transform duration-150 group-hover:scale-110" />
          <span className="hidden xl:inline">Search</span>
          <kbd className="font-mono text-[10px] text-slate-400">⌘K</kbd>
        </button>

        {/* Focus Timer & Study Environment */}
        <button
          type="button"
          onClick={onOpenFocus}
          title={
            focusTimer?.running
              ? `Focus timer running (${formatTimerClock(focusTimer.secondsLeft)}) — click to open controls`
              : 'Focus timer, ambient sounds & study environment'
          }
          className={`group items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium active:scale-[0.96] transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
            focusTimer?.running
              ? 'inline-flex bg-[#EEF6EA] dark:bg-[#142516] text-[#2E7D10] dark:text-[#80FF3B] font-semibold'
              : 'hidden sm:inline-flex text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172030]'
          }`}
        >
          <Timer className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B] transition-transform duration-180 group-hover:-rotate-12" />
          <span className={focusTimer?.running ? 'font-mono-tabular' : ''}>
            {focusTimer?.running ? formatTimerClock(focusTimer.secondsLeft) : 'Focus'}
          </span>
        </button>

        {/* Light / Dark Mode Switch with Crisp Rotational Crossfade */}
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to Bright Mode' : 'Switch to Dark Mode'}
          aria-label={theme === 'dark' ? 'Switch to Bright Mode' : 'Switch to Dark Mode'}
          aria-pressed={theme === 'dark'}
          className="hidden sm:inline-flex items-center justify-center gap-1.5 h-8 px-2 rounded-lg border border-transparent hover:border-[#DCE3EC] dark:hover:border-[#243044] text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172030] active:scale-95 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
        >
          <AnimatePresence mode="wait" initial={false}>
            {theme === 'dark' ? (
              <motion.span
                key="theme-sun"
                initial={{ opacity: 0, rotate: -70, scale: 0.65 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 70, scale: 0.65 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center justify-center"
              >
                <Sun className="w-4 h-4 text-amber-400" />
              </motion.span>
            ) : (
              <motion.span
                key="theme-moon"
                initial={{ opacity: 0, rotate: 70, scale: 0.65 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: -70, scale: 0.65 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center justify-center"
              >
                <Moon className="w-4 h-4" />
              </motion.span>
            )}
          </AnimatePresence>
          <span className="hidden lg:inline text-xs font-medium">
            {theme === 'dark' ? 'Bright' : 'Dark'}
          </span>
        </button>

        {/* Clean "More Tools" Menu (Export, Zen Mode, Welcome Guide, Shortcuts — always accessible without crowding top bar) */}
        <div className="relative" ref={moreMenuRef}>
          <button
            type="button"
            onClick={() => {
              haptics.soft();
              onCloseMobileDrawers?.();
              setMoreMenuOpen((v) => !v);
              setSubjectMenuOpen(false);
            }}
            aria-expanded={moreMenuOpen}
            aria-label="More workspace tools"
            title="Export, Zen Mode, Welcome Guide & Shortcuts"
            className={`inline-flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-lg cursor-pointer active:scale-90 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
              moreMenuOpen
                ? 'bg-slate-100 dark:bg-[#172030] text-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#172030]'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          <AnimatePresence>
            {moreMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="absolute right-0 top-full mt-1.5 w-64 max-w-[calc(100vw-1rem)] max-h-[min(78dvh,450px)] overflow-y-auto overscroll-contain rounded-xl border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#111827] shadow-2xl py-1.5 z-50 text-xs origin-top-right"
              >
                <div className="px-3.5 py-1.5 flex items-center justify-between border-b border-[#EEF2F6] dark:border-[#1E293B] text-[11px] text-slate-400">
                  <span>Workspace Tools</span>
                <span className="inline-flex items-center gap-1">
                  {saveStatus === 'saving' ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin text-[#3F9E14] dark:text-[#80FF3B]" />
                      <span>Saving</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B]" />
                      <span>Saved</span>
                    </>
                  )}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onOpenCommandPalette();
                }}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Search className="w-3.5 h-3.5 text-slate-400" />
                  <span>Search Notes &amp; Tools</span>
                </span>
                <kbd className="font-mono text-[10px] text-slate-400">⌘K</kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onGoHome();
                }}
                className="lg:hidden w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
              >
                <Home className="w-3.5 h-3.5 text-slate-400" />
                <span>Home Page</span>
              </button>

              {canGoForward && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onGoForward();
                  }}
                  className="sm:hidden w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">{forwardTooltip}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onToggleCoach();
                }}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                  <span>{coachOpen ? 'Hide Study Roadmap' : 'Study Roadmap'}</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {completedChecklistCount}/{totalChecklistCount}
                </span>
              </button>

              {onOpenStarterPacks && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onOpenStarterPacks();
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                  <span>Subject Starter Packs</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onOpenFocus();
                }}
                className="sm:hidden w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
              >
                <Timer className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                <span>Focus &amp; Environment</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onOpenExport();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-400" />
                <span>Export &amp; Share Link</span>
              </button>

              {onChangeAtmosphere && (
                <div className="px-3.5 py-2 my-1 border-y border-[#EEF2F6] dark:border-[#1E293B]">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      Study Environment
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {STUDY_ATMOSPHERES.find((a) => a.id === atmosphere)?.name || 'Alpine Horizon'}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Quick study environment switcher"
                    className="grid grid-cols-4 gap-1.5"
                  >
                    {STUDY_ATMOSPHERES.map((presetItem) => {
                      const active = atmosphere === presetItem.id;
                      return (
                        <button
                          key={presetItem.id}
                          type="button"
                          aria-pressed={active}
                          aria-label={presetItem.name}
                          title={`${presetItem.name} — ${presetItem.subtitle}`}
                          onClick={() => {
                            haptics.toggle();
                            onChangeAtmosphere(presetItem.id);
                          }}
                          className={`group flex flex-col items-center gap-1 p-1 rounded-lg border transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
                            active
                              ? 'border-[#3F9E14] dark:border-[#80FF3B] bg-[#EEF7EA] dark:bg-[#132517]'
                              : 'border-[#DCE3EC] dark:border-[#222C3E] hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="w-full h-3.5 rounded-[4px] border border-black/10 block dark:hidden"
                            style={{ background: presetItem.swatchLight }}
                          />
                          <span
                            aria-hidden="true"
                            className="w-full h-3.5 rounded-[4px] border border-white/15 hidden dark:block"
                            style={{ background: presetItem.swatchDark }}
                          />
                          <span
                            className={`text-[10px] leading-none font-medium ${
                              active
                                ? 'text-[#2E7D10] dark:text-[#80FF3B] font-semibold'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {ATMOSPHERE_SHORT_LABELS[presetItem.id]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {!onChangeAtmosphere && (
                <div className="my-1 border-t border-[#EEF2F6] dark:border-[#1E293B]" />
              )}

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onToggleZen();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
              >
                {zenMode ? (
                  <Minimize2 className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>{zenMode ? 'Exit Zen Mode' : 'Distraction-Free Zen Mode'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onToggleTheme();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>{theme === 'dark' ? 'Switch to Bright Mode' : 'Switch to Dark Mode'}</span>
              </button>

              {onToggleHaptics && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleHaptics();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Vibrate
                      className={`w-3.5 h-3.5 ${
                        hapticsEnabled ? 'text-[#3F9E14] dark:text-[#80FF3B]' : 'text-slate-400'
                      }`}
                    />
                    <span>Haptic Feedback</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    {hapticsEnabled ? 'On' : 'Off'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onOpenTour();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-slate-400" />
                <span>Beginner Welcome Guide</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onOpenShortcuts();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5 text-slate-400" />
                <span>Keyboard Shortcuts</span>
              </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Signature AI Buddy & Chatbot Studio Toggle (Always visible & unmistakably distinct) */}
        {!zenMode && (
          <button
            type="button"
            onClick={onToggleRight}
            aria-expanded={rightOpen}
            title={
              rightOpen
                ? 'Hide AI Study Buddy (Chat, Summary, Quiz, Map & Voice)'
                : 'Open AI Study Buddy (Chat, Summary, Quiz, Map & Voice)'
            }
            aria-label={
              rightOpen
                ? 'Hide AI Study Buddy and Chatbot'
                : 'Open AI Study Buddy and Chatbot'
            }
            className={`group inline-flex items-center justify-center gap-1.5 h-9 min-w-[36px] sm:h-8 sm:min-w-0 px-2 md:px-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-all duration-150 active:scale-95 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
              rightOpen
                ? 'border-slate-900 dark:border-[#80FF3B]/50 bg-slate-900 dark:bg-[#142516] text-white dark:text-[#80FF3B] shadow-2xs'
                : 'border-[#B9E2A8] dark:border-[#26462A] bg-[#EEF7EA] dark:bg-[#132018] text-slate-900 dark:text-slate-100 hover:border-[#3F9E14] dark:hover:border-[#80FF3B] hover:bg-[#E4F4DD] dark:hover:bg-[#182B1E]'
            }`}
          >
            <AIBuddyTriggerIcon active={rightOpen} onDark={rightOpen} className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">AI Buddy</span>
          </button>
        )}
      </div>
    </header>
  );
});
