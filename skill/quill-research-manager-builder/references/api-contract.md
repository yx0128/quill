# API contract

Base `http://127.0.0.1:4318`. JSON. Errors `{ error }`; validation also `details`.

## Papers

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/health` | `{ ok, name, version, papers }` |
| GET | `/api/papers` | `{ papers, stats }` |
| GET | `/api/papers/:id` | `{ paper, citations }` (404) |
| POST | `/api/papers` | 201 `{ paper, citations }` |
| PUT | `/api/papers/:id` | `{ paper, citations }` (partial) |
| DELETE | `/api/papers/:id` | `{ ok, papers, stats }` |
| GET | `/api/stats` | `LibraryStats` |
| GET | `/api/search?q=` | `{ papers, query }` |

Create/update payload:

```json
{
  "title": "Required",
  "authors": ["Ada Lovelace"],
  "journal": "",
  "year": 2025,
  "doi": "10.1234/test",
  "url": "https://example.org",
  "status": "to-read",
  "methodology": "Empirical",
  "topics": ["Methods"],
  "keywords": ["metadata"],
  "takeaway": "",
  "notes": "",
  "quotes": []
}
```

Arrays may also be `;`/`,`-separated strings (server normalizes). `year` accepts
number/string/null. Duplicate detection is advisory, never blocks.

`citations`: `{ apa, ieee, bibtex }`.

## Quotes

| Method | Path | Body |
| --- | --- | --- |
| POST | `/api/papers/:id/quotes` | `{ text, reference, role, keywords }` → 201 `{ paper }` |
| PUT | `/api/papers/:id/quotes/:quoteId` | partial → `{ paper }` |
| DELETE | `/api/papers/:id/quotes/:quoteId` | → `{ paper }` |

## Extraction

`POST /api/extract` with `{ "input": "<url|doi|arxiv>" }` →

```json
{
  "title": "", "authors": [], "journal": "", "year": null,
  "doi": "", "url": "", "abstract": "",
  "source": "crossref|arxiv|html|manual",
  "warning": "optional",
  "duplicates": [{ "paper": { "id": "…", "title": "…" }, "reason": "doi|url|title", "score": 0.04 }]
}
```

- 400 invalid/private/local input; 413 oversized page; 504 timeout.
- Publisher 401/403/404/other → 200 manual result with warning.
- Resolution: Crossref (DOI) → arXiv API → HTML meta + Crossref merge → manual.

`GET /api/duplicates?doi=&url=&title=&exclude=` → `{ duplicates }`.

## Exports

| Method | Path | Type / filename |
| --- | --- | --- |
| GET | `/api/export/papers.csv` | text/plain · quill-papers.csv |
| GET | `/api/export/quotes.csv` | text/plain · quill-quotes.csv |
| GET | `/api/export/library.bib` | application/x-bibtex · quill-library.bib |
| POST | `/api/export/synthesis` | text/markdown · quill-synthesis-<scope>.md |

Synthesis body: `{ ids?: string[], topic?: string, keyword?: string }`.
Priority ids → topic → keyword → all. Topic exact (case-insensitive) on paper
topics; keyword exact on paper or quote keywords. No matches → 400.

`GET /api/citations/:id` → citations + per-quote formatted citations.

## Stats shape

```json
{
  "total": 3, "quotes": 9,
  "byStatus": { "to-read": 0, "reading": 1, "read": 1, "cited": 1 },
  "topics": [{ "name": "AI & Work", "count": 3 }],
  "methodologies": [], "authors": [], "journals": []
}
```

## Server behaviour

- Zod validation at the boundary; shared enums from `shared/types.ts`.
- Use `Library` methods only; never read `data/` in routes.
- Production static serving + SPA fallback for non-API GETs.
- Bind `127.0.0.1`; body limit 2 MB; no auth (local-only).
- CSVs set `X-Content-Type-Options: nosniff`.
