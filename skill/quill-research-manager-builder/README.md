# Quill Research Manager Builder

A reusable playbook for building a **local-first research paper and quote manager**
with React, TypeScript, Fastify, Markdown + CSV storage, URL/DOI metadata extraction,
role-tagged quotes, citations, fuzzy search, and a literature matrix — with tests,
professional docs, and GitHub release engineering.

- **Reference app:** <https://github.com/yx0128/quill>
- **Skill backup:** <https://github.com/yx0128/quill-skill>

## Install

Copy this folder into your Claude skills directory:

```bash
cp -R quill-research-manager-builder ~/.claude/skills/
```

The skill triggers on requests for a research library, paper/quote manager,
literature matrix, Zotero-lite, or a flat-file full-stack app with no database.

## What it contains

```text
SKILL.md                       # phase-by-phase build playbook
references/
  data-model.md                # Markdown/YAML + CSV contract
  api-contract.md              # endpoints and payloads
  qa-checklist.md              # automatable + manual verification
  pitfalls.md                  # traps already paid for
  release-checklist.md         # docs, repos, state, publishing
scripts/
  smoke.mjs                    # zero-dependency Chrome CDP smoke test
```

## Key opinions

- Markdown is canonical; CSVs are regenerated after every mutation.
- Stable IDs and filenames; no database, no telemetry, no cloud.
- Publisher blocks degrade to an editable manual form, never a lost paste.
- Three views (papers, quote feed, matrix) and quote role tags are required.
- Verification is part of the build: typecheck, 30+ tests, production build,
  headless browser smoke, screenshots.
- Documentation is a deliverable: README, AGENTS handoff, data/API contracts,
  architecture, QA, reproduction, and a measured STATE file.

## License

MIT. The reference implementation’s content and demo quotes are illustrative.
