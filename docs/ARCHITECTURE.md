# Architecture

## Goals

1. **Zero database operations.** A researcher can open the library in Finder,
   `grep`, Git, Excel, R, or Python without Quill.
2. **Instant interaction.** No network round-trips for search/filter after load.
3. **Recoverable metadata.** A blocked publisher must never lose what the user
   pasted or force a blank form.
4. **One deployable process.** The production server serves the SPA and the API.

## System context

```text
┌────────────────────────────── browser ──────────────────────────────┐
│ React 18 + Vite + Tailwind                                          │
│  App.tsx ── Fuse.js index ── filters/facets ── views                │
│      │                                                              │
│      └── src/lib/api.ts ── fetch /api/*                             │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ HTTP (localhost)
┌───────────────────────────────▼─────────────────────────────────────┐
│ Fastify 5 (server/app.ts)                                           │
│  Zod validation · error mapping · static dist/ · downloads          │
│      │                     │                    │                   │
│      ▼                     ▼                    ▼                   │
│  Library              extract.ts           citations.ts             │
│  (storage.ts)         cheerio/fetch         pure formatters         │
│      │                                                              │
│      ▼                                                              │
│  data/papers/*.md  ──refresh()──►  in-memory Paper[] + Fuse         │
│      │                              │                               │
│      └──────────────────────────────┴──► data/index.csv             │
│                                            data/quotes.csv          │
└─────────────────────────────────────────────────────────────────────┘
```

Outbound network calls happen only on explicit extraction: publisher HTML,
`api.crossref.org`, `export.arxiv.org`. Everything else is local.

## Backend

### `Library` (server/storage.ts)

The single mutation boundary. Responsibilities:

- **Init/seed:** create `data/papers/`, seed three papers if empty.
- **Parse:** `gray-matter` frontmatter + custom section/quote parser.
- **Serialize:** deterministic Markdown, atomic writes.
- **CRUD:** create/update/delete papers; add/update/delete quotes.
- **Derived state:** refresh all papers, sort, rebuild the Fuse index, rewrite both
  CSVs every time.
- **Duplicate guard:** DOI → URL → fuzzy title, with normalized comparisons.
- **Stats:** counts by status plus ranked topics/methodologies/authors/journals.
- **Concurrency:** one promise queue serializes all mutations.

`refresh()` is O(number of files) and reads every Markdown file. For a personal
library (hundreds to low thousands of papers) this is comfortably fast and keeps
the code auditable. If a library grows to tens of thousands, the plan is a
mtime-based cache and incremental CSV rows — not a database.

### Why Fastify

Small surface, schema-free routing, `inject()` for fast HTTP tests, and static
serving via one plugin. Express would also work; Fastify keeps boot time and
dependencies low.

### Why `tsx` instead of a compiled server

The server is small and Node-native. `tsx` avoids a second build pipeline and keeps
ESM imports clean. `vite build` handles the client. Production runs
`NODE_ENV=production tsx server/index.ts` after `npm run build`.

### Extraction pipeline

```text
input
  ├─ normalize → DOI? arXiv? URL?
  ├─ DOI → Crossref (12 s timeout)
  ├─ arXiv → Atom API
  ├─ URL → fetch → cheerio meta map
  │        ├─ citation_title / citation_author / citation_journal_title / …
  │        ├─ Dublin Core, OpenGraph, JSON-LD
  │        ├─ DOI regex in URL or HTML
  │        └─ Crossref merge if DOI found
  └─ any failure → manual result + preserved URL/DOI + warning
```

Publisher blocks are a normal outcome, not an exception. The UI opens the editable
form with duplicates already computed.

### Citation formatting

Pure functions in `server/citations.ts`:

- `splitName` handles `First Last`, `Last, First`, suffixes (`Jr`, `III`), and
  hyphenated given names.
- APA 7 author lists, year, title, journal, DOI link.
- IEEE author initials, quoted title, venue, year, DOI.
- BibTeX with escaping, stable keys, and deduplicating suffixes.
- Synthesis Markdown with overview table, per-paper sections, quotes, notes.

Formatting is intentionally conservative: no external CSL engine, no attempt to
rewrite title case, no italics in plain-text exports.

## Frontend

### State ownership

`App.tsx` owns:

- `papers` + `stats` (server snapshot)
- `view` (`papers` | `quotes` | `matrix`), synced to `?view=`
- `query`, `filters`, `selection`
- `selectedId` (detail drawer), synced to `?paper=`
- theme/font preference (localStorage)
- toasts and modal state

Views receive filtered data and callbacks; they do not fetch. The detail drawer
fetches its own `/api/papers/:id` for citations and local form state, then calls
`onChanged` so the parent snapshot stays fresh.

### Search

Two indexes over the same data:

- **Client:** `useMemo(new Fuse(...))` over the full paper objects plus a lowercase
  substring fallback (`matchesQuery`) so exact quoted phrases still match.
