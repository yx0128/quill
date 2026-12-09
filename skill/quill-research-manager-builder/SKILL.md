---
name: quill-research-manager-builder
description: Build and ship a polished, local-first research paper and quote manager with React, TypeScript, Vite, Fastify, Markdown + CSV flat-file storage (no database), URL/DOI metadata extraction, quote role tags, APA/IEEE/BibTeX citations, fuzzy faceted search, three workspace views, synthesis export, tests, release docs, and GitHub publishing. Use when someone asks for a research library, paper manager, quote manager, literature matrix, literature-review workspace, Zotero-lite, or a from-scratch full-stack app that must avoid a database.
---

# Quill Research Manager Builder

A complete playbook for producing a **local-first research paper & quote manager**
in one session: working app, verified tests, professional docs, screenshots, two
GitHub repositories, a session-state file, and no database.

Reference implementation: <https://github.com/yx0128/quill>
Skill backup: <https://github.com/yx0128/quill-skill>

Use this skill when the user asks for:

- a research paper library, quote manager, or literature-review workspace;
- a Zotero-lite / Mendeley-lite / “my research notes” app;
- a literature matrix or systematic-review comparison table;
- a full-stack TypeScript app with **flat-file storage only** (explicit ban on
  SQLite/Postgres/Mongo/Supabase/Firebase);
- an app that extracts paper metadata from URLs/DOIs and exports BibTeX.

## Outcome

Leave behind:

1. A new project under `~/Projects/<name>`.
2. React 18 + TypeScript + Vite + Tailwind UI, Fastify 5 backend.
3. `data/papers/*.md` with YAML frontmatter as the source of truth, plus
   `data/index.csv` and `data/quotes.csv` regenerated after every mutation.
4. URL/DOI/arXiv extraction (HTML meta → Crossref → arXiv → manual fallback),
   duplicate guard, editable preview.
5. Quote CRUD with page/section, role tag, keywords, formatted citation copy.
6. APA 7 / IEEE / BibTeX, bulk `.bib`, synthesis `.md`, CSV downloads.
7. Fuzzy global search + faceted filters + Papers / Quotes Feed / Literature Matrix.
8. Light/dark, serif/sans, desktop-first, accessible, keyboard shortcuts.
9. 30+ Vitest tests and a 9+ assertion headless-browser smoke test.
10. README, AGENTS handoff, product spec, architecture, data format, API, design
    system, QA, reproduction, state format, contributing/security/conduct/changelog,
    CI, templates, screenshots.
11. `STATE.md` with measured wall-clock time, token buckets, cost, model, credits.
12. App repo + skill-backup repo, CI green.

## Non-negotiables

Lock these before coding:

- **No database.** No SQLite/Postgres/Mongo/Dexie/IndexedDB/Firebase/Supabase for
  library data. localStorage only for theme/font preferences.
- **Markdown is canonical.** CSV files are derived and regenerated atomically after
  every create/edit/delete.
- **One file per paper**, named from the title at creation; never renamed on edit.
- **Stable IDs** (`p_`/`q_` + hex) and stable quote IDs stored in the Markdown.
- **Exact CSV columns**:
  - index: `id,title,authors,journal,year,doi,url,status,methodology,topics,keywords,quote_count,file_path`
  - quotes: `quote_id,paper_id,paper_title,authors,year,page,role_tag,keywords,quote_text`
- **Duplicate guard** by DOI → normalized URL → fuzzy title.
- **Publisher block = manual fallback**, never a lost paste or a 500.
- **Three views** and **role-tagged quotes** are required product surfaces.
- **Desktop-first**, verify 1440×900 and 1280×720.
- **No web fonts, no telemetry, no outbound requests except explicit extraction.**
- **Local-only server** bound to `127.0.0.1`.

## Stack

| Layer | Choice |
| --- | --- |
| UI | React 18, TypeScript, Vite 5, Tailwind 3.4, lucide-react |
| Search | fuse.js 7 (client + server indexes) |
| API | Fastify 5, `@fastify/static`, zod 3 |
| Markdown | gray-matter 4 |
| HTML parsing | cheerio 1 |
| CSV | papaparse 5 |
| Runtime | Node 20+ via `tsx` |
| Tests | Vitest 2 + a zero-dependency Chrome DevTools smoke script |

Do not add a router or global state library; `App.tsx` state is enough and keeps
the build small.

## Phase 0 — Recon and de-risk

1. Check `node -v`, `npm -v`, `gh auth status`, `ls ~/Projects`, git config.
2. Look for prior attempts. Do not silently reuse a mismatched folder.
3. Note the OpenCode session ID and metrics early (see Phase 7).
4. **Keychain discipline:** read the GitHub token once into a 0600 temp file; use
   `GH_TOKEN` and an inline credential helper. Never call `gh auth token` in a loop.
