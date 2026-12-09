# Data model and flat-file contract

## Paper (shared/types.ts)

```ts
id: string                 // p_ + 10 hex
title: string
authors: string[]
journal: string
year: number | null
doi: string                // normalised, lowercase
url: string
status: 'to-read' | 'reading' | 'read' | 'cited'
methodology: 'Empirical' | 'Meta-Analysis' | 'Theoretical' |
             'Qualitative' | 'Survey' | 'Review' | 'Other'
topics: string[]
keywords: string[]
date_added: string         // YYYY-MM-DD
takeaway: string
notes: string
quotes: Quote[]
```

```ts
Quote {
  id: string               // q_ + 10 hex
  text: string             // required
  reference: string        // "p. 14", "Section 3.2", or ""
  role: 'Core Claim' | 'Empirical Evidence' | 'Methodology' |
        'Limitation / Gap' | 'Definition'
  keywords: string[]
}
```

`PaperDraft` = everything except `id/date_added/quotes`, with those optional and
quotes typed `Array<Partial<Quote>>` so the server can assign IDs.

## Markdown layout

`data/papers/<slug>.md`; filename from title at creation, **never renamed**.

```markdown
---
id: p_ab12cd34ef
title: Paper title
authors:
  - Ada Lovelace
  - Alan Turing
journal: Journal of Tests
year: 2025
doi: 10.1234/test
url: 'https://example.org/test'
status: reading
methodology: Empirical
topics:
  - Methods
keywords:
  - flat files
date_added: '2026-01-02'
---
## Key Takeaway / TL;DR

Summary text.

## Quotes

### Quote 1
- **ID:** q_ab12cd34ef
- **Reference:** p. 14
- **Role:** Empirical Evidence
- **Keywords:** trust, automation

> First line.
> Second line.

## Personal Notes

Free-form.
```

Rules:

- Heading text is exact; notes run to EOF (may contain `##`).
- Quote parser: split `/^###\s+Quote\b.*$/m`; read the four metadata lines; join
  lines starting with `>`, stripping `> `.
- Missing IDs get generated; unknown enums coerce to defaults.
- `date_added` should be quoted in YAML so js-yaml does not make a `Date`.
- Serializer writes fixed frontmatter order and `> ` per line.
- Writes: temp file + rename. All mutations serialized through a promise queue.
- After each write, refresh all files, rebuild Fuse, regenerate both CSVs.

## CSV columns

`index.csv`:
`id,title,authors,journal,year,doi,url,status,methodology,topics,keywords,quote_count,file_path`

`quotes.csv`:
`quote_id,paper_id,paper_title,authors,year,page,role_tag,keywords,quote_text`

- Multi-values joined with `; `.
- `file_path` = `papers/<slug>.md`.
- Paper order: `date_added` desc, then title.
- RFC 4180 quoting via PapaParse; trailing newline.
- CSVs are derived; never accept writes to them.

## Normalisation

- DOI: trim, drop `https://doi.org/`, `doi:`, lowercase, strip trailing `.,;`.
- URL: lowercase, drop scheme/`www.`, drop query/hash, trailing slash.
- Title: lowercase, strip accents/punctuation, collapse spaces.
- Duplicate order: DOI → URL → fuzzy title (Fuse threshold 0.26, only if no
  exact hits; require length ≥ 12; accept exact normalised or score < 0.18).

## Seed data

Three real papers (Noy & Zhang 2023; Brynjolfsson/Rock/Syverson 2019;
Dell’Acqua et al. 2023), nine short quotes, statuses read/reading/cited,
methodologies Empirical/Theory, topics AI & Work + specifics. Enough for a full
matrix and quote-feed grouping on first boot.
