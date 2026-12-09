# Data format

> The Markdown file is the source of truth. CSVs are derived exports, regenerated
> after every mutation. Quill never uses a database.

## Directory layout

```text
data/
├── papers/
│   └── <slug>.md
├── index.csv
└── quotes.csv
```

- `<slug>` is created from the title at paper creation:
  lowercase, accents stripped, non-alphanumerics → `-`, max 64 chars.
- The filename **does not change** when the title is edited. `index.csv.file_path`
  is the authoritative mapping.
- Duplicate slugs get `-2`, `-3`, … at creation.
- `QUILL_DATA_DIR` can point at a different root. The server creates `papers/`.

## Paper Markdown

### Frontmatter

| Key | Type | Rules |
| --- | --- | --- |
| `id` | string | `p_` + 10 lowercase hex chars. Stable. |
| `title` | string | Required, non-empty. |
| `authors` | string[] | Order preserved; may be empty. |
| `journal` | string | Venue or empty. |
| `year` | number \| null | Four-digit year. |
| `doi` | string | Normalised (lowercase, no `https://doi.org/` prefix). |
| `url` | string | Publisher/landing URL or empty. |
| `status` | enum | `to-read` · `reading` · `read` · `cited`. |
| `methodology` | enum | `Empirical` · `Meta-Analysis` · `Theoretical` · `Qualitative` · `Survey` · `Review` · `Other`. |
| `topics` | string[] | Broad research areas. |
| `keywords` | string[] | Paper-level keywords. |
| `date_added` | string | ISO `YYYY-MM-DD`; quoted in YAML to avoid Date parsing. |

### Body

Exactly three level-2 sections, in this order:

```markdown
## Key Takeaway / TL;DR

One to three sentences.

## Quotes

### Quote 1
- **ID:** q_ab12cd34ef
- **Reference:** p. 14
- **Role:** Empirical Evidence
- **Keywords:** trust, automation

> First line of the quote.
> Second line.

### Quote 2
- **ID:** q_ef56ab78cd
- **Reference:** Section 3.2
- **Role:** Limitation / Gap
- **Keywords:** scope

> Another quote.

## Personal Notes

Free-form Markdown. May contain `-`, `*`, links, and blank lines.
```

If there are no quotes, the section contains `_No quotes yet._`. If the takeaway
or notes are empty, the serializer writes `_No summary yet._` / `_No notes yet._`.
Both placeholders parse back as an empty value only if you treat them that way;
the current UI displays them as text. Prefer writing real content.

### Quote roles

| Role | Intended use |
| --- | --- |
| `Core Claim` | The paper’s central argument. |
| `Empirical Evidence` | A result, statistic, or experimental finding. |
| `Methodology` | Design, sample, procedure, or measurement. |
| `Limitation / Gap` | Caveat, boundary condition, future work. |
| `Definition` | A term or framework the paper defines. |

### Parsing rules

Implemented in `parseMarkdown()` in `server/storage.ts`.

- YAML is parsed with `gray-matter`.
- Missing `id` → `p_` + hash of filename.
- Missing/unknown `status`, `methodology`, `role` → defaults.
- `authors`/`topics`/`keywords` accept YAML lists or comma/semicolon strings.
- Sections are found by heading text. Notes run to EOF, so notes may contain `##`.
- Quote blocks are split on lines starting with `### Quote`. Each block reads
  `- **ID:**`, `- **Reference:**`, `- **Role:**`, `- **Keywords:**`, then every
  line starting with `>` (the `> ` prefix is stripped). Blocks without quote text
  are ignored.
- Quote IDs are preserved; missing IDs are generated.
- CRLF is normalised to LF on read.
- The parser is deliberately forgiving so a human can edit a file without breaking
  the app.

### Serialization rules

Implemented in `serializePaper()`.

- Frontmatter key order is fixed: `id, title, authors, journal, year, doi, url,
  status, methodology, topics, keywords, date_added`.
- Quotes are numbered in array order (`### Quote 1`…).
- Every line of quote text is prefixed with `> `.
- Writes are atomic: temp file in the same directory, then `rename`.
- After a write, `refresh()` reloads all papers and regenerates both CSVs.

### Manual editing

You may edit files by hand. Keep the frontmatter keys and quote metadata format.
Restart the server (or trigger any mutation through the UI) to rebuild the
in-memory index and CSVs. Do not edit `index.csv`/`quotes.csv` expecting changes
to persist — they are overwritten.

## `index.csv`

One row per paper, in the same order as the library list.

```csv
id,title,authors,journal,year,doi,url,status,methodology,topics,keywords,quote_count,file_path
p_0fededeeb7,Experimental evidence on the productivity effects of generative AI,Shakked Noy; Whitney Zhang,Science,2023,10.1126/science.adh2586,https://www.science.org/doi/10.1126/science.adh2586,read,Empirical,AI & Work; Writing Productivity,generative AI; field experiment; writing; productivity,3,papers/experimental-evidence-on-the-productivity-effects-of-generative.md
```

- Multi-value fields are joined with `; `.
- CSV quoting follows RFC 4180 (PapaParse `unparse`).
- `quote_count` is derived.
- Empty year is an empty cell.

## `quotes.csv`

One row per quote, flattened across papers.

```csv
quote_id,paper_id,paper_title,authors,year,page,role_tag,keywords,quote_text
q_noy01,p_0fededeeb7,Experimental evidence on the productivity effects of generative AI,Shakked Noy; Whitney Zhang,2023,p. 1,Core Claim,productivity; writing quality; experience,"Access to the AI assistant increased ..."
```

`page` is the free-text page/section reference. `role_tag` matches the role enum.
`keywords` are quote-level keywords.

## Consistency guarantees

- A successful create/edit/delete returns only after the `.md` file and both CSVs
  are written.
- Mutations are serialized through an internal promise queue, so concurrent
  requests cannot interleave writes.
- A crash between the Markdown write and CSV regeneration leaves the `.md` source
  correct; the next mutation (or restart, which calls `refresh()`) repairs the CSVs.
- `data/.trash` is gitignored and unused; deletes are permanent.

## Backup and versioning

Because everything is flat text:

```bash
cp -R data ~/Backups/quill-$(date +%F)
# or
git add data && git commit -m "Library snapshot"
```

Quill’s own demo data is committed. For a private library, either keep `data/`
out of the repository or point `QUILL_DATA_DIR` at a private folder.
