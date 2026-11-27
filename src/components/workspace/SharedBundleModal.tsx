import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { BookOpen, Download, Layers, Link2, X } from 'lucide-react';
import { decodeSharedBundle, SharedStudyBundle } from '../../services/workspaceStorage';
import { LatexBlock, RichMathText } from './LatexBlock';
import type { Subject } from '../../types/workspace';

interface SharedBundleModalProps {
  open: boolean;
  bundle: SharedStudyBundle | null;
  subjects: Subject[];
  defaultSubjectId: string;
  onClose: () => void;
  onImport: (bundle: SharedStudyBundle, targetSubjectId: string) => void;
}

export function SharedBundleModal({
  open,
  bundle,
  subjects,
  defaultSubjectId,
  onClose,
  onImport,
}: SharedBundleModalProps) {
  const [targetSubjectId, setTargetSubjectId] = useState(defaultSubjectId || subjects[0]?.id || '');
  const [pastedLink, setPastedLink] = useState('');
  const [manualBundle, setManualBundle] = useState<SharedStudyBundle | null>(null);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  useEffect(() => {
    if (defaultSubjectId) setTargetSubjectId(defaultSubjectId);
  }, [defaultSubjectId]);

  useEffect(() => {
    if (!open) {
      setManualBundle(null);
      setPastedLink('');
      setDecodeError(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeBundle = bundle ?? manualBundle;
  const resolvedSubjectId =
    subjects.some((s) => s.id === targetSubjectId) ? targetSubjectId : subjects[0]?.id || '';

  const handleParsePasted = () => {
    setDecodeError(null);
    const raw = pastedLink.trim();
    const hashIdx = raw.indexOf('#share=');
    const payload = hashIdx >= 0 ? raw.slice(hashIdx + 7) : raw;
    const decoded = decodeSharedBundle(payload);
    if (!decoded) {
      setDecodeError('Could not read that study-group link. Paste the full link or bundle code.');
      return;
    }
    setManualBundle(decoded);
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Shared Study-Group Bundle"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 480, damping: 34 }}
        className="w-full max-w-2xl max-h-[86dvh] flex flex-col rounded-2xl bg-white dark:bg-[#111722] border border-[#DCE3EC] dark:border-[#222C3E] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#DCE3EC] dark:border-[#1E2738] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Link2 className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {activeBundle ? 'Shared Study-Group Note Preview' : 'Open Shared Study-Group Link'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shared link modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!activeBundle ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Paste a study-group share link copied from Beyond Earth Study Studio to preview and
                import the note and its flashcards directly into your workspace.
              </p>
              <textarea
                rows={3}
                value={pastedLink}
                onChange={(e) => setPastedLink(e.target.value)}
                placeholder="Paste https://.../workspace#share=... link here"
                className="w-full rounded-xl p-3 font-mono text-xs bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#3F9E14]"
              />
              {decodeError && (
                <div className="text-xs text-red-600 dark:text-red-400">{decodeError}</div>
              )}
              <button
                type="button"
                disabled={!pastedLink.trim()}
                onClick={handleParsePasted}
                className="px-4 py-2 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-45 cursor-pointer"
              >
                Preview Shared Bundle
              </button>
            </div>
          ) : (
            <>
              {/* Summary Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E7EDF5] dark:border-[#1E2738]">
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                    {activeBundle.note.title}
                  </h3>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5" />
                      <span className="font-mono-tabular">
                        {activeBundle.note.blocks.length} blocks
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5" />
                      <span className="font-mono-tabular">
                        {activeBundle.flashcards.length} flashcards
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Folder: {activeBundle.note.folder}</span>
                  </div>
                </div>
              </div>

              {/* Read-Only Preview */}
              <div className="rounded-xl p-4 bg-[#F8FAFC] dark:bg-[#0C121B] border border-[#E2E8F0] dark:border-[#1E2738] space-y-2.5 max-h-64 overflow-y-auto">
                {activeBundle.note.blocks.map((block) => (
                  <div key={block.id} className="text-xs text-slate-700 dark:text-slate-200">
                    {block.type === 'heading' ? (
                      <div className="text-sm font-semibold text-slate-900 dark:text-white pt-1">
                        {block.content}
                      </div>
                    ) : block.type === 'latex' ? (
                      <LatexBlock expression={block.content} />
                    ) : block.type === 'code' ? (
                      <pre className="p-2.5 rounded-lg bg-[#0D1117] text-emerald-300 font-mono text-[11px] overflow-x-auto">
                        {block.content}
                      </pre>
                    ) : block.type === 'callout' ? (
                      <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/50">
                        <RichMathText text={block.content} />
                      </div>
                    ) : (
                      <p className="leading-relaxed">
                        <RichMathText text={block.content} />
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {activeBundle.flashcards.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Included SM-2 Flashcards ({activeBundle.flashcards.length})
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {activeBundle.flashcards.slice(0, 4).map((fc) => (
                      <div
                        key={fc.id}
                        className="p-2.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#222C3E] text-xs"
                      >
                        <div className="font-medium text-slate-900 dark:text-white line-clamp-2">
                          <RichMathText
                            text={fc.front}
                            clozeMode={fc.cardType === 'cloze' ? 'hide' : 'plain'}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 truncate">
                          {fc.subtopic}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {activeBundle && (
          <div className="px-5 py-3 border-t border-[#DCE3EC] dark:border-[#1E2738] bg-[#FAFBFD] dark:bg-[#0D131C] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 whitespace-nowrap">Import into:</label>
              <select
                value={resolvedSubjectId}
                onChange={(e) => setTargetSubjectId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-800 dark:text-slate-100"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => {
                  onImport(activeBundle, resolvedSubjectId);
                  setManualBundle(null);
                  setPastedLink('');
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Import Note &amp; Cards</span>
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