- **Server:** rebuilt in `Library.refresh()`, exposed at `/api/search` and used for
  duplicate-title scoring.

Both use threshold 0.35 / ignoreLocation. Keep key lists aligned when adding fields.

### Filtering

`src/lib/filters.ts` is pure and testable:

- `buildFacets` → ranked topics, methodologies, authors, journals, keywords.
- `applyFilters` → status, methodology, topic, author, journal, keyword, role.
- `collectQuotes` → flattened quotes for the feed, with role and query narrowing.

Facets are computed from the full library, not the filtered subset, so counts stay
stable while filtering.

### Styling

Tailwind with CSS variables (`--paper`, `--ink`, `--accent`, …) switched by a `.dark`
class on `<html>`. A `.sans-reading` class swaps `--font-reading`. Reading text uses
`font-reading` (Iowan/Palatino/Georgia); UI chrome uses a system sans stack. No web
fonts, no runtime CSS fetch.

### Deep links

`?view=quotes`, `?view=matrix`, and `?paper=p_…` are read on boot and kept in sync
with `history.replaceState`. They make screenshots and handoffs reproducible.

## Static GitHub Pages demo

Pages serves static assets only. Rather than pretending the full-stack app runs
there, `src/lib/api.ts` switches on `VITE_STATIC_DEMO` to a browser adapter:

```text
React workspace (unchanged)
   │
   ├─ server build: fetch /api/* ── Fastify ── data/*.md + CSV
   └─ pages build:  staticApi ── localStorage ── in-browser CSV/BibTeX/synthesis
```

- Seed data comes from `server/seed-data.ts`; citations are reused from the pure
  `server/citations.ts` module.
- Crossref (DOI) and DataCite (arXiv DOI) are CORS-enabled and used directly.
  Publisher HTML and the arXiv Atom API are not browser-accessible; those paths
  fall back to a manual form with the link preserved.
- Exports are generated with PapaParse and downloaded as blobs.
- `vite.config.ts` sets `base: '/quill/'` in `pages` mode; `index.html` uses
  `%BASE_URL%` for the favicon.
- A banner and “Browser demo storage” labels make the persistence difference
  explicit; “Reset demo data” clears the localStorage key.
- The local app remains the source-of-truth implementation; the demo shares types,
  citations, filters, and UI but not the storage layer.

## Data flow: create a paper

1. UI posts the editable form to `POST /api/papers`.
2. Zod normalizes arrays, year, enums.
3. `Library.createPaper` normalizes, generates ID + date, chooses a unique slug,
   serializes and atomically writes `data/papers/<slug>.md`.
4. `refresh()` rereads all files, sorts, rebuilds Fuse, rewrites `index.csv` and
   `quotes.csv`.
5. Response includes the paper + citations.
6. UI refreshes the library snapshot and opens the new paper.

## Data flow: delete

1. `DELETE /api/papers/:id`.
2. `Library.deletePaper` unlinks the file, then `refresh()`.
3. Response includes the new paper list and stats so the client can update without
   an extra request (the UI still refreshes for consistency).

## Error handling

- Zod errors → 400 with field details.
- Missing paper/quote → 404.
- Extraction blocks → 200 manual result with `warning` (400/413/504 for invalid
  input, oversized pages, upstream timeouts).
- Unexpected server errors → 500 with a generic message; details stay in the server
  log (not logged by default in this build).
- Client fetch wrapper turns non-2xx into `ApiError` and surfaces the server message
  in toasts/forms.

## Security posture

- Binds to `127.0.0.1`; no auth, no CORS opening, no remote telemetry.
- Extraction refuses private/local targets to reduce SSRF.
- 4 MB page cap, 12 s timeout, 2 MB request body.
- No HTML from publishers is rendered; only parsed text is stored.
- User Markdown is rendered as plain text in React (no `dangerouslySetInnerHTML`).
- Downloads set `nosniff` on CSV.

## Trade-offs

| Decision | Benefit | Cost |
| --- | --- | --- |
| Full refresh on mutation | Simple, self-healing, CSVs always correct | O(n) disk reads per write |
| Markdown canonical, CSV derived | Perfect for humans and scripts | CSV edits are overwritten |
| Client-side Fuse | Instant, no per-keystroke HTTP | Full library sent to browser |
| No auth | Zero friction locally | Must not be exposed publicly |
| Stable filenames | Links survive title edits | Slug can look stale |
| Plain-text citations | Portable, no CSL dependency | No italics/volume fields |

## Future work (deliberate non-goals for 1.0)

- PDF storage and text extraction.
- CSL styles / Zotero sync.
- Multi-user or cloud sync.
- Incremental index for very large libraries.
- Tag autocomplete and merge tools.
- Full-text highlight-to-quote browser extension.
