# HTTP API

Base URL: `http://127.0.0.1:4318`. All endpoints are local. JSON unless noted.
Errors are JSON: `{ "error": "message" }`, with `400` validation errors also
returning `{ "details": [{ "path": "field", "message": "…" }] }`.

## Health

### `GET /api/health`

```json
{ "ok": true, "name": "quill", "version": "1.0.0", "papers": 3 }
```

## Papers

### `GET /api/papers`

Returns the full library (papers include quotes) plus derived statistics.

```json
{
  "papers": [
    {
      "id": "p_0fededeeb7",
      "title": "Experimental evidence on the productivity effects of generative AI",
      "authors": ["Shakked Noy", "Whitney Zhang"],
      "journal": "Science",
      "year": 2023,
      "doi": "10.1126/science.adh2586",
      "url": "https://www.science.org/doi/10.1126/science.adh2586",
      "status": "read",
      "methodology": "Empirical",
      "topics": ["AI & Work", "Writing Productivity"],
      "keywords": ["generative AI", "field experiment"],
      "date_added": "2024-01-12",
      "takeaway": "…",
      "notes": "…",
      "quotes": [
        {
          "id": "q_noy01",
          "text": "…",
          "reference": "p. 1",
          "role": "Core Claim",
          "keywords": ["productivity"]
        }
      ]
    }
  ],
  "stats": {
    "total": 3,
    "quotes": 9,
    "byStatus": { "to-read": 0, "reading": 1, "read": 1, "cited": 1 },
    "topics": [{ "name": "AI & Work", "count": 3 }],
    "methodologies": [{ "name": "Empirical", "count": 2 }],
    "authors": [{ "name": "…", "count": 1 }],
    "journals": [{ "name": "…", "count": 1 }]
  }
}
```

### `GET /api/papers/:id`

`200` → `{ "paper": Paper, "citations": { "apa": "…", "ieee": "…", "bibtex": "…" } }`
`404` → `{ "error": "Paper not found" }`

### `POST /api/papers`

Creates a paper from an editable draft. `quotes` may be included (useful for
imports); omit or pass `[]`.

```json
{
  "title": "Paper title",
  "authors": ["Ada Lovelace", "Alan Turing"],
  "journal": "Journal of Tests",
  "year": 2025,
  "doi": "10.1234/test",
  "url": "https://example.org/paper",
  "status": "to-read",
  "methodology": "Empirical",
  "topics": ["Methods"],
  "keywords": ["metadata"],
  "takeaway": "One sentence.",
  "notes": "",
  "quotes": []
}
```

`201` → `{ "paper": Paper, "citations": {...} }`. Duplicate detection is advisory;
the server does not block a create.

### `PUT /api/papers/:id`

Partial update. Any subset of the create fields plus `date_added` is accepted.
Changing the title does **not** rename the Markdown file.

`200` → `{ "paper": Paper, "citations": {...} }`

### `DELETE /api/papers/:id`

Deletes the Markdown file, its quotes, and refreshes the CSVs.

`200` → `{ "ok": true, "papers": Paper[], "stats": LibraryStats }`

### `GET /api/stats`

Returns the same `stats` object as `GET /api/papers`.

### `GET /api/search?q=`

Runs the server-side Fuse index over titles, authors, journal, DOI, topics,
keywords, takeaway, quote text, and quote keywords.

`200` → `{ "papers": Paper[], "query": "…" }`

## Quotes

### `POST /api/papers/:id/quotes`

```json
{
  "text": "A quotable line.",
  "reference": "p. 7",
  "role": "Core Claim",
  "keywords": ["evidence"]
}
```

`201` → `{ "paper": Paper }`

### `PUT /api/papers/:id/quotes/:quoteId`

Partial quote update (`text`, `reference`, `role`, `keywords`).
`200` → `{ "paper": Paper }`

### `DELETE /api/papers/:id/quotes/:quoteId`

`200` → `{ "paper": Paper }`

## Extraction

### `POST /api/extract`

```json
{ "input": "https://arxiv.org/abs/2301.12345" }
```

Accepts a URL, raw DOI, DOI link, or arXiv ID. Returns:

```json
{
  "title": "Paper title",
  "authors": ["…"],
  "journal": "…",
  "year": 2024,
  "doi": "10.1234/…",
  "url": "https://…",
  "abstract": "…",
  "source": "crossref",
  "warning": "optional human-readable note",
  "duplicates": [
    {
      "paper": { "id": "p_…", "title": "…", "authors": ["…"], "year": 2024, "doi": "…", "url": "…" },
      "reason": "doi",
      "score": 0.04
    }
  ]
}
```

`source` is `crossref`, `arxiv`, `html`, or `manual`. Publisher blocks (403),
timeouts, and missing metadata return `200` with `source: "manual"` and a `warning`
so the UI can preserve input. Invalid input returns `400`; a private/local URL
returns `400`; an oversized page returns `413`; an upstream timeout returns `504`.

### `GET /api/duplicates?doi=&url=&title=&exclude=`

`exclude` is a paper ID to ignore (for edit flows). Returns
`{ "duplicates": DuplicateMatch[] }` with reasons `doi`, `url`, or `title`
(fuzzy; score < 0.18 or an exact normalised match).

## Exports

| Endpoint | Content-Type | Filename |
| --- | --- | --- |
| `GET /api/export/papers.csv` | `text/plain` | `quill-papers.csv` |
| `GET /api/export/quotes.csv` | `text/plain` | `quill-quotes.csv` |
| `GET /api/export/library.bib` | `application/x-bibtex` | `quill-library.bib` |
| `POST /api/export/synthesis` | `text/markdown` | `quill-synthesis-<scope>.md` |

### `POST /api/export/synthesis`

```json
{ "ids": ["p_1", "p_2"] }
```

or

```json
{ "topic": "AI & Work" }
```

or

```json
{ "keyword": "verification" }
```

Priority: `ids` → `topic` → `keyword` → whole library. Topic matching is exact
(case-insensitive) against paper topics. Keyword matching is exact against paper
or quote keywords. Empty matches return `400`.

The Markdown includes YAML frontmatter, an overview table, a section per paper
with APA citation, venue/methodology/status, topics, keywords, takeaway, all
quotes with role/reference/keywords, and personal notes.

### `GET /api/citations/:id`

Convenience endpoint returning per-quote formatted citations:

```json
{
  "citations": { "apa": "…", "ieee": "…", "bibtex": "…" },
  "quoteCitations": [
    { "id": "q_…", "citation": "“quote” (Author, 2024, p. 7)" }
  ]
}
```

## Static app

In production (`NODE_ENV=production`), Fastify serves `dist/`. Non-API GET requests
fall back to `dist/index.html` so `?view=` and `?paper=` deep links work. API
requests that miss return JSON 404s.

## Limits and security

- Request body limit: 2 MB.
- Outbound fetch timeout: 12 s; max page size 4 MB.
- Outbound URLs must be `http(s)` and must not target localhost, private IPv4
  ranges, link-local, `.local`, or `::1`.
- The server binds to `127.0.0.1`. There is no authentication because there is no
  network exposure by default; do not expose it publicly without adding auth.
