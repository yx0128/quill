import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '../lib/format';

export type ToastKind = 'success' | 'error' | 'info';
export interface ToastMessage {
  id: number;
  text: string;
  kind: ToastKind;
}

const ICONS = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
};

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2">
      {toasts.map((toast) => {
        const Icon = ICONS[toast.kind];
        return (
          <div
            key={toast.id}
            role="status"
            className={cn(
              'pointer-events-auto flex items-start gap-2.5 rounded-lg border bg-surface px-3.5 py-2.5 text-[13px] shadow-float',
              toast.kind === 'error'
                ? 'border-red-300 text-red-800 dark:border-red-900 dark:text-red-200'
                : 'border-line text-ink',
            )}
          >
            <Icon
              size={15}
              className={cn(
                'mt-0.5 shrink-0',
                toast.kind === 'success' && 'text-emerald-600 dark:text-emerald-400',
                toast.kind === 'error' && 'text-red-600 dark:text-red-400',
                toast.kind === 'info' && 'text-accent',
              )}
            />
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              className="text-faint hover:text-ink"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss"
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
