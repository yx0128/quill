import type { Paper, Quote } from '../shared/types.js';

const SUFFIXES = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv']);

interface NameParts {
  given: string[];
  family: string;
}

export function splitName(raw: string): NameParts {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name) return { given: [], family: '' };

  if (name.includes(',')) {
    const [familyPart, ...rest] = name.split(',');
    const given = rest.join(' ').trim().split(/\s+/).filter(Boolean);
    if (given.length && SUFFIXES.has(given[given.length - 1].toLowerCase())) {
      given.pop();
    }
    return { given, family: familyPart.trim() };
  }

  const tokens = name.split(' ');
  if (tokens.length === 1) return { given: [], family: tokens[0] };
  let family = tokens[tokens.length - 1];
  let given = tokens.slice(0, -1);
  if (SUFFIXES.has(family.toLowerCase())) {
    family = given[given.length - 1] ?? family;
    given = given.slice(0, -1);
  }
  return { given, family };
}

const initials = (given: string[]): string =>
  given
    .map((part) =>
      part
        .split('-')
        .filter(Boolean)
        .map((piece) => `${piece[0].toUpperCase()}.`)
        .join('-'),
    )
    .join(' ');

export function apaAuthors(authors: string[]): string {
  const names = authors.map(splitName);
  if (names.length === 0) return '';
  const formatted = names.map(
    ({ given, family }) => `${family}${given.length ? `, ${initials(given)}` : ''}`,
  );
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
  if (formatted.length <= 20) {
    return `${formatted.slice(0, -1).join(', ')}, & ${formatted[formatted.length - 1]}`;
  }
  return `${formatted.slice(0, 19).join(', ')}, … ${formatted[formatted.length - 1]}`;
}

