import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth, resolveRequestUser, type AuthRequest } from './src/middleware/auth.ts';
import {
  AuthStoreError,
  createPasswordUser,
  createUserSession,
  deleteNoteForUser,
  deleteSubjectForUser,
  findStoredUserByEmail,
  findStoredUserByUid,
  loadWorkspaceSnapshotForUser,
  recordQuizAttemptForUser,
  recordStudyLogForUser,
  revokeOtherUserSessions,
  revokeSessionByTokenHash,
  saveNoteForUser,
  saveSubjectForUser,
  updateUserAccountProfile,
  updateUserPasswordHash,
  updateWorkspaceProfileForUser,
} from './src/db/authStore.ts';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createAuthRateLimiter,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  isAppSessionToken,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  validateDisplayName,
  validateLoginInput,
  validatePasswordStrength,
  validateSignupInput,
  verifyPassword,
} from './src/server/authHelpers.ts';
import {
  checkAssignmentRubric,
  evaluateFeynmanTurn,
  fetchGroundedWebSources,
  generateAudioOverview,
  generateConceptGraph,
  generateMnemonics,
  generateMockExam,
  generateOnePageCheatSheet,
  generatePersonalizedStudyPlan,
  generateQuiz,
  generateSummary,
  gradeMockExam,
  runGroundedResearch,
  runInlineAction,
  scanNotesImage,
  solveStudyProblem,
  transcribeLectureAudio,
} from './src/server/groqService.ts';
import {
  buildGroqChatMessages,
  createThinkTagStripper,
  extractGroqErrorMessage,
  GROQ_API_URL,
  GROQ_CHAT_MODEL,
  parseGroqStreamLine,
  sanitizeAiMarkdown,
  type GroundedSourceContext,
  type StudyChatRequestPayload,
} from './src/server/groqChatHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '25mb' }));

const authRateLimiter = createAuthRateLimiter(12, 15 * 60 * 1000);

function isSecureRequest(req: express.Request): boolean {
  if (req.secure) return true;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return forwardedProto.includes('https');
}

function getClientIpKey(req: express.Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.ip || 'unknown';
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'beyond-earth-study' });
});

