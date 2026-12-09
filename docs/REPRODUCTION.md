# Reproduction guide

> How to rebuild Quill from an empty folder — including the acceptance gates and the
> publishing steps. Written for a future AI agent or maintainer. The reference
> implementation is <https://github.com/yx0128/quill>.

## 0. Preconditions

- macOS/Linux, Node ≥ 20 (22 LTS or 26), npm ≥ 10.
- Google Chrome installed (only for screenshots and the browser smoke test).
- `git` and, for publishing, `gh` authenticated with `repo` scope.
- No database server, no cloud account, no API keys required.

Verify:

```bash
node -v && npm -v && git --version && gh auth status
```

## 1. Scaffold

```bash
mkdir -p ~/Projects/quill && cd ~/Projects/quill
git init -b main
mkdir -p src/components src/lib shared server/__tests__ scripts docs \
  public .github/workflows .github/ISSUE_TEMPLATE skill/quill-research-manager-builder
```

Create `package.json` with scripts (see the real file) and install:

```bash
npm install react react-dom fastify @fastify/static gray-matter cheerio \
  papaparse fuse.js lucide-react zod
npm install -D typescript vite @vitejs/plugin-react @types/react @types/react-dom \
  @types/node @types/papaparse tailwindcss@3 postcss autoprefixer tsx vitest concurrently
```

Key pins that matter:

- Tailwind **3.4** (v4 changes PostCSS/config behaviour).
- Vite **5** (no config surprises).
- Fastify **5** + `@fastify/static` **8**.
- `gray-matter` 4, `cheerio` 1, `papaparse` 5, `fuse.js` 7, `zod` 3.

Configs: `tsconfig.json` (single project, `noEmit`, strict, includes `src`, `server`,
`shared`, `vite.config.ts`, `vitest.config.ts`), `vite.config.ts` (React plugin,
proxy `/api` → `http://127.0.0.1:4318`, port 5173), `tailwind.config.js`
(`darkMode: 'class'`, CSS-variable colors, `font-ui`/`font-reading`), `postcss.config.js`,
`index.html` (inline theme/font bootstrap script), `public/quill.svg`,
`.gitignore`, `.editorconfig`, `.nvmrc`.

## 2. Shared contract

`shared/types.ts` first. Define:

- `STATUSES` + labels; `METHODOLOGIES`; `QUOTE_ROLES`.
- `Quote`, `Paper`, `PaperDraft` (quotes accept `Partial<Quote>` for server-side ID
  generation).
- `DuplicateMatch`, `ExtractResult`, `LibraryStats`.

This file is imported by server and client; getting it right prevents churn.

## 3. Storage (the core)

`server/storage.ts`, in this order:

1. Helpers: `slugify`, `newId`, `asString`, `asStringArray`, `asYear`,
   `normalizeStatus`, `normalizeMethodology`, `normalizeRole`, `isoDate`,
   `normalizeDoi`, `normalizeUrl`, `normalizeTitle`.
2. `parseMarkdown(raw, fallbackId)`:
   - `gray-matter` → frontmatter.
   - `section(heading, nextHeadings)` helper for takeaway/notes.
   - split quotes on `/^###\s+Quote\b.*$/m`, read `ID/Reference/Role/Keywords`,
     join `>` lines.
3. `serializePaper(paper)`: fixed frontmatter order; three sections; numbered quote
   blocks; `> ` prefix per line.
4. CSV writers: `indexRows`, `quoteRows`; PapaParse `unparse` with the exact
   columns; trailing newline.
5. `Library`:
   - `init()` → mkdir, seed if empty, `refresh()`.
   - `refresh()` → read all `.md`, parse/sort, rebuild Fuse, `syncCsv()`.
   - `enqueue()` promise queue; `atomicWrite()` temp + rename.
   - `createPaper` → normalize, generate ID/date, unique slug, write, refresh.
   - `updatePaper` → merge patch, keep filename, write, refresh.
   - `deletePaper` → unlink, refresh.
   - quote helpers (`addQuote`, `updateQuote`, `deleteQuote`).
   - `checkDuplicate` → DOI, URL, then fuzzy title (only if no exact hits).
   - `stats`, `search`, `readExportFile`.
6. Seed data in `server/seed-data.ts`: three real papers, 9 short quotes, realistic
   topics/methodologies. Use quoted short excerpts for demonstration.

**Acceptance at this point:** a small script/test can create a paper, read it back,
and see both CSVs. Do this before building UI.

## 4. Extraction

`server/extract.ts`:

1. `DOI_PATTERN`, `ARXIV_PATTERN`, URL guard (reject localhost/private/`.local`).
2. `fetchText` with 12 s `AbortSignal.timeout`, UA, 4 MB cap, human-readable
   errors for 401/403/404/other.
