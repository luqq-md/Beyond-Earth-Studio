import { memo } from 'react';
import { ArrowRight, CheckCircle2, Circle, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { CenterViewMode } from '../../types/workspace';

export interface StudyCoachStep {
  id: string;
  title: string;
  description: string;
  actionLabel: string;
  done: boolean;
  onAction: () => void;
}

interface NextStepCoachBarProps {
  steps: StudyCoachStep[];
  onClose: () => void;
  onJumpView: (view: CenterViewMode) => void;
}

export const NextStepCoachBar = memo(function NextStepCoachBar({
  steps,
  onClose,
  onJumpView,
}: NextStepCoachBarProps) {
  const completedCount = steps.filter((s) => s.done).length;
  const pct = Math.round((completedCount / Math.max(steps.length, 1)) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="no-print shrink-0 max-h-[55dvh] overflow-y-auto overscroll-contain border-b border-[#DCE3EC] dark:border-[#1E2738] bg-[#F6FAF4] dark:bg-[#101824] px-3.5 sm:px-6 py-3"
    >
      <div className="max-w-5xl mx-auto space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
              Your Study Roadmap — Do These In Order
            </h2>
            <span className="font-mono-tabular text-xs font-semibold text-[#2E7D10] dark:text-[#80FF3B] shrink-0">
              {completedCount} of {steps.length} done ({pct}%)
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onJumpView('research');
                onClose();
              }}
              className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-[#2E7D10] dark:text-[#80FF3B] hover:underline cursor-pointer"
            >
              <span>Fact-Check on Web</span>
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close study roadmap"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean thin progress bar */}
        <div className="h-1.5 w-full rounded-full bg-[#DCE8D8] dark:bg-[#1C2838] overflow-hidden">
          <div
            className="h-full bg-[#3F9E14] dark:bg-[#80FF3B] transition-transform duration-300 origin-left"
            style={{ transform: `scaleX(${Math.max(pct / 100, 0.04)})` }}
          />
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {steps.map((step, idx) => (
            <motion.button
              key={step.id}
              type="button"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => {
                step.onAction();
                onClose();
              }}
              className={`group text-left rounded-xl border p-3 transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
                step.done
                  ? 'border-[#CBE4C1] dark:border-[#233E25] bg-white/80 dark:bg-[#121D28]'
                  : 'border-[#DCE3EC] dark:border-[#222C3E] bg-white dark:bg-[#131B29] hover:border-[#3F9E14] dark:hover:border-[#80FF3B]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-mono-tabular font-semibold text-slate-400">
                  Step {idx + 1}
                </span>
                {step.done ? (
                  <CheckCircle2 className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B] shrink-0 be-check-pop" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                )}
              </div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white mt-1">
                {step.title}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {step.description}
              </p>
              <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E7D10] dark:text-[#80FF3B] group-hover:translate-x-0.5 transition-transform">
                <span>{step.actionLabel}</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            </motion.button>
          ))}
        </div>
      </div>
    </motion.div>
  );
});
