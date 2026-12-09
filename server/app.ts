import path from 'node:path';
import { existsSync } from 'node:fs';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { z } from 'zod';
import {
  METHODOLOGIES,
  QUOTE_ROLES,
  STATUSES,
  type Paper,
} from '../shared/types.js';
import { Library, slugify } from './storage.js';
import { extractMetadata, ExtractError } from './extract.js';
import {
  libraryBibtex,
  synthesisMarkdown,
  apaCitation,
  ieeeCitation,
  bibtexEntry,
  formatQuoteCitation,
} from './citations.js';

const stringList = z
  .union([z.array(z.string()), z.string()])
  .optional()
  .transform((value) => {
    if (Array.isArray(value)) return value.map((item) => item.trim()).filter(Boolean);
    if (typeof value === 'string') {
      return value
        .split(/[;,]/)
        .map((item) => item.trim())
        .filter(Boolean);
    }
    return [];
  });

const yearField = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
  });

const quoteSchema = z.object({
  id: z.string().optional(),
  text: z.string().min(1, 'Quote text is required'),
  reference: z.string().optional().default(''),
  role: z.enum(QUOTE_ROLES).optional().default('Core Claim'),
  keywords: stringList,
});

const paperSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  authors: stringList,
  journal: z.string().optional().default(''),
  year: yearField,
  doi: z.string().optional().default(''),
  url: z.string().optional().default(''),
  status: z.enum(STATUSES).optional().default('to-read'),
  methodology: z.enum(METHODOLOGIES).optional().default('Other'),
  topics: stringList,
  keywords: stringList,
  takeaway: z.string().optional().default(''),
  notes: z.string().optional().default(''),
  quotes: z.array(quoteSchema).optional(),
  date_added: z.string().optional(),
});

const paperPatchSchema = paperSchema.partial();

const extractSchema = z.object({
  input: z.string().min(1, 'Paste a URL, DOI, or arXiv ID.'),
});

const synthesisSchema = z.object({
  ids: z.array(z.string()).optional(),
  topic: z.string().optional(),
  keyword: z.string().optional(),
});

const idParams = z.object({ id: z.string().min(1) });
const quoteParams = z.object({ id: z.string().min(1), quoteId: z.string().min(1) });

const citationPayload = (paper: Paper) => ({
  apa: apaCitation(paper),
  ieee: ieeeCitation(paper),
  bibtex: bibtexEntry(paper),
});

const downloadHeaders = (filename: string): Record<string, string> => ({
  'content-type': 'text/plain; charset=utf-8',
  'content-disposition': `attachment; filename="${filename}"`,
  'x-content-type-options': 'nosniff',
});

export interface BuildAppOptions {
  library: Library;
  serveStatic?: boolean;
  distDir?: string;
}