3. `parseHtmlMetadata`:
   - collect `<meta name|property|itemprop>` into a lowercase map (array values);
   - title: `citation_title` → Dublin Core → OpenGraph → `<title>` cleaned;
   - authors: all `citation_author`, DC creator, `article:author`; JSON-LD fallback;
   - journal: `citation_journal_title`, conference title, `prism.publicationname`,
     `dc.source`;
   - year: citation dates → DC → article published time; regex fallback;
   - DOI: `citation_doi`, `dc.identifier`, DOI in URL;
   - abstract: `citation_abstract`, description, og:description; strip HTML.
4. `fromCrossref(doi)` and `fromArxiv(id)` with try/catch → `null` on failure.
5. `extractMetadata(input, { duplicatesFor })`:
   - DOI → Crossref; arXiv → Atom; URL → HTML (Crossref merge if DOI);
   - any fetch/parse failure → `build({ source: 'manual', warning })`;
   - compute duplicates at the end (always).
6. Tests with `vi.stubGlobal('fetch')`; no real network in unit tests.

## 5. Citations

`server/citations.ts`, pure functions:

- `splitName` (suffixes, comma form), `initials`, `apaAuthors`, `ieeeAuthors`,
  `shortAttribution`.
- `apaCitation`, `ieeeCitation`, `bibtexKey`/`bibtexEntry`/`libraryBibtex`,
  `formatQuoteCitation`.
- `synthesisMarkdown(papers, { topic, keyword })` with YAML frontmatter, overview
  table, per-paper APA citation, metadata, takeaway, quotes, notes.

Watch punctuation: do not append a period if the author list already ends with one.
IEEE needs a comma between authors and the quoted title.

## 6. API

`server/app.ts` exports `buildApp({ library, serveStatic, distDir })`; `server/index.ts`
boots it.

- Zod schemas: `stringList` (array or `;`/`,` string), `yearField`, `quoteSchema`,
  `paperSchema`, `paperPatchSchema`, extract/synthesis schemas.
- Routes exactly as documented in `docs/API.md`.
- Error handler: `ExtractError`, `ZodError` (400 + details), statusCode, generic 500.
- Downloads set `content-disposition`; CSVs set `nosniff`.
- Production-only static serving + SPA fallback; API 404 stays JSON.
- Bind `127.0.0.1`, port `4318`, body limit 2 MB.

**Acceptance:** `app.inject()` tests for CRUD, validation, quotes, downloads,
synthesis, duplicates, 404.

## 7. Frontend

Order that minimizes rework:

1. `src/index.css` — Tailwind layers, CSS variables, `.btn/.input/.card/.chip` etc.
2. `src/lib/api.ts` — typed wrapper, `ApiError`, downloads.
3. `src/lib/format.ts` — authors, lists, clipboard, quote citation, search fallback.
4. `src/lib/filters.ts` — `buildFacets`, `applyFilters`, `collectQuotes`.
5. Small components: `Highlight`, `Tags`, `Modal`, `Toast`, `EmptyState`.
6. `Sidebar`, `TopBar`, `FilterBar`.
7. `PaperCard`, `PapersView`, `QuotesView`, `MatrixView`.
8. `AddPaperModal` — extract state machine, editable form, live duplicate check,
   “Save anyway”.
9. `PaperDetail` — fetch citations, edit metadata/takeaway/notes, quote editor,
   copy buttons, delete confirmation.
10. `App.tsx` — snapshot, Fuse, filters, selection, exports, theme/font, deep links,
    toasts, mobile drawer.
11. `src/main.tsx`.

Use `useCallback` for `notify` and refresh callbacks to avoid re-triggering the
add-modal extraction effect. Avoid StrictMode in dev if you do not want duplicate
extraction requests (removed in 1.0.0).

**Acceptance:** typecheck clean; dev server shows 3 seeded papers; add/edit/delete
works through the UI.

## 8. Verification gates

```bash
npm run typecheck
npm test                       # 31
npm run build
NODE_ENV=production npm start  # background
npm run smoke                  # 9/9
```

Then screenshots with Chrome headless (mock keychain, throwaway profile):

```bash
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --no-first-run \
  --no-default-browser-check --password-store=basic --use-mock-keychain \
  --user-data-dir="$TMPDIR/chrome-quill" --window-size=1440,900 \
  --virtual-time-budget=5000 \
  --screenshot="$PWD/docs/screenshot-papers.png" "http://127.0.0.1:4318/"

# quotes / matrix
... "http://127.0.0.1:4318/?view=quotes"
... "http://127.0.0.1:4318/?view=matrix"

# detail (replace ID from /api/papers)
... "http://127.0.0.1:4318/?paper=p_…"
```

