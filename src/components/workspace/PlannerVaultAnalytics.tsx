import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  Copy,
  Flame,
  Library,
  Lightbulb,
  Loader2,
  Printer,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import { aiClient } from '../../services/aiClient';
import { haptics } from '../../services/haptics';
import {
  buildAdaptiveExamSchedule,
  computeWeakSpots,
  extractVaultItems,
} from '../../services/workspaceStorage';
import { copyTextToClipboard, isSubmitShortcut } from '../../utils/workspaceHelpers';
import { LatexBlock } from './LatexBlock';
import { ToolHelpBanner } from './ToolHelpBanner';
import type {
  CenterViewMode,
  Note,
  PersonalizedStudyPlan,
  QuizAttempt,
  StudyLog,
  Subject,
} from '../../types/workspace';

/* ============================================================================
 * 1. WEAK-SPOT RADAR + ADAPTIVE EXAM PLANNER + MNEMONIC GENERATOR
 * ============================================================================ */
interface WeakSpotsPlannerViewProps {
  subjects: Subject[];
  activeSubjectId: string;
  notes: Note[];
  quizAttempts: QuizAttempt[];
  onUpdateSubject: (subject: Subject) => void;
  onJumpToView: (view: CenterViewMode) => void;
  onPracticeTopic?: (topic: string) => void;
}

