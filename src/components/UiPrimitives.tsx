import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, X, AlertTriangle, Droplet } from 'lucide-react';

export function StatusTag({ status }: { status: string }) {
  const styles: Record<string, string> = {
    AVAILABLE: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    APPROVED: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    COMPLETED: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    ISSUED: 'border-blue-200 bg-blue-50 text-blue-800',
    RESERVED: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    SCHEDULED: 'border-blue-200 bg-blue-50 text-blue-800',
    PENDING: 'border-amber-200 bg-amber-50 text-amber-800',
    QUARANTINED: 'border-amber-200 bg-amber-50 text-amber-800',
    EXPIRED: 'border-red-200 bg-red-50 text-red-800',
    REJECTED: 'border-red-200 bg-red-50 text-red-800',
    CANCELLED: 'border-slate-200 bg-slate-100 text-slate-700',
    NO_SHOW: 'border-slate-200 bg-slate-100 text-slate-700',
  };
  const cls = styles[status] || 'border-slate-200 bg-slate-50 text-slate-700';
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold tracking-tight whitespace-nowrap ${cls}`}>
      {status.replace('_', ' ')}
    </span>
  );
}

export function UrgencyTag({ urgency }: { urgency: string }) {
  const styles: Record<string, string> = {
    CRITICAL: 'border-red-300 bg-red-600 text-white',
    URGENT: 'border-amber-300 bg-amber-50 text-amber-900',
    NORMAL: 'border-slate-200 bg-slate-50 text-slate-700',
  };
  const cls = styles[urgency] || 'border-slate-200 bg-slate-50 text-slate-700';
  return (
    <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}>
      {urgency === 'CRITICAL' && <AlertTriangle className="h-3 w-3" />}
      {urgency}
    </span>
  );
}

export function BrandMark() {
  return (
    <span className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-red-700 text-white">
        <Droplet className="h-4 w-4" />
      </span>
      LifeFlow
    </span>
  );
}

export function LoadingSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-9 animate-pulse rounded bg-slate-100" />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
      <h3 className="font-display text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-slate-600">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PaginationBar({
  page,
  totalPages,
  totalElements,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
      <span className="tabular-nums">
        Page {page + 1} of {totalPages} · {totalElements} records
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page === 0}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </button>
        <button
          type="button"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ModalDialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 className="font-display text-base font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ModalDialog open={open} title={title} onClose={onCancel}>
      <p className="text-sm leading-relaxed text-slate-600">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`rounded-md px-4 py-2 text-sm font-medium text-white ${
            destructive ? 'bg-red-700 hover:bg-red-800' : 'bg-blue-700 hover:bg-blue-800'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
