# Quill

**A fast, local-first research library for papers, quotes, and literature synthesis.**
No database. Every paper is a Markdown file you own.

[![CI](https://github.com/yx0128/quill/actions/workflows/ci.yml/badge.svg)](https://github.com/yx0128/quill/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-7C5537.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A520-4A6754.svg)](package.json)
[![Tests](https://img.shields.io/badge/tests-31%20unit%20%2B%209%20browser-4A6754.svg)](docs/QA.md)
[![No database](https://img.shields.io/badge/storage-flat%20files-7C5537.svg)](docs/DATA_FORMAT.md)

![Quill banner](docs/banner.svg)

Quill is a desktop-first academic workspace for saving papers, extracting metadata
from a URL or DOI, collecting highlighted quotes with role tags, and exporting a
literature review draft. It runs on your machine, stores everything in
`data/papers/*.md` + two CSV files, and never needs an account or a database.

![Papers view](docs/screenshot-papers.png)

## Live demo

**[Open the static Quill demo →](https://yx0128.github.io/quill/)**

GitHub Pages cannot run the Fastify server, so the hosted demo is a deliberate
static adapter: the same React workspace and three seed papers, with edits saved
in **your browser’s localStorage** instead of Markdown files. The local app in this
repository remains the real flat-file product. In the demo, DOI lookups use
Crossref and arXiv IDs use DataCite (both CORS-enabled); publisher-page scraping
falls back to manual entry. CSV/BibTeX/synthesis exports are generated in-browser.

![Static GitHub Pages demo](docs/screenshot-pages-demo.png)


## What it does

- **Add by URL or DOI.** Paste an arXiv, PubMed, Crossref, Nature, SSRN, IEEE, or
  publisher link. Quill reads `citation_*`/Dublin Core/OpenGraph tags and falls back
  to Crossref or the arXiv API. Publisher blocks (403) degrade to a prefilled
  manual form instead of losing your input.
- **Duplicate guard.** DOI, normalised URL, and fuzzy-title checks warn you before
  a second copy enters the library.
- **Quotes with context.** Quote text, page/section reference, a role
  (`Core Claim`, `Empirical Evidence`, `Methodology`, `Limitation / Gap`,
  `Definition`), and quote-level keywords.
- **One-click citations.** APA 7, IEEE, BibTeX per paper; a formatted in-text
  quote citation per quote; bulk `library.bib` export.
- **Three ways to read the library.** Paper cards, a quote feed grouped by role,
  and a systematic-review-style literature matrix.
- **Instant faceted search.** Titles, authors, journals, DOI, topics, keywords,
  takeaways, and full quote text. Fuse.js fuzzy search runs client-side; the
  server keeps its own in-memory index.
- **Synthesis export.** Select papers (or filter by topic/keyword) and download a
  clean Markdown literature-review outline with citations, takeaways, quotes, and
  notes.
- **Excel/R/Python ready.** `index.csv` and `quotes.csv` are re-synced on every
  create, edit, and delete.
- **Light/dark + serif/sans.** Built for long reading sessions. Preferences persist.

| Literature matrix | Quote feed | Paper detail |
| --- | --- | --- |
| ![Matrix](docs/screenshot-matrix.png) | ![Quotes](docs/screenshot-quotes.png) | ![Detail](docs/screenshot-detail.png) |

Dark mode:

![Dark mode](docs/screenshot-dark.png)

## Quick start

Requirements: **Node.js 20+** (22 LTS recommended), npm 10+.

```bash
git clone https://github.com/yx0128/quill.git
cd quill
npm install
npm run dev        # API on :4318, UI on http://127.0.0.1:5173
```

Open <http://127.0.0.1:5173>. Three sample papers are seeded on first launch.

Production build:

```bash
npm run build
NODE_ENV=production npm start   # http://127.0.0.1:4318
```

The API binds to `127.0.0.1` only. Data lives in `./data`; set
`QUILL_DATA_DIR=/path/to/library` to use another folder. Set `PORT` to change the
port (default `4318`).

## How storage works

```text
data/
├── papers/
│   ├── experimental-evidence-on-the-productivity-effects-of-generative.md
│   ├── artificial-intelligence-and-the-modern-productivity-paradox-a-cl.md
│   └── navigating-the-jagged-technological-frontier-field-experimental.md
├── index.csv     # master spreadsheet view
└── quotes.csv    # every quote, flattened
```

The Markdown file is the **source of truth**. YAML frontmatter holds metadata;
three `##` sections hold the takeaway, quotes, and personal notes:

```markdown
---
id: p_0fededeeb7
title: Experimental evidence on the productivity effects of generative AI
authors:
  - Shakked Noy
  - Whitney Zhang
journal: Science
year: 2023
doi: 10.1126/science.adh2586
status: read
methodology: Empirical
topics:
  - AI & Work
date_added: '2024-01-12'
---
## Key Takeaway / TL;DR

...

## Quotes

### Quote 1
- **ID:** q_noy01
- **Reference:** p. 1
- **Role:** Core Claim
- **Keywords:** productivity, writing quality

> Access to the AI assistant increased the number of documents …

## Personal Notes

...
```

Full schema and parser rules: [`docs/DATA_FORMAT.md`](docs/DATA_FORMAT.md).

## Feature details

### Metadata extraction

`POST /api/extract` accepts a URL, raw DOI (`10.xxxx/...`), DOI link, or arXiv ID.
Resolution order:

1. Crossref for any detected DOI.
2. arXiv Atom API for arXiv IDs.
3. Publisher HTML — Highwire `citation_*`, Dublin Core, OpenGraph, JSON-LD,
   DOI regex — with a Crossref merge when the page exposes a DOI.
4. Manual fallback with a preserved URL/DOI and a human-readable warning.

Private/local network addresses are refused to reduce SSRF risk. Pages over 4 MB
are not parsed. Requests time out after 12 s.

### Search and filters

Global search is fuzzy (Fuse.js) and also falls back to substring matching so
quoted phrases still resolve. Facets: reading status, methodology, topic, author,
journal, keyword, and quote role. All filters compose. The active filter count is
shown and can be cleared in one click.

### Exports

- `GET /api/export/papers.csv` → `quill-papers.csv`
- `GET /api/export/quotes.csv` → `quill-quotes.csv`
- `GET /api/export/library.bib` → BibTeX for the whole library
- `POST /api/export/synthesis` → Markdown outline for selected papers or a
  topic/keyword filter

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus global search |
| `n` | Focus the quick-add URL/DOI field |
| `Esc` | Close the detail drawer, modal, or editor |

## Development

```bash
npm run dev          # API + Vite with hot reload
npm run typecheck    # strict TypeScript, no emit
npm run test         # 31 Vitest tests (storage, citations, extraction, API)
npm run build        # typecheck + production bundle
npm run start        # serve dist + API in production mode
npm run smoke        # 9 headless-browser assertions (server must be running)
npm run seed         # ensure data dirs + CSVs exist
```

The browser smoke test launches Chrome with a throwaway profile and mock keychain,
so it does not touch the macOS Keychain. See [`docs/QA.md`](docs/QA.md).

## Project structure

```text
quill/
├── server/
│   ├── app.ts          # Fastify routes
│   ├── index.ts        # production/dev entry
│   ├── storage.ts      # Markdown CRUD, CSV sync, search index, duplicate guard
│   ├── extract.ts      # HTML/Crossref/arXiv metadata extraction
│   ├── citations.ts    # APA, IEEE, BibTeX, synthesis Markdown
│   ├── seed-data.ts    # three starter papers
│   └── __tests__/      # 31 tests
├── shared/types.ts     # contract shared by server and client
├── src/
│   ├── App.tsx         # workspace state and routing
│   ├── components/     # sidebar, top bar, views, detail drawer, modals
│   └── lib/            # API client, filters, formatting
├── data/               # your library (committed as demo content)
├── docs/               # product, architecture, data, API, design, QA, state
├── scripts/smoke.mjs   # zero-dependency headless browser test
├── skill/              # reusable builder skill backup
└── STATE.md            # measured build time, tokens, cost, credits
```

## Documentation

| Document | What it covers |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Handoff for AI agents: invariants, commands, extension guide, pitfalls |
| [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) | Product requirements and behaviour |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System design, data flow, decisions |
| [`docs/DATA_FORMAT.md`](docs/DATA_FORMAT.md) | Markdown/YAML and CSV contracts |
| [`docs/API.md`](docs/API.md) | HTTP API reference |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) | Palette, typography, components, a11y |
| [`docs/REPRODUCTION.md`](docs/REPRODUCTION.md) | Rebuild this project from scratch |
| [`docs/QA.md`](docs/QA.md) | Test matrix, browser smoke, manual checks |
| [`docs/STATE_FORMAT.md`](docs/STATE_FORMAT.md) | How the session metrics were measured |
| [`STATE.md`](STATE.md) | This build’s measured time/tokens/cost |

## Principles

1. **Files over databases.** Human-readable, diffable, backup-friendly.
2. **Local over cloud.** No account, no telemetry, no remote storage.
3. **Fast over clever.** Files are parsed into memory once; search is instant.
4. **Portable over proprietary.** Markdown, CSV, BibTeX.
5. **Fail soft.** Blocked publishers and bad metadata still produce an editable form.

## Credits

Built with [OpenCode](https://opencode.ai) and the `opencode-go/deepseek-v4.1-flash`
model. See [`STATE.md`](STATE.md) for the full session accounting and
[`skill/`](skill/) for the reusable build playbook, also published at
[yx0128/quill-skill](https://github.com/yx0128/quill-skill).

## License

[MIT](LICENSE) © 2026 Quill contributors.
