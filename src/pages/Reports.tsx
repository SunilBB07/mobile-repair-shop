import { useEffect, useState } from 'react';
import { CheckCircle2, Coins, Download, LockIcon, Receipt } from 'lucide-react';
import type {
  SalesReportRow, ProfitReport, RepairsReport, StockReport,
  PurchasesReport, CustomerDueRow, ExpenseReportRow,
} from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { money, istToday } from '../lib/format';
import { downloadCsv } from '../lib/csv';
import { Card, ErrorBanner, Skeleton, EmptyState, Button, ResponsiveTable } from '../components/ui';

type RangeKey = 'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month' | 'custom';

function istDate(d: Date): string {
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-');
}

function rangeDates(key: RangeKey, custom: { from: string; to: string }): { from: string; to: string } {
  const today = istToday();
  const shift = (n: number) => {
    const x = new Date();
    x.setDate(x.getDate() + n);
    return istDate(x);
  };
  const monthStart = (offset: number) => {
    const x = new Date();
    x.setMonth(x.getMonth() + offset, 1);
    return istDate(x);
  };
  const monthEnd = (offset: number) => {
    const x = new Date();
    x.setMonth(x.getMonth() + offset + 1, 0);
    return istDate(x);
  };
  switch (key) {
    case 'today': return { from: today, to: today };
    case 'yesterday': return { from: shift(-1), to: shift(-1) };
    case 'this_week': return { from: shift(-6), to: today };
    case 'this_month': return { from: monthStart(0), to: today };
    case 'last_month': return { from: monthStart(-1), to: monthEnd(-1) };
    case 'custom': return { from: custom.from, to: custom.to || today };
  }
}

const RANGES: [RangeKey, string][] = [
  ['today', 'Today'], ['yesterday', 'Yesterday'], ['this_week', 'Hazaar week'],
  ['this_month', 'This month'], ['last_month', 'Last month'], ['custom', 'Custom'],
];

export function ReportsPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';

  // Blocked server-side for staff too — the UI also does not show
  if (!isOwner) {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
        <EmptyState icon={<LockIcon size={20} />} title="Reports are for owners" sub="Sign in as the owner to view" />
      </div>
    );
  }

  return <ReportsContent />;
}