export function WeakSpotsPlannerView({
  subjects,
  activeSubjectId,
  notes,
  quizAttempts,
  onUpdateSubject,
  onJumpToView,
  onPracticeTopic,
}: WeakSpotsPlannerViewProps) {
  const [plannerTab, setPlannerTab] = useState<'plan' | 'practice' | 'memory'>('plan');
  const [selectedSubjectId, setSelectedSubjectId] = useState(
    activeSubjectId || subjects[0]?.id || '',
  );

  useEffect(() => {
    if (activeSubjectId) setSelectedSubjectId(activeSubjectId);
  }, [activeSubjectId]);

  const subject = subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null;

  const weakSpots = useMemo(
    () => computeWeakSpots(subject?.id || null, quizAttempts),
    [subject?.id, quizAttempts],
  );

  const subjectNotes = useMemo(
    () => notes.filter((n) => n.subjectId === subject?.id),
    [notes, subject?.id],
  );

  const schedule = useMemo(
    () => (subject ? buildAdaptiveExamSchedule(subject, weakSpots, subjectNotes) : []),
    [subject, weakSpots, subjectNotes],
  );

  // Personalized AI Study Plan Builder State (persisted per subject)
  const [dailyHours, setDailyHours] = useState(2);
  const [comfortLevel, setComfortLevel] = useState<
    'starting-fresh' | 'somewhat-familiar' | 'final-review'
  >('somewhat-familiar');
  const [aiPlan, setAiPlan] = useState<PersonalizedStudyPlan | null>(null);
  const [completedTasks, setCompletedTasks] = useState<Record<string, boolean>>({});
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  useEffect(() => {
    if (!subject) return;
    try {
      const saved = localStorage.getItem(`be_study_plan_${subject.id}`);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          plan: PersonalizedStudyPlan;
          completed: Record<string, boolean>;
        };
        setAiPlan(parsed.plan || null);
        setCompletedTasks(parsed.completed || {});
      } else {
        setAiPlan(null);
        setCompletedTasks({});
      }
    } catch {
      setAiPlan(null);
      setCompletedTasks({});
    }
  }, [subject?.id]);

  const persistPlan = (
    subjId: string,
    plan: PersonalizedStudyPlan | null,
    completed: Record<string, boolean>,
  ) => {
    try {
      if (plan) {
        localStorage.setItem(`be_study_plan_${subjId}`, JSON.stringify({ plan, completed }));
      }
    } catch {
      // ignore quota
    }
  };

  const handleGenerateAiPlan = async () => {
    if (!subject) return;
    setPlanBusy(true);
    setPlanError(null);
    try {
      const plan = await aiClient.generateStudyPlan({
        subjectName: subject.name,
        examTitle: subject.examTitle || `${subject.name} Exam`,
        examDate: subject.examDate || new Date(Date.now() + 86400000 * 10).toISOString().slice(0, 10),
        dailyHours,
        comfortLevel,
        syllabus: subject.syllabus || subjectNotes.map((n) => n.title).join(', '),
        weakTopics: weakSpots.map((w) => w.subtopic),
      });
      setAiPlan(plan);
      setCompletedTasks({});
      persistPlan(subject.id, plan, {});
    } catch (err: unknown) {
      setPlanError(err instanceof Error ? err.message : 'Could not build personalized study plan.');
    } finally {
      setPlanBusy(false);
    }
  };

  const togglePlanTask = (taskId: string) => {
    if (!subject || !aiPlan) return;
    haptics.soft();
    const next = { ...completedTasks, [taskId]: !completedTasks[taskId] };
    setCompletedTasks(next);
    persistPlan(subject.id, aiPlan, next);
  };

  // Integrated Mnemonic & Memory Hook Generator
  const [mnemonicInput, setMnemonicInput] = useState(
    'Right Atrium -> Tricuspid Valve -> Right Ventricle -> Pulmonary Valve -> Lungs -> Left Atrium -> Mitral Valve -> Left Ventricle -> Aorta',
  );
  const [mnemonicStyle, setMnemonicStyle] = useState<'acronym' | 'story' | 'visual'>('story');
  const [mnemonicBusy, setMnemonicBusy] = useState(false);
  const [mnemonicError, setMnemonicError] = useState<string | null>(null);
  const [copiedMnemonic, setCopiedMnemonic] = useState(false);
  const [mnemonicResult, setMnemonicResult] = useState<{
    acronym: string;
    acronymBreakdown: string[];
    storyHook: string;
    visualCue: string;
  } | null>(null);

  const handleGenerateMnemonic = async () => {
    if (!mnemonicInput.trim()) return;
    setMnemonicBusy(true);
    setMnemonicError(null);
    try {
      const res = await aiClient.generateMnemonics({
        listText: mnemonicInput.trim(),
        style: mnemonicStyle,
      });
      setMnemonicResult(res);
    } catch (err: unknown) {
      setMnemonicError(err instanceof Error ? err.message : 'Mnemonic generation failed.');
    } finally {
      setMnemonicBusy(false);
    }
  };

  const aiPlanDays = Array.isArray(aiPlan?.days) ? aiPlan.days : [];
  const totalAiTasks = aiPlanDays.reduce(
    (sum, d) => sum + (Array.isArray(d.tasks) ? d.tasks.length : 0),
    0,
  );
  const doneAiTasks = aiPlanDays.reduce(
    (sum, d) =>
      sum +
      (Array.isArray(d.tasks)
        ? d.tasks.filter((t) => Boolean(completedTasks[t.id])).length
        : 0),
    0,
  );

  return (
    <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 sm:px-8 py-5 sm:py-6 bg-[var(--be-env-paper)] transition-colors duration-300">
      <div className="max-w-5xl mx-auto space-y-6">
        <ToolHelpBanner
          toolId="weak-spots"
          title="Study Planner & Weak-Spot Radar"
          whatItDoes="Turns your exam date, daily study hours, and quiz mistakes into a realistic day-by-day checklist—plus a Mnemonic generator for hard-to-memorize lists."
          steps={[
            'Set your Exam Date, daily study hours, and comfort level on the Daily Plan tab.',
            'Click "Build My Personalized Study Plan" and check off daily tasks as you finish them.',
            'Switch to "Topics to Practice" to launch weak topics directly in Teach-to-Learn, or "Memory Tricks" to build catchy acronyms.',
          ]}
        />

        {/* Header + Subject Picker */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5ECF4] dark:border-[#1E2738] pb-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
              <Target className="w-4 h-4" />
              <span>Study Planner</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
              Plan Your Exam Without Guesswork
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Pick your tab below: build a daily checklist, see which topics need practice, or create memory tricks.
            </p>
          </div>

          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#243044] text-sm font-medium text-slate-900 dark:text-white"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Simple 3-Tab Switcher so Complex Planner Tools Feel Effortless */}
        <div
          role="tablist"
          aria-label="Study Planner sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EEF2F7] dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#222C3E]"
        >
          {(
            [
              { id: 'plan', label: '1. Daily Plan' },
              {
                id: 'practice',
                label: `2. Topics to Practice (${weakSpots.length})`,
              },
              { id: 'memory', label: '3. Memory Tricks' },
            ] as const
          ).map((t) => {
            const active = plannerTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  haptics.soft();
                  setPlannerTab(t.id);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#1F2B3F] text-slate-950 dark:text-white font-semibold shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: DAILY PLAN (Setup + Single Clean Schedule) */}
        {plannerTab === 'plan' && subject && (
          <div className="rounded-2xl p-4 sm:p-5 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Exam Title
                </label>
                <input
                  value={subject.examTitle}
                  onChange={(e) => onUpdateSubject({ ...subject, examTitle: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-xs font-medium text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Exam Date
                </label>
                <input
                  type="date"
                  value={subject.examDate}
                  onChange={(e) => onUpdateSubject({ ...subject, examDate: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] font-mono-tabular text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Study Time Per Day
                </label>
                <select
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-900 dark:text-white"
                >
                  <option value={1}>1 hour / day</option>
                  <option value={1.5}>1.5 hours / day</option>
                  <option value={2}>2 hours / day</option>
                  <option value={3}>3 hours / day</option>
                  <option value={4}>4 hours / day</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Current Comfort Level
                </label>
                <select
                  value={comfortLevel}
                  onChange={(e) =>
                    setComfortLevel(
                      e.target.value as 'starting-fresh' | 'somewhat-familiar' | 'final-review',
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-900 dark:text-white"
                >
                  <option value="starting-fresh">Starting from scratch</option>
                  <option value="somewhat-familiar">Somewhat familiar</option>
                  <option value="final-review">Final review polish</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Topics / Syllabus to Cover
              </label>
              <input
                value={subject.syllabus}
                onChange={(e) => onUpdateSubject({ ...subject, syllabus: e.target.value })}
                placeholder="e.g. Derivatives, Chain Rule, Integration by Parts, Kinematics..."
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onJumpToView('cheat-sheet')}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#172030] border border-[#DCE3EC] dark:border-[#263348] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  1-Page Cheat Sheet
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToView('exam-simulator')}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#172030] border border-[#DCE3EC] dark:border-[#263348] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Take Mock Exam
                </button>
              </div>

              <button
                type="button"
                disabled={planBusy}
                onClick={() => void handleGenerateAiPlan()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {planBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {planBusy
                    ? 'Building Custom Schedule...'
                    : aiPlan
                      ? 'Regenerate AI Study Plan'
                      : 'Build My Personalized Study Plan'}
                </span>
              </button>
            </div>

            {planError && (
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
                <span>{planError}</span>
                {!planBusy && (
                  <button
                    type="button"
                    onClick={() => void handleGenerateAiPlan()}
                    className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* AI-Generated Interactive Daily Checklist Schedule (shown on Daily Plan tab) */}
        {plannerTab === 'plan' && aiPlan && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {aiPlan.planTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{aiPlan.summary}</p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
                {doneAiTasks} / {totalAiTasks} tasks completed
              </span>
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              {aiPlanDays.map((day) => (
                <div
                  key={day.dayNumber}
                  className="rounded-xl p-4 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono-tabular font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
                      {day.dateLabel}
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      {day.focusTopic}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{day.goal}</p>
                  <div className="space-y-1.5 pt-1">
                    {(Array.isArray(day.tasks) ? day.tasks : []).map((task) => {
                      const isDone = Boolean(completedTasks[task.id]);
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => togglePlanTask(task.id)}
                          className="w-full flex items-start justify-between gap-2 p-2 rounded-lg bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#E5ECF4] dark:border-[#1E2738] text-left cursor-pointer"
                        >
                          <span className="flex items-start gap-2 text-xs">
                            <span
                              className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                isDone
                                  ? 'bg-[#3F9E14] border-[#3F9E14] text-white'
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {isDone && <Check className="w-3 h-3" />}
                            </span>
                            <span
                              className={
                                isDone
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-800 dark:text-slate-100'
                              }
                            >
                              {task.label}
                            </span>
                          </span>
                          <span className="font-mono-tabular text-[10px] text-slate-500 shrink-0">
                            {task.durationMinutes}m
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Automatic Starter Schedule (only shown when no AI plan is built yet, avoiding duplicate schedules) */}
        {plannerTab === 'plan' && !aiPlan && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Starter Countdown Schedule
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">
                Click the green button above for an interactive checklist
              </span>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              {schedule.map((day) => (
                <div
                  key={day.dayIndex}
                  className="rounded-xl p-4 bg-[#F8FAFC] dark:bg-[#121926] border border-[#DCE3EC] dark:border-[#222C3E] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                      Day {day.dayIndex} · {day.date}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        day.priority === 'Urgent Weak Spot'
                          ? 'text-red-600 dark:text-red-400'
                          : day.priority === 'Timed Simulation'
                            ? 'text-[#3F9E14] dark:text-[#80FF3B]'
                            : 'text-slate-500'
                      }`}
                    >
                      {day.priority}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {day.focusTopic}
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside">
                    {day.tasks.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: TOPICS TO PRACTICE (Plain-English Weak Spots) */}
        {plannerTab === 'practice' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Topics That Need Extra Practice ({weakSpots.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Automatically updated whenever you miss a question in a Quick Quiz or Mock Exam.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onJumpToView('exam-simulator')}
                className="px-3 py-1.5 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                Practice With Mock Exam
              </button>
            </div>
            {weakSpots.length === 0 ? (
              <div className="rounded-xl p-6 border border-dashed border-[#CBD5E1] dark:border-[#263348] text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  You&apos;re all caught up on this subject!
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  No weak topics detected yet. Take a Quick Quiz or Mock Exam and any tricky concepts will show up here automatically.
                </p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {weakSpots.map((w) => {
                  const levelLabel =
                    w.weaknessScore >= 65
                      ? 'Needs Practice'
                      : w.weaknessScore >= 35
                        ? 'Quick Refresh'
                        : 'Almost Mastered';
                  return (
                    <div
                      key={`${w.subjectId}-${w.subtopic}`}
                      className="rounded-xl p-4 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {w.subtopic}
                          </span>
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                            {levelLabel}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
                            style={{ width: `${w.weaknessScore}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-tabular">
                          {w.missedInQuizzes} quiz miss{w.missedInQuizzes === 1 ? '' : 'es'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (onPracticeTopic) {
                            onPracticeTopic(w.subtopic);
                          } else {
                            onJumpToView('feynman');
                          }
                        }}
                        className="w-full py-1.5 rounded-lg bg-[#F4F8F2] dark:bg-[#152417] border border-[#D4E8CB] dark:border-[#26462A] text-[11px] font-semibold text-[#2E7D10] dark:text-[#80FF3B] hover:bg-[#EAF5E4] dark:hover:bg-[#1B311E] transition-colors cursor-pointer"
                      >
                        Practice in Teach-to-Learn
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MEMORY TRICKS (Mnemonics Generator) */}
        {plannerTab === 'memory' && (
        <div className="rounded-2xl p-5 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Mnemonic &amp; Memory Hook Generator
              </h2>
            </div>
            <div className="inline-flex rounded-lg bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] p-0.5 text-[11px]">
              {(['acronym', 'story', 'visual'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setMnemonicStyle(st)}
                  className={`px-2.5 py-1 rounded-md capitalize cursor-pointer ${
                    mnemonicStyle === st
                      ? 'bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 font-semibold'
                      : 'text-slate-500'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={2}
            value={mnemonicInput}
            onChange={(e) => setMnemonicInput(e.target.value)}
            onKeyDown={(e) => {
              if (isSubmitShortcut(e) && !mnemonicBusy && mnemonicInput.trim()) {
                e.preventDefault();
                void handleGenerateMnemonic();
              }
            }}
            placeholder="Paste a hard-to-memorize list, pathway, taxonomy, or timeline... (Ctrl/Cmd+Enter to generate)"
            className="w-full p-3 rounded-xl bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={mnemonicBusy || !mnemonicInput.trim()}
              onClick={() => void handleGenerateMnemonic()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              {mnemonicBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{mnemonicBusy ? 'Crafting Memory Hooks...' : 'Generate Acronym & Story Hook'}</span>
            </button>

            {mnemonicResult && (
              <button
                type="button"
                onClick={() => {
                  const breakdown = (Array.isArray(mnemonicResult.acronymBreakdown)
                    ? mnemonicResult.acronymBreakdown
                    : []
                  ).join('\n');
                  const text = `Acronym: ${mnemonicResult.acronym}\n${breakdown}\n\nStory Hook: ${mnemonicResult.storyHook}\n\nVisual Cue: ${mnemonicResult.visualCue}`;
                  void copyTextToClipboard(text.trim());
                  setCopiedMnemonic(true);
                  window.setTimeout(() => setCopiedMnemonic(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#172030] border border-[#DCE3EC] dark:border-[#263348] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] cursor-pointer"
              >
                {copiedMnemonic ? (
                  <Check className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedMnemonic ? 'Copied' : 'Copy Memory Trick'}</span>
              </button>
            )}
          </div>

          {mnemonicError && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
              <span>{mnemonicError}</span>
              {!mnemonicBusy && (
                <button
                  type="button"
                  onClick={() => void handleGenerateMnemonic()}
                  className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {mnemonicResult && (
            <div className="grid md:grid-cols-3 gap-3 pt-1">
              <div className="rounded-xl p-3.5 bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#222C3E] space-y-1.5">
                <div className="text-[11px] font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
                  Acronym: {mnemonicResult.acronym}
                </div>
                <ul className="text-xs text-slate-700 dark:text-slate-200 space-y-0.5">
                  {(Array.isArray(mnemonicResult.acronymBreakdown)
                    ? mnemonicResult.acronymBreakdown
                    : []
                  ).map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl p-3.5 bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#222C3E] space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">Vivid Story Hook</div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {mnemonicResult.storyHook}
                </p>
              </div>
              <div className="rounded-xl p-3.5 bg-white dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#222C3E] space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">Visual Memory Cue</div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {mnemonicResult.visualCue}
                </p>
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
 * 2. FORMULA, DATE & DEFINITION VAULT (CHEAT-SHEET EXTRACTOR)
 * ============================================================================ */
interface FormulaVaultViewProps {
  subjects: Subject[];
  activeSubjectId: string;
  notes: Note[];
  onOpenNote: (noteId: string) => void;
}

export function FormulaVaultView({
  subjects,
  activeSubjectId,
  notes,
  onOpenNote,
}: FormulaVaultViewProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>(activeSubjectId || 'all');
  const [kindFilter, setKindFilter] = useState<'all' | 'formula' | 'definition' | 'code' | 'date'>(
    'all',
  );
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (activeSubjectId && subjectFilter !== 'all') {
      setSubjectFilter(activeSubjectId);
    }
  }, [activeSubjectId]);

  const scopedNotes = useMemo(
    () => (subjectFilter === 'all' ? notes : notes.filter((n) => n.subjectId === subjectFilter)),
    [notes, subjectFilter],
  );

  const items = useMemo(() => {
    const raw = extractVaultItems(scopedNotes);
    const q = search.trim().toLowerCase();
    return raw.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (q && !item.content.toLowerCase().includes(q) && !item.noteTitle.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [scopedNotes, kindFilter, search]);

  return (
    <div className="print-only-expand flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 sm:px-8 py-5 sm:py-6 bg-[var(--be-env-paper)] transition-colors duration-300">
      <div className="max-w-5xl mx-auto space-y-6">
        <ToolHelpBanner
          toolId="vault"
          title="Formula & Definition Vault"
          whatItDoes="Automatically collects every math equation, code block, exam callout, and date from all your notes into one searchable reference library."
          steps={[
            'Filter by Subject or category (Formulas, Definitions, Code, Dates) using the bar below.',
            'Click the note title on any card to jump straight back to the exact note it came from.',
            'Click "Print Cheat-Sheet" anytime to print or save your formula bank as a PDF.',
          ]}
        />

        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5ECF4] dark:border-[#1E2738] pb-5">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
              <Library className="w-4 h-4" />
              <span>Formula, Date &amp; Definition Vault</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
              Auto-Scraped Printable Cheat-Sheet
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Every LaTeX equation, code snippet, exam priority rule, and historical date across
              your notes—organized in one searchable reference.
            </p>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Cheat-Sheet</span>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="no-print flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search equations, definitions, or snippets..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="all">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl bg-[#EEF2F7] dark:bg-[#131A26] p-0.5 text-xs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'formula', label: 'Formulas' },
                { id: 'definition', label: 'Definitions' },
                { id: 'code', label: 'Code' },
                { id: 'date', label: 'Dates' },
              ] as const
            ).map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setKindFilter(k.id)}
                className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                  kindFilter === k.id
                    ? 'bg-white dark:bg-[#223047] text-slate-950 dark:text-white font-semibold'
                    : 'text-slate-500'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
        </div>

        {/* Vault Grid */}
        {items.length === 0 ? (
          <div className="rounded-2xl p-8 border border-dashed border-[#CBD5E1] dark:border-[#263348] text-center text-sm text-slate-500">
            No matching vault entries found. Add LaTeX, Code, or Exam Callout blocks to your notes.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl p-4 bg-[#FAFBFD] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold uppercase tracking-wide text-[#3F9E14] dark:text-[#80FF3B]">
                      {item.title}
                    </span>
                    <div className="no-print flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          haptics.soft();
                          void copyTextToClipboard(item.content);
                          setCopiedId(item.id);
                          window.setTimeout(
                            () => setCopiedId((cur) => (cur === item.id ? null : cur)),
                            1600,
                          );
                        }}
                        aria-label={`Copy ${item.title} from ${item.noteTitle}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#0D131D] text-slate-600 dark:text-slate-300 hover:border-[#3F9E14] dark:hover:border-[#80FF3B] hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenNote(item.noteId)}
                        className="inline-flex items-center gap-0.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <span className="truncate max-w-[130px]">{item.noteTitle}</span>
                        <ArrowUpRight className="w-3 h-3 shrink-0" />
                      </button>
                    </div>
                  </div>

                  {item.kind === 'formula' ? (
                    <div className="p-3 rounded-xl bg-white dark:bg-[#0D131D] border border-[#E5ECF4] dark:border-[#1E2738]">
                      <LatexBlock expression={item.content} />
                    </div>
                  ) : item.kind === 'code' ? (
                    <pre className="p-3 rounded-xl bg-[#0D1117] text-emerald-300 font-mono text-[11px] overflow-x-auto leading-relaxed">
                      {item.content}
                    </pre>
                  ) : (
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {item.content}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. PROGRESS ANALYTICS, STREAK, MASTERY RINGS & STUDY HEATMAP
 * ============================================================================ */
interface ProgressAnalyticsViewProps {
  subjects: Subject[];
  notes: Note[];
  quizAttempts: QuizAttempt[];
  studyLogs: StudyLog[];
  streakDays: number;
  xp: number;
}

export function ProgressAnalyticsView({
  subjects,
  notes,
  quizAttempts,
  studyLogs,
  streakDays,
  xp,
}: ProgressAnalyticsViewProps) {
  const level = Math.floor(xp / 250) + 1;
  const levelProgress = Math.round(((xp % 250) / 250) * 100);

  const totalMinutes = useMemo(
    () => studyLogs.reduce((acc, l) => acc + l.minutes, 0),
    [studyLogs],
  );

  const avgQuizScore = useMemo(() => {
    if (quizAttempts.length === 0) return 0;
    return Math.round(
      quizAttempts.reduce((acc, a) => acc + a.scorePercent, 0) / quizAttempts.length,
    );
  }, [quizAttempts]);

  // 14-day heatmap cells
  const heatmapDays = useMemo(() => {
    const minutesByDate = new Map<string, number>();
    studyLogs.forEach((l) => {
      minutesByDate.set(l.date, (minutesByDate.get(l.date) || 0) + l.minutes);
    });
    const out: Array<{ date: string; label: string; minutes: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      out.push({
        date: iso,
        label: d.toLocaleDateString([], { weekday: 'short', day: 'numeric' }),
        minutes: minutesByDate.get(iso) || 0,
      });
    }
    return out;
  }, [studyLogs]);

  // Per-subject mastery ring calculation from quiz accuracy + note coverage
  const subjectMastery = useMemo(() => {
    return subjects.map((s) => {
      const attempts = quizAttempts.filter((a) => a.subjectId === s.id);
      const subjectNotes = notes.filter((n) => n.subjectId === s.id);
      const quizAvg = attempts.length
        ? attempts.reduce((acc, a) => acc + a.scorePercent, 0) / attempts.length
        : 65;
      const noteCoverage = Math.min(100, subjectNotes.length * 35);
      const score = Math.round(quizAvg * 0.7 + noteCoverage * 0.3);
      return { subject: s, score, attemptCount: attempts.length, noteCount: subjectNotes.length };
    });
  }, [subjects, quizAttempts, notes]);

  return (
    <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 sm:px-8 py-5 sm:py-6 bg-[var(--be-env-paper)] transition-colors duration-300">
      <div className="max-w-5xl mx-auto space-y-7">
        <ToolHelpBanner
          toolId="analytics"
          title="My Study Progress & Heatmap"
          whatItDoes="Tracks your study streak, XP level, quiz averages, subject mastery rings, and 14-day focus history so you can see how ready you are for exams."
          steps={[
            'Check your Subject Mastery Rings to see which class needs the most attention this week.',
            'Complete quizzes, practice Teach-to-Learn, or finish Pomodoro Focus timers to grow your XP and streak.',
            'Use the 14-day heatmap to build a steady daily study habit instead of last-minute cramming.',
          ]}
        />

        <div className="border-b border-[#E5ECF4] dark:border-[#1E2738] pb-5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#3F9E14] dark:text-[#80FF3B]">
            <TrendingUp className="w-4 h-4" />
            <span>Study Progress, Mastery Rings &amp; XP</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            Exam Readiness Analytics
          </h1>
        </div>

        {/* Clean 4-Metric Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl p-4 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E]">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Daily Streak</span>
              <Flame className="w-4 h-4 text-amber-500" />
            </div>
            <div className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white mt-2">
              {streakDays}d
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Consistent daily recall</div>
          </div>

          <div className="rounded-2xl p-4 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E]">
            <div className="text-xs text-slate-500">Level {level} Scholar</div>
            <div className="font-mono-tabular text-3xl font-bold text-[#3F9E14] dark:text-[#80FF3B] mt-2">
              {xp} XP
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#3F9E14] dark:bg-[#80FF3B]"
                style={{ width: `${levelProgress}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl p-4 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E]">
            <div className="text-xs text-slate-500">Avg Quiz Score</div>
            <div className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white mt-2">
              {avgQuizScore}%
            </div>
            <div className="text-[11px] text-slate-500 mt-1 font-mono-tabular">
              {quizAttempts.length} graded attempts
            </div>
          </div>

          <div className="rounded-2xl p-4 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E]">
            <div className="text-xs text-slate-500">Logged Study Time</div>
            <div className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white mt-2">
              {(totalMinutes / 60).toFixed(1)}h
            </div>
            <div className="text-[11px] text-slate-500 mt-1 font-mono-tabular">
              {totalMinutes} focused minutes
            </div>
          </div>
        </div>

        {/* Subject Mastery Rings */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Subject Mastery Rings
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjectMastery.map(({ subject, score, attemptCount, noteCount }) => {
              const r = 34;
              const circ = 2 * Math.PI * r;
              const offset = circ - (score / 100) * circ;
              return (
                <div
                  key={subject.id}
                  className="rounded-2xl p-4 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] flex items-center gap-4"
                >
                  <svg className="w-20 h-20 -rotate-90 shrink-0" viewBox="0 0 84 84">
                    <circle
                      cx="42"
                      cy="42"
                      r={r}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="8"
                      className="text-slate-100 dark:text-slate-800"
                    />
                    <circle
                      cx="42"
                      cy="42"
                      r={r}
                      fill="none"
                      stroke={subject.color}
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={circ}
                      strokeDashoffset={offset}
                    />
                  </svg>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {subject.name}
                    </div>
                    <div className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                      {score}%
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono-tabular">
                      {attemptCount} quiz{attemptCount === 1 ? '' : 'zes'} · {noteCount} note{noteCount === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 14-Day Study Heatmap */}
        <div className="rounded-2xl p-5 bg-[#F6F8FB] dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              14-Day Focused Study Heatmap
            </h2>
            <span className="text-[11px] text-slate-500">Darker lime = more focused minutes</span>
          </div>
          <div className="grid grid-cols-7 lg:grid-cols-14 gap-1.5 sm:gap-2">
            {heatmapDays.map((d) => {
              const intensity =
                d.minutes >= 60
                  ? 'bg-[#2E7D10] dark:bg-[#80FF3B] text-white dark:text-zinc-950'
                  : d.minutes >= 30
                    ? 'bg-[#63C336] dark:bg-[#4FA826] text-white'
                    : d.minutes > 0
                      ? 'bg-[#BFE8AA] dark:bg-[#23471B] text-slate-900 dark:text-emerald-200'
                      : 'bg-white dark:bg-[#0D131D] text-slate-400 border border-[#E2E8F0] dark:border-[#1F293A]';
              return (
                <div
                  key={d.date}
                  title={`${d.label}: ${d.minutes} min`}
                  className={`rounded-xl p-2 text-center ${intensity}`}
                >
                  <div className="text-[10px] opacity-80 truncate">{d.label.split(' ')[0]}</div>
                  <div className="font-mono-tabular text-xs font-bold mt-1">{d.minutes}m</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
