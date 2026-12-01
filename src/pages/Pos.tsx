import { useShop } from '../lib/shop';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../components/feedback';
import { useNavigate } from 'react-router-dom';
import type { Item, BillLineInput } from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { money } from '../lib/format';
import { Button, Card, Field, Badge, ErrorBanner, EmptyState, Modal } from '../components/ui';
import { AlertTriangle, Camera, MessageCircle, Minus, Package, Plus, ShoppingCart } from 'lucide-react';
import { getSender } from '../lib/whatsapp';

interface CartItem {
  item: Item;
  qty: number;
  rate: number;
}

export function PosPage() {
  const shop = useShop();
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const nav = useNavigate();
  const [items, setItems] = useState<Item[]>([]);
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [gstOn, setGstOn] = useState(false);
  const [discount, setDiscount] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const loadItems = async (query: string) => {
    try {
      const data = await getDataApi().listItems({ q: query || undefined, limit: 50 });
      setItems(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load items');
    }
  };

  useEffect(() => { loadItems(''); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => { const t = setTimeout(() => loadItems(q), 250); return () => clearTimeout(t); /* eslint-disable-next-line */ }, [q]);

  const filtered = useMemo(() => {
    if (!q.trim()) return items.slice(0, 30);
    return items.filter((i) =>
      i.name.toLowerCase().includes(q.toLowerCase()) ||
      i.item_code.toLowerCase().includes(q.toLowerCase()) ||
      (i.barcode || '').includes(q));
  }, [items, q]);

  const addToCart = (item: Item) => {
    setCart((prev) => {
      const found = prev.find((c) => c.item.id === item.id);
      if (found) {
        return prev.map((c) => (c.item.id === item.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { item, qty: 1, rate: item.sell_price }];
    });
  };

  const changeQty = (id: string, delta: number) => {
    setCart((prev) => prev.flatMap((c) => {
      if (c.item.id !== id) return [c];
      const nq = c.qty + delta;
      if (nq <= 0) return [];
      return [{ ...c, qty: nq }];
    }));
  };

  const setRate = (id: string, rate: number) => {
    if (!isOwner && !settingsStaffRateEdit) return;
    setCart((prev) => prev.map((c) => (c.item.id === id ? { ...c, rate } : c)));
  };

  const [settingsStaffRateEdit, setSettingsStaffRateEdit] = useState(false);
  useEffect(() => {
    getDataApi().getSettings().then((s) => setSettingsStaffRateEdit(s.staff_rate_edit === 'true')).catch(() => {});
  }, []);

  const subtotal = cart.reduce((a, c) => a + c.qty * c.rate, 0);
  const disc = Math.min(Number(discount) || 0, subtotal);
  const base = subtotal - disc;
  const gstRate = 18;
  const gst = gstOn ? Math.round(base * gstRate / 100 * 100) / 100 : 0;
  const total = Math.round((base + gst) * 100) / 100;

  const bill = async () => {
    if (cart.length === 0) { setError('Cart is empty'); return; }
    setBusy(true);
    setError(null);
    try {
      const lines: BillLineInput[] = cart.map((c) => ({
        line_type: 'item',
        item_id: c.item.id,
        qty: c.qty,
        rate: c.rate,
        discount: 0,
      }));
      const inv = await getDataApi().createCounterSale({
        lines,
        customerName: customerName.trim(),
        customerMobile: customerMobile.trim() || undefined,
        discount: disc,
        round_off: 0,
        gst_enabled: gstOn,
      });
      setCart([]);
      setDiscount('');
      toast('Bill created', 'success');
      nav(`/bills/${inv.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sale failed');
    } finally {
      setBusy(false);
    }
  };

  const sendWa = async () => {
    const msg = [
      `*${shop.shop_name} - Sale receipt*`,
      ...cart.map((c) => `${c.qty} × ${c.item.name} — ${money(c.qty * c.rate)}`),
      `Total: ${money(total)}`,
    ].join('\n');
    try { await getSender().send(customerMobile || '9XXXXXXXXX', msg); } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open WhatsApp');
    }
  };

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <div className="flex items-center justify-end gap-2 mb-3">
          <Button size="sm" variant="secondary" onClick={() => setScanOpen(true)}><Camera size={14} /> Scan</Button>
          <Button size="sm" variant="secondary" onClick={sendWa} disabled={cart.length === 0}><MessageCircle size={14} /> WA</Button>
      </div>

      {error && <ErrorBanner message={error} />}

      <Card className="no-print">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by item name / code / barcode…" />
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 no-print min-w-0">
        {filtered.length === 0 ? <div className="col-span-2 sm:col-span-3"><EmptyState icon={<Package size={20} />} title="No items found" sub="Create an item first" /></div> :
          filtered.map((item) => (
            <button
              key={item.id}
              onClick={() => addToCart(item)}
              className="card p-4 text-left active:scale-95 transition min-h-[96px] flex flex-col justify-between"
            >
              <div className="font-bold text-sm leading-tight">{item.name}</div>
              <div className="text-[10px] text-slate-400 truncate">{item.item_code} · {item.type}</div>
              <div className="font-extrabold text-brand-700 stat-amount">{money(item.sell_price)}</div>
            </button>
          ))}
      </div>

      <div className="mt-4 pb-40 no-print" />

      {/* Cart — bottom drawer, hamesha visible */}
      <div className="fixed left-0 right-0 z-30 no-print" style={{ bottom: 'calc(56px + env(safe-area-inset-bottom))' }}>
        <div className="bg-white border border-slate-200 shadow-lg max-w-2xl mx-auto">
          {/* drawer header — hamesha visible */}
          <button
            onClick={() => cart.length > 0 && setCartOpen((o) => !o)}
            className="w-full flex items-center justify-between px-4 py-3 bg-slate-800 text-white"
            disabled={cart.length === 0}
          >
            <span className="font-bold text-sm">
              {cart.length === 0 ? 'Cart is empty' : (
                <><ShoppingCart size={16} className="inline mr-1" /> Cart · {cart.length} item</>
              )}
            </span>
            <span className="flex items-center gap-3">
              <span className="font-extrabold">{money(total)}</span>
              <span className="text-white/70 text-lg">{cartOpen ? '▾' : '▴'}</span>
            </span>
          </button>

          {cartOpen && cart.length > 0 && (
            <div className="bg-white max-h-[55vh] overflow-y-auto">
              <div className="flex gap-2 p-3 border-b border-slate-100">
                <input className="input" placeholder="Customer naam (optional)" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                <input className="input" placeholder="Mobile (optional)" value={customerMobile} onChange={(e) => setCustomerMobile(e.target.value)} />
              </div>

              <div className="px-3 py-2 space-y-2">
                {cart.map((c) => (
                  <div key={c.item.id} className="flex items-center gap-2 border-b border-slate-100 last:border-0 py-2">
                    <div className="flex items-center gap-1">
                      <button className="btn-secondary btn-sm !px-2 !py-1" onClick={() => changeQty(c.item.id, -1)}><Minus size={14} /></button>
                      <span className="w-8 text-center text-sm font-bold">{c.qty}</span>
                      <button className="btn-secondary btn-sm !px-2 !py-1" onClick={() => changeQty(c.item.id, 1)}><Plus size={14} /></button>
                    </div>
                    <div className="flex-1 text-sm truncate">{c.item.name}</div>
                    <input
                      type="number" inputMode="decimal"
                      className="input !w-24 !px-2 !py-1 text-sm"
                      value={c.rate}
                      disabled={!isOwner && !settingsStaffRateEdit}
                      onChange={(e) => setRate(c.item.id, Number(e.target.value))}
                      title={(!isOwner && !settingsStaffRateEdit) ? 'Only the owner can change the rate' : ''}
                    />
                    <div className="w-20 text-right text-sm font-semibold tnum shrink-0">{money(c.qty * c.rate)}</div>
                  </div>
                ))}
              </div>

              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input type="checkbox" checked={gstOn} onChange={(e) => setGstOn(e.target.checked)} /> GST 18%
                  </label>
                  <Badge status="final">Total: {money(total)}</Badge>
                </div>
                <Field label="Discount" hint={isOwner ? (discount !== '' ? 'Discount above the owner limit is allowed' : undefined) : (discount !== '' ? 'The staff limit is fixed in Settings' : undefined)}>
                  <input type="number" inputMode="decimal" className="input" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
                </Field>
                <div className="text-sm space-y-0.5">
                  <div className="flex justify-between"><span>Subtotal</span><span>{money(subtotal)}</span></div>
                  {disc > 0 && <div className="flex justify-between"><span>Discount</span><span>- {money(disc)}</span></div>}
                  {gstOn && <div className="flex justify-between"><span>GST 18%</span><span>{money(gst)}</span></div>}
                </div>
                <Button className="w-full" disabled={busy || cart.length === 0} onClick={bill}>
                  {busy ? 'Creating…' : `Make Bill — ${money(total)}`}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {scanOpen && (
        <BarcodeScanModal
          onClose={() => setScanOpen(false)}
          onResult={(code) => {
            setQ(code);
            const item = items.find((i) => (i.barcode || '') === code);
            if (item) {
              addToCart(item);
            } else {
              setError(`Barcode ${code} did not match an item - enter it in the search box`);
            }
          }}
        />
      )}
    </div>
  );
}

/** Simple barcode scan modal — for any barcode (no IMEI validation) */
function BarcodeScanModal({ onClose, onResult }: { onClose: () => void; onResult: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlRef = useRef<{ stop: () => void } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const start = async () => {
    setScanError(null);
    setScanning(true);
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const reader = new BrowserMultiFormatReader();
      const control = await reader.decodeFromVideoDevice(undefined, videoRef.current!, (result) => {
        if (result) {
          const code = result.getText().trim();
          controlRef.current?.stop();
          setScanning(false);
          onResult(code);
          onClose();
        }
      });
      controlRef.current = control;
    } catch {
      setScanError('Could not open camera — enter the barcode manually');
      setScanning(false);
    }
  };

  return (
    <Modal title="Scan barcode" onClose={onClose}>
      <div className="relative bg-black rounded-xl overflow-hidden">
        <video ref={videoRef} className="w-full max-h-[50vh] mx-auto" playsInline muted />
        {scanning && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-48 h-8 border-2 border-white/80 rounded-lg animate-pulse" />
          </div>
        )}
      </div>
      {scanError && <p className="text-sm text-rose-600 font-semibold mt-3"><AlertTriangle size={14} className="inline" /> {scanError}</p>}
      <div className="flex gap-2 mt-4">
        <Button className="w-full" onClick={start} disabled={scanning}>{scanning ? 'Scanning…' : 'Start scan'}</Button>
        <Button variant="secondary" className="w-full" onClick={onClose}>Close</Button>
      </div>
    </Modal>
  );
}