// ============================================================================
// OFFICIAL AUTHENTICATION ROUTES (/api/auth/*)
// ============================================================================
app.post('/api/auth/signup', async (req, res) => {
  const ipKey = `signup:${getClientIpKey(req)}`;
  if (authRateLimiter.isBlocked(ipKey)) {
    return res
      .status(429)
      .json({ error: 'Too many signup attempts. Please wait a few minutes and try again.' });
  }

  const parsed = validateSignupInput({
    displayName: req.body?.displayName,
    email: req.body?.email,
    password: req.body?.password,
  });
  if (!parsed.ok) {
    return res.status(400).json({ error: parsed.error });
  }

  try {
    const passwordHash = await hashPassword(parsed.data.password);
    const user = await createPasswordUser({
      displayName: parsed.data.displayName,
      email: parsed.data.email,
      passwordHash,
    });
    const { rawToken, tokenHash } = generateSessionToken();
    const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    await createUserSession(user.uid, tokenHash, userAgent);

    authRateLimiter.reset(ipKey);
    res.setHeader('Set-Cookie', buildSessionCookie(rawToken, isSecureRequest(req)));
    return res.status(201).json({ user, sessionToken: rawToken });
  } catch (error: unknown) {
    if (error instanceof AuthStoreError && error.code === 'EMAIL_EXISTS') {
      authRateLimiter.recordFailure(ipKey);
      return res.status(409).json({ error: error.message, code: 'EMAIL_EXISTS' });
    }
    console.error('Signup error:', error);
    return res.status(500).json({ error: 'Unable to create your account right now. Please try again.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const ipKey = `login:${getClientIpKey(req)}`;
  const parsed = validateLoginInput({
    email: req.body?.email,
    password: req.body?.password,
  });
  if (!parsed.ok) {
    return res.status(400).json({ error: parsed.error });
  }

  const emailKey = `login-email:${parsed.data.email}`;
  if (authRateLimiter.isBlocked(ipKey) || authRateLimiter.isBlocked(emailKey)) {
    return res
      .status(429)
      .json({ error: 'Too many failed login attempts. Please wait a few minutes and try again.' });
  }

  try {
    const stored = await findStoredUserByEmail(parsed.data.email);
    const valid = stored ? await verifyPassword(parsed.data.password, stored.passwordHash) : false;

    if (!stored || !valid) {
      authRateLimiter.recordFailure(ipKey);
      authRateLimiter.recordFailure(emailKey);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const { rawToken, tokenHash } = generateSessionToken();
    const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    await createUserSession(stored.uid, tokenHash, userAgent);

    authRateLimiter.reset(ipKey);
    authRateLimiter.reset(emailKey);
    res.setHeader('Set-Cookie', buildSessionCookie(rawToken, isSecureRequest(req)));
    return res.json({
      user: {
        uid: stored.uid,
        email: stored.email,
        displayName: stored.displayName,
        authProvider: stored.authProvider,
        createdAt: stored.createdAt,
      },
      sessionToken: rawToken,
    });
  } catch (error: unknown) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Unable to log in right now. Please try again.' });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const { user } = await resolveRequestUser(req);
    if (!user) {
      return res.json({ user: null });
    }
    const stored = await findStoredUserByUid(user.uid);
    return res.json({
      user: stored
        ? {
            uid: stored.uid,
            email: stored.email,
            displayName: stored.displayName,
            authProvider: stored.authProvider,
            createdAt: stored.createdAt,
          }
        : {
            uid: user.uid,
            email: user.email,
            displayName: user.name,
            authProvider: user.authProvider,
          },
    });
  } catch {
    return res.json({ user: null });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (isAppSessionToken(token)) {
        await revokeSessionByTokenHash(hashSessionToken(token));
      }
    }
    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    if (cookieToken && isAppSessionToken(cookieToken)) {
      await revokeSessionByTokenHash(hashSessionToken(cookieToken));
    }
  } catch (error) {
    console.error('Logout cleanup error:', error);
  }
  res.setHeader('Set-Cookie', buildClearSessionCookie(isSecureRequest(req)));
  return res.json({ ok: true });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  const nameRes = validateDisplayName(req.body?.displayName);
  if (!nameRes.ok) {
    return res.status(400).json({ error: nameRes.error });
  }
  try {
    const updated = await updateUserAccountProfile(req.user!.uid, {
      displayName: nameRes.value,
    });
    return res.json({ user: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to update account profile.';
    return res.status(500).json({ error: msg });
  }
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  const newPassRes = validatePasswordStrength(req.body?.newPassword);
  if (!newPassRes.ok) {
    return res.status(400).json({ error: newPassRes.error });
  }

  try {
    const stored = await findStoredUserByUid(req.user!.uid);
    if (!stored) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    // If the account already has a password, require verifying the current password
    if (stored.passwordHash) {
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const matches = await verifyPassword(currentPassword, stored.passwordHash);
      if (!matches) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
    }

    const nextHash = await hashPassword(newPassRes.value);
    await updateUserPasswordHash(stored.uid, nextHash);
    await revokeOtherUserSessions(stored.uid, req.user!.sessionTokenHash);
    return res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unable to update password.';
    return res.status(500).json({ error: msg });
  }
});

// ============================================================================
// AUTHENTICATED PERSISTENT WORKSPACE ROUTES (/api/workspace/*)
// ============================================================================
app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email || `${uid}@student.local`;
    const name = req.user!.name;
    const snapshot = await loadWorkspaceSnapshotForUser(uid, email, name);
    res.json(snapshot);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load workspace.';
    res.status(500).json({ error: msg });
  }
});

app.put('/api/workspace/subjects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body || typeof body.id !== 'string' || !body.id.trim() || typeof body.name !== 'string') {
      return res.status(400).json({ error: 'Invalid subject payload: id and name are required.' });
    }
    await saveSubjectForUser(req.user!.uid, body);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to save subject.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/workspace/subjects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await deleteSubjectForUser(req.user!.uid, String(req.params.id));
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to delete subject.';
    res.status(500).json({ error: msg });
  }
});