function ReportsContent() {
  const [range, setRange] = useState<RangeKey>('this_month');
  const [custom, setCustom] = useState({ from: istToday(), to: istToday() });
  const [tab, setTab] = useState<'sales' | 'profit' | 'repairs' | 'stock' | 'purchases' | 'dues' | 'expenses'>('sales');

  const { from, to } = rangeDates(range, custom);

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
        {RANGES.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setRange(k)}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold border ${range === k ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {range === 'custom' && (
        <div className="flex gap-2 mb-4">
          <input type="date" className="input" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          <input type="date" className="input" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
        </div>
      )}

      <div className="flex gap-1 mb-4 overflow-x-auto pb-1">
        {(['sales', 'profit', 'repairs', 'stock', 'purchases', 'dues', 'expenses'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold capitalize ${tab === t ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'}`}
          >
            {t}
          </button>
        ))}
      </div>

      <p className="text-xs text-slate-400 mb-3">Range: {from} → {to}</p>

      {tab === 'sales' && <SalesReport from={from} to={to} />}
      {tab === 'profit' && <ProfitReportTab from={from} to={to} />}
      {tab === 'repairs' && <RepairsReportTab from={from} to={to} />}
      {tab === 'stock' && <StockReportTab />}
      {tab === 'purchases' && <PurchasesReportTab from={from} to={to} />}
      {tab === 'dues' && <DuesReportTab />}
      {tab === 'expenses' && <ExpensesReportTab from={from} to={to} />}
    </div>
  );
}

/* ================= SALES ================= */
function SalesReport({ from, to }: { from: string; to: string }) {
  const [data, setData] = useState<SalesReportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    getDataApi().reportSales(from, to)
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'Sales report failed to load'));
  }, [from, to]);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <Skeleton className="h-40" />;

  const totals = data.reduce((a, r) => ({
    sales: a.sales + Number(r.sales), count: a.count + Number(r.invoice_count),
    discounts: a.discounts + Number(r.discount), returns: a.returns + Number(r.returns_amount),
    cash: a.cash + Number(r.cash), upi: a.upi + Number(r.upi), card: a.card + Number(r.card), bank: a.bank + Number(r.bank),
  }), { sales: 0, count: 0, discounts: 0, returns: 0, cash: 0, upi: 0, card: 0, bank: 0 });

  const exportCsv = () => {
    downloadCsv(`sales_${from}_to_${to}`, [
      ['Day', 'Type', 'Bills', 'Sales', 'Cash', 'UPI', 'Card', 'Bank', 'Discount', 'Returns'],
      ...data.map((r) => [r.day, r.invoice_type, r.invoice_count, r.sales, r.cash, r.upi, r.card, r.bank, r.discount, r.returns_amount]),
    ]);
  };

  return (
    <>
      <ReportTotals cards={[
        ['Total sales', money(totals.sales)],
        ['Bills', String(totals.count)],
        ['Discount', money(totals.discounts)],
        ['Returns', money(totals.returns)],
      ]} />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4 text-xs text-center min-w-0">
        <ModeCard label="Cash" value={money(totals.cash)} />
        <ModeCard label="UPI" value={money(totals.upi)} />
        <ModeCard label="Card" value={money(totals.card)} />
        <ModeCard label="Bank" value={money(totals.bank)} />
      </div>
      <div className="flex justify-end mb-2"><Button size="sm" variant="secondary" onClick={exportCsv}><Download size={14} className="inline" /> CSV export</Button></div>
      {data.length === 0 ? <EmptyState icon={<Receipt size={20} />} title="No sales in this range" /> : (
        <Card>
          <ResponsiveTable
            rowKey={(r) => r.day + r.invoice_type}
            columns={[
              { key: 'day', label: 'Din', primary: true, render: (r) => r.day },
              { key: 'type', label: 'Type', render: (r) => r.invoice_type },
              { key: 'bills', label: 'Bills', align: 'right', render: (r) => r.invoice_count },
              { key: 'sales', label: 'Sales', align: 'right', render: (r) => <span className="font-semibold">{money(r.sales)}</span> },
              { key: 'discount', label: 'Discount', align: 'right', render: (r) => money(r.discount) },
              { key: 'returns', label: 'Returns', align: 'right', render: (r) => money(r.returns_amount) },
            ]}
            rows={data}
          />
        </Card>
      )}
    </>
  );
}

/* ================= PROFIT ================= */
function ProfitReportTab({ from, to }: { from: string; to: string }) {
  const [data, setData] = useState<ProfitReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    getDataApi().reportProfit(from, to)
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'Profit report failed to load'));
  }, [from, to]);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <Skeleton className="h-40" />;

  const exportCsv = () => {
    downloadCsv(`profit_${from}_to_${to}`, [
      ['Metric', 'Value'],
      ['Total sales', data.sales],
      ['Total sales (net of returns)', data.sales],
      ['Parts cost (buy price)', data.parts_cost],
      ['Gross profit', data.gross_profit],
      ['Expenses', data.expenses],
      ['Net profit', data.net_profit],
    ]);
  };

  return (
    <>
      <ReportTotals cards={[
        ['Gross profit', money(data.gross_profit)],
        ['Net profit', money(data.net_profit)],
        ['Sales', money(data.sales)],
        ['Parts cost', money(data.parts_cost)],
      ]} />
      <div className="flex justify-end mb-2"><Button size="sm" variant="secondary" onClick={exportCsv}><Download size={14} className="inline" /> CSV export</Button></div>
      <Card>
        <div className="space-y-2 text-sm">
          <Row label="Total sales" value={money(data.sales)} />
          <Row label="Returns ke baad sales" value={money(data.sales)} />
          <Row label="Parts ki cost (buy price)" value={`- ${money(data.parts_cost)}`} />
          <div className="border-t border-slate-200 my-2" />
          <Row label="Gross profit" value={money(data.gross_profit)} bold />
          <Row label="Expenses" value={`- ${money(data.expenses)}`} />
          <div className="border-t border-slate-200 my-2" />
          <Row label="Net profit" value={money(data.net_profit)} bold className="text-emerald-600" />
        </div>
      </Card>
    </>
  );
}

