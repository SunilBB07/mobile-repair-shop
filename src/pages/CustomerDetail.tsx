import { useShop } from '../lib/shop';
import { useEffect, useState } from 'react';
import { AlertTriangle, Banknote, Clock, MapPin, MessageCircle, NotebookText, Package, Phone, Receipt, Shuffle, Wallet } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Customer, CustomerDetail } from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { money, fmtDate } from '../lib/format';
import { Button, Card, ErrorBanner, Skeleton, Field, Modal } from '../components/ui';

export function CustomerDetailPage() {
  const shop = useShop();
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const navigate = useNavigate();
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showMerge, setShowMerge] = useState(false);
  const [showCollect, setShowCollect] = useState(false);

  const load = async () => {
    if (!id) return;
    setError(null);
    try {
      setDetail(await getDataApi().getCustomerDetail(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Customer detail failed to load');
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  if (error && !detail) return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24"><ErrorBanner message={error} /></div>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <div className="flex items-center justify-between mb-4">
        <button className="text-sm text-slate-500" onClick={() => navigate('/customers')}>← Customers</button>
        <div className="flex gap-2">
          {isOwner && <Button size="sm" variant="secondary" onClick={() => setShowMerge(true)}><Shuffle size={14} className="inline" /> Duplicate merge</Button>}
          <Button size="sm" onClick={() => setShowCollect(true)} disabled={!detail || detail.due <= 0}><Wallet size={16} className="inline" /> Collect due</Button>
        </div>
      </div>

      {!detail ? (
        <Skeleton className="h-40" />
      ) : (
        <>
          {detail.customer.tag === 'Blacklist' && (
            <div className="rounded-lg bg-rose-50 border border-rose-300 text-rose-700 text-sm p-3 mb-4 font-semibold">
              <AlertTriangle size={16} className="inline" /> This customer is blacklisted. Accepting a job today is not allowed.
            </div>
          )}

          <Card className="mb-4">
            <div className="flex justify-between items-start gap-2">
              <div>
                <h1 className="text-xl font-extrabold flex items-center gap-2">
                  {detail.customer.name}
                  {detail.customer.tag && <span className={`badge badge-${detail.customer.tag === 'VIP' ? 'ready' : detail.customer.tag === 'Blacklist' ? 'not_repairable' : detail.customer.tag === 'Dealer' ? 'waiting_approval' : 'delivered'}`}>{detail.customer.tag}</span>}
                </h1>
                <p className="text-sm text-slate-500 mt-1"><Phone size={14} className="inline" /> {detail.customer.mobile}{detail.customer.alt_mobile ? ` · ${detail.customer.alt_mobile}` : ''}</p>
                {detail.customer.area && <p className="text-xs text-slate-400"><MapPin size={14} className="inline" /> {detail.customer.area}</p>}
                {detail.customer.notes && <p className="text-xs text-slate-500 mt-1 whitespace-pre-wrap"><NotebookText size={14} className="inline" /> {detail.customer.notes}</p>}
              </div>
              <div className="text-right shrink-0">
                {detail.due > 0 ? <p className="font-bold text-rose-600">Due {money(detail.due)}</p> : <p className="text-xs text-emerald-600">No due</p>}
                {(Number(detail.job_advance || 0) > 0 || Number(detail.job_pending || 0) > 0) && (
                  <p className="text-xs text-brand-700 font-semibold mt-1">
                    {Number(detail.job_advance || 0) > 0 && `Job advance ${money(detail.job_advance)}`}
                    {Number(detail.job_advance || 0) > 0 && Number(detail.job_pending || 0) > 0 ? ' · ' : ''}
                    {Number(detail.job_pending || 0) > 0 && `Job pending ${money(detail.job_pending)}`}
                  </p>
                )}
                <p className="text-xs text-slate-400 mt-1">{money(detail.total_spent)} total spent · {detail.customer.visit_count ?? detail.jobs.length} visits</p>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button size="sm" className="flex-1" onClick={() => navigate(`/new-job?customer=${detail.customer.id}`)}>＋ Naya job</Button>
              <Button size="sm" variant="secondary" onClick={() => window.open(waLink(detail, shop.shop_name), '_blank')}><MessageCircle size={14} className="inline" /> WhatsApp</Button>
            </div>
          </Card>

          <div className="grid grid-cols-3 gap-3 mb-4 min-w-0">
            <Stat label="Jobs" value={String(detail.jobs.length)} />
            <Stat label="Bills" value={String(detail.bills.length)} />
            <Stat label="Returns" value={String(detail.returns.length)} />
          </div>

          <Card className="mb-4">
            <h2 className="font-bold text-sm mb-2"><Package size={18} className="inline" /> Devices</h2>
            {detail.devices.length === 0 ? <p className="text-sm text-slate-400">No device records</p> : (
              <div className="space-y-1 text-sm">
                {detail.devices.map((d: { brand: string; model: string; device_type?: string; imei1: string; imei2: string }, i) => (
                  <div key={i} className="flex justify-between border-b border-slate-100 py-1">
                    <span>{d.brand || '-'} {d.model || ''} <span className="text-slate-400">· {d.device_type || '-'}</span></span>
                    <span className="text-xs text-slate-500">IMEI: {d.imei1 || '-'}{d.imei2 ? ' / ' + d.imei2 : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="mb-4">
            <h2 className="font-bold text-sm mb-2"><Receipt size={16} className="inline" /> Bills</h2>
            {detail.bills.length === 0 ? <p className="text-sm text-slate-400">No bills</p> : (
              <div className="space-y-2 text-sm">
                {detail.bills.slice(0, 20).map((inv: { id: string; invoice_no: string; total: number; balance_due: number }) => (
                  <div key={inv.id} className="flex justify-between border-b border-slate-100 py-1">
                    <Link to={`/bills/${inv.id}`} className="text-brand-700 font-semibold">{inv.invoice_no}</Link>
                    <span className={inv.balance_due > 0 ? 'text-rose-600 font-semibold' : 'text-slate-500'}>
                      {money(inv.total)} {inv.balance_due > 0 ? `· due ${money(inv.balance_due)}` : '· paid'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="mb-4">
            <h2 className="font-bold text-sm mb-2"><Clock size={18} className="inline" /> Jobs</h2>
            {detail.jobs.length === 0 ? <p className="text-sm text-slate-400">No jobs</p> : (
              <div className="space-y-2 text-sm">
                {detail.jobs.map((j: import('../lib/types').Job) => (
                  <Link key={j.id} to={`/jobs/${j.id}`} className="block border-b border-slate-100 py-1">
                    <div className="flex justify-between">
                      <span className="font-semibold text-brand-700">{j.job_no}</span>
                      <span className="text-xs text-slate-500">{j.status}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{j.brand || ''} {j.model} · {j.problems}</p>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card className="mb-4">
            <h2 className="font-bold text-sm mb-2"><Banknote size={16} className="inline" /> Payments</h2>
            {detail.payments.length === 0 ? <p className="text-sm text-slate-400">No payments</p> : (
              <div className="space-y-1 text-sm">
                {detail.payments.slice(0, 20).map((p: import('../lib/types').Payment) => (
                  <div key={p.id} className="flex justify-between border-b border-slate-100 py-1">
                    <span>{p.mode} · {fmtDate(p.created_at)}</span>
                    <span className="font-semibold">{money(p.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {error && <div className="mt-4"><ErrorBanner message={error} /></div>}

      {showCollect && detail && <CollectDueModal invoices={detail.bills.filter((i) => i.balance_due > 0)} onCancel={() => setShowCollect(false)} onDone={load} />}
      {showMerge && detail && <MergeModal keepId={detail.customer.id} onCancel={() => setShowMerge(false)} onDone={load} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="text-center py-3 min-w-0">
      <p className="text-2xl font-extrabold tnum stat-amount break-words">{value}</p>
      <p className="text-xs text-slate-500 truncate">{label}</p>
    </Card>
  );
}

function waLink(detail: CustomerDetail, shopName: string): string {
  const msg = `Hello ${detail.customer.name}! Your repair details:\n• Jobs: ${detail.jobs.length}\n• Total spent: ${money(detail.total_spent)}\n• Pending due: ${money(detail.due)}\nVisit the shop or contact us to know your device status. - ${shopName}`;
  return `https://wa.me/${detail.customer.mobile.slice(-10)}?text=${encodeURIComponent(msg)}`;
}

function CollectDueModal({ invoices, onCancel, onDone }: { invoices: { id: string; invoice_no: string; balance_due: number }[]; onCancel: () => void; onDone: () => void }) {
  const [invoiceId, setInvoiceId] = useState(invoices[0]?.id ?? '');
  const [amount, setAmount] = useState(invoices[0] ? String(invoices[0].balance_due) : '');
  const [mode, setMode] = useState<'cash' | 'upi' | 'card' | 'bank'>('cash');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    const amt = Number(amount);
    if (!invoiceId) { setError('Bill chunein'); return; }
    if (!amt || amt <= 0) { setError('Enter the amount'); return; }
    setBusy(true);
    try {
      await getDataApi().recordPayment(invoiceId, { mode, amount: amt });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not record payment');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={<><Wallet size={14} /> Due collection</>} onClose={onCancel}>
      <ErrorBanner message={error || ''} />
      <Field label="Bill">
        <select className="input" value={invoiceId} onChange={(e) => { setInvoiceId(e.target.value); const inv = invoices.find((x) => x.id === e.target.value); setAmount(inv ? String(inv.balance_due) : ''); }}>
          {invoices.map((inv) => <option key={inv.id} value={inv.id}>{inv.invoice_no} — due {money(inv.balance_due)}</option>)}
        </select>
      </Field>
      <Field label="Collected amount"><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Mode">
        <select className="input" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
          <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option>
        </select>
      </Field>
      <div className="flex gap-2 mt-4">
        <Button onClick={submit} disabled={busy} className="flex-1">{busy ? 'Saving…' : 'Record payment'}</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </Modal>
  );
}

function MergeModal({ keepId, onCancel, onDone }: { keepId: string; onCancel: () => void; onDone: () => void }) {
  const [search, setSearch] = useState('');
  const [mergeId, setMergeId] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState<Customer[]>([]);

  useEffect(() => {
    if (search.trim().length < 2) { setCandidates([]); return; }
    getDataApi().listCustomersFull({ q: search.trim(), sort: 'recent' }).then(setCandidates).catch(() => setCandidates([]));
  }, [search]);

  const merge = async () => {
    setError(null);
    if (!mergeId) { setError('Duplicate customer chunein'); return; }
    setBusy(true);
    try {
      await getDataApi().mergeCustomers(keepId, mergeId, reason.trim() || undefined);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Merge failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={<><Shuffle size={14} /> Merge Duplicate Customers</>} onClose={onCancel}>
      <p className="text-sm text-slate-500 mb-3">The records that remain belong to <b>{keepId.slice(0, 8)}</b>. The duplicate's jobs, bills and payments will move into it.</p>
      <ErrorBanner message={error || ''} />
      <Field label="Duplicate customer khojein (name / mobile)">
        <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." />
      </Field>
      {candidates.length > 0 && (
        <div className="mt-2 space-y-1 max-h-40 overflow-auto">
          {candidates.map((c) => (
            <button
              key={c.id}
              onClick={() => setMergeId(c.id)}
              className={`w-full text-left rounded p-2 text-sm border ${mergeId === c.id ? 'border-brand-400 bg-brand-50 font-semibold' : 'border-slate-200'}`}
            >
              {c.name} · {c.mobile}
            </button>
          ))}
        </div>
      )}
      <Field label="Reason (optional)"><input className="input mt-2" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Duplicate tha, mila diya" /></Field>
      <div className="flex gap-2 mt-4">
        <Button onClick={merge} disabled={busy} className="flex-1">{busy ? 'Merging…' : 'Merge'}</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </Modal>
  );
}
