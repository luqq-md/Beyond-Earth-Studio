import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  HelpCircle,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Network,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { motion } from 'motion/react';
import { aiClient } from '../../services/aiClient';
import { haptics } from '../../services/haptics';
import { buildGroundedContext } from '../../services/workspaceStorage';
import { markdownToNoteBlocks } from '../../utils/markdownParser';
import {
  computeQuizProgress,
  copyTextToClipboard,
  STUDIO_DEFAULT_WIDTH,
  STUDIO_EXPANDED_WIDTH,
} from '../../utils/workspaceHelpers';
import { RichMathText } from './LatexBlock';
import { MarkdownMathRenderer } from './MarkdownMathRenderer';
import { StudioVoicePanel } from './StudioVoicePanel';
import { AIBuddyTriggerIcon } from './WorkspaceBrandIcons';
import type {
  ChatMessage,
  ConceptGraphData,
  ConceptNode,
  GroundingScope,
  Note,
  NoteBlock,
  QuizAttempt,
  QuizQuestion,
  QuizQuestionType,
  StudioTabId,
  Subject,
  SummaryMode,
} from '../../types/workspace';

interface AIStudyStudioProps {
  activeNote: Note | null;
  activeSubject: Subject | null;
  allNotes: Note[];
  isDrawer?: boolean;
  isVisible?: boolean;
  panelWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  isResizing?: boolean;
  onResizeStart?: () => void;
  onResizeWidth?: (width: number) => void;
  onResizeEnd?: (width: number) => void;
  onToggleExpandWidth?: () => void;
  onResetWidth?: () => void;
  requestedTab?: { tab: StudioTabId; nonce: number } | null;
  onCloseDrawer?: () => void;
  onInsertBlock: (block: NoteBlock) => void;
  onInsertBlocks?: (blocks: NoteBlock[]) => void;
  onSummaryOrMapUsed?: () => void;
  onRecordQuizAttempt: (attempt: QuizAttempt, xpBonus: number) => void;
  onHighlightConcept: (keyword: string) => void;
  onNotify: (msg: string) => void;
}

const STUDIO_TABS: Array<{ id: StudioTabId; label: string; icon: typeof MessageSquare }> = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'summary', label: 'Summary', icon: FileText },
  { id: 'quiz', label: 'Quiz', icon: HelpCircle },
  { id: 'mindmap', label: 'Map', icon: Network },
  { id: 'audio', label: 'Voice', icon: Headphones },
];

const SUMMARY_MODES: Array<{ id: SummaryMode; label: string; hint: string }> = [
  { id: 'tldr', label: 'Quick 3-Line', hint: 'Fastest 3-bullet recap of the core takeaway.' },
  { id: 'eli5', label: 'Simple Explain', hint: 'Plain everyday words with zero heavy jargon.' },
  { id: 'cornell', label: 'Cornell Notes', hint: 'Cue questions paired with clear study answers.' },
  { id: 'definitions', label: 'Key Terms', hint: 'Clean glossary of important terms & formulas.' },
  { id: 'cram', label: '1-Page Cram', hint: 'Everything high-yield before a test or quiz.' },
];

const QUIZ_TYPE_LABELS: Record<QuizQuestionType, string> = {
  mcq: 'Multiple Choice',
  'true-false': 'True / False',
  'fill-blank': 'Fill in Blank',
  'assertion-reason': 'Cause & Effect',
};

const GROUP_META: Record<
  ConceptNode['group'],
  { label: string; fill: string; stroke: string; text: string }
> = {
  core: { label: 'Core Idea', fill: '#3F9E14', stroke: '#80FF3B', text: '#FFFFFF' },
  mechanism: { label: 'How It Works', fill: '#1D4ED8', stroke: '#60A5FA', text: '#FFFFFF' },
  formula: { label: 'Formula', fill: '#B45309', stroke: '#FBBF24', text: '#FFFFFF' },
  application: { label: 'Real Use', fill: '#6D28D9', stroke: '#A78BFA', text: '#FFFFFF' },
};