5. Check Chrome availability for screenshots/smoke.

## Phase 1 — Scaffold

```bash
mkdir -p ~/Projects/<name> && cd ~/Projects/<name>
git init -b main
mkdir -p src/{components,lib} shared server/__tests__ scripts docs public \
  .github/{workflows,ISSUE_TEMPLATE} skill/quill-research-manager-builder
npm install react react-dom fastify @fastify/static gray-matter cheerio \
  papaparse fuse.js lucide-react zod
npm install -D typescript vite @vitejs/plugin-react @types/react @types/react-dom \
  @types/node @types/papaparse tailwindcss@3 postcss autoprefixer tsx vitest concurrently
```

Create `tsconfig.json` (strict, noEmit, includes `src/server/shared`), Vite config
with `/api` proxy → `:4318`, Tailwind config with CSS-variable colors and
`darkMode: 'class'`, PostCSS config, `index.html` with an inline theme bootstrap,
`.gitignore`, `.editorconfig`, `.nvmrc`.

## Phase 2 — Contract and storage (highest risk first)

1. `shared/types.ts`: statuses, methodologies, quote roles, `Quote`, `Paper`,
   `PaperDraft` (quotes accept `Partial<Quote>`), duplicate/extract/stats types.
2. `server/storage.ts`:
   - normalization helpers (DOI, URL, title, year, dates, enums);
   - `parseMarkdown` tolerant of hand edits and missing IDs;
   - `serializePaper` with deterministic frontmatter + three sections + numbered
     quote blocks;
   - `indexRows`/`quoteRows` and PapaParse unparse;
   - `Library` with `init`, `refresh`, serialized mutation queue, atomic writes,
     CRUD, quote CRUD, duplicate guard, stats, search, export reads;
   - seed only when `papers/` is empty.
3. `server/seed-data.ts`: three real papers, nine short quotes, varied statuses,
   methodologies, topics, and roles so every view/matrix cell is meaningful.
4. Prove it: create → read `.md` → parse back → CSVs correct; update keeps filename;
   delete removes rows.

**Do not start the UI until this is tested.**

## Phase 3 — Extraction and citations

`server/extract.ts`:

- Detect DOI, arXiv ID, or URL.
- Fetch with 12 s timeout, 4 MB cap, descriptive UA, public-address guard.
- Parse `citation_title/author/journal_title/publication_date/doi`, Dublin Core,
  OpenGraph, JSON-LD, `<title>`, DOI regex.
- Crossref first for DOIs; arXiv Atom for IDs; merge Crossref into HTML results.
- Return a manual result with a warning for 401/403/timeouts/empty metadata.
- Always compute duplicates at the end.

`server/citations.ts`:

- Name parsing (comma form, suffixes, hyphenated initials).
- APA 7, IEEE, BibTeX with escaping/unique keys, in-text quote citation.
- Synthesis Markdown: frontmatter, overview table, per-paper APA + metadata +
  takeaway + quotes + notes.

Unit-test these with fixtures and mocked `fetch`; never hit the network in tests.

## Phase 4 — API

`server/app.ts` exports `buildApp({ library, serveStatic, distDir })`.

- Zod schemas for paper/quote/extract/synthesis; arrays accept arrays or
  semicolon/comma strings; year accepts number/string/null.
- Routes: health, papers CRUD, quote CRUD, extract, duplicates, CSV/BibTeX exports,
  synthesis, search, citations.
- Error mapping: Zod 400 with details, 404, extraction statuses, generic 500.
- Downloads set `content-disposition`; CSVs `nosniff`.
- Production static serving + SPA fallback (`?view=`, `?paper=`).
- Bind `127.0.0.1:4318`, body limit 2 MB.

Write `app.inject` tests before the UI. This catches schema/route drift early.

## Phase 5 — Frontend

Order:

1. `index.css` tokens + component classes.
2. `lib/api.ts`, `lib/format.ts`, `lib/filters.ts`.
3. Primitives: Highlight, Tags, Modal, Toast, EmptyState.
4. Shell: Sidebar (nav, status counters, topic/method chips, export links),
   TopBar (search + URL/DOI quick add), FilterBar (status + facet selects + clear).
5. Views: PaperCard/PapersView, QuotesView (grouped by role unless filtered),
   MatrixView (sticky first column, takeaway clamp, quote count, status).
6. AddPaperModal: extracting state → editable form → live duplicate re-check →
   “Save anyway”; preserve URL/DOI on failure.
