import { and, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  flashcards,
  notes,
  quizAttempts,
  studyLogs,
  subjects,
  users,
} from './schema.ts';
import { createSeedWorkspace } from '../data/seedWorkspace.ts';
import type {
  Flashcard,
  Note,
  NoteBlock,
  QuizAttempt,
  SplitSource,
  StudyLog,
  Subject,
  UserProfile,
  WorkspaceSnapshot,
} from '../types/workspace.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const res = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0] || 'Student',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return res[0];
  } catch (error) {
    console.error('Database query failed (getOrCreateUser):', error);
    throw new Error('Unable to synchronize user profile.', { cause: error });
  }
}

export async function loadUserWorkspace(
  uid: string,
  email: string,
  displayName?: string,
): Promise<WorkspaceSnapshot> {
  try {
    const userRow = await getOrCreateUser(uid, email, displayName);

    const existingSubjects = await db
      .select()
      .from(subjects)
      .where(eq(subjects.userUid, uid));

    // Automatically seed rich starter subjects on first login so the workspace is alive immediately
    if (existingSubjects.length === 0) {
      const seed = createSeedWorkspace();
      for (const s of seed.subjects) {
        await db
          .insert(subjects)
          .values({
            id: `${uid.slice(0, 8)}-${s.id}`,
            userUid: uid,
            name: s.name,
            color: s.color,
            icon: s.icon,
            examDate: s.examDate,
            examTitle: s.examTitle,
            syllabus: s.syllabus,
          })
          .onConflictDoNothing();
      }
      for (const n of seed.notes) {
        await db
          .insert(notes)
          .values({
            id: `${uid.slice(0, 8)}-${n.id}`,
            userUid: uid,
            subjectId: `${uid.slice(0, 8)}-${n.subjectId}`,
            folder: n.folder,
            title: n.title,
            tags: n.tags,
            isFavorite: n.isFavorite,
            blocks: n.blocks as unknown[],
            splitSource: n.splitSource as Record<string, unknown> | null,
          })
          .onConflictDoNothing();
      }
      for (const fc of seed.flashcards) {
        await db
          .insert(flashcards)
          .values({
            id: `${uid.slice(0, 8)}-${fc.id}`,
            userUid: uid,
            subjectId: `${uid.slice(0, 8)}-${fc.subjectId}`,
            noteId: `${uid.slice(0, 8)}-${fc.noteId}`,
            cardType: fc.cardType,
            front: fc.front,
            back: fc.back,
            subtopic: fc.subtopic,
            easeFactor: fc.easeFactor,
            intervalDays: fc.intervalDays,
            repetitions: fc.repetitions,
            lapses: fc.lapses,
            nextReviewAt: fc.nextReviewAt,
          })
          .onConflictDoNothing();
      }
      for (const qa of seed.quizAttempts) {
        await db
          .insert(quizAttempts)
          .values({
            id: `${uid.slice(0, 8)}-${qa.id}`,
            userUid: uid,
            subjectId: `${uid.slice(0, 8)}-${qa.subjectId}`,
            noteId: `${uid.slice(0, 8)}-${qa.noteId}`,
            scorePercent: qa.scorePercent,
            totalQuestions: qa.totalQuestions,
            missedSubtopics: qa.missedSubtopics,
          })
          .onConflictDoNothing();
      }
      for (const sl of seed.studyLogs) {
        await db
          .insert(studyLogs)
          .values({
            id: `${uid.slice(0, 8)}-${sl.id}`,
            userUid: uid,
            subjectId: `${uid.slice(0, 8)}-${sl.subjectId}`,
            date: sl.date,
            minutes: sl.minutes,
            xpEarned: sl.xpEarned,
            activityType: sl.activityType,
          })
          .onConflictDoNothing();
      }
    }

    const [subjRows, noteRows, cardRows, quizRows, logRows] = await Promise.all([
      db.select().from(subjects).where(eq(subjects.userUid, uid)),
      db.select().from(notes).where(eq(notes.userUid, uid)),
      db.select().from(flashcards).where(eq(flashcards.userUid, uid)),
      db.select().from(quizAttempts).where(eq(quizAttempts.userUid, uid)),
      db.select().from(studyLogs).where(eq(studyLogs.userUid, uid)),
    ]);

    return {
      profile: {
        uid: userRow.uid,
        email: userRow.email,
        displayName: userRow.displayName,
        streakDays: userRow.streakDays,
        xp: userRow.xp,
        theme: userRow.theme === 'dark' ? 'dark' : 'light',
        lastStudyDate: userRow.lastStudyDate,
      },
      subjects: subjRows.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color,
        icon: (s.icon as Subject['icon']) || 'book',
        examDate: s.examDate,
        examTitle: s.examTitle,
        syllabus: s.syllabus,
      })),
      notes: noteRows.map((n) => ({
        id: n.id,
        subjectId: n.subjectId,
        folder: n.folder,
        title: n.title,
        tags: Array.isArray(n.tags) ? n.tags : [],
        isFavorite: n.isFavorite,
        blocks: (Array.isArray(n.blocks) ? n.blocks : []) as NoteBlock[],
        splitSource: (n.splitSource as SplitSource | null) ?? null,
        updatedAt: n.updatedAt.toISOString(),
      })),
      flashcards: cardRows.map((c) => ({
        id: c.id,
        subjectId: c.subjectId,
        noteId: c.noteId,
        cardType: c.cardType === 'cloze' ? 'cloze' : 'basic',
        front: c.front,
        back: c.back,
        subtopic: c.subtopic,
        easeFactor: c.easeFactor,
        intervalDays: c.intervalDays,
        repetitions: c.repetitions,
        lapses: c.lapses,
        nextReviewAt: c.nextReviewAt,
      })),
      quizAttempts: quizRows.map((q) => ({
        id: q.id,
        subjectId: q.subjectId,
        noteId: q.noteId,
        scorePercent: q.scorePercent,
        totalQuestions: q.totalQuestions,
        missedSubtopics: Array.isArray(q.missedSubtopics) ? q.missedSubtopics : [],
        createdAt: q.createdAt.toISOString(),
      })),
      studyLogs: logRows.map((l) => ({
        id: l.id,
        subjectId: l.subjectId,
        date: l.date,
        minutes: l.minutes,
        xpEarned: l.xpEarned,
        activityType: (l.activityType as StudyLog['activityType']) || 'notes',
      })),
    };
  } catch (error) {
    console.error('Database query failed (loadUserWorkspace):', error);
    throw new Error('Failed to load workspace data. Please try again.', { cause: error });
  }
}

