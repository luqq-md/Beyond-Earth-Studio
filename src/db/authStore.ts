import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { and, eq, gt, sql } from 'drizzle-orm';
import { createSeedWorkspace } from '../data/seedWorkspace.ts';
import type {
  Note,
  QuizAttempt,
  StudyLog,
  Subject,
  UserProfile,
  WorkspaceSnapshot,
} from '../types/workspace.ts';
import {
  normalizeEmail,
  SESSION_TTL_MS,
  type AuthProviderKind,
  type PublicAuthUser,
} from '../server/authHelpers.ts';
import { db } from './index.ts';
import {
  insertQuizAttempt as pgInsertQuizAttempt,
  insertStudyLog as pgInsertStudyLog,
  loadUserWorkspace as pgLoadUserWorkspace,
  removeNote as pgRemoveNote,
  removeSubject as pgRemoveSubject,
  updateUserStats as pgUpdateUserStats,
  upsertNote as pgUpsertNote,
  upsertSubject as pgUpsertSubject,
} from './repository.ts';
import { users as pgUsers, userSessions as pgUserSessions } from './schema.ts';

export interface StoredUserRecord extends PublicAuthUser {
  passwordHash: string | null;
}

function hasPostgresConfigured(): boolean {
  return Boolean(process.env.SQL_HOST && process.env.SQL_DB_NAME && process.env.SQL_USER);
}

let sqliteInstance: DatabaseSync | null = null;

function getSqliteDb(): DatabaseSync {
  if (sqliteInstance) return sqliteInstance;
  const dataDir = path.resolve(process.cwd(), '.data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'beyond-earth-study.db');
  const conn = new DatabaseSync(dbPath);
  conn.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      uid TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name TEXT NOT NULL DEFAULT 'Student',
      password_hash TEXT,
      auth_provider TEXT NOT NULL DEFAULT 'password',
      streak_days INTEGER NOT NULL DEFAULT 4,
      xp INTEGER NOT NULL DEFAULT 420,
      theme TEXT NOT NULL DEFAULT 'light',
      last_study_date TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY,
      user_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      user_agent TEXT NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_user_sessions_user_uid ON user_sessions(user_uid);
    CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);

    CREATE TABLE IF NOT EXISTS user_workspaces (
      user_uid TEXT PRIMARY KEY REFERENCES users(uid) ON DELETE CASCADE,
      snapshot_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  sqliteInstance = conn;
  return conn;
}

function toProviderKind(val: unknown): AuthProviderKind {
  if (val === 'password' || val === 'google' || val === 'both') return val;
  return 'password';
}

function toPublicUser(row: {
  uid: string;
  email: string;
  displayName: string;
  authProvider: unknown;
  createdAt?: string | Date;
}): PublicAuthUser {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    authProvider: toProviderKind(row.authProvider),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : typeof row.createdAt === 'string'
          ? row.createdAt
          : undefined,
  };
}

export class AuthStoreError extends Error {
  code: 'EMAIL_EXISTS' | 'USER_NOT_FOUND';
  constructor(code: 'EMAIL_EXISTS' | 'USER_NOT_FOUND', message: string) {
    super(message);
    this.code = code;
  }
}

export async function findStoredUserByEmail(rawEmail: string): Promise<StoredUserRecord | null> {
  const email = normalizeEmail(rawEmail);
  if (!email) return null;

  if (hasPostgresConfigured()) {
    const rows = await db
      .select()
      .from(pgUsers)
      .where(eq(sql`lower(${pgUsers.email})`, email))
      .limit(1);
    const r = rows[0];
    if (!r) return null;
    return {
      ...toPublicUser({
        uid: r.uid,
        email: r.email,
        displayName: r.displayName,
        authProvider: r.authProvider,
        createdAt: r.createdAt,
      }),
      passwordHash: r.passwordHash ?? null,
    };
  }

  const conn = getSqliteDb();
  const row = conn
    .prepare(
      `SELECT uid, email, display_name, password_hash, auth_provider, created_at
       FROM users WHERE lower(email) = ? LIMIT 1`,
    )
    .get(email) as
    | {
        uid: string;
        email: string;
        display_name: string;
        password_hash: string | null;
        auth_provider: string;
        created_at: string;
      }
    | undefined;
  if (!row) return null;
  return {
    ...toPublicUser({
      uid: row.uid,
      email: row.email,
      displayName: row.display_name,
      authProvider: row.auth_provider,
      createdAt: row.created_at,
    }),
    passwordHash: row.password_hash ?? null,
  };
}

