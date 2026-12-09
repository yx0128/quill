import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  Loader2,
  PenLine,
  Sparkles,
} from 'lucide-react';
import {
  METHODOLOGIES,
  STATUSES,
  STATUS_LABELS,
  type DuplicateMatch,
  type ExtractResult,
  type Methodology,
  type Paper,
  type ReadingStatus,
} from '../../shared/types';
import { api, ApiError } from '../lib/api';
import { listToInput, parseAuthors, parseList } from '../lib/format';
import { Modal } from './Modal';

interface AddPaperModalProps {
  initialInput?: string;
  onClose: () => void;
  onCreated: (paper: Paper) => void;
  onOpenPaper: (id: string) => void;
  notify: (text: string, kind?: 'success' | 'error' | 'info') => void;
  onBusyChange?: (busy: boolean) => void;
}

interface FormState {
  title: string;
  authors: string;
  journal: string;
  year: string;
  doi: string;
  url: string;
  status: ReadingStatus;
  methodology: Methodology;
  topics: string;
  keywords: string;
  takeaway: string;
  notes: string;
}

const EMPTY_FORM: FormState = {
  title: '',
  authors: '',
  journal: '',
  year: '',
  doi: '',
  url: '',
  status: 'to-read',
  methodology: 'Empirical',
  topics: '',
  keywords: '',
  takeaway: '',
  notes: '',
};

const SOURCE_LABEL: Record<ExtractResult['source'], string> = {
  crossref: 'Crossref',
  arxiv: 'arXiv',
  html: 'Publisher page',
  manual: 'Manual entry',
};

