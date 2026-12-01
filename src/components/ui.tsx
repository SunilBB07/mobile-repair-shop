import { type ReactNode, useEffect } from 'react';
import { ArrowLeft, X, Inbox } from 'lucide-react';

/* ------------------------------------------------------------------ *
 * Button
 * ------------------------------------------------------------------ */
export function Button({
  variant = 'primary', size, className = '', children, ...props
}: {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm';
  className?: string;
  children: ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const cls =
    variant === 'primary' ? 'btn-primary' :
    variant === 'secondary' ? 'btn-secondary' :
    variant === 'danger' ? 'btn-danger' : 'btn-ghost';
  return (
    <button className={`${cls} ${size === 'sm' ? 'btn-sm' : ''} ${className}`} {...props}>
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ *
 * Card
 * ------------------------------------------------------------------ */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card p-4 ${className}`}>{children}</div>;
}

/* ------------------------------------------------------------------ *
 * AppHeader — sticky, back arrow + title + right action
 * ------------------------------------------------------------------ */
export function AppHeader({
  title, onBack, right,
}: {
  title: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-ink-200 no-print">
      <div className="flex items-center justify-between px-3 h-12">
        <div className="flex items-center min-w-0">
          {onBack && (
            <button
              onClick={onBack}
              className="w-10 h-10 flex items-center justify-center text-ink-600 shrink-0 -ml-1"
              aria-label="Back"
            >
              <ArrowLeft size={22} />
            </button>
          )}
          <h1 className="font-bold text-base truncate ml-1">{title}</h1>
        </div>
        {right && <div className="flex items-center gap-2 shrink-0">{right}</div>}
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ *
 * StatCard — icon + label + big number + trend
 * ------------------------------------------------------------------ */
export function StatCard({
  icon, label, value, trend, onClick,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  trend?: string;
  onClick?: () => void;
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      className={`card p-4 flex flex-col gap-2 w-full min-w-0 text-left ${onClick ? 'active:scale-[0.98] transition' : ''}`}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="text-xs font-semibold text-ink-500 truncate">{label}</span>
        {icon && <span className="text-brand-700 shrink-0">{icon}</span>}
      </div>
      <div className="font-bold text-ink-900 tnum stat-amount min-w-0 break-words">{value}</div>
      {trend && <div className="text-[11px] text-ink-400 truncate">{trend}</div>}
    </Comp>
  );
}

/* ------------------------------------------------------------------ *
 * ListItem — row with primary + secondary + right slot
 * ------------------------------------------------------------------ */
export function ListItem({
  primary, secondary, right, onClick,
}: {
  primary: ReactNode;
  secondary?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      className={`w-full flex items-center gap-3 p-3 border-b border-ink-100 last:border-0 text-left ${onClick ? 'active:bg-ink-50 transition' : ''}`}
    >
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-ink-800 text-sm truncate">{primary}</div>
        {secondary && <div className="text-xs text-ink-500 mt-0.5 truncate">{secondary}</div>}
      </div>
      {right && <div className="shrink-0 text-right">{right}</div>}
    </Comp>
  );
}

/* ------------------------------------------------------------------ *
 * StatusBadge — status code → clean label + color
 * ------------------------------------------------------------------ */
import { STATUS_LABEL } from '../lib/format';
export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${status}`}>{STATUS_LABEL[status as keyof typeof STATUS_LABEL] ?? status}</span>;
}

/* ------------------------------------------------------------------ *
 * Badge (generic)
 * ------------------------------------------------------------------ */
export function Badge({ status, children }: { status: string; children: ReactNode }) {
  return <span className={`badge badge-${status}`}>{children}</span>;
}

/* ------------------------------------------------------------------ *
 * Form controls
 * ------------------------------------------------------------------ */
export function Field({ label, error, children, hint }: { label: string; error?: string | null; children: ReactNode; hint?: string }) {
  return (
    <div className="mb-4">
      <label className="label">{label}</label>
      {children}
      {hint && !error && <p className="text-xs text-ink-400 mt-1">{hint}</p>}
      {error && <p className="text-sm text-danger-600 mt-1 font-semibold">{error}</p>}
    </div>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className="input" {...props} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className="input" {...props} />;
}

export function Chip({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`chip ${active ? 'chip-on' : 'chip-off'}`}
    >
      {children}
    </button>
  );
}

/** Status filter chip with a separate count badge pill.
 *  status maps to a badge color; zero counts use the muted style.
 *  Active chip is filled brand with a white badge holding a brand-colored number. */
export function StatusFilterChip({
  active, label, count, status, onClick,
}: {
  active?: boolean;
  label: string;
  count: number;
  status: string;
  onClick?: () => void;
}) {
  const display = count > 99 ? '99+' : String(count);
  const countClass = active
    ? 'chip-count chip-count-on'
    : count === 0
      ? 'chip-count chip-count-zero'
      : `chip-count chip-count-${status}`;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`chip ${active ? 'chip-on' : 'chip-off'} shrink-0`}
    >
      <span className="truncate">{label}</span>
      <span className={countClass}>{display}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ *
 * Skeleton / Spinner / EmptyState
 * ------------------------------------------------------------------ */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton h-12 ${className}`} />;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-8 text-ink-400">
      <span className="inline-block w-6 h-6 border-3 border-brand-600 border-t-transparent rounded-full animate-spin" />
      {label && <span className="font-semibold">{label}</span>}
    </div>
  );
}

export function EmptyState({ icon, title, sub, action }: { icon?: ReactNode; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="text-center py-12 px-4">
      <div className="flex justify-center mb-3">
        <span className="text-ink-300">{icon ?? <Inbox size={40} />}</span>
      </div>
      <p className="font-bold text-ink-700">{title}</p>
      {sub && <p className="text-sm text-ink-400 mt-1">{sub}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Modal / BottomSheet
 * ------------------------------------------------------------------ */
export function Modal({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 animate-fade-in" onClick={onClose}>
      <div className="card w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-b-none sm:rounded-2xl animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-ink-100 sticky top-0 bg-white rounded-t-2xl">
          <h2 className="font-bold text-lg">{title}</h2>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center text-ink-400" aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/** Phone-friendly bottom sheet using the shared modal. */
export const BottomSheet = Modal;

/* ------------------------------------------------------------------ *
 * ErrorBanner
 * ------------------------------------------------------------------ */
export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-xl bg-danger-50 border border-danger-100 px-4 py-3 text-sm font-semibold text-danger-700 mb-4">
      {message}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * ResponsiveTable — cards on phones, a table on larger screens.
 * ------------------------------------------------------------------ */
interface RespColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
  primary?: boolean;
}

export function ResponsiveTable<T>({
  columns,
  rows,
  empty,
  rowKey,
}: {
  columns: RespColumn<T>[];
  rows: T[];
  empty?: ReactNode;
  rowKey?: (row: T) => string | number;
}) {
  const key = (row: T) => (rowKey ? rowKey(row) : (row as { id: string | number }).id);

  if (rows.length === 0 && empty) {
    return <>{empty}</>;
  }

  const cards = (
    <div className="space-y-2 sm:hidden">
      {rows.map((row) => {
        const primary = columns.find((c) => c.primary) ?? columns[0];
        return (
          <div key={key(row)} className="rounded-xl bg-white border border-ink-200 p-3">
            <div className="font-semibold text-ink-800 mb-1.5">{primary.render(row)}</div>
            <div className="space-y-1">
              {columns.filter((c) => c !== primary).map((c) => (
                <div key={c.key} className="flex justify-between gap-3 text-sm">
                  <span className="text-ink-400 shrink-0">{c.label}</span>
                  <span className={`text-ink-700 text-right break-words ${c.align === 'right' ? 'font-semibold' : ''}`}>
                    {c.render(row)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );

  const table = (
    <div className="hidden sm:block overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-ink-500">
            {columns.map((c) => (
              <th key={c.key} className={`py-2 ${c.align === 'right' ? 'text-right' : 'text-left'}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={key(row)} className="border-b">
              {columns.map((c) => (
                <td key={c.key} className={`py-2 ${c.align === 'right' ? 'text-right' : 'text-left'} break-words`}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      {cards}
      {table}
    </>
  );
}
