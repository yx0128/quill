import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractMetadata, ExtractError, parseHtmlMetadata } from '../extract.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const duplicatesFor = () => [];

describe('publisher HTML metadata parsing', () => {
  it('reads Highwire citation meta tags, OpenGraph, and JSON-LD', () => {
    const html = `<!doctype html><html><head>
      <meta name="citation_title" content="A Study of Citation Metadata" />
      <meta name="citation_author" content="Ada Lovelace" />
      <meta name="citation_author" content="Alan Turing" />
      <meta name="citation_journal_title" content="Journal of Tests" />
      <meta name="citation_publication_date" content="2024/03/01" />
      <meta name="citation_doi" content="10.1234/test.2024" />
      <meta property="og:title" content="Ignored because citation_title wins" />
      <meta name="description" content="A short abstract." />
    </head><body></body></html>`;

    const parsed = parseHtmlMetadata(html, 'https://example.org/article');
    expect(parsed.title).toBe('A Study of Citation Metadata');
    expect(parsed.authors).toEqual(['Ada Lovelace', 'Alan Turing']);
    expect(parsed.journal).toBe('Journal of Tests');
    expect(parsed.year).toBe(2024);
    expect(parsed.doi).toBe('10.1234/test.2024');
    expect(parsed.abstract).toBe('A short abstract.');
  });

  it('falls back to OpenGraph and the document title', () => {
    const html = `<html><head>
      <meta property="og:title" content="OpenGraph Paper" />
      <meta name="dc.creator" content="Grace Hopper" />
      <meta name="dc.date" content="1952" />
      <title>OpenGraph Paper | Example Journal</title>
    </head></html>`;
    const parsed = parseHtmlMetadata(html, 'https://example.org/x');
    expect(parsed.title).toBe('OpenGraph Paper');
    expect(parsed.authors).toEqual(['Grace Hopper']);
    expect(parsed.year).toBe(1952);
    expect(parsed.doi).toBe('');
  });

  it('finds a DOI embedded in the landing-page URL', () => {
    const parsed = parseHtmlMetadata('<html></html>', 'https://doi.org/10.5555/ABC-123');
    expect(parsed.doi).toBe('10.5555/ABC-123');
  });

  it('extracts JSON-LD authors when meta tags are absent', () => {
    const html = `<html><head><script type="application/ld+json">
      {"@type":"ScholarlyArticle","headline":"JSON-LD Paper",
       "author":[{"givenName":"Ada","familyName":"Lovelace"},{"name":"Alan Turing"}]}
    </script></head></html>`;
    const parsed = parseHtmlMetadata(html, 'https://example.org/y');
    expect(parsed.title).toBe('JSON-LD Paper');
    expect(parsed.authors).toEqual(['Ada Lovelace', 'Alan Turing']);
  });
});

describe('extractMetadata', () => {
  it('rejects private network targets', async () => {
    await expect(
      extractMetadata('http://127.0.0.1:4318/api/papers', { duplicatesFor }),
    ).rejects.toBeInstanceOf(ExtractError);
  });

  it('rejects empty input', async () => {
    await expect(extractMetadata('   ', { duplicatesFor })).rejects.toThrow(/Paste a paper/);
  });

  it('returns an editable manual fallback when a publisher blocks fetching', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Forbidden', { status: 403 })),
    );
    const result = await extractMetadata('https://publisher.example/paper', {
      duplicatesFor,
    });
    expect(result.source).toBe('manual');
    expect(result.url).toBe('https://publisher.example/paper');
    expect(result.warning).toMatch(/blocked automated access/i);
  });

  it('resolves a DOI through Crossref', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              message: {
                title: ['Crossref Paper'],
                author: [
                  { given: 'Ada', family: 'Lovelace' },
                  { given: 'Alan', family: 'Turing' },
                ],
                'container-title': ['Journal of Tests'],
                issued: { 'date-parts': [[2024, 5, 1]] },
                DOI: '10.1234/crossref',
                URL: 'https://doi.org/10.1234/crossref',
                abstract: '<jats:p>An abstract.</jats:p>',
              },
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
      ),
    );
    const result = await extractMetadata('10.1234/crossref', { duplicatesFor });
    expect(result.source).toBe('crossref');
    expect(result.title).toBe('Crossref Paper');
    expect(result.authors).toEqual(['Ada Lovelace', 'Alan Turing']);
    expect(result.journal).toBe('Journal of Tests');
    expect(result.year).toBe(2024);
    expect(result.doi).toBe('10.1234/crossref');
    expect(result.abstract).toBe('An abstract.');
  });
});
