# Pitfalls already paid for

## Storage

- **PapaParse trailing newline** creates an empty last row. Use
  `skipEmptyLines: true` in tests or filter blank rows.
- **Do not rename files on title edit.** `file_path` and external links depend on
  the creation slug.
- **Quote `date_added`** in YAML (`'2026-01-02'`); otherwise it may parse as a
  `Date`. Normalize anyway.
- **DOI normalization** must strip `https://doi.org/`, `doi:`, casing, and trailing
  `. , ;` or duplicate detection misses.
- **Serialize frontmatter in a fixed key order** to keep diffs clean.
- **Atomic writes** (tmp + rename) and a single mutation queue; otherwise rapid
  quote edits can interleave.
- **CSV is derived.** Any manual CSV edit is lost on the next mutation.

## Extraction

- **URI-encode DOIs** including `/` for Crossref. Send a descriptive UA. Use a
  timeout (`AbortSignal.timeout`).
- **Cheerio XML namespaces**: `arxiv\:journal_ref` selectors are fragile; regex the
  Atom text for `arxiv:journal_ref` / `arxiv:doi`.
- **Meta tags** may be `name`, `property`, or `itemprop`; lowercase and collect
  arrays (multiple `citation_author`).
- **`<title>` includes site suffixes**; clean only the fallback, not `og:title`.
- **403 is normal.** Return a manual result with the URL preserved. Never turn a
  blocked publisher into a 500 or an empty form.
- **SSRF guard** blocks localhost/private/.local patterns. It is not a DNS-rebinding
  firewall; keep the server on `127.0.0.1`.
- **Duplicate check** should not run title fuzzy matching if a DOI/URL already hit.

## Citations

- APA: do not add a second period when the author string already ends with one.
- IEEE: include a comma between authors and the quoted title.
- BibTeX: escape `\ { } & % $ # _ ^ ~`; deduplicate keys with suffixes.
- Title case: preserve the source, only trim trailing periods.

## Frontend

- **Controlled inputs in automation:** use the native prototype value setter +
  dispatch `input`/`change`; yield ~200 ms before clicking save.
- **Modal double-open:** guard `if (!document.querySelector('#add-title'))`.
- **Sidebar counters** make `textContent` like `Papers3`; match exact then
  `startsWith`, or add aria-labels.
- **Stable callbacks:** `notify`/refresh must be `useCallback`, or the add-modal
  extraction effect re-runs.
- **StrictMode** can double-fire extraction in dev; remove it for this app.
- **Detail drawer body scroll lock** must restore the previous overflow.
- **`?paper=` deep link** may arrive before data loads; render the drawer only once
  the paper exists in the snapshot.

## Tooling / publishing

- **Keychain prompts:** read `gh auth token` once into a 0600 temp file. Use
  `GH_TOKEN` and `git -c credential.helper= ...` for pushes. Never put the token in
  a remote URL or commit it.
- **Production static serving** requires `NODE_ENV=production`; in dev use the Vite
  proxy.
- **Chrome headless** may touch the keychain unless you pass
  `--password-store=basic --use-mock-keychain` and a throwaway `--user-data-dir`.
- **Screenshot timing:** `--virtual-time-budget=5000` (or CDP wait) before capture.
- **CI Node version** should be 22; native-free dependencies keep it simple.
- **GitHub repo creation** may set the wrong default branch; rename to `main`.
