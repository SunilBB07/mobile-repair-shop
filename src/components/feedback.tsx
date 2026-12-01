import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';

/* ------------------------------------------------------------------ *
 * TOAST — brief feedback after saving.
 * ------------------------------------------------------------------ */
interface ToastItem {
  id: number;
  msg: string;
  kind: 'success' | 'error' | 'info';
}
const ToastCtx = createContext<(msg: string, kind?: ToastItem['kind']) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

/* ------------------------------------------------------------------ *
 * CONFIRM — confirm before delete/cancel
 * ------------------------------------------------------------------ */
interface ConfirmOpts {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}
const ConfirmCtx = createContext<(opts: ConfirmOpts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirm, setConfirm] = useState<ConfirmOpts | null>(null);
  const [resolveConfirm, setResolveConfirm] = useState<((v: boolean) => void) | null>(null);

  const toast = useCallback((msg: string, kind: ToastItem['kind'] = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  }, []);

  const confirmFn = useCallback((opts: ConfirmOpts) => {
    return new Promise<boolean>((resolve) => {
      setConfirm(opts);
      setResolveConfirm(() => resolve);
    });
  }, []);

  const closeConfirm = (v: boolean) => {
    resolveConfirm?.(v);
    setConfirm(null);
    setResolveConfirm(null);
  };

  return (
    <ToastCtx.Provider value={toast}>
      <ConfirmCtx.Provider value={confirmFn}>
        {children}

        {/* Toasts — top, stacked */}
        <div className="fixed top-0 inset-x-0 z-[60] flex flex-col items-center gap-2 p-3 no-print pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto flex items-center gap-2 rounded-xl bg-ink-900 text-white px-4 py-3 text-sm font-semibold shadow-card animate-slide-up w-full max-w-xs"
            >
              {t.kind === 'success' && <CheckCircle2 size={18} className="text-success-400 shrink-0" />}
              {t.kind === 'error' && <AlertTriangle size={18} className="text-danger-400 shrink-0" />}
              {t.kind === 'info' && <CheckCircle2 size={18} className="text-info-400 shrink-0" />}
              <span className="flex-1">{t.msg}</span>
            </div>
          ))}
        </div>

        {/* Confirm dialog — centered on mobile, card */}
        {confirm && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-6 animate-fade-in no-print"
            onClick={() => closeConfirm(false)}
          >
            <div
              className="card w-full max-w-sm p-5 animate-slide-up"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className={`rounded-full p-2 shrink-0 ${confirm.danger ? 'bg-danger-100' : 'bg-brand-100'}`}>
                  <AlertTriangle size={20} className={confirm.danger ? 'text-danger-600' : 'text-brand-700'} />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-base text-ink-800">{confirm.title}</h3>
                  <p className="text-sm text-ink-500 mt-1">{confirm.message}</p>
                </div>
              </div>
              <div className="flex gap-2 mt-5">
                <Button variant="secondary" className="flex-1" onClick={() => closeConfirm(false)}>
                  Cancel
                </Button>
                <Button
                  className={`flex-1 ${confirm.danger ? 'btn-danger' : 'btn-primary'}`}
                  onClick={() => closeConfirm(true)}
                >
                  {confirm.confirmLabel || 'Confirm'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}

/* local Button to avoid circular import */
function Button({
  variant = 'primary', className = '', children, ...props
}: { variant?: 'primary' | 'secondary' | 'danger'; className?: string; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const cls = variant === 'primary' ? 'btn-primary' : variant === 'secondary' ? 'btn-secondary' : 'btn-danger';
  return <button className={`${cls} ${className}`} {...props}>{children}</button>;
}
