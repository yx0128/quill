# QA checklist

## Gate

```bash
npm run typecheck
npm test
npm run build
NODE_ENV=production npm start &
npm run smoke
```

Expected: typecheck clean; 31 Vitest tests; production bundle; 9/9 browser checks.

## Vitest suites

| File | Coverage |
| --- | --- |
| storage | Markdown+CSV create, restart round-trip, stable filename, quote CRUD/export, delete, duplicates, seed, stats/search |
| citations | APA 1/2/3 authors + punctuation, IEEE comma/title, BibTeX escaping/keys, quote citation, synthesis |
| extract | Highwire meta, OG/DC, DOI in URL, JSON-LD, SSRF, empty input, 403 manual, Crossref |
| api | health, CRUD, validation, quotes, downloads, synthesis, duplicates, 404 |

Test isolation: `mkdtemp` per test + `rm`; no writes to `data/`.

## Browser smoke (9)

1. seeded library renders;
2. search narrows to one paper;
3. add modal saves/closes;
4. quote editor saves and renders;
5. APA/IEEE/BibTeX visible;
6. quotes feed includes new quote;
7. matrix lists new paper + methodology;
8. delete removes paper;
9. cleanup restores baseline.

Launch Chrome with a temp profile and `--password-store=basic --use-mock-keychain`.
Delete any smoke paper by DOI in `finally`, even on failure. Use CDP setter helpers
and yield before submit.

## Manual

- [ ] Add by DOI, arXiv, HTML, 403, duplicate, invalid.
- [ ] Create/edit/delete paper and quote; check all three files.
- [ ] Restart → identical library; hand edit → reflected after restart.
- [ ] Facets compose; clear works; search highlights.
- [ ] Citations copy; CSV/BibTeX/synthesis download.
- [ ] Theme/font persist; deep links work; `/`, `n`, `Esc`.
- [ ] 1440×900, 1280×720, mobile drawer.
- [ ] No console errors.

## Screenshots

papers, quotes, matrix, detail, dark; optional 1280×720. Use 1440×900 with
`--virtual-time-budget=5000`; dark via localStorage + reload + CDP screenshot.

## Known limits

No file watcher, no CSL/volume/pages, fuzzy title can miss short/reworded titles,
full refresh per mutation, smoke depends on demo content, SSRF guard is
pattern-based (keep localhost).