export async function upsertSubject(uid: string, subject: Subject) {
  try {
    await db
      .insert(subjects)
      .values({
        id: subject.id,
        userUid: uid,
        name: subject.name,
        color: subject.color,
        icon: subject.icon,
        examDate: subject.examDate,
        examTitle: subject.examTitle,
        syllabus: subject.syllabus,
      })
      .onConflictDoUpdate({
        target: subjects.id,
        set: {
          name: subject.name,
          color: subject.color,
          icon: subject.icon,
          examDate: subject.examDate,
          examTitle: subject.examTitle,
          syllabus: subject.syllabus,
        },
        setWhere: eq(subjects.userUid, uid),
      });
  } catch (error) {
    console.error('Database query failed (upsertSubject):', error);
    throw new Error('Failed to save subject.', { cause: error });
  }
}

export async function upsertNote(uid: string, note: Note) {
  try {
    await db
      .insert(notes)
      .values({
        id: note.id,
        userUid: uid,
        subjectId: note.subjectId,
        folder: note.folder,
        title: note.title,
        tags: note.tags,
        isFavorite: note.isFavorite,
        blocks: note.blocks as unknown[],
        splitSource: note.splitSource as Record<string, unknown> | null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: notes.id,
        set: {
          subjectId: note.subjectId,
          folder: note.folder,
          title: note.title,
          tags: note.tags,
          isFavorite: note.isFavorite,
          blocks: note.blocks as unknown[],
          splitSource: note.splitSource as Record<string, unknown> | null,
          updatedAt: new Date(),
        },
        setWhere: eq(notes.userUid, uid),
      });
  } catch (error) {
    console.error('Database query failed (upsertNote):', error);
    throw new Error('Failed to save note.', { cause: error });
  }
}

export async function removeNote(uid: string, noteId: string) {
  try {
    await db
      .delete(flashcards)
      .where(and(eq(flashcards.noteId, noteId), eq(flashcards.userUid, uid)));
    await db.delete(notes).where(and(eq(notes.id, noteId), eq(notes.userUid, uid)));
  } catch (error) {
    console.error('Database query failed (removeNote):', error);
    throw new Error('Failed to delete note.', { cause: error });
  }
}

