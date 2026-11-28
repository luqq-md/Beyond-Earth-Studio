import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  ImagePlus,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { aiClient } from '../../services/aiClient';
import type { NoteBlock, SolvedProblemResult } from '../../types/workspace';
import { copyTextToClipboard, isSubmitShortcut } from '../../utils/workspaceHelpers';
import { LatexBlock, RichMathText } from './LatexBlock';
import { ToolHelpBanner } from './ToolHelpBanner';

interface ProblemSolverViewProps {
  activeSubjectName: string;
  onSaveAsNote: (title: string, blocks: NoteBlock[]) => void;
  onAwardXp: (xp: number) => void;
  onNotify: (msg: string) => void;
}

const SAMPLE_PROBLEMS = [
  {
    label: 'Calculus Integral',
    subject: 'Calculus',
    text: 'Evaluate the indefinite integral ∫ x · e^x dx step by step using integration by parts.',
  },
  {
    label: 'Physics Kinematics',
    subject: 'Physics',
    text: 'A rocket sled starts from rest and accelerates uniformly at 4.5 m/s² over a distance of 160 meters. Find its final speed and the time taken.',
  },
  {
    label: 'Quadratic & Roots',
    subject: 'Algebra',
    text: 'Solve 2x² - 7x + 3 = 0 by factoring and verify using the quadratic formula.',
  },
  {
    label: 'Chemistry Stoichiometry',
    subject: 'Chemistry',
    text: 'How many grams of H₂O are formed when 8.0 g of H₂ reacts completely with excess O₂? (2H₂ + O₂ → 2H₂O)',
  },
];