app.put('/api/workspace/notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body || typeof body.id !== 'string' || !body.id.trim() || !Array.isArray(body.blocks)) {
      return res.status(400).json({ error: 'Invalid note payload: id and blocks array are required.' });
    }
    await saveNoteForUser(req.user!.uid, body);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to save note.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/workspace/notes/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await deleteNoteForUser(req.user!.uid, String(req.params.id));
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to delete note.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/workspace/quiz-attempts', requireAuth, async (req: AuthRequest, res) => {
  try {
    await recordQuizAttemptForUser(req.user!.uid, req.body);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to record quiz attempt.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/workspace/study-logs', requireAuth, async (req: AuthRequest, res) => {
  try {
    await recordStudyLogForUser(req.user!.uid, req.body);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to save study session.';
    res.status(500).json({ error: msg });
  }
});

app.patch('/api/workspace/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    await updateWorkspaceProfileForUser(req.user!.uid, req.body);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to update profile.';
    res.status(500).json({ error: msg });
  }
});

// ============================================================================
// SERVER-SIDE GROQ AI PROXY ROUTES (/api/ai/*)
// ============================================================================
function wrapAiRoute(handler: (body: Record<string, unknown>) => Promise<unknown>) {
  return async (req: express.Request, res: express.Response) => {
    try {
      const data = await handler(req.body || {});
      res.json(data);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'AI request failed.';
      console.error('Groq AI route error:', error);
      const status = /GROQ_API_KEY is not configured/i.test(msg)
        ? 503
        : /invalid.*api key|unauthorized|401/i.test(msg)
          ? 401
          : /429|rate limit/i.test(msg)
            ? 429
            : 500;
      res.status(status).json({ error: msg });
    }
  };
}

// ============================================================================
// SERVER-SIDE GROQ CHATBOT ROUTES (/api/ai/chat & /api/ai/chat/stream)
// ============================================================================
function getGroqApiKey(): string | null {
  const key = process.env.GROQ_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

app.post('/api/ai/chat', async (req, res) => {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    return res.status(503).json({
      error:
        'GROQ_API_KEY is not configured on the server. Set GROQ_API_KEY in your environment variables to enable the chatbot.',
    });
  }

  const payload = (req.body || {}) as StudyChatRequestPayload;
  let webSources: GroundedSourceContext[] = [];
  if (Boolean(payload.useWebSearch) && typeof payload.message === 'string' && payload.message.trim()) {
    const fetched = await fetchGroundedWebSources(payload.message.trim(), 4);
    webSources = fetched.sources;
  }

  const { messages, error: validationError } = buildGroqChatMessages(payload, webSources);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    const upstream = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_CHAT_MODEL,
        messages,
        stream: false,
      }),
      signal: AbortSignal.timeout(48000),
    });

    const rawBody = await upstream.text();
    if (!upstream.ok) {
      const errMsg = extractGroqErrorMessage(upstream.status, rawBody);
      console.error('Groq chat API error:', upstream.status);
      const status = upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502;
      return res.status(status).json({ error: errMsg });
    }

    const parsed = JSON.parse(rawBody) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const rawReply =
      typeof parsed.choices?.[0]?.message?.content === 'string'
        ? parsed.choices[0].message.content
        : '';
    const reply = sanitizeAiMarkdown(rawReply);

    if (!reply) {
      return res.status(502).json({ error: 'The AI returned an empty answer. Please try again.' });
    }

    return res.json({
      reply,
      sources: webSources.map(({ title, url, domain }) => ({ title, url, domain })),
    });
  } catch (error: unknown) {
    const isTimeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    const msg = isTimeout
      ? 'The AI took too long to respond. Please try again.'
      : error instanceof Error
        ? `Failed to reach Groq API: ${error.message}`
        : 'Groq chat request failed.';
    console.error('Groq chat request error:', error);
    return res.status(isTimeout ? 504 : 502).json({ error: msg });
  }
});