7. PaperDetail drawer: citations, metadata/takeaway/notes editing, quote editor,
   copy buttons, delete confirmation.
8. App: snapshot, Fuse + substring fallback, filters, facets, selection, exports,
   theme/font, toasts, deep links, mobile drawer.

Keep views presentational. Use `useCallback` for `notify`/refresh to avoid
re-triggering the add-modal effect. Avoid StrictMode if it causes duplicate
extraction requests in dev.

UI notes that worked:

- Warm paper palette (`#FAF9F6` / `#17181A`), terracotta accent, serif reading font.
- One primary action per surface; read-first detail with click-to-edit blocks.
- Role colors: accent/emerald/sky/amber/violet.
- Three paper columns at ≥1280 px; quote feed capped at ~896 px.
- Selection checkboxes appear on hover/focus and stay when selected.

## Phase 6 — Verify

```bash
npm run typecheck
npm test                    # 31
npm run build
NODE_ENV=production npm start &
npm run smoke               # 9/9
```

The smoke test must use a throwaway Chrome profile + `--password-store=basic
--use-mock-keychain`, drive the real UI over CDP, and delete its smoke paper by DOI
in `finally`. Useful CDP helpers:

- set controlled inputs via the native prototype setter + `input`/`change` events;
- yield ~200 ms before clicking submit;
- match buttons with exact text, then `startsWith` (sidebar counters append digits);
- guard modal opening with `if (!document.querySelector('#add-title'))`.

Screenshots (1440×900): papers, quotes (`?view=quotes`), matrix (`?view=matrix`),
detail (`?paper=<id>`), dark mode (set localStorage + reload). Also check 1280×720.

## Phase 7 — Docs, state, publishing

Write the full release doc set (see `references/release-checklist.md`), especially:

- **README** with hero/banner, features, quick start, storage sample, scripts, docs.
- **AGENTS.md** with invariants, file map, extension recipes, pitfalls, publishing.
- **docs/REPRODUCTION.md** so another agent can rebuild from zero.
- **docs/DATA_FORMAT.md** exact Markdown/CSV contract.
- **docs/API.md**, **ARCHITECTURE.md**, **PRODUCT_SPEC.md**, **DESIGN_SYSTEM.md**,
  **QA.md**, **STATE_FORMAT.md**.
- **STATE.md** with measured time/tokens/cost/model and the SQL to reproduce.

Metrics (OpenCode 2.4.x):

```bash
sqlite3 -readonly ~/.local/share/opencode/opencode.db "
SELECT id,title,version,model,cost,tokens_input,tokens_output,tokens_reasoning,
       tokens_cache_read,tokens_cache_write,
       datetime(time_created/1000,'unixepoch'),
       datetime(time_updated/1000,'unixepoch')
FROM session_v2 WHERE id='ses_…';"
```

Publish without Keychain storms:

```bash
umask 077; gh auth token > "$TMPDIR/gh_token_project"   # once
export GH_TOKEN="$(cat "$TMPDIR/gh_token_project")"
gh repo create <user>/<app> --public --source=. --remote=origin --push
# later pushes:
git -c credential.helper= \
  -c credential.helper='!f() { echo username=x-access-token; echo password=$GH_TOKEN; }; f' \
  push origin main
```

Confirm CI green and the skill backup repo is public.

## Phase 8 — Turn the session into this skill

- Install at `~/.claude/skills/quill-research-manager-builder/`.
- Copy it into `skill/` in the app repo for discoverability.
- Publish a standalone backup repo (`<app>-skill`).
- Keep references short and actionable; do not paste the whole app.

## Acceptance checklist

- [ ] Typecheck clean; 30+ tests pass; production build succeeds.
- [ ] Browser smoke passes and cleans up.
- [ ] Every mutation leaves `.md`, `index.csv`, `quotes.csv` consistent.
- [ ] DOI, arXiv, HTML, 403, and duplicate paths verified.
- [ ] Three views, facets, search, citations, exports work.
- [ ] Dark/light + serif/sans persist.
- [ ] 1440×900 and 1280×720 checked; screenshots committed.
- [ ] Docs complete; AGENTS.md enough to continue cold.
- [ ] STATE.md measured; credits to OpenCode + model.
- [ ] App + skill repos public; CI green; no secrets.

## References

- `references/data-model.md` — Markdown/CSV contracts and parser rules.
- `references/api-contract.md` — endpoints and payloads.
- `references/qa-checklist.md` — automated + manual verification.
- `references/pitfalls.md` — traps already paid for.
- `references/release-checklist.md` — docs, publishing, state.
- `scripts/smoke.mjs` — working CDP smoke test to adapt.
