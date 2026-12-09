# AGENTS.md — build & handoff guide

> **Audience:** an AI coding agent (or a new maintainer) picking this project up cold.
> Read this before changing storage, the API, or the data files. It records the
> invariants that are easy to break and the traps already found.

## 1. What this repository is

Quill 1.0.0 is a local-first research paper and quote manager:

- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS + Fuse.js + lucide-react.
- **Backend:** Fastify 5 + `tsx`, same process serves the API and the built SPA.
- **Storage:** Markdown files with YAML frontmatter (`data/papers/*.md`) as the
  source of truth, plus generated `data/index.csv` and `data/quotes.csv`.
- **No database.** Ever. No SQLite, Postgres, Mongo, Supabase, Firebase, IndexedDB
  for library data, or localStorage for papers. localStorage is used only for theme
  and reading-font preference.
- **Runtime:** Node ≥ 20 (developed on Node 26), npm.

```
browser ── /api /* ──► Fastify (server/app.ts, :4318)
                        │
                        ├─ Library (server/storage.ts) ── data/papers/*.md
                        │        ├─ gray-matter parse/serialize
                        │        ├─ in-memory array + Fuse index
                        │        └─ regenerate index.csv / quotes.csv
                        ├─ extract.ts (cheerio + Crossref/arXiv fetch)
                        └─ citations.ts (APA/IEEE/BibTeX/synthesis)
```

## 2. Golden rules

1. **Markdown is canonical.** Never write library state only to CSV or memory.
   Mutations go through `Library` in `server/storage.ts`, which writes the `.md`
   file atomically and then calls `refresh()`.
2. **CSV files are derived.** Do not accept writes to `index.csv`/`quotes.csv`.
   They are regenerated after every mutation. Keep the exact column order.
3. **Refresh rebuilds the search index and both CSVs.** If you add a mutation
   method, call `await this.refresh()` before returning (inside the write queue).
4. **IDs, not titles, identify records.** `p_` + 10 hex chars; `q_` + 10 hex chars.
   Quote IDs are stable and stored in the Markdown metadata.
5. **Filenames are stable.** The file is named from the title at creation and is
   *not* renamed when the title changes. `index.csv.file_path` is the only mapping.
6. **No secrets, no telemetry, no remote persistence.** The local app writes only
   to `data/`; the only outbound requests are metadata lookups triggered by an
   explicit Add action. The **GitHub Pages demo** is a separate, clearly labelled
   adapter that persists to browser localStorage because Pages has no server.
   Never make the local backend depend on localStorage or the demo adapter.
7. **Keep the shared contract in sync.** `shared/types.ts` is imported by both
   server and client. Server validation lives in `server/app.ts` (Zod).
8. **Strict TypeScript.** `npm run typecheck` must pass with no `any` escapes.
9. **Tests before publish.** `npm test` (31) and `npm run smoke` (9, server must be
   running from a production build). Update counts in README/QA if they change.
10. **Desktop-first.** Verify 1440×900 and 1280×720. Do not break the mobile drawer.

## 3. Commands

```bash
npm install
npm run dev            # API :4318 + Vite :5173 (proxy /api)
npm run typecheck      # tsc --noEmit, strict
npm run test           # Vitest: storage, citations, extraction, API
npm run build          # typecheck + vite build → dist/
npm run start          # NODE_ENV=production is required for static serving
npm run smoke          # Chrome CDP browser test; server must be running
npm run seed           # create data dirs and sync CSVs
```

Data directory: `QUILL_DATA_DIR` (default `./data`). Port: `PORT` (default `4318`).

## 4. File map

