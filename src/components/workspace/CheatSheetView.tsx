import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Copy,
  FileSpreadsheet,
  Loader2,
  Printer,
  Sparkles,
} from 'lucide-react';
import { aiClient } from '../../services/aiClient';
import { buildGroundedContext } from '../../services/workspaceStorage';
import { copyTextToClipboard, formatCheatSheetAsMarkdown } from '../../utils/workspaceHelpers';
import type { CheatSheetResult, GroundingScope, Note, NoteBlock } from '../../types/workspace';
import { LatexBlock, RichMathText } from './LatexBlock';
import { ToolHelpBanner } from './ToolHelpBanner';

interface CheatSheetViewProps {
  activeNote: Note | null;
  allNotes: Note[];
  activeSubjectName: string;
  onSaveAsNote: (title: string, blocks: NoteBlock[]) => void;
  onNotify: (msg: string) => void;
}

export function CheatSheetView({
  activeNote,
  allNotes,
  activeSubjectName,
  onSaveAsNote,
  onNotify,
}: CheatSheetViewProps) {
  const [scope, setScope] = useState<GroundingScope>('subject');
  const [sheet, setSheet] = useState<CheatSheetResult | null>(null);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedSheet, setCopiedSheet] = useState(false);

  const contextText = useMemo(
    () => buildGroundedContext(scope, activeNote, allNotes),
    [scope, activeNote, allNotes],
  );

  const scopeTitle =
    scope === 'note'
      ? activeNote?.title || 'Current Note'
      : scope === 'folder'
        ? activeNote?.folder || 'Current Folder'
        : activeSubjectName || 'Current Subject';

  const handleGenerate = async () => {
    if (!contextText.trim()) {
      setError('Select or write a note first so we can distill it into a cheat sheet.');
      return;
    }
    setBusy(true);
    setError(null);
    setCheckedItems({});
    try {
      const res = await aiClient.generateCheatSheet({
        title: scopeTitle,
        context: contextText,
      });
      setSheet(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not build cheat sheet.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSheetAsNote = () => {
    if (!sheet) return;
    const ts = Date.now();
    const formulas = Array.isArray(sheet.keyFormulas) ? sheet.keyFormulas : [];
    const traps = Array.isArray(sheet.examTraps) ? sheet.examTraps : [];
    const checklist = Array.isArray(sheet.quickMemoryChecklist) ? sheet.quickMemoryChecklist : [];
    const blocks: NoteBlock[] = [
      { id: `cs-${ts}-h`, type: 'heading', content: `${sheet.title} — Exam Cheat Sheet` },
      { id: `cs-${ts}-p`, type: 'paragraph', content: sheet.subtitle || '' },
    ];
    formulas.forEach((f, idx) => {
      blocks.push({ id: `cs-${ts}-fn-${idx}`, type: 'paragraph', content: `${f.name}: ${f.whenToUse}` });
      blocks.push({ id: `cs-${ts}-fl-${idx}`, type: 'latex', content: f.latex });
    });
    traps.forEach((trap, idx) => {
      blocks.push({
        id: `cs-${ts}-t-${idx}`,
        type: 'callout',
        calloutTone: 'exam',
        content: `Exam Trap: ${trap}`,
      });
    });
    checklist.forEach((item, idx) => {
      blocks.push({
        id: `cs-${ts}-c-${idx}`,
        type: 'checklist',
        content: item,
        checked: Boolean(checkedItems[idx]),
      });
    });
    onSaveAsNote(`Cheat Sheet: ${sheet.title}`, blocks);
    onNotify('Saved 1-page cheat sheet as a note!');
  };

  return (
    <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 sm:px-8 py-5 sm:py-6 bg-[var(--be-env-paper)] transition-colors duration-300">
      <div className="max-w-5xl mx-auto space-y-6">
        <ToolHelpBanner
          toolId="cheat-sheet"
          title="One-Page Exam Cheat Sheet"
          whatItDoes="Distills your notes into a single, printable revision page packed with must-know formulas, key definitions, comparisons, and classic exam traps."
          steps={[
            'Choose whether to summarize This Note, your current Folder, or the Full Subject.',
            'Click "Build Cheat Sheet" to auto-extract formulas, definitions, traps, and a 5-minute self-check list.',
            'Click "Print / Save 1-Page PDF" or "Save as Note" to keep it ready for exam morning.',
          ]}
        />

        {/* Controls Header */}
        <div className="no-print border-b border-[#E5ECF4] dark:border-[#1E2738] pb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
              <FileSpreadsheet className="w-4 h-4" />
              <span>One-Page Exam Cheat Sheet</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
              Instant Printable Last-Minute Cram Sheet
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Condenses your notes into formulas, core definitions, quick comparisons, and classic
              exam traps on one clean page.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-[#EEF2F7] dark:bg-[#141C29] p-1 text-xs">
              {(
                [
                  { id: 'note', label: 'This Note' },
                  { id: 'folder', label: 'Folder' },
                  { id: 'subject', label: 'Full Subject' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    scope === opt.id
                      ? 'bg-white dark:bg-[#223047] text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{busy ? 'Condensing Notes...' : 'Build Cheat Sheet'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>{error}</span>
            {contextText.trim() && !busy && (
              <button
                type="button"
                onClick={() => void handleGenerate()}
                className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Empty State */}
        {!sheet && !busy && (
          <div className="p-8 rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#121926] text-center space-y-3">
            <FileSpreadsheet className="w-8 h-8 text-[#3F9E14] dark:text-[#80FF3B] mx-auto" />
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Ready to distill &ldquo;{scopeTitle}&rdquo; into a 1-page exam sheet
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Click the green button above to extract every essential formula, definition, key
              comparison, and exam trap into a printable reference page.
            </p>
          </div>
        )}

        {/* Generated Printable Cheat Sheet */}
        {sheet && (() => {
          const formulas = Array.isArray(sheet.keyFormulas) ? sheet.keyFormulas : [];
          const definitions = Array.isArray(sheet.coreDefinitions) ? sheet.coreDefinitions : [];
          const comparisons = Array.isArray(sheet.comparisons) ? sheet.comparisons : [];
          const traps = Array.isArray(sheet.examTraps) ? sheet.examTraps : [];
          const checklist = Array.isArray(sheet.quickMemoryChecklist) ? sheet.quickMemoryChecklist : [];
          return (
          <div className="space-y-4">
            <div className="no-print flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  void copyTextToClipboard(formatCheatSheetAsMarkdown(sheet));
                  setCopiedSheet(true);
                  window.setTimeout(() => setCopiedSheet(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3EC] dark:border-[#243044] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172030] cursor-pointer"
              >
                {copiedSheet ? (
                  <Check className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedSheet ? 'Copied' : 'Copy Markdown'}</span>
              </button>
              <button
                type="button"
                onClick={handleSaveSheetAsNote}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#DCE3EC] dark:border-[#243044] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172030] cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save as Note</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save 1-Page PDF</span>
              </button>
            </div>

            <article className="p-6 rounded-2xl bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-6">
              <header className="border-b border-[#E5ECF4] dark:border-[#1E2738] pb-3 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-950 dark:text-white">
                    {sheet.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {sheet.subtitle}
                  </p>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  Beyond Earth Study · Quick Reference
                </span>
              </header>

              {/* Key Formulas & Rules */}
              {formulas.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#3F9E14] dark:text-[#80FF3B]">
                    Must-Know Formulas &amp; Rules
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {formulas.map((f, i) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#E5ECF4] dark:border-[#1E2738] space-y-1.5"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {f.name}
                        </div>
                        <LatexBlock expression={f.latex} />
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          <RichMathText text={f.whenToUse} />
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Definitions + Key Comparisons */}
              <div className="grid md:grid-cols-2 gap-5">
                <section className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    Core Definitions
                  </h3>
                  <div className="divide-y divide-[#E5ECF4] dark:divide-[#1E2738] border-t border-b border-[#E5ECF4] dark:border-[#1E2738]">
                    {definitions.map((def, i) => (
                      <div key={i} className="py-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {def.term}:{' '}
                        </span>
                        <span className="text-slate-600 dark:text-slate-300">
                          <RichMathText text={def.definition} />
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    Key Comparisons &amp; Mechanisms
                  </h3>
                  <div className="divide-y divide-[#E5ECF4] dark:divide-[#1E2738] border-t border-b border-[#E5ECF4] dark:border-[#1E2738]">
                    {comparisons.map((c, i) => (
                      <div key={i} className="py-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {c.topic}:{' '}
                        </span>
                        <span className="text-slate-600 dark:text-slate-300">
                          <RichMathText text={c.takeaway} />
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Exam Traps + Rapid Self-Check */}
              <div className="grid md:grid-cols-2 gap-5 pt-2">
                <section className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60 space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Classic Exam Traps to Avoid</span>
                  </div>
                  <ul className="space-y-1 text-xs text-amber-950 dark:text-amber-200 list-disc list-inside">
                    {traps.map((trap, i) => (
                      <li key={i}>
                        <RichMathText text={trap} />
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#E5ECF4] dark:border-[#1E2738] space-y-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    5-Minute Pre-Exam Self-Check
                  </div>
                  <div className="space-y-1.5">
                    {checklist.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className="w-full flex items-start gap-2 text-left text-xs cursor-pointer"
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checkedItems[idx]
                              ? 'bg-[#3F9E14] border-[#3F9E14] text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {checkedItems[idx] && <Check className="w-3 h-3" />}
                        </span>
                        <span
                          className={
                            checkedItems[idx]
                              ? 'line-through text-slate-400'
                              : 'text-slate-700 dark:text-slate-200'
                          }
                        >
                          <RichMathText text={item} />
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </article>
          </div>
          );
        })()}
      </div>
    </div>
  );
}
