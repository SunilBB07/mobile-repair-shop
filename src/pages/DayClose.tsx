import { useShop } from '../lib/shop';
import { useEffect, useState } from 'react';
import { BarChart3, Coins, MessageCircle } from 'lucide-react';
import type { DayCloseSummary } from '../lib/types';
import { getDataApi } from '../lib/data';
import { money } from '../lib/format';
import { Card, Badge, Spinner, ErrorBanner, Button } from '../components/ui';
import { getSender } from '../lib/whatsapp';

export function DayClosePage() {
  const shop = useShop();
  const [data, setData] = useState<DayCloseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cashCounted, setCashCounted] = useState('');
  const [shopPhone, setShopPhone] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setData(await getDataApi().getDayClose());
      getDataApi().getSettings().then((s) => setShopPhone(s.shop_phone || '9XXXXXXXXX')).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Day close failed to load');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const diff = data ? Math.round(((Number(cashCounted) || 0) - data.cash) * 100) / 100 : 0;

  const sendWa = async () => {
    if (!data) return;
    const msg = [
      `*${shop.shop_name} - Today's collection*`,
      `Din: ${data.today}`,
      `Total sales: ${money(data.sales_total)} (${data.sales_count} bills)`,
      `Collection: ${money(data.collection_total)}`,
      `  Cash: ${money(data.cash)} | UPI: ${money(data.upi)} | Card: ${money(data.card)} | Bank: ${money(data.bank)}`,
      `Returns: ${money(data.returns_total)}`,
      `Dues today: ${money(data.dues_created)} · Total dues: ${money(data.total_dues)}`,
    ].join('\n');
    try {
      await getSender().send(shopPhone, msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open WhatsApp');
    }
  };

  if (loading) return <div className="p-4"><Spinner label="Loading day close…" /></div>;
  if (!data) return <div className="p-4"><ErrorBanner message={error || 'No data found'} /></div>;

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-lg font-extrabold"><BarChart3 size={18} className="inline" /> Close Today</h1>
        <Badge status="final">{data.today}</Badge>
      </div>

      {error && <ErrorBanner message={error} />}

      <Card className="no-print">
        <h2 className="font-bold text-sm mb-2">Today ki sales</h2>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="bg-slate-50 rounded p-2">
            <div className="text-xs text-slate-500">Sales kul</div>
            <div className="font-bold">{money(data.sales_total)}</div>
            <div className="text-xs">{data.sales_count} bills</div>
          </div>
          <div className="bg-slate-50 rounded p-2">
            <div className="text-xs text-slate-500">Collection kul</div>
            <div className="font-bold">{money(data.collection_total)}</div>
          </div>
        </div>
      </Card>

      <Card className="mt-3 no-print">
        <h2 className="font-bold text-sm mb-2">Mode ke hisaab se collection</h2>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <ModeBox label="Cash" value={data.cash} />
          <ModeBox label="UPI" value={data.upi} />
          <ModeBox label="Card" value={data.card} />
          <ModeBox label="Bank" value={data.bank} />
        </div>
      </Card>

      <Card className="mt-3 no-print">
        <h2 className="font-bold text-sm mb-2"><Coins size={18} className="inline" /> Today ki cash expenses</h2>
        <div className="text-sm space-y-2">
          <div className="flex justify-between"><span>Cash expenses (expenses ledger)</span><span className="font-bold">-{money(data.cash_expenses)}</span></div>
          <div className="flex justify-between"><span>Net cash in hand</span><span className="font-bold text-brand-700">{money(data.net_cash_in_hand)}</span></div>
        </div>
      </Card>

      <Card className="mt-3 no-print">
        <h2 className="font-bold text-sm mb-2">Cash count verification</h2>
        <div className="text-sm space-y-2">
          <div className="flex justify-between"><span>System cash</span><span className="font-bold">{money(data.cash)}</span></div>
          <label className="label">Cash counted (count karke dalo)</label>
          <input type="number" className="input" value={cashCounted} onChange={(e) => setCashCounted(e.target.value)} placeholder="0" />
          {cashCounted !== '' && (
            <div className={`rounded p-2 text-sm font-bold ${diff === 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
              {diff === 0 ? '<CheckCircle2 size={18} className="inline" /> Cash matches' : `<AlertTriangle size={16} className="inline" /> Difference: ${money(diff)}`}
            </div>
          )}
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={sendWa}><MessageCircle size={14} className="inline" /> WhatsApp report</Button>
            <Button size="sm" variant="secondary" onClick={load}>↻ Refresh</Button>
          </div>
        </div>
      </Card>

      <Card className="mt-3 no-print">
        <h2 className="font-bold text-sm mb-2">Returns and dues</h2>
        <div className="text-sm space-y-1">
          <div className="flex justify-between"><span>Returns (today)</span><span>{money(data.returns_total)}</span></div>
          <div className="flex justify-between"><span>Dues created (today)</span><span>{money(data.dues_created)} ({data.dues_created_count})</span></div>
          <div className="flex justify-between"><span>Dues collected (today)</span><span>{money(data.dues_collected)}</span></div>
          <div className="flex justify-between font-bold"><span>Kul bakaye</span><span>{money(data.total_dues)}</span></div>
        </div>
      </Card>
    </div>
  );
}

function ModeBox({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-slate-50 rounded p-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="font-bold">{money(value)}</div>
    </div>
  );
}
