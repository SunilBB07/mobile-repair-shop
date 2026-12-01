import { useCallback, useEffect, useRef, useState } from 'react';
import { Phone, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Customer, CustomerTag } from '../lib/types';
import { supabase, IS_MOCK } from '../lib/supabase';
import { getDataApi } from '../lib/data';
import { money } from '../lib/format';
import { Button, Card, ErrorBanner, Skeleton, EmptyState, Field, Modal } from '../components/ui';

const TAGS: CustomerTag[] = ['Regular', 'VIP', 'Dealer', 'Blacklist'];
const tagColor: Record<CustomerTag, string> = {
  Regular: 'delivered',
  VIP: 'ready',
  Dealer: 'waiting_approval',
  Blacklist: 'not_repairable',
};

const PAGE_SIZE = 20;

export function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'recent' | 'highest_due' | 'visits'>('recent');
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async (offset: number, replace: boolean) => {
    if (IS_MOCK) {
      const all = await getDataApi().listCustomersFull({ q: q.trim(), sort });
      const rows = all.slice(offset, offset + PAGE_SIZE);
      setTotal(all.length);
      setCustomers((prev) => replace ? rows : [...(prev || []), ...rows]);
      setPage(offset / PAGE_SIZE);
      setLoadingMore(false);
      return;
    }
    if (!supabase) return;
    if (replace) setLoadingMore(false);
    else setLoadingMore(true);
    try {
      const { data, error } = await supabase.rpc('list_customers_page', {
        p_q: q.trim(),
        p_sort: sort,
        p_limit: PAGE_SIZE,
        p_offset: offset,
      });
      if (error) throw error;
      const d = data as Array<Customer & { total?: number }>;
      if (d.length) setTotal(Number(d[0].total ?? 0));
      const rows = d.map(({ total: _t, ...rest }) => rest as Customer);
      setCustomers((prev) => (replace ? rows : [...(prev || []), ...rows]));
      setPage(offset / PAGE_SIZE);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load customers');
    } finally {
      setLoadingMore(false);
    }
  }, [q, sort]);

  useEffect(() => {
    setCustomers(null);
    void load(0, true);
  }, [load]);

  // infinite scroll
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const ob = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && customers && customers.length < total && !loadingMore) {
          load((page + 1) * PAGE_SIZE, false);
        }
      },
      { rootMargin: '200px' }
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, [customers, total, loadingMore, page, load]);

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <header className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-extrabold"><Users size={18} className="inline" /> Customers</h1>
        <Button size="sm" onClick={() => setShowForm(true)}>＋ Naya customer</Button>
      </header>

      <div className="flex gap-2 mb-4 flex-wrap">
        <input className="input flex-1" placeholder="Name / mobile / IMEI search" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
          <option value="recent">Recent</option>
          <option value="highest_due">Highest due</option>
          <option value="visits">Most visits</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} />}

      {customers === null ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : customers.length === 0 ? (
        <EmptyState icon={<Users size={20} />} title="No customers" sub="Create a new customer" />
      ) : (
        <div className="space-y-3">
          {customers.map((c) => (
            <Link key={c.id} to={`/customers/${c.id}`}>
              <Card className="active:scale-[0.99] transition">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold">{c.name}</span>
                      {c.tag && <span className={`badge ${tagColor[c.tag]}`}>{c.tag}</span>}
                    </div>
                    <p className="text-xs text-slate-500 mt-1"><Phone size={14} className="inline" /> {c.mobile}{c.alt_mobile ? ` · ${c.alt_mobile}` : ''}{c.area ? ` · ${c.area}` : ''}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{c.visit_count ?? 0} visits · {money(c.total_spent ?? 0)} spent</p>
                  </div>
                  <div className="text-right shrink-0">
                    {(c.current_due ?? 0) > 0 && (
                      <p className="font-bold text-rose-600">Due {money(c.current_due!)}</p>
                    )}
                  </div>
                </div>
              </Card>
            </Link>
          ))}
          <div ref={sentinelRef} />
          {loadingMore && <p className="text-center text-sm text-slate-400 py-3">Loading more…</p>}
          {!loadingMore && customers && customers.length >= total && total > 0 && (
            <p className="text-center text-xs text-slate-400 py-3">Showing all {total} customers</p>
          )}
        </div>
      )}

      {showForm && (
        <CustomerForm
          onCancel={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); void load(0, true); }}
        />
      )}
    </div>
  );
}

function CustomerForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [altMobile, setAltMobile] = useState('');
  const [area, setArea] = useState('');
  const [notes, setNotes] = useState('');
  const [tag, setTag] = useState<CustomerTag>('Regular');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (!name.trim()) { setError('Enter the name'); return; }
    if (!/^\d{10}$/.test(mobile.replace(/\D/g, ''))) { setError('Mobile must be 10 digits'); return; }
    setBusy(true);
    try {
      await getDataApi().createCustomerFull({
        name: name.trim(), mobile: mobile.replace(/\D/g, ''),
        altMobile: altMobile.replace(/\D/g, '') || null,
        area: area.trim() || null, notes: notes.trim() || null, tag,
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save customer');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="＋ Naya customer" onClose={onCancel}>
      <ErrorBanner message={error || ''} />
      <Field label="Name *"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Mobile * (10 digit)">
        <input className="input" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="9XXXXXXXXX" />
      </Field>
      <Field label="Alternate mobile"><input className="input" inputMode="numeric" value={altMobile} onChange={(e) => setAltMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="optional" /></Field>
      <Field label="Area / village"><input className="input" value={area} onChange={(e) => setArea(e.target.value)} /></Field>
      <Field label="Notes"><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <Field label="Tag">
        <select className="input" value={tag} onChange={(e) => setTag(e.target.value as CustomerTag)}>
          {TAGS.map((t) => <option key={t}>{t}</option>)}
        </select>
      </Field>
      <div className="flex gap-2 mt-4">
        <Button onClick={submit} disabled={busy} className="flex-1">{busy ? 'Saving…' : 'Create customer'}</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </Modal>
  );
}
