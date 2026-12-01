import { useShop } from '../lib/shop';
import { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, CheckCircle2, MessageCircle, Package, Store, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { DashboardStats, LowStockItem, Supplier } from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { Button, Card, EmptyState, Skeleton, ErrorBanner } from '../components/ui';

export function InventoryPage() {
  const shop = useShop();
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [low, setLow] = useState<LowStockItem[] | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const api = getDataApi();
      const [st, ls] = await Promise.all([
        isOwner ? api.dashboardStats() : api.dashboardStatsStaff(),
        api.lowStockItems(),
      ]);
      setStats(st);
      setLow(ls);
      if (isOwner) setSuppliers(await api.listSuppliers());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dashboard failed to load');
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [isOwner]);

  const sendToSupplier = (phone: string, items: LowStockItem[]) => {
    const lines = items.map((i) => `${i.stock_qty} × ${i.name} (${i.item_code})`).join('\n');
    const msg = `Hello, I would like these items:\n${lines}\n- ${shop.shop_name}`;
    window.open(`https://wa.me/${phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <header className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-extrabold"><BarChart3 size={18} className="inline" /> Inventory</h1>
          <p className="text-xs text-slate-400">Stock summary and low-stock alerts</p>
        </div>
        <Link to="/items"><Button size="sm" variant="secondary"><Package size={18} className="inline" /> Items dekhein</Button></Link>
      </header>

      {error && <ErrorBanner message={error} />}

      {!stats ? (
        <div className="space-y-3">{Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <div className="grid grid-cols-2 gap-3 mb-4">
          <Card className="p-4">
            <p className="text-xs text-slate-500"><AlertTriangle size={16} className="inline" /> Low-stock items</p>
            <p className="text-3xl font-extrabold text-amber-600">{stats.low_stock_count}</p>
          </Card>
          {isOwner && (
            <>
              <Card className="p-4">
                <p className="text-xs text-slate-500"><Wallet size={16} className="inline" /> Stock value (buy price)</p>
                <p className="text-2xl font-extrabold">₹{Number(stats.stock_value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
              </Card>
              <Card className="p-4 col-span-2">
                <p className="text-xs text-slate-500"><Store size={18} className="inline" /> Total supplier dues</p>
                <p className="text-2xl font-extrabold text-rose-600">₹{Number(stats.supplier_dues || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
              </Card>
            </>
          )}
        </div>
      )}

      <div className="flex items-center justify-between mb-2">
        <h2 className="font-bold"><AlertTriangle size={16} className="inline" /> Low-stock list</h2>
      </div>

      {low === null ? (
        <Skeleton className="h-32" />
      ) : low.length === 0 ? (
        <Card><EmptyState icon={<CheckCircle2 size={20} />} title="Stock is fine" sub="No item is below its low-stock level" /></Card>
      ) : (
        <>
          <div className="space-y-3">
            {low.map((i) => (
              <Link key={i.id} to={`/items/${i.id}`}>
                <Card className="active:scale-[0.99] transition">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-extrabold">{i.item_code} · {i.name}</p>
                      <p className="text-xs text-slate-500">
                        {i.compatible_models.join(', ') || i.brand || 'no models'} · {i.category || ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-extrabold text-rose-600">{i.stock_qty} / {i.low_stock_level}</p>
                      <p className="text-xs text-slate-400">{i.unit}</p>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>

          {isOwner && suppliers.length > 0 && (
            <Card className="mt-4">
              <h3 className="font-bold mb-2"><MessageCircle size={14} className="inline" /> Send low-stock order list to supplier</h3>
              <p className="text-xs text-slate-500 mb-3">Send the selected items list to the supplier via WhatsApp</p>
              <div className="flex flex-col gap-2">
                {suppliers.slice(0, 6).map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm">{s.name}</p>
                      <p className="text-xs text-slate-500">{s.mobile}{s.whatsapp ? ` · <Mail size={14} className="inline" /> ${s.whatsapp}` : ''}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => sendToSupplier(s.whatsapp || s.mobile, low)}
                    >
                      <MessageCircle size={14} className="inline" /> WhatsApp
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