| Path | Responsibility |
| --- | --- |
| `shared/types.ts` | `Paper`, `Quote`, statuses, methodologies, roles, extract result, stats. |
| `server/storage.ts` | `Library`: init/seed, parse/serialize, CRUD, CSV sync, Fuse index, duplicates, stats. |
| `server/app.ts` | Fastify routes, Zod validation, downloads, static serving, error handler. |
| `server/index.ts` | Boot: library init + listen on `127.0.0.1`. |
| `server/extract.ts` | URL/DOI/arXiv resolution, meta-tag parsing, SSRF guard, manual fallback. |
| `server/citations.ts` | APA 7, IEEE, BibTeX, in-text quote citation, synthesis Markdown. |
| `server/seed-data.ts` | Three realistic sample papers (9 quotes) used on first boot. |
| `src/App.tsx` | View/filter/selection/detail state, deep links `?view=`, `?paper=`. |
| `src/components/` | Sidebar, TopBar, FilterBar, 3 views, PaperDetail drawer, AddPaperModal, UI primitives. |
| `src/lib/filters.ts` | Facet counts and composable filtering; quote collection. |
| `src/lib/format.ts` | Author formatting, list parsing, clipboard, quote citation. |
| `src/lib/api.ts` | Typed fetch wrapper, export downloads, static-demo switch. |
| `src/lib/demo-api.ts` | Browser-only adapter for GitHub Pages: localStorage store, Crossref/DataCite extraction, client exports. |
| `scripts/smoke.mjs` | Zero-dependency Chrome DevTools Protocol smoke test. |

## 5. Storage contract (must not drift)

### Markdown

Frontmatter keys, in this order:
`id, title, authors, journal, year, doi, url, status, methodology, topics,
keywords, date_added`.

Body headings exactly:
`## Key Takeaway / TL;DR`, `## Quotes`, `## Personal Notes`.

Each quote block:

```markdown
### Quote 1
- **ID:** q_ab12cd34ef
- **Reference:** p. 14
- **Role:** Empirical Evidence
- **Keywords:** trust, automation

> Quoted text, one `> ` line per source line.
```

The parser (`parseMarkdown`) is intentionally tolerant: missing sections, missing
IDs, and hand edits should not crash. IDs are generated if absent. Unknown
status/methodology/role values are coerced to defaults (`to-read`, `Other`,
`Core Claim`).

### CSV columns

`index.csv`:
`id,title,authors,journal,year,doi,url,status,methodology,topics,keywords,quote_count,file_path`

`quotes.csv`:
`quote_id,paper_id,paper_title,authors,year,page,role_tag,keywords,quote_text`

Multi-value fields use `; ` inside a CSV cell (PapaParse quotes when needed).
`file_path` is relative to `data/`, e.g. `papers/slug.md`. `year` may be empty.
Always write files with `\n` newlines and a trailing newline.

### Ordering

Papers are sorted by `date_added` descending, then title. CSV row order follows
that. Quote rows follow paper order, then in-paper quote order.

### Atomicity and concurrency

- Every `.md`/CSV write uses `write tmp → rename`.
- All mutations are serialized through `Library.writeQueue` (`enqueue`).
- `refresh()` reads all files, sorts, rebuilds Fuse, then writes both CSVs.
- Do not call mutation methods outside `Library`; direct `fs` writes bypass the queue.

## 6. API surface

See `docs/API.md` for payloads. Summary:

```
GET    /api/health
GET    /api/papers                → { papers, stats }
GET    /api/papers/:id            → { paper, citations }
POST   /api/papers                → 201 { paper, citations }
PUT    /api/papers/:id            → { paper, citations }
DELETE /api/papers/:id            → { ok, papers, stats }
POST   /api/papers/:id/quotes     → 201 { paper }
PUT    /api/papers/:id/quotes/:quoteId
DELETE /api/papers/:id/quotes/:quoteId
POST   /api/extract               → ExtractResult (never 500 for publisher blocks)
GET    /api/duplicates?doi&url&title&exclude
GET    /api/export/papers.csv
GET    /api/export/quotes.csv
GET    /api/export/library.bib
POST   /api/export/synthesis      → text/markdown download
GET    /api/search?q=
```

Validation errors return `400 { error: "Validation failed", details: [...] }`.
Unknown records return `404 { error: "..." }`. Extraction failures that are
recoverable return a manual result with `warning`, not an exception.

## 7. How to extend safely

### Add a metadata field

1. Add it to `Paper` and `PaperDraft` in `shared/types.ts`.
2. Parse it in `parseMarkdown`, serialize it in `serializePaper`, normalize it in
   `normalizeDraft`/`updatePaper`.
3. Add the Zod field in `server/app.ts`.
4. Decide whether it belongs in `index.csv`; if yes, update `INDEX_COLUMNS`,
   `indexRows`, and `docs/DATA_FORMAT.md`.
