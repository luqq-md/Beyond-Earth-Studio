import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  FileSpreadsheet,
  GitBranch,
  Globe,
  GraduationCap,
  Lightbulb,
  Menu,
  Mic,
  RotateCcw,
  ScanLine,
  X,
} from 'lucide-react';
import { SUBJECT_STARTER_PACKS, SubjectStarterPack } from '../data/starterPacks';
import { useAuth } from '../context/AuthContext';
import { haptics } from '../services/haptics';
import type { CharacterSource } from '../types/hero';
import type { CenterViewMode } from '../types/workspace';
import { Hero3DCanvas } from './Hero3DCanvas';
import { PWAInstallButton } from './PWAInstallButton';
import { LatexBlock, RichMathText } from './workspace/LatexBlock';
import { applyDocumentTheme } from '../utils/workspaceHelpers';

const HERO_YETI_SOURCE: CharacterSource = {
  type: 'yeti',
  label: '3D Study Yeti',
};

interface StudentLandingPageProps {
  onLaunchWorkspace: (options?: {
    initialView?: CenterViewMode;
    starterPackId?: SubjectStarterPack['id'];
  }) => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
}

type PreviewTabId = 'notes' | 'solver' | 'quizmap' | 'cheatsheet';

const DEMO_SOLVER_PROBLEMS = [
  {
    id: 'calc',
    label: 'Calculus',
    question: 'Evaluate the integral $\\int x e^x \\, dx$.',
    steps: [
      {
        title: 'Choose u and dv using LIATE',
        hint: 'Algebraic terms ($x$) come before Exponential terms ($e^x$) in LIATE.',
        explanation: 'Set $u = x$ (so $du = dx$) and $dv = e^x\\,dx$ (so $v = e^x$).',
        latex: 'u = x, \\quad dv = e^x\\,dx \\implies du = dx, \\quad v = e^x',
      },
      {
        title: 'Apply the Integration by Parts formula',
        hint: 'Substitute your choices into $uv - \\int v\\,du$.',
        explanation: 'Plug each term in and simplify the remaining simple integral.',
        latex: '\\int x e^x\\,dx = x e^x - \\int e^x\\,dx = x e^x - e^x + C',
      },
      {
        title: 'Factor the final answer cleanly',
        hint: 'Factor out the common $e^x$ term and keep the constant $+ C$.',
        explanation: 'Factoring makes it faster to check by taking the derivative.',
        latex: '\\int x e^x\\,dx = e^x(x - 1) + C',
      },
    ],
  },
  {
    id: 'physics',
    label: 'Physics',
    question: 'A car accelerates uniformly from rest at $3\\,\\text{m/s}^2$ for $6\\,\\text{s}$. How far does it travel?',
    steps: [
      {
        title: 'List the known variables',
        hint: '"From rest" means initial velocity $v_0 = 0$.',
        explanation: 'We know $v_0 = 0\\,\\text{m/s}$, $a = 3\\,\\text{m/s}^2$, and $t = 6\\,\\text{s}$.',
        latex: 'v_0 = 0, \\quad a = 3\\,\\text{m/s}^2, \\quad t = 6\\,\\text{s}',
      },
      {
        title: 'Pick the kinematics equation without final velocity',
        hint: 'Use the displacement formula linking $v_0$, $a$, and $t$.',
        explanation: 'Substitute the known numbers directly into $\\Delta x = v_0 t + \\frac{1}{2}at^2$.',
        latex: '\\Delta x = 0(6) + \\frac{1}{2}(3)(6^2) = \\frac{1}{2}(3)(36) = 54\\,\\text{m}',
      },
    ],
  },
];

const DEMO_EXPLAIN_ACTIONS = {
  simple: {
    label: 'Explain Simply',
    text: 'Think of Integration by Parts as a trade: you swap a tricky product integral for an easier one by differentiating the simpler part ($x$) until it disappears.',
  },
  example: {
    label: 'Real-World Example',
    text: 'Engineers use this exact integral when computing total energy or signal response where a growing ramp ($t$) meets exponential decay ($e^{-t}$).',
  },
  quiz: {
    label: 'Quick Self-Check',
    text: 'Check: In $\\int x e^x\\,dx$, which factor becomes $u$ under LIATE? · Answer: $u = x$ (Algebraic comes before Exponential).',
  },
};

