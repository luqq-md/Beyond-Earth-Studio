import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Brain,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  FileText,
  GraduationCap,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Square,
} from 'lucide-react';
import { motion } from 'motion/react';
import { aiClient } from '../../services/aiClient';
import { buildGroundedContext } from '../../services/workspaceStorage';
import {
  copyTextToClipboard,
  countWords,
  formatNoteAsPlainText,
  isSubmitShortcut,
} from '../../utils/workspaceHelpers';
import { RichMathText } from './LatexBlock';
import { ToolHelpBanner } from './ToolHelpBanner';
import type {
  FeynmanFeedback,
  GradedExamResult,
  MockExam,
  Note,
  QuizAttempt,
  RubricCheckResult,
  Subject,
} from '../../types/workspace';

/* ============================================================================
 * 1. FEYNMAN MODE ("TEACH THE AI") — Text or Voice + Clarity Score Ring
 * ============================================================================ */
interface FeynmanModeViewProps {
  activeNote: Note | null;
  allNotes: Note[];
  initialTopic?: { topic: string; nonce: number } | null;
  onAwardXp: (xp: number, activity: 'feynman', subjectId: string) => void;
  onNotify: (msg: string) => void;
}

export function FeynmanModeView({
  activeNote,
  allNotes,
  initialTopic = null,
  onAwardXp,
  onNotify,
}: FeynmanModeViewProps) {
  const [topic, setTopic] = useState(
    initialTopic?.topic?.trim() || activeNote?.title || 'Dijkstra Shortest Path',
  );
  const [explanation, setExplanation] = useState('');
  const [history, setHistory] = useState<Array<{ role: 'student' | 'ai'; content: string }>>([]);
  const [feedback, setFeedback] = useState<FeynmanFeedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const baseExplanationRef = useRef('');
  const pinnedTopicNonceRef = useRef<number | null>(initialTopic?.nonce ?? null);

  useEffect(() => {
    if (initialTopic?.topic?.trim()) {
      pinnedTopicNonceRef.current = initialTopic.nonce;
      setTopic(initialTopic.topic.trim());
      setFeedback(null);
      setHistory([]);
      setError(null);
    }
  }, [initialTopic?.topic, initialTopic?.nonce]);

  useEffect(() => {
    if (pinnedTopicNonceRef.current !== null) return;
    if (activeNote?.title?.trim()) setTopic(activeNote.title);
  }, [activeNote?.id, activeNote?.title]);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore inactive speech recognition
      }
    };
  }, []);

  const noteContext = useMemo(
    () => buildGroundedContext('subject', activeNote, allNotes),
    [activeNote, allNotes],
  );

  const toggleVoiceDictation = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore inactive speech recognition
      }
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setError('Browser voice dictation is unavailable here. Type your explanation directly.');
      return;
    }
    setError(null);
    baseExplanationRef.current = explanation.trim();
    const rec = new SpeechRec() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: (ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void;
      onerror: (ev: { error?: string }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.onresult = (ev) => {
      const spoken = Array.from(ev.results || [])
        .map((r) => r?.[0]?.transcript || '')
        .join(' ')
        .trim();
      const prefix = baseExplanationRef.current;
      setExplanation(prefix ? `${prefix} ${spoken}` : spoken);
    };
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error === 'aborted') return;
      if (ev.error === 'no-speech') {
        setError('No speech detected yet — tap the mic again and speak clearly.');
        return;
      }
      if (ev.error === 'audio-capture') {
        setError('No microphone was found on this device. You can type your explanation directly.');
        return;
      }
      setError('Microphone permission was denied or unavailable. You can type your explanation directly.');
    };
    rec.onend = () => setListening(false);
    try {
      rec.start();
      recRef.current = rec;
      setListening(true);
    } catch {
      setListening(false);
      setError('Could not start microphone dictation. Please check browser mic permissions.');
    }
  };

  const submitExplanation = async () => {
    const trimmed = explanation.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    const priorHistory = history.slice(-6);
    try {
      const res = await aiClient.feynmanEvaluate({
        topic,
        noteContext,
        explanation: trimmed,
        history: priorHistory,
      });
      setFeedback(res);
      setHistory((prev) => [
        ...prev,
        { role: 'student', content: trimmed },
        { role: 'ai', content: `${res.reply}\n\nFollow-up: ${res.probingQuestion}` },
      ]);
      setExplanation('');
      if (res.clarityScore >= 75) {
        onAwardXp(40, 'feynman', activeNote?.subjectId || 'general');
        onNotify(`Clarity Score ${res.clarityScore}%! +40 XP earned in Feynman Mode.`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Feynman evaluation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleTeachSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitExplanation();
  };

  const clarity = feedback?.clarityScore ?? 0;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clarity / 100) * circumference;

  return (
    <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 sm:px-8 py-5 sm:py-6 bg-[var(--be-env-paper)] transition-colors duration-300">
      <div className="max-w-4xl mx-auto space-y-6">
        <ToolHelpBanner
          toolId="feynman"
          title="Teach to Learn (Feynman Mode)"
          whatItDoes="Tests whether you truly understand a topic by letting you explain it in simple words—the AI plays a curious beginner and highlights gaps in your explanation."
          steps={[
            'Pick one of your notes from the dropdown or type any topic you want to master.',
            'Type or speak your explanation in plain, jargon-free language as if teaching a friend.',
            'Click "Evaluate My Explanation" to get a Clarity Score and a probing follow-up question.',
          ]}
        />

        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5ECF4] dark:border-[#1E2738] pb-5">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
              <Brain className="w-4 h-4" />
              <span>Teach to Learn · Feynman Technique</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
              Teach the AI to Expose Blind Spots
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Explain a concept in plain words (type or speak). The AI acts as a curious beginner,
              probes vague steps, and grades your clarity.
            </p>
          </div>

          {/* Clarity Score SVG Gauge */}
          <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E]">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="9"
                className="text-slate-200 dark:text-slate-800"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={clarity >= 75 ? '#3F9E14' : clarity >= 45 ? '#D97706' : '#64748B'}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500"
              />
            </svg>
            <div>
              <div className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                {feedback ? `${clarity}%` : '—'}
              </div>
              <div className="text-[11px] text-slate-500">Clarity Score</div>
            </div>
          </div>
        </div>

        {/* Topic Picker */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Concept to Teach
            </label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Bohr Effect, Red-Black Tree Rotations..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#243044] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Or Pick From Your Notes
            </label>
            <select
              value={allNotes.some((n) => (n.title.trim() || 'Untitled Note') === topic) ? topic : ''}
              onChange={(e) => {
                if (e.target.value) setTopic(e.target.value);
              }}
              aria-label="Pick a note topic to teach"
              className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#243044] text-sm text-slate-800 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
            >
              <option value="">Custom topic…</option>
              {allNotes.map((n) => {
                const label = n.title.trim() || 'Untitled Note';
                return (
                  <option key={n.id} value={label}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>{error}</span>
            {explanation.trim() && !busy && (
              <button
                type="button"
                onClick={() => void submitExplanation()}
                className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Explanation Form */}
        <form onSubmit={(e) => void handleTeachSubmit(e)} className="space-y-3">
          <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#121926] p-3.5 space-y-3">
            <textarea
              rows={5}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              onKeyDown={(e) => {
                if (isSubmitShortcut(e) && explanation.trim() && !busy) {
                  e.preventDefault();
                  void submitExplanation();
                }
              }}
              placeholder={`Explain "${topic}" as if teaching a bright 12-year-old without jargon... (Ctrl/Cmd+Enter to evaluate)`}
              className="w-full bg-transparent text-sm leading-relaxed text-slate-800 dark:text-slate-100 resize-none focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5ECF4] dark:border-[#1E2738]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleVoiceDictation}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                    listening
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-white dark:bg-[#172030] text-slate-700 dark:text-slate-200 border-[#DCE3EC] dark:border-[#263348]'
                  }`}
                >
                  {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{listening ? 'Stop Speaking' : 'Explain by Voice'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setExplanation(
                      `Think of ${topic || 'this concept'} like finding the fastest route on a map: you always lock in the closest unvisited stop first, then check if going through it creates a shorter path to any neighbor. It only breaks if a road has a negative travel time, because a later path could secretly undo an earlier decision.`,
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#1D283A] transition-colors cursor-pointer"
                >
                  Try Sample
                </button>
                {(feedback || history.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setHistory([]);
                      setExplanation('');
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#1D283A] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {countWords(explanation)} words
                </span>
                <button
                  type="submit"
                  disabled={!explanation.trim() || busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-45 cursor-pointer"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{busy ? 'Evaluating Clarity...' : 'Evaluate My Explanation'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* Detailed Feedback & Probing Question */}
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="grid md:grid-cols-2 gap-4"
          >
            <div className="rounded-2xl p-5 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Curious Beginner Response
              </div>
              <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                {feedback.reply}
              </p>
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#0D131D] border border-[#CBE7BD] dark:border-[#244029]">
                <div className="text-[11px] font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
                  Probing Follow-Up Question
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-white mt-1">
                  {feedback.probingQuestion}
                </p>
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-4">
              <div>
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5">
                  What Was Crystal Clear
                </div>
                <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                  {(Array.isArray(feedback.strengths) ? feedback.strengths : []).map((s, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1.5">
                  Logical Gaps &amp; Jargon to Simplify
                </div>
                <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                  {(Array.isArray(feedback.gaps) ? feedback.gaps : []).map((g, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <span>{g}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. FULL EXAM SIMULATOR & AI RUBRIC GRADER
 * ============================================================================ */
interface ExamSimulatorViewProps {
  subjects: Subject[];
  activeSubjectId: string;
  allNotes: Note[];
  onRecordExamAttempt: (attempt: QuizAttempt, xpBonus: number) => void;
  onNotify: (msg: string) => void;
}

export function ExamSimulatorView({
  subjects,
  activeSubjectId,
  allNotes,
  onRecordExamAttempt,
  onNotify,
}: ExamSimulatorViewProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState(activeSubjectId || subjects[0]?.id || '');
  const [duration, setDuration] = useState(20);
  const [exam, setExam] = useState<MockExam | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [timerActive, setTimerActive] = useState(false);
  const [result, setResult] = useState<GradedExamResult | null>(null);
  const [busy, setBusy] = useState<'generate' | 'grade' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null;
  const subjectNotesContext = useMemo(() => {
    const notes = allNotes.filter((n) => n.subjectId === selectedSubject?.id);
    return notes
      .map((n) => `=== ${n.title} ===\n${n.blocks.map((b) => b.content).join('\n')}`)
      .join('\n\n');
  }, [allNotes, selectedSubject]);

  useEffect(() => {
    if (activeSubjectId && !exam) {
      setSelectedSubjectId(activeSubjectId);
    }
  }, [activeSubjectId, exam]);

  useEffect(() => {
    if (!timerActive) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [timerActive]);

  useEffect(() => {
    if (!timerActive || secondsLeft > 0) return;
    setTimerActive(false);
    onNotify('Time is up! Submit your exam when ready for AI grading.');
  }, [timerActive, secondsLeft, onNotify]);

  const handleStartExam = async () => {
    if (!selectedSubject) return;
    setBusy('generate');
    setError(null);
    setResult(null);
    setAnswers({});
    try {
      const mock = await aiClient.generateMockExam({
        subjectName: selectedSubject.name,
        syllabus: selectedSubject.syllabus || selectedSubject.examTitle,
        notesContext: subjectNotesContext || selectedSubject.name,
        durationMinutes: duration,
      });
      setExam(mock);
      setSecondsLeft((mock.durationMinutes || duration) * 60);
      setTimerActive(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Mock exam generation failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleSubmitExam = async () => {
    if (!exam || !selectedSubject) return;
    setTimerActive(false);
    setBusy('grade');
    setError(null);
    try {
      const graded = await aiClient.gradeMockExam({
        exam,
        answers,
        notesContext: subjectNotesContext,
      });
      setResult(graded);
      onRecordExamAttempt(
        {
          id: `exam-${Date.now()}`,
          subjectId: selectedSubject.id,
          noteId: 'exam-simulator',
          scorePercent: graded.percentage,
          totalQuestions: exam.questions.length,
          missedSubtopics: graded.missedSubtopics || [],
          createdAt: new Date().toISOString(),
        },
        Math.max(30, Math.round(graded.percentage * 0.7)),
      );
      onNotify(`Mock Exam graded: ${graded.percentage}%. Weak subtopics synced.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Exam grading failed.');
    } finally {
      setBusy(null);
    }
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 sm:px-8 py-5 sm:py-6 bg-[var(--be-env-paper)] transition-colors duration-300">
      <div className="max-w-4xl mx-auto space-y-6">
        <ToolHelpBanner
          toolId="exam-simulator"
          title="Timed Mock Exam Simulator"
          whatItDoes="Creates a realistic timed exam with MCQs, short answers, and an essay from your notes, then grades every answer with partial credit and full-marks upgrade tips."
          steps={[
            'Select your subject and exam time limit, then click "Generate & Start Exam".',
            'Answer all questions before the countdown timer finishes, then click "Submit Exam for AI Grading".',
            'Read each "How to Upgrade to Full Marks" card—missed subtopics automatically sync to your Study Planner.',
          ]}
        />

        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5ECF4] dark:border-[#1E2738] pb-5">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
              <GraduationCap className="w-4 h-4" />
              <span>Full Exam Simulator &amp; AI Rubric Grader</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
              Timed Mixed-Format Mock Exam
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Generates MCQs, short answers, and a long essay from your syllabus &amp; notes, then
              awards partial credit with exact 6/10 &rarr; 10/10 upgrade guides.
            </p>
          </div>

          {exam && (
            <div className="flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E]">
              <Clock className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
              <span className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                {mins}:{secs}
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="font-mono-tabular text-xs font-medium text-slate-600 dark:text-slate-300">
                {
                  (Array.isArray(exam.questions) ? exam.questions : []).filter(
                    (q) => (answers[q.id] || '').trim().length > 0,
                  ).length
                }
                /{(Array.isArray(exam.questions) ? exam.questions : []).length} answered
              </span>
              {!result && secondsLeft > 0 && (
                <button
                  type="button"
                  onClick={() => setTimerActive((v) => !v)}
                  className="ml-1 px-2 py-0.5 rounded-md border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#0D131D] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] cursor-pointer"
                >
                  {timerActive ? 'Pause' : 'Resume'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Setup Bar */}
        <div className="rounded-2xl p-4 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Subject
            </label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-sm text-slate-900 dark:text-white"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.examTitle}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Duration
            </label>
            <select
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-sm text-slate-900 dark:text-white"
            >
              <option value={15}>15 min</option>
              <option value={20}>20 min</option>
              <option value={30}>30 min</option>
              <option value={45}>45 min</option>
            </select>
          </div>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleStartExam()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {busy === 'generate' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{busy === 'generate' ? 'Building Exam Paper...' : 'Generate & Start Exam'}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>{error}</span>
            {busy === null && (
              <button
                type="button"
                onClick={() => (exam && !result ? void handleSubmitExam() : void handleStartExam())}
                className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Active Exam Questions */}
        {exam && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {exam.title}
              </h2>
              <span className="font-mono-tabular text-xs text-slate-500">
                {(Array.isArray(exam.questions) ? exam.questions : []).length} questions · {exam.totalPoints} points total
              </span>
            </div>

            {(Array.isArray(exam.questions) ? exam.questions : []).map((q, idx) => {
              const gradedItem = (Array.isArray(result?.items) ? result.items : []).find(
                (i) => i.questionId === q.id,
              );
              return (
                <div
                  key={q.id}
                  className="rounded-2xl p-5 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono-tabular font-semibold uppercase">
                      Q{idx + 1} · {q.kind} · {q.points} pts
                    </span>
                    <span>{q.subtopic}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white leading-relaxed">
                    <RichMathText text={q.prompt} />
                  </p>

                  {q.kind === 'mcq' && q.options?.length ? (
                    <div className="grid sm:grid-cols-2 gap-2">
                      {q.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={Boolean(result)}
                          onClick={() => setAnswers((p) => ({ ...p, [q.id]: opt }))}
                          className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                            answers[q.id] === opt
                              ? 'bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 border-slate-900 dark:border-[#80FF3B] font-semibold'
                              : 'bg-[#F8FAFC] dark:bg-[#0D131D] border-[#DCE3EC] dark:border-[#243044] text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <RichMathText text={opt} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <textarea
                      rows={q.kind === 'essay' ? 6 : 3}
                      disabled={Boolean(result)}
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                      placeholder={
                        q.kind === 'essay'
                          ? 'Write your structured essay response with mechanisms, proofs, or concrete examples...'
                          : 'Write a concise, precise short answer...'
                      }
                      className="w-full p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
                    />
                  )}

                  {/* Per-Question AI Rubric Grading & Upgrade Guide */}
                  {gradedItem && (
                    <div className="p-4 rounded-xl bg-[#F6F8FB] dark:bg-[#0B1018] border border-[#DCE3EC] dark:border-[#1E2738] space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          Rubric Verdict: {gradedItem.verdict}
                        </span>
                        <span className="font-mono-tabular font-bold text-[#3F9E14] dark:text-[#80FF3B]">
                          {gradedItem.earnedPoints} / {gradedItem.maxPoints} pts
                        </span>
                      </div>
                      {gradedItem.missingCriteria?.length > 0 && (
                        <div className="text-amber-700 dark:text-amber-300">
                          <strong>Missing points:</strong> {gradedItem.missingCriteria.join(' · ')}
                        </div>
                      )}
                      <div className="p-3 rounded-lg bg-white dark:bg-[#131A26] border border-[#CBE7BD] dark:border-[#244029]">
                        <div className="font-semibold text-[#2E7D10] dark:text-[#80FF3B] mb-1">
                          How to Upgrade to Full Marks ({gradedItem.maxPoints}/{gradedItem.maxPoints})
                        </div>
                        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                          <RichMathText text={gradedItem.upgradeToFullMarks} />
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {!result && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy === 'grade'}
                  onClick={() => void handleSubmitExam()}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {busy === 'grade' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                  <span>{busy === 'grade' ? 'Grading Against Rubric...' : 'Submit Exam for AI Grading'}</span>
                </button>
              </div>
            )}

            {result && (
              <div className="rounded-2xl p-5 bg-[#F4F9F1] dark:bg-[#121D15] border border-[#CBE7BD] dark:border-[#244029] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    Final Exam Score
                  </span>
                  <span className="font-mono-tabular text-2xl font-bold text-[#2E7D10] dark:text-[#80FF3B]">
                    {result.totalEarned}/{result.totalMax} ({result.percentage}%)
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {result.overallSummary}
                </p>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleStartExam()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Generate New Mock Exam</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. HOMEWORK & ESSAY RUBRIC CHECKER + CITATION ASSISTANT
 * ============================================================================ */
interface RubricCheckerViewProps {
  activeNote?: Note | null;
}

export function RubricCheckerView({ activeNote = null }: RubricCheckerViewProps) {
  const [draft, setDraft] = useState('');
  const [rubric, setRubric] = useState(
    '1. Clear thesis statement (20 pts)\n2. Evidence-backed mechanism or proof (40 pts)\n3. Edge cases / counter-arguments addressed (25 pts)\n4. Academic clarity and properly formatted citations (15 pts)',
  );
  const [rawSources, setRawSources] = useState('');
  const [citationStyle, setCitationStyle] = useState<'APA' | 'MLA' | 'IEEE'>('APA');
  const [result, setResult] = useState<RubricCheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [copiedAllCitations, setCopiedAllCitations] = useState(false);
  const activeNoteDraftText = useMemo(() => formatNoteAsPlainText(activeNote), [activeNote]);

  const handleCheck = async () => {
    if (!draft.trim() || !rubric.trim()) {
      setError('Paste both your essay/assignment draft and the grading rubric.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await aiClient.checkRubric({
        draft,
        rubric,
        citationStyle,
        rawSources,
      });
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Rubric evaluation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 sm:px-8 py-5 sm:py-6 bg-[var(--be-env-paper)] transition-colors duration-300">
      <div className="max-w-4xl mx-auto space-y-6">
        <ToolHelpBanner
          toolId="rubric-checker"
          title="Essay Grader & Citation Formatter"
          whatItDoes="Audits your essay or lab report draft against your teacher's rubric before you turn it in, spots weak arguments, and formats citations in APA, MLA, or IEEE."
          steps={[
            'Paste your assignment draft on the left and your teacher’s grading rubric on the right.',
            'Optionally paste raw source links or book titles and choose APA, MLA, or IEEE.',
            'Click "Audit Draft" to see your estimated score, missing criteria, stronger rewrites, and copy-ready citations.',
          ]}
        />

        <div className="border-b border-[#E5ECF4] dark:border-[#1E2738] pb-5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
            <ClipboardCheck className="w-4 h-4" />
            <span>Homework, Essay Rubric &amp; Citation Assistant</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            Pre-Submission Rubric Audit
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Paste your draft alongside your professor&apos;s rubric to flag missing criteria,
            strengthen weak arguments, and auto-format APA / MLA / IEEE citations.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Assignment / Essay Draft
              </label>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                {countWords(draft)} words
              </span>
            </div>
            <textarea
              rows={9}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (isSubmitShortcut(e) && !busy && draft.trim() && rubric.trim()) {
                  e.preventDefault();
                  void handleCheck();
                }
              }}
              placeholder="Paste your lab report, essay, or short-answer homework draft here... (Ctrl/Cmd+Enter to audit)"
              className="w-full p-3.5 rounded-2xl bg-[#F8FAFC] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#243044] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
            />
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Professor&apos;s Rubric
              </label>
              <textarea
                rows={4}
                value={rubric}
                onChange={(e) => setRubric(e.target.value)}
                className="w-full p-3 rounded-2xl bg-[#F8FAFC] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Raw Sources to Format
                </label>
                <div className="inline-flex rounded-lg bg-[#EEF2F7] dark:bg-[#141C29] p-0.5 text-[11px]">
                  {(['APA', 'MLA', 'IEEE'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCitationStyle(st)}
                      className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
                        citationStyle === st
                          ? 'bg-white dark:bg-[#223047] text-slate-950 dark:text-white font-semibold'
                          : 'text-slate-500'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                value={rawSources}
                onChange={(e) => setRawSources(e.target.value)}
                placeholder="Paste URLs, book titles, authors, or DOIs (one per line)..."
                className="w-full p-3 rounded-2xl bg-[#F8FAFC] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>{error}</span>
            {draft.trim() && rubric.trim() && !busy && (
              <button
                type="button"
                onClick={() => void handleCheck()}
                className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy || !draft.trim()}
            onClick={() => void handleCheck()}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardCheck className="w-4 h-4" />}
            <span>{busy ? 'Auditing Against Rubric...' : `Audit Draft & Format ${citationStyle} Citations`}</span>
          </button>

          {activeNoteDraftText && (
            <button
              type="button"
              onClick={() => {
                setDraft(activeNoteDraftText);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#131A26] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] dark:hover:border-[#80FF3B] transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
              <span>Load Current Note</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setDraft(
                'Dijkstra’s algorithm computes shortest paths in weighted graphs by greedily selecting the unsettled vertex with the minimum tentative distance. Using a binary min-heap reduces runtime to O((V + E) log V), making it efficient for sparse road networks. However, because once a node is settled its distance is never reconsidered, negative edge weights can break optimality.',
              );
              setRawSources(
                'Cormen, T. H., Leiserson, C. E., Rivest, R. L., & Stein, C. (2022). Introduction to Algorithms (4th ed.). MIT Press.',
              );
              setError(null);
            }}
            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3EC] dark:border-[#243044] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#172030] transition-colors cursor-pointer"
          >
            Try Sample Draft
          </button>
        </div>

        {result && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            <div className="rounded-2xl p-5 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] flex flex-wrap items-center justify-between gap-4">
              <div className="max-w-2xl">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Summary Feedback
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-100 mt-1 leading-relaxed">
                  {result.summaryFeedback}
                </p>
              </div>
              <div className="text-right">
                <div className="font-mono-tabular text-3xl font-bold text-[#3F9E14] dark:text-[#80FF3B]">
                  {result.estimatedScore}/{result.maxScore}
                </div>
                <div className="text-[11px] text-slate-500">Estimated Rubric Score</div>
              </div>
            </div>

            {Array.isArray(result.missingCriteria) && result.missingCriteria.length > 0 && (
              <div className="rounded-2xl p-4 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60 space-y-1.5">
                <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Missing Rubric Criteria
                </div>
                <ul className="list-disc list-inside text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  {result.missingCriteria.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(result.weakArguments) && result.weakArguments.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Weak Arguments &amp; Suggested Revisions
                </div>
                {result.weakArguments.map((w, i) => (
                  <div
                    key={i}
                    className="rounded-xl p-4 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-2 text-xs"
                  >
                    <div className="text-slate-500 italic">&ldquo;{w.excerpt}&rdquo;</div>
                    <div className="text-red-700 dark:text-red-300">
                      <strong>Critique:</strong> {w.critique}
                    </div>
                    <div className="text-emerald-800 dark:text-emerald-300">
                      <strong>Stronger Revision:</strong> {w.revision}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {Array.isArray(result.formattedCitations) && result.formattedCitations.length > 0 && (
              <div className="rounded-2xl p-4 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Formatted {citationStyle} Citations
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void copyTextToClipboard(result.formattedCitations.join('\n'));
                      setCopiedAllCitations(true);
                      window.setTimeout(() => setCopiedAllCitations(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#0D131D] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-[#3F9E14] cursor-pointer"
                  >
                    {copiedAllCitations ? (
                      <Check className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedAllCitations ? 'Copied All' : 'Copy All'}</span>
                  </button>
                </div>
                {result.formattedCitations.map((cit, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-white dark:bg-[#0D131D] border border-[#E5ECF4] dark:border-[#1E2738] text-xs"
                  >
                    <span className="text-slate-800 dark:text-slate-200">{cit}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void copyTextToClipboard(cit);
                        setCopiedIdx(i);
                        window.setTimeout(() => setCopiedIdx(null), 1600);
                      }}
                      aria-label={`Copy citation ${i + 1}`}
                      className="text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                    >
                      {copiedIdx === i ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
