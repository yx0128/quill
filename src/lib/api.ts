import type {
  DuplicateMatch,
  ExtractResult,
  LibraryStats,
  Paper,
  PaperDraft,
  Quote,
} from '../../shared/types';
import { staticApi } from './demo-api';

export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';

export interface PaperCitations {
  apa: string;
  ieee: string;
  bibtex: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = (await response.json()) as { error?: string; details?: { message: string }[] };
      if (payload.error) {
        message = payload.error;
        if (payload.details?.length) {
          message += `: ${payload.details.map((detail) => detail.message).join('; ')}`;
        }
      }
    } catch {
      // Keep the generic message.
    }
    throw new ApiError(message, response.status);
  }
  const type = response.headers.get('content-type') ?? '';
  if (type.includes('application/json')) return (await response.json()) as T;
  return (await response.text()) as T;
}

const httpApi = {
  list: () => request<{ papers: Paper[]; stats: LibraryStats }>('/api/papers'),
  get: (id: string) =>
    request<{ paper: Paper; citations: PaperCitations }>(`/api/papers/${id}`),
  create: (draft: PaperDraft) =>
    request<{ paper: Paper; citations: PaperCitations }>('/api/papers', {
      method: 'POST',
      body: JSON.stringify(draft),
    }),
  update: (id: string, patch: Partial<PaperDraft>) =>
    request<{ paper: Paper; citations: PaperCitations }>(`/api/papers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  remove: (id: string) =>
    request<{ ok: boolean; papers: Paper[]; stats: LibraryStats }>(`/api/papers/${id}`, {
      method: 'DELETE',
    }),
  extract: (input: string) =>
    request<ExtractResult>('/api/extract', {
      method: 'POST',
      body: JSON.stringify({ input }),
    }),
  duplicates: (params: { doi?: string; url?: string; title?: string; exclude?: string }) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, value]) => Boolean(value)) as [string, string][],
    );
    return request<{ duplicates: DuplicateMatch[] }>(`/api/duplicates?${query.toString()}`);
  },
  addQuote: (paperId: string, quote: Partial<Quote>) =>
    request<{ paper: Paper }>(`/api/papers/${paperId}/quotes`, {
      method: 'POST',
      body: JSON.stringify(quote),
    }),
  updateQuote: (paperId: string, quoteId: string, quote: Partial<Quote>) =>
    request<{ paper: Paper }>(`/api/papers/${paperId}/quotes/${quoteId}`, {
      method: 'PUT',
      body: JSON.stringify(quote),
    }),
  deleteQuote: (paperId: string, quoteId: string) =>
    request<{ paper: Paper }>(`/api/papers/${paperId}/quotes/${quoteId}`, {
      method: 'DELETE',
    }),
};

/** The local app talks to Fastify; the GitHub Pages demo uses browser storage. */
export const api = IS_STATIC_DEMO ? staticApi : httpApi;

export type ExportKind = 'papers' | 'quotes' | 'bib';

const EXPORT_PATHS: Record<ExportKind, { path: string; filename: string }> = {
  papers: { path: '/api/export/papers.csv', filename: 'quill-papers.csv' },
  quotes: { path: '/api/export/quotes.csv', filename: 'quill-quotes.csv' },
  bib: { path: '/api/export/library.bib', filename: 'quill-library.bib' },
};

export async function downloadExport(kind: ExportKind): Promise<void> {
  if (IS_STATIC_DEMO) {
    const file = staticApi.exportText(kind);
    triggerDownload(new Blob([file.content], { type: file.mime }), file.filename);
    return;
  }
  const target = EXPORT_PATHS[kind];
  const response = await fetch(target.path);
  if (!response.ok) {
    throw new ApiError(`Export failed (${response.status})`, response.status);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? target.filename;
  triggerDownload(blob, filename);
}

export async function downloadSynthesis(payload: {
  ids?: string[];
  topic?: string;
  keyword?: string;
}): Promise<void> {
  if (IS_STATIC_DEMO) {
    const file = staticApi.synthesis(payload);
    triggerDownload(new Blob([file.content], { type: file.mime }), file.filename);
    return;
  }
  const response = await fetch('/api/export/synthesis', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    let message = 'Could not export synthesis.';
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // Ignore.
    }
    throw new ApiError(message, response.status);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'quill-synthesis.md';
  triggerDownload(blob, filename);
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
