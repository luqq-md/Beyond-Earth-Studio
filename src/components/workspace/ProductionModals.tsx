import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  Keyboard,
  Trash2,
  RotateCcw,
  AlertCircle,
  FileText,
  Layers,
} from 'lucide-react';
import { TrashedNoteEntry } from '../../types/workspace';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: {
  title: string;
  items: { keys: string[]; description: string }[];
}[] = [
  {
    title: 'Navigation & Search',
    items: [
      { keys: ['Alt', '← / →'], description: 'Go Back or Forward through your workspace history' },
      { keys: ['⌘ / Ctrl', 'K'], description: 'Full-text search across all notes, headings, and tools' },
      { keys: ['⌘ / Ctrl', '\\'], description: 'Toggle distraction-free Zen Focus mode' },
      { keys: ['?'], description: 'Open or close this keyboard shortcuts guide' },
      { keys: ['Esc'], description: 'Close active popups, menus, or command search' },
    ],
  },
  {
    title: 'Note Editor',
    items: [
      { keys: ['⌘ / Ctrl', 'Z'], description: 'Undo your last note block change' },
      { keys: ['⌘ / Ctrl', 'Shift', 'Z'], description: 'Redo an undone note change' },
      { keys: ['/'], description: 'Open Slash Menu to insert headings, formulas, callouts, or AI' },
      { keys: ['Alt', '↑ / ↓'], description: 'Move the focused block up or down in the note' },
    ],
  },
];

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  open,
  onClose,
}) => {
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
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 480, damping: 34 }}
        className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-white dark:bg-[#111827] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B]">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="rounded-lg p-1.5 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-2.5">
                {group.title}
              </p>
              <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] rounded-lg border border-[#E2E8F0] dark:border-[#1E293B]">
                {group.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs"
                  >
                    <span className="text-[#334155] dark:text-[#CBD5E1]">{item.description}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((key, kIdx) => (
                        <kbd
                          key={kIdx}
                          className="rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0B1220] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#0F172A] dark:text-[#E2E8F0]"
                        >
                          {key}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0B1220] flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
          <span>Tip: Drag & drop .md, .txt, .pdf, or photo files onto your note editor anytime.</span>
          <button
            type="button"
            onClick={onClose}
            className="font-semibold text-[#3F9E14] dark:text-[#80FF3B] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] rounded px-1"
          >
            Done
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

interface TrashBinModalProps {
  open: boolean;
  onClose: () => void;
  trashedNotes: TrashedNoteEntry[];
  onRestore: (noteId: string) => void;
  onPermanentDelete: (noteId: string) => void;
  onEmptyTrash: () => void;
}

export const TrashBinModal: React.FC<TrashBinModalProps> = ({
  open,
  onClose,
  trashedNotes,
  onRestore,
  onPermanentDelete,
  onEmptyTrash,
}) => {
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmEmpty(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Trash Bin"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 480, damping: 34 }}
        className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-white dark:bg-[#111827] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B]">
          <div className="flex items-center gap-2.5">
            <Trash2 className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Trash Bin ({trashedNotes.length})
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Deleted notes stay here with their flashcards so you can restore them in one click.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Trash Bin"
            className="rounded-lg p-1.5 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {trashedNotes.length === 0 ? (
            <div className="py-10 text-center">
              <Trash2 className="w-8 h-8 text-[#94A3B8] mx-auto mb-2.5 opacity-60" />
              <p className="text-sm font-medium text-[#334155] dark:text-[#CBD5E1]">
                Your Trash Bin is empty
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                Whenever you delete a note, it moves here safely first instead of disappearing forever.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <AnimatePresence initial={false}>
                {trashedNotes.map((entry) => {
                  const deletedDate = new Date(entry.deletedAt).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  return (
                    <motion.div
                      key={entry.note.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -16, scale: 0.96 }}
                      transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0B1220] px-3.5 py-3"
                    >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
                        <p className="text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] truncate">
                          {entry.note.title || 'Untitled Note'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                        <span>{entry.note.folder}</span>
                        <span>Deleted {deletedDate}</span>
                        {entry.flashcards.length > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono-tabular">
                            <Layers className="w-3 h-3" />
                            {entry.flashcards.length} flashcard
                            {entry.flashcards.length === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRestore(entry.note.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] dark:hover:bg-[#95ff5c] text-white dark:text-zinc-950 text-xs font-semibold px-3 py-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => onPermanentDelete(entry.note.id)}
                        title="Delete permanently"
                        aria-label={`Delete ${entry.note.title} permanently`}
                        className="rounded-lg border border-[#E2E8F0] dark:border-[#334155] p-1.5 text-[#64748B] hover:text-[#DC2626] hover:border-[#FCA5A5] dark:hover:text-[#F87171] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0B1220] flex items-center justify-between gap-3">
          {trashedNotes.length > 0 ? (
            confirmEmpty ? (
              <div className="flex items-center gap-2 text-xs">
                <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
                <span className="text-[#991B1B] dark:text-[#FCA5A5] font-medium">
                  Permanently remove all {trashedNotes.length} notes?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onEmptyTrash();
                    setConfirmEmpty(false);
                  }}
                  className="rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white px-2.5 py-1 font-medium transition-colors"
                >
                  Yes, empty
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmEmpty(false)}
                  className="rounded-md border border-[#CBD5E1] dark:border-[#334155] px-2.5 py-1 text-[#475569] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmEmpty(true)}
                className="text-xs font-medium text-[#DC2626] dark:text-[#F87171] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] rounded px-1"
              >
                Empty Trash
              </button>
            )
          ) : (
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Safe delete protection active
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#111827] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] px-3.5 py-1.5 text-xs font-medium text-[#0F172A] dark:text-[#E2E8F0] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            Close
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
