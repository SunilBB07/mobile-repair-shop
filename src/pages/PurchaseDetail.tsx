import { useEffect, useState } from 'react';
import { CheckCircle2, Package } from 'lucide-react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { Purchase, Supplier } from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { Button, Card, ErrorBanner, Skeleton, EmptyState, Modal } from '../components/ui';

interface PurchaseLine {
  item_id: string;
  item_name: string;
  qty: number;
  buy_price: number;
  sell_price_updated: number | null;
}

export function PurchaseDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const savedFlash = (location.state as { saved?: boolean } | null)?.saved === true;
  const isOwner = user?.role === 'owner';
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [lines, setLines] = useState<PurchaseLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [photoSrc, setPhotoSrc] = useState('');

  const load = async () => {
    setError(null);
    try {
      // Load purchases through the owner-only RPC.
      const { supabase } = await import('../lib/supabase');
      if (!supabase) throw new Error('Supabase is not connected');
      // Read purchase lines through owner-only table access.
      void supabase.rpc('supplier_purchases', { p_supplier_id: null, p_limit: 1 }).then(() => {});
      // Purchase details need the purchase_items join rather than the supplier-specific list.
      // direct table read owner-only RLS se
      const { data: p, error: pErr } = await supabase
        .from('purchases')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (pErr) throw pErr;
      if (!p) throw new Error('Purchase not found');
      setPurchase(p as Purchase);
      const { data: s, error: sErr } = await supabase
        .from('suppliers')
        .select('*')
        .eq('id', (p as Purchase).supplier_id)
        .maybeSingle();
      if (sErr) throw sErr;
      setSupplier((s as Supplier) || null);
      const { data: li, error: liErr } = await supabase
        .from('purchase_items')
        .select('*')
        .eq('purchase_id', id);
      if (liErr) throw liErr;
      const raw = li as { item_id: string; qty: number; buy_price: number; sell_price_updated: number | null }[];
      const named: PurchaseLine[] = [];
      for (const r of raw) {
        const { data: it, error: itErr } = await supabase.from('items').select('name').eq('id', r.item_id).maybeSingle();
        if (itErr) throw itErr;
        named.push({ item_id: r.item_id, item_name: (it as { name: string })?.name || 'Item', qty: r.qty, buy_price: r.buy_price, sell_price_updated: r.sell_price_updated });
      }
      setLines(named);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Purchase failed to load');
    }
  };

  useEffect(() => {
    if (isOwner) load();
    else setError('Only owners can view purchases');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isOwner]);

  const cancelPurchase = async () => {
    setError(null);
    try {
      await getDataApi().cancelPurchase(id);
      setConfirmCancel(false);
      navigate('/purchases');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cancel failed');
    }
  };

  useEffect(() => {
    if (purchase?.bill_photo_path) {
      getDataApi().itemPhotoSrc(purchase.bill_photo_path).then(setPhotoSrc).catch(() => {});
    }
  }, [purchase]);

  if (!isOwner) {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
        <ErrorBanner message="Only owners can view purchases" />
      </div>
    );
  }

  if (!purchase && !error) return <div className="max-w-3xl mx-auto px-4 pt-4"><Skeleton className="h-32" /></div>;

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <button onClick={() => navigate(-1)} className="text-sm font-semibold text-brand-700 mb-4">← Back</button>

      {error && <ErrorBanner message={error} />}
      {savedFlash && (
        <div className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700 font-semibold mb-3">
          <CheckCircle2 size={18} className="inline" /> Purchase saved
        </div>
      )}

      {purchase && (
        <>
          <Card className="mb-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-extrabold">{purchase.purchase_no}</h1>
                  <span className={`badge ${purchase.status === 'cancelled' ? 'badge-not_repairable' : 'badge-ready'}`}>
                    {purchase.status === 'cancelled' ? 'Cancelled' : 'Open'}
                  </span>
                </div>
                <p className="text-sm text-slate-500 mt-1">{supplier?.name || ''} {supplier?.shop_name ? `· ${supplier.shop_name}` : ''}</p>
                <p className="text-xs text-slate-400 mt-0.5">Bill: {purchase.bill_no || '—'} · {purchase.purchased_on}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4 text-sm">
              <div><p className="text-xs text-slate-400">Items total</p><p className="font-semibold">₹{Number(purchase.total - (purchase.extra_charges - purchase.discount)).toFixed(2)}</p></div>
              <div><p className="text-xs text-slate-400">Extra charges</p><p className="font-semibold">₹{Number(purchase.extra_charges).toFixed(2)}</p></div>
              <div><p className="text-xs text-slate-400">Discount</p><p className="font-semibold">-₹{Number(purchase.discount).toFixed(2)}</p></div>
              <div><p className="text-xs text-slate-400">Paid</p><p className="font-semibold">₹{Number(purchase.paid_amount).toFixed(2)}</p></div>
            </div>
            <div className="flex justify-between items-center mt-3 pt-3 border-t border-slate-200">
              <span className="font-bold">Total</span>
              <span className="font-extrabold text-lg">₹{Number(purchase.total).toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center mt-1">
              <span className="font-bold text-rose-600">Due</span>
              <span className="font-extrabold text-rose-600">₹{Math.max(0, Number(purchase.total) - Number(purchase.paid_amount)).toFixed(2)}</span>
            </div>

            {photoSrc && <img src={photoSrc} alt="bill" className="w-40 h-28 object-cover rounded-xl border border-slate-200 mt-3" />}

            {purchase.status === 'open' && (
              <Button size="sm" variant="danger" onClick={() => setConfirmCancel(true)} className="mt-3">Cancel Purchase</Button>
            )}
          </Card>

          <h2 className="font-bold mb-2">Items</h2>
          <Card>
            {lines.length === 0 ? (
              <EmptyState icon={<Package size={20} />} title="No item lines" />
            ) : (
              <div className="divide-y divide-slate-100">
                {lines.map((l) => (
                  <div key={l.item_id} className="flex items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm">{l.item_name}</p>
                      <p className="text-xs text-slate-400">{l.qty} × ₹{Number(l.buy_price).toFixed(2)}</p>
                      {l.sell_price_updated !== null && <p className="text-xs text-brand-600">Sell price updated</p>}
                    </div>
                    <p className="font-bold shrink-0">₹{(l.qty * l.buy_price).toFixed(2)}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {confirmCancel && (
        <Modal title="Cancel this purchase?" onClose={() => setConfirmCancel(false)}>
          <p className="text-sm text-slate-600 mb-4">
            Cancelling will reverse the stock (return_to_supplier movements). This action cannot be undone.
          </p>
          <ErrorBanner message={error || ''} />
          <div className="flex gap-2">
            <Button variant="danger" onClick={cancelPurchase}>Cancel purchase</Button>
            <Button variant="secondary" onClick={() => setConfirmCancel(false)}>Back</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
