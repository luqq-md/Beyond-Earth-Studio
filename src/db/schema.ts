import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  uid: text('uid').primaryKey(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Student'),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').notNull().default('google'),
  streakDays: integer('streak_days').notNull().default(4),
  xp: integer('xp').notNull().default(420),
  theme: text('theme').notNull().default('light'),
  lastStudyDate: text('last_study_date').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userSessions = pgTable('user_sessions', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  userAgent: text('user_agent').notNull().default(''),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subjects = pgTable('subjects', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  color: text('color').notNull().default('#3F9E14'),
  icon: text('icon').notNull().default('book'),
  examDate: text('exam_date').notNull().default(''),
  examTitle: text('exam_title').notNull().default('Midterm Exam'),
  syllabus: text('syllabus').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notes = pgTable('notes', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  subjectId: text('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  folder: text('folder').notNull().default('Lectures'),
  title: text('title').notNull(),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  isFavorite: boolean('is_favorite').notNull().default(false),
  blocks: jsonb('blocks').$type<unknown[]>().notNull().default([]),
  splitSource: jsonb('split_source').$type<Record<string, unknown> | null>().default(null),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const flashcards = pgTable('flashcards', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  subjectId: text('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  noteId: text('note_id').notNull().default(''),
  cardType: text('card_type').notNull().default('basic'),
  front: text('front').notNull(),
  back: text('back').notNull(),
  subtopic: text('subtopic').notNull().default('Core Concept'),
  easeFactor: real('ease_factor').notNull().default(2.5),
  intervalDays: integer('interval_days').notNull().default(1),
  repetitions: integer('repetitions').notNull().default(0),
  lapses: integer('lapses').notNull().default(0),
  nextReviewAt: text('next_review_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const quizAttempts = pgTable('quiz_attempts', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  subjectId: text('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  noteId: text('note_id').notNull().default(''),
  scorePercent: integer('score_percent').notNull(),
  totalQuestions: integer('total_questions').notNull(),
  missedSubtopics: jsonb('missed_subtopics').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studyLogs = pgTable('study_logs', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  subjectId: text('subject_id').notNull().default(''),
  date: text('date').notNull(),
  minutes: integer('minutes').notNull().default(25),
  xpEarned: integer('xp_earned').notNull().default(30),
  activityType: text('activity_type').notNull().default('study'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(userSessions),
  subjects: many(subjects),
  notes: many(notes),
  flashcards: many(flashcards),
  quizAttempts: many(quizAttempts),
  studyLogs: many(studyLogs),
}));

export const userSessionsRelations = relations(userSessions, ({ one }) => ({
  owner: one(users, { fields: [userSessions.userUid], references: [users.uid] }),
}));

export const subjectsRelations = relations(subjects, ({ one, many }) => ({
  owner: one(users, { fields: [subjects.userUid], references: [users.uid] }),
  notes: many(notes),
  flashcards: many(flashcards),
  quizAttempts: many(quizAttempts),
}));

export const notesRelations = relations(notes, ({ one }) => ({
  owner: one(users, { fields: [notes.userUid], references: [users.uid] }),
  subject: one(subjects, { fields: [notes.subjectId], references: [subjects.id] }),
}));
