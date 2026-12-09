import * as cheerio from 'cheerio';
import type { DuplicateMatch, ExtractResult, Paper } from '../shared/types.js';

const USER_AGENT =
  'Quill/1.0 (local-first research library; +https://github.com/yx0128/quill)';
const FETCH_TIMEOUT_MS = 12_000;
const MAX_HTML_BYTES = 4 * 1024 * 1024;

const DOI_PATTERN = /10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i;
const ARXIV_PATTERN =
  /arxiv\.org\/(?:abs|pdf)\/((?:\d{4}\.\d{4,5})(?:v\d+)?|[a-z-]+\/\d{7})(?:\.pdf)?/i;

const clean = (value: string | undefined | null): string =>
  (value ?? '').replace(/\s+/g, ' ').trim();

const stripHtml = (value: string): string =>
  clean(cheerio.load(`<div>${value}</div>`)('div').text());

const yearFrom = (value: string): number | null => {
  const match = value.match(/(19|20)\d{2}/);
  return match ? Number(match[0]) : null;
};

const dedupe = (values: string[]): string[] => {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.toLowerCase().replace(/\s+/g, ' ');
    if (!value || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export class ExtractError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const assertPublicUrl = (raw: string): URL => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ExtractError('That does not look like a valid URL or DOI.');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new ExtractError('Only http(s) URLs can be fetched.');
  }
  const host = url.hostname.toLowerCase();
  const blocked =
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (blocked) {
    throw new ExtractError('Private and local network addresses are not fetched.');
  }
  return url;
};

const fetchText = async (url: string, accept: string): Promise<string> => {
  let response: Response;
  try {
    response = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'user-agent': USER_AGENT,
        accept,
        'accept-language': 'en-US,en;q=0.8',
      },
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'network error';
    if (reason.includes('timed out') || reason.includes('TimeoutError')) {
      throw new ExtractError('The publisher took too long to respond.', 504);
    }
    throw new ExtractError(`Could not reach the publisher (${reason}).`, 502);
  }

  if (!response.ok) {
    const status = response.status;
    const message =
      status === 403 || status === 401
        ? 'The publisher blocked automated access. Fill in the details manually — your URL is preserved.'
        : status === 404
          ? 'The page was not found (404). Check the URL or enter the paper manually.'
          : `The publisher returned HTTP ${status}. You can still add the paper manually.`;
    throw new ExtractError(message, status === 403 ? 403 : 422);
  }

  const length = Number(response.headers.get('content-length') ?? 0);
  if (length > MAX_HTML_BYTES) {
    throw new ExtractError('The page is too large to parse safely.', 413);
  }
  return response.text();
};

