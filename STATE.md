# Session state

> **What this file is:** a transparent record of how long Quill 1.0.0 took to build
> in the original AI-assisted session, how many tokens were processed, which model
> was used, and how to reproduce the numbers. It is a project artifact, not a
> benchmark claim.

## Headline

| Field | Value |
| --- | --- |
| Project | **Quill** · local-first research paper & quote manager `1.0.0` |
| Session started | **2026-12-09 11:00:17 UTC** (`2026-12-09 22:00:17 AEDT`) |
| State snapshot | **2026-12-09 11:38:09 UTC** (`2026-12-09 22:38:09 AEDT`) |
| Wall-clock elapsed | **37 min 52 s** (start → snapshot) |
| Agent | **OpenCode 2.4.4** |
| Provider / model | **`opencode-go` / `deepseek-v4.1-flash`** |
| Session ID | `ses_da589ead3ffehlLgVFvgG4oyeX` |
| Session title | *Quill research manager project setup* |
| Raw token total | **17,119,929** (input + output + reasoning + cache read + cache write) |
| Provider-reported cost | **$0.000000 USD** at snapshot (the provider row reports zero) |
| Unit / API tests | **31 / 31 passing** |
| Browser smoke | **9 / 9 assertions passing** |
| CI | **green** on first push (`CI` run 48292909824, 26 s) |
| Source lines | **5,851** TS/TSX (snapshot) |
| Documentation lines | **2,404** Markdown + **1,118** skill lines = **3,522** |
| Tracked files | **85** before this file |
| Repositories | [app](https://github.com/yx0128/quill) · [skill backup](https://github.com/yx0128/quill-skill) |
| Release | [v1.0.0](https://github.com/yx0128/quill/releases/tag/v1.0.0) |

## Token accounting

| Bucket | Tokens |
| --- | ---: |
| Input (uncached / fresh) | 232,921 |
| Output | 125,355 |
| Reasoning | 52,740 |
| Cache read | 16,706,304 |
| Cache write | 2,609 |
| **Raw total** | **17,119,929** |

Cache reads dominate because the agent re-read a large working context on every
step. Providers bill cache reads at a discount. The provider row reported a cost of
**$0.000000** at snapshot time; this may reflect a subscription/plan that does not
emit per-session pricing. Do not interpret the raw token total as fresh generation
or as a list-price calculation.

## Phase timeline (approximate, local AEDT)

| Time | Milestone |
| --- | --- |
| 22:00 | Session created; environment, Node/npm, GitHub auth, prior-project conventions audited |
| 22:01–22:03 | Project scaffold, dependency install, configs, shared types |
| 22:03–22:09 | Storage layer (Markdown parser/serializer, CSV sync, duplicate guard, seed data) |
| 22:09–22:13 | Extraction (HTML/Crossref/arXiv), citations (APA/IEEE/BibTeX/synthesis), Fastify API |
| 22:13–22:19 | React workspace: shell, filters, three views, add modal, detail drawer |
| 22:19–22:24 | 31 tests, production build, headless screenshots, dark mode |
| 22:24–22:28 | Browser smoke harness (9 checks), visual QA, 1280×720 pass |
| 22:28–22:33 | README, AGENTS handoff, product/architecture/data/API/design/QA/reproduction docs, OSS files, CI |
| 22:33–22:34 | Responsive fixes (sidebar scroll/footer, card footer), screenshots refreshed |
| 22:34–22:36 | Published app + skill repos, release v1.0.0, CI green, state snapshot |

## What shipped

- React 18 + TypeScript + Vite + Tailwind workspace; Fastify 5 API and production
  static server.
- Markdown source of truth with exactly three body sections; `index.csv` and
  `quotes.csv` regenerated atomically after every mutation.
- URL/DOI/arXiv extraction with Highwire/Dublin Core/OpenGraph/JSON-LD parsing,
  Crossref + arXiv fallbacks, SSRF guard, and manual recovery for publisher blocks.
- DOI → URL → fuzzy-title duplicate guard with live re-checks while editing.
- Quote CRUD with page/section, five role tags, quote keywords, and formatted
  citation copy.
- APA 7, IEEE, BibTeX per paper, bulk `.bib`, CSV downloads, synthesis Markdown.
- Papers, Quotes Feed (grouped by role), Literature Matrix; fuzzy search + facets.
- Light/dark, serif/sans, deep links, keyboard shortcuts, mobile drawer.
- 31 Vitest tests and a zero-dependency Chrome CDP smoke test that cleans up.
- Full documentation set, CI workflow, issue/PR templates, five screenshots, banner.
- Reusable `quill-research-manager-builder` skill installed locally, copied into
  `skill/`, and published as a separate repository.

## Reproduce these metrics

Read-only OpenCode SQLite query (macOS default path; OpenCode 2.4.x uses
`session_v2`; older builds use `session`):

```bash
sqlite3 -readonly ~/.local/share/opencode/opencode.db "
SELECT id, title, version, model, cost,
       tokens_input, tokens_output, tokens_reasoning,
       tokens_cache_read, tokens_cache_write,
       datetime(time_created/1000,'unixepoch') AS created_utc,
       datetime(time_updated/1000,'unixepoch') AS updated_utc
FROM session_v2
WHERE id='ses_da589ead3ffehlLgVFvgG4oyeX';"
```

The session ID also appears in `~/.local/share/opencode/log/opencode.log` as
`session.id=ses_…`.

## Caveats

- The `session_v2` row updates after each model step. This snapshot was taken after
  both repositories were public, the release was created, and CI passed, but before
  this file’s own commit and the closing message, so the live total is slightly
  higher.
- Time is wall-clock, including model thinking, tool execution, npm install, Chrome
  screenshots, test runs, and GitHub network/CI time. It is not pure coding time.
- Cost is the provider-reported row value. A zero does not prove the session was
  free; it means the provider did not attach a price to this row.
- Raw tokens include a very large cache-read bucket, which is not equivalent to
  fresh generation.
- Source/documentation line counts are a snapshot; the repository is the source of
  truth.
- The project was generated with AI assistance. Review, test, and adapt before
  relying on it for production research workflows.

## Post-release addition — GitHub Pages

After this measurement, a **static GitHub Pages demo** was added at
<https://yx0128.github.io/quill/>. It reuses the React UI, seed data, citations, and
filters, but persists to browser localStorage because Pages cannot run Fastify or
write files. DOI/arXiv lookups use Crossref/DataCite (CORS-enabled); publisher-page
scraping falls back to manual entry. This work is **not included** in the timing or
token figures above; the local flat-file app remains unchanged.

## Credits

Built with **[OpenCode](https://opencode.ai) 2.4.4** and
**`opencode-go/deepseek-v4.1-flash`**. The reusable process is published as the
`quill-research-manager-builder` skill in this repo and at
[yx0128/quill-skill](https://github.com/yx0128/quill-skill).
