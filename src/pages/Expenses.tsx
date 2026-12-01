import { useCallback, useEffect, useRef, useState } from 'react';
import { Coins, NotebookText, Paperclip } from 'lucide-react';
import type { Expense } from '../lib/types';
import { getDataApi } from '../lib/data';
import { supabase, IS_MOCK } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { money, istToday } from '../lib/format';
import { Button, Card, ErrorBanner, Skeleton, EmptyState, Field, Modal, Badge } from '../components/ui';

const MODE_LABEL: Record<string, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank' };

export function ExpensesPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState(istToday());
  const [category, setCategory] = useState('');
  const [mode, setMode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [catList, setCatList] = useState<{ name: string }[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    getDataApi().listExpenseCategories().then(setCatList).catch(() => {});
  }, []);

  const load = useCallback(async (offset: number, replace: boolean) => {
    if (IS_MOCK) {
      const all = await getDataApi().listExpenses({ from, to, category, mode });
      const rows = all.slice(offset, offset + 20);
      setTotalCount(all.length);
      setExpenses((prev) => replace ? rows : [...(prev || []), ...rows]);
      setPage(offset / 20);
      setLoadingMore(false);
      return;
    }
    if (!supabase) return;
    if (replace) setLoadingMore(false);
    else setLoadingMore(true);
    setError(null);
    try {
      const { data, error } = await supabase.rpc('list_expenses_page', {
        p_from: from || null,
        p_to: to || null,
        p_category: category || '',
        p_mode: mode || '',
        p_limit: 20,
        p_offset: offset,
      });
      if (error) throw error;
      const d = data as Array<Expense & { total?: number }>;
      if (d.length) setTotalCount(Number(d[0].total ?? 0));
      const rows = d.map(({ total: _t, ...rest }) => rest as Expense);
      setExpenses((prev) => (replace ? rows : [...(prev || []), ...rows]));
      setPage(offset / 20);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load expenses');
    } finally {
      setLoadingMore(false);
    }
  }, [from, to, category, mode]);

  useEffect(() => {
    setExpenses(null);
    void load(0, true);
  }, [load]);

  // infinite scroll
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const ob = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && expenses && expenses.length < totalCount && !loadingMore) {
          load((page + 1) * 20, false);
        }
      },
      { rootMargin: '200px' }
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, [expenses, totalCount, loadingMore, page, load]);

  const total = expenses?.reduce((a, e) => a + Number(e.amount), 0) ?? 0;

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <header className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-extrabold"><Coins size={18} className="inline" /> Expenses</h1>
        <Button size="sm" onClick={() => { setEditing(null); setShowForm(true); }}>＋ Naya expense</Button>
      </header>

      <Card className="mb-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="From"><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field label="Category">
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Sab categories</option>
              {catList.map((c) => <option key={c.name}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Mode">
            <select className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="">Sab modes</option>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank">Bank</option>
            </select>
          </Field>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}

      <div className="flex justify-between items-center mb-3 text-sm">
        <span className="font-semibold">{expenses?.length ?? 0}{totalCount ? ` / ${totalCount}` : ''} expenses</span>
        <span className="font-bold">Total: {money(total)}</span>
      </div>

      {expenses === null ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : expenses.length === 0 ? (
        <EmptyState icon={<Coins size={20} />} title="No expenses" sub="Add a new expense" />
      ) : (
        <div className="space-y-3">
          {expenses.map((e) => (
            <Card key={e.id}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold">{e.category}</span>
                    <Badge status={e.mode}>{MODE_LABEL[e.mode] || e.mode}</Badge>
                    {e.status === 'cancelled' && <Badge status="not_repairable">Cancelled</Badge>}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{e.expense_date}</p>
                  {e.note && <p className="text-xs text-slate-500 mt-0.5"><NotebookText size={14} className="inline" /> {e.note}</p>}
                  {e.bill_photo_path && <p className="text-xs text-brand-600 mt-0.5"><Paperclip size={14} className="inline" /> Bill photo attached</p>}
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold text-lg">{money(e.amount)}</p>
                  {isOwner && e.status === 'active' && (
                    <div className="flex gap-1 mt-1">
                      <button className="text-xs text-brand-600 font-semibold" onClick={() => { setEditing(e); setShowForm(true); }}>Edit</button>
                      <span className="text-xs text-slate-400">·</span>
                      <button className="text-xs text-rose-600 font-semibold" onClick={() => del(e.id)}>Delete</button>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))}
          <div ref={sentinelRef} />
          {loadingMore && <p className="text-center text-sm text-slate-400 py-3">Loading more…</p>}
          {!loadingMore && expenses && expenses.length >= totalCount && totalCount > 0 && (
            <p className="text-center text-xs text-slate-400 py-3">Sab expenses dikh gai</p>
          )}
        </div>
      )}

      {showForm && (
        <ExpenseForm
          editing={editing}
          categories={[]}
          onCancel={() => { setShowForm(false); setEditing(null); }}
          onSaved={() => { setShowForm(false); setEditing(null); void load(0, true); }}
        />
      )}
    </div>
  );

  async function del(id: string) {
    try {
      await getDataApi().softDeleteExpense(id);
      void load(0, true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    }
  }
}

function ExpenseForm({ editing, onCancel, onSaved }: { editing: Expense | null; categories: string[]; onCancel: () => void; onSaved: () => void }) {
  const [expenseDate, setExpenseDate] = useState(istToday());
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<'cash' | 'upi' | 'bank'>('cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [catList, setCatList] = useState<{ name: string }[]>([]);
  useEffect(() => {
    getDataApi().listExpenseCategories().then((c) => {
      setCatList(c);
      if (!editing && c.length > 0) setCategory(c[0].name);
    }).catch(() => {});
  }, [editing]);

  useEffect(() => {
    if (editing) {
      setExpenseDate(editing.expense_date);
      setCategory(editing.category);
      setAmount(String(editing.amount));
      setMode(editing.mode);
      setNote(editing.note || '');
    }
  }, [editing]);

  const submit = async () => {
    setError(null);
    const amt = Number(amount);
    if (!category) { setError('Category chunein'); return; }
    if (!amt || amt <= 0) { setError('Enter the amount'); return; }
    setBusy(true);
    try {
      if (editing) {
        await getDataApi().updateExpense(editing.id, { expenseDate, category, amount: amt, mode, note: note || null });
      } else {
        await getDataApi().createExpense({ expenseDate, category, amount: amt, mode, note: note || null, billPhotoPath: null });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save expense');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={editing ? 'Edit expense' : '＋ Naya expense'} onClose={onCancel}>
      <ErrorBanner message={error || ''} />
      <Field label="Date *"><input type="date" className="input" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} /></Field>
      <Field label="Category *">
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Chunein...</option>
          {catList.map((c) => <option key={c.name}>{c.name}</option>)}
        </select>
      </Field>
      <Field label="Amount *"><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></Field>
      <Field label="Mode">
        <select className="input" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="bank">Bank</option>
        </select>
      </Field>
      <Field label="Note"><textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="flex gap-2 mt-4">
        <Button onClick={submit} disabled={busy} className="flex-1">{busy ? 'Saving…' : (editing ? 'Update' : 'Add expense')}</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </Modal>
  );
}
