import { BookOpen, FileText, Library, Search, X } from 'lucide-react';
import type { Paper } from '../../shared/types';
import { IS_STATIC_DEMO } from '../lib/api';
import { plural } from '../lib/format';
import { EmptyState } from './EmptyState';
import { PaperCard } from './PaperCard';

interface PapersViewProps {
  papers: Paper[];
  totalCount: number;
  query: string;
  selection: Set<string>;
  onToggleSelect: (id: string) => void;
  onClearSelection: () => void;
  onOpen: (id: string) => void;
  onAddPaper: () => void;
  onExportSynthesis: () => void;
  filtered: boolean;
  onClearFilters: () => void;
  exporting: boolean;
}

export function PapersView({
  papers,
  totalCount,
  query,
  selection,
  onToggleSelect,
  onClearSelection,
  onOpen,
  onAddPaper,
  onExportSynthesis,
  filtered,
  onClearFilters,
  exporting,
}: PapersViewProps) {
  return (
    <div className="mx-auto w-full max-w-[1400px] px-3 py-5 sm:px-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Papers</h1>
          <p className="text-xs text-muted">
            {plural(papers.length, 'paper')} in view
            {filtered
              ? ` · filtered from ${totalCount}`
              : IS_STATIC_DEMO
                ? ' · browser demo storage'
                : ' · every record is a Markdown file'}
          </p>
        </div>
        <button className="btn" onClick={onAddPaper}>
          <Library size={14} /> Add paper
        </button>
      </div>

      {selection.size > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-[13px] text-accent">
          <span className="font-medium">{plural(selection.size, 'paper')} selected</span>
          <button
            className="btn btn-primary btn-sm ml-auto"
            onClick={onExportSynthesis}
            disabled={exporting}
          >
            <FileText size={13} />
            {exporting ? 'Exporting…' : 'Export synthesis .md'}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={onClearSelection}>
            <X size={12} /> Clear
          </button>
        </div>
      ) : null}

      {papers.length === 0 ? (
        totalCount === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Start your research library"
            description="Paste a DOI or publisher URL in the top bar, or add a paper manually. Quill extracts metadata and stores everything as plain Markdown."
            action={
              <button className="btn btn-primary" onClick={onAddPaper}>
                Add your first paper
              </button>
            }
          />
        ) : (
          <EmptyState
            icon={Search}
            title="No papers match those filters"
            description="Try a broader search, remove a facet, or clear the reading-status filters."
            action={
              <button className="btn" onClick={onClearFilters}>
                Clear filters
              </button>
            }
          />
        )
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {papers.map((paper) => (
            <PaperCard
              key={paper.id}
              paper={paper}
              query={query}
              selected={selection.has(paper.id)}
              onToggleSelect={onToggleSelect}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}
    </div>
  );
}
