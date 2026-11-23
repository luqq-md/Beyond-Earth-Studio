import { createSeedWorkspace } from '../data/seedWorkspace';
import type {
  Flashcard,
  GroundingScope,
  Note,
  QuizAttempt,
  StudyLog,
  Subject,
  UserProfile,
  WorkspaceSnapshot,
} from '../types/workspace';

const LOCAL_KEY = 'beyond_earth_study_workspace_v1';

/**
 * Strips messy stacked "(Copy) (Copy) (Copy)" suffixes into a clean base title.
 */
export function stripCopySuffix(title: string): string {
  return (title || 'Untitled Note')
    .replace(/(?:\s*\(Copy(?:\s+\d+)?\))+$/i, '')
    .trim() || 'Untitled Note';
}

/**
 * Generates a clean, unique duplicate title like "Notes (Copy)" or "Notes (Copy 2)"
 * and never stacks "(Copy) (Copy)".
 */
export function getSmartDuplicateTitle(sourceTitle: string, existingNotes: Note[]): string {
  const base = stripCopySuffix(sourceTitle);
  const existingTitles = new Set(existingNotes.map((n) => n.title.trim().toLowerCase()));
  const firstCandidate = `${base} (Copy)`;
  if (!existingTitles.has(firstCandidate.toLowerCase())) {
    return firstCandidate;
  }
  let counter = 2;
  while (existingTitles.has(`${base} (Copy ${counter})`.toLowerCase())) {
    counter += 1;
  }
  return `${base} (Copy ${counter})`;
}

/**
 * Repairs any legacy notes in localStorage that accumulated stacked "(Copy) (Copy)" titles.
 */
function repairStackedCopyTitles(notes: Note[]): Note[] {
  const stackedPattern = /\(Copy(?:\s+\d+)?\)\s+\(Copy/i;
  if (!notes.some((n) => stackedPattern.test(n.title))) {
    return notes;
  }
  const used = new Set<string>();
  return notes.map((n) => {
    if (!stackedPattern.test(n.title)) {
      used.add(n.title.trim().toLowerCase());
      return n;
    }
    const base = stripCopySuffix(n.title);
    let candidate = base;
    let counter = 2;
    while (used.has(candidate.toLowerCase())) {
      candidate = `${base} (Copy ${counter})`;
      counter += 1;
    }
    used.add(candidate.toLowerCase());
    return { ...n, title: candidate };
  });
}

export function loadLocalWorkspace(): WorkspaceSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) {
      const seed = createSeedWorkspace();
      localStorage.setItem(LOCAL_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as WorkspaceSnapshot;
    if (!parsed.subjects?.length) {
      return createSeedWorkspace();
    }
    const repairedNotes = repairStackedCopyTitles(Array.isArray(parsed.notes) ? parsed.notes : []);
    if (repairedNotes !== parsed.notes) {
      const cleaned = { ...parsed, notes: repairedNotes };
      localStorage.setItem(LOCAL_KEY, JSON.stringify(cleaned));
      return cleaned;
    }
    return parsed;
  } catch {
    return createSeedWorkspace();
  }
}

export function saveLocalWorkspace(snapshot: WorkspaceSnapshot): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

async function authedFetch(
  url: string,
  token: string,
  options: RequestInit = {},
): Promise<Response> {
  return fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
}

async function assertCloudOk(res: Response, fallbackMsg: string): Promise<void> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error || fallbackMsg);
  }
}

