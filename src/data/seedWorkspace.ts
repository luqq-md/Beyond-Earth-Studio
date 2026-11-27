import type { WorkspaceSnapshot } from '../types/workspace';

function offsetDateStr(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

/**
 * Rich pre-loaded seed workspace featuring 2 realistic subjects
 * ("Data Structures & Algorithms" and "Human Physiology") with structured blocks,
 * rendered LaTeX equations, code snippets, tables, exam-priority callouts,
 * SM-2 flashcards, quiz history, and 14-day study logs.
 */
export function createSeedWorkspace(): WorkspaceSnapshot {
  const today = offsetDateStr(0);

  return {
    profile: {
      displayName: 'Alex Rivera',
      streakDays: 6,
      xp: 680,
      theme: 'light',
      lastStudyDate: today,
    },
    subjects: [
      {
        id: 'subj-dsa',
        name: 'Data Structures & Algorithms',
        color: '#2E9E1B',
        icon: 'cpu',
        examDate: offsetDateStr(11),
        examTitle: 'CS204 Algorithms Midterm',
        syllabus:
          'Asymptotic Complexity, Binary Heaps, Shortest Paths (Dijkstra, Bellman-Ford), Dynamic Programming, Red-Black Trees, Topological Sort',
      },
      {
        id: 'subj-physio',
        name: 'Human Physiology',
        color: '#0284C7',
        icon: 'heart',
        examDate: offsetDateStr(18),
        examTitle: 'BIO310 Cardiorespiratory Exam',
        syllabus:
          'Hemoglobin-Oxygen Dissociation & Bohr Effect, Alveolar Ventilation, Cardiac Action Potentials, Nephron Countercurrent Multiplier',
      },
    ],
    notes: [
      {
        id: 'note-dijkstra',
        subjectId: 'subj-dsa',
        folder: 'Graph Algorithms',
        title: 'Dijkstra Shortest Path & Priority Queues',
        tags: ['graphs', 'greedy', 'midterm-core'],
        isFavorite: true,
        updatedAt: new Date().toISOString(),
        splitSource: {
          kind: 'youtube',
          url: 'https://www.youtube.com/watch?v=GazC3A4OQTE',
          title: 'Dijkstra Algorithm Lecture — MIT OCW',
          currentTime: 252,
        },
        blocks: [
          {
            id: 'b-d1',
            type: 'heading',
            content: '1. Greedy Relaxation Invariant',
          },
          {
            id: 'b-d2',
            type: 'paragraph',
            content:
              'Dijkstra’s algorithm finds single-source shortest paths in a weighted graph with strictly non-negative edge weights (w(u,v) >= 0). At each step, it pops the unvisited vertex u with minimum tentative distance d[u] from a min-priority queue and relaxes every outgoing edge.',
          },
          {
            id: 'b-d3',
            type: 'callout',
            calloutTone: 'exam',
            content:
              'Exam Priority: Dijkstra FAILS on negative edge weights because once a vertex is popped as finalized, a later negative edge could discover a shorter path. Use Bellman-Ford in O(VE) whenever negative edges exist.',
          },
          {
            id: 'b-d4',
            type: 'latex',
            content: 'T(V, E) = O\\big((V + E) \\log V\\big) \\quad \\text{with binary min-heap}',
          },
          {
            id: 'b-d5',
            type: 'anchor',
            anchorKind: 'youtube',
            anchorValue: '252',
            anchorLabel: '04:12 — Proof of greedy choice property via contradiction',
            content: 'Timestamp jump to greedy correctness proof',
          },
          {
            id: 'b-d6',
            type: 'code',
            language: 'typescript',
            content: `function relax(u: number, v: number, weight: number, dist: number[]) {
  if (dist[u] + weight < dist[v]) {
    dist[v] = dist[u] + weight;
    // Decrease-key or push lazy pair (dist[v], v) into min-heap
    return true;
  }
  return false;
}`,
          },
          {
            id: 'b-d7',
            type: 'table',
            content: 'Shortest Path Algorithm Comparison',
            rows: [
              ['Algorithm', 'Time Complexity', 'Negative Weights', 'Key Structure'],
              ['BFS (Unweighted)', 'O(V + E)', 'N/A', 'FIFO Queue'],
              ['Dijkstra (Binary Heap)', 'O((V + E) log V)', 'No', 'Min-Heap'],
              ['Bellman-Ford', 'O(V * E)', 'Yes (detects cycles)', 'Edge List'],
            ],
          },
          {
            id: 'b-d8',
            type: 'checklist',
            checked: true,
            content: 'Derive why Fibonacci heap lowers decrease-key amortized cost to O(1)',
          },
          {
            id: 'b-d9',
            type: 'checklist',
            checked: false,
            content: 'Practice counterexample graph where negative edges break Dijkstra',
          },
        ],
      },
      {
        id: 'note-dp',
        subjectId: 'subj-dsa',
        folder: 'Dynamic Programming',
        title: 'Optimal Substructure & Memoization Patterns',
        tags: ['dp', 'recurrence'],
        isFavorite: false,
        updatedAt: new Date().toISOString(),
        splitSource: null,
        blocks: [
          {
            id: 'b-dp1',
            type: 'heading',
            content: 'Two Pillars of Dynamic Programming',
          },
          {
            id: 'b-dp2',
            type: 'paragraph',
            content:
              'Dynamic programming applies when a problem exhibits overlapping subproblems and optimal substructure. Top-down memoization caches recursive calls on demand, whereas bottom-up tabulation fills states in topological dependency order.',
          },
          {
            id: 'b-dp3',
            type: 'latex',
            content: 'dp[i][w] = \\max\\big(dp[i-1][w],\\; v_i + dp[i-1][w - w_i]\\big)',
          },
          {
            id: 'b-dp4',
            type: 'callout',
            calloutTone: 'tip',
            content:
              'Definition — Optimal Substructure: An optimal solution to a problem contains optimal solutions to its subproblems. Always write the state definition in English before writing the recurrence.',
          },
        ],
      },
      {
        id: 'note-bohr',
        subjectId: 'subj-physio',
        folder: 'Respiratory System',
        title: 'Hemoglobin Oxygen Affinity & The Bohr Effect',
        tags: ['respiratory', 'biochem', 'high-yield'],
        isFavorite: true,
        updatedAt: new Date().toISOString(),
        splitSource: null,
        blocks: [
          {
            id: 'b-p1',
            type: 'heading',
            content: '1. Cooperative Binding & Sigmoidal Dissociation Curve',
          },
          {
            id: 'b-p2',
            type: 'paragraph',
            content:
              'Adult hemoglobin (HbA) is a tetramer that binds up to 4 O2 molecules cooperatively. Transition from the tense (T) deoxy state to the relaxed (R) oxy state produces a sigmoidal oxygen-hemoglobin dissociation curve with a normal P50 of approximately 27 mmHg.',
          },
          {
            id: 'b-p3',
            type: 'latex',
            content: '\\text{Hb}(\\text{O}_2)_4 + \\text{H}^+ \\rightleftharpoons \\text{HbH}^+ + 4\\text{O}_2',
          },
          {
            id: 'b-p4',
            type: 'callout',
            calloutTone: 'exam',
            content:
              'Exam Priority (1904 Christian Bohr): Metabolically active tissues release CO2 and H+, lowering blood pH and shifting the dissociation curve RIGHT (higher P50, lower O2 affinity) so hemoglobin unloads oxygen precisely where demand peaks.',
          },
          {
            id: 'b-p5',
            type: 'table',
            content: 'Factors Shifting the O2-Hemoglobin Curve',
            rows: [
              ['Direction', 'Physiologic Triggers', 'Effect on P50', 'Oxygen Delivery'],
              ['Right Shift (CADET)', 'CO2 up, Acid (pH down), 2,3-BPG up, Exercise, Temp up', 'Increases', 'Enhanced unloading'],
              ['Left Shift', 'CO2 down, Alkalosis (pH up), Temp down, Fetal HbF', 'Decreases', 'Tighter binding'],
            ],
          },
          {
            id: 'b-p6',
            type: 'checklist',
            checked: false,
            content: 'Compare HbF gamma-subunit affinity for 2,3-BPG vs maternal HbA',
          },
        ],
      },
      {
        id: 'note-cardiac',
        subjectId: 'subj-physio',
        folder: 'Cardiovascular',
        title: 'Ventricular Action Potential & Plateau Phase',
        tags: ['cardiac', 'electrophysiology'],
        isFavorite: false,
        updatedAt: new Date().toISOString(),
        splitSource: null,
        blocks: [
          {
            id: 'b-c1',
            type: 'heading',
            content: 'Phases 0 through 4 of Ventricular Myocytes',
          },
          {
            id: 'b-c2',
            type: 'paragraph',
            content:
              'Phase 0 rapid depolarization is driven by fast voltage-gated Na+ influx. Phase 2 creates a prolonged plateau (~200 ms) balancing L-type Ca2+ influx against delayed rectifier K+ efflux, preventing tetanic contraction in cardiac muscle.',
          },
          {
            id: 'b-c3',
            type: 'latex',
            content: 'E_{\\text{ion}} = \\frac{RT}{zF} \\ln\\left(\\frac{[\\text{Ion}]_{\\text{out}}}{[\\text{Ion}]_{\\text{in}}}\\right)',
          },
          {
            id: 'b-c4',
            type: 'callout',
            calloutTone: 'info',
            content:
              'Definition — Absolute Refractory Period: Interval during which inactivated fast Na+ channels cannot reopen regardless of stimulus strength, safeguarding rhythmic pumping.',
          },
        ],
      },
    ],
    flashcards: [
      {
        id: 'fc-1',
        subjectId: 'subj-dsa',
        noteId: 'note-dijkstra',
        cardType: 'basic',
        front: 'Why does Dijkstra fail when a graph contains negative edge weights?',
        back: 'Dijkstra assumes the popped minimum-distance node is permanently optimal; a negative edge later in traversal can create an even shorter path to an already finalized vertex.',
        subtopic: 'Negative Edge Weights',
        easeFactor: 2.1,
        intervalDays: 1,
        repetitions: 1,
        lapses: 2,
        nextReviewAt: today,
      },
      {
        id: 'fc-2',
        subjectId: 'subj-dsa',
        noteId: 'note-dijkstra',
        cardType: 'cloze',
        front: 'With a binary min-heap, Dijkstra runs in {{c1::O((V + E) log V)}} time.',
        back: 'O((V + E) log V) — each edge triggers at most one heap insertion/decrease-key and each vertex is extracted once.',
        subtopic: 'Priority Queue Complexity',
        easeFactor: 2.5,
        intervalDays: 3,
        repetitions: 2,
        lapses: 0,
        nextReviewAt: today,
      },
      {
        id: 'fc-3',
        subjectId: 'subj-dsa',
        noteId: 'note-dp',
        cardType: 'basic',
        front: 'What are the two defining requirements for applying Dynamic Programming?',
        back: '1. Overlapping subproblems (same subproblems recomputed repeatedly) and 2. Optimal substructure (optimal solution builds from optimal sub-solutions).',
        subtopic: 'DP Fundamentals',
        easeFactor: 2.6,
        intervalDays: 4,
        repetitions: 3,
        lapses: 0,
        nextReviewAt: offsetDateStr(2),
      },
      {
        id: 'fc-4',
        subjectId: 'subj-physio',
        noteId: 'note-bohr',
        cardType: 'basic',
        front: 'How does increased tissue CO2 and lower pH shift the O2-hemoglobin curve?',
        back: 'Shifts the curve RIGHT (Bohr Effect), raising P50 and decreasing hemoglobin O2 affinity so oxygen unloads rapidly into working tissues.',
        subtopic: 'Bohr Shift Kinetics',
        easeFactor: 2.0,
        intervalDays: 1,
        repetitions: 1,
        lapses: 2,
        nextReviewAt: today,
      },
      {
        id: 'fc-5',
        subjectId: 'subj-physio',
        noteId: 'note-bohr',
        cardType: 'cloze',
        front: 'Right-shift triggers are remembered by CADET: CO2, Acid, {{c1::2,3-BPG}}, Exercise, and Temperature.',
        back: '2,3-BPG stabilizes the T (deoxy) conformation of adult hemoglobin.',
        subtopic: 'Allosteric Regulation',
        easeFactor: 2.4,
        intervalDays: 2,
        repetitions: 2,
        lapses: 1,
        nextReviewAt: today,
      },
      {
        id: 'fc-6',
        subjectId: 'subj-physio',
        noteId: 'note-cardiac',
        cardType: 'basic',
        front: 'Which opposing ion currents sustain Phase 2 (plateau) in ventricular myocytes?',
        back: 'Inward L-type Ca2+ current balanced against outward delayed-rectifier K+ current, preventing cardiac tetanus.',
        subtopic: 'Ventricular Plateau',
        easeFactor: 2.3,
        intervalDays: 1,
        repetitions: 1,
        lapses: 1,
        nextReviewAt: today,
      },
    ],
    quizAttempts: [
      {
        id: 'qa-1',
        subjectId: 'subj-dsa',
        noteId: 'note-dijkstra',
        scorePercent: 72,
        totalQuestions: 5,
        missedSubtopics: ['Negative Edge Weights', 'Fibonacci Heap Amortized Cost'],
        createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      },
      {
        id: 'qa-2',
        subjectId: 'subj-physio',
        noteId: 'note-bohr',
        scorePercent: 68,
        totalQuestions: 5,
        missedSubtopics: ['Bohr Shift Kinetics', 'Fetal Hemoglobin 2,3-BPG'],
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
    studyLogs: [
      { id: 'log-1', subjectId: 'subj-dsa', date: offsetDateStr(-13), minutes: 45, xpEarned: 60, activityType: 'notes' },
      { id: 'log-2', subjectId: 'subj-physio', date: offsetDateStr(-11), minutes: 35, xpEarned: 45, activityType: 'flashcards' },
      { id: 'log-3', subjectId: 'subj-dsa', date: offsetDateStr(-9), minutes: 60, xpEarned: 90, activityType: 'quiz' },
      { id: 'log-4', subjectId: 'subj-physio', date: offsetDateStr(-7), minutes: 50, xpEarned: 75, activityType: 'pomodoro' },
      { id: 'log-5', subjectId: 'subj-dsa', date: offsetDateStr(-5), minutes: 40, xpEarned: 65, activityType: 'feynman' },
      { id: 'log-6', subjectId: 'subj-physio', date: offsetDateStr(-4), minutes: 55, xpEarned: 80, activityType: 'notes' },
      { id: 'log-7', subjectId: 'subj-dsa', date: offsetDateStr(-3), minutes: 75, xpEarned: 110, activityType: 'exam' },
      { id: 'log-8', subjectId: 'subj-physio', date: offsetDateStr(-2), minutes: 30, xpEarned: 45, activityType: 'flashcards' },
      { id: 'log-9', subjectId: 'subj-dsa', date: offsetDateStr(-1), minutes: 50, xpEarned: 70, activityType: 'quiz' },
      { id: 'log-10', subjectId: 'subj-physio', date: today, minutes: 25, xpEarned: 40, activityType: 'pomodoro' },
    ],
  };
}
