export const STATUSES = ['to-read', 'reading', 'read', 'cited'] as const;
export type ReadingStatus = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<ReadingStatus, string> = {
  'to-read': 'To read',
  reading: 'Reading',
  read: 'Read',
  cited: 'Cited',
};

export const METHODOLOGIES = [
  'Empirical',
  'Meta-Analysis',
  'Theoretical',
  'Qualitative',
  'Survey',
  'Review',
  'Other',
] as const;
export type Methodology = (typeof METHODOLOGIES)[number];

export const QUOTE_ROLES = [
  'Core Claim',
  'Empirical Evidence',
  'Methodology',
  'Limitation / Gap',
  'Definition',
] as const;
export type QuoteRole = (typeof QUOTE_ROLES)[number];

export interface Quote {
  id: string;
  text: string;
  /** Page or section reference, e.g. "p. 14" or "Section 3.2". */
  reference: string;
  role: QuoteRole;
  keywords: string[];
}

export interface Paper {
  id: string;
  title: string;
  authors: string[];
  journal: string;
  year: number | null;
  doi: string;
  url: string;
  status: ReadingStatus;
  methodology: Methodology;
  topics: string[];
  keywords: string[];
  date_added: string;
  takeaway: string;
  notes: string;
  quotes: Quote[];
}

export type PaperDraft = Omit<Paper, 'id' | 'date_added' | 'quotes'> & {
  id?: string;
  date_added?: string;
  quotes?: Array<Partial<Quote>>;
};

export interface DuplicateMatch {
  paper: Pick<Paper, 'id' | 'title' | 'authors' | 'year' | 'doi' | 'url'>;
  reason: 'doi' | 'url' | 'title';
  score?: number;
}

export interface ExtractResult {
  title: string;
  authors: string[];
  journal: string;
  year: number | null;
  doi: string;
  url: string;
  abstract?: string;
  source: 'crossref' | 'arxiv' | 'html' | 'manual';
  warning?: string;
  duplicates: DuplicateMatch[];
}

export interface LibraryStats {
  total: number;
  quotes: number;
  byStatus: Record<ReadingStatus, number>;
  topics: Array<{ name: string; count: number }>;
  methodologies: Array<{ name: string; count: number }>;
  authors: Array<{ name: string; count: number }>;
  journals: Array<{ name: string; count: number }>;
}