export function buildApp({ library, serveStatic = false, distDir }: BuildAppOptions): FastifyInstance {
  const app = Fastify({ logger: false, bodyLimit: 2 * 1024 * 1024 });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ExtractError) {
      return reply.status(error.status).send({ error: error.message });
    }
    if (error instanceof z.ZodError) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    const message = error instanceof Error ? error.message : 'Request failed';
    if (status >= 500) {
      request.log.error(error);
      return reply.status(500).send({ error: 'Something went wrong on the server.' });
    }
    return reply.status(status).send({ error: message });
  });

  app.get('/api/health', async () => ({
    ok: true,
    name: 'quill',
    version: '1.0.0',
    papers: library.getPapers().length,
  }));

  app.get('/api/papers', async () => ({
    papers: library.getPapers(),
    stats: library.stats(),
  }));

  app.get('/api/stats', async () => library.stats());

  app.get('/api/search', async (request) => {
    const { q = '' } = request.query as { q?: string };
    return { papers: library.search(q), query: q };
  });

  app.get('/api/papers/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const paper = library.getPaper(id);
    if (!paper) return reply.status(404).send({ error: 'Paper not found' });
    return { paper, citations: citationPayload(paper) };
  });

  app.post('/api/papers', async (request, reply) => {
    const draft = paperSchema.parse(request.body);
    const paper = await library.createPaper(draft);
    return reply.status(201).send({ paper, citations: citationPayload(paper) });
  });

  app.put('/api/papers/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const patch = paperPatchSchema.parse(request.body);
    const paper = await library.updatePaper(id, patch);
    return { paper, citations: citationPayload(paper) };
  });

  app.delete('/api/papers/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const deleted = await library.deletePaper(id);
    if (!deleted) return reply.status(404).send({ error: 'Paper not found' });
    return { ok: true, papers: library.getPapers(), stats: library.stats() };
  });

  app.post('/api/papers/:id/quotes', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const quote = quoteSchema.parse(request.body);
    const paper = await library.addQuote(id, quote);
    return reply.status(201).send({ paper });
  });

  app.put('/api/papers/:id/quotes/:quoteId', async (request) => {
    const { id, quoteId } = quoteParams.parse(request.params);
    const patch = quoteSchema.partial().parse(request.body);
    const paper = await library.updateQuote(id, quoteId, patch);
    return { paper };
  });

  app.delete('/api/papers/:id/quotes/:quoteId', async (request) => {
    const { id, quoteId } = quoteParams.parse(request.params);
    const paper = await library.deleteQuote(id, quoteId);
    return { paper };
  });

  app.post('/api/extract', async (request) => {
    const { input } = extractSchema.parse(request.body);
    return extractMetadata(input, {
      duplicatesFor: (candidate) => library.checkDuplicate(candidate),
    });
  });

  app.get('/api/duplicates', async (request) => {
    const { doi = '', url = '', title = '', exclude = '' } = request.query as Record<
      string,
      string
    >;
    return {
      duplicates: library.checkDuplicate({ doi, url, title }, exclude || undefined),
    };
  });

  app.get('/api/export/papers.csv', async (_request, reply) => {
    const csv = await library.readExportFile('index.csv');
    reply.headers(downloadHeaders('quill-papers.csv'));
    return csv;
  });

  app.get('/api/export/quotes.csv', async (_request, reply) => {
    const csv = await library.readExportFile('quotes.csv');
    reply.headers(downloadHeaders('quill-quotes.csv'));
    return csv;
  });

  app.get('/api/export/library.bib', async (_request, reply) => {
    reply.headers({
      'content-type': 'application/x-bibtex; charset=utf-8',
      'content-disposition': 'attachment; filename="quill-library.bib"',
    });
    return libraryBibtex(library.getPapers());
  });

  app.post('/api/export/synthesis', async (request, reply) => {
    const { ids, topic, keyword } = synthesisSchema.parse(request.body ?? {});
    let papers = library.getPapers();
    const scope = topic?.trim() || keyword?.trim();

    if (ids?.length) {
      const selected = new Set(ids);
      papers = papers.filter((paper) => selected.has(paper.id));
    } else if (topic?.trim()) {
      const needle = topic.trim().toLowerCase();
      papers = papers.filter((paper) =>
        paper.topics.some((item) => item.toLowerCase() === needle),
      );
    } else if (keyword?.trim()) {
      const needle = keyword.trim().toLowerCase();
      papers = papers.filter(
        (paper) =>
          paper.keywords.some((item) => item.toLowerCase() === needle) ||
          paper.quotes.some((quote) => quote.keywords.some((item) => item.toLowerCase() === needle)),
      );
    }

    if (papers.length === 0) {
      return reply.status(400).send({ error: 'No papers matched that synthesis selection.' });
    }

    const markdown = synthesisMarkdown(papers, { topic, keyword });
    const filename = `quill-synthesis-${slugify(scope || 'library')}.md`;
    reply.headers({
      'content-type': 'text/markdown; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
    });
    return markdown;
  });

  app.get('/api/citations/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const paper = library.getPaper(id);
    if (!paper) return reply.status(404).send({ error: 'Paper not found' });
    return {
      citations: citationPayload(paper),
      quoteCitations: paper.quotes.map((quote) => ({
        id: quote.id,
        citation: formatQuoteCitation(paper, quote),
      })),
    };
  });

  if (serveStatic) {
    const root = distDir ?? path.join(process.cwd(), 'dist');
    if (existsSync(root)) {
      app.register(fastifyStatic, { root, prefix: '/' });
    }
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/')) {
        return reply.status(404).send({ error: 'Not found' });
      }
      const indexPath = path.join(root, 'index.html');
      if (existsSync(indexPath)) {
        reply.type('text/html');
        return reply.sendFile('index.html');
      }
      return reply.status(404).send({ error: 'Build the client with `npm run build` first.' });
    });
  }

  return app;
}