/** Pull citation metadata out of a publisher landing page. */
export function parseHtmlMetadata(html: string, pageUrl: string): {
  title: string;
  authors: string[];
  journal: string;
  year: number | null;
  doi: string;
  abstract: string;
} {
  const $ = cheerio.load(html);
  const metas = new Map<string, string[]>();

  $('meta').each((_, element) => {
    const node = $(element);
    const key = (node.attr('name') || node.attr('property') || node.attr('itemprop') || '')
      .toLowerCase()
      .trim();
    const value = clean(node.attr('content'));
    if (!key || !value) return;
    metas.set(key, [...(metas.get(key) ?? []), value]);
  });

  const first = (...keys: string[]): string => {
    for (const key of keys) {
      const value = metas.get(key.toLowerCase())?.[0];
      if (value) return value;
    }
    return '';
  };
  const all = (...keys: string[]): string[] =>
    dedupe(keys.flatMap((key) => metas.get(key.toLowerCase()) ?? []));

  let title = first('citation_title', 'dc.title', 'dcterms.title', 'og:title');
  if (!title) {
    const rawTitle = clean($('title').first().text());
    title = rawTitle.replace(/\s+[|\-–—]\s+[^|–—-]{2,48}$/, '').trim();
  }

  let authors = all(
    'citation_author',
    'dc.creator',
    'dcterms.creator',
    'article:author',
  );

  // JSON-LD is a reliable fallback for many modern publishers.
  $('script[type="application/ld+json"]').each((_, element) => {
    try {
      const raw = $(element).text();
      const parsed: unknown = JSON.parse(raw);
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const record = node as Record<string, unknown>;
        const type = String(record['@type'] ?? '');
        if (!/Article|Paper|Publication/i.test(type)) continue;
        if (!title && typeof record.headline === 'string') title = record.headline;
        const authorField = record.author;
        if (authors.length === 0 && authorField) {
          const list = Array.isArray(authorField) ? authorField : [authorField];
          authors = list
            .map((author) => {
              if (typeof author === 'string') return author;
              if (author && typeof author === 'object') {
                const person = author as Record<string, unknown>;
                return clean(`${person.givenName ?? ''} ${person.familyName ?? ''}`) ||
                  clean(String(person.name ?? ''));
              }
              return '';
            })
            .filter(Boolean);
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks.
    }
  });

  authors = dedupe(authors.map(clean));

  const journal = first(
    'citation_journal_title',
    'citation_conference_title',
    'prism.publicationname',
    'dc.source',
  );
  const year =
    yearFrom(
      first(
        'citation_publication_date',
        'citation_date',
        'citation_online_date',
        'dc.date',
        'dcterms.issued',
        'article:published_time',
      ),
    ) ?? yearFrom(clean($('body').text()).slice(0, 4000));
  const doi =
    first('citation_doi', 'dc.identifier', 'prism.doi') ||
    decodeURIComponent(pageUrl).match(DOI_PATTERN)?.[0] ||
    '';
  const abstract = first('citation_abstract', 'description', 'og:description', 'dc.description');

  return {
    title: clean(title),
    authors,
    journal: clean(journal),
    year,
    doi: clean(doi),
    abstract: stripHtml(abstract),
  };
}

async function fromCrossref(doi: string): Promise<{
  title: string;
  authors: string[];
  journal: string;
  year: number | null;
  doi: string;
  url: string;
  abstract: string;
} | null> {
  try {
    const response = await fetch(
      `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
      {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      },
    );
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
    const dateParts =
      message.issued?.['date-parts']?.[0] ??
      message['published-print']?.['date-parts']?.[0] ??
      [];

    return {
      title: clean(message.title?.[0]),
      authors,
      journal: clean(message['container-title']?.[0]),
      year: dateParts[0] ?? null,
      doi: clean(message.DOI ?? doi),
      url: clean(message.URL ?? ''),
      abstract: message.abstract ? stripHtml(message.abstract) : '',
    };
  } catch {
    return null;
  }
}

async function fromArxiv(arxivId: string): Promise<{
  title: string;
  authors: string[];
  journal: string;
  year: number | null;
  doi: string;
  url: string;
  abstract: string;
} | null> {
  try {
    const response = await fetch(
      `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`,
      {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { 'user-agent': USER_AGENT, accept: 'application/atom+xml' },
      },
    );
    if (!response.ok) return null;
    const xml = await response.text();
    const $ = cheerio.load(xml, { xmlMode: true });
    const entry = $('entry').first();
    if (!entry.length) return null;

    const authors: string[] = [];
    entry.find('author name').each((_, element) => {
      const name = clean($(element).text());
      if (name) authors.push(name);
    });
    const published = clean(entry.find('published').text());
    const journalRef = clean(
      xml.match(/<arxiv:journal_ref[^>]*>([\s\S]*?)<\/arxiv:journal_ref>/)?.[1],
    );
    const arxivDoi = clean(
      xml.match(/<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/)?.[1],
    );

    return {
      title: clean(entry.find('title').text()),
      authors: dedupe(authors),
      journal: journalRef || 'arXiv',
      year: yearFrom(published),
      doi: arxivDoi || `10.48550/arXiv.${arxivId}`,
      url: `https://arxiv.org/abs/${arxivId}`,
      abstract: clean(entry.find('summary').text()),
    };
  } catch {
    return null;
  }
}

export interface ExtractOptions {
  duplicatesFor: (candidate: {
    doi?: string;
    url?: string;
    title?: string;
  }) => DuplicateMatch[];
}

/**
 * Resolve a pasted URL, DOI, or arXiv ID into editable metadata.
 * Never throws for publisher blocks: returns a manual-entry result with a
 * warning so the UI can preserve what the researcher typed.
 */
export async function extractMetadata(
  rawInput: string,
  options: ExtractOptions,
): Promise<ExtractResult> {
  const input = rawInput.trim();
  if (!input) throw new ExtractError('Paste a paper URL, DOI, or arXiv ID first.');

  const explicitDoi = (
    input.match(/^10\.\d{4,9}\/\S+$/)?.[0] ??
    input.match(/doi\.org\/(10\.\d{4,9}\/[^\s?#]+)/i)?.[1] ??
    input.match(DOI_PATTERN)?.[0] ??
    ''
  ).replace(/[.,;]+$/, '');
  const arxivId =
    input.match(ARXIV_PATTERN)?.[1] ??
    input.match(/^arxiv:\s*((?:\d{4}\.\d{4,5})(?:v\d+)?)$/i)?.[1] ??
    '';

  let url = '';
  if (/^https?:\/\//i.test(input)) {
    url = assertPublicUrl(input).toString();
  }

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
      authors: dedupe((fields.authors ?? []).map(clean).filter(Boolean)),
      journal: clean(fields.journal),
      year: fields.year ?? null,
      doi: clean(fields.doi).replace(/[.,;]+$/, ''),
      url: clean(fields.url ?? url),
      abstract: clean(fields.abstract),
      source: fields.source,
      warning: fields.warning,
      duplicates: [],
    };
    result.duplicates = options.duplicatesFor({
      doi: result.doi,
      url: result.url,
      title: result.title,
    });
    return result;
  };

  // 1) DOI resolution through Crossref is the highest-accuracy path.
  if (explicitDoi) {
    const crossref = await fromCrossref(explicitDoi);
    if (crossref) {
      return build({
        ...crossref,
        doi: crossref.doi || explicitDoi,
        url: url || crossref.url || `https://doi.org/${explicitDoi}`,
        source: 'crossref',
      });
    }
  }

  // 2) arXiv API fallback.
  if (arxivId) {
    const arxiv = await fromArxiv(arxivId);
    if (arxiv) {
      return build({ ...arxiv, source: 'arxiv' });
    }
  }

  // 3) Parse the landing page's citation meta tags.
  if (url) {
    try {
      const html = await fetchText(url, 'text/html,application/xhtml+xml');
      const parsed = parseHtmlMetadata(html, url);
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
        url,
        source: 'html',
        warning: merged.title
          ? undefined
          : 'No citation metadata was found on that page. Please complete the form manually.',
      });
    } catch (error) {
      const message =
        error instanceof ExtractError
          ? error.message
          : 'Could not read that page. Please complete the form manually.';
      return build({
        doi: explicitDoi,
        source: 'manual',
        warning: message,
      });
    }
  }

  // 4) A DOI we could not resolve, or free text: preserve it for manual entry.
  if (explicitDoi) {
    return build({
      doi: explicitDoi,
      url: `https://doi.org/${explicitDoi}`,
      source: 'manual',
      warning: 'Crossref did not respond. Check the DOI or complete the details manually.',
    });
  }

  throw new ExtractError(
    'Enter a valid URL, DOI (10.xxxx/…), or arXiv ID (e.g. 2301.12345).',
  );
}

export type { Paper };