/* ================= REPAIRS ================= */
function RepairsReportTab({ from, to }: { from: string; to: string }) {
  const [data, setData] = useState<RepairsReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    getDataApi().reportRepairs(from, to)
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'Repairs report failed to load'));
  }, [from, to]);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <Skeleton className="h-40" />;

  const exportCsv = () => {
    downloadCsv(`repairs_${from}_to_${to}`, [
      ['Metric', 'Value'],
      ['Received', data.received],
      ['Ready', data.ready],
      ['Delivered', data.delivered],
      ['Cancelled', data.cancelled],
      ['Avg turnaround days', data.avg_turnaround_days],
      ['Top problems', data.top_problems.map((p) => `${p.problem}: ${p.count}`).join('; ')],
      ['Top brands', data.top_brands.map((p) => `${p.brand}: ${p.count}`).join('; ')],
      ...data.technician_counts.map((t) => ['Tech: ' + t.technician, t.count]),
    ]);
  };

  return (
    <>
      <ReportTotals cards={[
        ['Received', String(data.received)],
        ['Ready', String(data.ready)],
        ['Delivered', String(data.delivered)],
        ['Cancelled', String(data.cancelled)],
      ]} />
      <Card className="mb-3">
        <p className="text-sm">⏱ Avg turnaround: <b>{data.avg_turnaround_days ?? 0} days</b></p>
      </Card>
      <div className="flex justify-end mb-2"><Button size="sm" variant="secondary" onClick={exportCsv}><Download size={14} className="inline" /> CSV export</Button></div>
      <div className="grid grid-cols-1 gap-3">
        <NameList title="Top problems" items={data.top_problems.map((p) => ({ name: p.problem, count: p.count }))} />
        <NameList title="Top brands" items={data.top_brands.map((p) => ({ name: p.brand, count: p.count }))} />
        {data.technician_counts.length > 0 && (
          <Card>
            <h2 className="font-bold text-sm mb-2">Technician ke hisaab se</h2>
            {data.technician_counts.map((t) => <Row key={t.technician} label={t.technician} value={String(t.count)} />)}
          </Card>
        )}
      </div>
    </>
  );
}

/* ================= STOCK ================= */
function StockReportTab() {
  const [data, setData] = useState<StockReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    getDataApi().reportStock()
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'Stock report failed to load'));
  }, []);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <Skeleton className="h-40" />;

  const exportCsv = () => {
    downloadCsv('stock_report', [
      ['Section', 'Item', 'Qty', 'Value'],
      ...data.low_stock.map((r) => ['Low stock', r.name, r.stock, r.stock * 0]),
      ...data.dead_stock.map((r) => ['Dead stock', r.name, r.stock, r.stock * 0]),
      ...data.top_selling.map((r) => ['Top selling', r.name, r.qty, r.revenue]),
    ]);
  };

  return (
    <>
      <ReportTotals cards={[
        ['Stock value', money(data.total_value)],
        ['Low stock items', String(data.low_stock.length)],
        ['Dead stock items', String(data.dead_stock.length)],
        ['Top selling', String(data.top_selling.length)],
      ]} />
      <div className="flex justify-end mb-2"><Button size="sm" variant="secondary" onClick={exportCsv}><Download size={14} className="inline" /> CSV export</Button></div>
      <div className="grid grid-cols-1 gap-3">
        <StockList title="Low stock (kam stock)" items={data.low_stock.map((r) => ({ name: r.name, qty: r.stock, value: 0 }))} />
        <StockList title="Dead stock (no sale in 60 days)" items={data.dead_stock.map((r) => ({ name: r.name, qty: r.stock, value: 0 }))} />
        <StockList title="Top selling" items={data.top_selling.map((t) => ({ name: t.name, qty: t.qty, value: t.revenue }))} />
      </div>
    </>
  );
}

