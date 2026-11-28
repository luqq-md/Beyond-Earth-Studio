import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCleanSearchQuery,
  buildGroqChatMessages,
  buildStudyChatSystemPrompt,
  createThinkTagStripper,
  extractGroqErrorMessage,
  GROQ_API_URL,
  GROQ_CHAT_MODEL,
  parseGroqJson,
  parseGroqStreamLine,
  sanitizeAiMarkdown,
} from './groqChatHelpers.ts';

describe('groqChatHelpers', () => {
  it('uses the required Groq chat endpoint and openai/gpt-oss-20b model', () => {
    assert.equal(GROQ_API_URL, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(GROQ_CHAT_MODEL, 'openai/gpt-oss-20b');
  });

  it('preserves Socratic and standard system prompts with student notes context', () => {
    const socratic = buildStudyChatSystemPrompt({
      context: 'Dijkstra requires non-negative weights.',
      socraticMode: true,
    });
    assert.match(socratic, /NO-SPOILERS MODE/);
    assert.match(socratic, /STUDENT NOTES CONTEXT:\nDijkstra requires non-negative weights\./);

    const standard = buildStudyChatSystemPrompt({
      context: 'Ohm law V = IR',
      socraticMode: false,
    });
    assert.match(standard, /encouraging, precise academic study assistant/);
    assert.match(standard, /STUDENT NOTES CONTEXT:\nOhm law V = IR/);
  });

  it('validates chat payload, clamps history, strips stopped placeholders, and deduplicates trailing user message', () => {
    const empty = buildGroqChatMessages({ message: '   ', context: 'notes' });
    assert.ok(empty.error);
    assert.equal(empty.messages.length, 0);

    const history = Array.from({ length: 14 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `turn-${i}`,
    }));
    const built = buildGroqChatMessages({
      context: 'Graph notes',
      history: [
        ...history,
        { role: 'system', content: 'ignored' },
        { role: 'assistant', content: 'Generation stopped.' },
        { role: 'user', content: 'Explain relaxation' },
      ],
      message: 'Explain relaxation',
      socraticMode: false,
    });

    assert.equal(built.error, undefined);
    // Trailing duplicate "Explain relaxation" in history is removed so user turn appears once at the end
    assert.equal(built.messages[built.messages.length - 1].content, 'Explain relaxation');
    assert.notEqual(built.messages[built.messages.length - 2].content, 'Explain relaxation');
  });

  it('strips chunked <think>...</think> blocks cleanly while keeping normal < comparisons', () => {
    const stripper = createThinkTagStripper();
    const chunks = ['<thi', 'nk>hidden plan', 'ning</thi', 'nk>Answer: ', 'a < b', ' <think>unclosed'];
    const out = chunks.map((c) => stripper.push(c)).join('') + stripper.flush();
    assert.equal(out, 'Answer: a < b ');
  });

  it('sanitizes AI markdown quirks (**### Heading**, ###Heading, <br>, <think>)', () => {
    const raw =
      '<think>hmm</think>\n**### Overall Accuracy Verdict**\nVerified.\n\n###Checked Claims\n| A | B |\n|---|---|\n| 1 | x<br/>y |';
    const clean = sanitizeAiMarkdown(raw);
    assert.ok(clean.startsWith('### Overall Accuracy Verdict\n'));
    assert.ok(clean.includes('\n### Checked Claims\n'));
    assert.ok(!clean.includes('<think>'));
    assert.ok(!clean.includes('<br'));
  });

  it('extracts concise academic search keywords from conversational student questions', () => {
    assert.equal(
      buildCleanSearchQuery('What are the main positive climate feedback loops scientists monitor today?'),
      'positive climate feedback loops',
    );
    assert.equal(
      buildCleanSearchQuery('Summarize the top scientific discoveries made by the James Webb Space Telescope.'),
      'scientific James Webb Space Telescope',
    );
  });

  it('extracts clear JSON error messages from Groq error bodies safely', () => {
    assert.equal(
      extractGroqErrorMessage(401, JSON.stringify({ error: { message: 'Invalid API Key' } })),
      'Groq API error (401): Invalid API Key',
    );
    assert.equal(
      extractGroqErrorMessage(429, JSON.stringify({ error: 'Rate limit exceeded' })),
      'Groq API error (429): Rate limit exceeded',
    );
    assert.equal(
      extractGroqErrorMessage(502, '<html>Bad Gateway</html>'),
      'Groq API request failed with status 502.',
    );
  });

  it('parses Groq SSE delta chunks, error frames, and [DONE] terminator cleanly', () => {
    assert.deepEqual(
      parseGroqStreamLine('data: {"choices":[{"delta":{"content":"Hello"}}]}'),
      { delta: 'Hello' },
    );
    assert.deepEqual(
      parseGroqStreamLine('data: {"error":{"message":"Rate limit reached"}}'),
      { error: 'Rate limit reached' },
    );
    assert.deepEqual(parseGroqStreamLine('data: [DONE]'), { done: true });
    assert.deepEqual(parseGroqStreamLine(': keep-alive'), {});
    assert.deepEqual(parseGroqStreamLine('data: {malformed'), {});
  });

  it('extracts JSON cleanly from fenced or think-tagged Groq outputs', () => {
    const tagged = '<think>reasoning here</think>\n```json\n{"title":"Cheat Sheet","examTraps":["Negative edges"]}\n```';
    assert.deepEqual(parseGroqJson(tagged, 'failed'), {
      title: 'Cheat Sheet',
      examTraps: ['Negative edges'],
    });

    const withProse = 'Here is the JSON:\n{"cards":[{"front":"Q","back":"A"}]}';
    assert.deepEqual(parseGroqJson(withProse, 'failed'), {
      cards: [{ front: 'Q', back: 'A' }],
    });

    assert.throws(() => parseGroqJson('not json at all', 'Custom fallback error'), /Custom fallback error/);
  });
});
