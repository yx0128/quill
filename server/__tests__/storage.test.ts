import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import Papa from 'papaparse';
import { Library } from '../storage.js';
import type { PaperDraft } from '../../shared/types.js';

const dirs: string[] = [];

async function makeLibrary(seed = false) {
  const dir = await mkdtemp(path.join(tmpdir(), 'quill-test-'));
  dirs.push(dir);
  const library = new Library({
    dataDir: dir,
    seed,
    now: () => new Date('2026-01-02T10:00:00Z'),
  });
  await library.init();
  return { dir, library };
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const draft: PaperDraft = {
  title: 'The Craft of Plain-Text Research',
  authors: ['Ada Lovelace', 'Alan Turing'],
  journal: 'Journal of Durable Data',
  year: 2024,
  doi: '10.1234/quill.2024.1',
  url: 'https://example.org/plain-text',
  status: 'reading',
  methodology: 'Qualitative',
  topics: ['Data Stewardship', 'Methods'],
  keywords: ['flat files', 'markdown'],
  takeaway: 'Plain text is a durable interface between tools.',
  notes: 'Revisit the CSV synchronisation section.',
  quotes: [
    {
      id: 'q_test01',
      text: 'Human-readable files outlive the applications that created them.',
      reference: 'p. 42',
      role: 'Core Claim',
      keywords: ['durability', 'plain text'],
    },
  ],
};

describe('Library storage', () => {
  it('writes one Markdown file plus index.csv and quotes.csv', async () => {
    const { dir, library } = await makeLibrary();
    const paper = await library.createPaper(draft);

    const files = await readdir(path.join(dir, 'papers'));
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/\.md$/);

    const markdown = await readFile(path.join(dir, 'papers', files[0]), 'utf8');
    expect(markdown).toContain('## Key Takeaway / TL;DR');
    expect(markdown).toContain('## Quotes');
    expect(markdown).toContain('## Personal Notes');
    expect(markdown).toContain('Human-readable files outlive');

    const index = Papa.parse<Record<string, string>>(
      await readFile(path.join(dir, 'index.csv'), 'utf8'),
      { header: true, skipEmptyLines: true },
    ).data;
    expect(index).toHaveLength(1);
    expect(index[0].title).toBe(draft.title);
    expect(index[0].quote_count).toBe('1');
    expect(index[0].file_path).toBe(`papers/${files[0]}`);

    const quotes = Papa.parse<Record<string, string>>(
      await readFile(path.join(dir, 'quotes.csv'), 'utf8'),
      { header: true, skipEmptyLines: true },
    ).data;
    expect(quotes).toHaveLength(1);
    expect(quotes[0].quote_id).toBe('q_test01');
    expect(quotes[0].page).toBe('p. 42');
    expect(quotes[0].role_tag).toBe('Core Claim');
    expect(paper.quotes[0].text).toContain('Human-readable');
  });

  it('reloads the same data from disk after a restart', async () => {
    const { dir, library } = await makeLibrary();
    const created = await library.createPaper(draft);

    const reopened = new Library({ dataDir: dir, seed: false });
    await reopened.init();
    const paper = reopened.getPaper(created.id);
    expect(paper?.title).toBe(draft.title);
    expect(paper?.authors).toEqual(draft.authors);
    expect(paper?.topics).toEqual(draft.topics);
    expect(paper?.quotes[0].keywords).toEqual(['durability', 'plain text']);
    expect(paper?.takeaway).toBe(draft.takeaway);
  });

  it('keeps the filename stable when metadata is edited and re-syncs CSVs', async () => {
    const { dir, library } = await makeLibrary();
    const created = await library.createPaper(draft);
    const [before] = await readdir(path.join(dir, 'papers'));

    await library.updatePaper(created.id, { title: 'Renamed Paper', status: 'read' });

    const [after] = await readdir(path.join(dir, 'papers'));
    expect(after).toBe(before);
    expect(library.getPaper(created.id)?.status).toBe('read');

    const index = Papa.parse<Record<string, string>>(
      await readFile(path.join(dir, 'index.csv'), 'utf8'),
      { header: true, skipEmptyLines: true },
    ).data;
    expect(index[0].title).toBe('Renamed Paper');
    expect(index[0].status).toBe('read');
  });

  it('adds, edits, and removes quotes while keeping exports in sync', async () => {
    const { dir, library } = await makeLibrary();
    const paper = await library.createPaper({ ...draft, quotes: [] });

    const withQuote = await library.addQuote(paper.id, {
      text: 'A second quote.',
      reference: 'Section 3.2',
      role: 'Limitation / Gap',
      keywords: ['scope'],
    });
    expect(withQuote.quotes).toHaveLength(1);

    const updated = await library.updateQuote(paper.id, withQuote.quotes[0].id, {
      text: 'A revised quote.',
      role: 'Definition',
    });
    expect(updated.quotes[0].text).toBe('A revised quote.');
    expect(updated.quotes[0].role).toBe('Definition');

    const quotesCsv = Papa.parse<Record<string, string>>(
      await readFile(path.join(dir, 'quotes.csv'), 'utf8'),
      { header: true, skipEmptyLines: true },
    ).data;
    expect(quotesCsv[0].quote_text).toBe('A revised quote.');

    const cleared = await library.deleteQuote(paper.id, updated.quotes[0].id);
    expect(cleared.quotes).toHaveLength(0);
    const emptyCsv = Papa.parse(
      await readFile(path.join(dir, 'quotes.csv'), 'utf8'),
      { header: true, skipEmptyLines: true },
    ).data;
    expect(emptyCsv).toHaveLength(0);
  });

  it('deletes the Markdown file and removes both CSV rows', async () => {
    const { dir, library } = await makeLibrary();
    const paper = await library.createPaper(draft);

    expect(await library.deletePaper(paper.id)).toBe(true);
    expect(await readdir(path.join(dir, 'papers'))).toHaveLength(0);
    expect(await readFile(path.join(dir, 'index.csv'), 'utf8')).toBe(
      'id,title,authors,journal,year,doi,url,status,methodology,topics,keywords,quote_count,file_path\n',
    );
    expect(library.getPaper(paper.id)).toBeNull();
  });

  it('detects duplicates by DOI, normalised URL, and fuzzy title', async () => {
    const { library } = await makeLibrary();
    const paper = await library.createPaper(draft);

    expect(library.checkDuplicate({ doi: '10.1234/QUILL.2024.1' })[0]).toMatchObject({
      reason: 'doi',
      paper: { id: paper.id },
    });
    expect(
      library.checkDuplicate({ url: 'http://www.example.org/plain-text/' })[0],
    ).toMatchObject({ reason: 'url' });
    const byTitle = library.checkDuplicate({ title: 'The Craft of Plain Text Research' });
    expect(byTitle[0]).toMatchObject({ reason: 'title' });
    expect(library.checkDuplicate({ title: draft.title }, paper.id)).toHaveLength(0);
  });

  it('seeds three sample papers with quotes when the folder is empty', async () => {
    const { library } = await makeLibrary(true);
    expect(library.getPapers()).toHaveLength(3);
    expect(library.stats().quotes).toBe(9);
    expect(library.stats().byStatus.read).toBe(1);
  });

  it('computes library statistics and server search', async () => {
    const { library } = await makeLibrary();
    await library.createPaper(draft);
    await library.createPaper({ ...draft, title: 'Another Paper', doi: '10.1/other', url: 'https://example.org/other', takeaway: 'A different claim entirely.' });

    expect(library.stats().total).toBe(2);
    expect(library.stats().topics.find((topic) => topic.name === 'Methods')?.count).toBe(2);
    const results = library.search('durable interface');
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe(draft.title);
  });
});