app.post('/api/ai/chat/stream', async (req, res) => {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    return res.status(503).json({
      error:
        'GROQ_API_KEY is not configured on the server. Set GROQ_API_KEY in your environment variables to enable the chatbot.',
    });
  }

  const payload = (req.body || {}) as StudyChatRequestPayload;
  let webSources: GroundedSourceContext[] = [];
  if (Boolean(payload.useWebSearch) && typeof payload.message === 'string' && payload.message.trim()) {
    const fetched = await fetchGroundedWebSources(payload.message.trim(), 4);
    webSources = fetched.sources;
  }

  const { messages, error: validationError } = buildGroqChatMessages(payload, webSources);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const controller = new AbortController();
  let closed = false;
  let timedOut = false;
  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 55000);

  res.on('close', () => {
    clearTimeout(timeoutHandle);
    if (!res.writableEnded) {
      closed = true;
      controller.abort();
    }
  });

  try {
    const upstream = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_CHAT_MODEL,
        messages,
        stream: true,
      }),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      clearTimeout(timeoutHandle);
      const rawBody = await upstream.text().catch(() => '');
      const errMsg = extractGroqErrorMessage(upstream.status, rawBody);
      console.error('Groq streaming API error:', upstream.status);
      const status = upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502;
      return res.status(status).json({ error: errMsg });
    }

    if (!upstream.body) {
      clearTimeout(timeoutHandle);
      return res.status(502).json({ error: 'Groq streaming response body was empty.' });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    const thinkStripper = createThinkTagStripper();
    let buffer = '';
    let emittedChars = 0;
    let streamError: string | null = null;

    const writeDelta = (rawDelta: string) => {
      const clean = thinkStripper.push(rawDelta);
      if (clean && !closed && !res.writableEnded) {
        emittedChars += clean.trim().length;
        res.write(`data: ${JSON.stringify({ delta: clean })}\n\n`);
      }
    };

    try {
      let finished = false;
      while (!closed && !finished) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const parsed = parseGroqStreamLine(line);
          if (parsed.error) {
            streamError = parsed.error;
            finished = true;
            break;
          }
          if (parsed.delta) {
            writeDelta(parsed.delta);
          }
          if (parsed.done) {
            finished = true;
            break;
          }
        }
      }

      if (!finished && buffer.trim() && !closed && !res.writableEnded) {
        const trailing = parseGroqStreamLine(buffer);
        if (trailing.error) {
          streamError = trailing.error;
        } else if (trailing.delta) {
          writeDelta(trailing.delta);
        }
      }

      const flushed = thinkStripper.flush();
      if (flushed && !closed && !res.writableEnded) {
        emittedChars += flushed.trim().length;
        res.write(`data: ${JSON.stringify({ delta: flushed })}\n\n`);
      }
    } finally {
      clearTimeout(timeoutHandle);
      try {
        reader.releaseLock();
      } catch {
        // Ignore already-released reader
      }
    }

    if (!closed && !res.writableEnded) {
      if (streamError) {
        res.write(`data: ${JSON.stringify({ error: streamError })}\n\n`);
      } else if (emittedChars === 0) {
        res.write(
          `data: ${JSON.stringify({ error: 'The AI returned an empty response. Click Retry to try again.' })}\n\n`,
        );
      } else {
        if (webSources.length > 0) {
          res.write(
            `data: ${JSON.stringify({
              sources: webSources.map(({ title, url, domain }) => ({ title, url, domain })),
            })}\n\n`,
          );
        }
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      }
      res.end();
    }
  } catch (error: unknown) {
    clearTimeout(timeoutHandle);
    if (closed) return;
    const msg = timedOut
      ? 'The AI response timed out. Please click Retry.'
      : error instanceof Error
        ? error.message
        : 'Groq streaming chat failed.';
    console.error('Groq streaming chat error:', error);
    if (!res.headersSent) {
      return res.status(timedOut ? 504 : 502).json({ error: timedOut ? msg : `Failed to reach Groq API: ${msg}` });
    }
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: msg })}\n\n`);
      res.end();
    }
  }
});
app.post('/api/ai/inline', wrapAiRoute((b) => runInlineAction(b as Parameters<typeof runInlineAction>[0])));
app.post('/api/ai/summarize', wrapAiRoute((b) => generateSummary(b as Parameters<typeof generateSummary>[0])));
app.post('/api/ai/quiz', wrapAiRoute((b) => generateQuiz(b as Parameters<typeof generateQuiz>[0])));
app.post('/api/ai/mindmap', wrapAiRoute((b) => generateConceptGraph(b as Parameters<typeof generateConceptGraph>[0])));
app.post('/api/ai/audio', wrapAiRoute((b) => generateAudioOverview(b as Parameters<typeof generateAudioOverview>[0])));
app.post('/api/ai/scan-notes', wrapAiRoute((b) => scanNotesImage(b as Parameters<typeof scanNotesImage>[0])));
app.post('/api/ai/transcribe-lecture', wrapAiRoute((b) => transcribeLectureAudio(b as Parameters<typeof transcribeLectureAudio>[0])));
app.post('/api/ai/feynman', wrapAiRoute((b) => evaluateFeynmanTurn(b as Parameters<typeof evaluateFeynmanTurn>[0])));
app.post('/api/ai/exam-generate', wrapAiRoute((b) => generateMockExam(b as Parameters<typeof generateMockExam>[0])));
app.post('/api/ai/exam-grade', wrapAiRoute((b) => gradeMockExam(b as Parameters<typeof gradeMockExam>[0])));
app.post('/api/ai/mnemonics', wrapAiRoute((b) => generateMnemonics(b as Parameters<typeof generateMnemonics>[0])));
app.post('/api/ai/rubric-check', wrapAiRoute((b) => checkAssignmentRubric(b as Parameters<typeof checkAssignmentRubric>[0])));
app.post('/api/ai/solve-problem', wrapAiRoute((b) => solveStudyProblem(b as Parameters<typeof solveStudyProblem>[0])));
app.post('/api/ai/study-plan', wrapAiRoute((b) => generatePersonalizedStudyPlan(b as Parameters<typeof generatePersonalizedStudyPlan>[0])));
app.post('/api/ai/cheat-sheet', wrapAiRoute((b) => generateOnePageCheatSheet(b as Parameters<typeof generateOnePageCheatSheet>[0])));
app.post('/api/ai/research', wrapAiRoute((b) => runGroundedResearch(b as Parameters<typeof runGroundedResearch>[0])));

// Catch-all JSON 404 for unknown /api/* routes so frontend never tries to JSON.parse HTML
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// ============================================================================
// VITE MIDDLEWARE (DEV) OR STATIC BUNDLE (PROD)
// ============================================================================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  // Serve /.well-known (e.g. Google Play Store TWA Digital Asset Links: /.well-known/assetlinks.json)
  const wellKnownDir = path.resolve(__dirname, isProd ? 'dist/.well-known' : 'public/.well-known');
  app.use(
    '/.well-known',
    express.static(wellKnownDir, {
      dotfiles: 'allow',
      setHeaders(res) {
        res.setHeader('Cache-Control', 'no-cache');
      },
    }),
  );

  if (!isProd) {
    // HMR and WebSockets are disabled in middlewareMode (preventing unreachable
    // ws://localhost:24678 or wss:// proxy errors in Vite 8). Serve a lightweight
    // /@vite/client shim that preserves CSS injection and HMR context exports
    // without opening any WebSocket connection.
    const viteNoWsClientShim = `
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`;
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(viteNoWsClientShim);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        dotfiles: 'allow',
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Beyond Earth Study Studio running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
