import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Item, ItemStaff, PurchaseItemInput, Supplier, SupplierSummary } from '../lib/types';
import { Button, Field, ErrorBanner, EmptyState } from './ui';
import { BarcodeScanner } from './BarcodeScanner';
import { getDataApi } from '../lib/data';
import { istToday } from '../lib/format';

export interface PurchaseFormValues {
  supplierId: string;
  billNo: string;
  purchasedOn: string;
  extraCharges: string;
  discount: string;
  paidAmount: string;
  billPhotoPath: string | null;
  lines: { item_id: string; item_name: string; qty: string; buy_price: string; sell_price_updated: string; found: boolean }[];
}

const EMPTY: PurchaseFormValues = {
  supplierId: '',
  billNo: '',
  purchasedOn: istToday(),
  extraCharges: '0',
  discount: '0',
  paidAmount: '0',
  billPhotoPath: null,
  lines: [],
};

export function PurchaseForm({
  suppliers, onSaved, onCancel,
}: {
  suppliers: Supplier[];
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const [v, setV] = useState<PurchaseFormValues>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [searchRes, setSearchRes] = useState<(Item | ItemStaff)[]>([]);
  const [searching, setSearching] = useState(false);

  const set = <K extends keyof PurchaseFormValues>(k: K, val: PurchaseFormValues[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  const lineTotal = useMemo(() => {
    let t = 0;
    for (const l of v.lines) {
      const q = Number(l.qty) || 0;
      const p = Number(l.buy_price) || 0;
      t += q * p;
    }
    return t;
  }, [v.lines]);

  const total = Math.max(0, lineTotal + (Number(v.extraCharges) || 0) - (Number(v.discount) || 0));

  const runSearch = async (q: string) => {
    setSearch(q);
    if (!q.trim()) { setSearchRes([]); return; }
    setSearching(true);
    try {
      const api = getDataApi();
      const [owner, staff] = await Promise.all([
        api.listItems({ q, limit: 10 }).catch(() => [] as Item[]),
        api.listItemsStaff({ q, limit: 10 }).catch(() => [] as ItemStaff[]),
      ]);
      const merged = [...owner, ...staff.map((s) => s as unknown as Item)];
      const seen = new Set<string>();
      setSearchRes(merged.filter((i) => {
        if (seen.has(i.id)) return false;
        seen.add(i.id);
        return true;
      }));
    } catch {
      setSearchRes([]);
    } finally {
      setSearching(false);
    }
  };

  const addLine = (item: Item | ItemStaff) => {
    setV((prev) => ({
      ...prev,
      lines: [...prev.lines, {
        item_id: item.id,
        item_name: item.name,
        qty: '1',
        buy_price: 'buy_price' in item ? String(item.buy_price) : '',
        sell_price_updated: '',
        found: false,
      }],
    }));
    setSearch('');
    setSearchRes([]);
  };

  const updateLine = (idx: number, patch: Partial<PurchaseFormValues['lines'][number]>) => {
    setV((prev) => ({
      ...prev,
      lines: prev.lines.map((l, i) => (i === idx ? { ...l, ...patch } : l)),
    }));
  };

  const removeLine = (idx: number) => {
    setV((prev) => ({ ...prev, lines: prev.lines.filter((_, i) => i !== idx) }));
  };

  const submit = async () => {
    setError(null);
    if (!v.supplierId) { setError('Select a supplier'); return; }
    if (v.lines.length === 0) { setError('Add an item'); return; }
    for (const l of v.lines) {
      if (!l.item_id) { setError('Select an item'); return; }
      if (Number(l.qty) <= 0) { setError('Quantity cannot be less than 0'); return; }
      if (!l.buy_price) { setError(`Enter the buy price for ${l.item_name}`); return; }
    }
    setBusy(true);
    try {
      const items: PurchaseItemInput[] = v.lines.map((l) => ({
        item_id: l.item_id,
        qty: Number(l.qty),
        buy_price: Number(l.buy_price),
        sell_price_updated: l.sell_price_updated ? Number(l.sell_price_updated) : null,
      }));
      await getDataApi().createPurchase({
        supplierId: v.supplierId,
        billNo: v.billNo.trim(),
        purchasedOn: v.purchasedOn,
        extraCharges: Number(v.extraCharges) || 0,
        discount: Number(v.discount) || 0,
        paidAmount: Number(v.paidAmount) || 0,
        billPhotoPath: v.billPhotoPath,
        items,
      });
      onSaved?.();
      onCancel?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save purchase');
    } finally {
      setBusy(false);
    }
  };

  const uploadBillPhoto = async (files: FileList | null) => {
    if (!files || !files.length) return;
    try {
      const dataUrl = await import('../lib/supabase').then(({ compressImage }) => compressImage(files[0]));
      const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const path = await getDataApi().uploadBillPhoto('new', dataUrl, name);
      setV((prev) => ({ ...prev, billPhotoPath: path }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bill photo upload failed');
    }
  };

  return (
    <div className="pb-40">
      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Supplier *">
          <select className="input" value={v.supplierId} onChange={(e) => set('supplierId', e.target.value)}>
            <option value="">— select —</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {suppliers.length === 0 && <p className="text-xs text-rose-600 mt-1">Add a supplier first</p>}
        </Field>
        <Field label="Bill no">
          <input className="input" value={v.billNo} onChange={(e) => set('billNo', e.target.value)} />
        </Field>
      </div>

      <Field label="Purchase date">
        <input type="date" className="input" value={v.purchasedOn} onChange={(e) => set('purchasedOn', e.target.value)} />
      </Field>

      <div className="card p-4 mb-4 bg-slate-50">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold">Add items</h3>
          <BarcodeScanner label="Barcode scan" onResult={(code) => runSearch(code)} />
        </div>
        <div className="flex gap-2 mb-2">
          <input
            className="input"
            placeholder="Search by item name, model or barcode…"
            value={search}
            onChange={(e) => runSearch(e.target.value)}
          />
        </div>
        {searching ? (
          <p className="text-sm text-slate-500 py-2">Searching…</p>
        ) : searchRes.length === 0 ? (
          search.trim() && <EmptyState icon={<Search size={20} />} title="Item not found" sub="Check the name/model/barcode" />
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {searchRes.map((i) => (
              <button
                key={i.id}
                onClick={() => addLine(i)}
                className="w-full text-left card p-3 active:scale-[0.99] transition"
              >
                <div className="font-bold text-sm">{i.name}</div>
                <div className="text-xs text-slate-500">
                  {i.item_code} · {i.category || 'no category'} · stock: {i.stock_qty}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {v.lines.length === 0 ? (
        <p className="text-center text-sm text-slate-400 py-6">No items — search or scan above</p>
      ) : (
        <div className="space-y-3 mb-4">
          {v.lines.map((l, idx) => (
            <div key={idx} className="card p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-sm">{l.item_name || 'Item'}</p>
                </div>
                <button onClick={() => removeLine(idx)} className="text-rose-600 font-bold text-sm"><X size={18} className="inline" /></button>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-2">
                <input type="number" inputMode="decimal" min="1" className="input" placeholder="Qty" value={l.qty}
                  onChange={(e) => updateLine(idx, { qty: e.target.value })} />
                <input type="number" inputMode="decimal" min="0" step="0.01" className="input" placeholder="Buy ₹" value={l.buy_price}
                  onChange={(e) => updateLine(idx, { buy_price: e.target.value, found: true })} />
                <input type="number" inputMode="decimal" min="0" step="0.01" className="input" placeholder="Sell ₹" value={l.sell_price_updated}
                  onChange={(e) => updateLine(idx, { sell_price_updated: e.target.value })} />
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Line: ₹{((Number(l.qty) || 0) * (Number(l.buy_price) || 0)).toFixed(2)}
                {l.sell_price_updated ? ' · sell price update hoga' : ''}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Extra charges ₹">
          <input type="number" inputMode="decimal" min="0" step="0.01" className="input" value={v.extraCharges} onChange={(e) => set('extraCharges', e.target.value)} />
        </Field>
        <Field label="Discount ₹">
          <input type="number" inputMode="decimal" min="0" step="0.01" className="input" value={v.discount} onChange={(e) => set('discount', e.target.value)} />
        </Field>
      </div>

      <div className="card p-4 mb-4">
        <div className="flex justify-between py-1"><span className="text-sm text-slate-500">Items total</span><span className="font-bold">₹{lineTotal.toFixed(2)}</span></div>
        <div className="flex justify-between py-1"><span className="text-sm text-slate-500">Total</span><span className="font-extrabold text-lg">₹{total.toFixed(2)}</span></div>
        <div className="flex justify-between py-1"><span className="text-sm text-slate-500">Paid abhi</span><span className="font-bold">₹{(Number(v.paidAmount) || 0).toFixed(2)}</span></div>
        <div className="flex justify-between py-1 border-t border-slate-200 mt-1 pt-1">
          <span className="text-sm font-semibold text-rose-600">Due (bakaya)</span>
          <span className="font-extrabold text-rose-600">₹{Math.max(0, total - (Number(v.paidAmount) || 0)).toFixed(2)}</span>
        </div>
      </div>

      <Field label="Bill photo" hint="The bill photo is stored in private storage">
        <label className="block">
          <input type="file" accept="image/*" capture="environment" onChange={(e) => uploadBillPhoto(e.target.files)} />
        </label>
      </Field>

      <div className="fixed left-0 right-0 bg-white border-t border-slate-200 p-3 flex gap-2 z-30 no-print" style={{ bottom: 'calc(56px + env(safe-area-inset-bottom))' }}>
        <Button onClick={submit} disabled={busy} className="flex-1">
          {busy ? 'Saving…' : 'Save purchase'}
        </Button>
        {onCancel && <Button variant="secondary" onClick={onCancel}>Cancel</Button>}
      </div>
    </div>
  );
}

export function SupplierPickerSummary({ summary }: { summary: SupplierSummary | null }) {
  if (!summary) return null;
  return (
    <div className="grid grid-cols-3 gap-2 text-center">
      <div className="card p-2">
        <p className="text-xs text-slate-500">Bought</p>
        <p className="font-bold">₹{Number(summary.total_bought).toFixed(0)}</p>
      </div>
      <div className="card p-2">
        <p className="text-xs text-slate-500">Paid</p>
        <p className="font-bold">₹{Number(summary.total_paid).toFixed(0)}</p>
      </div>
      <div className="card p-2">
        <p className="text-xs text-slate-500">Due</p>
        <p className="font-bold text-rose-600">₹{Number(summary.balance_due).toFixed(0)}</p>
      </div>
    </div>
  );
}
