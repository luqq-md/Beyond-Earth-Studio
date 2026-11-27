import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  insertQuizAttempt,
  insertStudyLog,
  loadUserWorkspace,
  removeNote,
  removeSubject,
  updateUserStats,
  upsertFlashcards,
  upsertNote,
  upsertSubject,
} from './src/db/repository.ts';
import {
  checkAssignmentRubric,
  evaluateFeynmanTurn,
  generateAudioOverview,
  generateConceptGraph,
  generateFlashcardsFromContext,
  generateMnemonics,
  generateMockExam,
  generateOnePageCheatSheet,
  generatePersonalizedStudyPlan,
  generateQuiz,
  generateSummary,
  gradeMockExam,
  runGroundedResearch,
  runInlineAction,
  runStudyChat,
  scanNotesImage,
  solveStudyProblem,
  streamStudyChat,
  transcribeLectureAudio,
} from './src/server/geminiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'beyond-earth-study' });
});

// ============================================================================
// AUTHENTICATED CLOUD SQL WORKSPACE ROUTES (/api/workspace/*)
// ============================================================================
app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email || `${uid}@student.local`;
    const name = req.user!.name;
    const snapshot = await loadUserWorkspace(uid, email, name);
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
    await upsertSubject(req.user!.uid, body);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to save subject.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/workspace/subjects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await removeSubject(req.user!.uid, String(req.params.id));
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
    await upsertNote(req.user!.uid, body);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to save note.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/workspace/notes/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await removeNote(req.user!.uid, String(req.params.id));
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to delete note.';
    res.status(500).json({ error: msg });
  }
});

app.put('/api/workspace/flashcards', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawCards = Array.isArray(req.body?.cards) ? req.body.cards : req.body ? [req.body] : [];
    const cards = rawCards.filter(
      (c: unknown): c is { id: string } =>
        Boolean(c && typeof c === 'object' && typeof (c as { id?: unknown }).id === 'string'),
    );
    if (cards.length === 0) {
      return res.status(400).json({ error: 'At least one valid flashcard is required.' });
    }
    await upsertFlashcards(req.user!.uid, cards as Parameters<typeof upsertFlashcards>[1]);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to save flashcards.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/workspace/quiz-attempts', requireAuth, async (req: AuthRequest, res) => {
  try {
    await insertQuizAttempt(req.user!.uid, req.body);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to record quiz attempt.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/workspace/study-logs', requireAuth, async (req: AuthRequest, res) => {
  try {
    await insertStudyLog(req.user!.uid, req.body);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to save study session.';
    res.status(500).json({ error: msg });
  }
});

app.patch('/api/workspace/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    await updateUserStats(req.user!.uid, req.body);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to update profile.';
    res.status(500).json({ error: msg });
  }
});

// ============================================================================
// SERVER-SIDE GEMINI AI PROXY ROUTES (/api/ai/*)
// ============================================================================
function wrapAiRoute(handler: (body: Record<string, unknown>) => Promise<unknown>) {
  return async (req: express.Request, res: express.Response) => {
    try {
      const data = await handler(req.body || {});
      res.json(data);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'AI request failed.';
      console.error('Gemini API route error:', error);
      const status = /API_KEY|GEMINI_API_KEY|PERMISSION_DENIED/i.test(msg) ? 403 : 500;
      res.status(status).json({ error: msg });
    }
  };
}

app.post('/api/ai/chat', wrapAiRoute((b) => runStudyChat(b as Parameters<typeof runStudyChat>[0])));

app.post('/api/ai/chat/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let closed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      closed = true;
    }
  });

  try {
    const payload = (req.body || {}) as Parameters<typeof streamStudyChat>[0];
    await streamStudyChat(
      payload,
      (delta) => {
        if (!closed && !res.writableEnded) {
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        }
      },
      (sources) => {
        if (!closed && !res.writableEnded && sources.length > 0) {
          res.write(`data: ${JSON.stringify({ sources })}\n\n`);
        }
      },
    );
    if (!closed && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Streaming chat failed.';
    console.error('Gemini streaming chat error:', error);
    if (!closed && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: msg })}\n\n`);
      res.end();
    }
  }
});
app.post('/api/ai/inline', wrapAiRoute((b) => runInlineAction(b as Parameters<typeof runInlineAction>[0])));
app.post('/api/ai/summarize', wrapAiRoute((b) => generateSummary(b as Parameters<typeof generateSummary>[0])));
app.post('/api/ai/quiz', wrapAiRoute((b) => generateQuiz(b as Parameters<typeof generateQuiz>[0])));
app.post('/api/ai/flashcards', wrapAiRoute((b) => generateFlashcardsFromContext(b as Parameters<typeof generateFlashcardsFromContext>[0])));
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

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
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
