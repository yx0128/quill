import { SlidersHorizontal, X } from 'lucide-react';
import { STATUSES, STATUS_LABELS, QUOTE_ROLES } from '../../shared/types';
import type { Facets, Filters } from '../lib/filters';
import { activeFilterCount, hasActiveFilters } from '../lib/filters';
import { cn } from '../lib/format';
import type { View } from './Sidebar';

interface FilterBarProps {
  filters: Filters;
  facets: Facets;
  view: View;
  resultCount: number;
  totalCount: number;
  onToggleStatus: (status: Filters['status'][number]) => void;
  onSetFilter: <K extends keyof Filters>(key: K, value: Filters[K]) => void;
  onClear: () => void;
}

export function FilterBar({
  filters,
  facets,
  view,
  resultCount,
  totalCount,
  onToggleStatus,
  onSetFilter,
  onClear,
}: FilterBarProps) {
  const active = hasActiveFilters(filters);
  const count = activeFilterCount(filters);

  const select = (
    key: 'methodology' | 'topic' | 'author' | 'journal' | 'keyword',
    label: string,
    options: Facets['topics'],
  ) => (
    <select
      className={cn(
        'h-8 max-w-[11rem] cursor-pointer rounded-md border border-line bg-surface px-2 text-xs text-muted focus:border-accent/60 focus:outline-none',
        filters[key] && 'border-accent/40 bg-accent-soft text-accent',
      )}
      value={filters[key]}
      onChange={(event) => onSetFilter(key, event.target.value)}
      aria-label={`Filter by ${label}`}
    >
      <option value="">{label}: all</option>
      {options.map((option) => (
        <option key={option.name} value={option.name}>
          {option.name} ({option.count})
        </option>
      ))}
    </select>
  );

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line bg-paper/60 px-3 py-2 sm:px-5">
      <span className="inline-flex items-center gap-1.5 text-xs text-muted">
        <SlidersHorizontal size={13} className="text-faint" />
        <span className="tabular-nums">
          {resultCount} / {totalCount}
        </span>
        <span className="hidden sm:inline">{view === 'quotes' ? 'papers in feed' : 'papers'}</span>
      </span>

      <div className="flex items-center gap-1">
        {STATUSES.map((status) => (
          <button
            key={status}
            onClick={() => onToggleStatus(status)}
            className={cn(
              'rounded-full border px-2 py-0.5 text-2xs font-medium transition',
              filters.status.includes(status)
                ? 'border-accent/40 bg-accent-soft text-accent'
                : 'border-line text-faint hover:text-ink',
            )}
          >
            {STATUS_LABELS[status]}
          </button>
        ))}
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        {select('methodology', 'Method', facets.methodologies)}
        {select('topic', 'Topic', facets.topics)}
        {select('author', 'Author', facets.authors)}
        {select('journal', 'Journal', facets.journals)}
        {select('keyword', 'Keyword', facets.keywords)}
        {view === 'quotes' ? (
          <select
            className={cn(
              'h-8 max-w-[11rem] cursor-pointer rounded-md border border-line bg-surface px-2 text-xs text-muted focus:border-accent/60 focus:outline-none',
              filters.role && 'border-accent/40 bg-accent-soft text-accent',
            )}
            value={filters.role}
            onChange={(event) => onSetFilter('role', event.target.value as Filters['role'])}
            aria-label="Filter by quote role"
          >
            <option value="">Role: all</option>
            {QUOTE_ROLES.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
        ) : null}
        {active ? (
          <button className="btn btn-ghost btn-sm h-8 gap-1 text-xs" onClick={onClear}>
            <X size={12} /> Clear{count ? ` (${count})` : ''}
          </button>
        ) : null}
      </div>
    </div>
  );
}
