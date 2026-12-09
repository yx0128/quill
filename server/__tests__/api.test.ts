import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { Library } from '../storage.js';
import { buildApp } from '../app.js';

const cleanups: Array<() => Promise<void>> = [];

async function makeApp() {
  const dir = await mkdtemp(path.join(tmpdir(), 'quill-api-'));
  const library = await new Library({ dataDir: dir, seed: false }).init();
  const app = buildApp({ library });
  cleanups.push(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { app, library };
}

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((fn) => fn()));
});

const payload = {
  title: 'API Paper',
  authors: ['Ada Lovelace', 'Alan Turing'],
  journal: 'Journal of Tests',
  year: 2025,
  doi: '10.9999/api.1',
  url: 'https://example.org/api',
  status: 'to-read',
  methodology: 'Empirical',
  topics: ['Methods'],
  keywords: ['api'],
  takeaway: 'APIs are testable.',
  notes: '',
};

async function createPaper(app: FastifyInstance) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/papers',
    payload,
  });
  expect(response.statusCode).toBe(201);
  return response.json().paper as { id: string; quotes: unknown[] };
}

describe('Quill API', () => {
  it('serves health and an empty library', async () => {
    const { app } = await makeApp();
    const health = await app.inject({ method: 'GET', url: '/api/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toMatchObject({ ok: true, papers: 0 });

    const list = await app.inject({ method: 'GET', url: '/api/papers' });
    expect(list.json().papers).toHaveLength(0);
    expect(list.json().stats.total).toBe(0);
  });

  it('creates, reads, updates, and deletes a paper', async () => {
    const { app } = await makeApp();
    const created = await createPaper(app);

    const detail = await app.inject({ method: 'GET', url: `/api/papers/${created.id}` });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().paper.title).toBe('API Paper');
    expect(detail.json().citations.apa).toContain('Lovelace, A., & Turing, A.');

    const updated = await app.inject({
      method: 'PUT',
      url: `/api/papers/${created.id}`,
      payload: { status: 'read', takeaway: 'Updated takeaway.' },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().paper.status).toBe('read');

    const removed = await app.inject({ method: 'DELETE', url: `/api/papers/${created.id}` });
    expect(removed.statusCode).toBe(200);
    expect(removed.json().papers).toHaveLength(0);
  });

  it('validates required fields with a helpful message', async () => {
    const { app } = await makeApp();
    const response = await app.inject({
      method: 'POST',
      url: '/api/papers',
      payload: { title: '' },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toBe('Validation failed');
    expect(response.json().details[0].message).toMatch(/Title is required/);
  });

  it('manages quotes through nested routes', async () => {
    const { app } = await makeApp();
    const created = await createPaper(app);

    const added = await app.inject({
      method: 'POST',
      url: `/api/papers/${created.id}/quotes`,
      payload: {
        text: 'A quotable line.',
        reference: 'p. 7',
        role: 'Core Claim',
        keywords: ['evidence'],
      },
    });
    expect(added.statusCode).toBe(201);
    const quote = added.json().paper.quotes[0];

    const edited = await app.inject({
      method: 'PUT',
      url: `/api/papers/${created.id}/quotes/${quote.id}`,
      payload: { role: 'Definition' },
    });
    expect(edited.statusCode).toBe(200);
    expect(edited.json().paper.quotes[0].role).toBe('Definition');
    expect(edited.json().paper.quotes[0].text).toBe('A quotable line.');

    const removed = await app.inject({
      method: 'DELETE',
      url: `/api/papers/${created.id}/quotes/${quote.id}`,
    });
    expect(removed.json().paper.quotes).toHaveLength(0);
  });

  it('serves CSV and BibTeX downloads with attachment headers', async () => {
    const { app } = await makeApp();
    await createPaper(app);

    const csv = await app.inject({ method: 'GET', url: '/api/export/papers.csv' });
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['content-disposition']).toContain('quill-papers.csv');
    expect(csv.body).toContain('API Paper');

    const quotes = await app.inject({ method: 'GET', url: '/api/export/quotes.csv' });
    expect(quotes.statusCode).toBe(200);

    const bib = await app.inject({ method: 'GET', url: '/api/export/library.bib' });
    expect(bib.statusCode).toBe(200);
    expect(bib.body).toContain('@article{lovelace2025paper,');
  });

  it('exports a synthesis for selected papers and rejects empty selections', async () => {
    const { app } = await makeApp();
    const created = await createPaper(app);

    const synthesis = await app.inject({
      method: 'POST',
      url: '/api/export/synthesis',
      payload: { ids: [created.id] },
    });
    expect(synthesis.statusCode).toBe(200);
    expect(synthesis.body).toContain('# Literature Synthesis');
    expect(synthesis.body).toContain('API Paper');
    expect(synthesis.headers['content-disposition']).toContain('quill-synthesis-');

    const empty = await app.inject({
      method: 'POST',
      url: '/api/export/synthesis',
      payload: { ids: ['p_missing'] },
    });
    expect(empty.statusCode).toBe(400);
  });

  it('reports duplicates via the API', async () => {
    const { app } = await makeApp();
    await createPaper(app);
    const response = await app.inject({
      method: 'GET',
      url: '/api/duplicates?doi=10.9999/API.1&title=API%20Paper',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().duplicates).toHaveLength(1);
    expect(response.json().duplicates[0].reason).toBe('doi');
  });

  it('returns 404 for unknown papers', async () => {
    const { app } = await makeApp();
    const response = await app.inject({ method: 'GET', url: '/api/papers/p_missing' });
    expect(response.statusCode).toBe(404);
  });
});
