import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookMarked,
  CalendarDays,
  Check,
  ClipboardCopy,
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  METHODOLOGIES,
  QUOTE_ROLES,
  STATUSES,
  STATUS_LABELS,
  type Methodology,
  type Paper,
  type Quote,
  type QuoteRole,
  type ReadingStatus,
} from '../../shared/types';
import { api, IS_STATIC_DEMO, type PaperCitations } from '../lib/api';
import {
  cn,
  copyText,
  formatAuthors,
  formatQuoteCitation,
  listToInput,
  parseAuthors,
  parseList,
} from '../lib/format';
import { Highlight } from './Highlight';
import { MethodologyTag, RoleTag, StatusBadge } from './Tags';

interface PaperDetailProps {
  paperId: string;
  query: string;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
  onDeleted: () => void;
  notify: (text: string, kind?: 'success' | 'error' | 'info') => void;
}

interface MetaForm {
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
}

const metaFromPaper = (paper: Paper): MetaForm => ({
  title: paper.title,
  authors: listToInput(paper.authors, '; '),
  journal: paper.journal,
  year: paper.year ? String(paper.year) : '',
  doi: paper.doi,
  url: paper.url,
  status: paper.status,
  methodology: paper.methodology,
  topics: listToInput(paper.topics),
  keywords: listToInput(paper.keywords),
});

const emptyQuote = { text: '', reference: '', role: 'Core Claim' as QuoteRole, keywords: '' };

