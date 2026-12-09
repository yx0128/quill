import { ArrowUpRight, Check, MessageSquareQuote } from 'lucide-react';
import type { Paper } from '../../shared/types';
import { cn, formatAuthors, plural } from '../lib/format';
import { Highlight } from './Highlight';
import { MethodologyTag, StatusBadge } from './Tags';

interface PaperCardProps {
  paper: Paper;
  query: string;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onOpen: (id: string) => void;
}

export function PaperCard({ paper, query, selected, onToggleSelect, onOpen }: PaperCardProps) {
  return (
    <article
      className={cn(
        'card group relative flex cursor-pointer flex-col p-4 transition hover:-translate-y-0.5 hover:border-accent/30 hover:shadow-float focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
        selected && 'border-accent/50 ring-1 ring-accent/20',
      )}
      onClick={() => onOpen(paper.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(paper.id);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Open ${paper.title}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={paper.status} />
          <MethodologyTag methodology={paper.methodology} />
        </div>
        {onToggleSelect ? (
          <button
            className={cn(
              'flex h-5 w-5 shrink-0 items-center justify-center rounded border transition',
              selected
                ? 'border-accent bg-accent text-paper dark:text-[#1c1a17]'
                : 'border-line text-transparent opacity-0 hover:border-accent/50 group-hover:opacity-100 focus:opacity-100',
            )}
            onClick={(event) => {
              event.stopPropagation();
              onToggleSelect(paper.id);
            }}
            aria-label={selected ? 'Remove from synthesis selection' : 'Add to synthesis selection'}
            aria-pressed={selected}
          >
            <Check size={12} strokeWidth={3} />
          </button>
        ) : null}
      </div>

      <h3 className="mt-2.5 text-[15px] font-semibold leading-snug tracking-[-0.01em]">
        <Highlight text={paper.title} query={query} />
      </h3>

      <p className="mt-1 text-xs text-muted">
        <Highlight text={formatAuthors(paper.authors)} query={query} />
        {paper.year ? <span className="text-faint"> · {paper.year}</span> : null}
        {paper.journal ? (
          <>
            <span className="text-faint"> · </span>
            <Highlight text={paper.journal} query={query} />
          </>
        ) : null}
      </p>

      {paper.takeaway ? (
        <p className="mt-2.5 line-clamp-3 font-reading text-[13px] leading-relaxed text-muted">
          <Highlight text={paper.takeaway} query={query} />
        </p>
      ) : (
        <p className="mt-2.5 text-[13px] italic text-faint">No takeaway yet.</p>
      )}

      {paper.topics.length ? (
        <div className="mt-3 flex flex-wrap gap-1">
          {paper.topics.slice(0, 4).map((topic) => (
            <span
              key={topic}
              className="rounded bg-raised px-1.5 py-0.5 text-2xs font-medium text-muted"
            >
              <Highlight text={topic} query={query} />
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-2 pt-3.5 text-2xs text-faint">
        <span className="inline-flex items-center gap-1">
          <MessageSquareQuote size={12} />
          {plural(paper.quotes.length, 'quote')}
        </span>
        <ArrowUpRight
          size={14}
          className="text-faint opacity-0 transition group-hover:opacity-100"
        />
      </div>
    </article>
  );
}