export function ieeeAuthors(authors: string[]): string {
  const names = authors.map(splitName);
  if (names.length === 0) return '';
  const formatted = names.map(({ given, family }) => {
    const init = given
      .map((part) => `${part[0].toUpperCase()}.`)
      .join(' ');
    return init ? `${init} ${family}` : family;
  });
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`;
  if (formatted.length <= 6) {
    return `${formatted.slice(0, -1).join(', ')}, and ${formatted[formatted.length - 1]}`;
  }
  return `${formatted[0]} et al.`;
}

/** "Last et al. (2023)" style attribution for in-text quote citations. */
export function shortAttribution(paper: Paper): string {
  const names = paper.authors.map(splitName).filter((name) => name.family);
  if (names.length === 0) return paper.title;
  if (names.length === 1) return names[0].family;
  if (names.length === 2) return `${names[0].family} & ${names[1].family}`;
  return `${names[0].family} et al.`;
}

const tidyTitle = (title: string): string =>
  title.trim().replace(/\.$/, '') || 'Untitled';

const doiLink = (paper: Paper): string =>
  paper.doi ? `https://doi.org/${paper.doi}` : paper.url;

export function apaCitation(paper: Paper): string {
  const authors = apaAuthors(paper.authors);
  const year = paper.year ?? 'n.d.';
  const parts = [
    authors ? `${authors}${authors.endsWith('.') ? '' : '.'}` : '',
    `(${year}).`,
    `${tidyTitle(paper.title)}.`,
    paper.journal ? `${paper.journal}.` : '',
  ].filter(Boolean);
  const link = doiLink(paper);
  if (link) parts.push(link);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function ieeeCitation(paper: Paper): string {
  const authors = ieeeAuthors(paper.authors);
  const year = paper.year ?? 'n.d.';
  const title = `"${tidyTitle(paper.title)},"`;
  const journal = paper.journal ? `${paper.journal},` : '';
  const doi = paper.doi ? `doi: ${paper.doi}.` : paper.url ? `${paper.url}.` : '';
  return [authors ? `${authors},` : '', title, journal, `${year},`, doi]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/,\./g, '.')
    .trim();
}

const bibEscape = (value: string): string =>
  value.replace(/[\\{}&%$#_^~]/g, (char) => `\\${char}`);

export function bibtexKey(paper: Paper): string {
  const first = splitName(paper.authors[0] ?? '');
  const surname = (first.family || 'anon').toLowerCase().replace(/[^a-z0-9]/g, '');
  const word =
    tidyTitle(paper.title)
      .toLowerCase()
      .split(/\s+/)
      .find((token) => token.length > 3 && !['the', 'and', 'with', 'from'].includes(token))
      ?.replace(/[^a-z0-9]/g, '') ?? 'paper';
  return `${surname}${paper.year ?? 'nd'}${word}`;
}

export function bibtexEntry(paper: Paper, key = bibtexKey(paper)): string {
  const fields: Array<[string, string]> = [
    ['title', `{${bibEscape(tidyTitle(paper.title))}}`],
    ['author', paper.authors.map(bibEscape).join(' and ')],
    ['journal', bibEscape(paper.journal)],
    ['year', paper.year ? String(paper.year) : ''],
    ['doi', bibEscape(paper.doi)],
    ['url', bibEscape(paper.url)],
    ['keywords', bibEscape(paper.keywords.join(', '))],
    ['note', bibEscape(paper.takeaway)],
  ];
  const body = fields
    .filter(([, value]) => value.trim() && value !== '{}')
    .map(([name, value]) => `  ${name} = {${value.replace(/^\{|\}$/g, '')}}`)
    .join(',\n');
  return `@article{${key},\n${body}\n}`;
}

export function libraryBibtex(papers: Paper[]): string {
  const used = new Map<string, number>();
  const entries = papers.map((paper) => {
    const base = bibtexKey(paper);
    const count = (used.get(base) ?? 0) + 1;
    used.set(base, count);
    const key = count === 1 ? base : `${base}${String.fromCharCode(96 + count)}`;
    return bibtexEntry(paper, key);
  });
  return `% Quill library export — ${new Date().toISOString().slice(0, 10)}\n% ${papers.length} ${papers.length === 1 ? 'entry' : 'entries'}\n\n${entries.join('\n\n')}\n`;
}

export function formatQuoteCitation(paper: Paper, quote: Quote): string {
  const year = paper.year ?? 'n.d.';
  const reference = quote.reference ? `, ${quote.reference}` : '';
  return `“${quote.text.replace(/\s+/g, ' ').trim()}” (${shortAttribution(paper)}, ${year}${reference})`;
}

export interface SynthesisOptions {
  topic?: string;
  keyword?: string;
  generatedAt?: string;
}

export function synthesisMarkdown(
  papers: Paper[],
  options: SynthesisOptions = {},
): string {
  const date = options.generatedAt ?? new Date().toISOString().slice(0, 10);
  const scope =
    options.topic ? `Topic: ${options.topic}` : options.keyword ? `Keyword: ${options.keyword}` : 'Selected papers';
  const lines: string[] = [
    '---',
    `title: "Literature Synthesis — ${scope.replace(/"/g, "'")}"`,
    `generated: ${date}`,
    `papers: ${papers.length}`,
    '---',
    '',
    `# Literature Synthesis — ${scope}`,
    '',
    `_Generated by Quill on ${date}. ${papers.length} paper${papers.length === 1 ? '' : 's'} · ${papers.reduce((sum, paper) => sum + paper.quotes.length, 0)} quote${papers.reduce((sum, paper) => sum + paper.quotes.length, 0) === 1 ? '' : 's'}._`,
    '',
    '## Overview',
    '',
    '| Paper | Journal | Methodology | Status | Quotes |',
    '| --- | --- | --- | --- | ---: |',
    ...papers.map(
      (paper) =>
        `| ${tidyTitle(paper.title)} (${shortAttribution(paper)}, ${paper.year ?? 'n.d.'}) | ${paper.journal || '—'} | ${paper.methodology} | ${paper.status} | ${paper.quotes.length} |`,
    ),
    '',
  ];

  for (const paper of papers) {
    lines.push(`## ${tidyTitle(paper.title)}`, '');
    lines.push(
      `**Citation (APA):** ${apaCitation(paper)}`,
      '',
      `**Authors:** ${paper.authors.join(', ') || '—'}  `,
      `**Venue:** ${paper.journal || '—'} · **Year:** ${paper.year ?? 'n.d.'} · **Methodology:** ${paper.methodology} · **Status:** ${paper.status}`,
      '',
    );
    if (paper.topics.length) lines.push(`**Topics:** ${paper.topics.join(', ')}`, '');
    if (paper.keywords.length) lines.push(`**Keywords:** ${paper.keywords.join(', ')}`, '');
    lines.push('### Key takeaway', '', paper.takeaway || '_No summary recorded._', '');
    if (paper.quotes.length) {
      lines.push('### Quotes', '');
      for (const quote of paper.quotes) {
        lines.push(
          `> ${quote.text.split('\n').join('\n> ')}`,
          '',
          `— *${quote.role}*${quote.reference ? `, ${quote.reference}` : ''}${quote.keywords.length ? ` · ${quote.keywords.join(', ')}` : ''}`,
          '',
        );
      }
    }
    if (paper.notes) {
      lines.push('### Personal notes', '', paper.notes, '');
    }
  }

  lines.push(
    '---',
    '',
    `_Quill synthesis export · ${papers.length} papers · generated ${date}_`,
    '',
  );
  return lines.join('\n');
}