5. Show/edit it in `AddPaperModal` and `PaperDetail` (meta form).
6. Add a storage round-trip test and an API test.
7. Existing files without the field must still parse (use a default).
8. Update `docs/DATA_FORMAT.md` and the sample in README.

### Add an endpoint

1. Add Zod schema near the other schemas in `server/app.ts`.
2. Use `library` methods; never read `data/` directly from a route.
3. Return JSON for API calls; set `content-disposition` for downloads.
4. Add a `buildApp` inject test in `server/__tests__/api.test.ts`.
5. Document in `docs/API.md`.

### Add a view

1. Extend `View` in `src/components/Sidebar.tsx` and the nav array.
2. Add the component under `src/components/`.
3. Render it in `App.tsx`; derive data from `filtered`/`quoteRows` so facets still
   apply.
4. Support `?view=...` in the initial state and the URL-sync effect.
5. Verify Fuse search, empty state, and 1280 px layout.

### Change search

- Server index: `Library.refresh()` (duplicate detection and `/api/search`).
- Client index: `App.tsx` `useMemo(new Fuse(...))` plus `matchesQuery` fallback.
- Keep both key lists roughly aligned. If you add a field, add it in both places.
- Fuse threshold is `0.35`; substring fallback prevents quoted-phrase misses.

## 8. Testing strategy

| Layer | File | What it proves |
| --- | --- | --- |
| Storage | `server/__tests__/storage.test.ts` | Markdown round-trip, CSV sync, quote CRUD, delete, duplicates, stats, seed. |
| Citations | `server/__tests__/citations.test.ts` | APA/IEEE/BibTeX edge cases, unique keys, in-text quote citations, synthesis. |
| Extraction | `server/__tests__/extract.test.ts` | Meta tags, OpenGraph, JSON-LD, DOI in URL, SSRF rejection, 403 fallback, Crossref. |
| HTTP | `server/__tests__/api.test.ts` | Create/read/update/delete, validation, quotes, downloads, synthesis, 404s. |
| Browser | `scripts/smoke.mjs` | Real UI: search, add modal, quote editor, citations, feed, matrix, delete. |

Tests must not touch `data/`; they create temp dirs via `mkdtemp` and remove them.
The browser smoke uses a dedicated Chrome profile and deletes its smoke paper by
DOI in a `finally` block.

## 9. Pitfalls already found

- **PapaParse trailing newline.** Parsing a CSV that ends with `\n` yields one
  empty row. Tests must use `skipEmptyLines: true` or filter blank rows.
- **Stable filenames.** Do not regenerate the slug on edit; links and `file_path`
  would break.
- **Frontmatter dates.** Quote `date_added` as a string (`'2024-01-12'`), otherwise
  js-yaml may parse it as a `Date`; normalize with `isoDate()` anyway.
- **DOI normalisation.** Strip `https://doi.org/`, `doi:`, casing, and trailing
  punctuation (`.,;`). Otherwise duplicate detection misses.
- **Crossref input.** URI-encode the DOI, including `/`. Set a descriptive
  User-Agent. Time out at 12 s.
- **Cheerio XML namespaces.** Selector `arxiv\:journal_ref` is fragile; use a
  regex on the Atom payload (current implementation).
- **React controlled inputs in browser tests.** Set values through the native
  prototype setter and dispatch `input`/`change`, then yield ~200 ms before
  clicking submit so React commits state.
- **Modal double-open races.** Guard with `if (!document.querySelector('#add-title'))`
  in automation; never click “Add paper” twice.
- **Sidebar nav text.** Counters make `textContent` like `Papers3`; match with
  `startsWith` or an aria-label, not exact equality.
- **Keychain prompts.** Do not run repeated `gh auth token` calls or use git’s
  `gh` credential helper in loops. Read the token once into a 0600 temp file and
  pass `GH_TOKEN`/`GIT_ASKPASS`. See §11.
- **Production static serving.** `npm start` sets `NODE_ENV=production`; without
  it, Fastify does not register `dist/`. In dev, use the Vite proxy.
- **SSRF guard.** It pattern-blocks localhost/private IPv4/`.local`. It is not a
  full DNS-rebinding defence; keep the server bound to `127.0.0.1`.
