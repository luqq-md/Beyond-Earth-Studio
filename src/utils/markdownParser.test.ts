import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkSpeechText,
  formatNextIntervalLabel,
  hasBlockMarkdownSyntax,
  markdownToNoteBlocks,
  normalizeAiMarkdown,
  parseMarkdownBlocks,
  parseTableRow,
  prepareInlineMathAndMarkdown,
  unescapeMarkdownProse,
} from './markdownParser';

test('markdownParser', async (t) => {
  await t.test('parses Markdown tables cleanly into headers and normalized rows', () => {
    const md = `Dijkstra's Shortest Path = Fastest route

| Key idea | Everyday picture | Why it matters |
|---|---|---|
| **Greedy choice** | Always drive to the nearest open store | Never backtrack |
| **Relaxation** | Update *estimated* driving time | Finds shorter detours |`;

    const blocks = parseMarkdownBlocks(md);
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0].type, 'paragraph');
    assert.equal(blocks[1].type, 'table');
    if (blocks[1].type === 'table') {
      assert.deepEqual(blocks[1].headers, ['Key idea', 'Everyday picture', 'Why it matters']);
      assert.equal(blocks[1].rows.length, 2);
      assert.equal(blocks[1].rows[0][0], '**Greedy choice**');
      assert.equal(blocks[1].rows[1][1], 'Update *estimated* driving time');
    }
  });

  await t.test('parses headings, lists, quotes, code fences, $$ math, and \\[...\\] display math', () => {
    const md = `## Core Invariant

- First bullet
- Second bullet

1. Pop min node
2. Relax edges

> Exam trap: never use on negative weights.

\`\`\`ts
const x = 1;
\`\`\`

$$T(V, E) = O((V+E)\\log V)$$

\\[
d[t] = 1 - 5 = -4
\\]`;

    const blocks = parseMarkdownBlocks(md);
    assert.deepEqual(
      blocks.map((b) => b.type),
      ['heading', 'ul', 'ol', 'blockquote', 'code', 'math', 'math'],
    );
    assert.equal(blocks[0].type === 'heading' && blocks[0].level, 2);
    assert.equal(blocks[1].type === 'ul' && blocks[1].items.length, 2);
    assert.equal(blocks[2].type === 'ol' && blocks[2].items.length, 2);
    assert.equal(blocks[4].type === 'code' && blocks[4].language, 'ts');
    assert.equal(blocks[6].type === 'math' && blocks[6].content, 'd[t] = 1 - 5 = -4');
  });

  await t.test('fixes LLM heading quirks (**### Heading**, ##### Heading, ###Heading, <think>, <br> in tables)', () => {
    const messy = `<think>Internal chain of thought</think>
\`\`\`markdown
**### Overall Accuracy Verdict**
Verified — positive climate feedbacks are well documented.

##### **Checked Claims** ###
- **Ice-albedo feedback** — warming melts reflective ice.

###Key Updates to Add
| Metric | Value |
|---|---|
| Sensitivity | $+0.3^\\circ\\text{C}$<br>per degree |
\`\`\``;

    const blocks = parseMarkdownBlocks(messy);
    assert.equal(blocks[0].type, 'heading');
    assert.equal(blocks[0].type === 'heading' && blocks[0].content, 'Overall Accuracy Verdict');
    assert.equal(blocks[1].type, 'paragraph');
    assert.equal(blocks[2].type, 'heading');
    assert.equal(blocks[2].type === 'heading' && blocks[2].content, 'Checked Claims');
    assert.equal(blocks[3].type, 'ul');
    assert.equal(blocks[4].type, 'heading');
    assert.equal(blocks[4].type === 'heading' && blocks[4].content, 'Key Updates to Add');
    assert.equal(blocks[5].type, 'table');
    if (blocks[5].type === 'table') {
      assert.ok(!blocks[5].rows[0][1].includes('<br>'));
    }
    assert.ok(!normalizeAiMarkdown(messy).includes('<think>'));
  });

  await t.test('converts structured AI Markdown into clean native NoteBlocks without literal hashes', () => {
    const md = `**### Summary**
Core idea paragraph.

- Bullet A
- Bullet B

- [x] Verify non-negative weights
- [ ] Practice Bellman-Ford

$$E = mc^2$$

\`\`\`python
print("ok")
\`\`\`

> Remember this for the exam.`;

    const noteBlocks = markdownToNoteBlocks(md, 'test');
    assert.deepEqual(
      noteBlocks.map((b) => b.type),
      ['heading', 'paragraph', 'paragraph', 'checklist', 'checklist', 'latex', 'code', 'callout'],
    );
    assert.equal(noteBlocks[0].content, 'Summary');
    assert.equal(noteBlocks[3].checked, true);
    assert.equal(noteBlocks[3].content, 'Verify non-negative weights');
    assert.equal(noteBlocks[4].checked, false);
    assert.equal(noteBlocks[4].content, 'Practice Bellman-Ford');
    assert.equal(noteBlocks[5].content, 'E = mc^2');
    assert.equal(noteBlocks[6].language, 'python');
    assert.equal(hasBlockMarkdownSyntax('### Title\n- item'), true);
    assert.equal(hasBlockMarkdownSyntax('Just a simple sentence.'), false);
  });

  await t.test('prepareInlineMathAndMarkdown handles \\(...\\), \\[...\\], math inside bold, glued italics, code, and currency', () => {
    const line =
      '**Dijkstra (start at \\(s\\))** relaxes \\(a \\rightarrow t\\); *But*if `\\(raw\\)` costs $50, new \\(d[t]=1-5=-4\\).';
    const { maskedText, tokens } = prepareInlineMathAndMarkdown(line);

    assert.equal(tokens.length, 4);
    assert.deepEqual(tokens[0], { kind: 'inline-math', value: 's' });
    assert.deepEqual(tokens[1], { kind: 'inline-math', value: 'a \\rightarrow t' });
    assert.deepEqual(tokens[2], { kind: 'code', value: '\\(raw\\)' });
    assert.deepEqual(tokens[3], { kind: 'inline-math', value: 'd[t]=1-5=-4' });

    assert.ok(maskedText.startsWith('**Dijkstra (start at \uE000T0\uE001)**'));
    assert.ok(maskedText.includes('*But* if'));
    assert.ok(maskedText.includes('costs $50,'));
    assert.equal(unescapeMarkdownProse('Keep \\*star\\* and \\_under\\_'), 'Keep *star* and _under_');
  });

  await t.test('parseTableRow respects escaped pipes and strips outer pipes', () => {
    assert.deepEqual(parseTableRow('| A \\| B | C |'), ['A | B', 'C']);
  });

  await t.test('chunkSpeechText splits long passages under maxLen and cleans markdown & LaTeX slashes', () => {
    const text =
      '### Intro\n**Dijkstra** checks \\(s \\rightarrow a\\) with non-negative weights. It uses a priority queue to pop the smallest distance vertex. Then it relaxes every outgoing edge cleanly so distances only decrease over time.';
    const chunks = chunkSpeechText(text, 90);
    assert.ok(chunks.length >= 2);
    const joined = chunks.join(' ');
    assert.ok(joined.includes('s to a'));
    for (const c of chunks) {
      assert.ok(c.length <= 90, `Chunk exceeded maxLen: ${c.length}`);
      assert.ok(!c.includes('**') && !c.includes('###') && !c.includes('\\(') && !c.includes('\\rightarrow'));
    }
  });

  await t.test('formatNextIntervalLabel returns plain-English student-friendly schedule labels', () => {
    assert.equal(formatNextIntervalLabel(0), 'Today');
    assert.equal(formatNextIntervalLabel(1), 'Tomorrow');
    assert.equal(formatNextIntervalLabel(3), 'In 3 days');
    assert.equal(formatNextIntervalLabel(7), 'In 1 week');
    assert.equal(formatNextIntervalLabel(14), 'In 2 weeks');
    assert.equal(formatNextIntervalLabel(30), 'In 1 month');
  });
});
