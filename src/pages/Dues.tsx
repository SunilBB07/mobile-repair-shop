import { useShop } from '../lib/shop';
import { useEffect, useState } from 'react';
import { CheckCircle2, MessageCircle, Wallet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { DueEntry } from '../lib/types';
import { getDataApi } from '../lib/data';
import { money, fmtDate } from '../lib/format';
import { Card, Badge, Spinner, ErrorBanner, EmptyState, Button } from '../components/ui';
import { getSender } from '../lib/whatsapp';

export function DuesPage() {
  const shop = useShop();
  const nav = useNavigate();
  const [dues, setDues] = useState<DueEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setDues(await getDataApi().getDues());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load dues');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remind = async (d: DueEntry) => {
    const isJob = d.type === 'job';
    const msg = [
      `*${shop.shop_name} - Pending reminder*`,
      isJob ? `Payment for job ${d.invoice_no} has not been received yet.` : `Payment for bill ${d.invoice_no} has not been received yet.`,
      `Rashi: ${money(d.balance_due)}`,
      `Khatedar: ${d.customer_name || 'Walk-in'}`,
      `Thanks!`,
    ].join('\n');
    try {
      await getSender().send(d.customer_mobile || '9XXXXXXXXX', msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open WhatsApp');
    }
  };

  const totalDue = dues.reduce((a, d) => a + d.balance_due, 0);

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-lg font-extrabold"><Wallet size={16} className="inline" /> Dues</h1>
        {dues.length > 0 && <Badge status="final">Total: {money(totalDue)}</Badge>}
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="flex justify-end mb-2 no-print">
        <Button size="sm" variant="secondary" onClick={load}>↻ Refresh</Button>
      </div>

      {loading ? <Spinner label="Loading dues…" /> :
        dues.length === 0 ? (
          <EmptyState icon={<CheckCircle2 size={20} />} title="No outstanding amount" sub="All bills are paid" />
        ) : (
          <div className="space-y-2">
            {/* Oldest first — get_dues also returns this order */}
            {dues.map((d) => (
              <Card key={d.invoice_id} className="flex items-center justify-between">
                <button onClick={() => (d.invoice_id ? nav(`/bills/${d.invoice_id}`) : undefined)} className="text-left min-w-0 flex-1">
                  <div className="font-bold">{d.type === 'job' ? `Job balance · ${d.invoice_no}` : d.invoice_no}</div>
                  <div className="text-xs text-slate-500 truncate">
                    {d.customer_name || 'Walk-in'} · {fmtDate(d.billed_on)} · {d.days_pending} din
                  </div>
                </button>
                <div className="text-right shrink-0 ml-3">
                  <div className="font-bold text-rose-700">{money(d.balance_due)}</div>
                  <div className="flex gap-1 mt-1 justify-end">
                    <Button size="sm" variant="secondary" onClick={() => remind(d)}><MessageCircle size={14} className="inline" /> WA</Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      <p className="text-[10px] text-slate-400 mt-3">Dues are in oldest-first order. WhatsApp reminders are sent via wa.me.</p>
    </div>
  );
}
