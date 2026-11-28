# Beyond Earth Study

A calm, fast study desk that keeps your notes, math, exam practice, and AI tutor in one place — so you don't have to juggle seven tabs at 2 a.m.

**[Open the Live App](https://ais-pre-t6kmp6i3wipquu2wubzc56-893466956009.asia-east1.run.app)** · **[Jump Straight into the Workspace](https://ais-pre-t6kmp6i3wipquu2wubzc56-893466956009.asia-east1.run.app/workspace)**

---

## Why this exists

Studying usually gets messy fast: lecture notes in one app, homework questions in another, a timer on your phone, and a half-finished cheat sheet right before the exam.

Beyond Earth Study brings those pieces together into one focused workspace that works smoothly on phones, tablets, and laptops — with clean math formatting, dark and bright themes, and zero clutter.

---

## Try it in 2 minutes

Open the [live workspace](https://ais-pre-t6kmp6i3wipquu2wubzc56-893466956009.asia-east1.run.app/workspace) and click through a quick real-world flow:

- [ ] Press `Ctrl + K` (or `⌘ + K`) to jump anywhere — notes, tools, focus timer, or export.
- [ ] Drag the edge of the **AI Study Buddy** panel to make it as wide or narrow as you like.
- [ ] Ask the buddy a question about your current note, or switch on **Hint Mode** so it nudges you instead of spoiling the answer.
- [ ] Open **Study Planner**, pick a weak topic, and click **Practice in Teach-to-Learn** to explain it back in your own words.
- [ ] Switch atmospheres (*Clean Paper*, *Alpine Dawn*, *Warm Library*, *Midnight Aurora*) or toggle **Dark / Bright** mode.

---

## What's inside (click to explore)

<details open>
<summary><strong>Notes, Math & Capture</strong> — write cleanly, drop in files, never fight formatting</summary>
<br />

- Structured block editor for headings, interactive checklists, callouts, syntax-highlighted code, tables, and crisp KaTeX math (`$...$` and `$$...$$`).
- Drag and drop `.md` or `.txt` files straight in — tables, code blocks, math, and checkboxes stay intact.
- Multi-tab note bar, split view, undo/redo history, and a Capture modal for scanning note photos or transcribing lecture audio.

</details>

<details>
<summary><strong>Problem Solver & Live Research</strong> — clear steps, real sources</summary>
<br />

- Paste a math, physics, CS, or science problem to walk through numbered steps, copy the final answer in one click, or save the solution as a note.
- Fact-check claims with grounded web sources and drop the summary directly into whatever note you're editing.

</details>

<details>
<summary><strong>Exam Prep</strong> — Teach-to-Learn, Mock Exams & 1-Page Cheat Sheets</summary>
<br />

- **Teach-to-Learn (Feynman Mode):** explain a concept like you're teaching a friend and get instant feedback on clarity and missing gaps.
- **Mock Exam Simulator:** timed practice tests built from your own notes, automatically graded with explanations.
- **1-Page Cheat Sheet:** compress a subject into key formulas, definitions, comparisons, and exam traps — ready to copy as Markdown or print to PDF.

</details>

<details>
<summary><strong>Planning, Formulas & Essays</strong> — keep the busywork out of your way</summary>
<br />

- **Study Planner & Memory Tricks:** day-by-day countdown schedules, weak-spot tracking, and custom mnemonics.
- **Formula Vault:** pulls formulas, definitions, and code snippets across your notes into one searchable library with one-click copy.
- **Essay Grader:** load your current note in one click, check it against a rubric, and copy formatted APA, MLA, or IEEE citations.

</details>

<details>
<summary><strong>Focus & Offline Support</strong> — built for real study sessions</summary>
<br />

- Built-in Pomodoro focus timer and ambient soundboard.
- Installable as a PWA on desktop and mobile with offline support, safe-area layout handling, and Android TWA readiness.
- Full email & password accounts with encrypted sessions so your notes stay synced across devices.

</details>

---

## Handy shortcuts

| Shortcut | What it does |
| :--- | :--- |
| `Ctrl / ⌘ + K` | Command palette — jump to any note or tool |
| `Ctrl / ⌘ + Enter` | Run / submit inside Solver, Research, Grader, Teach-to-Learn, or Imports |
| `Ctrl / ⌘ + Z` | Undo note edit (`Shift` to redo) |
| `Enter` / `Shift + Enter` | Send chat message / new line |

---

## Run it locally

You'll need **Node.js 20+** and a **Groq API key** for the AI tools.

```bash
npm install
cp .env.example .env
npm run dev
```

Then open `http://localhost:3000`.

<details>
<summary><strong>Environment variables, build & test commands</strong></summary>
<br />

Add your keys to `.env`:

```env
GROQ_API_KEY=your_key_here

# Optional PostgreSQL / Cloud SQL settings for persistent multi-device accounts
SQL_HOST=
SQL_PORT=5432
SQL_USER=
SQL_PASSWORD=
SQL_DB_NAME=

NODE_ENV=development
PORT=3000
```

Useful scripts:

```bash
npm run lint     # TypeScript check
npm run build    # Production bundle
npm start        # Run production server (set NODE_ENV=production)
```

Run unit tests:

```bash
npx tsx --test src/utils/workspaceHelpers.test.ts src/utils/markdownParser.test.ts src/server/groqChatHelpers.test.ts
```

</details>

<details>
<summary><strong>Under the hood</strong></summary>
<br />

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, KaTeX, Lucide Icons
- **Backend:** Express (`server.ts`) handling `/api/auth/*`, `/api/workspace/*`, and server-side streaming `/api/ai/*` routes (API keys never touch the browser)
- **Storage & Auth:** Drizzle ORM + PostgreSQL (with local fallback), `scrypt` password hashing, and `HttpOnly` session cookies
- **Mobile & Offline:** `vite-plugin-pwa` with Workbox caching and `/.well-known/assetlinks.json` support

</details>

---

Made for calmer study sessions and better exam days.  
**[Try Beyond Earth Study →](https://ais-pre-t6kmp6i3wipquu2wubzc56-893466956009.asia-east1.run.app)**
