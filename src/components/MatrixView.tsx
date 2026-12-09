import { Table2 } from 'lucide-react';
import type { Paper } from '../../shared/types';
import { formatAuthors, plural, shortVenue } from '../lib/format';
import { EmptyState } from './EmptyState';
import { MethodologyTag, StatusBadge } from './Tags';
import { Highlight } from './Highlight';

interface MatrixViewProps {
  papers: Paper[];
  query: string;
  onOpen: (id: string) => void;
  onClearFilters: () => void;
}

export function MatrixView({ papers, query, onOpen, onClearFilters }: MatrixViewProps) {
  if (papers.length === 0) {
    return (
      <div className="mx-auto w-full max-w-5xl px-3 py-8 sm:px-5">
        <EmptyState
          icon={Table2}
          title="Nothing to compare yet"
          description="The literature matrix lines up every paper in the current view. Adjust filters or add papers to populate it."
          action={
            <button className="btn" onClick={onClearFilters}>
              Clear filters
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1400px] px-3 py-5 sm:px-5">
      <div className="mb-4">
        <h1 className="text-lg font-semibold tracking-tight">Literature Matrix</h1>
        <p className="text-xs text-muted">
          {plural(papers.length, 'study', 'studies')} side by side — scan methodology, claims and
          evidence coverage before drafting your review.
        </p>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-raised/60 text-2xs uppercase tracking-[0.08em] text-faint">
                <th className="sticky left-0 z-10 bg-raised/90 px-4 py-2.5 font-semibold">Paper</th>
                <th className="px-4 py-2.5 font-semibold">Journal / Venue</th>
                <th className="px-4 py-2.5 font-semibold">Methodology</th>
                <th className="w-[34%] px-4 py-2.5 font-semibold">Key takeaway</th>
                <th className="px-4 py-2.5 text-right font-semibold">Quotes</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {papers.map((paper) => (
                <tr
                  key={paper.id}
                  className="cursor-pointer border-b border-line/70 transition last:border-0 hover:bg-accent-soft/40 focus-within:bg-accent-soft/40"
                  onClick={() => onOpen(paper.id)}
                >
                  <td className="sticky left-0 z-10 max-w-[26rem] bg-surface px-4 py-3 align-top">
                    <button
                      className="text-left font-medium leading-snug hover:text-accent"
                      onClick={() => onOpen(paper.id)}
                    >
                      <Highlight text={paper.title} query={query} />
                    </button>
                    <div className="mt-0.5 text-2xs text-faint">
                      {formatAuthors(paper.authors, 2)} · {paper.year ?? 'n.d.'}
                    </div>
                  </td>
                  <td className="align-top px-4 py-3 text-muted">
                    <Highlight text={shortVenue(paper) || '—'} query={query} />
                  </td>
                  <td className="align-top px-4 py-3">
                    <MethodologyTag methodology={paper.methodology} />
                  </td>
                  <td className="align-top px-4 py-3 font-reading leading-relaxed text-muted">
                    <span className="line-clamp-3">
                      <Highlight text={paper.takeaway || 'No takeaway recorded.'} query={query} />
                    </span>
                  </td>
                  <td className="align-top px-4 py-3 text-right tabular-nums text-muted">
                    {paper.quotes.length}
                  </td>
                  <td className="align-top px-4 py-3">
                    <StatusBadge status={paper.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
