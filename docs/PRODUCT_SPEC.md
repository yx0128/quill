# Product specification

Version 1.0.0 · desktop-first · local single-user.

## Problem

Researchers accumulate papers across publishers and cite them from notes, PDFs, and
spreadsheets. Reference managers are heavy and cloud-bound; note apps do not model
quote roles or literature matrices. Quill is a small, fast workspace where the
library is a folder of Markdown files and the spreadsheets are always in sync.

## Personas

- **PhD candidate** building a literature review: needs quotes with page references
  and a synthesis draft.
- **Interdisciplinary researcher** comparing methods across fields: needs a matrix.
- **Data-minded academic** who lives in R/Python: needs CSV exports.
- **Privacy-conscious writer** who refuses SaaS lock-in: needs local flat files.

## Jobs to be done

1. “I have a DOI — save the paper in under ten seconds.”
2. “I found a sentence I will cite — capture it with page and purpose.”
3. “Show me every limitation quote across this topic.”
4. “Give me a literature-review outline with citations.”
5. “Let me open the whole library in Excel or pandas.”
6. “Find that quote even if I only remember a phrase.”

## Requirements → implementation

### 1. Storage (no database)

| Requirement | Implementation |
| --- | --- |
| `data/papers/<slug>.md` source of truth | `Library` serializes YAML + three sections; atomic writes. |
| Frontmatter fields | `id, title, authors, journal, year, doi, url, status, methodology, topics, keywords, date_added`. |
| Body sections | `## Key Takeaway / TL;DR`, `## Quotes`, `## Personal Notes`. |
| Quote page/role/keywords | Quote block metadata (`ID`, `Reference`, `Role`, `Keywords`) + blockquote. |
| `index.csv` sync | Regenerated after every mutation from `indexRows()`. |
| `quotes.csv` sync | Regenerated after every mutation from `quoteRows()`. |
| In-memory search index | Fuse rebuilt in `refresh()`; also exposed via `/api/search`. |

### 2A. Add paper

- Quick-add bar in the top bar (URL or DOI).
- `POST /api/extract`:
  - Highwire `citation_*`, Dublin Core, OpenGraph, JSON-LD.
  - Crossref for DOI; arXiv Atom for arXiv IDs; Crossref merge from HTML DOI.
  - Duplicate guard by DOI, normalized URL, fuzzy title.
- Editable preview form before saving, with status, methodology, topics, keywords,
  takeaway, notes.
- 403/paywall → clear warning + manual form prefilled with URL/DOI.
- Live duplicate re-check while editing title/DOI/URL.

### 2B. Quotes & annotation

- Add/edit/delete quotes in the paper drawer.
- Fields: text, page/section, role (5 values), quote keywords.
- “Copy formatted citation” per quote: `“quote” (Author et al., Year, p. X)`.
- Editable takeaway, notes, topics, keywords.
- Paper status can be changed from the drawer header.

### 2C. Citations & export

- APA 7, IEEE, BibTeX per paper, copy buttons.
- Bulk `library.bib`.
- Synthesis Markdown for selected papers or a topic/keyword filter.
- CSV downloads for papers and quotes.

### 2D. Search, filters, views

- Global fuzzy search across metadata, takeaways, and quote text.
- Facets: status, methodology, topic, author, journal, keyword, quote role.
- Three views:
  - **Papers:** cards with status, methodology, TL;DR, quote count, topics.
  - **Quotes Feed:** quotes grouped by role (or flat when role-filtered), with paper
    attribution, page, keywords, copy-citation.
  - **Literature Matrix:** Paper (author, year) · Journal · Methodology · Key
    takeaway · Quote count · Status.
- Active filters are visible and clearable; result counts update.

### 3. Tech & UI

- Full-stack TypeScript: React/Vite + Fastify.
- `gray-matter`, `cheerio`, `papaparse`, `fuse.js`, `lucide-react`, Tailwind.
- Academic workspace aesthetic: warm paper palette, serif reading option, dark mode.
- Sidebar: navigation, status counters, topic/methodology quick filters, exports.
- Top bar: global search + URL/DOI quick add.
- Graceful failure for blocked publishers.

## Non-functional requirements

- **Performance:** initial load with 3 papers < 1 s locally; search filters as you
  type; writes complete in well under a second for a personal library.
- **Reliability:** a partial failure must not corrupt the Markdown source. CSVs can
  be rebuilt by restarting.
- **Portability:** Node 20+, no native modules, no external assets/fonts.
- **Accessibility:** keyboard-reachable controls, visible focus rings, semantic
  buttons, labelled inputs, Escape closes overlays, no colour-only status (badges
  include text).
- **Privacy:** no telemetry, no cloud storage, no accounts.

## Edge cases

| Case | Behaviour |
| --- | --- |
| Duplicate DOI/URL/title | Warning with link to the existing paper; saving is still allowed (“Save anyway”). |
| Publisher 403 | Manual form prefilled; warning explains the block. |
| No metadata found | Manual form; warning asks for completion. |
| DOI not in Crossref | Manual form with DOI link preserved. |
| Empty quote text | Rejected client- and server-side. |
| Empty title | Rejected client- and server-side (400). |
| Missing year | Stored `null`, exported as an empty cell. |
| Unknown enum in hand-edited file | Coerced to default. |
| Duplicate filenames | `-2`, `-3` suffix. |
| Delete last paper | Empty state with “Add your first paper”. |
| No matching filters | Empty state with “Clear filters”. |
| Export with empty selection | Exports current filtered view; if none, toast. |
| Topic/keyword synthesis with no matches | 400 with a clear error. |

## Success criteria

- Three seeded papers make every view meaningful immediately.
- All create/edit/delete paths leave `.md`, `index.csv`, and `quotes.csv` consistent.
- APA/IEEE/BibTeX output is copy-paste usable without manual cleanup.
- A researcher can add a DOI and capture a quote with page/role in under a minute.
- The app works with the network disconnected except for adding new papers.

## Out of scope (1.0)

PDF annotation, OCR, Zotero/EndNote sync, CSL citation styles, sharing, multi-user,
mobile apps, cloud backup, AI summarisation, and citation graph visualisation.
