import { randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import Papa from 'papaparse';
import Fuse from 'fuse.js';
import {
  METHODOLOGIES,
  QUOTE_ROLES,
  STATUSES,
  type DuplicateMatch,
  type LibraryStats,
  type Methodology,
  type Paper,
  type PaperDraft,
  type Quote,
  type QuoteRole,
  type ReadingStatus,
} from '../shared/types.js';
import { SEED_PAPERS } from './seed-data.js';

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

const TAKEAWAY_HEADING = '## Key Takeaway / TL;DR';
const QUOTES_HEADING = '## Quotes';
const NOTES_HEADING = '## Personal Notes';

export const slugify = (input: string): string =>
  input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '') || 'untitled';

const newId = (prefix: string): string =>
  `${prefix}_${randomBytes(5).toString('hex')}`;

const asString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : value == null ? fallback : String(value);

const asStringArray = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map((item) => asString(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/[;,]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

const asYear = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const match = asString(value).match(/\d{4}/);
  return match ? Number(match[0]) : null;
};

const normalizeStatus = (value: unknown): ReadingStatus =>
  STATUSES.includes(asString(value).toLowerCase() as ReadingStatus)
    ? (asString(value).toLowerCase() as ReadingStatus)
    : 'to-read';

const normalizeMethodology = (value: unknown): Methodology =>
  METHODOLOGIES.includes(asString(value) as Methodology)
    ? (asString(value) as Methodology)
    : 'Other';

const normalizeRole = (value: unknown): QuoteRole =>
  QUOTE_ROLES.includes(asString(value) as QuoteRole)
    ? (asString(value) as QuoteRole)
    : 'Core Claim';

const isoDate = (value: unknown): string => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const raw = asString(value);
  const match = raw.match(/\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString().slice(0, 10)
    : parsed.toISOString().slice(0, 10);
};

export const normalizeDoi = (doi: string): string =>
  doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .replace(/[.,;\s]+$/, '')
    .toLowerCase();

export const normalizeUrl = (url: string): string =>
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

/** Parse the Markdown body written by `serializePaper` (and tolerate hand edits). */
export function parseMarkdown(raw: string, fallbackId: string): Paper {
  const parsed = matter(raw);
  const data = parsed.data as Record<string, unknown>;
  const body = parsed.content.replace(/\r\n/g, '\n');

  const section = (heading: string, next: string[]): string => {
    const start = body.indexOf(heading);
    if (start === -1) return '';
    const after = body.slice(start + heading.length);
    let end = after.length;
    for (const marker of next) {
      const idx = after.indexOf(marker);
      if (idx !== -1 && idx < end) end = idx;
    }
    return after.slice(0, end).trim();
  };

  const takeaway = section(TAKEAWAY_HEADING, [QUOTES_HEADING, NOTES_HEADING]);
  const notes = section(NOTES_HEADING, []);
  const quotes: Quote[] = [];

  const quotesStart = body.indexOf(QUOTES_HEADING);
  if (quotesStart !== -1) {
    let quotesBody = body.slice(quotesStart + QUOTES_HEADING.length);
    const notesIdx = quotesBody.indexOf(NOTES_HEADING);
    if (notesIdx !== -1) quotesBody = quotesBody.slice(0, notesIdx);

    const blocks = quotesBody.split(/^###\s+Quote\b.*$/m).slice(1);
    for (const block of blocks) {
      const meta = (label: string): string => {
        const match = block.match(
          new RegExp(`^-\\s+\\*\\*${label}:?\\*\\*:?\\s*(.*)$`, 'm'),
        );
        return match ? match[1].trim() : '';
      };
      const text = block
        .split('\n')
        .filter((line) => line.trim().startsWith('>'))
        .map((line) => line.replace(/^\s*>\s?/, ''))
        .join('\n')
        .trim();
      if (!text) continue;
      quotes.push({
        id: meta('ID') || `q_${randomBytes(5).toString('hex')}`,
        text,
        reference: meta('Reference'),
        role: normalizeRole(meta('Role')),
        keywords: asStringArray(meta('Keywords')),
      });
    }
  }

  return {
    id: asString(data.id) || fallbackId,
    title: asString(data.title) || 'Untitled paper',
    authors: asStringArray(data.authors),
    journal: asString(data.journal),
    year: asYear(data.year),
    doi: normalizeDoi(asString(data.doi)),
    url: asString(data.url),
    status: normalizeStatus(data.status),
    methodology: normalizeMethodology(data.methodology),
    topics: asStringArray(data.topics),
    keywords: asStringArray(data.keywords),
    date_added: isoDate(data.date_added),
    takeaway,
    notes,
    quotes,
  };
}

export function serializePaper(paper: Paper): string {
  const frontmatter: Record<string, unknown> = {
    id: paper.id,
    title: paper.title,
    authors: paper.authors,
    journal: paper.journal,
    year: paper.year,
    doi: paper.doi,
    url: paper.url,
    status: paper.status,
    methodology: paper.methodology,
    topics: paper.topics,
    keywords: paper.keywords,
    date_added: paper.date_added,
  };

  const quoteBlocks = paper.quotes
    .map(
      (quote, index) => `### Quote ${index + 1}
- **ID:** ${quote.id}
- **Reference:** ${quote.reference || '—'}
- **Role:** ${quote.role}
- **Keywords:** ${quote.keywords.join(', ')}

${quote.text
  .split('\n')
  .map((line) => `> ${line}`)
  .join('\n')}`,
    )
    .join('\n\n');

  const body = `${TAKEAWAY_HEADING}

${paper.takeaway || '_No summary yet._'}

${QUOTES_HEADING}

${quoteBlocks || '_No quotes yet._'}

${NOTES_HEADING}

${paper.notes || '_No notes yet._'}
`;

  return matter.stringify(body, frontmatter);
}

const csvCell = (value: string): string =>
  /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
const toCsv = (columns: readonly string[], rows: unknown[][]): string =>
  [columns.join(','), ...rows.map((row) => row.map((cell) => csvCell(asString(cell))).join(','))].join(
    '\n',
  ) + '\n';

export interface LibraryOptions {
  dataDir: string;
  seed?: boolean;
  now?: () => Date;
}

export interface CreatePaperOptions {
  id?: string;
  dateAdded?: string;
}

export class Library {
  readonly dataDir: string;
  readonly papersDir: string;
  private readonly shouldSeed: boolean;
  private readonly now: () => Date;
  private papers: Paper[] = [];
  private fileById = new Map<string, string>();
  private fuse: Fuse<Paper> | null = null;
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(options: LibraryOptions) {
    this.dataDir = options.dataDir;
    this.papersDir = path.join(options.dataDir, 'papers');
    this.shouldSeed = options.seed ?? true;
    this.now = options.now ?? (() => new Date());
  }

  async init(): Promise<this> {
    await fs.mkdir(this.papersDir, { recursive: true });
    const files = await this.listPaperFiles();
    if (files.length === 0 && this.shouldSeed) {
      for (const draft of SEED_PAPERS) {
        await this.createPaper(draft, { dateAdded: draft.date_added });
      }
    }
    await this.refresh();
    return this;
  }

  private async listPaperFiles(): Promise<string[]> {
    const entries = await fs.readdir(this.papersDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .map((entry) => entry.name)
      .sort();
  }

  /** Re-read every Markdown file, rebuild the search index, and re-sync both CSVs. */
  async refresh(): Promise<void> {
    const files = await this.listPaperFiles();
    const papers: Paper[] = [];
    const fileById = new Map<string, string>();

    for (const file of files) {
      const raw = await fs.readFile(path.join(this.papersDir, file), 'utf8');
      const paper = parseMarkdown(raw, `p_${file.replace(/\.md$/, '')}`);
      papers.push(paper);
      fileById.set(paper.id, file);
    }

    papers.sort(
      (a, b) =>
        b.date_added.localeCompare(a.date_added) || a.title.localeCompare(b.title),
    );

    this.papers = papers;
    this.fileById = fileById;
    this.fuse = new Fuse(papers, {
      keys: [
        { name: 'title', weight: 2 },
        { name: 'authors', weight: 1.5 },
        { name: 'journal', weight: 1 },
        { name: 'topics', weight: 1.2 },
        { name: 'keywords', weight: 1.2 },
        { name: 'takeaway', weight: 1 },
        { name: 'doi', weight: 1 },
        { name: 'quotes.text', weight: 1.8 },
        { name: 'quotes.keywords', weight: 1 },
      ],
      threshold: 0.35,
      ignoreLocation: true,
      minMatchCharLength: 2,
    });
    await this.syncCsv();
  }

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const run = this.writeQueue.then(work, work);
    this.writeQueue = run.catch(() => undefined);
    return run;
  }

  private async atomicWrite(file: string, content: string): Promise<void> {
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmp, content, 'utf8');
    await fs.rename(tmp, file);
  }

  private uniqueFileName(title: string): string {
    const base = slugify(title);
    const taken = new Set(this.fileById.values());
    let candidate = `${base}.md`;
    let counter = 2;
    while (taken.has(candidate)) {
      candidate = `${base}-${counter}.md`;
      counter += 1;
    }
    return candidate;
  }

  private normalizeDraft(draft: PaperDraft): Omit<Paper, 'id' | 'date_added'> {
    return {
      title: draft.title.trim() || 'Untitled paper',
      authors: (draft.authors ?? []).map((a) => a.trim()).filter(Boolean),
      journal: (draft.journal ?? '').trim(),
      year: draft.year ?? null,
      doi: normalizeDoi(draft.doi ?? ''),
      url: (draft.url ?? '').trim(),
      status: normalizeStatus(draft.status),
      methodology: normalizeMethodology(draft.methodology),
      topics: (draft.topics ?? []).map((t) => t.trim()).filter(Boolean),
      keywords: (draft.keywords ?? []).map((k) => k.trim()).filter(Boolean),
      takeaway: (draft.takeaway ?? '').trim(),
      notes: (draft.notes ?? '').trim(),
      quotes: (draft.quotes ?? []).map((quote) => this.normalizeQuote(quote)),
    };
  }

  private normalizeQuote(quote: Partial<Quote>): Quote {
    return {
      id: quote.id && /^q_[a-z0-9]+$/i.test(quote.id) ? quote.id : newId('q'),
      text: (quote.text ?? '').trim(),
      reference: (quote.reference ?? '').trim(),
      role: normalizeRole(quote.role),
      keywords: asStringArray(quote.keywords),
    };
  }

  async createPaper(draft: PaperDraft, options: CreatePaperOptions = {}): Promise<Paper> {
    return this.enqueue(async () => {
      const paper: Paper = {
        ...this.normalizeDraft(draft),
        id: options.id ?? newId('p'),
        date_added: options.dateAdded ?? this.now().toISOString().slice(0, 10),
      };
      if (this.fileById.has(paper.id)) {
        throw new Error(`Paper ${paper.id} already exists`);
      }
      const fileName = this.uniqueFileName(paper.title);
      await this.atomicWrite(path.join(this.papersDir, fileName), serializePaper(paper));
      await this.refresh();
      return this.getPaper(paper.id) as Paper;
    });
  }

  async updatePaper(id: string, patch: Partial<PaperDraft>): Promise<Paper> {
    return this.enqueue(async () => {
      const current = this.getPaper(id);
      if (!current) throw new Error(`Paper ${id} not found`);
      const fileName = this.fileById.get(id);
      if (!fileName) throw new Error(`No file for paper ${id}`);

      const next: Paper = {
        ...current,
        title: patch.title !== undefined ? patch.title.trim() || current.title : current.title,
        authors: patch.authors !== undefined ? asStringArray(patch.authors) : current.authors,
        journal: patch.journal !== undefined ? patch.journal.trim() : current.journal,
        year: patch.year !== undefined ? patch.year : current.year,
        doi: patch.doi !== undefined ? normalizeDoi(patch.doi) : current.doi,
        url: patch.url !== undefined ? patch.url.trim() : current.url,
        status: patch.status !== undefined ? normalizeStatus(patch.status) : current.status,
        methodology:
          patch.methodology !== undefined
            ? normalizeMethodology(patch.methodology)
            : current.methodology,
        topics: patch.topics !== undefined ? asStringArray(patch.topics) : current.topics,
        keywords:
          patch.keywords !== undefined ? asStringArray(patch.keywords) : current.keywords,
        takeaway: patch.takeaway !== undefined ? patch.takeaway.trim() : current.takeaway,
        notes: patch.notes !== undefined ? patch.notes.trim() : current.notes,
        quotes:
          patch.quotes !== undefined
            ? patch.quotes.map((quote) => this.normalizeQuote(quote))
            : current.quotes,
      };

      await this.atomicWrite(path.join(this.papersDir, fileName), serializePaper(next));
      await this.refresh();
      return this.getPaper(id) as Paper;
    });
  }

  async deletePaper(id: string): Promise<boolean> {
    return this.enqueue(async () => {
      const fileName = this.fileById.get(id);
      if (!fileName) return false;
      await fs.unlink(path.join(this.papersDir, fileName));
      await this.refresh();
      return true;
    });
  }

  addQuote(paperId: string, quote: Partial<Quote>): Promise<Paper> {
    const paper = this.getPaper(paperId);
    if (!paper) throw new Error(`Paper ${paperId} not found`);
    const normalized = this.normalizeQuote(quote);
    if (!normalized.text) throw new Error('Quote text is required');
    return this.updatePaper(paperId, { quotes: [...paper.quotes, normalized] });
  }

  updateQuote(paperId: string, quoteId: string, patch: Partial<Quote>): Promise<Paper> {
    const paper = this.getPaper(paperId);
    if (!paper) throw new Error(`Paper ${paperId} not found`);
    const exists = paper.quotes.some((quote) => quote.id === quoteId);
    if (!exists) throw new Error(`Quote ${quoteId} not found`);
    const quotes = paper.quotes.map((quote) =>
      quote.id === quoteId
        ? this.normalizeQuote({
            ...quote,
            ...patch,
            id: quote.id,
          })
        : quote,
    );
    return this.updatePaper(paperId, { quotes });
  }

  deleteQuote(paperId: string, quoteId: string): Promise<Paper> {
    const paper = this.getPaper(paperId);
    if (!paper) throw new Error(`Paper ${paperId} not found`);
    return this.updatePaper(paperId, {
      quotes: paper.quotes.filter((quote) => quote.id !== quoteId),
    });
  }

  getPapers(): Paper[] {
    return this.papers;
  }

  getPaper(id: string): Paper | null {
    return this.papers.find((paper) => paper.id === id) ?? null;
  }

  search(query: string): Paper[] {
    if (!query.trim()) return this.papers;
    return (this.fuse?.search(query) ?? []).map((result) => result.item);
  }

  checkDuplicate(
    candidate: { doi?: string; url?: string; title?: string },
    excludeId?: string,
  ): DuplicateMatch[] {
    const matches: DuplicateMatch[] = [];
    const doi = normalizeDoi(candidate.doi ?? '');
    const url = normalizeUrl(candidate.url ?? '');
    const title = normalizeTitle(candidate.title ?? '');
    const seen = new Set<string>();

    const push = (paper: Paper, reason: DuplicateMatch['reason'], score?: number) => {
      if (paper.id === excludeId || seen.has(paper.id)) return;
      seen.add(paper.id);
      matches.push({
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

    for (const paper of this.papers) {
      if (doi && paper.doi && normalizeDoi(paper.doi) === doi) push(paper, 'doi');
    }
    for (const paper of this.papers) {
      if (url && paper.url && normalizeUrl(paper.url) === url) push(paper, 'url');
    }

    if (title.length >= 12 && !seen.size) {
      const titleFuse = new Fuse(this.papers, {
        keys: ['title'],
        threshold: 0.26,
        ignoreLocation: true,
        includeScore: true,
      });
      for (const result of titleFuse.search(title)) {
        if (normalizeTitle(result.item.title) === title) {
          push(result.item, 'title', result.score ?? 0);
        } else if ((result.score ?? 1) < 0.18) {
          push(result.item, 'title', result.score ?? 0);
        }
      }
    }

    return matches;
  }

  stats(): LibraryStats {
    const byStatus = Object.fromEntries(STATUSES.map((status) => [status, 0])) as Record<
      ReadingStatus,
      number
    >;
    const topics = new Map<string, number>();
    const methodologies = new Map<string, number>();
    const authors = new Map<string, number>();
    const journals = new Map<string, number>();
    const bump = (map: Map<string, number>, key: string) => {
      if (!key) return;
      map.set(key, (map.get(key) ?? 0) + 1);
    };

    for (const paper of this.papers) {
      byStatus[paper.status] += 1;
      paper.topics.forEach((topic) => bump(topics, topic));
      bump(methodologies, paper.methodology);
      paper.authors.forEach((author) => bump(authors, author));
      bump(journals, paper.journal);
    }

    const ranked = (map: Map<string, number>, limit = 20) =>
      [...map.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
        .slice(0, limit);

    return {
      total: this.papers.length,
      quotes: this.papers.reduce((sum, paper) => sum + paper.quotes.length, 0),
      byStatus,
      topics: ranked(topics),
      methodologies: ranked(methodologies),
      authors: ranked(authors),
      journals: ranked(journals),
    };
  }

  /** Rows in the same shape as index.csv, including the on-disk file path. */
  indexRows(): Record<(typeof INDEX_COLUMNS)[number], string | number>[] {
    return this.papers.map((paper) => ({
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
      file_path: `papers/${this.fileById.get(paper.id) ?? ''}`,
    }));
  }

  quoteRows(): Record<string, string | number>[] {
    return this.papers.flatMap((paper) =>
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
  }

  private async syncCsv(): Promise<void> {
    const indexCsv = Papa.unparse(
      this.indexRows().map((row) => ({ ...row })),
      { columns: [...INDEX_COLUMNS], newline: '\n' },
    );
    const quotesCsv = Papa.unparse(
      this.quoteRows().map((row) => ({ ...row })),
      { columns: [...QUOTE_COLUMNS], newline: '\n' },
    );
    await this.atomicWrite(path.join(this.dataDir, 'index.csv'), `${indexCsv}\n`);
    await this.atomicWrite(path.join(this.dataDir, 'quotes.csv'), `${quotesCsv}\n`);
  }

  async readExportFile(name: 'index.csv' | 'quotes.csv'): Promise<string> {
    return fs.readFile(path.join(this.dataDir, name), 'utf8');
  }
}

/** Kept for scripts and tests that want a cheap one-liner. */
export async function openLibrary(dataDir: string, seed = true): Promise<Library> {
  return new Library({ dataDir, seed }).init();
}

export { toCsv, INDEX_COLUMNS, QUOTE_COLUMNS };