export const AIStudyStudio = memo(function AIStudyStudio({
  activeNote,
  activeSubject,
  allNotes,
  isDrawer = false,
  isVisible = true,
  panelWidth = STUDIO_DEFAULT_WIDTH,
  minWidth = 320,
  maxWidth = 720,
  isResizing = false,
  onResizeStart,
  onResizeWidth,
  onResizeEnd,
  onToggleExpandWidth,
  onResetWidth,
  requestedTab = null,
  onCloseDrawer,
  onInsertBlock,
  onInsertBlocks,
  onSummaryOrMapUsed,
  onRecordQuizAttempt,
  onHighlightConcept,
  onNotify,
}: AIStudyStudioProps) {
  const [tab, setTab] = useState<StudioTabId>('chat');
  const [scope, setScope] = useState<GroundingScope>('note');
  const chatInputRef = useRef<HTMLTextAreaElement | null>(null);
  const canResize = Boolean(onResizeWidth) && maxWidth > minWidth + 16;
  const isExpandedWidth = panelWidth >= Math.min(maxWidth, STUDIO_EXPANDED_WIDTH - 40);

  const handleStartDragResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canResize || !onResizeWidth) return;
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = panelWidth;
    let latestWidth = startWidth;
    onResizeStart?.();
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: PointerEvent) => {
      const delta = startX - ev.clientX;
      latestWidth = Math.round(Math.min(maxWidth, Math.max(minWidth, startWidth + delta)));
      onResizeWidth(latestWidth);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      onResizeEnd?.(latestWidth);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  useEffect(() => {
    if (requestedTab?.tab) {
      setTab(requestedTab.tab);
    }
  }, [requestedTab]);

  const groundedContext = useMemo(
    () => buildGroundedContext(scope, activeNote, allNotes),
    [scope, activeNote, allNotes],
  );

  const scopeSummaryLabel = useMemo(() => {
    if (scope === 'note') {
      return activeNote?.title?.trim() || 'Current Note';
    }
    if (scope === 'folder') {
      return `${activeNote?.folder || 'General'} folder`;
    }
    return `All ${activeSubject?.name || 'Subject'} notes`;
  }, [scope, activeNote?.title, activeNote?.folder, activeSubject?.name]);

  // ---------------- STREAMING CHAT + HINT MODE + FACT-CHECK ----------------
  const [socraticMode, setSocraticMode] = useState(false);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const createWelcomeMessage = (): ChatMessage => ({
    id: 'welcome',
    role: 'assistant',
    content:
      'Ask me anything about your notes. Turn on **Hint Mode** if you want step-by-step clues instead of direct answers.',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  });
  const [messages, setMessages] = useState<ChatMessage[]>(() => [createWelcomeMessage()]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  // Auto-size chat textarea cleanly between 1 and 5 rows
  useEffect(() => {
    const el = chatInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(120, Math.max(30, el.scrollHeight))}px`;
  }, [chatInput, panelWidth]);

  useEffect(() => {
    if (!isVisible || tab !== 'chat' || !stickToBottomRef.current) return;
    if (messages.length <= 1 && !streamingMsgId) return;
    const container = chatScrollRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: streamingMsgId ? 'auto' : 'smooth',
    });
  }, [messages, streamingMsgId, isVisible, tab]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // ---------------- SUMMARIZER ----------------
  const [summaryMode, setSummaryMode] = useState<SummaryMode>('tldr');
  const [summaryMarkdown, setSummaryMarkdown] = useState('');
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // ---------------- QUIZ ENGINE ----------------
  const [quizCount, setQuizCount] = useState(5);
  const [quizDifficulty, setQuizDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [quizTypes, setQuizTypes] = useState<QuizQuestionType[]>(['mcq', 'true-false', 'fill-blank']);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizBusy, setQuizBusy] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  // ---------------- MIND MAP / CONCEPT GRAPH ----------------
  const [graphData, setGraphData] = useState<ConceptGraphData | null>(null);
  const [graphBusy, setGraphBusy] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<ConceptNode | null>(null);
  const [graphZoom, setGraphZoom] = useState(1);
  const [graphPan, setGraphPan] = useState({ x: 0, y: 0 });
  const dragStateRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Reset stale generated outputs cleanly whenever the user switches to a different note
  useEffect(() => {
    setSummaryMarkdown('');
    setSummaryError(null);
    setQuizQuestions([]);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizError(null);
    setGraphData(null);
    setSelectedNode(null);
    setGraphError(null);
  }, [activeNote?.id]);

  // ---------------- HANDLERS ----------------
  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setChatBusy(false);
    setStreamingMsgId(null);
  };

  const sendChatText = async (rawText: string, isRetry = false) => {
    const text = rawText.trim();
    if (!text || chatBusy) return;
    setChatError(null);
    setLastFailedPrompt(null);
    stickToBottomRef.current = true;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `m-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: nowTime,
      socraticMode,
    };
    const assistantId = `m-${Date.now() + 1}`;
    const placeholder: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: nowTime,
      socraticMode,
      usedWebSearch: useWebSearch,
    };

    // Send ONLY prior completed turns in history (never duplicate the current user message or welcome/stopped placeholders)
    const priorMessages = isRetry
      ? messages.filter((m, idx) => !(idx === messages.length - 1 && m.role === 'user' && m.content === text))
      : messages;
    const historyForModel = priorMessages
      .filter(
        (m) =>
          m.id !== 'welcome' &&
          m.content.trim().length > 0 &&
          m.content.trim() !== 'Generation stopped.',
      )
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => {
      const base = isRetry
        ? prev.filter((m, idx) => !(idx === prev.length - 1 && m.role === 'user' && m.content === text))
        : prev;
      return [...base, userMsg, placeholder];
    });
    if (!isRetry) setChatInput('');
    setChatBusy(true);
    setStreamingMsgId(assistantId);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await aiClient.chatStream(
        {
          context: groundedContext || 'No note selected.',
          history: historyForModel,
          message: text,
          socraticMode,
          useWebSearch,
        },
        {
          signal: controller.signal,
          onDelta: (delta) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + delta } : m)),
            );
          },
          onSources: (sources) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, sources } : m)),
            );
          },
        },
      );
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId && !m.content.trim()
              ? { ...m, content: 'Generation stopped.' }
              : m,
          ),
        );
      } else {
        setChatError(err instanceof Error ? err.message : 'Chat stream failed.');
        setLastFailedPrompt(text);
        setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.trim().length > 0));
      }
    } finally {
      abortRef.current = null;
      setChatBusy(false);
      setStreamingMsgId(null);
    }
  };

  const insertMarkdownToActiveNote = (markdown: string, idPrefix: string, successMessage: string) => {
    const structured = markdownToNoteBlocks(markdown, `${idPrefix}-${Date.now()}`);
    if (onInsertBlocks && structured.length > 0) {
      onInsertBlocks(structured);
    } else {
      onInsertBlock({
        id: `${idPrefix}-${Date.now()}`,
        type: 'callout',
        calloutTone: 'tip',
        content: markdown,
      });
    }
    onNotify(successMessage);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendChatText(chatInput);
  };

  const handleSummarize = async (modeOverride?: SummaryMode) => {
    const mode = modeOverride ?? summaryMode;
    setSummaryMode(mode);
    if (!groundedContext) {
      setSummaryError('Select a note with content to summarize.');
      return;
    }
    setSummaryBusy(true);
    setSummaryError(null);
    try {
      const res = await aiClient.summarize({ context: groundedContext, mode });
      setSummaryMarkdown(res.markdown);
      onSummaryOrMapUsed?.();
    } catch (err: unknown) {
      setSummaryError(err instanceof Error ? err.message : 'Summarization failed.');
    } finally {
      setSummaryBusy(false);
    }
  };

  const toggleQuizType = (t: QuizQuestionType) => {
    setQuizTypes((prev) => {
      if (prev.includes(t)) {
        return prev.length > 1 ? prev.filter((x) => x !== t) : prev;
      }
      return [...prev, t];
    });
  };

  const handleGenerateQuiz = async () => {
    if (!groundedContext) {
      setQuizError('Select a note first to generate a grounded quiz.');
      return;
    }
    setQuizBusy(true);
    setQuizError(null);
    setQuizSubmitted(false);
    setQuizAnswers({});
    try {
      const res = await aiClient.generateQuiz({
        context: groundedContext,
        count: quizCount,
        difficulty: quizDifficulty,
        questionTypes: quizTypes,
      });
      setQuizQuestions(res.questions || []);
    } catch (err: unknown) {
      setQuizError(err instanceof Error ? err.message : 'Quiz generation failed.');
    } finally {
      setQuizBusy(false);
    }
  };

  const isAnswerCorrect = (q: QuizQuestion, ans: string | undefined): boolean => {
    if (!ans) return false;
    const norm = (s: string) => s.trim().toLowerCase().replace(/^[a-d][).]\s*/i, '');
    return norm(ans) === norm(q.correctAnswer) || ans.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
  };

  const handleSubmitQuiz = () => {
    if (quizQuestions.length === 0) return;
    setQuizSubmitted(true);
    let correct = 0;
    const missedSubtopics: string[] = [];
    for (const q of quizQuestions) {
      if (isAnswerCorrect(q, quizAnswers[q.id])) {
        correct += 1;
      } else if (q.subtopic) {
        missedSubtopics.push(q.subtopic);
      }
    }
    const scorePercent = Math.round((correct / quizQuestions.length) * 100);
    const attempt: QuizAttempt = {
      id: `qa-${Date.now()}`,
      subjectId: activeNote?.subjectId || activeSubject?.id || 'general',
      noteId: activeNote?.id || 'general',
      scorePercent,
      totalQuestions: quizQuestions.length,
      missedSubtopics: Array.from(new Set(missedSubtopics)),
      createdAt: new Date().toISOString(),
    };
    const xpBonus = Math.max(15, Math.round(scorePercent * 0.5));
    onRecordQuizAttempt(attempt, xpBonus);
    onNotify(`Quiz scored ${scorePercent}% (+${xpBonus} XP). Missed topics synced to Weak-Spot Radar.`);
  };

  const handleRetryWrongOnly = () => {
    const wrong = quizQuestions.filter((q) => !isAnswerCorrect(q, quizAnswers[q.id]));
    if (wrong.length === 0) return;
    setQuizQuestions(wrong);
    setQuizAnswers({});
    setQuizSubmitted(false);
    onNotify(`Retrying ${wrong.length} missed question${wrong.length > 1 ? 's' : ''}.`);
  };

  const handleGenerateMindMap = async () => {
    if (!groundedContext) {
      setGraphError('Select a note with content to build a concept graph.');
      return;
    }
    setGraphBusy(true);
    setGraphError(null);
    setSelectedNode(null);
    try {
      const data = await aiClient.generateConceptGraph({ context: groundedContext });
      setGraphData(data);
      setGraphZoom(1);
      setGraphPan({ x: 0, y: 0 });
      onSummaryOrMapUsed?.();
    } catch (err: unknown) {
      setGraphError(err instanceof Error ? err.message : 'Concept map generation failed.');
    } finally {
      setGraphBusy(false);
    }
  };

  const graphLayout = useMemo(() => {
    if (!graphData || !graphData.nodes?.length) return null;
    const width = 330;
    const height = 290;
    const cx = width / 2;
    const cy = height / 2;
    const nodes = graphData.nodes;
    const positions: Record<string, { x: number; y: number }> = {};

    nodes.forEach((n, idx) => {
      if (idx === 0) {
        positions[n.id] = { x: cx, y: cy };
      } else {
        const angle = ((idx - 1) / Math.max(1, nodes.length - 1)) * Math.PI * 2 - Math.PI / 2;
        const rx = idx % 2 === 0 ? 114 : 98;
        const ry = idx % 2 === 0 ? 100 : 88;
        positions[n.id] = {
          x: cx + Math.cos(angle) * rx,
          y: cy + Math.sin(angle) * ry,
        };
      }
    });

    return { width, height, positions };
  }, [graphData]);

  const quizProgress = useMemo(
    () =>
      computeQuizProgress(
        quizQuestions.map((q) => q.id),
        quizAnswers,
      ),
    [quizQuestions, quizAnswers],
  );

  const quizScoreStats = useMemo(() => {
    if (!quizSubmitted || quizQuestions.length === 0) return null;
    const correct = quizQuestions.filter((q) => isAnswerCorrect(q, quizAnswers[q.id])).length;
    const wrong = quizQuestions.length - correct;
    return {
      correct,
      wrong,
      pct: Math.round((correct / quizQuestions.length) * 100),
    };
  }, [quizSubmitted, quizQuestions, quizAnswers]);

  return (
    <aside
      style={{ width: `${panelWidth}px` }}
      className={`no-print relative max-w-[92vw] shrink-0 h-full flex flex-col border-l border-[#DCE3EC] dark:border-[#1E2738] overflow-clip overscroll-contain ${
        isDrawer
          ? 'bg-[var(--be-env-studio-drawer)]'
          : 'bg-[var(--be-env-studio)]'
      }`}
    >
      {/* Drag-to-Resize Handle on Left Edge (with safe min/max limits & keyboard support) */}
      {canResize && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize AI Study Buddy panel"
          aria-valuemin={minWidth}
          aria-valuemax={maxWidth}
          aria-valuenow={panelWidth}
          tabIndex={0}
          title="Drag left or right to resize chatbar (double-click to reset)"
          onPointerDown={handleStartDragResize}
          onDoubleClick={() => onResetWidth?.()}
          onKeyDown={(e) => {
            if (!onResizeWidth) return;
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              const next = Math.min(maxWidth, panelWidth + 24);
              onResizeWidth(next);
              onResizeEnd?.(next);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              const next = Math.max(minWidth, panelWidth - 24);
              onResizeWidth(next);
              onResizeEnd?.(next);
            } else if (e.key === 'Home') {
              e.preventDefault();
              onResizeWidth(minWidth);
              onResizeEnd?.(minWidth);
            } else if (e.key === 'End') {
              e.preventDefault();
              onResizeWidth(maxWidth);
              onResizeEnd?.(maxWidth);
            }
          }}
          className="group absolute top-0 bottom-0 left-0 w-2.5 z-30 cursor-col-resize flex items-center justify-start focus:outline-none touch-none"
        >
          <span
            className={`w-[3px] h-full transition-colors ${
              isResizing
                ? 'bg-[#3F9E14] dark:bg-[#80FF3B]'
                : 'bg-transparent group-hover:bg-[#3F9E14]/50 dark:group-hover:bg-[#80FF3B]/45 group-focus-visible:bg-[#3F9E14]'
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute left-[2px] top-1/2 -translate-y-1/2 w-1 h-10 rounded-full transition-all ${
              isResizing
                ? 'bg-[#3F9E14] dark:bg-[#80FF3B] scale-y-110'
                : 'bg-slate-300/80 dark:bg-slate-600/80 group-hover:bg-[#3F9E14] dark:group-hover:bg-[#80FF3B]'
            }`}
          />
        </div>
      )}

      {/* Live Width Limit Indicator While Dragging */}
      {isResizing && (
        <div className="pointer-events-none absolute top-14 left-3 z-40 px-2.5 py-1 rounded-lg bg-slate-900/90 dark:bg-[#80FF3B] text-white dark:text-zinc-950 font-mono-tabular text-[11px] font-semibold shadow-lg">
          {panelWidth}px {panelWidth >= maxWidth ? '· Max limit' : panelWidth <= minWidth ? '· Min limit' : `· Max ${maxWidth}px`}
        </div>
      )}

      {/* Compact Top Panel Header + Resize Toggle + Grounding Scope */}
      <div className="px-3 py-2 border-b border-[#DCE3EC] dark:border-[#1E2738] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-1.5 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <AIBuddyTriggerIcon active className="w-4 h-4 text-slate-900 dark:text-white shrink-0" />
            <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap truncate">
              {panelWidth >= 430 ? 'AI Study Buddy' : 'AI Buddy'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* 1-Click Wider / Normal Chatbar Size Button */}
            {canResize && onToggleExpandWidth && maxWidth >= minWidth + 60 && (
              <button
                type="button"
                onClick={onToggleExpandWidth}
                title={
                  isExpandedWidth
                    ? 'Shrink AI panel back to standard width'
                    : 'Widen AI panel for easier reading (or drag left border)'
                }
                aria-label={isExpandedWidth ? 'Reset AI panel width' : 'Widen AI panel'}
                className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#141C29] text-[10.5px] font-medium text-slate-600 dark:text-slate-300 hover:border-[#3F9E14] dark:hover:border-[#80FF3B] hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {isExpandedWidth ? (
                  <>
                    <Minimize2 className="w-3 h-3 shrink-0" />
                    <span>Normal</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3 h-3 shrink-0" />
                    <span>Wider</span>
                  </>
                )}
              </button>
            )}

            <div
              className="inline-flex items-center rounded-lg bg-[#ECF1F8] dark:bg-[#141C29] border border-[#E2E8F2] dark:border-[#1E293B] p-0.5 text-[11px]"
              role="group"
              aria-label="Choose what notes the AI reads"
            >
              {(
                [
                  { id: 'note', label: 'Note' },
                  { id: 'folder', label: 'Folder' },
                  { id: 'subject', label: 'Subject' },
                ] as const
              ).map((s) => {
                const active = scope === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    title={`Answer using your current ${s.label.toLowerCase()}`}
                    onClick={() => {
                      haptics.soft();
                      setScope(s.id);
                    }}
                    className={`relative px-2 py-0.5 rounded-md font-medium transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'text-slate-950 dark:text-white font-semibold'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={isDrawer ? 'ai-scope-pill-drawer' : 'ai-scope-pill-desktop'}
                        transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                        className="absolute inset-0 rounded-md bg-white dark:bg-[#1F2B3F] shadow-2xs"
                      />
                    )}
                    <span className="relative z-10">{s.label}</span>
                  </button>
                );
              })}
            </div>
            {isDrawer && onCloseDrawer && (
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label="Close AI Studio"
                className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#172030] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Crystal-Clear Context Line so Students Know What the AI Is Reading */}
        <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400 px-0.5">
          <span className="truncate">
            Reading: <span className="font-medium text-slate-700 dark:text-slate-200">{scopeSummaryLabel}</span>
          </span>
          {canResize && (
            <span className="hidden sm:inline text-[10px] text-slate-400 shrink-0">
              Drag edge to resize
            </span>
          )}
        </div>

        {/* 5 Clean Studio Tabs with Smooth Gliding Active Indicator */}
        <div className="grid grid-cols-5 gap-1">
          {STUDIO_TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  haptics.tap();
                  setTab(t.id);
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 rounded-lg text-[10.5px] font-medium transition-colors duration-150 cursor-pointer active:scale-95 ${
                  active
                    ? 'text-white dark:text-zinc-950 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-[#151E2E] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={isDrawer ? 'ai-studio-active-tab-drawer' : 'ai-studio-active-tab-desktop'}
                    transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                    className="absolute inset-0 rounded-lg bg-slate-900 dark:bg-[#80FF3B] shadow-xs"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      <motion.div
        key={tab}
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        {/* ================= 1. STREAMING CHAT + HINT MODE + FACT-CHECK ================= */}
        {tab === 'chat' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-3 py-1.5 border-b border-[#E5ECF4] dark:border-[#1C2536] flex items-center justify-between gap-2 bg-white dark:bg-[#101722]">
              <button
                type="button"
                role="switch"
                aria-checked={useWebSearch}
                onClick={() => {
                  haptics.toggle();
                  setUseWebSearch((v) => !v);
                }}
                title="Double-check facts carefully and separate general knowledge from your notes"
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
                  useWebSearch
                    ? 'bg-[#EEF6EA] dark:bg-[#142616] border-[#A7DC91] dark:border-[#2A532F] text-[#2B770F] dark:text-[#80FF3B] font-semibold'
                    : 'bg-[#F8FAFC] dark:bg-[#141C29] border-[#DCE3EC] dark:border-[#243044] text-slate-600 dark:text-slate-300'
                }`}
              >
                <Globe className="w-3 h-3 shrink-0" />
                <span>Fact-Check: {useWebSearch ? 'On' : 'Off'}</span>
              </button>

              <div className="flex items-center gap-2">
                <div
                  className="flex items-center gap-1.5"
                  title="Guides you with step-by-step hints instead of spoiling the answer"
                >
                  <span className="text-[11px] text-slate-600 dark:text-slate-300">Hint Mode</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={socraticMode}
                    aria-label="Toggle Hint Mode"
                    onClick={() => {
                      haptics.toggle();
                      setSocraticMode((v) => !v);
                    }}
                    className={`w-8 h-4.5 rounded-full transition-colors p-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
                      socraticMode ? 'bg-[#3F9E14] dark:bg-[#80FF3B]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-3.5 h-3.5 rounded-full bg-white dark:bg-zinc-950 transition-transform ${
                        socraticMode ? 'translate-x-3.5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {messages.length > 1 && !chatBusy && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.soft();
                      setMessages([createWelcomeMessage()]);
                      setChatError(null);
                    }}
                    title="Clear chat history"
                    aria-label="Clear chat history"
                    className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1A2436] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div
              ref={chatScrollRef}
              onScroll={() => {
                const el = chatScrollRef.current;
                if (!el) return;
                const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
                stickToBottomRef.current = distance < 100;
              }}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2.5"
            >
              {messages.map((m) => {
                const isStreamingThis = streamingMsgId === m.id;
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'max-w-[88%] bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 font-medium whitespace-pre-wrap rounded-br-sm shadow-2xs'
                          : 'w-full max-w-full bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#222C3E] text-slate-800 dark:text-slate-100 rounded-bl-sm shadow-2xs overflow-hidden'
                      }`}
                    >
                      {m.role === 'assistant' ? (
                        m.content ? (
                          <MarkdownMathRenderer text={m.content} compact />
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-slate-400">
                            <Loader2 className="w-3 h-3 animate-spin text-[#3F9E14] dark:text-[#80FF3B]" />
                            <span>
                              {m.usedWebSearch
                                ? 'Checking key facts...'
                                : socraticMode
                                  ? 'Forming guiding hint...'
                                  : 'Thinking...'}
                            </span>
                          </span>
                        )
                      ) : (
                        m.content
                      )}
                      {isStreamingThis && m.content && (
                        <span className="inline-block w-1.5 h-3 ml-0.5 bg-[#3F9E14] dark:bg-[#80FF3B] animate-pulse align-middle" />
                      )}

                      {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-[#E5ECF4] dark:border-[#222C3E] space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#3F9E14] dark:text-[#80FF3B] flex items-center gap-1">
                            <Globe className="w-3 h-3" />
                            <span>Verified Sources</span>
                          </div>
                          <div className="space-y-1">
                            {m.sources.slice(0, 5).map((src, sIdx) => (
                              <a
                                key={src.url}
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#E2E8F0] dark:border-[#222C3E] hover:border-[#3F9E14] dark:hover:border-[#80FF3B] text-[11px] text-slate-700 dark:text-slate-200 transition-colors"
                              >
                                <span className="truncate">
                                  <span className="font-mono-tabular text-slate-400 mr-1">
                                    [{sIdx + 1}]
                                  </span>
                                  {src.title}
                                  <span className="text-slate-400 ml-1">· {src.domain}</span>
                                </span>
                                <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {m.role === 'assistant' && m.id !== 'welcome' && m.content && !isStreamingThis && (
                        <div className="mt-2.5 pt-2 border-t border-[#EAEFF6] dark:border-[#1E293B] flex items-center justify-end gap-3 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              haptics.soft();
                              void copyTextToClipboard(m.content);
                              setCopiedMsgId(m.id);
                              window.setTimeout(() => setCopiedMsgId((cur) => (cur === m.id ? null : cur)), 1600);
                            }}
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            {copiedMsgId === m.id ? (
                              <Check className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedMsgId === m.id ? 'Copied' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              haptics.success();
                              insertMarkdownToActiveNote(
                                m.content,
                                'chat-ins',
                                'Added AI explanation into your active note.',
                              );
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-[#2E7D10] dark:text-[#80FF3B] hover:opacity-80 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Save to Note</span>
                          </button>
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 px-1">
                      {m.role === 'assistant' && m.usedWebSearch ? 'Fact-Check · ' : ''}
                      {m.role === 'assistant' && m.socraticMode ? 'Hint Mode · ' : ''}
                      {m.timestamp}
                    </span>
                  </motion.div>
                );
              })}

              {chatError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/70 text-xs text-red-700 dark:text-red-300 flex items-start justify-between gap-2.5">
                  <span className="leading-relaxed">{chatError}</span>
                  {lastFailedPrompt && !chatBusy && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        void sendChatText(lastFailedPrompt, true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* 1-Tap Quick Prompts for instant zero-friction study help */}
            {messages.length <= 2 && !chatBusy && (
              <div className="px-2.5 pt-2 pb-1.5 border-t border-[#EAEFF5] dark:border-[#1B2434] bg-[#FAFBFD] dark:bg-[#0D131C] flex flex-wrap gap-1.5">
                {[
                  { label: 'Explain simply', prompt: 'Explain the key ideas in this note simply with an everyday analogy.' },
                  { label: '3 exam questions', prompt: 'Give me 3 likely exam questions from this note with brief model answers.' },
                  { label: 'Top exam traps', prompt: 'What are the most common mistakes or exam traps on this topic?' },
                  { label: 'Memory trick', prompt: 'Create a short, memorable mnemonic or mental shortcut for these concepts.' },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => {
                      haptics.soft();
                      void sendChatText(chip.prompt);
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-slate-600 dark:text-slate-300 hover:border-[#3F9E14] dark:hover:border-[#80FF3B] hover:text-slate-950 dark:hover:text-white active:scale-[0.97] transition-all cursor-pointer shadow-2xs"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                haptics.action();
                void handleSendChat(e);
              }}
              className={`p-2.5 border-t border-[#DCE3EC] dark:border-[#1E2738] bg-white/95 dark:bg-[#0F1622]/95 ${isDrawer ? 'pb-safe' : ''}`}
            >
              <div className="flex items-end gap-1.5 rounded-xl bg-[#F4F7FB] dark:bg-[#151E2E] border border-[#DCE3EC] dark:border-[#243044] p-1.5 pl-3 transition-all focus-within:border-[#3F9E14] dark:focus-within:border-[#80FF3B] focus-within:ring-2 focus-within:ring-[#3F9E14]/15 dark:focus-within:ring-[#80FF3B]/15">
                <textarea
                  ref={chatInputRef}
                  rows={1}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (chatInput.trim() && !chatBusy) {
                        haptics.action();
                        void sendChatText(chatInput);
                      }
                    }
                  }}
                  placeholder={
                    useWebSearch
                      ? 'Ask a question to verify key facts...'
                      : socraticMode
                        ? 'Ask a question (hints only, no spoilers)...'
                        : `Ask about this ${scope}... (Enter to send)`
                  }
                  className="flex-1 min-w-0 py-1 bg-transparent text-xs leading-relaxed text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-none max-h-[120px] overflow-y-auto"
                />
                {chatBusy ? (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.warning();
                      handleStopStream();
                    }}
                    title="Stop generating"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold active:scale-95 transition-all cursor-pointer shrink-0"
                  >
                    <Square className="w-3 h-3" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!chatInput.trim()}
                    className="p-1.5 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] dark:hover:bg-[#95ff5c] text-white dark:text-zinc-950 disabled:opacity-35 active:scale-95 transition-all cursor-pointer shrink-0"
                    aria-label="Send message"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {/* ================= 2. MULTI-MODE SUMMARIZER ================= */}
        {tab === 'summary' && (
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Pick a format below to condense your selected {scope} into clear study takeaways.
            </p>
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1">
                {SUMMARY_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => void handleSummarize(m.id)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      summaryMode === m.id
                        ? 'bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 border-slate-900 dark:border-[#80FF3B]'
                        : 'bg-white dark:bg-[#141C29] text-slate-700 dark:text-slate-200 border-[#DCE3EC] dark:border-[#243044] hover:border-slate-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {SUMMARY_MODES.find((x) => x.id === summaryMode)?.hint}
              </p>
            </div>

            <button
              type="button"
              disabled={summaryBusy}
              onClick={() => void handleSummarize()}
              className="w-full py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {summaryBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>
                {summaryBusy
                  ? 'Writing Summary...'
                  : `Create ${SUMMARY_MODES.find((x) => x.id === summaryMode)?.label}`}
              </span>
            </button>

            {summaryError && (
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {summaryError}
              </div>
            )}

            {summaryMarkdown ? (
              <div className="rounded-xl bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#E8EEF6] dark:border-[#1E2738] pb-2">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {SUMMARY_MODES.find((x) => x.id === summaryMode)?.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.success();
                        void copyTextToClipboard(summaryMarkdown);
                        setCopiedSummary(true);
                        setTimeout(() => setCopiedSummary(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      {copiedSummary ? (
                        <Check className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B] be-check-pop" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedSummary ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.success();
                        insertMarkdownToActiveNote(
                          summaryMarkdown,
                          'sum',
                          'Summary inserted into active note.',
                        );
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3F9E14] dark:text-[#80FF3B] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Insert</span>
                    </button>
                  </div>
                </div>
                <div className="text-slate-700 dark:text-slate-200">
                  <MarkdownMathRenderer text={summaryMarkdown} compact />
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#263348] p-5 text-center text-xs text-slate-500 space-y-1">
                <p className="font-medium text-slate-700 dark:text-slate-200">
                  5 Grounded Summary Formats
                </p>
                <p>
                  Choose 3-Line TL;DR, Cornell Notes, ELI5, Key Definitions, or a One-Page Cram
                  Sheet grounded in your selected {scope}.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ================= 3. INTERACTIVE QUIZ & MCQ ENGINE (INLINE LATEX) ================= */}
        {tab === 'quiz' && (
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Test yourself from your notes—missed answers automatically sync to your Study Planner.
            </p>
            <div className="rounded-xl bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="text-slate-600 dark:text-slate-300 font-medium">
                  Count:{' '}
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {quizCount}
                  </span>
                </label>
                <input
                  type="range"
                  min={3}
                  max={10}
                  value={quizCount}
                  onChange={(e) => setQuizCount(Number(e.target.value))}
                  className="w-24 accent-[#3F9E14] dark:accent-[#80FF3B]"
                />
                <select
                  value={quizDifficulty}
                  onChange={(e) =>
                    setQuizDifficulty(e.target.value as 'easy' | 'medium' | 'hard')
                  }
                  className="px-2 py-1 rounded-md bg-[#F4F7FB] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-800 dark:text-slate-100"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'mcq', label: 'Multiple Choice' },
                    { id: 'true-false', label: 'True / False' },
                    { id: 'fill-blank', label: 'Fill in Blank' },
                    { id: 'assertion-reason', label: 'Cause & Effect' },
                  ] as const
                ).map((qt) => {
                  const active = quizTypes.includes(qt.id);
                  return (
                    <button
                      key={qt.id}
                      type="button"
                      onClick={() => toggleQuizType(qt.id)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#EEF6EA] dark:bg-[#142616] border-[#A7DC91] dark:border-[#2A532F] text-[#2B770F] dark:text-[#80FF3B]'
                          : 'border-[#DCE3EC] dark:border-[#243044] text-slate-500'
                      }`}
                    >
                      {qt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={quizBusy}
                onClick={() => void handleGenerateQuiz()}
                className="w-full py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {quizBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BookOpenCheck className="w-3.5 h-3.5" />
                )}
                <span>{quizBusy ? 'Building Quiz...' : 'Start Practice Quiz'}</span>
              </button>
            </div>

            {quizError && (
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {quizError}
              </div>
            )}

            {quizScoreStats && (
              <div className="rounded-xl p-3 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] flex items-center justify-between gap-2">
                <div>
                  <div className="font-mono-tabular text-base font-bold text-slate-900 dark:text-white">
                    {quizScoreStats.pct}%{' '}
                    <span className="text-xs font-normal text-slate-500">
                      ({quizScoreStats.correct}/{quizQuestions.length})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {quizScoreStats.wrong === 0
                      ? 'Flawless run!'
                      : `${quizScoreStats.wrong} missed · synced to Weak-Spot Radar`}
                  </div>
                </div>
                {quizScoreStats.wrong > 0 && (
                  <button
                    type="button"
                    onClick={handleRetryWrongOnly}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retry Wrong</span>
                  </button>
                )}
              </div>
            )}

            {quizQuestions.length > 0 && (
              <div className="space-y-2.5">
                {!quizSubmitted && (
                  <div className="space-y-1 px-0.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Progress</span>
                      <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                        {quizProgress.answered}/{quizProgress.total} answered ({quizProgress.percent}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#3F9E14] dark:bg-[#80FF3B] transition-all duration-200"
                        style={{ width: `${quizProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}
                {quizQuestions.map((q, idx) => {
                  const chosen = quizAnswers[q.id] || '';
                  const correct = quizSubmitted ? isAnswerCorrect(q, chosen) : null;
                  return (
                    <div
                      key={q.id}
                      className="rounded-xl p-3 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-mono-tabular font-semibold">
                          Q{idx + 1} · {QUIZ_TYPE_LABELS[q.type] || q.type}
                        </span>
                        <span className="truncate">{q.subtopic}</span>
                      </div>
                      <p className="text-xs font-medium text-slate-900 dark:text-white leading-relaxed">
                        <RichMathText text={q.prompt} />
                      </p>

                      {q.options && q.options.length > 0 ? (
                        <div className="space-y-1">
                          {q.options.map((opt) => {
                            const selected = chosen === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={quizSubmitted}
                                onClick={() =>
                                  setQuizAnswers((prev) => ({ ...prev, [q.id]: opt }))
                                }
                                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 border-slate-900 dark:border-[#80FF3B] font-medium'
                                    : 'bg-[#F8FAFC] dark:bg-[#0D131D] border-[#E2E8F0] dark:border-[#243044] text-slate-700 dark:text-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <RichMathText text={opt} />
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <input
                          disabled={quizSubmitted}
                          value={chosen}
                          onChange={(e) =>
                            setQuizAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="Type your exact answer..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
                        />
                      )}

                      {quizSubmitted && (
                        <div
                          className={`p-2 rounded-lg text-[11px] leading-relaxed flex items-start gap-2 ${
                            correct
                              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                              : 'bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
                          }`}
                        >
                          {correct ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-semibold">
                              {correct ? (
                                'Correct'
                              ) : (
                                <>
                                  Answer: <RichMathText text={q.correctAnswer} />
                                </>
                              )}
                            </div>
                            <p className="mt-0.5 opacity-90">
                              <RichMathText text={q.explanation} />
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {!quizSubmitted ? (
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    className="w-full py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    Check Answers ({quizProgress.answered}/{quizProgress.total} answered)
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={quizBusy}
                    onClick={() => void handleGenerateQuiz()}
                    className="w-full py-2 rounded-xl border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#141C29] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-[#3F9E14] cursor-pointer"
                  >
                    Start a Fresh Quiz
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= 4. VISUAL CONCEPT MAP (LIGHT & DARK FRIENDLY) ================= */}
        {tab === 'mindmap' && (
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              See how ideas connect in one picture—click any concept to jump right to it in your note.
            </p>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={graphBusy}
                onClick={() => void handleGenerateMindMap()}
                className="flex-1 py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {graphBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{graphBusy ? 'Building Map...' : 'Build Visual Map'}</span>
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setGraphZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                  title="Zoom out"
                  aria-label="Zoom out concept map"
                  className="p-1.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-slate-600 dark:text-slate-300 hover:border-slate-400 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setGraphZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                  title="Zoom in"
                  aria-label="Zoom in concept map"
                  className="p-1.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-slate-600 dark:text-slate-300 hover:border-slate-400 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptics.soft();
                    setGraphZoom(1);
                    setGraphPan({ x: 0, y: 0 });
                  }}
                  title="Reset view"
                  aria-label="Reset concept map zoom and position"
                  className="p-1.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-slate-600 dark:text-slate-300 hover:border-slate-400 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {graphError && (
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {graphError}
              </div>
            )}

            {graphData && graphLayout ? (
              <>
                {/* Simple Plain-English Color Key */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-500 dark:text-slate-400 px-0.5">
                  {(Object.entries(GROUP_META) as Array<[ConceptNode['group'], typeof GROUP_META.core]>).map(
                    ([k, meta]) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: meta.fill }}
                        />
                        <span>{meta.label}</span>
                      </span>
                    ),
                  )}
                </div>

                <div
                  className="rounded-xl bg-[#F7FAFE] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#222C3E] overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none"
                  onPointerDown={(e) => {
                    dragStateRef.current = {
                      active: true,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: graphPan.x,
                      origY: graphPan.y,
                    };
                  }}
                  onPointerMove={(e) => {
                    if (!dragStateRef.current.active) return;
                    setGraphPan({
                      x: dragStateRef.current.origX + (e.clientX - dragStateRef.current.startX),
                      y: dragStateRef.current.origY + (e.clientY - dragStateRef.current.startY),
                    });
                  }}
                  onPointerUp={() => {
                    dragStateRef.current.active = false;
                  }}
                  onPointerCancel={() => {
                    dragStateRef.current.active = false;
                  }}
                  onPointerLeave={() => {
                    dragStateRef.current.active = false;
                  }}
                >
                  <svg
                    viewBox={`0 0 ${graphLayout.width} ${graphLayout.height}`}
                    className={`w-full ${isExpandedWidth ? 'h-[340px]' : 'h-[280px]'}`}
                  >
                    <g
                      transform={`translate(${graphPan.x}, ${graphPan.y}) scale(${graphZoom})`}
                      style={{ transformOrigin: 'center' }}
                    >
                      {(graphData.edges || []).map((edge, idx) => {
                        const a = graphLayout.positions[edge.source];
                        const b = graphLayout.positions[edge.target];
                        if (!a || !b) return null;
                        return (
                          <g key={`${edge.source}-${edge.target}-${idx}`}>
                            <line
                              x1={a.x}
                              y1={a.y}
                              x2={b.x}
                              y2={b.y}
                              stroke="#94A3B8"
                              strokeOpacity={0.65}
                              strokeWidth={1.5}
                            />
                            <text
                              x={(a.x + b.x) / 2}
                              y={(a.y + b.y) / 2 - 4}
                              fill="#64748B"
                              fontSize="8"
                              fontWeight="500"
                              textAnchor="middle"
                            >
                              {edge.relation}
                            </text>
                          </g>
                        );
                      })}

                      {(graphData.nodes || []).map((node) => {
                        const pos = graphLayout.positions[node.id];
                        if (!pos) return null;
                        const style = GROUP_META[node.group] || GROUP_META.core;
                        const active = selectedNode?.id === node.id;
                        return (
                          <g
                            key={node.id}
                            transform={`translate(${pos.x}, ${pos.y})`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedNode(node);
                              onHighlightConcept(node.keyword || node.label);
                              onNotify(`Highlighted "${node.label}" inside your note.`);
                            }}
                            className="cursor-pointer"
                          >
                            <title>{node.label}</title>
                            <rect
                              x={-52}
                              y={-15}
                              width={104}
                              height={30}
                              rx={8}
                              fill={style.fill}
                              stroke={active ? '#0F172A' : style.stroke}
                              strokeWidth={active ? 2.5 : 1.2}
                            />
                            <text
                              y={3}
                              fill={style.text}
                              fontSize="9.5"
                              fontWeight="600"
                              textAnchor="middle"
                            >
                              {node.label.length > 17 ? `${node.label.slice(0, 16)}…` : node.label}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  </svg>
                </div>

                {selectedNode ? (
                  <div className="rounded-xl p-3 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {selectedNode.label}
                      </span>
                      <span className="text-[10.5px] font-medium text-[#2E7D10] dark:text-[#80FF3B]">
                        {(GROUP_META[selectedNode.group] || GROUP_META.core).label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <RichMathText text={selectedNode.summary} />
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 text-center">
                    Drag to move · Click any box below or on the map to highlight it in your note.
                  </p>
                )}

                {/* Easy-to-Read Clickable Concept List */}
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    All Concepts ({graphData.nodes.length})
                  </div>
                  <div className="space-y-1">
                    {graphData.nodes.map((node) => {
                      const meta = GROUP_META[node.group] || GROUP_META.core;
                      const active = selectedNode?.id === node.id;
                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => {
                            setSelectedNode(node);
                            onHighlightConcept(node.keyword || node.label);
                            onNotify(`Highlighted "${node.label}" inside your note.`);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#EEF8E9] dark:bg-[#142616] border-[#A7DC91] dark:border-[#2A532F] text-slate-950 dark:text-white font-semibold'
                              : 'bg-white dark:bg-[#131A26] border-[#DCE3EC] dark:border-[#222C3E] text-slate-700 dark:text-slate-200 hover:border-[#3F9E14]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                              className="w-2 h-2 rounded-xs shrink-0"
                              style={{ backgroundColor: meta.fill }}
                            />
                            <span className="truncate">{node.label}</span>
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#263348] p-5 text-center text-xs text-slate-500 space-y-1">
                <p className="font-medium text-slate-700 dark:text-slate-200">
                  Visual Concept Map
                </p>
                <p>
                  Turns your notes into an easy diagram showing how key ideas connect. Click any
                  concept to jump straight to that spot in your notes.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ================= 6. HANDS-FREE VOICE & 2-HOST PODCAST STUDIO ================= */}
        {tab === 'audio' && (
          <StudioVoicePanel
            scope={scope}
            groundedContext={groundedContext}
            activeNote={activeNote}
            onInsertBlock={onInsertBlock}
            onNotify={onNotify}
          />
        )}
      </motion.div>
    </aside>
  );
});
