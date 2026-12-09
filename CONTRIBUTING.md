# Contributing to Quill

Thanks for taking the time to improve Quill. This project values small,
well-tested changes that preserve the flat-file contract.

## Before you start

- Read [`AGENTS.md`](AGENTS.md) — especially the storage invariants and pitfalls.
- Search existing issues; open one for non-trivial changes.
- For security reports, follow [`SECURITY.md`](SECURITY.md), not a public issue.

## Development setup

```bash
git clone https://github.com/yx0128/quill.git
cd quill
npm install
npm run dev        # http://127.0.0.1:5173
```

Node ≥ 20; npm ≥ 10. No database or API keys are needed.

## Ground rules

1. **No database.** Markdown files remain the source of truth; CSVs are derived.
2. **Write through `Library`.** Do not mutate `data/` from routes or components.
3. **Keep the contract in sync.** Update `shared/types.ts`, Zod schemas, parser,
   serializer, and docs together.
4. **Tests for behaviour.** Storage changes need round-trip tests; API changes need
   `app.inject` tests; formatting changes need citation tests.
5. **No new runtime network calls** beyond explicit metadata extraction.
6. **No telemetry, analytics, accounts, or cloud storage.**
7. **Desktop-first, accessible.** Keyboard access and visible focus are required.

## Code style

- TypeScript strict; no `any` unless unavoidable and commented.
- Prettier-like formatting (2 spaces, single quotes, trailing commas where valid).
- Components: function components, props interfaces, no default exports except
  `App`.
- Keep components presentational; data derivation belongs in `App.tsx` or `src/lib`.
- Backend: pure helpers where possible; side effects in `Library` or routes.
- Comments explain *why*, not *what*.

## Commit messages

Conventional-ish, imperative:

```text
feat: add quote role filter to synthesis export
fix: keep Markdown filename stable on title edit
docs: document CSV column contract
test: cover duplicate detection by normalised URL
```

## Pull requests

1. Fork or branch from `main`.
2. Include tests and docs for behaviour changes.
3. Run the full gate:

   ```bash
   npm run typecheck
   npm test
   npm run build
   NODE_ENV=production npm start &
   npm run smoke
   ```

4. Describe the user-visible change, the storage impact, and how you verified it.
5. Update screenshots if the UI changed.
6. Do not commit tokens, `node_modules`, `dist`, or personal library data (unless
   intentionally updating the demo seed).

## Adding a field, endpoint, or view

Step-by-step recipes live in [`AGENTS.md`](AGENTS.md) §7. The short version:
contract → storage parse/serialize → Zod → UI → tests → docs.

## Data and privacy

`data/` in this repository is demo content. Do not paste a private library into a
PR. If you need to test imports, use synthetic papers and short quotes.

## License

By contributing, you agree that your contribution is licensed under the MIT
License.
