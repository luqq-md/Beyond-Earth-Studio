import type { NoteBlock } from '../types/workspace';

export interface NoteTemplate {
  id: 'blank' | 'cornell' | 'formula' | 'exam-checklist' | 'lab-report' | 'chapter-summary';
  name: string;
  description: string;
  folder: string;
  defaultTitle: string;
  tags: string[];
  buildBlocks: () => NoteBlock[];
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'blank',
    name: 'Blank Study Page',
    description: 'Clean empty page ready for class notes or brainstorming.',
    folder: 'General Notes',
    defaultTitle: 'Untitled Study Page',
    tags: ['notes'],
    buildBlocks: () => {
      const ts = Date.now();
      return [
        { id: `tpl-${ts}-1`, type: 'heading', content: 'Key Idea' },
        {
          id: `tpl-${ts}-2`,
          type: 'paragraph',
          content:
            'Start writing your notes here. Click any block to edit, type "/" for math or AI shortcuts, or highlight any sentence to get an instant explanation.',
        },
      ];
    },
  },
  {
    id: 'cornell',
    name: 'Cornell Lecture Notes',
    description: 'Structured lecture layout with cues, main notes, and a 3-line summary.',
    folder: 'Lectures',
    defaultTitle: 'Lecture Notes — Topic Name',
    tags: ['cornell', 'lecture'],
    buildBlocks: () => {
      const ts = Date.now();
      return [
        { id: `tpl-${ts}-1`, type: 'heading', content: '1. Main Lecture Notes' },
        {
          id: `tpl-${ts}-2`,
          type: 'paragraph',
          content:
            'Capture key concepts, definitions, and examples during class. Use **bold** for important terms and $x^2 + y^2 = r^2$ for inline math.',
        },
        { id: `tpl-${ts}-3`, type: 'heading', content: '2. Key Questions & Cues' },
        {
          id: `tpl-${ts}-4`,
          type: 'checklist',
          checked: false,
          content: 'Why does this concept work and when does it fail?',
        },
        {
          id: `tpl-${ts}-5`,
          type: 'checklist',
          checked: false,
          content: 'How might this appear on the exam?',
        },
        { id: `tpl-${ts}-6`, type: 'heading', content: '3. Bottom-Line Summary' },
        {
          id: `tpl-${ts}-7`,
          type: 'callout',
          calloutTone: 'tip',
          content:
            'Summarize the entire lecture in 2–3 plain-English sentences in your own words.',
        },
      ];
    },
  },
  {
    id: 'formula',
    name: 'Formula & Derivation Sheet',
    description: 'Clean math equations, symbol definitions table, and exam watch-outs.',
    folder: 'Formulas',
    defaultTitle: 'Formula Sheet — Topic Name',
    tags: ['formulas', 'exam-ready'],
    buildBlocks: () => {
      const ts = Date.now();
      return [
        { id: `tpl-${ts}-1`, type: 'heading', content: 'Core Equation' },
        {
          id: `tpl-${ts}-2`,
          type: 'latex',
          content: 'F = m \\cdot a \\quad \\text{or replace with your formula}',
        },
        {
          id: `tpl-${ts}-3`,
          type: 'table',
          content: 'Variables & Units',
          rows: [
            ['Symbol', 'Meaning', 'SI Unit'],
            ['F', 'Net Force', 'Newtons (N)'],
            ['m', 'Mass', 'Kilograms (kg)'],
            ['a', 'Acceleration', 'm/s²'],
          ],
        },
        {
          id: `tpl-${ts}-4`,
          type: 'callout',
          calloutTone: 'exam',
          content:
            'Exam Trap: Always check units before plugging numbers in, and state assumptions clearly.',
        },
      ];
    },
  },
  {
    id: 'exam-checklist',
    name: 'Exam Revision Checklist',
    description: 'Track every syllabus topic, weak area, and practice problem before test day.',
    folder: 'Exam Prep',
    defaultTitle: 'Exam Revision Checklist',
    tags: ['revision', 'checklist'],
    buildBlocks: () => {
      const ts = Date.now();
      return [
        { id: `tpl-${ts}-1`, type: 'heading', content: 'Must-Know Topics' },
        {
          id: `tpl-${ts}-2`,
          type: 'checklist',
          checked: false,
          content: 'Review lecture notes and highlight confusing concepts',
        },
        {
          id: `tpl-${ts}-3`,
          type: 'checklist',
          checked: false,
          content: 'Complete 15 spaced-repetition flashcards',
        },
        {
          id: `tpl-${ts}-4`,
          type: 'checklist',
          checked: false,
          content: 'Solve 5 timed practice questions without looking at solutions',
        },
        {
          id: `tpl-${ts}-5`,
          type: 'callout',
          calloutTone: 'exam',
          content:
            'Weak Areas to Re-Study: List any formulas or concepts you missed on practice quizzes here.',
        },
      ];
    },
  },
  {
    id: 'lab-report',
    name: 'Lab / Experiment Report',
    description: 'Hypothesis, apparatus, observations table, and conclusion.',
    folder: 'Labs & Projects',
    defaultTitle: 'Lab Report — Experiment Title',
    tags: ['lab', 'science'],
    buildBlocks: () => {
      const ts = Date.now();
      return [
        { id: `tpl-${ts}-1`, type: 'heading', content: 'Objective & Hypothesis' },
        {
          id: `tpl-${ts}-2`,
          type: 'paragraph',
          content: 'State what you are testing and what outcome you predict based on theory.',
        },
        {
          id: `tpl-${ts}-3`,
          type: 'table',
          content: 'Measurements & Observations',
          rows: [
            ['Trial', 'Input / Condition', 'Measured Output', 'Notes'],
            ['1', '', '', ''],
            ['2', '', '', ''],
          ],
        },
        { id: `tpl-${ts}-4`, type: 'heading', content: 'Conclusion & Sources of Error' },
        {
          id: `tpl-${ts}-5`,
          type: 'paragraph',
          content: 'Did the results support your hypothesis? Note any experimental uncertainties.',
        },
      ];
    },
  },
  {
    id: 'chapter-summary',
    name: 'Chapter / Reading Summary',
    description: 'Distill a textbook chapter into key ideas, vocabulary, and self-test questions.',
    folder: 'Reading Notes',
    defaultTitle: 'Chapter Summary — Chapter Title',
    tags: ['summary', 'reading'],
    buildBlocks: () => {
      const ts = Date.now();
      return [
        { id: `tpl-${ts}-1`, type: 'heading', content: 'Big Idea in 2 Sentences' },
        {
          id: `tpl-${ts}-2`,
          type: 'paragraph',
          content: 'Explain the main argument or takeaway of this chapter as simply as possible.',
        },
        { id: `tpl-${ts}-3`, type: 'heading', content: 'Key Vocabulary & Definitions' },
        {
          id: `tpl-${ts}-4`,
          type: 'table',
          content: 'Glossary',
          rows: [
            ['Term', 'Plain-English Definition', 'Example'],
            ['Term 1', '', ''],
            ['Term 2', '', ''],
          ],
        },
        { id: `tpl-${ts}-5`, type: 'heading', content: 'Self-Check Questions' },
        {
          id: `tpl-${ts}-6`,
          type: 'checklist',
          checked: false,
          content: 'Can I explain this chapter out loud without looking at the book?',
        },
      ];
    },
  },
];
