import Papa from 'papaparse';
import Fuse from 'fuse.js';
import type {
  DuplicateMatch,
  ExtractResult,
  LibraryStats,
  Paper,
  PaperDraft,
  Quote,
} from '../../shared/types';
import { SEED_PAPERS } from '../../server/seed-data';
import {
  apaCitation,
  bibtexEntry,
  ieeeCitation,
  libraryBibtex,
  synthesisMarkdown,
} from '../../server/citations';
import type { PaperCitations } from './api';
import { buildFacets } from './filters';

/**
 * Static demo adapter for GitHub Pages. There is no filesystem or server in the
 * browser, so the demo persists the same Paper objects in localStorage instead.
 * The local Quill app continues to use Markdown + CSV files via the Fastify API.
 */
const STORAGE_KEY = 'quill-static-demo-v1';
const DOI_PATTERN = /10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i;
const ARXIV_PATTERN =
  /arxiv\.org\/(?:abs|pdf)\/((?:\d{4}\.\d{4,5})(?:v\d+)?|[a-z-]+\/\d{7})(?:\.pdf)?/i;

const INDEX_COLUMNS = [
  'id',
  'title',
  'authors',
  'journal',
  'year',
  'doi',
  'url',
  'status',
  'methodology',
  'topics',
  'keywords',
  'quote_count',
  'file_path',
] as const;

const QUOTE_COLUMNS = [
  'quote_id',
  'paper_id',
  'paper_title',
  'authors',
  'year',
  'page',
  'role_tag',
  'keywords',
  'quote_text',
] as const;

export interface DemoExport {
  content: string;
  filename: string;
  mime: string;
}

let papers: Paper[] | null = null;

const randomId = (prefix: string): string =>
  `${prefix}_${Array.from(crypto.getRandomValues(new Uint8Array(5)))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')}`;

const today = (): string => new Date().toISOString().slice(0, 10);

const slugify = (input: string): string =>
  input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'paper';

const normalizeDoi = (doi: string): string =>
  doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .replace(/[.,;\s]+$/, '')
    .toLowerCase();

const normalizeUrl = (url: string): string =>
  url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[#?].*$/, '')
    .replace(/\/+$/, '');

const normalizeTitle = (title: string): string =>
  title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const byDate = (a: Paper, b: Paper): number =>
  b.date_added.localeCompare(a.date_added) || a.title.localeCompare(b.title);

const seedPapers = (): Paper[] =>
  SEED_PAPERS.map((draft, index) => ({
    ...draft,
    id: `p_demo${String(index + 1).padStart(4, '0')}`,
    date_added: draft.date_added ?? today(),
    quotes: (draft.quotes ?? []) as Quote[],
  }));

function persist(): void {
  if (!papers) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, papers }));
  } catch {
    throw new Error('Browser storage is full. Reset the demo or remove some quotes.');
  }
}

function store(): Paper[] {
  if (papers) return papers;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { papers?: Paper[] };
      if (Array.isArray(parsed.papers) && parsed.papers.length >= 0) {
        papers = parsed.papers.sort(byDate);
        return papers;
      }
    }
  } catch {
    // Fall through to seed data.
  }
  papers = seedPapers().sort(byDate);
  persist();
  return papers;
}

const clone = (paper: Paper): Paper => JSON.parse(JSON.stringify(paper)) as Paper;
const cloneQuotes = (paper: Paper): Quote[] => paper.quotes.map((quote) => ({ ...quote }));

function normalizeQuote(quote: Partial<Quote>): Quote {
  return {
    id: quote.id && /^q_[a-z0-9]+$/i.test(quote.id) ? quote.id : randomId('q'),
    text: (quote.text ?? '').trim(),
    reference: (quote.reference ?? '').trim(),
    role: quote.role ?? 'Core Claim',
    keywords: (quote.keywords ?? []).map((keyword) => keyword.trim()).filter(Boolean),
  };
}

function normalizeDraft(draft: PaperDraft): Omit<Paper, 'id' | 'date_added' | 'quotes'> {
  return {
    title: draft.title.trim() || 'Untitled paper',
    authors: (draft.authors ?? []).map((author) => author.trim()).filter(Boolean),
    journal: (draft.journal ?? '').trim(),
    year: draft.year ?? null,
    doi: normalizeDoi(draft.doi ?? ''),
    url: (draft.url ?? '').trim(),
    status: draft.status ?? 'to-read',
    methodology: draft.methodology ?? 'Other',
    topics: (draft.topics ?? []).map((topic) => topic.trim()).filter(Boolean),
    keywords: (draft.keywords ?? []).map((keyword) => keyword.trim()).filter(Boolean),
    takeaway: (draft.takeaway ?? '').trim(),
    notes: (draft.notes ?? '').trim(),
  };
}