export const cloudWorkspaceApi = {
  async load(token: string): Promise<WorkspaceSnapshot> {
    const res = await authedFetch('/api/workspace', token);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not sync workspace from Cloud SQL.');
    }
    return (await res.json()) as WorkspaceSnapshot;
  },

  async saveSubject(token: string, subject: Subject) {
    const res = await authedFetch('/api/workspace/subjects', token, {
      method: 'PUT',
      body: JSON.stringify(subject),
    });
    await assertCloudOk(res, 'Failed to save subject to cloud.');
  },

  async deleteSubject(token: string, subjectId: string) {
    const res = await authedFetch(`/api/workspace/subjects/${encodeURIComponent(subjectId)}`, token, {
      method: 'DELETE',
    });
    await assertCloudOk(res, 'Failed to delete subject in cloud.');
  },

  async saveNote(token: string, note: Note) {
    const res = await authedFetch('/api/workspace/notes', token, {
      method: 'PUT',
      body: JSON.stringify(note),
    });
    await assertCloudOk(res, 'Failed to save note to cloud.');
  },

  async deleteNote(token: string, noteId: string) {
    const res = await authedFetch(`/api/workspace/notes/${encodeURIComponent(noteId)}`, token, {
      method: 'DELETE',
    });
    await assertCloudOk(res, 'Failed to delete note in cloud.');
  },

  async saveFlashcards(token: string, cards: Flashcard[]) {
    const res = await authedFetch('/api/workspace/flashcards', token, {
      method: 'PUT',
      body: JSON.stringify({ cards }),
    });
    await assertCloudOk(res, 'Failed to save flashcards to cloud.');
  },

  async recordQuizAttempt(token: string, attempt: QuizAttempt) {
    const res = await authedFetch('/api/workspace/quiz-attempts', token, {
      method: 'POST',
      body: JSON.stringify(attempt),
    });
    await assertCloudOk(res, 'Failed to save quiz attempt.');
  },

  async recordStudyLog(token: string, log: StudyLog) {
    const res = await authedFetch('/api/workspace/study-logs', token, {
      method: 'POST',
      body: JSON.stringify(log),
    });
    await assertCloudOk(res, 'Failed to save study session.');
  },

  async updateProfile(token: string, profile: Partial<UserProfile>) {
    const res = await authedFetch('/api/workspace/profile', token, {
      method: 'PATCH',
      body: JSON.stringify(profile),
    });
    await assertCloudOk(res, 'Failed to update profile progress.');
  },
};

/**
 * SuperMemo-2 (SM-2) spaced-repetition scheduler.
 * rating: 'again' (1) | 'hard' (3) | 'good' (4) | 'easy' (5)
 */
export function scheduleSM2(
  card: Flashcard,
  rating: 'again' | 'hard' | 'good' | 'easy',
): Flashcard {
  const qualityMap = { again: 1, hard: 3, good: 4, easy: 5 };
  const q = qualityMap[rating];

  let easeFactor = card.easeFactor;
  let repetitions = card.repetitions;
  let intervalDays = card.intervalDays;
  let lapses = card.lapses;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
    lapses += 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    if (rating === 'hard') intervalDays = Math.max(1, Math.round(intervalDays * 0.8));
    if (rating === 'easy') intervalDays = Math.round(intervalDays * 1.3);
    repetitions += 1;
  }

  easeFactor = Math.max(1.3, easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));

  const next = new Date();
  next.setDate(next.getDate() + intervalDays);

  return {
    ...card,
    easeFactor: Number(easeFactor.toFixed(2)),
    intervalDays,
    repetitions,
    lapses,
    nextReviewAt: next.toISOString().slice(0, 10),
  };
}

/**
 * Serializes note(s) into grounded plain text based on selected AI scope.
 */
export function buildGroundedContext(
  scope: GroundingScope,
  activeNote: Note | null,
  allNotes: Note[],
): string {
  if (!activeNote) return '';
  let targetNotes: Note[] = [activeNote];
  if (scope === 'folder') {
    targetNotes = allNotes.filter(
      (n) => n.subjectId === activeNote.subjectId && n.folder === activeNote.folder,
    );
  } else if (scope === 'subject') {
    targetNotes = allNotes.filter((n) => n.subjectId === activeNote.subjectId);
  }

  return targetNotes
    .map((n) => {
      const body = n.blocks
        .map((b) => {
          if (b.type === 'table' && b.rows) {
            return `${b.content}\n${b.rows.map((r) => r.join(' | ')).join('\n')}`;
          }
          if (b.type === 'latex') return `Formula: $$${b.content}$$`;
          if (b.type === 'code') return `Code (${b.language || 'code'}):\n${b.content}`;
          return b.content;
        })
        .join('\n');
      return `=== NOTE: ${n.title} [Folder: ${n.folder}] ===\n${body}`;
    })
    .join('\n\n');
}

