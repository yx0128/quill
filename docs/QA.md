# Quality assurance

## Environment used for the 1.0.0 verification

- macOS (Apple Silicon), Node `v26.13.1`, npm `11.20.0`.
- Google Chrome (headless new) for screenshots and the browser smoke test.
- Production bundle served by Fastify at `http://127.0.0.1:4318`.

## Automated checks

| Suite | Command | Result |
| --- | --- | --- |
| Strict typecheck | `npm run typecheck` | clean |
| Unit/integration (Vitest) | `npm test` | **31 / 31 passing** |
| Production build | `npm run build` | Vite 5.4.21, 1600 modules, 246 KB JS / 34.7 KB CSS |
| Browser smoke (Chrome CDP) | `npm run smoke` | **9 / 9 assertions passing** |
| Pages demo smoke | `QUILL_URL=http://localhost:4173/quill/ npm run smoke` | **10 / 10 assertions passing** |

### Vitest breakdown

- `server/__tests__/storage.test.ts` (8): Markdown + CSV creation, disk round-trip,
  stable filenames, quote CRUD/export sync, delete cleanup, duplicate detection,
  seeding, stats + search.
- `server/__tests__/citations.test.ts` (7): APA author lists, APA punctuation,
  IEEE authors/title comma, BibTeX escaping/keys/uniqueness, in-text quote
  citations, synthesis outline.
- `server/__tests__/extract.test.ts` (8): Highwire meta tags, OpenGraph/Dublin Core,
  DOI in URL, JSON-LD, SSRF rejection, empty input, 403 manual fallback, Crossref.
- `server/__tests__/api.test.ts` (8): health/empty library, CRUD, validation,
  quotes, downloads, synthesis, duplicates, 404.

### Browser smoke assertions

`scripts/smoke.mjs` launches Chrome with a throwaway profile, mock keychain, and a
dedicated DevTools port. It drives the real UI and cleans up by DOI.

1. Papers view renders the seeded library.
2. Global search narrows to the jagged-frontier paper.
3. Add-paper modal saves and closes.
4. Quote editor saves and renders the quote in the detail drawer.
5. Detail drawer exposes APA, IEEE, and BibTeX citations.
6. Quotes feed includes the new quote.
7. Literature matrix lists the new paper with methodology.
8. Delete removes the paper and returns to the library.
9. Cleanup leaves the library at its baseline size.

Run it against a production server:

```bash
npm run build
NODE_ENV=production npm start &
npm run smoke
```

Run the same harness against the static demo (adds a persistence assertion):

```bash
npm run build:pages
npm run preview:pages &
QUILL_URL=http://localhost:4173/quill/ npm run smoke
```

## Manual verification checklist

### Storage

- [x] Add a paper → one new `data/papers/*.md`, one new `index.csv` row, matching
      `quotes.csv` rows for its quotes.
- [x] Edit title/status → file name unchanged, frontmatter + CSV updated.
- [x] Add quote → Markdown quote block + `quotes.csv` row.
- [x] Edit quote role/text → both updated.
- [x] Delete quote → block and CSV row removed.
- [x] Delete paper → Markdown file gone, both CSVs no longer reference it.
- [x] Restart server → library identical, CSVs regenerated.
- [x] Hand-edit a file → restart shows the edit; missing IDs are generated.
- [x] Duplicate DOI/URL/title → warning shown; saving still works.

### Extraction

- [x] Raw DOI (`10.1126/science.adh2586`) → Crossref title/authors/journal/year.
- [x] arXiv URL (`https://arxiv.org/abs/2301.12345`) → arXiv title/authors/DOI.
- [x] Publisher URL with meta tags → title/authors/venue/DOI.
- [x] Publisher 403 → manual form with URL preserved and warning.
- [x] Duplicate DOI from extraction → warning in the modal.
- [x] Private URL (`http://127.0.0.1`) → rejected.
- [x] Garbage input → clear validation error.

### UI

- [x] Three views render with seeded data.
- [x] Search highlights matches; quote-text search finds quotes.
- [x] Facets compose (status + topic + role, etc.); clear resets.
- [x] Add modal fields editable; duplicate warning lists existing paper with link.
- [x] Detail drawer: status change, metadata edit, takeaway edit, notes edit.
- [x] Quote add/edit/delete; copy formatted citation.
- [x] APA/IEEE/BibTeX copy buttons; bulk `.bib` download.
- [x] CSV downloads return correct content.
- [x] Synthesis export (selection bar and sidebar) downloads Markdown.
- [x] Light/dark toggle persists after reload.
- [x] Serif/sans reading toggle persists.
- [x] Deep links `?view=quotes`, `?view=matrix`, `?paper=<id>` work.
- [x] Keyboard: `/`, `n`, `Esc`.
- [x] Mobile drawer opens/closes at <1024 px.

### Visual QA

- [x] 1440×900 papers, quotes, matrix, detail, and dark mode captured.
- [x] 1280×720 layout checked (no horizontal page scroll, filter bar wraps).
- [x] No console errors during smoke (`Runtime.exceptionThrown` not observed).
- [x] Long titles wrap without overflow; long quotes use full line height.
- [x] Empty states readable with zero papers and with filters that match nothing.

## Screenshots

| File | Frame |
| --- | --- |
| `docs/screenshot-papers.png` | 1440×900, papers grid |
| `docs/screenshot-quotes.png` | 1440×900, quote feed |
| `docs/screenshot-matrix.png` | 1440×900, literature matrix |
| `docs/screenshot-detail.png` | 1440×1300, paper detail drawer |
| `docs/screenshot-1280x720.png` | 1280×720 responsive check |
| `docs/screenshot-dark.png` | 1440×900, dark mode |

## Known limitations

- Rebooting or restarting is required to reflect hand edits made while the server is
  running (there is no file watcher).
- No CSL styles, volume/issue/pages fields, or italic formatting in plain-text
  citations.
- Fuzzy title duplicate detection can miss very short or heavily reworded titles.
- Full refresh reads every Markdown file per mutation; fine for personal libraries,
  not benchmarked beyond a few thousand papers.
- Browser smoke assumes the seeded 3-paper demo library and uses title/DOI text
  selectors; update it if demo content changes.
- SSRF protection is hostname-pattern based, not DNS-rebinding-proof. Keep the
  server on localhost.

## Regression protocol

1. `npm run typecheck`
2. `npm test`
3. `npm run build`
4. Start production server, `npm run smoke`
5. Confirm `git status` contains no stray data files or tokens.
6. Refresh screenshots if visual output changed.
