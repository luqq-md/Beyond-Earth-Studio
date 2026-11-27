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
  Layers,
  Loader2,
  MessageSquare,
  Network,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { aiClient } from '../../services/aiClient';
import { haptics } from '../../services/haptics';
import { buildGroundedContext, scheduleSM2 } from '../../services/workspaceStorage';
import { computeQuizProgress } from '../../utils/workspaceHelpers';
import { RichMathText } from './LatexBlock';
import { AIBuddyTriggerIcon } from './WorkspaceBrandIcons';
import type {
  ChatMessage,
  ConceptGraphData,
  ConceptNode,
  Flashcard,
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
  flashcards: Flashcard[];
  isDrawer?: boolean;
  requestedTab?: { tab: StudioTabId; nonce: number } | null;
  onCloseDrawer?: () => void;
  onInsertBlock: (block: NoteBlock) => void;
  onAddFlashcards: (cards: Flashcard[]) => void;
  onUpdateFlashcard: (card: Flashcard) => void;
  onRecordQuizAttempt: (attempt: QuizAttempt, xpBonus: number) => void;
  onHighlightConcept: (keyword: string) => void;
  onNotify: (msg: string) => void;
}

const STUDIO_TABS: Array<{ id: StudioTabId; label: string; icon: typeof MessageSquare }> = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'summary', label: 'Summary', icon: FileText },
  { id: 'quiz', label: 'Quiz', icon: HelpCircle },
  { id: 'flashcards', label: 'Cards', icon: Layers },
  { id: 'mindmap', label: 'Graph', icon: Network },
  { id: 'audio', label: 'Audio', icon: Headphones },
];

const SUMMARY_MODES: Array<{ id: SummaryMode; label: string }> = [
  { id: 'tldr', label: '3-Line TL;DR' },
  { id: 'cornell', label: 'Cornell Notes' },
  { id: 'eli5', label: 'ELI5' },
  { id: 'definitions', label: 'Definitions' },
  { id: 'cram', label: '1-Page Cram' },
];

const GROUP_COLORS: Record<ConceptNode['group'], { fill: string; stroke: string; text: string }> = {
  core: { fill: '#3F9E14', stroke: '#80FF3B', text: '#FFFFFF' },
  mechanism: { fill: '#1D4ED8', stroke: '#60A5FA', text: '#FFFFFF' },
  formula: { fill: '#B45309', stroke: '#FBBF24', text: '#FFFFFF' },
  application: { fill: '#6D28D9', stroke: '#A78BFA', text: '#FFFFFF' },
};

