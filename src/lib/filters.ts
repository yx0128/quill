import type { Paper, QuoteRole, ReadingStatus } from '../../shared/types';

export interface Filters {
  status: ReadingStatus[];
  methodology: string;
  topic: string;
  author: string;
  journal: string;
  keyword: string;
  role: QuoteRole | '';
}

export const EMPTY_FILTERS: Filters = {
  status: [],
  methodology: '',
  topic: '',
  author: '',
  journal: '',
  keyword: '',
  role: '',
};

export interface Facet {
  name: string;
  count: number;
}

export interface Facets {
  topics: Facet[];
  methodologies: Facet[];
  authors: Facet[];
  journals: Facet[];
  keywords: Facet[];
}

const rank = (map: Map<string, number>, limit = 24): Facet[] =>
  [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);

export function buildFacets(papers: Paper[]): Facets {
  const topics = new Map<string, number>();
  const methodologies = new Map<string, number>();
  const authors = new Map<string, number>();
  const journals = new Map<string, number>();
  const keywords = new Map<string, number>();
  const bump = (map: Map<string, number>, key: string) => {
    if (!key) return;
    map.set(key, (map.get(key) ?? 0) + 1);
  };

  for (const paper of papers) {
    paper.topics.forEach((topic) => bump(topics, topic));
    bump(methodologies, paper.methodology);
    paper.authors.forEach((author) => bump(authors, author));
    bump(journals, paper.journal);
    paper.keywords.forEach((keyword) => bump(keywords, keyword));
    paper.quotes.forEach((quote) =>
      quote.keywords.forEach((keyword) => bump(keywords, keyword)),
    );
  }

  return {
    topics: rank(topics),
    methodologies: rank(methodologies),
    authors: rank(authors, 60),
    journals: rank(journals, 60),
    keywords: rank(keywords, 60),
  };
}

export function hasActiveFilters(filters: Filters): boolean {
  return (
    filters.status.length > 0 ||
    Boolean(
      filters.methodology ||
        filters.topic ||
        filters.author ||
        filters.journal ||
        filters.keyword ||
        filters.role,
    )
  );
}

export function activeFilterCount(filters: Filters): number {
  return (
    filters.status.length +
    [filters.methodology, filters.topic, filters.author, filters.journal, filters.keyword, filters.role].filter(
      Boolean,
    ).length
  );
}

export function applyFilters(papers: Paper[], filters: Filters): Paper[] {
  return papers.filter((paper) => {
    if (filters.status.length && !filters.status.includes(paper.status)) return false;
    if (filters.methodology && paper.methodology !== filters.methodology) return false;
    if (filters.topic && !paper.topics.includes(filters.topic)) return false;
    if (filters.author && !paper.authors.includes(filters.author)) return false;
    if (filters.journal && paper.journal !== filters.journal) return false;
    if (filters.keyword) {
      const needle = filters.keyword.toLowerCase();
      const inPaper = paper.keywords.some((keyword) => keyword.toLowerCase() === needle);
      const inQuotes = paper.quotes.some((quote) =>
        quote.keywords.some((keyword) => keyword.toLowerCase() === needle),
      );
      if (!inPaper && !inQuotes) return false;
    }
    if (filters.role && !paper.quotes.some((quote) => quote.role === filters.role)) {
      return false;
    }
    return true;
  });
}

function quoteMatches(paper: Paper, quoteText: string, quoteKeywords: string[], query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const meta = [paper.title, paper.authors.join(' '), paper.journal, paper.year ?? '']
    .join(' ')
    .toLowerCase();
  return (
    quoteText.toLowerCase().includes(needle) ||
    quoteKeywords.join(' ').toLowerCase().includes(needle) ||
    meta.includes(needle)
  );
}

export interface QuoteResult {
  paper: Paper;
  quote: Paper['quotes'][number];
}

export function collectQuotes(
  papers: Paper[],
  filters: Filters,
  query = '',
): QuoteResult[] {
  const rows: QuoteResult[] = [];
  for (const paper of papers) {
    for (const quote of paper.quotes) {
      if (filters.role && quote.role !== filters.role) continue;
      if (query && !quoteMatches(paper, quote.text, quote.keywords, query)) continue;
      rows.push({ paper, quote });
    }
  }
  return rows;
}