/* ================= PURCHASES ================= */
function PurchasesReportTab({ from, to }: { from: string; to: string }) {
  const [data, setData] = useState<PurchasesReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    getDataApi().reportPurchases(from, to)
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'Purchases report failed to load'));
  }, [from, to]);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <Skeleton className="h-40" />;

  const totalPurchase = data.purchases.reduce((a, p) => a + Number(p.total), 0);
  const totalPaid = data.purchases.reduce((a, p) => a + Number(p.paid), 0);
  const totalDue = data.supplier_dues.reduce((a, s) => a + Number(s.due), 0);

  const exportCsv = () => {
    downloadCsv(`purchases_${from}_to_${to}`, [
      ['Purchase no', 'Supplier', 'Date', 'Total', 'Paid', 'Due'],
      ...data.purchases.map((p) => [p.purchase_no, p.supplier, p.purchased_on, p.total, p.paid, p.due]),
      ['', '', '', '', '', ''],
      ['Supplier', 'Bought', 'Paid', 'Due'],
      ...data.supplier_dues.map((s) => [s.supplier, s.bought, s.paid, s.due]),
    ]);
  };

  return (
    <>
      <ReportTotals cards={[
        ['Purchases', money(totalPurchase)],
        ['Payments', money(totalPaid)],
        ['Supplier dues', money(totalDue)],
        ['Suppliers', String(data.supplier_dues.length)],
      ]} />
      <div className="flex justify-end mb-2"><Button size="sm" variant="secondary" onClick={exportCsv}><Download size={14} className="inline" /> CSV export</Button></div>
      <div className="grid grid-cols-1 gap-3">
        <Card>
          <h2 className="font-bold text-sm mb-2">Purchases</h2>
          {data.purchases.length === 0 ? <p className="text-sm text-slate-400">No purchases in this range</p> : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs">
                <tr><th className="p-2 text-left">Purchase</th><th className="p-2 text-left">Supplier</th><th className="p-2 text-left">Date</th><th className="p-2 text-right">Total</th><th className="p-2 text-right">Due</th></tr>
              </thead>
              <tbody>
                {data.purchases.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100">
                    <td className="p-2 font-semibold">{p.purchase_no}</td>
                    <td className="p-2">{p.supplier}</td>
                    <td className="p-2">{p.purchased_on}</td>
                    <td className="p-2 text-right">{money(p.total)}</td>
                    <td className={`p-2 text-right font-semibold ${p.due > 0 ? 'text-rose-600' : ''}`}>{money(p.due)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card>
          <h2 className="font-bold text-sm mb-2">Supplier ke hisaab se</h2>
          {data.supplier_dues.length === 0 ? <p className="text-sm text-slate-400">No supplier dues</p> : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs">
                <tr><th className="p-2 text-left">Supplier</th><th className="p-2 text-right">Bought</th><th className="p-2 text-right">Paid</th><th className="p-2 text-right">Due</th></tr>
              </thead>
              <tbody>
                {data.supplier_dues.map((s) => (
                  <tr key={s.mobile + s.supplier} className="border-t border-slate-100">
                    <td className="p-2 font-semibold">{s.supplier}</td>
                    <td className="p-2 text-right">{money(s.bought)}</td>
                    <td className="p-2 text-right">{money(s.paid)}</td>
                    <td className={`p-2 text-right font-semibold ${s.due > 0 ? 'text-rose-600' : ''}`}>{money(s.due)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}

/* ================= CUSTOMER DUE ================= */
function DuesReportTab() {
  const [data, setData] = useState<CustomerDueRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    getDataApi().reportCustomerDues()
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'Dues report failed to load'));
  }, []);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <Skeleton className="h-40" />;

  const totalDue = data.reduce((a, d) => a + Number(d.due), 0);
  const exportCsv = () => {
    downloadCsv('customer_dues', [
      ['Customer', 'Mobile', 'Oldest bill', 'Due'],
      ...data.map((d) => [d.customer_name, d.customer_mobile, d.oldest_billed_on, d.due]),
    ]);
  };

  return (
    <>
      <ReportTotals cards={[
        ['Total dues', money(totalDue)],
        ['Customers due', String(data.length)],
      ]} />
      <div className="flex justify-end mb-2"><Button size="sm" variant="secondary" onClick={exportCsv}><Download size={14} className="inline" /> CSV export</Button></div>
      {data.length === 0 ? <EmptyState icon={<CheckCircle2 size={20} />} title="No dues" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr><th className="p-2 text-left">Customer</th><th className="p-2 text-left">Mobile</th><th className="p-2 text-left">Oldest bill</th><th className="p-2 text-right">Due</th></tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.customer_mobile} className="border-t border-slate-100">
                  <td className="p-2 font-semibold">{d.customer_name}</td>
                  <td className="p-2">{d.customer_mobile}</td>
                  <td className="p-2">{d.oldest_billed_on || '-'}</td>
                  <td className="p-2 text-right font-bold text-rose-600">{money(d.due)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}

/* ================= EXPENSES ================= */
function ExpensesReportTab({ from, to }: { from: string; to: string }) {
  const [data, setData] = useState<ExpenseReportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    getDataApi().reportExpenses(from, to)
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'Expenses report failed to load'));
  }, [from, to]);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <Skeleton className="h-40" />;

  const total = data.reduce((a, r) => a + Number(r.total), 0);
  const exportCsv = () => {
    downloadCsv(`expenses_${from}_to_${to}`, [
      ['Category', 'Total', 'Cash', 'UPI', 'Bank'],
      ...data.map((r) => [r.category, r.total, r.cash, r.upi, r.bank]),
    ]);
  };

  return (
    <>
      <ReportTotals cards={[
        ['Total expenses', money(total)],
        ['Cash', money(data.reduce((a, r) => a + Number(r.cash), 0))],
        ['UPI', money(data.reduce((a, r) => a + Number(r.upi), 0))],
        ['Bank', money(data.reduce((a, r) => a + Number(r.bank), 0))],
      ]} />
      <div className="flex justify-end mb-2"><Button size="sm" variant="secondary" onClick={exportCsv}><Download size={14} className="inline" /> CSV export</Button></div>
      {data.length === 0 ? <EmptyState icon={<Coins size={20} />} title="No expenses in this range" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr><th className="p-2 text-left">Category</th><th className="p-2 text-right">Total</th><th className="p-2 text-right">Cash</th><th className="p-2 text-right">UPI</th><th className="p-2 text-right">Bank</th></tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.category} className="border-t border-slate-100">
                  <td className="p-2 font-semibold">{r.category}</td>
                  <td className="p-2 text-right font-bold">{money(r.total)}</td>
                  <td className="p-2 text-right">{money(r.cash)}</td>
                  <td className="p-2 text-right">{money(r.upi)}</td>
                  <td className="p-2 text-right">{money(r.bank)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}

/* ================= shared bits ================= */
function ReportTotals({ cards }: { cards: [string, string][] }) {
  return (
    <div className="grid grid-cols-2 gap-3 mb-4">
      {cards.map(([label, value]) => (
        <Card key={label} className="py-3">
          <p className="text-xs text-slate-500">{label}</p>
          <p className="text-lg font-extrabold">{value}</p>
        </Card>
      ))}
    </div>
  );
}

function ModeCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="py-2 min-w-0">
      <p className="text-[11px] text-slate-500 truncate">{label}</p>
      <p className="font-bold tnum stat-amount break-words">{value}</p>
    </Card>
  );
}

function Row({ label, value, bold, className = '' }: { label: string; value: string; bold?: boolean; className?: string }) {
  return (
    <div className="flex justify-between">
      <span className={bold ? 'font-bold' : ''}>{label}</span>
      <span className={`${bold ? 'font-bold' : ''} ${className}`}>{value}</span>
    </div>
  );
}

function NameList({ title, items }: { title: string; items: { name: string; count: number }[] }) {
  return (
    <Card>
      <h2 className="font-bold text-sm mb-2">{title}</h2>
      {items.length === 0 ? <p className="text-sm text-slate-400">No data</p> : (
        <div className="space-y-1 text-sm">
          {items.map((it) => (
            <div key={it.name} className="flex justify-between border-b border-slate-100 py-1">
              <span>{it.name}</span>
              <span className="font-semibold">{it.count}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function StockList({ title, items }: { title: string; items: { name: string; qty: number; value: number }[] }) {
  return (
    <Card>
      <h2 className="font-bold text-sm mb-2">{title}</h2>
      {items.length === 0 ? <p className="text-sm text-slate-400">No items</p> : (
        <div className="space-y-1 text-sm">
          {items.map((it) => (
            <div key={it.name} className="flex justify-between border-b border-slate-100 py-1">
              <span>{it.name} <span className="text-slate-400">×{it.qty}</span></span>
              <span className="font-semibold">{money(it.value)}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