export async function findStoredUserByUid(uid: string): Promise<StoredUserRecord | null> {
  if (!uid) return null;

  if (hasPostgresConfigured()) {
    const rows = await db.select().from(pgUsers).where(eq(pgUsers.uid, uid)).limit(1);
    const r = rows[0];
    if (!r) return null;
    return {
      ...toPublicUser({
        uid: r.uid,
        email: r.email,
        displayName: r.displayName,
        authProvider: r.authProvider,
        createdAt: r.createdAt,
      }),
      passwordHash: r.passwordHash ?? null,
    };
  }

  const conn = getSqliteDb();
  const row = conn
    .prepare(
      `SELECT uid, email, display_name, password_hash, auth_provider, created_at
       FROM users WHERE uid = ? LIMIT 1`,
    )
    .get(uid) as
    | {
        uid: string;
        email: string;
        display_name: string;
        password_hash: string | null;
        auth_provider: string;
        created_at: string;
      }
    | undefined;
  if (!row) return null;
  return {
    ...toPublicUser({
      uid: row.uid,
      email: row.email,
      displayName: row.display_name,
      authProvider: row.auth_provider,
      createdAt: row.created_at,
    }),
    passwordHash: row.password_hash ?? null,
  };
}

export async function createPasswordUser(params: {
  displayName: string;
  email: string;
  passwordHash: string;
}): Promise<PublicAuthUser> {
  const email = normalizeEmail(params.email);
  const existing = await findStoredUserByEmail(email);

  if (existing && existing.passwordHash) {
    throw new AuthStoreError(
      'EMAIL_EXISTS',
      'An account with this email already exists. Please log in instead.',
    );
  }

  const nowIso = new Date().toISOString();

  if (hasPostgresConfigured()) {
    if (existing) {
      const updated = await db
        .update(pgUsers)
        .set({
          displayName: params.displayName,
          passwordHash: params.passwordHash,
          authProvider: 'both',
          updatedAt: new Date(),
        })
        .where(eq(pgUsers.uid, existing.uid))
        .returning();
      const row = updated[0];
      return toPublicUser({
        uid: row.uid,
        email: row.email,
        displayName: row.displayName,
        authProvider: row.authProvider,
        createdAt: row.createdAt,
      });
    }

    const uid = `usr_${crypto.randomUUID()}`;
    const inserted = await db
      .insert(pgUsers)
      .values({
        uid,
        email,
        displayName: params.displayName,
        passwordHash: params.passwordHash,
        authProvider: 'password',
        theme: 'light',
      })
      .returning();
    const row = inserted[0];
    return toPublicUser({
      uid: row.uid,
      email: row.email,
      displayName: row.displayName,
      authProvider: row.authProvider,
      createdAt: row.createdAt,
    });
  }

  const conn = getSqliteDb();
  if (existing) {
    conn
      .prepare(
        `UPDATE users SET display_name = ?, password_hash = ?, auth_provider = 'both', updated_at = ?
         WHERE uid = ?`,
      )
      .run(params.displayName, params.passwordHash, nowIso, existing.uid);
    return toPublicUser({
      uid: existing.uid,
      email: existing.email,
      displayName: params.displayName,
      authProvider: 'both',
      createdAt: existing.createdAt,
    });
  }

  const uid = `usr_${crypto.randomUUID()}`;
  conn
    .prepare(
      `INSERT INTO users (uid, email, display_name, password_hash, auth_provider, streak_days, xp, theme, last_study_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'password', 1, 0, 'light', '', ?, ?)`,
    )
    .run(uid, email, params.displayName, params.passwordHash, nowIso, nowIso);

  return toPublicUser({
    uid,
    email,
    displayName: params.displayName,
    authProvider: 'password',
    createdAt: nowIso,
  });
}

