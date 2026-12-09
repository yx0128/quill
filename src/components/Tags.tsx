import type { Methodology, QuoteRole, ReadingStatus } from '../../shared/types';
import { STATUS_LABELS } from '../../shared/types';
import { cn } from '../lib/format';

const STATUS_STYLES: Record<ReadingStatus, string> = {
  'to-read': 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  reading: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
  read: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
  cited: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200',
};

export function StatusBadge({
  status,
  className,
}: {
  status: ReadingStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-semibold',
        STATUS_STYLES[status],
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {STATUS_LABELS[status]}
    </span>
  );
}

const ROLE_STYLES: Record<QuoteRole, string> = {
  'Core Claim': 'bg-accent-soft text-accent',
  'Empirical Evidence': 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/45 dark:text-emerald-200',
  Methodology: 'bg-sky-100 text-sky-800 dark:bg-sky-900/45 dark:text-sky-200',
  'Limitation / Gap': 'bg-amber-100 text-amber-800 dark:bg-amber-900/45 dark:text-amber-200',
  Definition: 'bg-violet-100 text-violet-800 dark:bg-violet-900/45 dark:text-violet-200',
};

export function RoleTag({ role, className }: { role: QuoteRole; className?: string }) {
  return <span className={cn('tag', ROLE_STYLES[role], className)}>{role}</span>;
}

export function MethodologyTag({
  methodology,
  className,
}: {
  methodology: Methodology;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'tag border border-line bg-transparent text-muted',
        className,
      )}
    >
      {methodology}
    </span>
  );
}