export const AIStudyStudio = memo(function AIStudyStudio({
  activeNote,
  activeSubject,
  allNotes,
  flashcards,
  isDrawer = false,
  requestedTab = null,
  onCloseDrawer,
  onInsertBlock,
  onAddFlashcards,
  onUpdateFlashcard,
  onRecordQuizAttempt,
  onHighlightConcept,
  onNotify,
}: AIStudyStudioProps) {
  const [tab, setTab] = useState<StudioTabId>('chat');
  const [scope, setScope] = useState<GroundingScope>('note');

  useEffect(() => {
    if (requestedTab?.tab) {
      setTab(requestedTab.tab);
    }
  }, [requestedTab]);

  const groundedContext = useMemo(
    () => buildGroundedContext(scope, activeNote, allNotes),
    [scope, activeNote, allNotes],
  );

  // ---------------- STREAMING CHAT + SOCRATIC TUTOR + LIVE WEB SEARCH ----------------
  const [socraticMode, setSocraticMode] = useState(false);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Ask anything grounded in your active note, folder, or full subject. Turn on **Live Web** to search Google with clickable citations, or **Socratic** for guided hints without spoilers.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 140 || streamingMsgId) {
      chatEndRef.current?.scrollIntoView({ behavior: streamingMsgId ? 'auto' : 'smooth' });
    }
  }, [messages, streamingMsgId]);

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

  // ---------------- FLASHCARDS (SM-2) ----------------
  const [cardBusy, setCardBusy] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);
  const [studyIndex, setStudyIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [deckFilter, setDeckFilter] = useState<'due' | 'all'>('due');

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

  // ---------------- AUDIO OVERVIEW & READ-ALOUD ----------------
  const [audioMode, setAudioMode] = useState<'single' | 'podcast'>('podcast');
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioScript, setAudioScript] = useState<Array<{ speaker: string; line: string }>>([]);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [browserSpeaking, setBrowserSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, audioUrl]);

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
    setAudioScript([]);
    setAudioError(null);
    setAudioUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setBrowserSpeaking(false);
    }
  }, [activeNote?.id]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (audioUrl && audioUrl.startsWith('blob:')) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  const relevantCards = useMemo(() => {
    if (!activeNote) return flashcards;
    if (scope === 'note') {
      const noteCards = flashcards.filter((c) => c.noteId === activeNote.id);
      return noteCards.length > 0
        ? noteCards
        : flashcards.filter((c) => c.subjectId === activeNote.subjectId);
    }
    return flashcards.filter((c) => c.subjectId === activeNote.subjectId);
  }, [flashcards, activeNote, scope]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const dueCards = useMemo(
    () => relevantCards.filter((c) => c.nextReviewAt <= todayStr),
    [relevantCards, todayStr],
  );
  const activeDeck = deckFilter === 'due' && dueCards.length > 0 ? dueCards : relevantCards;
  const currentCard = activeDeck[studyIndex % Math.max(1, activeDeck.length)] || null;

  // ---------------- HANDLERS ----------------
  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setChatBusy(false);
    setStreamingMsgId(null);
  };

  const sendChatText = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || chatBusy) return;
    setChatError(null);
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

    const historyForModel = [...messages, userMsg]
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg, placeholder]);
    setChatInput('');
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
        setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.trim().length > 0));
      }
    } finally {
      abortRef.current = null;
      setChatBusy(false);
      setStreamingMsgId(null);
    }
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

  const handleGenerateFlashcards = async () => {
    if (!groundedContext || !activeNote) {
      setCardError('Select a note first to generate flashcards.');
      return;
    }
    setCardBusy(true);
    setCardError(null);
    try {
      const res = await aiClient.generateFlashcards({ context: groundedContext, count: 5 });
      const created: Flashcard[] = (res.cards || []).map((c, idx) => ({
        id: `fc-${Date.now()}-${idx}`,
        subjectId: activeNote.subjectId,
        noteId: activeNote.id,
        cardType: c.cardType === 'cloze' ? 'cloze' : 'basic',
        front: c.front,
        back: c.back,
        subtopic: c.subtopic || activeNote.folder,
        easeFactor: 2.5,
        intervalDays: 1,
        repetitions: 0,
        lapses: 0,
        nextReviewAt: todayStr,
      }));
      if (created.length > 0) {
        onAddFlashcards(created);
        setStudyIndex(0);
        setFlipped(false);
        onNotify(`Added ${created.length} SM-2 flashcards to your deck.`);
      }
    } catch (err: unknown) {
      setCardError(err instanceof Error ? err.message : 'Flashcard generation failed.');
    } finally {
      setCardBusy(false);
    }
  };

  const handleRateCard = (rating: 'again' | 'hard' | 'good' | 'easy') => {
    if (!currentCard) return;
    const updated = scheduleSM2(currentCard, rating);
    onUpdateFlashcard(updated);
    setFlipped(false);
    setStudyIndex((i) => (i + 1) % Math.max(1, activeDeck.length));
  };

  // Keyboard shortcuts while studying flashcards: Space to flip, 1–4 to rate
  useEffect(() => {
    if (tab !== 'flashcards' || !currentCard) return;
    const onCardKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === '1') {
        handleRateCard('again');
      } else if (e.key === '2') {
        handleRateCard('hard');
      } else if (e.key === '3') {
        handleRateCard('good');
      } else if (e.key === '4') {
        handleRateCard('easy');
      }
    };
    window.addEventListener('keydown', onCardKey);
    return () => window.removeEventListener('keydown', onCardKey);
  }, [tab, currentCard, activeDeck.length]);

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
    } catch (err: unknown) {
      setGraphError(err instanceof Error ? err.message : 'Concept map generation failed.');
    } finally {
      setGraphBusy(false);
    }
  };

  const handleGenerateAudio = async () => {
    if (!groundedContext) {
      setAudioError('Select a note first to synthesize audio.');
      return;
    }
    setAudioBusy(true);
    setAudioError(null);
    try {
      const res = await aiClient.generateAudioOverview({
        context: groundedContext,
        mode: audioMode,
      });
      setAudioScript(res.script || []);
      if (res.audioBase64) {
        setAudioUrl(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
      }
      onNotify(
        audioMode === 'podcast'
          ? 'Two-host audio study overview ready.'
          : 'Single-speaker read-aloud narration ready.',
      );
    } catch (err: unknown) {
      setAudioError(err instanceof Error ? err.message : 'Audio generation failed.');
    } finally {
      setAudioBusy(false);
    }
  };

  const toggleBrowserReadAloud = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setAudioError('Browser speech synthesis is unavailable in this environment.');
      return;
    }
    if (browserSpeaking) {
      window.speechSynthesis.cancel();
      setBrowserSpeaking(false);
      return;
    }
    const text = activeNote
      ? `${activeNote.title}. ${activeNote.blocks.map((b) => b.content).join('. ')}`
      : '';
    if (!text.trim()) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 3500));
    utter.rate = playbackRate;
    utter.onend = () => setBrowserSpeaking(false);
    utter.onerror = () => setBrowserSpeaking(false);
    setBrowserSpeaking(true);
    window.speechSynthesis.speak(utter);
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
      className={`no-print w-[356px] max-w-[92vw] shrink-0 h-full flex flex-col border-l border-[#DCE3EC] dark:border-[#1E2738] overflow-hidden overscroll-contain ${
        isDrawer
          ? 'bg-[var(--be-env-studio-drawer)]'
          : 'bg-[var(--be-env-studio)]'
      }`}
    >
      {/* Compact Top Panel Header + Grounding Scope */}
      <div className="px-3 py-2 border-b border-[#DCE3EC] dark:border-[#1E2738] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <AIBuddyTriggerIcon active className="w-4 h-4 text-slate-900 dark:text-white shrink-0" />
            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              AI Study Buddy
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div
              className="inline-flex items-center rounded-lg bg-[#ECF1F8] dark:bg-[#141C29] border border-[#E2E8F2] dark:border-[#1E293B] p-0.5 text-[11px]"
              role="group"
              aria-label="AI Grounding Scope"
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

        {/* 6 Studio Tabs with Smooth Gliding Active Indicator */}
        <div className="grid grid-cols-6 gap-1">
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
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-medium transition-colors duration-150 cursor-pointer active:scale-95 ${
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
        {/* ================= 1. STREAMING CHAT + SOCRATIC TUTOR + LIVE WEB ================= */}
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
                title="Search live Google results with clickable sources"
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
                  useWebSearch
                    ? 'bg-[#EEF6EA] dark:bg-[#142616] border-[#A7DC91] dark:border-[#2A532F] text-[#2B770F] dark:text-[#80FF3B] font-semibold'
                    : 'bg-[#F8FAFC] dark:bg-[#141C29] border-[#DCE3EC] dark:border-[#243044] text-slate-600 dark:text-slate-300'
                }`}
              >
                <Globe className="w-3 h-3 shrink-0" />
                <span>Live Web: {useWebSearch ? 'On' : 'Off'}</span>
              </button>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-600 dark:text-slate-300">Socratic</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={socraticMode}
                  aria-label="Toggle Socratic Tutor mode"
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
            </div>

            <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5">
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
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 whitespace-pre-wrap rounded-br-sm shadow-2xs'
                          : 'bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#222C3E] text-slate-800 dark:text-slate-100 rounded-bl-sm shadow-2xs'
                      }`}
                    >
                      {m.role === 'assistant' ? (
                        m.content ? (
                          <RichMathText text={m.content} />
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-slate-400">
                            <Loader2 className="w-3 h-3 animate-spin text-[#3F9E14] dark:text-[#80FF3B]" />
                            <span>
                              {m.usedWebSearch
                                ? 'Searching live web...'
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
                            <span>Verified Web Sources</span>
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
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 px-1">
                      {m.role === 'assistant' && m.usedWebSearch ? 'Web Search · ' : ''}
                      {m.role === 'assistant' && m.socraticMode ? 'Socratic · ' : ''}
                      {m.timestamp}
                    </span>
                  </motion.div>
                );
              })}

              {chatError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  {chatError}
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
              className="p-2.5 border-t border-[#DCE3EC] dark:border-[#1E2738] bg-white/90 dark:bg-[#0F1622]/90"
            >
              <div className="flex items-center gap-1.5 rounded-xl bg-[#F4F7FB] dark:bg-[#151E2E] border border-[#DCE3EC] dark:border-[#243044] p-1 pl-3 transition-all focus-within:border-[#3F9E14] dark:focus-within:border-[#80FF3B] focus-within:ring-2 focus-within:ring-[#3F9E14]/15 dark:focus-within:ring-[#80FF3B]/15">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={
                    useWebSearch
                      ? 'Ask a live web question with sources...'
                      : socraticMode
                        ? 'Ask a question (hints only)...'
                        : `Ask about this ${scope}...`
                  }
                  className="flex-1 min-w-0 py-1 bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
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

            <button
              type="button"
              disabled={summaryBusy}
              onClick={() => void handleSummarize()}
              className="w-full py-1.5 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {summaryBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>
                {summaryBusy
                  ? 'Synthesizing Summary...'
                  : `Generate ${SUMMARY_MODES.find((x) => x.id === summaryMode)?.label}`}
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
                        void navigator.clipboard?.writeText(summaryMarkdown).catch(() => {});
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
                        onInsertBlock({
                          id: `sum-${Date.now()}`,
                          type: 'callout',
                          calloutTone: 'tip',
                          content: summaryMarkdown,
                        });
                        onNotify('Summary inserted into active note.');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3F9E14] dark:text-[#80FF3B] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Insert</span>
                    </button>
                  </div>
                </div>
                <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  <RichMathText text={summaryMarkdown} />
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
                    { id: 'mcq', label: 'MCQ' },
                    { id: 'true-false', label: 'True / False' },
                    { id: 'fill-blank', label: 'Fill Blank' },
                    { id: 'assertion-reason', label: 'Assertion-Reason' },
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
                className="w-full py-1.5 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {quizBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BookOpenCheck className="w-3.5 h-3.5" />
                )}
                <span>{quizBusy ? 'Generating Quiz...' : 'Generate Grounded Quiz'}</span>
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
                          Q{idx + 1} · {q.type}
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

                {!quizSubmitted && (
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    className="w-full py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    Grade Quiz &amp; View Explanations
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= 4. SPACED-REPETITION FLASHCARDS (SM-2 + INLINE LATEX) ================= */}
        {tab === 'flashcards' && (
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Click a card to flip it, then rate how well you knew it to schedule the best review date.
            </p>
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  {dueCards.length}
                </span>{' '}
                due ·{' '}
                <span className="font-mono-tabular">{relevantCards.length}</span> total
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    haptics.soft();
                    setFlipped(false);
                    setStudyIndex(0);
                    setDeckFilter((f) => (f === 'due' ? 'all' : 'due'));
                  }}
                  className="px-2 py-1 rounded-md border border-[#DCE3EC] dark:border-[#243044] text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {deckFilter === 'due' ? 'Due' : 'All'}
                </button>
                <button
                  type="button"
                  disabled={cardBusy}
                  onClick={() => void handleGenerateFlashcards()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {cardBusy ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>Generate 5</span>
                </button>
              </div>
            </div>

            {cardError && (
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {cardError}
              </div>
            )}

            {currentCard ? (
              <div className="space-y-2.5">
                {/* Deck Progress Bar */}
                <div className="h-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#3F9E14] dark:bg-[#80FF3B] transition-all duration-200"
                    style={{
                      width: `${Math.round((((studyIndex % activeDeck.length) + 1) / Math.max(1, activeDeck.length)) * 100)}%`,
                    }}
                  />
                </div>

                <div className="be-card-scene">
                  <motion.button
                    key={currentCard.id}
                    type="button"
                    initial={{ opacity: 0, x: 14, scale: 0.97 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    onClick={() => {
                      haptics.tap();
                      setFlipped((f) => !f);
                    }}
                    className={`w-full min-h-[190px] rounded-2xl p-4 bg-white dark:bg-[#131A26] border transition-colors text-left flex flex-col justify-between cursor-pointer active:scale-[0.985] shadow-2xs ${
                      flipped
                        ? 'border-[#3F9E14]/70 dark:border-[#80FF3B]/65'
                        : 'border-[#DCE3EC] dark:border-[#243044] hover:border-[#3F9E14] dark:hover:border-[#80FF3B]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className={`font-semibold transition-colors ${flipped ? 'text-[#3F9E14] dark:text-[#80FF3B]' : ''}`}>
                        {flipped ? 'Answer' : currentCard.cardType === 'cloze' ? 'Cloze Deletion' : 'Prompt'}
                      </span>
                      <span className="truncate max-w-[160px]">{currentCard.subtopic}</span>
                    </div>

                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={`${currentCard.id}-${flipped ? 'back' : 'front'}`}
                        initial={{ opacity: 0, rotateX: flipped ? -36 : 36, scale: 0.97 }}
                        animate={{ opacity: 1, rotateX: 0, scale: 1 }}
                        exit={{ opacity: 0, rotateX: flipped ? 36 : -36, scale: 0.97 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="py-3 text-sm leading-relaxed font-medium text-slate-900 dark:text-white"
                      >
                        {flipped ? (
                          <RichMathText text={currentCard.back} clozeMode="reveal" />
                        ) : (
                          <RichMathText
                            text={currentCard.front}
                            clozeMode={currentCard.cardType === 'cloze' ? 'hide' : 'plain'}
                          />
                        )}
                      </motion.div>
                    </AnimatePresence>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Click or press Space to {flipped ? 'see prompt' : 'reveal'}</span>
                      <span className="font-mono-tabular">
                        EF {currentCard.easeFactor.toFixed(2)} · {currentCard.intervalDays}d
                      </span>
                    </div>
                  </motion.button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'again', keyHint: '1', label: 'Again', sub: '1d', cls: 'border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30' },
                      { id: 'hard', keyHint: '2', label: 'Hard', sub: '0.8x', cls: 'border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30' },
                      { id: 'good', keyHint: '3', label: 'Good', sub: 'SM-2', cls: 'border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30' },
                      { id: 'easy', keyHint: '4', label: 'Easy', sub: '1.3x', cls: 'border-sky-200 dark:border-sky-900/60 text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30' },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => {
                        if (btn.id === 'good' || btn.id === 'easy') {
                          haptics.success();
                        } else {
                          haptics.soft();
                        }
                        handleRateCard(btn.id);
                      }}
                      title={`Rate "${btn.label}" (shortcut: ${btn.keyHint})`}
                      className={`py-1.5 rounded-xl border bg-white dark:bg-[#131A26] text-center transition-all cursor-pointer active:scale-95 ${btn.cls}`}
                    >
                      <span className="block text-xs font-semibold">{btn.label}</span>
                      <span className="block font-mono-tabular text-[10px] opacity-75">
                        {btn.sub} · [{btn.keyHint}]
                      </span>
                    </button>
                  ))}
                </div>

                <div className="text-[11px] text-slate-500 flex items-center justify-between px-1">
                  <span className="font-mono-tabular">
                    Card {(studyIndex % activeDeck.length) + 1} / {activeDeck.length}
                  </span>
                  <span>Next: {currentCard.nextReviewAt}</span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#263348] p-5 text-center text-xs text-slate-500">
                No flashcards in this deck yet. Click <strong>Generate 5</strong> to auto-create
                basic &amp; cloze SM-2 cards from your notes.
              </div>
            )}
          </div>
        )}

        {/* ================= 5. INTERACTIVE MIND MAP & CONCEPT GRAPH ================= */}
        {tab === 'mindmap' && (
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Visualize how ideas connect—click any box on the map to jump right to that section in your note.
            </p>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={graphBusy}
                onClick={() => void handleGenerateMindMap()}
                className="flex-1 py-1.5 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {graphBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{graphBusy ? 'Mapping Concepts...' : 'Generate Concept Graph'}</span>
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setGraphZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                  title="Zoom out"
                  aria-label="Zoom out concept graph"
                  className="p-1.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-slate-600 dark:text-slate-300 hover:border-slate-400 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setGraphZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                  title="Zoom in"
                  aria-label="Zoom in concept graph"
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
                  title="Reset graph view"
                  aria-label="Reset concept graph zoom and position"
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
                <div
                  className="rounded-xl bg-[#0D131D] border border-[#222C3E] overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none"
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
                    className="w-full h-[280px]"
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
                              stroke="#334155"
                              strokeWidth={1.5}
                            />
                            <text
                              x={(a.x + b.x) / 2}
                              y={(a.y + b.y) / 2 - 3}
                              fill="#94A3B8"
                              fontSize="8"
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
                        const style = GROUP_COLORS[node.group] || GROUP_COLORS.core;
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
                            <rect
                              x={-48}
                              y={-15}
                              width={96}
                              height={30}
                              rx={8}
                              fill={style.fill}
                              stroke={active ? '#FFFFFF' : style.stroke}
                              strokeWidth={active ? 2.5 : 1.2}
                            />
                            <text
                              y={3}
                              fill={style.text}
                              fontSize="9.5"
                              fontWeight="600"
                              textAnchor="middle"
                            >
                              {node.label.length > 15 ? `${node.label.slice(0, 14)}…` : node.label}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  </svg>
                </div>

                {selectedNode ? (
                  <div className="rounded-xl p-3 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {selectedNode.label}
                      </span>
                      <span className="text-[10px] font-medium text-[#3F9E14] dark:text-[#80FF3B]">
                        {selectedNode.group}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <RichMathText text={selectedNode.summary} />
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 text-center">
                    Drag to pan · Click any node to highlight its source block in your note.
                  </p>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#263348] p-5 text-center text-xs text-slate-500 space-y-1">
                <p className="font-medium text-slate-700 dark:text-slate-200">
                  Interactive Concept Graph
                </p>
                <p>
                  Turn dense lecture notes into a zoomable node-edge diagram. Clicking any concept
                  scrolls directly to that explanation in your editor.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ================= 6. TWO-HOST AUDIO OVERVIEW & READ-ALOUD ================= */}
        {tab === 'audio' && (
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Listen hands-free as an AI 2-host study podcast or instant browser read-aloud.
            </p>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#ECF1F8] dark:bg-[#141C29]">
              <button
                type="button"
                onClick={() => setAudioMode('podcast')}
                className={`py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  audioMode === 'podcast'
                    ? 'bg-white dark:bg-[#1F2B3F] text-slate-950 dark:text-white font-semibold'
                    : 'text-slate-500'
                }`}
              >
                2-Host Podcast
              </button>
              <button
                type="button"
                onClick={() => setAudioMode('single')}
                className={`py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  audioMode === 'single'
                    ? 'bg-white dark:bg-[#1F2B3F] text-slate-950 dark:text-white font-semibold'
                    : 'text-slate-500'
                }`}
              >
                Read-Aloud
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={audioBusy}
                onClick={() => void handleGenerateAudio()}
                className="flex-1 py-1.5 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {audioBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Headphones className="w-3.5 h-3.5" />
                )}
                <span>
                  {audioBusy
                    ? 'Synthesizing...'
                    : audioMode === 'podcast'
                      ? 'Generate 2-Host Audio'
                      : 'Generate AI Narration'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleBrowserReadAloud}
                title="Instant hands-free browser speech"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {browserSpeaking ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>Quick Read</span>
              </button>
            </div>

            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E]">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <Volume2 className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                <span>Speed</span>
              </span>
              <div className="flex items-center gap-1">
                {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setPlaybackRate(r)}
                    className={`px-1.5 py-0.5 rounded text-[11px] font-mono-tabular cursor-pointer ${
                      playbackRate === r
                        ? 'bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 font-semibold'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {r}x
                  </button>
                ))}
              </div>
            </div>

            {audioError && (
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {audioError}
              </div>
            )}

            {audioUrl && (
              <div className="rounded-xl p-2.5 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E]">
                <audio ref={audioRef} controls src={audioUrl} className="w-full h-9" />
              </div>
            )}

            {audioScript.length > 0 ? (
              <div className="rounded-xl p-3 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-2">
                <div className="text-[11px] font-semibold text-slate-500">Transcript</div>
                {audioScript.map((seg, idx) => (
                  <div key={idx} className="text-xs leading-relaxed">
                    <span className="font-semibold text-[#3F9E14] dark:text-[#80FF3B] mr-1.5">
                      {seg.speaker}:
                    </span>
                    <span className="text-slate-700 dark:text-slate-200">{seg.line}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#263348] p-5 text-center text-xs text-slate-500 space-y-1">
                <p className="font-medium text-slate-700 dark:text-slate-200">
                  Hands-Free Audio Revision
                </p>
                <p>
                  Convert your {scope} into a lively 2-host podcast (Alex &amp; Sam) or single-voice
                  narration with adjustable 0.75x–2x playback speed.
                </p>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </aside>
  );
});
