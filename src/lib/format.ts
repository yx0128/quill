import type { Paper } from '../../shared/types';

export const cn = (...values: Array<string | false | null | undefined>): string =>
  values.filter(Boolean).join(' ');

export const parseList = (input: string): string[] =>
  input
    .split(/[;,]/)
    .map((item) => item.trim())
    .filter(Boolean);

export const listToInput = (values: string[], separator = ', '): string =>
  values.join(separator);

export const parseAuthors = (input: string): string[] =>
  input
    .split(/[;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

export function formatAuthors(authors: string[], max = 3): string {
  if (authors.length === 0) return 'Unknown author';
  if (authors.length <= max) return authors.join(', ');
  return `${authors.slice(0, max).join(', ')} +${authors.length - max}`;
}

export function citationAuthors(paper: Paper): string {
  if (paper.authors.length === 0) return 'Unknown author';
  if (paper.authors.length === 1) return paper.authors[0];
  if (paper.authors.length === 2) return `${paper.authors[0]} & ${paper.authors[1]}`;
  return `${paper.authors[0].split(' ').slice(-1)[0]} et al.`;
}

export function shortVenue(paper: Paper): string {
  return [paper.journal, paper.year].filter(Boolean).join(' · ');
}

export const plural = (count: number, singular: string, pluralForm?: string): string =>
  `${count} ${count === 1 ? singular : (pluralForm ?? `${singular}s`)}`;

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  document.execCommand('copy');
  area.remove();
}

export function formatQuoteCitation(paper: Paper, quote: Paper['quotes'][number]): string {
  const reference = quote.reference ? `, ${quote.reference}` : '';
  return `“${quote.text.replace(/\s+/g, ' ').trim()}” (${citationAuthors(paper)}, ${paper.year ?? 'n.d.'}${reference})`;
}

export function matchesQuery(paper: Paper, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    paper.title,
    paper.authors.join(' '),
    paper.journal,
    paper.doi,
    paper.topics.join(' '),
    paper.keywords.join(' '),
    paper.takeaway,
    paper.quotes.map((quote) => `${quote.text} ${quote.keywords.join(' ')}`).join(' '),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(needle);
}
