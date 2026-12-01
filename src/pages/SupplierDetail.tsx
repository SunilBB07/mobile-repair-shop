import { useEffect, useState } from 'react';
import { NotebookText, Phone, Receipt, Store } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Supplier, SupplierSummary, SupplierPayment, Purchase } from '../lib/types';
import { getDataApi } from '../lib/data';
import { money, fmtDate, istToday } from '../lib/format';
import { Button, Card, ErrorBanner, Spinner, EmptyState, Field } from '../components/ui';

export function SupplierDetailPage() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [summary, setSummary] = useState<SupplierSummary | null>(null);
  const [payments, setPayments] = useState<SupplierPayment[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [paidAmount, setPaidAmount] = useState('');
  const [mode, setMode] = useState('Cash');
  const [paidOn, setPaidOn] = useState(istToday());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const api = getDataApi();
      const [sup, sum, pays, purs] = await Promise.all([
        api.listSuppliers().then((list) => list.find((s) => s.id === id)),
        api.supplierSummary(id!),
        api.supplierPayments(id!),
        api.supplierPurchases(id!),
      ]);
      setSupplier(sup ?? null);
      setSummary(sum);
      setPayments(pays);
      setPurchases(purs);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Supplier failed to load');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  const addPayment = async () => {
    setError(null);
    const amt = Number(paidAmount);
    if (!amt || amt <= 0) { setError('Enter the amount'); return; }
    setBusy(true);
    try {
      await getDataApi().addSupplierPayment({
        supplierId: id!, amount: amt, mode, paidOn, note: note.trim() || undefined,
      });
      setPaidAmount('');
      setNote('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save payment');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="p-6"><Spinner label="Loading supplier…" /></div>;
  if (!supplier) return (
    <div className="p-4">
      <ErrorBanner message={error || 'Supplier not found'} />
      <Button onClick={() => nav('/suppliers')}>← Suppliers</Button>
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-24">
      <button onClick={() => nav('/suppliers')} className="text-sm font-semibold text-brand-700 mb-4">← Suppliers</button>
      <h1 className="text-xl font-extrabold mb-1"><Store size={18} className="inline" /> {supplier.name}</h1>
      <p className="text-sm text-slate-500">
        {supplier.shop_name || ''} {supplier.city ? `· ${supplier.city}` : ''} · <Phone size={14} className="inline" /> {supplier.mobile}
        {supplier.whatsapp ? ` · <Mail size={14} className="inline" /> ${supplier.whatsapp}` : ''}
      </p>
      {supplier.gstin && <p className="text-sm text-slate-500">GSTIN: {supplier.gstin}</p>}
      {supplier.notes && <p className="text-sm text-slate-500 mt-1"><NotebookText size={14} className="inline" /> {supplier.notes}</p>}

      {error && <ErrorBanner message={error} />}

      <Card className="mt-4">
        <div className="grid grid-cols-3 gap-2 text-center min-w-0">
          <div className="bg-slate-50 rounded p-3 min-w-0">
            <div className="text-xs text-slate-500 truncate">Purchased</div>
            <div className="font-bold tnum stat-amount">{money(summary?.total_bought ?? 0)}</div>
          </div>
          <div className="bg-slate-50 rounded p-3 min-w-0">
            <div className="text-xs text-slate-500 truncate">Paid</div>
            <div className="font-bold tnum stat-amount">{money(summary?.total_paid ?? 0)}</div>
          </div>
          <div className="bg-rose-50 rounded p-3 min-w-0">
            <div className="text-xs text-slate-500 truncate">Due</div>
            <div className="font-bold text-rose-700 tnum stat-amount">{money(summary?.balance_due ?? 0)}</div>
          </div>
        </div>
      </Card>

      <Card className="mt-4">
        <h2 className="font-bold text-sm mb-3">Add payment</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount ₹"><input type="number" min="0" step="0.01" className="input" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} /></Field>
          <Field label="Mode">
            <select className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option>Cash</option><option>UPI</option><option>Bank</option>
            </select>
          </Field>
          <Field label="Date"><input type="date" className="input" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></Field>
          <Field label="Note"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
        <Button size="sm" onClick={addPayment} disabled={busy}>＋ Add payment</Button>
      </Card>

      <Card className="mt-4">
        <h2 className="font-bold text-sm mb-2">Payments ({payments.length})</h2>
        {payments.length === 0 ? (
          <p className="text-sm text-slate-400">No payments</p>
        ) : (
          <div className="space-y-1">
            {payments.map((p) => (
              <div key={p.id} className="flex justify-between border-b border-slate-100 last:border-0 py-1.5 text-sm">
                <span className="font-semibold">{money(p.amount)} <span className="text-xs text-slate-400">· {p.mode}</span></span>
                <span className="text-xs text-slate-400">{fmtDate(p.paid_on)} {p.note ? `· ${p.note}` : ''}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="mt-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-bold text-sm">Purchases ({purchases.length})</h2>
          <Button size="sm" variant="secondary" onClick={() => nav('/purchases/new')}>＋ Naya purchase</Button>
        </div>
        {purchases.length === 0 ? (
          <EmptyState icon={<Receipt size={20} />} title="No purchases" />
        ) : (
          <div className="space-y-2">
            {purchases.map((p) => (
              <button
                key={p.id}
                onClick={() => nav(`/purchases/${p.id}`)}
                className="w-full text-left card p-3 active:scale-[0.99] transition flex justify-between items-center gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm">{p.purchase_no}</div>
                  <div className="text-xs text-slate-500">{fmtDate(p.purchased_on)} · Bill {p.bill_no || '-'}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-sm">{money(p.total)}</div>
                  <div className={`text-xs ${p.status === 'cancelled' ? 'text-slate-400' : 'text-rose-600'}`}>
                    {p.status === 'cancelled' ? 'Cancelled' : `Due ${money(p.total - p.paid_amount)}`}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
