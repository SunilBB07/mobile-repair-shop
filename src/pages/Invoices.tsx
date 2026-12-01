import { getDataApi } from '../lib/data';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Receipt } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Invoice, InvoiceType } from '../lib/types';
import { supabase, IS_MOCK } from '../lib/supabase';
import { money, fmtDate } from '../lib/format';
import { Badge, Spinner, ErrorBanner, EmptyState } from '../components/ui';

const PAGE_SIZE = 20;

export function InvoicesPage() {
  const nav = useNavigate();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [type, setType] = useState<InvoiceType>('job');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async (t: InvoiceType, offset: number, replace: boolean) => {
    if (IS_MOCK) {
      const all = await getDataApi().listInvoices({ type: t, status: 'final' });
      const rows = all.slice(offset, offset + 20);
      setTotal(all.length);
      setInvoices((prev) => replace ? rows : [...(prev || []), ...rows]);
      setPage(offset / 20);
      setLoading(false);
      setLoadingMore(false);
      return;
    }
    if (!supabase) return;
    if (replace) setLoading(true);
    else setLoadingMore(true);
    try {
      const { data, error } = await supabase.rpc('list_invoices_page', {
        p_type: t,
        p_status: 'final',
        p_q: '',
        p_limit: PAGE_SIZE,
        p_offset: offset,
      });
      if (error) throw error;
      const d = data as Array<Invoice & { invoice_total?: number; total?: number }>;
      if (d.length) setTotal(Number(d[0].invoice_total ?? d[0].total ?? 0));
      const rows = d.map(({ invoice_total: _it, total: _t, ...rest }) => rest as Invoice);
      setInvoices((prev) => (replace ? rows : [...(prev || []), ...rows]));
      setPage(offset / PAGE_SIZE);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load bills');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    setInvoices([]);
    void load(type, 0, true);
  }, [load, type]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const ob = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && invoices.length < total && !loadingMore) {
          load(type, (page + 1) * PAGE_SIZE, false);
        }
      },
      { rootMargin: '200px' }
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, [invoices, total, loadingMore, page, load, type]);

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <div className="flex gap-2 mb-3 no-print">
        <button
          className={`btn-sm ${type === 'job' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setType('job')}
        >Job bills</button>
        <button
          className={`btn-sm ${type === 'sale' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setType('sale')}
        >Counter sales</button>
      </div>

      {error && <ErrorBanner message={error} />}

      {loading ? <Spinner label="Loading bills…" /> :
        invoices.length === 0 ? (
          <EmptyState icon={<Receipt size={20} />} title="No bills" sub="Start from a job bill or counter sale" />
        ) : (
          <div className="space-y-2">
            {invoices.map((inv) => (
              <button
                key={inv.id}
                onClick={() => nav(`/bills/${inv.id}`)}
                className="card p-4 w-full text-left active:scale-[0.98] transition flex items-center justify-between"
              >
                <div className="min-w-0">
                  <div className="font-bold flex items-center gap-2">
                    {inv.invoice_no}
                    <Badge status={inv.status}>{inv.status === 'final' ? 'Final' : 'Cancelled'}</Badge>
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {inv.customer_name || 'Walk-in'} · {fmtDate(inv.billed_on)}
                  </div>
                </div>
                <div className="text-right shrink-0 ml-3">
                  <div className="font-bold text-brand-700">{money(inv.total)}</div>
                  {inv.balance_due > 0 ? (
                    <div className="text-xs text-rose-600">Due {money(inv.balance_due)}</div>
                  ) : (
                    <div className="text-xs text-emerald-600">Fully paid</div>
                  )}
                </div>
              </button>
            ))}
            <div ref={sentinelRef} />
            {loadingMore && <p className="text-center text-sm text-slate-400 py-3">Loading more…</p>}
            {!loadingMore && invoices.length >= total && total > 0 && (
              <p className="text-center text-xs text-slate-400 py-3">Showing all {total} bills</p>
            )}
          </div>
        )}
    </div>
  );
}
