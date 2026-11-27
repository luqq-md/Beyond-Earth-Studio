import { AnimatePresence, motion } from 'motion/react';
import { Check, X } from 'lucide-react';

export interface ToastItem {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ActionToastProps {
  toast: ToastItem | null;
  onDismiss: () => void;
}

export function ActionToast({ toast, onDismiss }: ActionToastProps) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: 16, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 480, damping: 32 }}
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 left-1/2 -translate-x-1/2 z-50 overflow-hidden flex items-center gap-2.5 pl-3 pr-3.5 py-2.5 rounded-xl bg-slate-900/95 dark:bg-[#131C2B]/95 backdrop-blur-md text-white border border-slate-800 dark:border-[#293750] text-xs font-medium shadow-2xl max-w-[92vw]"
        >
          <span
            aria-hidden="true"
            className="be-check-pop w-4 h-4 rounded-full bg-[#80FF3B]/18 text-[#80FF3B] flex items-center justify-center shrink-0"
          >
            <Check className="w-2.5 h-2.5 stroke-[2.75]" />
          </span>

          <span className="truncate">{toast.message}</span>

          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                onDismiss();
              }}
              className="px-2.5 py-1 rounded-md bg-[#80FF3B] text-zinc-950 font-semibold hover:bg-[#99ff5f] active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#80FF3B]"
            >
              {toast.actionLabel}
            </button>
          )}

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="p-0.5 rounded text-slate-400 hover:text-white active:scale-90 transition-all cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          <span
            aria-hidden="true"
            className="be-toast-progress absolute bottom-0 left-0 right-0 h-[2px] bg-[#80FF3B]/75 pointer-events-none"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
