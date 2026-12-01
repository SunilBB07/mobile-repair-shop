import { useEffect, useMemo, useState } from 'react';
import { useToast } from '../components/feedback';
import { useNavigate, useParams } from 'react-router-dom';
import type { Job, Item, BillLineInput } from '../lib/types';
import { getDataApi } from '../lib/data';
import { money } from '../lib/format';
import { Button, Card, Field, Badge, Spinner, ErrorBanner, EmptyState } from '../components/ui';
import { ClipboardList, Package, Plus, Wrench, X } from 'lucide-react';

interface LineRow {
  id: string;
  line_type: 'item' | 'labour' | 'other';
  item_id: string;
  description: string;
  qty: number;
  rate: number;
  hsn: string;
  warranty: number;
}

const newRow = (type: LineRow['line_type']): LineRow => ({
  id: crypto.randomUUID(),
  line_type: type,
  item_id: '',
  description: '',
  qty: 1,
  rate: 0,
  hsn: '',
  warranty: 0,
});

export function BillNewPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const nav = useNavigate();
  const [job, setJob] = useState<Job | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [rows, setRows] = useState<LineRow[]>([newRow('item')]);
  const [gstOn, setGstOn] = useState(false);
  const [discount, setDiscount] = useState('');
  const [roundOff, setRoundOff] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const [settings, setSettings] = useState<Record<string, string>>({});

  useEffect(() => {
    getDataApi().getSettings().then(setSettings).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!jobId) {
      setError('Job ID missing — go to the job first');
      return;
    }
    (async () => {
      try {
        const [j, its] = await Promise.all([
          getDataApi().getJob(jobId),
          getDataApi().listItems({ limit: 200 }),
        ]);
        setJob(j);
        setItems(its);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Job failed to load');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  const setRow = (rid: string, patch: Partial<LineRow>) => {
    setRows((prev) => prev.map((r) => (r.id === rid ? { ...r, ...patch } : r)));
  };

  const onItemPick = (rid: string, itemId: string) => {
    const item = items.find((i) => i.id === itemId);
    setRow(rid, {
      item_id: itemId,
      description: item ? item.name : '',
      rate: item ? item.sell_price : 0,
      hsn: '',
      warranty: item ? (job?.warranty_days ?? 0) : 0,
    });
  };

  const addRow = (type: LineRow['line_type']) => setRows((prev) => [...prev, newRow(type)]);
  const removeRow = (rid: string) => setRows((prev) => prev.filter((r) => r.id !== rid));

  const subtotal = useMemo(
    () => rows.reduce((a, r) => a + (r.qty || 0) * (r.rate || 0), 0),
    [rows],
  );
  const disc = Math.min(Number(discount) || 0, subtotal);
  const base = subtotal - disc;
  const gstRate = Number(settings.gst_rate || 18);
  const gst = gstOn ? Math.round((base * gstRate / 100) * 100) / 100 : 0;
  const total = Math.round((base + gst + (Number(roundOff) || 0)) * 100) / 100;
  const advance = job?.advance ?? 0;
  const balanceDue = Math.max(0, total - advance);

  const submit = async () => {
    setError(null);
    const lines: BillLineInput[] = rows.map((r, i) => ({
      line_no: i + 1,
      line_type: r.line_type,
      item_id: r.line_type === 'item' && r.item_id ? r.item_id : null,
      description: r.description || undefined,
      qty: r.qty || 1,
      rate: r.rate || 0,
      discount: 0,
      hsn_sac: r.hsn || null,
      warranty_days: r.warranty || 0,
    }));
    if (lines.length === 0) { setError('Add at least one line'); return; }
    setBusy(true);
    try {
      const inv = await getDataApi().createJobInvoice(jobId!, {
        lines,
        discount: disc,
        round_off: Number(roundOff) || 0,
        gst_enabled: gstOn,
      });
      toast(`Bill ${inv.invoice_no} created`, 'success');
      nav(`/bills/${inv.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create bill');
    } finally {
      setBusy(false);
    }
  };

  if (!job) {
    return (
      <div className="p-4">
        <Spinner label="Loading job…" />
        {error && <ErrorBanner message={error} />}
      </div>
    );
  }

  return (
    <div className="p-4 max-w-2xl mx-auto pb-40">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h1 className="text-lg font-extrabold">Job bill — {job.job_no}</h1>
          <div className="text-xs text-slate-500">{job.customer_name} · {job.customer_mobile || '-'}</div>
        </div>
        <Badge status={job.status}>{job.status}</Badge>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Lines builder */}
      <Card className="no-print">
        <div className="flex justify-between mb-3">
          <h2 className="font-bold text-sm">Bill lines</h2>
          <div className="flex gap-1">
            <Button size="sm" variant="secondary" onClick={() => addRow('item')}><Package size={14} /> Item</Button>
            <Button size="sm" variant="secondary" onClick={() => addRow('labour')}><Wrench size={14} /> Labour</Button>
            <Button size="sm" variant="secondary" onClick={() => addRow('other')}><Plus size={14} /> Other</Button>
          </div>
        </div>

        {rows.map((r) => (
          <div key={r.id} className="border border-slate-200 rounded-lg p-3 mb-3 bg-slate-50">
            <div className="flex gap-2">
              <select
                className="input !w-28 !py-1 text-sm"
                value={r.line_type}
                onChange={(e) => {
                  const t = e.target.value as LineRow['line_type'];
                  setRow(r.id, { line_type: t, item_id: '', description: '', rate: 0 });
                }}
              >
                <option value="item">Item</option>
                <option value="labour">Labour</option>
                <option value="other">Other</option>
              </select>
              {r.line_type === 'item' ? (
                <select className="input flex-1 text-sm" value={r.item_id} onChange={(e) => onItemPick(r.id, e.target.value)}>
                  <option value="">Select an item…</option>
                  {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({money(i.sell_price)})</option>)}
                </select>
              ) : (
                <input
                  className="input flex-1 text-sm"
                  placeholder={r.line_type === 'labour' ? 'Labour ka kaam (description)' : 'Description'}
                  value={r.description}
                  onChange={(e) => setRow(r.id, { description: e.target.value })}
                />
              )}
              <Button size="sm" variant="danger" onClick={() => removeRow(r.id)}><X size={18} className="inline" /></Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 min-w-0">
              <div>
                <label className="text-[10px] text-slate-500">Qty</label>
                <input type="number" inputMode="decimal" className="input !py-1 text-sm" value={r.qty}
                  onChange={(e) => setRow(r.id, { qty: Number(e.target.value) })} />
              </div>
              <div>
                <label className="text-[10px] text-slate-500">Rate ₹</label>
                <input type="number" inputMode="decimal" className="input !py-1 text-sm" value={r.rate}
                  onChange={(e) => setRow(r.id, { rate: Number(e.target.value) })} />
              </div>
              <div>
                <label className="text-[10px] text-slate-500">HSN/SAC</label>
                <input className="input !py-1 text-sm" value={r.hsn}
                  onChange={(e) => setRow(r.id, { hsn: e.target.value })} placeholder="optional" />
              </div>
              <div>
                <label className="text-[10px] text-slate-500">Warranty (days)</label>
                <input type="number" inputMode="decimal" className="input !py-1 text-sm" value={r.warranty}
                  onChange={(e) => setRow(r.id, { warranty: Number(e.target.value) })} />
              </div>
            </div>
          </div>
        ))}
        {rows.length === 0 && <EmptyState icon={<ClipboardList size={20} />} title="No lines — add an item or labour" />}
      </Card>

      <Card className="mt-3 no-print">
        <div className="flex items-center justify-between mb-2">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={gstOn} onChange={(e) => setGstOn(e.target.checked)} /> Enable GST
          </label>
          <Badge status="final">Total: {money(total)}</Badge>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Discount ₹" hint={`Staff limit: ${settings.staff_discount_limit || '0'}`}>
            <input type="number" inputMode="decimal" className="input" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
          </Field>
          <Field label="Round off ₹" hint="Chutki adjust (+/-)">
            <input type="number" inputMode="decimal" className="input" value={roundOff} onChange={(e) => setRoundOff(e.target.value)} placeholder="0" />
          </Field>
        </div>
        <div className="text-sm space-y-0.5">
          <div className="flex justify-between"><span>Subtotal</span><span>{money(subtotal)}</span></div>
          {disc > 0 && <div className="flex justify-between"><span>Discount</span><span>- {money(disc)}</span></div>}
          {gstOn && <div className="flex justify-between"><span>GST {gstRate}%</span><span>{money(gst)}</span></div>}
          {Number(roundOff) > 0 && <div className="flex justify-between"><span>Round off</span><span>{money(Number(roundOff))}</span></div>}
          <div className="flex justify-between font-bold"><span>Total</span><span>{money(total)}</span></div>
          <div className="flex justify-between text-slate-500"><span>Advance</span><span>{money(advance)}</span></div>
          <div className="flex justify-between font-bold text-rose-700"><span>Bakaya (due)</span><span>{money(balanceDue)}</span></div>
        </div>
        <p className="text-[10px] text-slate-400 mt-2">
          Stock reduces automatically (used_in_job). the same job's final bill can be created.
        </p>
      </Card>

      <div className="fixed left-0 right-0 bg-white border-t border-slate-200 p-3 flex gap-2 max-w-2xl mx-auto z-30 no-print" style={{ bottom: 'calc(56px + env(safe-area-inset-bottom))' }}>
        <Button className="flex-1" disabled={busy} onClick={submit}>
          {busy ? 'Creating bill…' : 'Save bill'}
        </Button>
      </div>
    </div>
  );
}
