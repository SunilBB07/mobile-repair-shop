import { useEffect, useState } from 'react';
import { LockIcon, Receipt } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Purchase, Supplier } from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { Button, Card, EmptyState, Skeleton, ErrorBanner } from '../components/ui';

export function PurchasesPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const [purchases, setPurchases] = useState<Purchase[] | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    (async () => {
      try {
        const api = getDataApi();
        const sups = await api.listSuppliers();
        setSuppliers(sups);
        // supplier_purchases is only for a supplier id — all suppliers' purchases mila kar sort
        const out: Purchase[] = [];
        for (const s of sups) {
          try {
            out.push(...(await api.supplierPurchases(s.id, 50)));
          } catch { /* a failed load for one supplier does not block the others */ }
        }
        out.sort((a, b) => (a.purchased_on < b.purchased_on ? 1 : -1));
        setPurchases(out);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load purchases');
        setPurchases([]);
      }
    })();
  }, [isOwner]);

  if (!isOwner) {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
        <h1 className="text-xl font-extrabold mb-4"><Receipt size={16} className="inline" /> Purchases</h1>
        <EmptyState icon={<LockIcon size={20} />} title="Only owners can view purchases" />
      </div>
    );
  }

  const supplierName = (id: string) => suppliers.find((s) => s.id === id)?.name || 'Supplier';

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <header className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-extrabold"><Receipt size={16} className="inline" /> Purchases</h1>
        <Link to="/purchases/new"><Button size="sm">＋ Naya purchase</Button></Link>
      </header>

      {error && <ErrorBanner message={error} />}

      {purchases === null ? (
        <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : purchases.length === 0 ? (
        <EmptyState icon={<Receipt size={20} />} title="No purchases" sub="Create your first purchase" />
      ) : (
        <div className="space-y-3">
          {purchases.map((p) => (
            <Link key={p.id} to={`/purchases/${p.id}`}>
              <Card className="active:scale-[0.99] transition">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold">{p.purchase_no}</span>
                      <span className={`badge ${p.status === 'cancelled' ? 'badge-not_repairable' : 'badge-ready'}`}>
                        {p.status === 'cancelled' ? 'Cancelled' : 'Open'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{supplierName(p.supplier_id)} · {p.bill_no || 'no bill no'} · {p.purchased_on}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-extrabold">₹{Number(p.total).toFixed(0)}</p>
                    <p className="text-xs text-rose-500 font-semibold">Due ₹{Math.max(0, Number(p.total) - Number(p.paid_amount)).toFixed(0)}</p>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
