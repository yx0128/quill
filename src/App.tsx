import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Fuse from 'fuse.js';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { LibraryStats, Paper } from '../shared/types';
import { api, downloadExport, downloadSynthesis, IS_STATIC_DEMO } from './lib/api';
import { resetDemoLibrary } from './lib/demo-api';
import {
  buildFacets,
  collectQuotes,
  applyFilters,
  EMPTY_FILTERS,
  type Filters,
} from './lib/filters';
import { copyText, matchesQuery } from './lib/format';
import { Sidebar, type View } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { FilterBar } from './components/FilterBar';
import { PapersView } from './components/PapersView';
import { QuotesView } from './components/QuotesView';
import { MatrixView } from './components/MatrixView';
import { AddPaperModal } from './components/AddPaperModal';
import { PaperDetail } from './components/PaperDetail';
import { ToastStack, type ToastKind, type ToastMessage } from './components/Toast';

const EMPTY_STATS: LibraryStats = {
  total: 0,
  quotes: 0,
  byStatus: { 'to-read': 0, reading: 0, read: 0, cited: 0 },
  topics: [],
  methodologies: [],
  authors: [],
  journals: [],
};

type Theme = 'light' | 'dark';
type ReadingFont = 'serif' | 'sans';

const readTheme = (): Theme => {
  const stored = localStorage.getItem('quill-theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

const readFont = (): ReadingFont =>
  localStorage.getItem('quill-font') === 'sans' ? 'sans' : 'serif';

export default function App() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [stats, setStats] = useState<LibraryStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [view, setView] = useState<View>(() => {
    const candidate = new URLSearchParams(window.location.search).get('view');
    return candidate === 'quotes' || candidate === 'matrix' ? candidate : 'papers';
  });
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get('paper'),
  );

  const [addModal, setAddModal] = useState<{ key: number; input?: string } | null>(null);
  const [quickBusy, setQuickBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);

  const [theme, setTheme] = useState<Theme>(readTheme);
  const [readingFont, setReadingFont] = useState<ReadingFont>(readFont);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastId = useRef(0);
  const mainRef = useRef<HTMLElement>(null);

  const notify = useCallback((text: string, kind: ToastKind = 'success') => {
    const id = (toastId.current += 1);
    setToasts((current) => [...current, { id, text, kind }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 4200);
  }, []);

  const refresh = useCallback(async () => {
    const data = await api.list();
    setPapers(data.papers);
    setStats(data.stats);
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    try {
      await refresh();
      setLoadError('');
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Could not reach the Quill server.');
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('quill-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('sans-reading', readingFont === 'sans');
    localStorage.setItem('quill-font', readingFont);
  }, [readingFont]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [view]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (view === 'papers') url.searchParams.delete('view');
    else url.searchParams.set('view', view);
    window.history.replaceState(null, '', url);
  }, [view]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (selectedId) url.searchParams.set('paper', selectedId);
    else url.searchParams.delete('paper');
    window.history.replaceState(null, '', url);
  }, [selectedId]);

  const fuse = useMemo(
    () =>
      new Fuse(papers, {
        keys: [
          { name: 'title', weight: 2 },
          { name: 'authors', weight: 1.5 },
          { name: 'journal', weight: 1 },
          { name: 'topics', weight: 1.2 },
          { name: 'keywords', weight: 1.2 },
          { name: 'takeaway', weight: 1 },
          { name: 'doi', weight: 1 },
          { name: 'quotes.text', weight: 1.8 },
          { name: 'quotes.keywords', weight: 1 },
        ],
        threshold: 0.35,
        ignoreLocation: true,
        minMatchCharLength: 2,
      }),
    [papers],
  );

  const facets = useMemo(() => buildFacets(papers), [papers]);

  const searched = useMemo(() => {
    if (!query.trim()) return papers;
    const ids = new Set(fuse.search(query).map((result) => result.item.id));
    for (const paper of papers) {
      if (!ids.has(paper.id) && matchesQuery(paper, query)) ids.add(paper.id);
    }
    return papers.filter((paper) => ids.has(paper.id));
  }, [papers, query, fuse]);

  const filtered = useMemo(() => applyFilters(searched, filters), [searched, filters]);
  const quoteRows = useMemo(
    () => collectQuotes(filtered, filters, query),
    [filtered, filters, query],
  );

  const selectedPaper = selectedId ? papers.find((paper) => paper.id === selectedId) : null;

  const toggleStatus = (status: Filters['status'][number]) => {
    setFilters((current) => ({
      ...current,
      status: current.status.includes(status)
        ? current.status.filter((item) => item !== status)
        : [...current.status, status],
    }));
  };

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const clearFilters = () => {
    setFilters({ ...EMPTY_FILTERS, status: [] });
    setQuery('');
  };

  const pickSidebarFilter = (key: 'topic' | 'methodology', value: string) => {
    setFilters((current) => ({ ...current, [key]: current[key] === value ? '' : value }));
  };

  const toggleSelect = (id: string) => {
    setSelection((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openPaper = (id: string) => {
    setSelectedId(id);
    setAddModal(null);
  };

  const handleCopy = useCallback(
    async (text: string) => {
      try {
        await copyText(text);
        notify('Quote citation copied to clipboard.');
      } catch {
        notify('Clipboard access was blocked by the browser.', 'error');
      }
    },
    [notify],
  );

  const exportSynthesis = useCallback(async () => {
    const paperIds = new Set(papers.map((paper) => paper.id));
    const selected = [...selection].filter((id) => paperIds.has(id));
    const ids = selected.length ? selected : filtered.map((paper) => paper.id);
    if (ids.length === 0) {
      notify('There are no papers in the current view to export.', 'info');
      return;
    }
    setExporting(true);
    try {
      await downloadSynthesis({ ids });
      notify(`Synthesis exported for ${ids.length} paper${ids.length === 1 ? '' : 's'}.`);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Synthesis export failed.', 'error');
    } finally {
      setExporting(false);
    }
  }, [filtered, notify, papers, selection]);

  const handleCreated = async (paper: Paper) => {
    await refresh();
    setAddModal(null);
    setSelectedId(paper.id);
  };

  const handleDeleted = async () => {
    await refresh();
    setSelectedId(null);
    setSelection(new Set());
  };

  const handleExport = useCallback(
    async (kind: 'papers' | 'quotes' | 'bib') => {
      try {
        await downloadExport(kind);
        notify(`${kind === 'bib' ? 'BibTeX' : kind === 'papers' ? 'Papers CSV' : 'Quotes CSV'} download started.`);
      } catch (cause) {
        notify(cause instanceof Error ? cause.message : 'Export failed.', 'error');
      }
    },
    [notify],
  );

  const resetDemo = () => {
    resetDemoLibrary();
    window.location.reload();
  };

  const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  const toggleFont = () =>
    setReadingFont((current) => (current === 'serif' ? 'sans' : 'serif'));

  const sidebar = (
    <Sidebar
      view={view}
      onViewChange={setView}
      stats={stats}
      facets={facets}
      filters={filters}
      visibleCount={filtered.length}
      theme={theme}
      readingFont={readingFont}
      onToggleTheme={toggleTheme}
      onToggleFont={toggleFont}
      onAddPaper={() => setAddModal({ key: Date.now() })}
      onToggleStatus={toggleStatus}
      onPickFilter={pickSidebarFilter}
      onExport={(kind) => void handleExport(kind)}
      onExportSynthesis={() => void exportSynthesis()}
      onCloseMobile={() => setMobileNav(false)}
    />
  );

  return (
    <div className="flex h-screen overflow-hidden bg-paper text-ink">
      <aside className="hidden w-[264px] shrink-0 border-r border-line lg:block">{sidebar}</aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          query={query}
          onQueryChange={setQuery}
          onQuickAdd={(input) => setAddModal({ key: Date.now(), input })}
          quickAddBusy={quickBusy}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenMenu={() => setMobileNav(true)}
        />

        {IS_STATIC_DEMO ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-amber-200/80 bg-amber-50 px-3 py-1.5 text-2xs text-amber-900 sm:px-5 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
            <span className="font-semibold uppercase tracking-[0.08em]">Static demo</span>
            <span>
              GitHub Pages cannot run the Fastify server. Changes are saved in this
              browser; the local app still writes Markdown and CSV files.
            </span>
            <button className="ml-auto underline underline-offset-2" onClick={resetDemo}>
              Reset demo data
            </button>
          </div>
        ) : null}

        <FilterBar
          filters={filters}
          facets={facets}
          view={view}
          resultCount={filtered.length}
          totalCount={papers.length}
          onToggleStatus={toggleStatus}
          onSetFilter={setFilter}
          onClear={clearFilters}
        />

        <main ref={mainRef} className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="mx-auto grid w-full max-w-[1400px] gap-3 px-3 py-5 sm:grid-cols-2 sm:px-5 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="card space-y-3 p-4">
                  <div className="flex gap-2">
                    <div className="skeleton h-4 w-16" />
                    <div className="skeleton h-4 w-20" />
                  </div>
                  <div className="skeleton h-5 w-4/5" />
                  <div className="skeleton h-3 w-2/3" />
                  <div className="skeleton h-3 w-full" />
                  <div className="skeleton h-3 w-11/12" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
              <div className="mb-3 rounded-full border border-red-200 bg-red-50 p-3 text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                <AlertTriangle size={20} />
              </div>
              <h2 className="text-sm font-semibold">The Quill API is not reachable</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{loadError}</p>
              <p className="mt-2 text-xs text-faint">
                Start it with <code className="font-mono">npm run dev</code>, then retry.
              </p>
              <button className="btn mt-4" onClick={() => void loadInitial()}>
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          ) : view === 'papers' ? (
            <PapersView
              papers={filtered}
              totalCount={papers.length}
              query={query}
              selection={selection}
              onToggleSelect={toggleSelect}
              onClearSelection={() => setSelection(new Set())}
              onOpen={openPaper}
              onAddPaper={() => setAddModal({ key: Date.now() })}
              onExportSynthesis={() => void exportSynthesis()}
              filtered={Boolean(query.trim()) || filtered.length !== papers.length}
              onClearFilters={clearFilters}
              exporting={exporting}
            />
          ) : view === 'quotes' ? (
            <QuotesView
              rows={quoteRows}
              roleFiltered={Boolean(filters.role)}
              query={query}
              onOpenPaper={openPaper}
              onCopy={(text) => void handleCopy(text)}
              onClearFilters={clearFilters}
            />
          ) : (
            <MatrixView
              papers={filtered}
              query={query}
              onOpen={openPaper}
              onClearFilters={clearFilters}
            />
          )}
        </main>
      </div>

      {mobileNav ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="absolute inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setMobileNav(false)}
          />
          <div className="relative z-10 h-full w-72 border-r border-line bg-surface shadow-float">
            {sidebar}
          </div>
        </div>
      ) : null}

      {addModal ? (
        <AddPaperModal
          key={addModal.key}
          initialInput={addModal.input}
          onClose={() => {
            setAddModal(null);
            setQuickBusy(false);
          }}
          onCreated={(paper) => void handleCreated(paper)}
          onOpenPaper={openPaper}
          notify={notify}
          onBusyChange={setQuickBusy}
        />
      ) : null}

      {selectedPaper ? (
        <PaperDetail
          paperId={selectedPaper.id}
          query={query}
          onClose={() => setSelectedId(null)}
          onChanged={refresh}
          onDeleted={() => void handleDeleted()}
          notify={notify}
        />
      ) : null}

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((current) => current.filter((toast) => toast.id !== id))}
      />
    </div>
  );
}