const guessFromInput = (input: string): { doi: string; url: string } => {
  const doi = input.match(/10\.\d{4,9}\/[^\s?#]+/)?.[0]?.replace(/[.,;]+$/, '') ?? '';
  const url = /^https?:\/\//i.test(input.trim())
    ? input.trim()
    : doi
      ? `https://doi.org/${doi}`
      : '';
  return { doi, url };
};

export function AddPaperModal({
  initialInput,
  onClose,
  onCreated,
  onOpenPaper,
  notify,
  onBusyChange,
}: AddPaperModalProps) {
  const [phase, setPhase] = useState<'extract' | 'form'>(
    initialInput ? 'extract' : 'form',
  );
  const [loading, setLoading] = useState(Boolean(initialInput));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [source, setSource] = useState<ExtractResult['source'] | null>(
    initialInput ? null : 'manual',
  );
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [checkedInput] = useState(initialInput ?? '');
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!initialInput) return;
    let cancelled = false;
    setLoading(true);
    onBusyChange?.(true);
    api
      .extract(initialInput)
      .then((result) => {
        if (cancelled) return;
        setForm({
          title: result.title,
          authors: listToInput(result.authors, '; '),
          journal: result.journal,
          year: result.year ? String(result.year) : '',
          doi: result.doi,
          url: result.url || guessFromInput(initialInput).url,
          status: 'to-read',
          methodology: 'Empirical',
          topics: '',
          keywords: '',
          takeaway: '',
          notes: result.abstract ? `Abstract: ${result.abstract}` : '',
        });
        setDuplicates(result.duplicates);
        setWarning(result.warning ?? '');
        setSource(result.source);
        setPhase('form');
        if (!result.title) {
          notify('No metadata found — complete the form manually.', 'info');
        }
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        const message =
          cause instanceof ApiError ? cause.message : 'Metadata extraction failed.';
        const guessed = guessFromInput(initialInput);
        setForm((current) => ({ ...current, ...guessed }));
        setError(message);
        setWarning('');
        setSource('manual');
        setPhase('form');
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          onBusyChange?.(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [initialInput, notify, onBusyChange]);

  // Live duplicate check while the researcher edits identifiers or title.
  useEffect(() => {
    if (phase !== 'form' || loading || saving) return;
    const timer = setTimeout(() => {
      if (!form.title.trim() && !form.doi.trim() && !form.url.trim()) return;
      api
        .duplicates({ title: form.title, doi: form.doi, url: form.url })
        .then((result) => setDuplicates(result.duplicates))
        .catch(() => undefined);
    }, 700);
    return () => clearTimeout(timer);
  }, [form.title, form.doi, form.url, phase, loading, saving]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const duplicateCount = useMemo(() => duplicates.length, [duplicates]);

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!form.title.trim()) {
      setError('A title is required.');
      formRef.current?.querySelector<HTMLInputElement>('input[name="title"]')?.focus();
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await api.create({
        title: form.title.trim(),
        authors: parseAuthors(form.authors),
        journal: form.journal.trim(),
        year: form.year.trim() ? Number(form.year) || null : null,
        doi: form.doi.trim(),
        url: form.url.trim(),
        status: form.status,
        methodology: form.methodology,
        topics: parseList(form.topics),
        keywords: parseList(form.keywords),
        takeaway: form.takeaway.trim(),
        notes: form.notes.trim(),
        quotes: [],
      });
      notify(duplicateCount ? 'Paper added — duplicate kept as requested.' : 'Paper added to your library.');
      onCreated(created.paper);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the paper.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={phase === 'extract' ? 'Fetching paper details…' : 'Add paper'}
      subtitle={
        phase === 'extract'
          ? 'Reading citation metadata from the publisher or Crossref.'
          : 'Review the extracted metadata, then assign status, methodology, topics and keywords.'
      }
      width="xl"
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          {phase === 'form' ? (
            <button
              className="btn btn-primary"
              onClick={() => void submit()}
              disabled={saving || !form.title.trim()}
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              {duplicateCount ? 'Save anyway' : 'Add to library'}
            </button>
          ) : null}
        </>
      }
    >
      {phase === 'extract' ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <Loader2 size={22} className="animate-spin text-accent" />
          <p className="text-sm text-muted">Fetching citation metadata…</p>
          <p className="max-w-sm break-all rounded bg-raised px-2 py-1 font-mono text-2xs text-faint">
            {checkedInput}
          </p>
          <button
            className="btn btn-ghost btn-sm mt-2"
            onClick={() => {
              setPhase('form');
              const guessed = guessFromInput(checkedInput);
              setForm((current) => ({ ...current, ...guessed }));
            }}
          >
            <PenLine size={12} /> Enter details manually
          </button>
        </div>
      ) : (
        <form ref={formRef} className="space-y-3.5" onSubmit={(event) => void submit(event)}>
          {error ? (
            <div className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-[13px] text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {duplicateCount > 0 ? (
            <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              <div className="flex items-center gap-1.5 font-medium">
                <AlertTriangle size={14} /> Possible duplicate in your library
              </div>
              <ul className="mt-1.5 space-y-1">
                {duplicates.slice(0, 3).map((match) => (
                  <li key={match.paper.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {match.paper.title}{' '}
                      <span className="text-2xs opacity-70">({match.reason} match)</span>
                    </span>
                    <button
                      type="button"
                      className="shrink-0 text-xs font-medium underline underline-offset-2"
                      onClick={() => onOpenPaper(match.paper.id)}
                    >
                      Open
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-2xs opacity-80">
                Saving will create a second entry. The button below says “Save anyway”.
              </p>
            </div>
          ) : null}

          {source ? (
            <div className="flex flex-wrap items-center gap-2 text-2xs text-faint">
              <Sparkles size={12} className="text-accent" />
              <span>Source: {SOURCE_LABEL[source]}</span>
              {warning ? <span className="text-amber-700 dark:text-amber-300">· {warning}</span> : null}
              {checkedInput ? (
                <span className="inline-flex items-center gap-1 truncate">
                  <Link2 size={11} /> <span className="max-w-[22rem] truncate">{checkedInput}</span>
                </span>
              ) : null}
            </div>
          ) : null}

          <div>
            <label className="label" htmlFor="add-title">Title</label>
            <input
              id="add-title"
              name="title"
              className="input"
              value={form.title}
              onChange={(event) => update('title', event.target.value)}
              placeholder="Paper title"
              autoFocus
            />
          </div>

          <div>
            <label className="label" htmlFor="add-authors">Authors · separate with semicolons</label>
            <input
              id="add-authors"
              className="input"
              value={form.authors}
              onChange={(event) => update('authors', event.target.value)}
              placeholder="Jane Doe; John Smith"
            />
          </div>

          <div className="field-row">
            <div>
              <label className="label" htmlFor="add-journal">Journal / venue</label>
              <input
                id="add-journal"
                className="input"
                value={form.journal}
                onChange={(event) => update('journal', event.target.value)}
                placeholder="Journal of …"
              />
            </div>
            <div>
              <label className="label" htmlFor="add-year">Year</label>
              <input
                id="add-year"
                className="input"
                inputMode="numeric"
                value={form.year}
                onChange={(event) => update('year', event.target.value)}
                placeholder="2024"
              />
            </div>
          </div>

          <div className="field-row">
            <div>
              <label className="label" htmlFor="add-doi">DOI</label>
              <input
                id="add-doi"
                className="input font-mono text-xs"
                value={form.doi}
                onChange={(event) => update('doi', event.target.value)}
                placeholder="10.1000/xyz123"
              />
            </div>
            <div>
              <label className="label" htmlFor="add-url">URL</label>
              <input
                id="add-url"
                className="input"
                value={form.url}
                onChange={(event) => update('url', event.target.value)}
                placeholder="https://…"
              />
            </div>
          </div>

          <div className="field-row">
            <div>
              <label className="label" htmlFor="add-status">Reading status</label>
              <select
                id="add-status"
                className="input"
                value={form.status}
                onChange={(event) => update('status', event.target.value as ReadingStatus)}
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="add-method">Methodology</label>
              <select
                id="add-method"
                className="input"
                value={form.methodology}
                onChange={(event) => update('methodology', event.target.value as Methodology)}
              >
                {METHODOLOGIES.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field-row">
            <div>
              <label className="label" htmlFor="add-topics">Topics · comma separated</label>
              <input
                id="add-topics"
                className="input"
                value={form.topics}
                onChange={(event) => update('topics', event.target.value)}
                placeholder="AI & Work, Methods"
              />
            </div>
            <div>
              <label className="label" htmlFor="add-keywords">Keywords · comma separated</label>
              <input
                id="add-keywords"
                className="input"
                value={form.keywords}
                onChange={(event) => update('keywords', event.target.value)}
                placeholder="field experiment, productivity"
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="add-takeaway">Key takeaway / TL;DR</label>
            <textarea
              id="add-takeaway"
              className="input min-h-[70px] resize-y"
              value={form.takeaway}
              onChange={(event) => update('takeaway', event.target.value)}
              placeholder="One to three sentences you would repeat in a seminar."
            />
          </div>

          <div>
            <label className="label" htmlFor="add-notes">Initial notes (optional)</label>
            <textarea
              id="add-notes"
              className="input min-h-[60px] resize-y"
              value={form.notes}
              onChange={(event) => update('notes', event.target.value)}
              placeholder="Open questions, method caveats, links…"
            />
          </div>

          <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
        </form>
      )}
    </Modal>
  );
}