const DEMO_CONCEPT_NODES = [
  {
    id: 'bfs',
    title: 'Breadth-First Search',
    tag: 'O(V + E)',
    condition: 'Unweighted graphs · O(V + E)',
    summary: 'Uses a FIFO queue to explore level by level, guaranteeing the fewest edges from source to target.',
    examTip: 'Pick BFS immediately whenever every edge has cost 1 or equal weight.',
  },
  {
    id: 'dijkstra',
    title: "Dijkstra's Algorithm",
    tag: 'O((V+E) log V)',
    condition: 'Weights ≥ 0 · O((V + E) log V)',
    summary: 'Greedily pops the closest unsettled vertex from a min-priority queue and relaxes outgoing edges.',
    examTip: 'Classic exam trap: Dijkstra fails if ANY edge has a negative weight.',
  },
  {
    id: 'bellman',
    title: 'Bellman-Ford',
    tag: 'O(V · E)',
    condition: 'Negative edges · O(V · E)',
    summary: 'Relaxes every edge V - 1 times so negative-weight paths propagate reliably and negative cycles are caught.',
    examTip: 'Run one extra V-th pass: if any distance still shrinks, a negative cycle exists.',
  },
] as const;

export function StudentLandingPage({ onLaunchWorkspace, onOpenAuth }: StudentLandingPageProps) {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<PreviewTabId>('notes');

  // Keep the light-themed landing page locked to bright mode without re-injecting dark on unmount
  useEffect(() => {
    applyDocumentTheme('light');
  }, []);

  // Interactive Demo 1: Smart Notes highlight-to-explain
  const [explainAction, setExplainAction] = useState<keyof typeof DEMO_EXPLAIN_ACTIONS>('simple');

  // Interactive Demo 2: Step-by-Step Solver
  const [solverId, setSolverId] = useState<'calc' | 'physics'>('calc');
  const [revealedSteps, setRevealedSteps] = useState<number>(1);
  const [showHintOnly, setShowHintOnly] = useState<boolean>(true);

  // Interactive Demo 3: Concept Maps & Self-Check Quiz
  const [selectedConceptId, setSelectedConceptId] =
    useState<(typeof DEMO_CONCEPT_NODES)[number]['id']>('dijkstra');
  const [quizChoice, setQuizChoice] = useState<string | null>(null);

  // Interactive Demo 4: Study Plan checklist
  const [checkedTasks, setCheckedTasks] = useState<Record<string, boolean>>({
    t1: true,
    t2: false,
    t3: false,
  });

  const activeSolver =
    DEMO_SOLVER_PROBLEMS.find((p) => p.id === solverId) || DEMO_SOLVER_PROBLEMS[0];

  const toggleDemoTask = (id: string) => {
    setCheckedTasks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 overflow-x-hidden">
      {/* =====================================================================
       * CLEAN 3-ZONE TOP NAVIGATION BAR (Strict Top Bar Contract)
       * ===================================================================== */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-[#DCE3EC] pt-safe">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
          >
            Beyond Earth Study
          </a>

          {/* Zone 2: 4 Concise Single-Line Text Links (shown at >=1024px so 768px portrait tablets never crowd or clip) */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6 xl:gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#try-it-live"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Try It Live
            </a>
            <a
              href="#study-tools"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Study Tools
            </a>
            <a
              href="#starter-packs"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Starter Packs
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
          </nav>

          {/* Zone 3: Account Auth / Primary Action + Install + Mobile Menu Trigger */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden sm:flex">
              <PWAInstallButton variant="header" />
            </div>
            {user ? (
              <>
                <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 whitespace-nowrap max-w-[150px] truncate">
                  <span className="w-6 h-6 rounded-full bg-[#3F9E14]/15 text-[#2E7A0D] text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'S')[0].toUpperCase()}
                  </span>
                  <span className="truncate">{user.displayName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace()}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="hidden sm:inline">Open Workspace</span>
                  <span className="sm:hidden">Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth?.('login')}
                  className="inline-flex items-center justify-center px-2.5 sm:px-3.5 py-2 rounded-lg border border-[#DCE3EC] bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth?.('signup')}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Sign Up</span>
                  <ArrowRight className="w-4 h-4 hidden sm:inline" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-[#DCE3EC] text-slate-700 cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile / Portrait-Tablet Menu Dropdown */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="lg:hidden overflow-hidden border-t border-[#DCE3EC] bg-white"
            >
              <div className="px-5 py-3 space-y-1">
                {[
                  { href: '#try-it-live', label: 'Try It Live' },
                  { href: '#study-tools', label: 'Study Tools' },
                  { href: '#starter-packs', label: 'Starter Packs' },
                  { href: '#how-it-works', label: 'How It Works' },
                ].map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block py-2 text-sm font-medium text-slate-700 hover:text-slate-950 transition-colors"
                  >
                    {link.label}
                  </a>
                ))}
                <div className="pt-2 mt-2 border-t border-[#DCE3EC] flex flex-wrap gap-2">
                  {!user && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onOpenAuth?.('login');
                        }}
                        className="flex-1 py-2 px-3 rounded-lg border border-[#DCE3EC] text-xs font-semibold text-slate-800 cursor-pointer"
                      >
                        Log In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onOpenAuth?.('signup');
                        }}
                        className="flex-1 py-2 px-3 rounded-lg bg-[#3F9E14] text-xs font-semibold text-white cursor-pointer"
                      >
                        Sign Up
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onLaunchWorkspace();
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    Open Study Workspace
                  </button>
                  <div className="w-full">
                    <PWAInstallButton
                      variant="sidebar"
                      onAction={() => setMobileMenuOpen(false)}
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* =====================================================================
       * COMPACT INTERACTIVE 3D YETI HERO (Bounded ~68vh so preview peeks below)
       * ===================================================================== */}
      <section
        id="top"
        aria-label="Student workspace introduction"
        className="relative w-full min-h-[460px] sm:min-h-[520px] lg:h-[68vh] lg:max-h-[660px] overflow-hidden bg-[#7ec9fa] border-b border-[#DCE3EC] flex items-center"
      >
        {/* Interactive Cursor-Follow 3D Yeti Mascot shifted right for balanced readability */}
        <Hero3DCanvas
          characterSource={HERO_YETI_SOURCE}
          mascotShiftX={1.25}
        />

        {/* Measured Contrast Scrim protecting left typography while keeping the sunlit 3D Yeti vibrant */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/84 via-slate-950/52 to-slate-950/12 sm:to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/60 to-transparent"
        />

        {/* Hero Foreground Copy & Primary CTA */}
        <div className="relative z-10 w-full max-w-[1280px] mx-auto px-5 sm:px-8 py-12 lg:py-0 flex flex-col justify-center">
          <div className="max-w-xl space-y-5">
            <p className="text-sm font-semibold text-[#A5FF70] tracking-tight">
              All-in-One Student Study Companion
            </p>

            <h1 className="text-[clamp(2.25rem,4.3vw,3.65rem)] font-bold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
              Turn Any Class Note Into Full Exam Mastery
            </h1>

            <p className="text-base sm:text-[17px] text-slate-100/92 leading-relaxed max-w-lg">
              Write or scan notes, solve hard math step by step, test yourself with active quizzes,
              and build a one-page cram sheet—designed so even complete beginners can start in seconds.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => {
                  haptics.action();
                  onLaunchWorkspace();
                }}
                className="group inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#80FF3B] hover:bg-[#95ff5c] text-zinc-950 text-sm font-bold shadow-lg shadow-slate-950/25 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150 cursor-pointer whitespace-nowrap"
              >
                <span>Start Studying Free</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>

              <a
                href="#try-it-live"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-[#A5FF70] transition-colors whitespace-nowrap"
              >
                <span>Try interactive preview</span>
                <ChevronRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </a>
            </div>

            <ul className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-200/90">
              <li className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#80FF3B] shrink-0" />
                <span>Smart Notes &amp; LaTeX</span>
              </li>
              <li className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#80FF3B] shrink-0" />
                <span>Step-by-Step Solver</span>
              </li>
              <li className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#80FF3B] shrink-0" />
                <span>AI Study Buddy</span>
              </li>
              <li className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#80FF3B] shrink-0" />
                <span>No Sign-Up Needed</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* =====================================================================
       * INSTANT INTERACTIVE FEATURE PREVIEW (Click & Try Right Here!)
       * ===================================================================== */}
      <section id="try-it-live" className="max-w-[1280px] mx-auto px-5 sm:px-8 py-16 sm:py-20">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 mb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#3F9E14] mb-1.5">
              Interactive Preview
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
              Click around and try how studying feels inside Beyond Earth
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Zero setup needed. Test real math equations, step-by-step hints, interactive concept
              maps, and a countdown study plan before you even open the workspace.
            </p>
          </div>

          {/* Segmented Interactive Tab Switcher with Smooth Gliding Pill */}
          <div
            role="tablist"
            aria-label="Interactive feature preview tabs"
            className="inline-flex shrink-0 max-w-full overflow-x-auto no-scrollbar gap-1 p-1 rounded-xl bg-white border border-[#DCE3EC] shadow-2xs self-start xl:self-auto"
          >
            {(
              [
                { id: 'notes', label: 'Smart Notes' },
                { id: 'solver', label: 'Problem Solver' },
                { id: 'quizmap', label: 'Quizzes & Maps' },
                { id: 'cheatsheet', label: 'Plan & Cheat Sheet' },
              ] as const
            ).map((tab) => {
              const active = previewTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    haptics.tap();
                    setPreviewTab(tab.id);
                  }}
                  className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-white' : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="landing-preview-tab"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      className="absolute inset-0 rounded-lg bg-slate-950 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Single-Elevation Preview Stage with Smooth Tab Transitions */}
        <div className="rounded-2xl bg-white border border-[#DCE3EC] overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={previewTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
          {/* Preview Tab 1: Smart Notes & Highlight-to-Explain */}
          {previewTab === 'notes' && (
            <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E5ECF4]">
              <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Calculus &amp; Physics · Core Calculus</span>
                  <span>Live KaTeX Math Rendering</span>
                </div>

                <div>
                  <h3 className="text-xl font-bold text-slate-950">
                    Integration by Parts &amp; LIATE Rule
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed mt-2">
                    Whenever you integrate a product like{' '}
                    <span className="bg-[#ECFAE5] text-slate-950 px-1 rounded font-medium">
                      <RichMathText text="$x \cdot e^x$" /> or <RichMathText text="$x \cdot \ln(x)$" />
                    </span>
                    , choose <RichMathText text="$u$" /> using LIATE priority so the new integral
                    becomes simpler than the original.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5ECF4]">
                  <LatexBlock expression="\int u \, dv = uv - \int v \, du" />
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    Try highlighting that passage — click any instant AI helper:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(DEMO_EXPLAIN_ACTIONS) as Array<keyof typeof DEMO_EXPLAIN_ACTIONS>).map(
                      (key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setExplainAction(key)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            explainAction === key
                              ? 'bg-[#3F9E14] text-white border-[#3F9E14]'
                              : 'bg-white text-slate-700 border-[#DCE3EC] hover:border-slate-400'
                          }`}
                        >
                          {DEMO_EXPLAIN_ACTIONS[key].label}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 p-6 sm:p-8 bg-[#F8FAFC] flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#3F9E14]">
                    AI Study Buddy · {DEMO_EXPLAIN_ACTIONS[explainAction].label}
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">
                    <RichMathText text={DEMO_EXPLAIN_ACTIONS[explainAction].text} />
                  </p>
                  <p className="text-xs text-slate-500 pt-2 border-t border-[#E5ECF4]">
                    Inside the workspace, you can also type <code className="font-mono">/</code> to
                    insert formulas, tables, code blocks, or scan handwritten pages from your phone.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'editor', starterPackId: 'math-physics' })}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Open Smart Notes Editor</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Preview Tab 2: Step-by-Step Problem Solver */}
          {previewTab === 'solver' && (
            <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E5ECF4]">
              <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex gap-1 p-1 rounded-lg bg-[#F1F5FA]">
                    {DEMO_SOLVER_PROBLEMS.map((prob) => {
                      const active = solverId === prob.id;
                      return (
                        <button
                          key={prob.id}
                          type="button"
                          onClick={() => {
                            haptics.soft();
                            setSolverId(prob.id as 'calc' | 'physics');
                            setRevealedSteps(1);
                          }}
                          className={`relative px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            active ? 'text-slate-950' : 'text-slate-600 hover:text-slate-950'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="landing-solver-pill"
                              transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                              className="absolute inset-0 rounded-md bg-white shadow-2xs"
                            />
                          )}
                          <span className="relative z-10">{prob.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowHintOnly((v) => !v)}
                    className="text-xs font-semibold text-[#3F9E14] hover:underline cursor-pointer"
                  >
                    Mode: {showHintOnly ? 'Guided Hints First' : 'Full Explanation'}
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5ECF4] text-sm font-semibold text-slate-900">
                  <RichMathText text={activeSolver.question} />
                </div>

                <div className="space-y-3">
                  {activeSolver.steps.slice(0, revealedSteps).map((step, index) => (
                    <motion.div
                      key={step.title}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="p-4 rounded-xl border border-[#DCE3EC] bg-white space-y-2"
                    >
                      <div className="text-xs font-semibold text-slate-500">
                        Step {index + 1} · {step.title}
                      </div>
                      {showHintOnly ? (
                        <p className="text-sm text-amber-800 bg-amber-50/80 px-3 py-2 rounded-lg">
                          <strong>Hint:</strong> <RichMathText text={step.hint} />
                        </p>
                      ) : (
                        <>
                          <p className="text-sm text-slate-700 leading-relaxed">
                            <RichMathText text={step.explanation} />
                          </p>
                          <div className="pt-1">
                            <LatexBlock expression={step.latex} />
                          </div>
                        </>
                      )}
                    </motion.div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {revealedSteps < activeSolver.steps.length ? (
                    <button
                      type="button"
                      onClick={() => setRevealedSteps((n) => n + 1)}
                      className="px-4 py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] text-white text-xs font-semibold cursor-pointer"
                    >
                      Reveal Step {revealedSteps + 1} of {activeSolver.steps.length}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRevealedSteps(1)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE3EC] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restart Steps</span>
                    </button>
                  )}

                  {showHintOnly && (
                    <button
                      type="button"
                      onClick={() => setShowHintOnly(false)}
                      className="px-3.5 py-2 rounded-lg border border-[#DCE3EC] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Show Worked Equations
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 p-6 sm:p-8 bg-[#F8FAFC] flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#3F9E14]">
                    Learn Why — Not Just the Answer
                  </div>
                  <h4 className="text-lg font-bold text-slate-950">
                    Type any question or upload a photo of your homework
                  </h4>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Unlock one hint at a time when you want to figure it out yourself, or reveal
                    full rendered math steps and save the worked example straight into your notes.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'problem-solver' })}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Open Step-by-Step Problem Solver</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Preview Tab 3: Interactive Concept Maps & Instant Quiz */}
          {previewTab === 'quizmap' && (
            <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E5ECF4]">
              <div className="lg:col-span-6 p-6 sm:p-8 space-y-4">
                <div className="text-xs font-semibold text-slate-500">
                  Interactive Concept Map · Click Any Node to Inspect
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {DEMO_CONCEPT_NODES.map((node) => {
                    const active = selectedConceptId === node.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          setSelectedConceptId(node.id);
                        }}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#ECFAE5] border-[#3F9E14] text-slate-950 shadow-2xs'
                            : 'bg-[#F8FAFC] border-[#DCE3EC] text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <div className="text-xs font-bold leading-snug">{node.title}</div>
                        <div className="text-[10.5px] font-mono text-slate-500 mt-1 whitespace-nowrap">
                          {node.tag}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const activeNode =
                    DEMO_CONCEPT_NODES.find((n) => n.id === selectedConceptId) ||
                    DEMO_CONCEPT_NODES[1];
                  return (
                    <div className="p-4 rounded-xl border border-[#DCE3EC] bg-[#F8FAFC] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-950">{activeNode.title}</span>
                        <span className="text-[11px] font-mono text-[#2E7D10] font-semibold">
                          {activeNode.condition}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">{activeNode.summary}</p>
                      <p className="text-xs text-amber-800 bg-amber-50/90 px-3 py-2 rounded-lg">
                        <strong>Exam Tip:</strong> {activeNode.examTip}
                      </p>
                    </div>
                  );
                })()}
              </div>

              <div className="lg:col-span-6 p-6 sm:p-8 bg-[#F8FAFC] space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#3F9E14]">
                    Quick Self-Check Quiz
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    Which graph algorithm guarantees the shortest path when all edges have equal weight?
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {['Breadth-First Search (BFS)', 'Depth-First Search (DFS)', 'Bubble Sort', 'Binary Search'].map(
                      (opt) => {
                        const isPicked = quizChoice === opt;
                        const isRight = opt === 'Breadth-First Search (BFS)';
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setQuizChoice(opt)}
                            className={`text-left px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                              quizChoice
                                ? isRight
                                  ? 'bg-[#ECFAE5] border-[#3F9E14] text-slate-950 font-semibold'
                                  : isPicked
                                    ? 'bg-red-50 border-red-300 text-red-800'
                                    : 'bg-white border-[#DCE3EC] text-slate-500'
                                : 'bg-white border-[#DCE3EC] text-slate-800 hover:border-slate-400'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      },
                    )}
                  </div>
                  {quizChoice && (
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {quizChoice === 'Breadth-First Search (BFS)'
                        ? 'Correct! BFS explores nodes level by level using a FIFO queue, so the first time it hits the goal is guaranteed shortest.'
                        : 'Not quite — BFS (Breadth-First Search) explores level by level, guaranteeing the fewest edges.'}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'exam-simulator' })}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Try Full Quizzes &amp; Mock Exams</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Preview Tab 4: Study Plan & 1-Page Cheat Sheet */}
          {previewTab === 'cheatsheet' && (
            <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E5ECF4]">
              <div className="lg:col-span-6 p-6 sm:p-8 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#3F9E14]">
                    Day 1 of 7 · Interactive Study Plan
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-500">90 min planned</span>
                </div>
                <div className="space-y-2">
                  {[
                    { id: 't1', label: 'Review Integration by Parts & LIATE notes', mins: '25 min' },
                    { id: 't2', label: 'Solve 4 guided practice problems (Hint Mode)', mins: '40 min' },
                    { id: 't3', label: 'Take a 5-question active-recall quiz before sleep', mins: '25 min' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleDemoTask(item.id)}
                      className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-[#DCE3EC] hover:border-slate-400 text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 text-sm">
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border ${
                            checkedTasks[item.id]
                              ? 'bg-[#3F9E14] border-[#3F9E14] text-white'
                              : 'border-slate-300'
                          }`}
                        >
                          {checkedTasks[item.id] && <Check className="w-3 h-3" />}
                        </span>
                        <span
                          className={
                            checkedTasks[item.id] ? 'line-through text-slate-400' : 'text-slate-800'
                          }
                        >
                          {item.label}
                        </span>
                      </span>
                      <span className="font-mono text-xs tabular-nums text-slate-500 shrink-0">
                        {item.mins}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 p-6 sm:p-8 bg-[#F8FAFC] flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#3F9E14]">
                    One-Page Exam Cheat Sheet Preview
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-white border border-[#DCE3EC] space-y-1">
                      <div className="font-semibold text-slate-900">Must-Know Formula</div>
                      <div className="text-slate-700">
                        <RichMathText text="$v^2 = v_0^2 + 2a\Delta x$" />
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-[#DCE3EC] space-y-1">
                      <div className="font-semibold text-slate-900">Top Exam Trap</div>
                      <div className="text-slate-600">
                        Don&apos;t forget <RichMathText text="$+C$" /> on indefinite integrals!
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Generate a clean, printable 1-page cram sheet from any note or entire subject in
                    a single click.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'cheat-sheet' })}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Build Your One-Page Cheat Sheet</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* =====================================================================
       * COMPLETE STUDENT LEARNING TOOLKIT (Asymmetric 4-Stage Bento Grid)
       * ===================================================================== */}
      <section id="study-tools" className="bg-white border-y border-[#DCE3EC] py-16 sm:py-20">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-[#3F9E14] mb-1.5">
              Everything a Student Needs in One Place
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
              Built for every step from first lecture to exam morning
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              No juggling five separate apps. Every tool connects directly to your own notes so
              nothing gets lost.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Stage 01: Capture Anything (Wide) */}
            <div className="lg:col-span-7 p-7 rounded-2xl bg-[#F8FAFC] border border-[#DCE3EC] flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-500">01. Capture Anything</div>
                <h3 className="text-xl font-bold text-slate-950">
                  Smart Notes, Photo Scanner, Lecture Recorder &amp; Split-Screen Study
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Type clean notes with math equations, tables, and code—or snap a photo of messy
                  handwriting, record a live class lecture, and watch YouTube or read a PDF side by
                  side with clickable timestamps.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold pt-3 border-t border-[#E5ECF4]">
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'editor' })}
                  className="inline-flex items-center gap-1.5 text-[#3F9E14] hover:underline cursor-pointer"
                >
                  <ScanLine className="w-3.5 h-3.5" /> Open Smart Notes &amp; Scanner
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'editor', starterPackId: 'cs' })}
                  className="inline-flex items-center gap-1.5 text-slate-800 hover:text-[#3F9E14] hover:underline cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5 text-[#3F9E14]" /> Live Lecture &amp; Split PDF
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'vault' })}
                  className="inline-flex items-center gap-1.5 text-slate-800 hover:text-[#3F9E14] hover:underline cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#3F9E14]" /> Formula Vault
                </button>
              </div>
            </div>

            {/* Stage 02: Understand, Research & Solve */}
            <div className="lg:col-span-5 p-7 rounded-2xl bg-[#F8FAFC] border border-[#DCE3EC] flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-500">02. Understand, Research &amp; Solve</div>
                <h3 className="text-xl font-bold text-slate-950">
                  Step-by-Step Problem Solver, AI Study Buddy &amp; Live Fact-Checker
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Stuck on calculus, physics, or coding homework? Get step-by-step hints without
                  spoiling the answer, fact-check your notes against live Google Search with
                  verified source links, or teach the concept back to expose blind spots.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 border-t border-[#E5ECF4]">
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'problem-solver' })}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F9E14] hover:underline cursor-pointer"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Try Problem Solver</span>
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'research' })}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:text-[#3F9E14] hover:underline cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-[#3F9E14]" />
                  <span>Try Live Fact-Check</span>
                </button>
              </div>
            </div>

            {/* Stage 03: Memorize & Practice */}
            <div className="lg:col-span-5 p-7 rounded-2xl bg-[#F8FAFC] border border-[#DCE3EC] flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-500">03. Memorize &amp; Practice</div>
                <h3 className="text-xl font-bold text-slate-950">
                  Active Quizzes, Teach-to-Learn &amp; Visual Concept Maps
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Turn any page into targeted practice quizzes, interactive mind maps, Feynman
                  teach-back critiques, and audio summaries you can listen to on the bus.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold pt-3 border-t border-[#E5ECF4]">
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'feynman' })}
                  className="inline-flex items-center gap-1.5 text-[#3F9E14] hover:underline cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5" /> Try Teach-to-Learn Mode
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'weak-spots' })}
                  className="inline-flex items-center gap-1.5 text-slate-800 hover:text-[#3F9E14] hover:underline cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[#3F9E14]" /> Memory Mnemonics
                </button>
              </div>
            </div>

            {/* Stage 04: Plan & Ace Exams (Wide) */}
            <div className="lg:col-span-7 p-7 rounded-2xl bg-[#F8FAFC] border border-[#DCE3EC] flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-500">04. Plan &amp; Ace Exams</div>
                <h3 className="text-xl font-bold text-slate-950">
                  Personalized Study Plans, Timed Mock Exams, Cheat Sheets &amp; Essay Grader
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Enter your exam date and daily study hours to get a custom day-by-day checklist.
                  Practice with timed mock exams graded against rubrics, audit essays with APA/MLA
                  citations, and print a 1-page exam cram sheet.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold pt-3 border-t border-[#E5ECF4]">
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'weak-spots' })}
                  className="inline-flex items-center gap-1.5 text-[#3F9E14] hover:underline cursor-pointer"
                >
                  <CalendarClock className="w-3.5 h-3.5" /> Open Daily Exam Planner
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'cheat-sheet' })}
                  className="inline-flex items-center gap-1.5 text-slate-800 hover:text-[#3F9E14] hover:underline cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#3F9E14]" /> 1-Page Cheat Sheet
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace({ initialView: 'exam-simulator' })}
                  className="inline-flex items-center gap-1.5 text-slate-800 hover:text-[#3F9E14] hover:underline cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-[#3F9E14]" /> Timed Mock Exams
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
       * QUICK GETTING-STARTED SUBJECT PACKS
       * ===================================================================== */}
      <section id="starter-packs" className="max-w-[1280px] mx-auto px-5 sm:px-8 py-16 sm:py-20">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold text-[#3F9E14] mb-1.5">
            Zero Blank-Page Stress
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
            Pick a starter subject pack and jump right in
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mt-2">
            Don&apos;t have notes ready yet? Click any subject below to open the workspace pre-loaded
            with formatted study notes, formulas, and exam checklists you can test immediately.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {SUBJECT_STARTER_PACKS.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => {
                haptics.action();
                onLaunchWorkspace({ initialView: 'editor', starterPackId: pack.id });
              }}
              className="group text-left p-5 rounded-2xl bg-white border border-[#DCE3EC] hover:border-[#3F9E14] hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-900/5 active:translate-y-0 transition-all duration-150 flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-500">
                  {pack.shortLabel}
                </div>
                <h3 className="text-base font-bold text-slate-950 group-hover:text-[#3F9E14] transition-colors">
                  {pack.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {pack.description}
                </p>
              </div>

              <div className="space-y-3 pt-3 border-t border-[#E5ECF4]">
                <div className="text-[11px] text-slate-500">
                  {pack.sampleTopics.join(' · ')}
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-950 group-hover:text-[#3F9E14] transition-colors">
                  <span>Load &amp; Open</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* =====================================================================
       * HOW IT WORKS — 3 CLEAR STEPS + FINAL CTA
       * ===================================================================== */}
      <section id="how-it-works" className="bg-white border-t border-[#DCE3EC] py-16 sm:py-20">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 space-y-12">
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                step: '01. Add or Pick a Note',
                desc: 'Start with a ready-made subject pack, type a new note, record a lecture, or upload a photo of your notebook page.',
              },
              {
                step: '02. Learn & Solve Actively',
                desc: 'Highlight confusing lines for simple explanations, solve homework with step-by-step hints, or chat with your AI Study Buddy.',
              },
              {
                step: '03. Lock It In for Exam Day',
                desc: 'Test yourself with active-recall quizzes and mock exams, follow your daily countdown plan, and print a 1-page exam cheat sheet.',
              },
            ].map((item) => (
              <div key={item.step} className="space-y-2">
                <div className="inline-flex items-center gap-2 text-sm font-bold text-slate-950">
                  <CheckCircle2 className="w-4 h-4 text-[#3F9E14] shrink-0" />
                  <span>{item.step}</span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="p-8 sm:p-10 rounded-2xl bg-slate-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
                Ready to turn tonight&apos;s notes into your easiest exam yet?
              </h2>
              <p className="text-sm text-slate-300">
                Includes a 1-minute guided tour on your first visit—and optional Google Sign-In to
                sync your notes across devices.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onLaunchWorkspace()}
              className="group inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#80FF3B] hover:bg-[#95ff5c] text-zinc-950 text-sm font-bold hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Open Study Workspace</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Student Footer */}
      <footer className="bg-[#F6F8FB] border-t border-[#DCE3EC] py-8">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="font-semibold text-slate-800">Beyond Earth Study</div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#try-it-live" className="hover:text-slate-900">
              Try It Live
            </a>
            <a href="#study-tools" className="hover:text-slate-900">
              Study Tools
            </a>
            <a href="#starter-packs" className="hover:text-slate-900">
              Starter Packs
            </a>
            <button
              type="button"
              onClick={() => onLaunchWorkspace()}
              className="font-semibold text-slate-800 hover:text-[#3F9E14] cursor-pointer"
            >
              Open Workspace
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