export function exportNoteToMarkdown(note: Note): string {
  const lines: string[] = [`# ${note.title}`, ''];
  if (note.tags.length > 0) {
    lines.push(`Tags: ${note.tags.map((t) => `#${t}`).join(' ')}`, '');
  }
  for (const b of note.blocks) {
    if (b.type === 'heading') lines.push(`## ${b.content}`, '');
    else if (b.type === 'paragraph') lines.push(b.content, '');
    else if (b.type === 'checklist') lines.push(`- [${b.checked ? 'x' : ' '}] ${b.content}`);
    else if (b.type === 'callout') lines.push(`> **${b.calloutTone === 'exam' ? 'EXAM PRIORITY' : 'NOTE'}:** ${b.content}`, '');
    else if (b.type === 'latex') lines.push(`$$\n${b.content}\n$$`, '');
    else if (b.type === 'code') lines.push(`\`\`\`${b.language || ''}\n${b.content}\n\`\`\``, '');
    else if (b.type === 'anchor') lines.push(`- [${b.anchorLabel || b.content}] (${b.anchorKind}: ${b.anchorValue})`);
    else if (b.type === 'table' && b.rows?.length) {
      const [header, ...rest] = b.rows;
      lines.push(`| ${header.join(' | ')} |`);
      lines.push(`| ${header.map(() => '---').join(' | ')} |`);
      rest.forEach((row) => lines.push(`| ${row.join(' | ')} |`));
      lines.push('');
    }
  }
  return lines.join('\n');
}

export function exportFlashcardsToAnkiCsv(cards: Flashcard[]): string {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = cards.map((c) => `${esc(c.front)},${esc(c.back)},${esc(c.subtopic)}`);
  return ['"Front","Back","Tag"', ...rows].join('\n');
}

export interface SharedStudyBundle {
  version: 1;
  sharedAt: string;
  note: Note;
  flashcards: Flashcard[];
}

export function encodeSharedBundle(note: Note, flashcards: Flashcard[]): string {
  const payload: SharedStudyBundle = {
    version: 1,
    sharedAt: new Date().toISOString(),
    note,
    flashcards,
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSharedBundle(encoded: string): SharedStudyBundle | null {
  try {
    const trimmed = encoded.trim();
    if (!trimmed) return null;
    const base64 = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SharedStudyBundle>;
    if (!parsed || typeof parsed !== 'object' || !parsed.note || !Array.isArray(parsed.note.blocks)) {
      return null;
    }
    return {
      version: 1,
      sharedAt: typeof parsed.sharedAt === 'string' ? parsed.sharedAt : new Date().toISOString(),
      note: parsed.note,
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
    };
  } catch {
    return null;
  }
}

export interface VaultItem {
  id: string;
  kind: 'formula' | 'definition' | 'code' | 'date';
  title: string;
  content: string;
  noteTitle: string;
  noteId: string;
}

/**
 * Automatically scrapes formulas, code snippets, key definitions, and historical/exam dates
 * across every note in the selected subject folder for the Cheat-Sheet Vault.
 */
export function extractVaultItems(notes: Note[]): VaultItem[] {
  const items: VaultItem[] = [];
  const dateRegex = /\b(1[6-9]\d{2}|20\d{2})\b/;

  for (const note of notes) {
    for (const block of note.blocks) {
      if (block.type === 'latex' && block.content.trim()) {
        items.push({
          id: `${note.id}-${block.id}-fx`,
          kind: 'formula',
          title: 'Equation / Formula',
          content: block.content.trim(),
          noteTitle: note.title,
          noteId: note.id,
        });
      } else if (block.type === 'code' && block.content.trim()) {
        items.push({
          id: `${note.id}-${block.id}-code`,
          kind: 'code',
          title: `Snippet (${block.language || 'code'})`,
          content: block.content.trim(),
          noteTitle: note.title,
          noteId: note.id,
        });
      } else if (
        (block.type === 'callout' || block.type === 'paragraph') &&
        /definition|invariant|effect|principle|law|theorem/i.test(block.content)
      ) {
        items.push({
          id: `${note.id}-${block.id}-def`,
          kind: 'definition',
          title: block.calloutTone === 'exam' ? 'Exam Priority Rule' : 'Key Definition',
          content: block.content.trim(),
          noteTitle: note.title,
          noteId: note.id,
        });
      }

      if (dateRegex.test(block.content) && block.type !== 'code') {
        const match = block.content.match(dateRegex);
        items.push({
          id: `${note.id}-${block.id}-date`,
          kind: 'date',
          title: `Key Date (${match?.[1] || ''})`,
          content: block.content.trim(),
          noteTitle: note.title,
          noteId: note.id,
        });
      }
    }
  }
  return items;
}

export interface WeakTopicMetric {
  subtopic: string;
  subjectId: string;
  weaknessScore: number; // 0-100 higher = needs urgent revision
  missedInQuizzes: number;
  cardLapses: number;
}

export function computeWeakSpots(
  subjectId: string | null,
  flashcards: Flashcard[],
  quizAttempts: QuizAttempt[],
): WeakTopicMetric[] {
  const map = new Map<string, WeakTopicMetric>();

  const ensure = (subtopic: string, sid: string) => {
    const key = `${sid}::${subtopic.toLowerCase()}`;
    let entry = map.get(key);
    if (!entry) {
      entry = {
        subtopic,
        subjectId: sid,
        weaknessScore: 0,
        missedInQuizzes: 0,
        cardLapses: 0,
      };
      map.set(key, entry);
    }
    return entry;
  };

  for (const qa of quizAttempts) {
    if (subjectId && qa.subjectId !== subjectId) continue;
    for (const st of qa.missedSubtopics) {
      const entry = ensure(st, qa.subjectId);
      entry.missedInQuizzes += 1;
      entry.weaknessScore = Math.min(100, entry.weaknessScore + 34);
    }
  }

  for (const fc of flashcards) {
    if (subjectId && fc.subjectId !== subjectId) continue;
    if (fc.lapses > 0 || fc.easeFactor < 2.2) {
      const entry = ensure(fc.subtopic, fc.subjectId);
      entry.cardLapses += fc.lapses;
      entry.weaknessScore = Math.min(100, entry.weaknessScore + fc.lapses * 22 + (fc.easeFactor < 2.2 ? 18 : 0));
    }
  }

  return Array.from(map.values()).sort((a, b) => b.weaknessScore - a.weaknessScore);
}

export interface RevisionDayPlan {
  dayIndex: number;
  date: string;
  focusTopic: string;
  priority: 'Urgent Weak Spot' | 'Active Recall' | 'Timed Simulation';
  tasks: string[];
}

export function buildAdaptiveExamSchedule(
  subject: Subject,
  weakSpots: WeakTopicMetric[],
  subjectNotes: Note[],
): RevisionDayPlan[] {
  const today = new Date();
  const exam = subject.examDate ? new Date(`${subject.examDate}T00:00:00`) : new Date(Date.now() + 86400000 * 10);
  const diffDays = Math.max(3, Math.min(14, Math.ceil((exam.getTime() - today.getTime()) / 86400000)));

  const topicQueue = [
    ...weakSpots.map((w) => ({ topic: w.subtopic, urgent: true })),
    ...subjectNotes.map((n) => ({ topic: n.title, urgent: false })),
  ];
  if (topicQueue.length === 0) {
    topicQueue.push({ topic: subject.name, urgent: false });
  }

  const schedule: RevisionDayPlan[] = [];
  for (let i = 0; i < diffDays; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const dateStr = d.toISOString().slice(0, 10);

    if (i === diffDays - 1) {
      schedule.push({
        dayIndex: i + 1,
        date: dateStr,
        focusTopic: 'Final Cram Sheet & Rest',
        priority: 'Timed Simulation',
        tasks: [
          'Review One-Page Cram Sheet & Formula Vault (25m)',
          'Complete 10-card due SM-2 review only',
          'Early sleep for memory consolidation',
        ],
      });
    } else if (i === diffDays - 2) {
      schedule.push({
        dayIndex: i + 1,
        date: dateStr,
        focusTopic: `${subject.examTitle} Full Mock`,
        priority: 'Timed Simulation',
        tasks: [
          'Run timed Full Exam Simulator under exam conditions',
          'Apply AI Rubric Grader upgrades on lowest-scoring essay',
        ],
      });
    } else {
      const pick = topicQueue[i % topicQueue.length];
      schedule.push({
        dayIndex: i + 1,
        date: dateStr,
        focusTopic: pick.topic,
        priority: pick.urgent ? 'Urgent Weak Spot' : 'Active Recall',
        tasks: pick.urgent
          ? [
              `Feynman Mode: teach "${pick.topic}" until Clarity >= 85%`,
              'Drill missed MCQs in Retry Wrong Answers mode',
              'Clear due SM-2 flashcards for this subtopic',
            ]
          : [
              `Generate Cornell Notes + Concept Map for "${pick.topic}"`,
              'Complete a 5-question mixed-format quiz (medium/hard)',
            ],
      });
    }
  }
  return schedule;
}