const citationsFor = (paper: Paper): PaperCitations => ({
  apa: apaCitation(paper),
  ieee: ieeeCitation(paper),
  bibtex: bibtexEntry(paper),
});

function statsFor(library: Paper[]): LibraryStats {
  const byStatus = { 'to-read': 0, reading: 0, read: 0, cited: 0 };
  for (const paper of library) byStatus[paper.status] += 1;
  const facets = buildFacets(library);
  return {
    total: library.length,
    quotes: library.reduce((sum, paper) => sum + paper.quotes.length, 0),
    byStatus,
    topics: facets.topics,
    methodologies: facets.methodologies,
    authors: facets.authors,
    journals: facets.journals,
  };
}

function checkDuplicate(
  candidate: { doi?: string; url?: string; title?: string },
  excludeId?: string,
): DuplicateMatch[] {
  const library = store();
  const doi = normalizeDoi(candidate.doi ?? '');
  const url = normalizeUrl(candidate.url ?? '');
  const title = normalizeTitle(candidate.title ?? '');
  const results: DuplicateMatch[] = [];
  const seen = new Set<string>();

  const push = (paper: Paper, reason: DuplicateMatch['reason'], score?: number) => {
    if (paper.id === excludeId || seen.has(paper.id)) return;
    seen.add(paper.id);
    results.push({
      paper: {
        id: paper.id,
        title: paper.title,
        authors: paper.authors,
        year: paper.year,
        doi: paper.doi,
        url: paper.url,
      },
      reason,
      score,
    });
  };

  for (const paper of library) {
    if (doi && paper.doi && normalizeDoi(paper.doi) === doi) push(paper, 'doi');
  }
  for (const paper of library) {
    if (url && paper.url && normalizeUrl(paper.url) === url) push(paper, 'url');
  }
  if (title.length >= 12 && results.length === 0) {
    const fuse = new Fuse(library, {
      keys: ['title'],
      threshold: 0.26,
      ignoreLocation: true,
      includeScore: true,
    });
    for (const result of fuse.search(title)) {
      if (
        normalizeTitle(result.item.title) === title ||
        (result.score ?? 1) < 0.18
      ) {
        push(result.item, 'title', result.score ?? 0);
      }
    }
  }
  return results;
}

/* ------------------------------------------------------------------ */
/* Demo metadata extraction (browser CORS limits apply)                */
/* ------------------------------------------------------------------ */

const clean = (value: string | null | undefined): string =>
  (value ?? '').replace(/\s+/g, ' ').trim();

const stripHtml = (value: string): string => clean(value.replace(/<[^>]+>/g, ' '));

function parseHtmlMetadata(html: string, pageUrl: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const meta = new Map<string, string[]>();
  doc.querySelectorAll('meta').forEach((node) => {
    const key = (node.getAttribute('name') || node.getAttribute('property') || '')
      .toLowerCase()
      .trim();
    const value = clean(node.getAttribute('content'));
    if (!key || !value) return;
    meta.set(key, [...(meta.get(key) ?? []), value]);
  });
  const first = (...keys: string[]): string => {
    for (const key of keys) {
      const value = meta.get(key.toLowerCase())?.[0];
      if (value) return value;
    }
    return '';
  };

  const rawTitle = clean(doc.querySelector('title')?.textContent);
  const title =
    first('citation_title', 'dc.title', 'og:title') ||
    rawTitle.replace(/\s+[|\-–—]\s+[^|–—-]{2,48}$/, '').trim();
  const authors = meta.get('citation_author') ?? meta.get('dc.creator') ?? [];
  const journal = first('citation_journal_title', 'citation_conference_title', 'dc.source');
  const yearText = first(
    'citation_publication_date',
    'citation_date',
    'dc.date',
    'article:published_time',
  );
  const yearMatch = yearText.match(/(19|20)\d{2}/);

  return {
    title: clean(title),
    authors: authors.map(clean).filter(Boolean),
    journal: clean(journal),
    year: yearMatch ? Number(yearMatch[0]) : null,
    doi:
      first('citation_doi', 'dc.identifier') ||
      decodeURIComponent(pageUrl).match(DOI_PATTERN)?.[0] ||
      '',
    abstract: stripHtml(first('citation_abstract', 'description', 'og:description')),
  };
}

