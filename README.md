# RESUME BUILDER

**Paste chaos. Export clarity.**  
A small studio for turning plain-text resumes and cover letters into **ATS-aware, recruiter-readable PDFs** — plus an optional **batch pipeline** for folks who apply like it’s a systems problem.

---

## The story (composite, but painfully familiar)

It was **2:47 a.m.** Somewhere between version nine and version ten of the same PDF, the truth landed: my résumé wasn’t failing because I lacked experience — it was failing because **formatting had become a second job**.

Different portals wanted different uploads. Some parsers mangled columns. Others silently punished “creative” layouts. My cover letter lived in three places — notes app, Google Doc, email draft — and **none of them matched** the PDF I finally attached. When I tried to batch tailor applications, I stopped being an engineer and became a **manual typesetting service**.

I didn’t want another subscription resume builder with neon gradients and mystery margins.  
I wanted something **boring in the best way**: predictable headings, honest typography, **facts preserved**, wording tightened without inventing accomplishments — and exports small enough to **email without apology**.

So I built this.

---

## What it does

### Web studio

1. **Paste raw text** (messy bullets, mixed sections, scattered links — fine).
2. **Structure + refine**
   - A **deterministic parser** always runs first (sections like `PROFILE`, `PROFESSIONAL EXPERIENCE`, etc.).
   - With **`OPENAI_API_KEY`** set (optional), a model can **polish language** using that structured baseline so facts stay grounded — not hallucinated.
3. **Preview** an ATS-minded layout (single-column, plain hierarchy, sensible type).
4. **Download compressed PDF** — rendered with **`@react-pdf/renderer`**, then passed through **`pdf-lib`** object streams for leaner files.

Cover letters follow the same rhythm: paste notes or a draft → structured letter → **PDF**.

### Batch mode (Excel + folders)

For multi-company workflows: point the CLI at an **Excel manifest** and a **storage root**. Each row resolves a folder (one company/application), reads **`resume.txt`** / **`cover_letter.txt`** (names configurable), generates PDFs, and writes them **back into that folder** — then moves on.

```bash
npm run batch-excel -- --excel ./applications.xlsx --base "/path/to/storage"
```

See column definitions and flags in the script header: [`scripts/batch-from-excel.ts`](scripts/batch-from-excel.ts).

---

## Why it’s built this way (design choices)

| Choice | Rationale |
|--------|-----------|
| **Plain headings & Helvetica PDFs** | Maximizes compatibility with parsers and human skim-reading. |
| **Server-side AI only** | API keys stay off the client; the browser never receives secrets. |
| **Heuristic baseline + optional AI** | You still get structure without a vendor bill — AI becomes enhancement, not a gate. |
| **Compressed PDF pass** | Keeps attachments lightweight for uploads and inboxes. |

---

## Tech stack

- **Next.js** (App Router) · **React** · **TypeScript** · **Tailwind CSS**
- **OpenAI** (optional) · **Zod** (schemas)
- **@react-pdf/renderer** + **pdf-lib** (PDF generation & compression)
- **xlsx** + **tsx** (batch spreadsheet ingestion)

---

## Getting started

```bash
git clone https://github.com/msv-codesync/RESUME-BUILDER-.git
cd RESUME-BUILDER-
npm install
```

Copy env template and add your key **only if** you want AI refinement:

```bash
cp .env.example .env.local   # if .env.example is present in your checkout
```

```env
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini    # optional override
```

Run locally:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Production build:

```bash
npm run build
npm start
```

---

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Local development server |
| `npm run build` | Production build |
| `npm run start` | Serve production build |
| `npm run lint` | ESLint |
| `npm run batch-excel -- --excel <file> --base <dir>` | Folder-by-folder PDF export from Excel |

Batch flags: `--sheet`, `--dry-run`, `--no-ai`, `--help`.

---

## Honest limitations

- **ATS compatibility is probabilistic** — parsers differ by vendor and configuration; this tool favors conservative layout, not magic guarantees.
- **AI cannot invent truth** — prompts aim to preserve facts; **you are responsible** for verifying every line before you ship it.
- **Batch mode expects filesystem access** — cloud-only storage must be synced or mounted locally unless you extend the script.

---

## Contributing

Issues and PRs welcome. If you extend parsers for new section labels or locales, please keep the heuristic path deterministic so the app works **without** an API key.

---

## License

No license file is bundled by default — add one (e.g. MIT) if you want explicit terms for reuse.

---

*The opening narrative is a **composite illustration** of common application friction — not a verbatim autobiography. The tool, however, is real.*
