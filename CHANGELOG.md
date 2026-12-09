# Changelog

All notable changes to Quill are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [1.0.0] — 2026-12-09

### Added

- Local-first paper library stored as Markdown with YAML frontmatter, no database.
- Automatic `index.csv` and `quotes.csv` synchronization after every mutation.
- In-memory Fuse.js search index on the server and an instant fuzzy client search.
- Add-paper quick bar supporting URLs, raw DOIs, DOI links, and arXiv IDs.
- Metadata extraction from `citation_*`/Dublin Core/OpenGraph/JSON-LD, with
  Crossref and arXiv API fallbacks and editable previews.
- Duplicate guard by DOI, normalized URL, and fuzzy title, with live re-checking.
- Graceful manual fallback when a publisher blocks scraping (403).
- Quote management with page/section reference, five role tags, and quote keywords.
- Copy-formatted-citation per quote and APA 7 / IEEE / BibTeX per paper.
- Bulk `library.bib`, `papers.csv`, `quotes.csv`, and synthesis Markdown exports.
- Papers, Quotes Feed, and Literature Matrix views.
- Faceted filtering by status, methodology, topic, author, journal, keyword, and
  quote role; active-filter clearing.
- Synthesis selection with a selection bar and topic/keyword-aware export.
- Light/dark theme and serif/sans reading font, persisted in localStorage.
- Deep links for `?view=` and `?paper=`, keyboard shortcuts (`/`, `n`, `Esc`).
- Three realistic seed papers with nine quotes.
- 31 Vitest tests and a 9-assertion zero-dependency Chrome smoke test.
- Professional documentation set, CI workflow, issue/PR templates, screenshots,
  and a reusable builder skill published separately.
- Static GitHub Pages demo (`VITE_STATIC_DEMO`) with browser persistence,
  Crossref/DataCite lookups, in-browser exports, and a labelled demo banner.

### Known limitations

- No PDF storage, Zotero sync, CSL styles, or multi-user support.
- Full library refresh on each mutation (optimised for personal libraries).
- Hand edits require a restart or another mutation to be indexed.

[1.0.0]: https://github.com/yx0128/quill/releases/tag/v1.0.0