export async function ensureGoogleUser(
  uid: string,
  rawEmail: string,
  displayName?: string,
): Promise<PublicAuthUser> {
  const email = normalizeEmail(rawEmail) || `${uid}@student.local`;
  const cleanName = (displayName || email.split('@')[0] || 'Student').trim().slice(0, 80);

  if (hasPostgresConfigured()) {
    const existing = await findStoredUserByUid(uid);
    if (existing) {
      return toPublicUser(existing);
    }
    const inserted = await db
      .insert(pgUsers)
      .values({
        uid,
        email,
        displayName: cleanName,
        authProvider: 'google',
        theme: 'light',
      })
      .onConflictDoUpdate({
        target: pgUsers.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();
    const r = inserted[0];
    return toPublicUser({
      uid: r.uid,
      email: r.email,
      displayName: r.displayName,
      authProvider: r.authProvider,
      createdAt: r.createdAt,
    });
  }

  const conn = getSqliteDb();
  const byUid = await findStoredUserByUid(uid);
  if (byUid) return toPublicUser(byUid);

  const byEmail = await findStoredUserByEmail(email);
  if (byEmail) {
    return toPublicUser(byEmail);
  }

  const nowIso = new Date().toISOString();
  conn
    .prepare(
      `INSERT INTO users (uid, email, display_name, password_hash, auth_provider, streak_days, xp, theme, last_study_date, created_at, updated_at)
       VALUES (?, ?, ?, NULL, 'google', 1, 0, 'light', '', ?, ?)`,
    )
    .run(uid, email, cleanName, nowIso, nowIso);

  return toPublicUser({
    uid,
    email,
    displayName: cleanName,
    authProvider: 'google',
    createdAt: nowIso,
  });
}

export async function createUserSession(
  userUid: string,
  tokenHash: string,
  userAgent = '',
): Promise<void> {
  const id = `ses_${crypto.randomUUID()}`;
  const now = Date.now();
  const expiresAtMs = now + SESSION_TTL_MS;
  const safeUa = userAgent.slice(0, 240);

  if (hasPostgresConfigured()) {
    await db.insert(pgUserSessions).values({
      id,
      userUid,
      tokenHash,
      userAgent: safeUa,
      expiresAt: new Date(expiresAtMs),
    });
    return;
  }

  const conn = getSqliteDb();
  // Prune expired sessions opportunistically
  conn.prepare(`DELETE FROM user_sessions WHERE expires_at <= ?`).run(now);
  conn
    .prepare(
      `INSERT INTO user_sessions (id, user_uid, token_hash, user_agent, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(id, userUid, tokenHash, safeUa, expiresAtMs, new Date(now).toISOString());
}

export async function resolveValidSession(tokenHash: string): Promise<PublicAuthUser | null> {
  if (!tokenHash) return null;
  const now = Date.now();

  if (hasPostgresConfigured()) {
    const rows = await db
      .select({
        uid: pgUsers.uid,
        email: pgUsers.email,
        displayName: pgUsers.displayName,
        authProvider: pgUsers.authProvider,
        createdAt: pgUsers.createdAt,
      })
      .from(pgUserSessions)
      .innerJoin(pgUsers, eq(pgUserSessions.userUid, pgUsers.uid))
      .where(and(eq(pgUserSessions.tokenHash, tokenHash), gt(pgUserSessions.expiresAt, new Date(now))))
      .limit(1);
    const r = rows[0];
    return r ? toPublicUser(r) : null;
  }

  const conn = getSqliteDb();
  const row = conn
    .prepare(
      `SELECT u.uid, u.email, u.display_name, u.auth_provider, u.created_at
       FROM user_sessions s
       INNER JOIN users u ON u.uid = s.user_uid
       WHERE s.token_hash = ? AND s.expires_at > ?
       LIMIT 1`,
    )
    .get(tokenHash, now) as
    | {
        uid: string;
        email: string;
        display_name: string;
        auth_provider: string;
        created_at: string;
      }
    | undefined;
  if (!row) return null;
  return toPublicUser({
    uid: row.uid,
    email: row.email,
    displayName: row.display_name,
    authProvider: row.auth_provider,
    createdAt: row.created_at,
  });
}

export async function revokeSessionByTokenHash(tokenHash: string): Promise<void> {
  if (!tokenHash) return;
  if (hasPostgresConfigured()) {
    await db.delete(pgUserSessions).where(eq(pgUserSessions.tokenHash, tokenHash));
    return;
  }
  const conn = getSqliteDb();
  conn.prepare(`DELETE FROM user_sessions WHERE token_hash = ?`).run(tokenHash);
}

export async function revokeOtherUserSessions(
  userUid: string,
  keepTokenHash?: string,
): Promise<void> {
  if (hasPostgresConfigured()) {
    if (keepTokenHash) {
      await db
        .delete(pgUserSessions)
        .where(
          and(
            eq(pgUserSessions.userUid, userUid),
            sql`${pgUserSessions.tokenHash} <> ${keepTokenHash}`,
          ),
        );
    } else {
      await db.delete(pgUserSessions).where(eq(pgUserSessions.userUid, userUid));
    }
    return;
  }
  const conn = getSqliteDb();
  if (keepTokenHash) {
    conn
      .prepare(`DELETE FROM user_sessions WHERE user_uid = ? AND token_hash <> ?`)
      .run(userUid, keepTokenHash);
  } else {
    conn.prepare(`DELETE FROM user_sessions WHERE user_uid = ?`).run(userUid);
  }
}

export async function updateUserAccountProfile(
  uid: string,
  patch: { displayName?: string },
): Promise<PublicAuthUser> {
  const existing = await findStoredUserByUid(uid);
  if (!existing) {
    throw new AuthStoreError('USER_NOT_FOUND', 'Account not found.');
  }
  const nextName = patch.displayName ?? existing.displayName;
  const nowIso = new Date().toISOString();

  if (hasPostgresConfigured()) {
    const rows = await db
      .update(pgUsers)
      .set({ displayName: nextName, updatedAt: new Date() })
      .where(eq(pgUsers.uid, uid))
      .returning();
    const r = rows[0];
    return toPublicUser({
      uid: r.uid,
      email: r.email,
      displayName: r.displayName,
      authProvider: r.authProvider,
      createdAt: r.createdAt,
    });
  }

  const conn = getSqliteDb();
  conn
    .prepare(`UPDATE users SET display_name = ?, updated_at = ? WHERE uid = ?`)
    .run(nextName, nowIso, uid);

  // Also sync displayName inside stored workspace snapshot if present
  const wsRow = conn
    .prepare(`SELECT snapshot_json FROM user_workspaces WHERE user_uid = ?`)
    .get(uid) as { snapshot_json: string } | undefined;
  if (wsRow) {
    try {
      const snap = JSON.parse(wsRow.snapshot_json) as WorkspaceSnapshot;
      snap.profile = { ...snap.profile, displayName: nextName };
      conn
        .prepare(`UPDATE user_workspaces SET snapshot_json = ?, updated_at = ? WHERE user_uid = ?`)
        .run(JSON.stringify(snap), nowIso, uid);
    } catch {
      // ignore malformed snapshot
    }
  }

  return toPublicUser({
    ...existing,
    displayName: nextName,
  });
}

export async function updateUserPasswordHash(
  uid: string,
  newPasswordHash: string,
): Promise<void> {
  const existing = await findStoredUserByUid(uid);
  if (!existing) {
    throw new AuthStoreError('USER_NOT_FOUND', 'Account not found.');
  }
  const nextProvider: AuthProviderKind = existing.authProvider === 'google' ? 'both' : existing.authProvider;
  const nowIso = new Date().toISOString();

  if (hasPostgresConfigured()) {
    await db
      .update(pgUsers)
      .set({ passwordHash: newPasswordHash, authProvider: nextProvider, updatedAt: new Date() })
      .where(eq(pgUsers.uid, uid));
    return;
  }

  const conn = getSqliteDb();
  conn
    .prepare(`UPDATE users SET password_hash = ?, auth_provider = ?, updated_at = ? WHERE uid = ?`)
    .run(newPasswordHash, nextProvider, nowIso, uid);
}

// ============================================================================
// PER-USER WORKSPACE PERSISTENCE (PostgreSQL when configured, SQLite otherwise)
// ============================================================================
function buildFreshUserWorkspace(user: PublicAuthUser): WorkspaceSnapshot {
  const seed = createSeedWorkspace();
  const prefix = user.uid.slice(0, 8);
  return {
    profile: {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      streakDays: seed.profile.streakDays,
      xp: seed.profile.xp,
      theme: 'light',
      lastStudyDate: seed.profile.lastStudyDate,
    },
    subjects: seed.subjects.map((s) => ({ ...s, id: `${prefix}-${s.id}` })),
    notes: seed.notes.map((n) => ({
      ...n,
      id: `${prefix}-${n.id}`,
      subjectId: `${prefix}-${n.subjectId}`,
    })),
    quizAttempts: seed.quizAttempts.map((qa) => ({
      ...qa,
      id: `${prefix}-${qa.id}`,
      subjectId: `${prefix}-${qa.subjectId}`,
      noteId: `${prefix}-${qa.noteId}`,
    })),
    studyLogs: seed.studyLogs.map((sl) => ({
      ...sl,
      id: `${prefix}-${sl.id}`,
      subjectId: `${prefix}-${sl.subjectId}`,
    })),
  };
}

function readSqliteWorkspace(user: PublicAuthUser): WorkspaceSnapshot {
  const conn = getSqliteDb();
  const row = conn
    .prepare(`SELECT snapshot_json FROM user_workspaces WHERE user_uid = ? LIMIT 1`)
    .get(user.uid) as { snapshot_json: string } | undefined;

  if (row) {
    try {
      const parsed = JSON.parse(row.snapshot_json) as Partial<WorkspaceSnapshot>;
      if (parsed && Array.isArray(parsed.subjects) && parsed.subjects.length > 0) {
        const rawLogs = Array.isArray(parsed.studyLogs) ? parsed.studyLogs : [];
        return {
          profile: {
            ...(parsed.profile || {
              streakDays: 1,
              xp: 0,
              theme: 'light' as const,
              lastStudyDate: new Date().toISOString().slice(0, 10),
            }),
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
          },
          subjects: parsed.subjects,
          notes: Array.isArray(parsed.notes) ? parsed.notes : [],
          quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
          studyLogs: rawLogs.map((l) => ({
            ...l,
            activityType:
              l.activityType === 'notes' ||
              l.activityType === 'quiz' ||
              l.activityType === 'feynman' ||
              l.activityType === 'exam' ||
              l.activityType === 'pomodoro'
                ? l.activityType
                : 'quiz',
          })),
        };
      }
    } catch {
      // fall through and re-seed cleanly
    }
  }

  const fresh = buildFreshUserWorkspace(user);
  conn
    .prepare(
      `INSERT INTO user_workspaces (user_uid, snapshot_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_uid) DO UPDATE SET snapshot_json = excluded.snapshot_json, updated_at = excluded.updated_at`,
    )
    .run(user.uid, JSON.stringify(fresh), new Date().toISOString());
  return fresh;
}

function writeSqliteWorkspace(uid: string, snapshot: WorkspaceSnapshot): void {
  const conn = getSqliteDb();
  conn
    .prepare(
      `INSERT INTO user_workspaces (user_uid, snapshot_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_uid) DO UPDATE SET snapshot_json = excluded.snapshot_json, updated_at = excluded.updated_at`,
    )
    .run(uid, JSON.stringify(snapshot), new Date().toISOString());
}

export async function loadWorkspaceSnapshotForUser(
  uid: string,
  email: string,
  displayName?: string,
): Promise<WorkspaceSnapshot> {
  if (hasPostgresConfigured()) {
    return pgLoadUserWorkspace(uid, email, displayName);
  }
  const user = await ensureGoogleUser(uid, email, displayName);
  return readSqliteWorkspace(user);
}

export async function saveSubjectForUser(uid: string, subject: Subject): Promise<void> {
  if (hasPostgresConfigured()) {
    return pgUpsertSubject(uid, subject);
  }
  const user = await findStoredUserByUid(uid);
  if (!user) return;
  const snap = readSqliteWorkspace(user);
  const idx = snap.subjects.findIndex((s) => s.id === subject.id);
  if (idx >= 0) snap.subjects[idx] = subject;
  else snap.subjects.push(subject);
  writeSqliteWorkspace(uid, snap);
}

export async function deleteSubjectForUser(uid: string, subjectId: string): Promise<void> {
  if (hasPostgresConfigured()) {
    return pgRemoveSubject(uid, subjectId);
  }
  const user = await findStoredUserByUid(uid);
  if (!user) return;
  const snap = readSqliteWorkspace(user);
  snap.subjects = snap.subjects.filter((s) => s.id !== subjectId);
  snap.notes = snap.notes.filter((n) => n.subjectId !== subjectId);
  snap.quizAttempts = snap.quizAttempts.filter((q) => q.subjectId !== subjectId);
  writeSqliteWorkspace(uid, snap);
}

export async function saveNoteForUser(uid: string, note: Note): Promise<void> {
  if (hasPostgresConfigured()) {
    return pgUpsertNote(uid, note);
  }
  const user = await findStoredUserByUid(uid);
  if (!user) return;
  const snap = readSqliteWorkspace(user);
  const idx = snap.notes.findIndex((n) => n.id === note.id);
  if (idx >= 0) snap.notes[idx] = note;
  else snap.notes.unshift(note);
  writeSqliteWorkspace(uid, snap);
}

export async function deleteNoteForUser(uid: string, noteId: string): Promise<void> {
  if (hasPostgresConfigured()) {
    return pgRemoveNote(uid, noteId);
  }
  const user = await findStoredUserByUid(uid);
  if (!user) return;
  const snap = readSqliteWorkspace(user);
  snap.notes = snap.notes.filter((n) => n.id !== noteId);
  writeSqliteWorkspace(uid, snap);
}

export async function recordQuizAttemptForUser(uid: string, attempt: QuizAttempt): Promise<void> {
  if (hasPostgresConfigured()) {
    return pgInsertQuizAttempt(uid, attempt);
  }
  const user = await findStoredUserByUid(uid);
  if (!user) return;
  const snap = readSqliteWorkspace(user);
  if (!snap.quizAttempts.some((q) => q.id === attempt.id)) {
    snap.quizAttempts.push(attempt);
    writeSqliteWorkspace(uid, snap);
  }
}

export async function recordStudyLogForUser(uid: string, log: StudyLog): Promise<void> {
  if (hasPostgresConfigured()) {
    return pgInsertStudyLog(uid, log);
  }
  const user = await findStoredUserByUid(uid);
  if (!user) return;
  const snap = readSqliteWorkspace(user);
  if (!snap.studyLogs.some((l) => l.id === log.id)) {
    snap.studyLogs.push(log);
    writeSqliteWorkspace(uid, snap);
  }
}

export async function updateWorkspaceProfileForUser(
  uid: string,
  profile: Partial<UserProfile>,
): Promise<void> {
  if (hasPostgresConfigured()) {
    return pgUpdateUserStats(uid, profile);
  }
  const user = await findStoredUserByUid(uid);
  if (!user) return;
  const snap = readSqliteWorkspace(user);
  snap.profile = {
    ...snap.profile,
    ...(typeof profile.xp === 'number' ? { xp: profile.xp } : {}),
    ...(typeof profile.streakDays === 'number' ? { streakDays: profile.streakDays } : {}),
    ...(profile.theme === 'light' || profile.theme === 'dark' ? { theme: profile.theme } : {}),
    ...(typeof profile.lastStudyDate === 'string' ? { lastStudyDate: profile.lastStudyDate } : {}),
    ...(typeof profile.displayName === 'string' && profile.displayName.trim()
      ? { displayName: profile.displayName.trim() }
      : {}),
  };
  writeSqliteWorkspace(uid, snap);
}
