import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileSpreadsheet,
  FolderPlus,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';
import { SUBJECT_STARTER_PACKS, SubjectStarterPack } from '../../data/starterPacks';
import type { CenterViewMode } from '../../types/workspace';

interface GuidedOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  onSelectView: (view: CenterViewMode) => void;
  onOpenStarterPacks: () => void;
}

const TOUR_STEPS = [
  {
    step: 'Step 1 of 4',
    title: 'Your Subjects & Notes Live on the Left',
    description:
      'Think of the left sidebar like your digital binder. Click any note to read or edit it, click "+ New Note" to start a page, or use "Capture" to scan a notebook photo or record a live lecture.',
    tip: 'Tip: Hover over any subject or note in the sidebar to rename or delete it cleanly.',
  },
  {
    step: 'Step 2 of 4',
    title: 'Type Naturally — or Press "/" for Smart Blocks',
    description:
      'Write in the center editor just like a clean notebook. Type "/" anywhere to insert math equations, checklists, tables, or code. Highlight any confusing sentence to get an instant plain-English explanation.',
    tip: 'Tip: Click "Split View" at the top of a note to watch YouTube or read a PDF side-by-side.',
  },
  {
    step: 'Step 3 of 4',
    title: 'Your AI Study Buddy Sits on the Right',
    description:
      'Use the right panel to chat with your notes, switch on "Socratic Hint Mode" so it guides you instead of giving spoilers, generate 3-sentence summaries, practice quizzes, flashcards, or audio overviews.',
    tip: 'Tip: Every answer stays grounded strictly in the note, folder, or subject you select.',
  },
  {
    step: 'Step 4 of 4',
    title: 'Everything You Need to Master Any Exam',
    description:
      'Switch tools on the left anytime: solve tough homework step by step, build a custom daily study schedule, print a 1-page exam cheat sheet, or take a timed mock exam.',
    tip: 'Pick any quick action below to jump straight in—you can replay this guide anytime from the top bar.',
  },
];

export function GuidedOnboardingModal({
  open,
  onClose,
  onSelectView,
  onOpenStarterPacks,
}: GuidedOnboardingModalProps) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const current = TOUR_STEPS[stepIdx];
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Start Welcome Guide"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 480, damping: 34 }}
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#111722] border border-[#DCE3EC] dark:border-[#222C3E] p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
              <Compass className="w-4 h-4" />
              <span>Welcome Guide · {current.step}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-950 dark:text-white mt-1">
              {current.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close welcome guide"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white active:scale-90 transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="grid grid-cols-4 gap-1.5">
          {TOUR_STEPS.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Go to step ${idx + 1}`}
              onClick={() => setStepIdx(idx)}
              className={`h-1.5 rounded-full transition-colors cursor-pointer ${
                idx <= stepIdx ? 'bg-[#3F9E14] dark:bg-[#80FF3B]' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={stepIdx}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {current.description}
            </p>

            <div className="p-3 rounded-xl bg-[#F6F8FB] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#1E2738] text-xs text-slate-600 dark:text-slate-300">
              {current.tip}
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Final Step Quick Action Picker */}
        {isLast && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectView('problem-solver');
              }}
              className="flex items-center gap-2 p-2.5 rounded-xl border border-[#DCE3EC] dark:border-[#243044] hover:border-[#3F9E14] text-left text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <Calculator className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
              <span>Try Problem Solver</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStarterPacks();
              }}
              className="flex items-center gap-2 p-2.5 rounded-xl border border-[#DCE3EC] dark:border-[#243044] hover:border-[#3F9E14] text-left text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <FolderPlus className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
              <span>Load Subject Pack</span>
            </button>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-[#E5ECF4] dark:border-[#1E2738]">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => i - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#DCE3EC] dark:border-[#243044] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setStepIdx((i) => i + 1);
                }
              }}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              <span>{isLast ? 'Start Studying' : 'Next'}</span>
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

interface StarterPackModalProps {
  open: boolean;
  onClose: () => void;
  onImportPack: (packId: SubjectStarterPack['id']) => void;
}

export function StarterPackModal({ open, onClose, onImportPack }: StarterPackModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Subject Starter Packs"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 480, damping: 34 }}
        className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#111722] border border-[#DCE3EC] dark:border-[#222C3E] p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
              <Layers className="w-4 h-4" />
              <span>Quick Getting-Started Packs</span>
            </div>
            <h2 className="text-lg font-bold text-slate-950 dark:text-white mt-0.5">
              Load a Ready-Made Subject Into Your Workspace
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Each pack adds a subject folder, structured study note with equations or tables, and
              starter flashcards so you can practice immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close starter packs"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {SUBJECT_STARTER_PACKS.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => {
                onImportPack(pack.id);
                onClose();
              }}
              className="group text-left p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#222C3E] hover:border-[#3F9E14] dark:hover:border-[#80FF3B] transition-colors space-y-2 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{pack.shortLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#3F9E14] dark:group-hover:text-[#80FF3B]" />
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">{pack.title}</div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {pack.description}
              </p>
              <div className="text-[11px] text-slate-500 pt-1">
                {pack.sampleTopics.join(' · ')}
              </div>
            </button>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}

interface QuickStartActionStripProps {
  onDismiss: () => void;
  onSelectView: (view: CenterViewMode) => void;
  onOpenCapture: () => void;
  onOpenStarterPacks: () => void;
}

export function QuickStartActionStrip({
  onDismiss,
  onSelectView,
  onOpenCapture,
  onOpenStarterPacks,
}: QuickStartActionStripProps) {
  return (
    <div className="no-print landscape-compact-hide shrink-0 border-b border-[#DCE3EC] dark:border-[#1E2738] bg-[#F8FAFC] dark:bg-[#0C1119] px-3 sm:px-4 py-1.5 sm:py-2">
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1 whitespace-nowrap shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
            <span>Quick Start:</span>
          </span>
          <button
            type="button"
            onClick={onOpenCapture}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B]" />
            <span>Scan Photo / Lecture</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectView('problem-solver')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Calculator className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B]" />
            <span>Solve a Problem</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectView('weak-spots')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarClock className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B]" />
            <span>Build Study Plan</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectView('cheat-sheet')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B]" />
            <span>1-Page Cheat Sheet</span>
          </button>
          <button
            type="button"
            onClick={onOpenStarterPacks}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B]" />
            <span>Starter Packs</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          title="Hide quick start bar"
          className="text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0 pl-1"
        >
          Hide
        </button>
      </div>
    </div>
  );
}