export function ProblemSolverView({
  activeSubjectName,
  onSaveAsNote,
  onAwardXp,
  onNotify,
}: ProblemSolverViewProps) {
  const [problemText, setProblemText] = useState('');
  const [subjectHint, setSubjectHint] = useState(activeSubjectName || 'Math & Science');
  const subjectEditedRef = useRef(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imagePayload, setImagePayload] = useState<{ base64: string; mimeType: string } | null>(
    null,
  );
  const [mode, setMode] = useState<'guided' | 'full'>('guided');
  const [result, setResult] = useState<SolvedProblemResult | null>(null);
  const [revealedCount, setRevealedCount] = useState(1);
  const [unlockedExplanations, setUnlockedExplanations] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedAnswer, setCopiedAnswer] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (activeSubjectName && !subjectEditedRef.current) {
      setSubjectHint(activeSubjectName);
    }
  }, [activeSubjectName]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Image is larger than 10 MB. Please choose a smaller photo.');
      e.target.value = '';
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setImagePreview(dataUrl);
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        setImagePayload({
          base64: dataUrl.slice(commaIdx + 1),
          mimeType: file.type || 'image/png',
        });
      }
    };
    reader.onerror = () => {
      setError('Could not read the selected photo. Please try another image.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSolve = async (overrideText?: string, overrideSubject?: string) => {
    const textToSolve = (overrideText ?? problemText).trim();
    if (!textToSolve && !imagePayload) {
      setError('Type a question or upload a photo of a homework problem first.');
      return;
    }

    setBusy(true);
    setError(null);
    setResult(null);
    setRevealedCount(1);
    setUnlockedExplanations({});

    try {
      const solved = await aiClient.solveProblem({
        problemText: textToSolve || undefined,
        subjectHint: overrideSubject || subjectHint,
        base64Image: imagePayload?.base64,
        mimeType: imagePayload?.mimeType,
      });
      setResult(solved);
      onAwardXp(25);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not solve this problem right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToNotes = () => {
    if (!result) return;
    const ts = Date.now();
    const keyConcepts = Array.isArray(result.keyConcepts) ? result.keyConcepts : [];
    const steps = Array.isArray(result.steps) ? result.steps : [];
    const blocks: NoteBlock[] = [
      { id: `b-${ts}-0`, type: 'heading', content: `Worked Example: ${result.problemTitle}` },
      ...(keyConcepts.length
        ? [
            {
              id: `b-${ts}-1`,
              type: 'callout' as const,
              calloutTone: 'info' as const,
              content: `Key Concepts: ${keyConcepts.join(', ')}`,
            },
          ]
        : []),
    ];
    steps.forEach((step, idx) => {
      blocks.push({
        id: `b-${ts}-s-${idx}`,
        type: 'paragraph',
        content: `Step ${step.stepNumber} — ${step.title}: ${step.explanation}`,
      });
      if (step.mathLatex?.trim()) {
        blocks.push({
          id: `b-${ts}-m-${idx}`,
          type: 'latex',
          content: step.mathLatex.trim(),
        });
      }
    });
    blocks.push({
      id: `b-${ts}-ans`,
      type: 'callout',
      calloutTone: 'exam',
      content: `Final Answer: ${result.finalAnswer}`,
    });
    onSaveAsNote(`Solved: ${result.problemTitle}`, blocks);
    onNotify('Saved worked solution to your notes!');
  };

  const resultSteps = Array.isArray(result?.steps) ? result.steps : [];
  const resultConcepts = Array.isArray(result?.keyConcepts) ? result.keyConcepts : [];
  const resultMistakes = Array.isArray(result?.commonMistakes) ? result.commonMistakes : [];
  const visibleSteps = result
    ? mode === 'full'
      ? resultSteps
      : resultSteps.slice(0, revealedCount)
    : [];

  return (
    <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 sm:px-8 py-5 sm:py-6 bg-[var(--be-env-paper)] transition-colors duration-300">
      <div className="max-w-4xl mx-auto space-y-6">
        <ToolHelpBanner
          toolId="problem-solver"
          title="Step-by-Step Problem Solver"
          whatItDoes="Breaks down any math, physics, chemistry, or coding homework problem into bite-sized steps—with optional Guided Hints so you learn how to solve it yourself."
          steps={[
            'Type your homework question, click one of the ready-made sample buttons, or upload a photo of the problem.',
            'Choose "Guided Hints" to unlock one hint at a time, or "Full Solution" to see every equation immediately.',
            'Click "Save Solution to Notes" to store the worked example and common mistakes right inside your notebook.',
          ]}
        />

        {/* Plain-English Header */}
        <div className="border-b border-[#E5ECF4] dark:border-[#1E2738] pb-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
              <Calculator className="w-4 h-4" />
              <span>Step-by-Step Problem &amp; Math Solver</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
              Understand Every Step — Not Just the Final Answer
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Type any math, physics, chemistry, or coding question (or upload a photo). Choose
              Guided Hints to try each step yourself first.
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-[#EEF2F7] dark:bg-[#141C29] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode('guided')}
              className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                mode === 'guided'
                  ? 'bg-white dark:bg-[#223047] text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Guided Hints
            </button>
            <button
              type="button"
              onClick={() => setMode('full')}
              className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                mode === 'full'
                  ? 'bg-white dark:bg-[#223047] text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Full Solution
            </button>
          </div>
        </div>

        {/* One-Click Sample Problems for Zero-Knowledge Beginners */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Try an example problem right away:
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PROBLEMS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                disabled={busy}
                onClick={() => {
                  setProblemText(sample.text);
                  setSubjectHint(sample.subject);
                  setImagePreview(null);
                  setImagePayload(null);
                  void handleSolve(sample.text, sample.subject);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#243044] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] dark:hover:border-[#80FF3B] transition-colors cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        {/* Input Box */}
        <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#121926] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Your Homework or Exam Question
            </label>
            <input
              value={subjectHint}
              onChange={(e) => {
                subjectEditedRef.current = true;
                setSubjectHint(e.target.value);
              }}
              aria-label="Subject hint"
              placeholder="Subject (e.g. Calculus)"
              className="px-2.5 py-1 rounded-md bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-700 dark:text-slate-200 w-full sm:w-64 focus:outline-none focus:border-[#3F9E14] dark:focus:border-[#80FF3B]"
            />
          </div>

          <textarea
            rows={4}
            value={problemText}
            onChange={(e) => setProblemText(e.target.value)}
            onKeyDown={(e) => {
              if (isSubmitShortcut(e) && !busy && (problemText.trim() || imagePayload)) {
                e.preventDefault();
                void handleSolve();
              }
            }}
            placeholder="Paste a math equation, word problem, circuit question, or upload a photo below... (Ctrl/Cmd+Enter to solve)"
            className="w-full bg-white dark:bg-[#0D131D] rounded-xl border border-[#DCE3EC] dark:border-[#243044] p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
          />

          {imagePreview && (
            <div className="relative inline-block">
              <img
                src={imagePreview}
                alt="Uploaded homework problem"
                className="max-h-40 rounded-lg border border-[#DCE3EC] dark:border-[#243044]"
              />
              <button
                type="button"
                onClick={() => {
                  setImagePreview(null);
                  setImagePayload(null);
                }}
                aria-label="Remove attached photo"
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#172030] border border-[#DCE3EC] dark:border-[#263348] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{imagePreview ? 'Change Photo' : 'Upload Problem Photo'}</span>
              </button>
              {(problemText.trim() || imagePreview || result) && !busy && (
                <button
                  type="button"
                  onClick={() => {
                    setProblemText('');
                    setImagePreview(null);
                    setImagePayload(null);
                    setResult(null);
                    setError(null);
                    setRevealedCount(1);
                    setUnlockedExplanations({});
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#1D283A] transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={busy || (!problemText.trim() && !imagePayload)}
              onClick={() => void handleSolve()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] dark:hover:bg-[#95ff5c] text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{busy ? 'Breaking Down Steps...' : 'Solve Step by Step'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>{error}</span>
            {(problemText.trim() || imagePayload) && !busy && (
              <button
                type="button"
                onClick={() => void handleSolve()}
                className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Solution Output */}
        {result && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 p-4 rounded-xl bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E]">
              <div className="space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {[result.subjectArea, result.difficulty, ...resultConcepts].filter(Boolean).join(' · ')}
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  <RichMathText text={result.problemTitle} />
                </h2>
              </div>

              <button
                type="button"
                onClick={handleSaveToNotes}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save Solution to Notes</span>
              </button>
            </div>

            {/* Step Cards */}
            <div className="space-y-3">
              {visibleSteps.map((step) => {
                const isExpanded = mode === 'full' || unlockedExplanations[step.stepNumber];
                return (
                  <div
                    key={step.stepNumber}
                    className="p-4 rounded-xl bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        Step {step.stepNumber}: <RichMathText text={step.title} />
                      </div>
                      {mode === 'guided' && !isExpanded && (
                        <button
                          type="button"
                          onClick={() =>
                            setUnlockedExplanations((prev) => ({
                              ...prev,
                              [step.stepNumber]: true,
                            }))
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Reveal Explanation</span>
                        </button>
                      )}
                    </div>

                    {mode === 'guided' && !isExpanded ? (
                      <div className="p-3 rounded-lg bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                        <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                        <span>
                          <strong>Hint:</strong> <RichMathText text={step.hint} />
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                          <RichMathText text={step.explanation} />
                        </p>
                        {step.mathLatex?.trim() && (
                          <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#0B1018] border border-[#E5ECF4] dark:border-[#1E2738]">
                            <LatexBlock expression={step.mathLatex.trim()} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Step Progression Controls in Guided Mode */}
            {mode === 'guided' && revealedCount < resultSteps.length && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRevealedCount((c) => Math.min(resultSteps.length, c + 1))}
                  className="px-4 py-2 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
                >
                  Unlock Step {revealedCount + 1} of {resultSteps.length}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('full')}
                  className="px-3.5 py-2 rounded-lg border border-[#DCE3EC] dark:border-[#243044] text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Show All Steps &amp; Final Answer
                </button>
              </div>
            )}

            {/* Final Answer + Common Mistakes (shown once all steps are visible or in Full mode) */}
            {(mode === 'full' || revealedCount >= resultSteps.length) && (
              <div className="grid md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#F4F9F1] dark:bg-[#121D15] border border-[#CBE7BD] dark:border-[#244029] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E7D10] dark:text-[#80FF3B]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Final Answer</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void copyTextToClipboard(result.finalAnswer);
                        setCopiedAnswer(true);
                        window.setTimeout(() => setCopiedAnswer(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-[#2E7D10] dark:text-[#80FF3B] hover:bg-[#E2F3D9] dark:hover:bg-[#1C3320] transition-colors cursor-pointer"
                    >
                      {copiedAnswer ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedAnswer ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                    <RichMathText text={result.finalAnswer} />
                  </div>
                </div>

                {resultMistakes.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Common Mistakes to Avoid</span>
                    </div>
                    <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc list-inside">
                      {resultMistakes.map((mistake, idx) => (
                        <li key={idx}>
                          <RichMathText text={mistake} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {mode === 'guided' && revealedCount >= resultSteps.length && resultSteps.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setRevealedCount(1);
                  setUnlockedExplanations({});
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Practice steps again from Step 1</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