- **Data in git.** `data/` is committed intentionally (demo library). Users who
  want a private library should fork and remove it, or set `QUILL_DATA_DIR` to a
  folder outside the repo.
- **Static demo ≠ local app.** `VITE_STATIC_DEMO=true` (`.env.pages`, mode `pages`)
  switches `src/lib/api.ts` to `staticApi`. Pages has no filesystem or Fastify;
  edits live in localStorage. Do not use the demo adapter in server builds, and do
  not claim the Pages demo writes Markdown files.
- **Pages base path.** The repo is served at `/quill/`; `vite.config.ts` sets that
  base in `pages` mode. Changing the repository name requires updating the base.
- **Browser CORS.** Crossref and DataCite allow browser requests; arXiv’s Atom API
  does not. The demo routes arXiv IDs through DataCite and falls back to manual
  entry for publisher pages.

### Static GitHub Pages demo

- Build: `npm run build:pages` (`.env.pages` sets `VITE_STATIC_DEMO=true`, base
  `/quill/`). Preview: `npm run preview:pages`.
- `src/lib/api.ts` exports `IS_STATIC_DEMO` and switches `api` to `staticApi`.
- `src/lib/demo-api.ts` seeds from `server/seed-data.ts`, persists papers under
  `quill-static-demo-v1`, reuses `server/citations.ts`, and generates CSV/BibTeX/
  synthesis downloads in the browser.
- UI labels switch to “Browser demo storage”; a banner explains the limitation and
  offers “Reset demo data”.
- Workflow: `.github/workflows/pages.yml` builds and deploys `dist/` with Pages.
- Smoke: `QUILL_URL=http://localhost:4173/quill/ npm run smoke` (auto-detects the
  static mode; 10 assertions).
- Never put the GitHub token in the Pages build; the demo requires no secrets.

## 10. Recreating this project from scratch

The complete prompt-to-app sequence, file order, and acceptance checks are in
[`docs/REPRODUCTION.md`](docs/REPRODUCTION.md). Read it with this file. The short
version:

1. Scaffold Vite React TS + Tailwind; add Fastify, gray-matter, cheerio, papaparse,
   fuse.js, zod, lucide-react.
2. Write `shared/types.ts`, then `server/storage.ts` (the hardest part), then seed
   data, then extraction and citations.
3. Build the API with `buildApp` inject tests.
4. Build the UI with data flowing from `App.tsx`; keep views presentational.
5. Verify: typecheck → 31 tests → build → production server → browser smoke →
   screenshots (1440×900, 1280×720, dark).
6. Write docs, STATE.md, skill; publish app + skill repos; confirm CI green.

## 11. Publishing without Keychain prompts

The repo was published with `gh` authenticated via macOS Keychain. To avoid
repeated prompts, obtain the token **once**:

```bash
umask 077
gh auth token > "$TMPDIR/gh_token_quill"   # one prompt at most
export GH_TOKEN="$(cat "$TMPDIR/gh_token_quill")"
gh repo create yx0128/quill --public --source=. --remote=origin --push
```

For later pushes, bypass the configured `gh auth git-credential` helper:

```bash
git -c credential.helper= \
    -c credential.helper='!f() { echo username=x-access-token; echo password=$GH_TOKEN; }; f' \
    push origin main
```

Never commit the token, embed it in a remote URL, or echo it into logs.

## 12. Session accounting

`STATE.md` records wall-clock time, token buckets, provider cost, model, and the
SQL to reproduce them. The query targets the `session_v2` table in
`~/.local/share/opencode/opencode.db` (OpenCode 2.4.x). See
[`docs/STATE_FORMAT.md`](docs/STATE_FORMAT.md). If you continue this project in a
new session, add a new row/section; do not overwrite the original measurement.

## 13. Definition of done for a change

- [ ] `npm run typecheck` clean.
- [ ] `npm test` all green.
- [ ] `npm run build` succeeds.
- [ ] `npm run smoke` 9/9 against the production server.
- [ ] Create/edit/delete a paper and confirm `.md`, `index.csv`, `quotes.csv` agree.
- [ ] No new network calls except explicit extraction.
- [ ] Docs updated (README/API/DATA_FORMAT as applicable).
- [ ] Screenshots refreshed if the UI changed.
- [ ] Keychain untouched; no secrets staged (`git diff --cached | grep -i token`).
