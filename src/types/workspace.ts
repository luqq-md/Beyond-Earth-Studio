export type BlockType =
  | 'heading'
  | 'paragraph'
  | 'checklist'
  | 'callout'
  | 'table'
  | 'code'
  | 'latex'
  | 'anchor';

export interface NoteBlock {
  id: string;
  type: BlockType;
  content: string;
  checked?: boolean;
  calloutTone?: 'info' | 'exam' | 'tip';
  language?: string;
  rows?: string[][];
  anchorKind?: 'youtube' | 'pdf';
  anchorValue?: string;
  anchorLabel?: string;
}

export interface SplitSource {
  kind: 'youtube' | 'pdf';
  url: string;
  title: string;
  currentTime?: number;
  currentPage?: number;
}

export interface Note {
  id: string;
  subjectId: string;
  folder: string;
  title: string;
  tags: string[];
  isFavorite: boolean;
  blocks: NoteBlock[];
  splitSource: SplitSource | null;
  updatedAt: string;
}

export interface Subject {
  id: string;
  name: string;
  color: string;
  icon: 'cpu' | 'heart' | 'book' | 'flask' | 'globe';
  examDate: string;
  examTitle: string;
  syllabus: string;
}

export interface Flashcard {
  id: string;
  subjectId: string;
  noteId: string;
  cardType: 'basic' | 'cloze';
  front: string;
  back: string;
  subtopic: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  nextReviewAt: string;
}

export type QuizQuestionType = 'mcq' | 'true-false' | 'fill-blank' | 'assertion-reason';

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  subtopic: string;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

export interface QuizAttempt {
  id: string;
  subjectId: string;
  noteId: string;
  scorePercent: number;
  totalQuestions: number;
  missedSubtopics: string[];
  createdAt: string;
}

export interface StudyLog {
  id: string;
  subjectId: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  xpEarned: number;
  activityType: 'pomodoro' | 'quiz' | 'flashcards' | 'feynman' | 'exam' | 'notes';
}

export interface UserProfile {
  uid?: string;
  email?: string;
  displayName: string;
  streakDays: number;
  xp: number;
  theme: 'light' | 'dark';
  lastStudyDate: string;
}

export interface WorkspaceSnapshot {
  profile: UserProfile;
  subjects: Subject[];
  notes: Note[];
  flashcards: Flashcard[];
  quizAttempts: QuizAttempt[];
  studyLogs: StudyLog[];
}

export type CenterViewMode =
  | 'editor'
  | 'problem-solver'
  | 'research'
  | 'weak-spots'
  | 'cheat-sheet'
  | 'feynman'
  | 'exam-simulator'
  | 'vault'
  | 'rubric-checker'
  | 'analytics';

export type StudioTabId =
  | 'chat'
  | 'summary'
  | 'quiz'
  | 'flashcards'
  | 'mindmap'
  | 'audio';

export type GroundingScope = 'note' | 'folder' | 'subject';

export type SummaryMode = 'tldr' | 'cornell' | 'eli5' | 'definitions' | 'cram';

export interface ConceptNode {
  id: string;
  label: string;
  group: 'core' | 'mechanism' | 'formula' | 'application';
  keyword: string;
  summary: string;
}

export interface ConceptEdge {
  source: string;
  target: string;
  relation: string;
}

export interface ConceptGraphData {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

export interface GroundedWebSource {
  title: string;
  url: string;
  domain: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  socraticMode?: boolean;
  usedWebSearch?: boolean;
  sources?: GroundedWebSource[];
}

export interface ResearchResult {
  answerMarkdown: string;
  sources: GroundedWebSource[];
  searchQueries: string[];
}

export interface TrashedNoteEntry {
  note: Note;
  flashcards: Flashcard[];
  deletedAt: string;
}

export interface FeynmanFeedback {
  reply: string;
  probingQuestion: string;
  gaps: string[];
  strengths: string[];
  clarityScore: number;
}

export interface ExamQuestion {
  id: string;
  kind: 'mcq' | 'short' | 'essay';
  points: number;
  subtopic: string;
  prompt: string;
  options?: string[];
  correctAnswer?: string;
  rubricCriteria: string[];
}

export interface MockExam {
  title: string;
  durationMinutes: number;
  totalPoints: number;
  questions: ExamQuestion[];
}

export interface GradedQuestionItem {
  questionId: string;
  earnedPoints: number;
  maxPoints: number;
  verdict: string;
  missingCriteria: string[];
  upgradeToFullMarks: string;
}

export interface GradedExamResult {
  totalEarned: number;
  totalMax: number;
  percentage: number;
  overallSummary: string;
  missedSubtopics: string[];
  items: GradedQuestionItem[];
}

export interface RubricCheckResult {
  estimatedScore: number;
  maxScore: number;
  missingCriteria: string[];
  weakArguments: Array<{ excerpt: string; critique: string; revision: string }>;
  formattedCitations: string[];
  summaryFeedback: string;
}

export interface SolvedProblemStep {
  stepNumber: number;
  title: string;
  hint: string;
  explanation: string;
  mathLatex?: string;
}

export interface SolvedProblemResult {
  problemTitle: string;
  subjectArea: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  keyConcepts: string[];
  steps: SolvedProblemStep[];
  finalAnswer: string;
  commonMistakes: string[];
}

export interface StudyPlanTask {
  id: string;
  label: string;
  durationMinutes: number;
  activity: 'review' | 'practice' | 'flashcards' | 'mock' | 'rest';
}

export interface StudyPlanDay {
  dayNumber: number;
  dateLabel: string;
  focusTopic: string;
  goal: string;
  tasks: StudyPlanTask[];
}

export interface PersonalizedStudyPlan {
  planTitle: string;
  summary: string;
  dailyHours: number;
  days: StudyPlanDay[];
}

export interface CheatSheetResult {
  title: string;
  subtitle: string;
  keyFormulas: Array<{ name: string; latex: string; whenToUse: string }>;
  coreDefinitions: Array<{ term: string; definition: string }>;
  comparisons: Array<{ topic: string; takeaway: string }>;
  examTraps: string[];
  quickMemoryChecklist: string[];
}
