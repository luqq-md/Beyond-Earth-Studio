<div align="center">

# Beyond Earth Study

**One calm desk for notes, math, exam prep, and an AI study buddy — so you can close those seven messy tabs.**

<br />

### [Launch Beyond Earth Study ↗](https://beyond-earth-studio-860121106254.asia-southeast1.run.app) &nbsp;&nbsp;·&nbsp;&nbsp; [Open the Workspace →](https://beyond-earth-studio-860121106254.asia-southeast1.run.app/workspace)

<sub>Live on laptop, tablet, and phone — no signup needed to try it, installable as an offline PWA.</sub>

<br />

<a href="https://beyond-earth-studio-860121106254.asia-southeast1.run.app/workspace">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/preview-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/preview-light.png" />
    <img alt="Beyond Earth Study workspace preview" src="./docs/preview-light.png" width="100%" />
  </picture>
</a>

<sub><i>Click the desk to open it live (preview adapts automatically to Bright or Dark mode).</i></sub>

</div>

---

## Why people actually keep it open

Studying usually falls apart when your notes live in one app, formulas in a random screenshot, practice questions in a PDF, and your timer on your phone.

Beyond Earth Study puts all of that on one fast, distraction-free desk. Drop in a Markdown file, write equations in clean LaTeX, drag the AI buddy wider when you need a walkthrough, and turn the same notes into a mock exam or a one-page cheat sheet before test day.

---

## What you can do in one click

| Focus | What it feels like |
| :--- | :--- |
| **Smart Notes & Math** | Write with headings, interactive checklists, code blocks, tables, and real KaTeX math. Drag-and-drop `.md` or `.txt` files straight in without breaking formatting. |
| **Resizable AI Study Buddy** | Drag the panel edge to any width. Ask about your current note, folder, or full subject — or flip on **Hint Mode** so it coaches you instead of handing over answers. |
| **Problem Solver & Fact-Check** | Walk through hard math, CS, or science problems step by step, copy final answers in one click, or fact-check claims with cited sources. |
| **Exam Prep That Sticks** | Explain concepts out loud in **Teach-to-Learn (Feynman Mode)**, take timed **Mock Exams** built from your own notes, or print a **1-Page Cheat Sheet**. |
| **Planner, Vault & Grader** | Turn weak spots straight into practice sessions, copy any saved formula from your **Formula Vault**, or load your current note into the **Essay Grader**. |
| **Built for Real Sessions** | Switch between *Clean Paper*, *Alpine Dawn*, *Warm Library*, and *Midnight Aurora*, toggle **Dark / Bright** mode, and start a Pomodoro focus timer with ambient sound. |

---

## See the 3D landing page & mobile desk

<table>
  <tr>
    <td width="72%" valign="top">
      <a href="https://beyond-earth-studio-860121106254.asia-southeast1.run.app">
        <img src="./docs/preview-landing.png" alt="Beyond Earth Study 3D interactive hero" width="100%" />
      </a>
      <p align="center"><sub>Interactive 3D hero & quick-start preview</sub></p>
    </td>
    <td width="28%" valign="top">
      <a href="https://beyond-earth-studio-860121106254.asia-southeast1.run.app/workspace">
        <img src="./docs/preview-mobile.png" alt="Beyond Earth Study mobile workspace" width="100%" />
      </a>
      <p align="center"><sub>Installable mobile PWA</sub></p>
    </td>
  </tr>
</table>

---

## Try this 60-second live tour

Open the [**live workspace**](https://beyond-earth-studio-860121106254.asia-southeast1.run.app/workspace) and try these five things:

- [ ] Hit `Ctrl + K` (or `⌘ + K`) to jump to any note, tool, focus timer, or export in two keystrokes.
- [ ] Click **AI Buddy** in the top-right and drag its left border to resize it smoothly.
- [ ] Toggle **Dark / Bright** mode in the top bar and switch atmospheres in **Focus**.
- [ ] Open **Study Planner → Topics to Practice** and click **Practice in Teach-to-Learn** on any weak spot.
- [ ] Open **1-Page Cheat Sheet** to generate a printable cram sheet or copy it as clean Markdown.

---

## Run it on your own machine (3 commands)

Requires **Node.js 20+** and a **Groq API key** (`GROQ_API_KEY`) for AI tools.

```bash
npm install
cp .env.example .env
npm run dev
```

Open **http://localhost:3000** — done.

<details>
<summary><strong>Handy keyboard shortcuts</strong></summary>
<br />

| Shortcut | Action |
| :--- | :--- |
| `Ctrl / ⌘ + K` | Open Command Palette |
| `Ctrl / ⌘ + Enter` | Submit inside Problem Solver, Research, Teach-to-Learn, Essay Grader, or Imports |
| `Ctrl / ⌘ + Z` | Undo note edit (`Shift` to redo) |
| `Enter` / `Shift + Enter` | Send AI Buddy message / add newline |

</details>

<details>
<summary><strong>Build, test & environment variables</strong></summary>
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

Scripts:

```bash
npm run lint     # TypeScript check
npm run build    # Production bundle
npm start        # Run production server (with NODE_ENV=production)
```

Unit tests:

```bash
npx tsx --test src/utils/workspaceHelpers.test.ts src/utils/markdownParser.test.ts src/server/groqChatHelpers.test.ts
```

</details>

<details>
<summary><strong>Under the hood</strong></summary>
<br />

- **UI & Motion:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Three.js, KaTeX
- **Server & AI:** Express (`server.ts`) with server-side `/api/ai/*` streaming proxies (keys never touch the browser)
- **Auth & Sync:** Email + password accounts with `scrypt` hashing, `HttpOnly` session cookies, rate limiting, and Drizzle ORM + PostgreSQL (with local fallback)
- **Offline & Mobile:** Installable PWA with Workbox caching, safe-area mobile layout, and `/.well-known/assetlinks.json` support for Android TWA

</details>

---

<div align="center">

Built for calmer study nights and sharper exam mornings.

**[Open Beyond Earth Study ↗](https://beyond-earth-studio-860121106254.asia-southeast1.run.app)**

</div>