For dark mode, connect to a remote-debugging Chrome, set
`localStorage.quill-theme = 'dark'`, reload, then `Page.captureScreenshot`.

## 9. Documentation

Create:

- `README.md` (hero, features, quick start, storage, scripts, docs table, credits).
- `AGENTS.md` (invariants, file map, extension recipes, pitfalls, publishing).
- `docs/PRODUCT_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/DATA_FORMAT.md`,
  `docs/API.md`, `docs/DESIGN_SYSTEM.md`, `docs/QA.md`, `docs/REPRODUCTION.md`,
  `docs/STATE_FORMAT.md`.
- `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `LICENSE`,
  `.editorconfig`, `.nvmrc`.
- `.github/workflows/ci.yml`, issue templates, pull-request template.
- `STATE.md` with measured time/tokens/cost (see below).

## 10. Publish

### Obtain a token once (avoid Keychain prompts)

```bash
umask 077
gh auth token > "$TMPDIR/gh_token_quill"   # one Keychain read at most
export GH_TOKEN="$(cat "$TMPDIR/gh_token_quill")"
```

### App repo

```bash
cd ~/Projects/quill
git add -A && git commit -m "Quill 1.0.0 — local-first research library"
gh repo create yx0128/quill --public --source=. --remote=origin --push
```

If `origin` already exists:

```bash
git -c credential.helper= \
    -c credential.helper='!f() { echo username=x-access-token; echo password=$GH_TOKEN; }; f' \
    push -u origin main
```

### Skill repo

```bash
mkdir -p ~/Projects/quill-skill
cp -R ~/.claude/skills/quill-research-manager-builder/* ~/Projects/quill-skill/
cd ~/Projects/quill-skill && git init -b main
git add -A && git commit -m "Quill research manager builder skill"
gh repo create yx0128/quill-skill --public --source=. --remote=origin --push
```

### GitHub Pages static demo

```bash
npm run build:pages          # VITE_STATIC_DEMO=true, base /quill/
npm run preview:pages        # http://localhost:4173/quill/
QUILL_URL=http://localhost:4173/quill/ npm run smoke   # 10/10
```

Enable Pages with GitHub Actions as the source:

```bash
gh api --method POST repos/yx0128/quill/pages -f build_type=workflow
```

The committed `.github/workflows/pages.yml` builds `dist/` and deploys it. The
demo uses `src/lib/demo-api.ts` (localStorage, Crossref/DataCite, in-browser
exports) and clearly labels itself. Do not point the local Fastify app at
localStorage or claim the demo writes Markdown files.

### CI

`.github/workflows/ci.yml` runs on push/PR: Node 22, `npm ci`, `npm run typecheck`,
`npm test`, `npm run build`. Confirm the Actions run is green:

```bash
GH_TOKEN="$(cat "$TMPDIR/gh_token_quill")" gh run list --repo yx0128/quill --limit 3
```

## 11. Session accounting

Find the current session and metrics in OpenCode 2.4.x:

```bash
sqlite3 -readonly ~/.local/share/opencode/opencode.db "
SELECT id, title, version, model, cost,
       tokens_input, tokens_output, tokens_reasoning,
       tokens_cache_read, tokens_cache_write,
       datetime(time_created/1000,'unixepoch') AS created_utc,
       datetime(time_updated/1000,'unixepoch') AS updated_utc
FROM session_v2
WHERE id='ses_…';"
```

Write `STATE.md` with wall-clock duration, token buckets, raw total, cost, model,
OpenCode version, test counts, source/documentation line counts, and the SQL above.
Mention that cache reads dominate and are priced at a discount. Credit OpenCode and
the model.

## 12. Reusable skill

Package the process as `quill-research-manager-builder`:

- `SKILL.md` with trigger-oriented frontmatter and a phase-by-phase playbook.
- `references/` for data model, API contract, QA checklist, pitfalls.
- Install at `~/.claude/skills/quill-research-manager-builder/`.
- Copy into `skill/quill-research-manager-builder/` in the app repo.
- Publish the standalone backup as `yx0128/quill-skill`.

## 13. Final definition of done

- [ ] App repo public, default branch `main`, working tree clean.
- [ ] CI green (typecheck + 31 tests + build).
- [ ] Browser smoke 9/9 against the production build.
- [ ] Screenshots current; README links resolve.
- [ ] STATE.md filled with measured metrics; credits present.
- [ ] Skill installed locally and published to a second repo.
- [ ] No secrets in git; no Keychain prompt storm.
