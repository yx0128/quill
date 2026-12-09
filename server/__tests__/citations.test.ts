import { describe, expect, it } from 'vitest';
import type { Paper } from '../../shared/types.js';
import {
  apaAuthors,
  apaCitation,
  bibtexEntry,
  bibtexKey,
  formatQuoteCitation,
  ieeeAuthors,
  ieeeCitation,
  libraryBibtex,
  shortAttribution,
  synthesisMarkdown,
} from '../citations.js';

const paper = (overrides: Partial<Paper> = {}): Paper => ({
  id: 'p_test',
  title: 'The Craft of Plain-Text Research',
  authors: ['Ada Lovelace'],
  journal: 'Journal of Durable Data',
  year: 2024,
  doi: '10.1234/quill.2024.1',
  url: 'https://example.org/plain-text',
  status: 'read',
  methodology: 'Qualitative',
  topics: ['Methods'],
  keywords: ['flat files', 'markdown'],
  date_added: '2024-05-01',
  takeaway: 'Plain text outlives applications.',
  notes: 'A note.',
  quotes: [
    {
      id: 'q_1',
      text: 'Human-readable files outlive the applications that created them.',
      reference: 'p. 42',
      role: 'Core Claim',
      keywords: ['durability'],
    },
  ],
  ...overrides,
});

describe('citation formatting', () => {
  it('formats APA authors for one, two, and three-plus names', () => {
    expect(apaAuthors(['Ada Lovelace'])).toBe('Lovelace, A.');
    expect(apaAuthors(['Ada Lovelace', 'Alan Turing'])).toBe('Lovelace, A., & Turing, A.');
    expect(apaAuthors(['Ada Lovelace', 'Alan Turing', 'Grace Hopper'])).toBe(
      'Lovelace, A., Turing, A., & Hopper, G.',
    );
    expect(apaAuthors(['Jean-Paul Sartre'])).toBe('Sartre, J.-P.');
  });

  it('formats a complete APA 7 reference without doubled punctuation', () => {
    const citation = apaCitation(paper());
    expect(citation).toBe(
      'Lovelace, A. (2024). The Craft of Plain-Text Research. Journal of Durable Data. https://doi.org/10.1234/quill.2024.1',
    );
    expect(citation).not.toContain('..');
  });

  it('formats IEEE with a comma between authors and title', () => {
    const citation = ieeeCitation(paper({ authors: ['Ada Lovelace', 'Alan Turing'] }));
    expect(citation).toContain('A. Lovelace and A. Turing, "The Craft of Plain-Text Research,"');
    expect(citation).toContain('Journal of Durable Data, 2024, doi: 10.1234/quill.2024.1.');
    expect(
      ieeeAuthors([
        'Ada Lovelace',
        'Alan Turing',
        'Grace Hopper',
        'Katherine Johnson',
        'Margaret Hamilton',
        'Dorothy Vaughan',
        'Mary Jackson',
      ]),
    ).toBe('A. Lovelace et al.');
  });

  it('builds a valid BibTeX entry, escaping special characters', () => {
    const entry = bibtexEntry(paper({ title: 'Research & Writing: A {Guide}' }));
    expect(entry).toMatch(/^@article\{lovelace2024research,/);
    expect(entry).toContain('title = {Research \\& Writing: A \\{Guide\\}}');
    expect(entry).toContain('author = {Ada Lovelace}');
    expect(entry).toContain('doi = {10.1234/quill.2024.1}');
    expect(bibtexKey(paper())).toBe('lovelace2024craft');
  });

  it('makes bulk BibTeX keys unique', () => {
    const bib = libraryBibtex([paper(), paper({ id: 'p_2' })]);
    expect(bib).toContain('@article{lovelace2024craft,');
    expect(bib).toContain('@article{lovelace2024craftb,');
    expect(bib).toContain('2 entries');
  });

  it('formats an in-text quote citation with page reference', () => {
    expect(formatQuoteCitation(paper(), paper().quotes[0])).toBe(
      '“Human-readable files outlive the applications that created them.” (Lovelace, 2024, p. 42)',
    );
    expect(
      formatQuoteCitation(
        paper({ authors: ['Ada Lovelace', 'Alan Turing', 'Grace Hopper'] }),
        paper().quotes[0],
      ),
    ).toContain('(Lovelace et al., 2024, p. 42)');
    expect(shortAttribution(paper({ authors: ['Ada Lovelace', 'Alan Turing'] }))).toBe(
      'Lovelace & Turing',
    );
  });

  it('exports a synthesis outline with paper sections, quotes, and citations', () => {
    const markdown = synthesisMarkdown([paper()], { generatedAt: '2026-01-02' });
    expect(markdown).toContain('# Literature Synthesis');
    expect(markdown).toContain('**Citation (APA):** Lovelace, A. (2024).');
    expect(markdown).toContain('### Quotes');
    expect(markdown).toContain('> Human-readable files outlive');
    expect(markdown).toContain('— *Core Claim*, p. 42 · durability');
    expect(markdown).toContain('generated 2026-01-02');
  });
});
