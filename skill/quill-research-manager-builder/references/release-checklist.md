# Release checklist

## Documentation set

- [ ] `README.md` — banner/hero, features, screenshots, quick start, storage
      sample, scripts, structure, docs table, principles, credits, license.
- [ ] `AGENTS.md` — invariants, commands, file map, storage contract, extension
      recipes, testing, pitfalls, publishing, definition of done.
- [ ] `docs/PRODUCT_SPEC.md` — personas, jobs, requirement mapping, edge cases,
      non-goals.
- [ ] `docs/ARCHITECTURE.md` — diagram, storage/extraction/citations, state,
      security, trade-offs.
- [ ] `docs/DATA_FORMAT.md` — frontmatter, body, quote blocks, parsing, CSV
      columns, consistency, backup.
- [ ] `docs/API.md` — every endpoint with payload/response/error examples.
- [ ] `docs/DESIGN_SYSTEM.md` — palette, type, layout, components, a11y, responsive.
- [ ] `docs/QA.md` — commands, counts, smoke list, manual checklist, screenshots,
      limitations.
- [ ] `docs/REPRODUCTION.md` — zero-to-app phases, gates, publishing, metrics.
- [ ] `docs/STATE_FORMAT.md` — metric definitions, SQL, caveats.
- [ ] `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`,
      `LICENSE`.
- [ ] `.editorconfig`, `.nvmrc`, `.env.example`.
- [ ] `.github/workflows/ci.yml`, issue templates, PR template.
- [ ] `STATE.md` with measured time/tokens/cost/model/credits.
- [ ] Screenshots: papers, quotes, matrix, detail, dark (+ 1280×720 optional).
- [ ] Banner SVG.

## Code quality

- [ ] Typecheck clean, strict.
- [ ] 30+ tests, including storage round-trip and CSV sync.
- [ ] Browser smoke 9/9 and self-cleaning.
- [ ] No unused imports; production build small (< 300 KB JS is a good target).
- [ ] No secrets, no `node_modules`, no `dist` committed.
- [ ] `.gitignore` covers build output, env, logs, `.DS_Store`.

## Repositories

- [ ] App repo public, `main`, description, topics (`research`, `markdown`,
      `local-first`, `react`, `fastify`, `no-database`).
- [ ] CI run green after push.
- [ ] Skill backup repo public (`<app>-skill`) with SKILL.md, references, scripts,
      README, LICENSE.
- [ ] Skill installed at `~/.claude/skills/<skill-name>/`.
- [ ] Skill copied into `skill/` in the app repo.

## State

- [ ] Query `session_v2` (OpenCode 2.4.x) or `session` (older).
- [ ] Record start/end UTC + local, wall clock.
- [ ] Record input/output/reasoning/cache read/write, raw total, cost.
- [ ] Record model, provider, OpenCode version, session ID.
- [ ] Record test counts, source/doc line counts, repo URLs.
- [ ] Add caveats about cache reads, snapshot lag, wall-clock scope.
- [ ] Credit OpenCode + model + skill.

## Publishing without Keychain prompts

```bash
umask 077; gh auth token > "$TMPDIR/gh_token_project"
export GH_TOKEN="$(cat "$TMPDIR/gh_token_project")"
gh repo create <user>/<app> --public --source=. --remote=origin --push
git -c credential.helper= \
  -c credential.helper='!f() { echo username=x-access-token; echo password=$GH_TOKEN; }; f' \
  push origin main
```

Verify:

```bash
gh run list --repo <user>/<app> --limit 3
git status --short
git diff --cached | grep -iE 'token|secret|gho_' || true
```