export async function removeSubject(uid: string, subjectId: string) {
  try {
    await db
      .delete(flashcards)
      .where(and(eq(flashcards.subjectId, subjectId), eq(flashcards.userUid, uid)));
    await db
      .delete(quizAttempts)
      .where(and(eq(quizAttempts.subjectId, subjectId), eq(quizAttempts.userUid, uid)));
    await db
      .delete(studyLogs)
      .where(and(eq(studyLogs.subjectId, subjectId), eq(studyLogs.userUid, uid)));
    await db.delete(notes).where(and(eq(notes.subjectId, subjectId), eq(notes.userUid, uid)));
    await db
      .delete(subjects)
      .where(and(eq(subjects.id, subjectId), eq(subjects.userUid, uid)));
  } catch (error) {
    console.error('Database query failed (removeSubject):', error);
    throw new Error('Failed to delete subject.', { cause: error });
  }
}

export async function upsertFlashcards(uid: string, cards: Flashcard[]) {
  try {
    for (const c of cards) {
      await db
        .insert(flashcards)
        .values({
          id: c.id,
          userUid: uid,
          subjectId: c.subjectId,
          noteId: c.noteId,
          cardType: c.cardType,
          front: c.front,
          back: c.back,
          subtopic: c.subtopic,
          easeFactor: c.easeFactor,
          intervalDays: c.intervalDays,
          repetitions: c.repetitions,
          lapses: c.lapses,
          nextReviewAt: c.nextReviewAt,
        })
        .onConflictDoUpdate({
          target: flashcards.id,
          set: {
            front: c.front,
            back: c.back,
            subtopic: c.subtopic,
            easeFactor: c.easeFactor,
            intervalDays: c.intervalDays,
            repetitions: c.repetitions,
            lapses: c.lapses,
            nextReviewAt: c.nextReviewAt,
          },
          setWhere: eq(flashcards.userUid, uid),
        });
    }
  } catch (error) {
    console.error('Database query failed (upsertFlashcards):', error);
    throw new Error('Failed to save flashcards.', { cause: error });
  }
}

export async function insertQuizAttempt(uid: string, attempt: QuizAttempt) {
  try {
    await db
      .insert(quizAttempts)
      .values({
        id: attempt.id,
        userUid: uid,
        subjectId: attempt.subjectId,
        noteId: attempt.noteId,
        scorePercent: attempt.scorePercent,
        totalQuestions: attempt.totalQuestions,
        missedSubtopics: attempt.missedSubtopics,
      })
      .onConflictDoNothing();
  } catch (error) {
    console.error('Database query failed (insertQuizAttempt):', error);
    throw new Error('Failed to save quiz attempt.', { cause: error });
  }
}

export async function insertStudyLog(uid: string, log: StudyLog) {
  try {
    await db
      .insert(studyLogs)
      .values({
        id: log.id,
        userUid: uid,
        subjectId: log.subjectId,
        date: log.date,
        minutes: log.minutes,
        xpEarned: log.xpEarned,
        activityType: log.activityType,
      })
      .onConflictDoNothing();
  } catch (error) {
    console.error('Database query failed (insertStudyLog):', error);
    throw new Error('Failed to save study session.', { cause: error });
  }
}

export async function updateUserStats(uid: string, profile: Partial<UserProfile>) {
  try {
    const patch: Record<string, unknown> = {};
    if (typeof profile.streakDays === 'number' && Number.isFinite(profile.streakDays)) {
      patch.streakDays = Math.max(0, Math.round(profile.streakDays));
    }
    if (typeof profile.xp === 'number' && Number.isFinite(profile.xp)) {
      patch.xp = Math.max(0, Math.round(profile.xp));
    }
    if (profile.theme === 'light' || profile.theme === 'dark') {
      patch.theme = profile.theme;
    }
    if (typeof profile.lastStudyDate === 'string' && profile.lastStudyDate.trim()) {
      patch.lastStudyDate = profile.lastStudyDate.trim();
    }
    if (Object.keys(patch).length === 0) return;

    await db.update(users).set(patch).where(eq(users.uid, uid));
  } catch (error) {
    console.error('Database query failed (updateUserStats):', error);
    throw new Error('Failed to update profile progress.', { cause: error });
  }
}