export function PaperDetail({
  paperId,
  query,
  onClose,
  onChanged,
  onDeleted,
  notify,
}: PaperDetailProps) {
  const [detail, setDetail] = useState<{ paper: Paper; citations: PaperCitations } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingMeta, setEditingMeta] = useState(false);
  const [meta, setMeta] = useState<MetaForm | null>(null);
  const [editingTakeaway, setEditingTakeaway] = useState(false);
  const [takeawayDraft, setTakeawayDraft] = useState('');
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [quoteEditor, setQuoteEditor] = useState<
    | { mode: 'new'; draft: typeof emptyQuote }
    | { mode: 'edit'; id: string; draft: typeof emptyQuote }
    | null
  >(null);
  const [quoteSaving, setQuoteSaving] = useState(false);
  const [pendingQuoteDelete, setPendingQuoteDelete] = useState<string | null>(null);
  const [confirmPaperDelete, setConfirmPaperDelete] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await api.get(paperId);
      setDetail(result);
      setError('');
      setTakeawayDraft(result.paper.takeaway);
      setNotesDraft(result.paper.notes);
      if (!editingMeta) setMeta(metaFromPaper(result.paper));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load this paper.');
    } finally {
      setLoading(false);
    }
  }, [paperId, editingMeta]);

  useEffect(() => {
    setLoading(true);
    setEditingMeta(false);
    setQuoteEditor(null);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paperId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (quoteEditor) setQuoteEditor(null);
      else if (editingMeta) setEditingMeta(false);
      else if (editingNotes) setEditingNotes(false);
      else if (editingTakeaway) setEditingTakeaway(false);
      else onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [quoteEditor, editingMeta, editingNotes, editingTakeaway, onClose]);

  const afterChange = async () => {
    await load();
    await onChanged();
  };

  const copy = async (text: string, label: string) => {
    try {
      await copyText(text);
      notify(`${label} copied to clipboard.`);
    } catch {
      notify('Clipboard access was blocked by the browser.', 'error');
    }
  };

  const saveMeta = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!meta || !detail) return;
    try {
      await api.update(detail.paper.id, {
        title: meta.title,
        authors: parseAuthors(meta.authors),
        journal: meta.journal,
        year: meta.year ? Number(meta.year) || null : null,
        doi: meta.doi,
        url: meta.url,
        status: meta.status,
        methodology: meta.methodology,
        topics: parseList(meta.topics),
        keywords: parseList(meta.keywords),
      });
      setEditingMeta(false);
      await afterChange();
      notify('Paper details saved.');
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Could not save details.', 'error');
    }
  };

  const changeStatus = async (status: ReadingStatus) => {
    if (!detail) return;
    try {
      await api.update(detail.paper.id, { status });
      await afterChange();
      notify(`Status set to ${STATUS_LABELS[status]}.`);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Could not update status.', 'error');
    }
  };

  const saveTakeaway = async () => {
    if (!detail) return;
    try {
      await api.update(detail.paper.id, { takeaway: takeawayDraft });
      setEditingTakeaway(false);
      await afterChange();
      notify('Takeaway saved.');
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Could not save takeaway.', 'error');
    }
  };

  const saveNotes = async () => {
    if (!detail) return;
    try {
      await api.update(detail.paper.id, { notes: notesDraft });
      setEditingNotes(false);
      await afterChange();
      notify('Notes saved.');
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Could not save notes.', 'error');
    }
  };

  const saveQuote = async () => {
    if (!detail || !quoteEditor) return;
    if (!quoteEditor.draft.text.trim()) {
      notify('Quote text is required.', 'error');
      return;
    }
    setQuoteSaving(true);
    try {
      const payload = {
        text: quoteEditor.draft.text.trim(),
        reference: quoteEditor.draft.reference.trim(),
        role: quoteEditor.draft.role,
        keywords: parseList(quoteEditor.draft.keywords),
      };
      if (quoteEditor.mode === 'new') {
        await api.addQuote(detail.paper.id, payload);
      } else {
        await api.updateQuote(detail.paper.id, quoteEditor.id, payload);
      }
      setQuoteEditor(null);
      await afterChange();
      notify(quoteEditor.mode === 'new' ? 'Quote added.' : 'Quote updated.');
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Could not save the quote.', 'error');
    } finally {
      setQuoteSaving(false);
    }
  };

  const deleteQuote = async (quote: Quote) => {
    if (!detail) return;
    try {
      await api.deleteQuote(detail.paper.id, quote.id);
      setPendingQuoteDelete(null);
      await afterChange();
      notify('Quote deleted.');
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Could not delete the quote.', 'error');
    }
  };

  const deletePaper = async () => {
    if (!detail) return;
    try {
      await api.remove(detail.paper.id);
      notify('Paper deleted from your library.');
      onDeleted();
      onClose();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Could not delete the paper.', 'error');
    }
  };

  const startEditQuote = (quote: Quote) => {
    setQuoteEditor({
      mode: 'edit',
      id: quote.id,
      draft: {
        text: quote.text,
        reference: quote.reference,
        role: quote.role,
        keywords: listToInput(quote.keywords),
      },
    });
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-40 flex justify-end bg-black/25">
        <div className="flex h-full w-full max-w-3xl items-center justify-center bg-paper">
          <Loader2 size={22} className="animate-spin text-accent" />
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="fixed inset-0 z-40 flex justify-end bg-black/25">
        <div className="flex h-full w-full max-w-3xl flex-col bg-paper p-8">
          <button className="btn w-fit" onClick={onClose}>
            <ArrowLeft size={14} /> Back
          </button>
          <p className="mt-6 text-sm text-red-600 dark:text-red-400">{error || 'Paper not found.'}</p>
        </div>
      </div>
    );
  }

  const { paper, citations } = detail;
  const quoteCitation = (quote: Quote) => formatQuoteCitation(paper, quote);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/30 backdrop-blur-[1px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-3xl flex-col bg-paper shadow-float">
        <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-paper/95 px-4 py-2.5 backdrop-blur">
          <button className="btn btn-ghost btn-sm gap-1.5" onClick={onClose}>
            <ArrowLeft size={14} /> Library
          </button>
          <div className="ml-auto flex items-center gap-1.5">
            <select
              className="h-8 cursor-pointer rounded-md border border-line bg-surface px-2 text-xs text-muted focus:border-accent/60 focus:outline-none"
              value={paper.status}
              onChange={(event) => void changeStatus(event.target.value as ReadingStatus)}
              aria-label="Change reading status"
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
            <button
              className={cn('btn btn-sm', editingMeta && 'border-accent/40 bg-accent-soft text-accent')}
              onClick={() => {
                setMeta(metaFromPaper(paper));
                setEditingMeta((value) => !value);
              }}
            >
              <Pencil size={12} /> {editingMeta ? 'Close editor' : 'Edit'}
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-2xl px-5 py-6 sm:px-8">
            {editingMeta && meta ? (
              <form className="card mb-6 space-y-3 p-4" onSubmit={(event) => void saveMeta(event)}>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Edit paper details</h2>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingMeta(false)}>
                    <X size={12} />
                  </button>
                </div>
                <div>
                  <label className="label">Title</label>
                  <input
                    className="input"
                    value={meta.title}
                    onChange={(event) => setMeta({ ...meta, title: event.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Authors · semicolon separated</label>
                  <input
                    className="input"
                    value={meta.authors}
                    onChange={(event) => setMeta({ ...meta, authors: event.target.value })}
                  />
                </div>
                <div className="field-row">
                  <div>
                    <label className="label">Journal / venue</label>
                    <input
                      className="input"
                      value={meta.journal}
                      onChange={(event) => setMeta({ ...meta, journal: event.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">Year</label>
                    <input
                      className="input"
                      inputMode="numeric"
                      value={meta.year}
                      onChange={(event) => setMeta({ ...meta, year: event.target.value })}
                    />
                  </div>
                </div>
                <div className="field-row">
                  <div>
                    <label className="label">DOI</label>
                    <input
                      className="input font-mono text-xs"
                      value={meta.doi}
                      onChange={(event) => setMeta({ ...meta, doi: event.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">URL</label>
                    <input
                      className="input"
                      value={meta.url}
                      onChange={(event) => setMeta({ ...meta, url: event.target.value })}
                    />
                  </div>
                </div>
                <div className="field-row">
                  <div>
                    <label className="label">Status</label>
                    <select
                      className="input"
                      value={meta.status}
                      onChange={(event) =>
                        setMeta({ ...meta, status: event.target.value as ReadingStatus })
                      }
                    >
                      {STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">Methodology</label>
                    <select
                      className="input"
                      value={meta.methodology}
                      onChange={(event) =>
                        setMeta({ ...meta, methodology: event.target.value as Methodology })
                      }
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
                    <label className="label">Topics · comma separated</label>
                    <input
                      className="input"
                      value={meta.topics}
                      onChange={(event) => setMeta({ ...meta, topics: event.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">Keywords · comma separated</label>
                    <input
                      className="input"
                      value={meta.keywords}
                      onChange={(event) => setMeta({ ...meta, keywords: event.target.value })}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" className="btn btn-sm" onClick={() => setEditingMeta(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Check size={13} /> Save details
                  </button>
                </div>
              </form>
            ) : null}

            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={paper.status} />
              <MethodologyTag methodology={paper.methodology} />
              <span className="text-2xs text-faint">
                Added {paper.date_added} · {paper.quotes.length} quote
                {paper.quotes.length === 1 ? '' : 's'}
              </span>
            </div>

            <h1 className="mt-3 font-reading text-[26px] font-semibold leading-[1.22] tracking-[-0.01em]">
              <Highlight text={paper.title} query={query} />
            </h1>
            <p className="mt-2 text-sm text-muted">
              <Highlight text={formatAuthors(paper.authors, 8)} query={query} />
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-faint">
              {paper.journal ? <span>{paper.journal}</span> : null}
              {paper.year ? (
                <span className="inline-flex items-center gap-1">
                  <CalendarDays size={11} /> {paper.year}
                </span>
              ) : null}
              {paper.doi ? (
                <a
                  className="link inline-flex items-center gap-1 font-mono text-2xs"
                  href={`https://doi.org/${paper.doi}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {paper.doi} <ExternalLink size={10} />
                </a>
              ) : null}
              {paper.url ? (
                <a
                  className="link inline-flex items-center gap-1 text-2xs"
                  href={paper.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  publisher <ExternalLink size={10} />
                </a>
              ) : null}
            </div>

            {paper.topics.length || paper.keywords.length ? (
              <div className="mt-3 flex flex-wrap gap-1">
                {paper.topics.map((topic) => (
                  <span key={topic} className="chip !border-accent/20 !bg-accent-soft !text-accent !text-2xs">
                    <Highlight text={topic} query={query} />
                  </span>
                ))}
                {paper.keywords.map((keyword) => (
                  <span key={keyword} className="rounded bg-raised px-1.5 py-0.5 text-2xs text-muted">
                    <Highlight text={keyword} query={query} />
                  </span>
                ))}
              </div>
            ) : null}

            <section className="mt-6">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-2xs font-semibold uppercase tracking-[0.1em] text-faint">
                  Key takeaway / TL;DR
                </h2>
                {!editingTakeaway ? (
                  <button
                    className="btn btn-ghost btn-sm text-2xs"
                    onClick={() => {
                      setTakeawayDraft(paper.takeaway);
                      setEditingTakeaway(true);
                    }}
                  >
                    <Pencil size={11} /> Edit
                  </button>
                ) : null}
              </div>
              {editingTakeaway ? (
                <div className="card p-3">
                  <textarea
                    className="input min-h-[80px] resize-y font-reading text-sm leading-relaxed"
                    value={takeawayDraft}
                    onChange={(event) => setTakeawayDraft(event.target.value)}
                    placeholder="One to three sentences capturing the paper’s core contribution."
                    autoFocus
                  />
                  <div className="mt-2 flex justify-end gap-2">
                    <button className="btn btn-sm" onClick={() => setEditingTakeaway(false)}>
                      Cancel
                    </button>
                    <button className="btn btn-primary btn-sm" onClick={() => void saveTakeaway()}>
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <p
                  className={cn(
                    'cursor-text rounded-md px-3 py-2.5 font-reading text-[15px] leading-relaxed',
                    paper.takeaway ? 'bg-raised/60 text-ink' : 'border border-dashed border-line text-faint',
                  )}
                  onClick={() => {
                    setTakeawayDraft(paper.takeaway);
                    setEditingTakeaway(true);
                  }}
                >
                  {paper.takeaway || 'No takeaway yet — click to write one.'}
                </p>
              )}
            </section>

            <section className="mt-6">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-2xs font-semibold uppercase tracking-[0.1em] text-faint">
                  Cite this paper
                </h2>
                <button
                  className="btn btn-ghost btn-sm text-2xs"
                  onClick={() => void copy(citations.bibtex, 'BibTeX entry')}
                >
                  <BookMarked size={11} /> Copy BibTeX
                </button>
              </div>
              <div className="card divide-y divide-line">
                {(
                  [
                    ['APA 7', citations.apa],
                    ['IEEE', citations.ieee],
                    ['BibTeX', citations.bibtex],
                  ] as const
                ).map(([label, text]) => (
                  <div key={label} className="flex items-start gap-3 px-3 py-2.5">
                    <span className="w-12 shrink-0 pt-0.5 text-2xs font-semibold uppercase tracking-wide text-faint">
                      {label}
                    </span>
                    <p
                      className={cn(
                        'line-clamp-3 flex-1 text-xs leading-relaxed text-muted',
                        label === 'BibTeX' && 'whitespace-pre-wrap font-mono text-2xs',
                      )}
                    >
                      {text}
                    </p>
                    <button
                      className="btn btn-ghost btn-sm shrink-0"
                      onClick={() => void copy(text, `${label} citation`)}
                      aria-label={`Copy ${label} citation`}
                    >
                      <ClipboardCopy size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="mt-7">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-2xs font-semibold uppercase tracking-[0.1em] text-faint">
                  Quotes · {paper.quotes.length}
                </h2>
                <button
                  className="btn btn-sm"
                  onClick={() => setQuoteEditor({ mode: 'new', draft: { ...emptyQuote } })}
                >
                  <Plus size={12} /> Add quote
                </button>
              </div>

              {quoteEditor ? (
                <div className="card mb-3 space-y-2.5 border-accent/30 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      {quoteEditor.mode === 'new' ? 'New quote' : 'Edit quote'}
                    </span>
                    <button className="btn btn-ghost btn-sm" onClick={() => setQuoteEditor(null)}>
                      <X size={12} />
                    </button>
                  </div>
                  <textarea
                    className="input min-h-[90px] resize-y font-reading text-sm leading-relaxed"
                    placeholder="Paste the exact quotation…"
                    value={quoteEditor.draft.text}
                    onChange={(event) =>
                      setQuoteEditor({
                        ...quoteEditor,
                        draft: { ...quoteEditor.draft, text: event.target.value },
                      })
                    }
                    autoFocus
                  />
                  <div className="field-row">
                    <div>
                      <label className="label">Page / section</label>
                      <input
                        className="input"
                        placeholder="p. 14 or Section 3.2"
                        value={quoteEditor.draft.reference}
                        onChange={(event) =>
                          setQuoteEditor({
                            ...quoteEditor,
                            draft: { ...quoteEditor.draft, reference: event.target.value },
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="label">Role</label>
                      <select
                        className="input"
                        value={quoteEditor.draft.role}
                        onChange={(event) =>
                          setQuoteEditor({
                            ...quoteEditor,
                            draft: { ...quoteEditor.draft, role: event.target.value as QuoteRole },
                          })
                        }
                      >
                        {QUOTE_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="label">Quote keywords · comma separated</label>
                    <input
                      className="input"
                      placeholder="calibration, verification"
                      value={quoteEditor.draft.keywords}
                      onChange={(event) =>
                        setQuoteEditor({
                          ...quoteEditor,
                          draft: { ...quoteEditor.draft, keywords: event.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button className="btn btn-sm" onClick={() => setQuoteEditor(null)}>
                      Cancel
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => void saveQuote()}
                      disabled={quoteSaving}
                    >
                      {quoteSaving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      {quoteEditor.mode === 'new' ? 'Add quote' : 'Save quote'}
                    </button>
                  </div>
                </div>
              ) : null}

              {paper.quotes.length === 0 && !quoteEditor ? (
                <p className="rounded-md border border-dashed border-line px-3 py-6 text-center text-xs text-faint">
                  No quotes yet. Add the passages you want to cite later.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {paper.quotes.map((quote) => (
                    <article key={quote.id} className="card p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <RoleTag role={quote.role} />
                          {quote.reference ? (
                            <span className="rounded border border-line px-1.5 py-0.5 text-2xs text-faint">
                              {quote.reference}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-0.5">
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => void copy(quoteCitation(quote), 'Formatted citation')}
                            title="Copy formatted citation"
                          >
                            <ClipboardCopy size={12} />
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => startEditQuote(quote)}
                            title="Edit quote"
                          >
                            <Pencil size={12} />
                          </button>
                          {pendingQuoteDelete === quote.id ? (
                            <button
                              className="btn btn-sm border-red-300 text-red-700 dark:border-red-900 dark:text-red-300"
                              onClick={() => void deleteQuote(quote)}
                            >
                              <Trash2 size={12} /> Confirm
                            </button>
                          ) : (
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => setPendingQuoteDelete(quote.id)}
                              title="Delete quote"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                      <blockquote className="mt-2.5 border-l-2 border-accent/40 pl-3 font-reading text-[14.5px] leading-7">
                        <Highlight text={quote.text} query={query} />
                      </blockquote>
                      {quote.keywords.length ? (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {quote.keywords.map((keyword) => (
                            <span
                              key={keyword}
                              className="rounded bg-raised px-1.5 py-0.5 text-2xs text-muted"
                            >
                              {keyword}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="mt-7">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-2xs font-semibold uppercase tracking-[0.1em] text-faint">
                  Personal notes
                </h2>
                {!editingNotes ? (
                  <button
                    className="btn btn-ghost btn-sm text-2xs"
                    onClick={() => {
                      setNotesDraft(paper.notes);
                      setEditingNotes(true);
                    }}
                  >
                    <Pencil size={11} /> Edit
                  </button>
                ) : null}
              </div>
              {editingNotes ? (
                <div className="card p-3">
                  <textarea
                    className="input min-h-[120px] resize-y text-sm leading-relaxed"
                    value={notesDraft}
                    onChange={(event) => setNotesDraft(event.target.value)}
                    placeholder="Reading notes, caveats, follow-up questions…"
                    autoFocus
                  />
                  <div className="mt-2 flex justify-end gap-2">
                    <button className="btn btn-sm" onClick={() => setEditingNotes(false)}>
                      Cancel
                    </button>
                    <button className="btn btn-primary btn-sm" onClick={() => void saveNotes()}>
                      Save notes
                    </button>
                  </div>
                </div>
              ) : (
                <p
                  className={cn(
                    'cursor-text whitespace-pre-wrap rounded-md px-3 py-2.5 text-[13px] leading-relaxed',
                    paper.notes ? 'bg-raised/60 text-muted' : 'border border-dashed border-line text-faint',
                  )}
                  onClick={() => {
                    setNotesDraft(paper.notes);
                    setEditingNotes(true);
                  }}
                >
                  {paper.notes || 'No notes yet — click to start writing.'}
                </p>
              )}
            </section>

            <section className="mt-8 border-t border-line pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-faint">
                <span className="inline-flex items-center gap-1 font-mono">
                  <FileText size={11} />{' '}
                  {IS_STATIC_DEMO ? 'Browser demo storage' : 'data/papers/ · Markdown source'}
                </span>
                {confirmPaperDelete ? (
                  <span className="flex items-center gap-2">
                    <span className="text-red-600 dark:text-red-400">Delete this paper and its quotes?</span>
                    <button
                      className="btn btn-sm border-red-300 text-red-700 dark:border-red-900 dark:text-red-300"
                      onClick={() => void deletePaper()}
                    >
                      <Trash2 size={12} /> Delete permanently
                    </button>
                    <button className="btn btn-sm" onClick={() => setConfirmPaperDelete(false)}>
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button className="btn btn-danger btn-sm" onClick={() => setConfirmPaperDelete(true)}>
                    <Trash2 size={12} /> Delete paper
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
