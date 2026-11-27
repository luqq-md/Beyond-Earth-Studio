import { useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  Globe,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { aiClient } from '../../services/aiClient';
import { RichMathText } from './LatexBlock';
import { ToolHelpBanner } from './ToolHelpBanner';
import type { Note, NoteBlock, ResearchResult } from '../../types/workspace';

interface ResearchFactCheckViewProps {
  activeNote: Note | null;
  onInsertIntoActiveNote: (blocks: NoteBlock[]) => void;
  onSaveAsNewNote: (title: string, blocks: NoteBlock[]) => void;
  onAwardXp: (xp: number) => void;
  onNotify: (msg: string) => void;
}

const STARTER_QUERIES = [
  {
    label: 'Recent CRISPR breakthroughs',
    query: 'What are the most important real-world medical breakthroughs using CRISPR gene editing?',
  },
  {
    label: 'How JWT authentication works',
    query: 'Explain modern JWT authentication best practices and common security pitfalls with sources.',
  },
  {
    label: 'Climate feedback loops',
    query: 'What are the main positive climate feedback loops scientists monitor today?',
  },
  {
    label: 'James Webb Space Telescope discoveries',
    query: 'Summarize the top scientific discoveries made by the James Webb Space Telescope.',
  },
];

export function ResearchFactCheckView({
  activeNote,
  onInsertIntoActiveNote,
  onSaveAsNewNote,
  onAwardXp,
  onNotify,
}: ResearchFactCheckViewProps) {
  const [mode, setMode] = useState<'research' | 'fact-check'>('research');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResearchResult | null>(null);
  const [lastQueryLabel, setLastQueryLabel] = useState('');

  const activeNotePlainText = activeNote
    ? `${activeNote.title}\n${activeNote.blocks.map((b) => b.content).join('\n')}`.trim()
    : '';

  const runSearch = async (overrideMode?: 'research' | 'fact-check', overrideQuery?: string) => {
    const activeMode = overrideMode ?? mode;
    const text = (overrideQuery ?? query).trim();

    if (activeMode === 'research' && !text) {
      setError('Type a topic or question to search live web sources.');
      return;
    }
    if (activeMode === 'fact-check' && !text && !activeNotePlainText) {
      setError('Open a note with content or paste claims to fact-check.');
      return;
    }

    setMode(activeMode);
    setBusy(true);
    setError(null);
    setResult(null);
    setLastQueryLabel(
      activeMode === 'fact-check'
        ? text || `Fact-check: ${activeNote?.title || 'Active Note'}`
        : text,
    );

    try {
      const res = await aiClient.researchWithSearch({
        mode: activeMode,
        query:
          text ||
          `Fact-check all key claims, dates, formulas, and definitions in "${activeNote?.title || 'this note'}".`,
        noteContext: activeNotePlainText || undefined,
      });
      setResult(res);
      onAwardXp(20);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Live web research failed.');
    } finally {
      setBusy(false);
    }
  };

  const buildResultBlocks = (): NoteBlock[] => {
    if (!result) return [];
    const ts = Date.now();
    const blocks: NoteBlock[] = [
      {
        id: `res-${ts}-h`,
        type: 'heading',
        content:
          mode === 'fact-check'
            ? `Fact-Check Report: ${lastQueryLabel}`
            : `Web Research: ${lastQueryLabel}`,
      },
      {
        id: `res-${ts}-body`,
        type: 'paragraph',
        content: result.answerMarkdown,
      },
    ];
    const sources = Array.isArray(result.sources) ? result.sources : [];
    if (sources.length > 0) {
      blocks.push({
        id: `res-${ts}-src`,
        type: 'callout',
        calloutTone: 'info',
        content: `Verified Sources:\n${sources.map((s, i) => `${i + 1}. ${s.title} (${s.domain}) — ${s.url}`).join('\n')}`,
      });
    }
    return blocks;
  };

  const handleInsertIntoNote = () => {
    if (!result) return;
    if (!activeNote) {
      onSaveAsNewNote(lastQueryLabel.slice(0, 60) || 'Web Research Note', buildResultBlocks());
      onNotify('Created a new note with your verified research & sources.');
      return;
    }
    onInsertIntoActiveNote(buildResultBlocks());
    onNotify('Inserted verified findings and source links into your active note.');
  };

  const handleSaveNewNote = () => {
    if (!result) return;
    const title =
      mode === 'fact-check'
        ? `Fact-Check: ${activeNote?.title || 'Study Claims'}`
        : `Research: ${lastQueryLabel.slice(0, 56)}`;
    onSaveAsNewNote(title, buildResultBlocks());
    onNotify('Saved verified research as a new study note.');
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5 sm:py-6 bg-[var(--be-env-paper)] transition-colors duration-300">
      <div className="max-w-4xl mx-auto space-y-5">
        <ToolHelpBanner
          toolId="research"
          title="Live Web Research & Fact-Checker"
          whatItDoes="Searches live web sources so you can double-check facts, dates, or formulas in your notes — and save verified answers with clickable source links."
          steps={[
            'Pick "Research a Topic" to look up anything, or "Fact-Check Active Note" to verify your current study note.',
            'Click Run Live Search to check current web sources and review every clickable link below the answer.',
            'Click "Insert Into Active Note" or "Save as New Note" to keep the verified findings and citations.',
          ]}
        />

        {/* Header + Mode Switcher */}
        <div className="border-b border-[#E5ECF4] dark:border-[#1E2738] pb-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
              <Globe className="w-4 h-4" />
              <span>Live Web Search &amp; Citations</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
              Research &amp; Fact-Check With Verified Sources
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Get up-to-date answers or audit your study notes against live web sources, complete
              with direct source links.
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-[#EEF2F7] dark:bg-[#141C29] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode('research')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                mode === 'research'
                  ? 'bg-white dark:bg-[#223047] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Research a Topic
            </button>
            <button
              type="button"
              onClick={() => setMode('fact-check')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                mode === 'fact-check'
                  ? 'bg-white dark:bg-[#223047] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Fact-Check Note
            </button>
          </div>
        </div>

        {/* Starter Examples or One-Click Active Note Fact Check */}
        {mode === 'research' ? (
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Try a live web research question:
            </div>
            <div className="flex flex-wrap gap-2">
              {STARTER_QUERIES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setQuery(sample.query);
                    void runSearch('research', sample.query);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#243044] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] dark:hover:border-[#80FF3B] transition-colors cursor-pointer"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-[#DCE3EC] dark:border-[#243044] bg-[#F6F8FB] dark:bg-[#131A26] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
                <span>
                  Active Note:{' '}
                  <span className="font-bold">{activeNote?.title || 'No note selected'}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Checks dates, formulas, definitions, and factual claims in your open note against
                live web sources.
              </p>
            </div>
            <button
              type="button"
              disabled={busy || !activeNote}
              onClick={() => void runSearch('fact-check', '')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] dark:hover:bg-[#95ff5c] text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span>Fact-Check Current Note</span>
            </button>
          </div>
        )}

        {/* Query Input Box */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch();
          }}
          className="rounded-2xl border border-[#DCE3EC] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#121926] p-4 space-y-3"
        >
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
            {mode === 'research'
              ? 'What would you like to research on the live web?'
              : 'Optional: Ask to verify a specific claim or leave blank to audit your whole active note'}
          </label>
          <textarea
            rows={3}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              mode === 'research'
                ? 'e.g. Compare how mRNA vaccines work vs viral vector vaccines with credible medical sources...'
                : 'e.g. Double-check whether the 1919 eclipse confirmed Einstein’s deflection angle of 1.75 arcseconds...'
            }
            className="w-full bg-white dark:bg-[#0D131D] rounded-xl border border-[#DCE3EC] dark:border-[#243044] p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Every search returns clickable citations so you can read the original sources.
            </span>
            <button
              type="submit"
              disabled={busy || (mode === 'research' && !query.trim())}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] dark:hover:bg-[#95ff5c] text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>
                {busy
                  ? 'Searching Live Web...'
                  : mode === 'fact-check'
                    ? 'Run Live Fact-Check'
                    : 'Search & Synthesize'}
              </span>
            </button>
          </div>
        </form>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Research / Fact-Check Output */}
        {result && (() => {
          const sources = Array.isArray(result.sources) ? result.sources : [];
          const queries = Array.isArray(result.searchQueries) ? result.searchQueries : [];
          return (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-white dark:bg-[#131A26] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E5ECF4] dark:border-[#1E2738] bg-[#F8FAFC] dark:bg-[#0F1623] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#2E7D10] dark:text-[#80FF3B]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {mode === 'fact-check' ? 'Live Fact-Check Report' : 'Verified Web Summary'} ·{' '}
                    <span className="font-mono-tabular">{sources.length}</span> source
                    {sources.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleInsertIntoNote}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>Insert Into Active Note</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveNewNote}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3EC] dark:border-[#2A374E] bg-white dark:bg-[#161F2E] text-slate-700 dark:text-slate-200 text-xs font-medium hover:border-slate-400 cursor-pointer whitespace-nowrap"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Save as New Note</span>
                  </button>
                </div>
              </div>

              <div className="p-5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                <RichMathText text={result.answerMarkdown} />
              </div>

              {queries.length > 0 && (
                <div className="px-5 pb-4 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                  <span className="font-medium">Web queries checked:</span>
                  <span>{queries.join(' · ')}</span>
                </div>
              )}
            </div>

            {/* Verified Clickable Sources Shelf */}
            <div className="rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-[#F8FAFC] dark:bg-[#111827] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                  <span>Verified Web Sources ({sources.length})</span>
                </h2>
                <span className="text-[11px] text-slate-400">Opens in a new tab</span>
              </div>

              {sources.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No direct external web URLs were returned for this query. Try asking a more
                  specific factual question to pull cited web sources.
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {sources.map((src, idx) => (
                    <a
                      key={src.url || idx}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start justify-between gap-2.5 p-3 rounded-lg bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#222C3E] hover:border-[#3F9E14] dark:hover:border-[#80FF3B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-[#2E7D10] dark:group-hover:text-[#80FF3B] line-clamp-2">
                          <span className="font-mono-tabular text-slate-400 mr-1.5">
                            [{idx + 1}]
                          </span>
                          {src.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-1">
                          {src.domain}
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#3F9E14] dark:group-hover:text-[#80FF3B] shrink-0 mt-0.5" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
          );
        })()}
      </div>
    </div>
  );
}
