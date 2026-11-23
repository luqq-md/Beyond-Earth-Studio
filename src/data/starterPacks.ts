import type { Flashcard, Note, Subject } from '../types/workspace';

export interface SubjectStarterPack {
  id: 'cs' | 'bio' | 'math-physics' | 'history';
  title: string;
  shortLabel: string;
  description: string;
  sampleTopics: string[];
  accentColor: string;
  build: () => {
    subject: Subject;
    notes: Note[];
    flashcards: Flashcard[];
  };
}

function futureDate(daysAhead: number): string {
  return new Date(Date.now() + 86400000 * daysAhead).toISOString().slice(0, 10);
}

export const SUBJECT_STARTER_PACKS: SubjectStarterPack[] = [
  {
    id: 'math-physics',
    title: 'Calculus & Mechanics',
    shortLabel: 'Math & Physics',
    description: 'Derivatives, integration by parts, kinematics formulas, and worked exam traps.',
    sampleTopics: ['Integration by Parts', 'Kinematics Equations', 'Chain Rule'],
    accentColor: '#0284C7',
    build: () => {
      const ts = Date.now();
      const subjectId = `subj-pack-math-${ts}`;
      const noteId = `note-pack-math-${ts}`;
      const nowIso = new Date().toISOString();
      return {
        subject: {
          id: subjectId,
          name: 'Calculus & Physics',
          color: '#0284C7',
          icon: 'flask',
          examDate: futureDate(12),
          examTitle: 'Calculus & Mechanics Midterm',
          syllabus:
            'Limits & Derivatives, Chain Rule, Integration by Parts, 1D/2D Kinematics, Newton Laws, Work-Energy Theorem',
        },
        notes: [
          {
            id: noteId,
            subjectId,
            folder: 'Core Calculus',
            title: 'Integration by Parts & LIATE Rule',
            tags: ['calculus', 'formulas', 'exam-ready'],
            isFavorite: true,
            splitSource: null,
            updatedAt: nowIso,
            blocks: [
              {
                id: `b-${ts}-1`,
                type: 'heading',
                content: 'When to Use Integration by Parts',
              },
              {
                id: `b-${ts}-2`,
                type: 'paragraph',
                content:
                  'Use Integration by Parts whenever you integrate a product of two unrelated functions, such as $x \\cdot e^x$ or $x \\cdot \\ln(x)$. Pick $u$ using the LIATE priority order: Logs, Inverse trig, Algebraic, Trig, Exponential.',
              },
              {
                id: `b-${ts}-3`,
                type: 'latex',
                content: '\\int u \\, dv = u v - \\int v \\, du',
              },
              {
                id: `b-${ts}-4`,
                type: 'callout',
                calloutTone: 'exam',
                content:
                  'Exam Tip: For $\\int \\ln(x)\\,dx$, rewrite it as $\\int 1 \\cdot \\ln(x)\\,dx$ so $u = \\ln(x)$ and $dv = 1\\,dx$.',
              },
              {
                id: `b-${ts}-5`,
                type: 'heading',
                content: '1D Constant-Acceleration Kinematics',
              },
              {
                id: `b-${ts}-6`,
                type: 'latex',
                content: 'v^2 = v_0^2 + 2a\\Delta x \\quad , \\quad \\Delta x = v_0 t + \\frac{1}{2}at^2',
              },
              {
                id: `b-${ts}-7`,
                type: 'checklist',
                content: 'Practice 3 tabular integration problems before Friday',
                checked: false,
              },
            ],
          },
        ],
        flashcards: [
          {
            id: `fc-${ts}-1`,
            subjectId,
            noteId,
            cardType: 'cloze',
            front: 'In the LIATE rule for choosing $u$, {{c1::Logarithmic}} functions have highest priority while {{c1::Exponential}} functions have lowest.',
            back: 'LIATE = Logarithmic, Inverse trig, Algebraic, Trigonometric, Exponential.',
            subtopic: 'Integration by Parts',
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 0,
            lapses: 0,
            nextReviewAt: nowIso,
          },
          {
            id: `fc-${ts}-2`,
            subjectId,
            noteId,
            cardType: 'basic',
            front: 'Which kinematics equation solves for final velocity without needing time $t$?',
            back: '$v^2 = v_0^2 + 2a\\Delta x$',
            subtopic: 'Kinematics Equations',
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 0,
            lapses: 0,
            nextReviewAt: nowIso,
          },
        ],
      };
    },
  },
  {
    id: 'cs',
    title: 'Computer Science & Coding',
    shortLabel: 'Computer Science',
    description: 'Big-O complexity cheat tables, recursion patterns, and graph traversal code.',
    sampleTopics: ['Big-O Complexity', 'BFS vs DFS', 'Dynamic Programming'],
    accentColor: '#3F9E14',
    build: () => {
      const ts = Date.now();
      const subjectId = `subj-pack-cs-${ts}`;
      const noteId = `note-pack-cs-${ts}`;
      const nowIso = new Date().toISOString();
      return {
        subject: {
          id: subjectId,
          name: 'CS Fundamentals & Algorithms',
          color: '#3F9E14',
          icon: 'cpu',
          examDate: futureDate(15),
          examTitle: 'Algorithms & Data Structures Final',
          syllabus:
            'Asymptotic Big-O, Hash Maps, Binary Trees, BFS & DFS Traversal, Dynamic Programming Memoization',
        },
        notes: [
          {
            id: noteId,
            subjectId,
            folder: 'Core Patterns',
            title: 'BFS vs DFS & Big-O Quick Guide',
            tags: ['algorithms', 'graphs', 'coding'],
            isFavorite: true,
            splitSource: null,
            updatedAt: nowIso,
            blocks: [
              {
                id: `b-${ts}-1`,
                type: 'heading',
                content: 'Choosing Between BFS and DFS',
              },
              {
                id: `b-${ts}-2`,
                type: 'table',
                content: 'Graph Traversal Comparison',
                rows: [
                  ['Algorithm', 'Data Structure', 'Best Use Case', 'Time Complexity'],
                  ['BFS', 'Queue (FIFO)', 'Shortest path in unweighted graph', 'O(V + E)'],
                  ['DFS', 'Stack / Recursion', 'Cycle detection & topological sort', 'O(V + E)'],
                ],
              },
              {
                id: `b-${ts}-3`,
                type: 'code',
                language: 'python',
                content: `from collections import deque

def bfs_shortest_path(graph, start, goal):
    queue = deque([(start, 0)])
    visited = {start}
    while queue:
        node, dist = queue.popleft()
        if node == goal:
            return dist
        for nxt in graph[node]:
            if nxt not in visited:
                visited.add(nxt)
                queue.append((nxt, dist + 1))
    return -1`,
              },
              {
                id: `b-${ts}-4`,
                type: 'callout',
                calloutTone: 'tip',
                content:
                  'Always mark nodes as visited right when pushing to the queue—not when popping—to avoid duplicate work.',
              },
            ],
          },
        ],
        flashcards: [
          {
            id: `fc-${ts}-1`,
            subjectId,
            noteId,
            cardType: 'basic',
            front: 'Why does BFS guarantee the shortest path in an unweighted graph?',
            back: 'BFS explores all nodes at distance $k$ before visiting any node at distance $k+1$ using a FIFO queue.',
            subtopic: 'BFS vs DFS',
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 0,
            lapses: 0,
            nextReviewAt: nowIso,
          },
          {
            id: `fc-${ts}-2`,
            subjectId,
            noteId,
            cardType: 'cloze',
            front: 'Adjacency-list BFS and DFS both run in {{c1::$O(V + E)$}} time complexity.',
            back: 'Each vertex is enqueued once and each edge is inspected at most twice.',
            subtopic: 'Big-O Complexity',
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 0,
            lapses: 0,
            nextReviewAt: nowIso,
          },
        ],
      };
    },
  },
  {
    id: 'bio',
    title: 'Biology & Pre-Med',
    shortLabel: 'Biology',
    description: 'Cellular respiration stages, ATP accounting, and clear clinical physiology hooks.',
    sampleTopics: ['Glycolysis & Krebs', 'Electron Transport', 'ATP Yield'],
    accentColor: '#0D9488',
    build: () => {
      const ts = Date.now();
      const subjectId = `subj-pack-bio-${ts}`;
      const noteId = `note-pack-bio-${ts}`;
      const nowIso = new Date().toISOString();
      return {
        subject: {
          id: subjectId,
          name: 'Cell Biology & Physiology',
          color: '#0D9488',
          icon: 'heart',
          examDate: futureDate(10),
          examTitle: 'Cell Metabolism Exam',
          syllabus:
            'Glycolysis, Pyruvate Oxidation, Citric Acid Cycle, Oxidative Phosphorylation, Membrane Transport',
        },
        notes: [
          {
            id: noteId,
            subjectId,
            folder: 'Metabolism',
            title: 'Cellular Respiration: Where Each Stage Happens',
            tags: ['biology', 'metabolism', 'high-yield'],
            isFavorite: true,
            splitSource: null,
            updatedAt: nowIso,
            blocks: [
              {
                id: `b-${ts}-1`,
                type: 'heading',
                content: 'Overall Aerobic Respiration Equation',
              },
              {
                id: `b-${ts}-2`,
                type: 'latex',
                content: 'C_6H_{12}O_6 + 6O_2 \\longrightarrow 6CO_2 + 6H_2O + \\sim 30\\text{–}32\\text{ ATP}',
              },
              {
                id: `b-${ts}-3`,
                type: 'table',
                content: 'Stage Locations & Outputs',
                rows: [
                  ['Stage', 'Location', 'Net ATP', 'Key Electron Carriers'],
                  ['Glycolysis', 'Cytosol', '2 ATP', '2 NADH'],
                  ['Krebs Cycle', 'Mitochondrial Matrix', '2 ATP', '6 NADH, 2 FADH2'],
                  ['Oxidative Phosphorylation', 'Inner Mitochondrial Membrane', '26–28 ATP', 'Uses O2 as final acceptor'],
                ],
              },
              {
                id: `b-${ts}-4`,
                type: 'callout',
                calloutTone: 'exam',
                content:
                  'High-Yield Exam Question: Glycolysis does NOT require oxygen and happens in the cytosol in every living cell.',
              },
            ],
          },
        ],
        flashcards: [
          {
            id: `fc-${ts}-1`,
            subjectId,
            noteId,
            cardType: 'basic',
            front: 'What is the final electron acceptor at the end of the Electron Transport Chain?',
            back: 'Molecular oxygen ($O_2$), which combines with protons to form $H_2O$.',
            subtopic: 'Electron Transport',
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 0,
            lapses: 0,
            nextReviewAt: nowIso,
          },
          {
            id: `fc-${ts}-2`,
            subjectId,
            noteId,
            cardType: 'cloze',
            front: 'Glycolysis occurs in the {{c1::cytosol}} and yields a net gain of {{c1::2 ATP}} per glucose.',
            back: 'Cytosol; 2 net ATP (4 made minus 2 invested).',
            subtopic: 'Glycolysis & Krebs',
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 0,
            lapses: 0,
            nextReviewAt: nowIso,
          },
        ],
      };
    },
  },
  {
    id: 'history',
    title: 'History & Essay Mastery',
    shortLabel: 'History & Essays',
    description: 'Cause-and-effect timelines, primary source analysis, and thesis-proof outlines.',
    sampleTopics: ['Industrial Revolution', 'Thesis Blueprint', 'Source Evaluation'],
    accentColor: '#D97706',
    build: () => {
      const ts = Date.now();
      const subjectId = `subj-pack-hist-${ts}`;
      const noteId = `note-pack-hist-${ts}`;
      const nowIso = new Date().toISOString();
      return {
        subject: {
          id: subjectId,
          name: 'Modern World History',
          color: '#D97706',
          icon: 'book',
          examDate: futureDate(18),
          examTitle: 'Modern History Essay Exam',
          syllabus:
            'Industrial Revolution Causes & Impact, Urbanization, Labor Movements, Primary Source Analysis, Essay Structure',
        },
        notes: [
          {
            id: noteId,
            subjectId,
            folder: 'Essay Foundations',
            title: 'Industrial Revolution: Causes, Turning Points & Essay Framework',
            tags: ['history', 'essays', 'timelines'],
            isFavorite: true,
            splitSource: null,
            updatedAt: nowIso,
            blocks: [
              {
                id: `b-${ts}-1`,
                type: 'heading',
                content: 'Why Britain Industrialized First (1760–1840)',
              },
              {
                id: `b-${ts}-2`,
                type: 'paragraph',
                content:
                  'Four converging advantages sparked rapid industrialization: accessible coal and iron deposits, navigable rivers and canals, capital from overseas trade, and patent protections that rewarded mechanical innovation like James Watt’s steam engine.',
              },
              {
                id: `b-${ts}-3`,
                type: 'callout',
                calloutTone: 'tip',
                content:
                  'A+ Essay Formula: Claim + Specific Historical Evidence + Counter-Perspective + Link Back to Thesis.',
              },
              {
                id: `b-${ts}-4`,
                type: 'checklist',
                content: 'Run practice thesis through Essay Grader before submission',
                checked: false,
              },
            ],
          },
        ],
        flashcards: [
          {
            id: `fc-${ts}-1`,
            subjectId,
            noteId,
            cardType: 'basic',
            front: 'Name three geographic or economic advantages that helped Britain industrialize first.',
            back: 'Abundant coal/iron near waterways, capital from Atlantic trade, and strong property/patent institutions.',
            subtopic: 'Industrial Revolution',
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 0,
            lapses: 0,
            nextReviewAt: nowIso,
          },
        ],
      };
    },
  },
];