async function fromCrossref(doi: string) {
  try {
    const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      signal: AbortSignal.timeout(12_000),
      headers: { accept: 'application/json' },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      message?: {
        title?: string[];
        author?: Array<{ given?: string; family?: string; name?: string }>;
        'container-title'?: string[];
        issued?: { 'date-parts'?: number[][] };
        'published-print'?: { 'date-parts'?: number[][] };
        DOI?: string;
        URL?: string;
        abstract?: string;
      };
    };
    const message = payload.message;
    if (!message) return null;
    const authors = (message.author ?? [])
      .map((author) =>
        clean(
          author.name ??
            `${author.given ?? ''} ${author.family ?? ''}`.replace(/\s+/g, ' '),
        ),
      )
      .filter(Boolean);
    const date =
      message.issued?.['date-parts']?.[0] ??
      message['published-print']?.['date-parts']?.[0] ??
      [];
    return {
      title: clean(message.title?.[0]),
      authors,
      journal: clean(message['container-title']?.[0]),
      year: date[0] ?? null,
      doi: clean(message.DOI ?? doi),
      url: clean(message.URL ?? `https://doi.org/${doi}`),
      abstract: message.abstract ? stripHtml(message.abstract) : '',
    };
  } catch {
    return null;
  }
}

async function fromDataCite(arxivId: string) {
  const doi = `10.48550/arXiv.${arxivId}`;
  try {
    const response = await fetch(`https://api.datacite.org/dois/${encodeURIComponent(doi)}`, {
      signal: AbortSignal.timeout(12_000),
      headers: { accept: 'application/vnd.api+json' },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      data?: {
        attributes?: {
          titles?: Array<{ title?: string }>;
          creators?: Array<{ name?: string; givenName?: string; familyName?: string }>;
          publisher?: string | { name?: string };
          publicationYear?: number;
          doi?: string;
          url?: string;
          descriptions?: Array<{ description?: string }>;
        };
      };
    };
    const attributes = payload.data?.attributes;
    if (!attributes) return null;
    const publisher =
      typeof attributes.publisher === 'string'
        ? attributes.publisher
        : attributes.publisher?.name ?? '';
    return {
      title: clean(attributes.titles?.[0]?.title),
      authors: (attributes.creators ?? [])
        .map((creator) =>
          clean(
            creator.name ??
              `${creator.givenName ?? ''} ${creator.familyName ?? ''}`.replace(/\s+/g, ' '),
          ),
        )
        .filter(Boolean),
      journal: clean(publisher) || 'arXiv',
      year: attributes.publicationYear ?? null,
      doi: clean(attributes.doi ?? doi),
      url: clean(attributes.url ?? `https://arxiv.org/abs/${arxivId}`),
      abstract: stripHtml(attributes.descriptions?.[0]?.description ?? ''),
    };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Public demo API                                                     */
/* ------------------------------------------------------------------ */

export const staticApi = {
  async list() {
    return { papers: store().map(clone), stats: statsFor(store()) };
  },

  async get(id: string) {
    const paper = store().find((item) => item.id === id);
    if (!paper) throw new Error('Paper not found');
    return { paper: clone(paper), citations: citationsFor(paper) };
  },

  async create(draft: PaperDraft) {
    const normalized = normalizeDraft(draft);
    const paper: Paper = {
      ...normalized,
      id: randomId('p'),
      date_added: today(),
      quotes: (draft.quotes ?? []).map(normalizeQuote).filter((quote) => quote.text),
    };
    papers = [paper, ...store()].sort(byDate);
    persist();
    return { paper: clone(paper), citations: citationsFor(paper) };
  },

  async update(id: string, patch: Partial<PaperDraft>) {
    const current = store().find((item) => item.id === id);
    if (!current) throw new Error('Paper not found');
    const next: Paper = {
      ...current,
      ...(patch.title !== undefined ? { title: patch.title.trim() || current.title } : {}),
      ...(patch.authors !== undefined ? { authors: patch.authors } : {}),
      ...(patch.journal !== undefined ? { journal: patch.journal.trim() } : {}),
      ...(patch.year !== undefined ? { year: patch.year } : {}),
      ...(patch.doi !== undefined ? { doi: normalizeDoi(patch.doi) } : {}),
      ...(patch.url !== undefined ? { url: patch.url.trim() } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.methodology !== undefined ? { methodology: patch.methodology } : {}),
      ...(patch.topics !== undefined ? { topics: patch.topics } : {}),
      ...(patch.keywords !== undefined ? { keywords: patch.keywords } : {}),
      ...(patch.takeaway !== undefined ? { takeaway: patch.takeaway.trim() } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes.trim() } : {}),
      ...(patch.quotes !== undefined
        ? { quotes: patch.quotes.map(normalizeQuote) }
        : {}),
    };
    papers = store()
      .map((item) => (item.id === id ? next : item))
      .sort(byDate);
    persist();
    return { paper: clone(next), citations: citationsFor(next) };
  },

  async remove(id: string) {
    papers = store().filter((paper) => paper.id !== id);
    persist();
    return { ok: true, papers: papers.map(clone), stats: statsFor(papers) };
  },

  async extract(input: string): Promise<ExtractResult> {
    const raw = input.trim();
    if (!raw) throw new Error('Paste a paper URL, DOI, or arXiv ID first.');

    const explicitDoi = (
      raw.match(/^10\.\d{4,9}\/\S+$/)?.[0] ??
      raw.match(/doi\.org\/(10\.\d{4,9}\/[^\s?#]+)/i)?.[1] ??
      raw.match(DOI_PATTERN)?.[0] ??
      ''
    ).replace(/[.,;]+$/, '');
    const arxivId =
      raw.match(ARXIV_PATTERN)?.[1] ??
      raw.match(/^arxiv:\s*((?:\d{4}\.\d{4,5})(?:v\d+)?)$/i)?.[1] ??
      '';
    const isUrl = /^https?:\/\//i.test(raw);

    const build = (fields: {
      title?: string;
      authors?: string[];
      journal?: string;
      year?: number | null;
      doi?: string;
      url?: string;
      abstract?: string;
      source: ExtractResult['source'];
      warning?: string;
    }): ExtractResult => {
      const result: ExtractResult = {
        title: clean(fields.title),
        authors: [...new Set((fields.authors ?? []).map(clean).filter(Boolean))],
        journal: clean(fields.journal),
        year: fields.year ?? null,
        doi: clean(fields.doi).replace(/[.,;]+$/, ''),
        url: clean(fields.url ?? (isUrl ? raw : '')),
        abstract: clean(fields.abstract),
        source: fields.source,
        warning: fields.warning,
        duplicates: [],
      };
      result.duplicates = checkDuplicate({
        doi: result.doi,
        url: result.url,
        title: result.title,
      });
      return result;
    };

    if (explicitDoi) {
      const crossref = await fromCrossref(explicitDoi);
      if (crossref) {
        return build({ ...crossref, source: 'crossref' });
      }
    }

    if (arxivId) {
      const datacite = await fromDataCite(arxivId);
      if (datacite) return build({ ...datacite, source: 'arxiv' });
      return build({
        doi: `10.48550/arXiv.${arxivId}`,
        url: `https://arxiv.org/abs/${arxivId}`,
        source: 'manual',
        warning:
          'The static demo could not reach the arXiv metadata service. Complete the details manually.',
      });
    }

    if (explicitDoi) {
      return build({
        doi: explicitDoi,
        url: `https://doi.org/${explicitDoi}`,
        source: 'manual',
        warning:
          'Crossref did not respond. Check the DOI or complete the details manually.',
      });
    }

    if (isUrl) {
      try {
        const response = await fetch(raw, { signal: AbortSignal.timeout(12_000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const html = await response.text();
        const parsed = parseHtmlMetadata(html, raw);
        let merged = parsed;
        if (parsed.doi) {
          const crossref = await fromCrossref(parsed.doi);
          if (crossref) {
            merged = {
              title: crossref.title || parsed.title,
              authors: crossref.authors.length ? crossref.authors : parsed.authors,
              journal: crossref.journal || parsed.journal,
              year: crossref.year ?? parsed.year,
              doi: crossref.doi || parsed.doi,
              abstract: crossref.abstract || parsed.abstract,
            };
          }
        }
        return build({
          ...merged,
          url: raw,
          source: 'html',
          warning: merged.title
            ? undefined
            : 'No citation metadata was found on that page. Complete the form manually.',
        });
      } catch {
        return build({
          url: raw,
          source: 'manual',
          warning:
            'The static GitHub Pages demo cannot fetch publisher pages directly (browser CORS). Paste the DOI for Crossref lookup, or complete the form manually — your link is preserved.',
        });
      }
    }

    throw new Error(
      'Enter a valid URL, DOI (10.xxxx/…), or arXiv ID (e.g. 2301.12345).',
    );
  },

  async duplicates(params: {
    doi?: string;
    url?: string;
    title?: string;
    exclude?: string;
  }) {
    return { duplicates: checkDuplicate(params, params.exclude) };
  },

  async addQuote(paperId: string, quote: Partial<Quote>) {
    const paper = store().find((item) => item.id === paperId);
    if (!paper) throw new Error('Paper not found');
    const normalized = normalizeQuote(quote);
    if (!normalized.text) throw new Error('Quote text is required');
    const next = { ...paper, quotes: [...cloneQuotes(paper), normalized] };
    papers = store().map((item) => (item.id === paperId ? next : item));
    persist();
    return { paper: clone(next) };
  },

  async updateQuote(paperId: string, quoteId: string, patch: Partial<Quote>) {
    const paper = store().find((item) => item.id === paperId);
    if (!paper) throw new Error('Paper not found');
    if (!paper.quotes.some((quote) => quote.id === quoteId)) {
      throw new Error('Quote not found');
    }
    const next = {
      ...paper,
      quotes: paper.quotes.map((quote) =>
        quote.id === quoteId ? normalizeQuote({ ...quote, ...patch, id: quote.id }) : quote,
      ),
    };
    papers = store().map((item) => (item.id === paperId ? next : item));
    persist();
    return { paper: clone(next) };
  },

  async deleteQuote(paperId: string, quoteId: string) {
    const paper = store().find((item) => item.id === paperId);
    if (!paper) throw new Error('Paper not found');
    const next = { ...paper, quotes: paper.quotes.filter((quote) => quote.id !== quoteId) };
    papers = store().map((item) => (item.id === paperId ? next : item));
    persist();
    return { paper: clone(next) };
  },

  exportText(kind: 'papers' | 'quotes' | 'bib'): DemoExport {
    const library = store();
    if (kind === 'bib') {
      return {
        content: libraryBibtex(library),
        filename: 'quill-library.bib',
        mime: 'application/x-bibtex;charset=utf-8',
      };
    }
    const csv = (rows: unknown[], columns: readonly string[]): string =>
      rows.length
        ? `${Papa.unparse(rows, { columns: [...columns], newline: '\n' })}\n`
        : `${columns.join(',')}\n`;

    if (kind === 'papers') {
      const rows = library.map((paper) => ({
        id: paper.id,
        title: paper.title,
        authors: paper.authors.join('; '),
        journal: paper.journal,
        year: paper.year ?? '',
        doi: paper.doi,
        url: paper.url,
        status: paper.status,
        methodology: paper.methodology,
        topics: paper.topics.join('; '),
        keywords: paper.keywords.join('; '),
        quote_count: paper.quotes.length,
        file_path: `papers/${slugify(paper.title)}.md`,
      }));
      return {
        content: csv(rows, INDEX_COLUMNS),
        filename: 'quill-papers.csv',
        mime: 'text/csv;charset=utf-8',
      };
    }
    const rows = library.flatMap((paper) =>
      paper.quotes.map((quote) => ({
        quote_id: quote.id,
        paper_id: paper.id,
        paper_title: paper.title,
        authors: paper.authors.join('; '),
        year: paper.year ?? '',
        page: quote.reference,
        role_tag: quote.role,
        keywords: quote.keywords.join('; '),
        quote_text: quote.text,
      })),
    );
    return {
      content: csv(rows, QUOTE_COLUMNS),
      filename: 'quill-quotes.csv',
      mime: 'text/csv;charset=utf-8',
    };
  },

  synthesis(payload: { ids?: string[]; topic?: string; keyword?: string }): DemoExport {
    let library = store();
    let scope = payload.topic?.trim() || payload.keyword?.trim() || '';

    if (payload.ids?.length) {
      const selected = new Set(payload.ids);
      library = library.filter((paper) => selected.has(paper.id));
    } else if (payload.topic?.trim()) {
      const needle = payload.topic.trim().toLowerCase();
      library = library.filter((paper) =>
        paper.topics.some((topic) => topic.toLowerCase() === needle),
      );
    } else if (payload.keyword?.trim()) {
      const needle = payload.keyword.trim().toLowerCase();
      library = library.filter(
        (paper) =>
          paper.keywords.some((keyword) => keyword.toLowerCase() === needle) ||
          paper.quotes.some((quote) =>
            quote.keywords.some((keyword) => keyword.toLowerCase() === needle),
          ),
      );
    }

    if (library.length === 0) {
      throw new Error('No papers matched that synthesis selection.');
    }
    if (!scope) scope = 'selected papers';
    return {
      content: synthesisMarkdown(library, {
        topic: payload.topic,
        keyword: payload.keyword,
      }),
      filename: `quill-synthesis-${slugify(scope)}.md`,
      mime: 'text/markdown;charset=utf-8',
    };
  },
};

export function resetDemoLibrary(): void {
  papers = null;
  localStorage.removeItem(STORAGE_KEY);
}
