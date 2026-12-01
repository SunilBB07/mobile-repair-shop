import { useShop } from '../lib/shop';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import type { Job, BillingStats, LowStockItem, DayCloseSummary, ProfitReport, SalesReportRow } from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { money, money0, istToday, fmtDate, daysSince } from '../lib/format';
import { Card, Spinner, ErrorBanner, EmptyState, StatCard, ListItem, StatusBadge, Button } from '../components/ui';
import { ClipboardList, CheckCircle2, Receipt, Wallet, TrendingUp, Clock, AlertCircle, Package, ArrowUpRight, ArrowDownRight } from 'lucide-react';

export function DashboardPage() {
  const shop = useShop();
  const { user, loading: authLoading } = useAuth();
  const isOwner = user?.role === 'owner';
  const nav = useNavigate();
  const retryRef = useRef(0);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [stats, setStats] = useState<BillingStats | null>(null);
  const [dayClose, setDayClose] = useState<DayCloseSummary | null>(null);
  const [monthProfit, setMonthProfit] = useState<ProfitReport | null>(null);
  const [lowStock, setLowStock] = useState<LowStockItem[]>([]);
  const [shopName, setShopName] = useState('');
  const [dues, setDues] = useState<{ customer_name?: string | null; customer_mobile?: string | null; balance_due: number }[]>([]);
  const [sales7, setSales7] = useState<SalesReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const api = getDataApi();
      const todayIST = istToday();
      const from7 = new Date();
      from7.setDate(from7.getDate() - 6);
      const [j, s, dc, ls] = await Promise.all([
        api.listJobs(),
        api.billingStats().catch(() => ({ today_sales: 0, today_collection: 0, total_dues: 0 })),
        api.getDayClose().catch(() => null),
        api.lowStockItems().catch(() => [] as LowStockItem[]),
      ]);
      try {
        const cfg = await api.getSettings();
        setShopName(cfg.shop_name || 'Mobile Repair Shop');
      } catch { /* optional */ }
      setJobs(j);
      setStats(s);
      setDayClose(dc);
      setLowStock(ls);
      if (isOwner) {
        try {
          setDues((await api.getDues()).slice(0, 5));
        } catch { /* optional */ }
        try {
          setMonthProfit(await api.reportProfit(from7.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), todayIST));
        } catch { /* optional */ }
        try {
          setSales7(await api.reportSales(from7.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), todayIST));
        } catch { /* optional */ }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dashboard failed to load');
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    // wait for auth to be ready — don't load before
    if (authLoading) return;
    // if still loading, retry (timeout + retry)
    if (!user) {
      setLoading(false);
      return;
    }
    let timer: number | undefined;
    const attempt = () => {
      load();
      // after 6s, if still loading, retry once
      timer = window.setTimeout(() => {
        retryRef.current += 1;
        if (retryRef.current <= 2) load();
      }, 6000);
    };
    attempt();
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [load, authLoading, user]);

  if (loading) return <div className="p-6"><Spinner label="Loading dashboard…" /></div>;

  // Owner home — staff /jobs pe jaaye
  if (!isOwner) {
    return <Navigate to="/jobs" replace />;
  }

  const todayIST = istToday();
  const todayJobs = jobs.filter((j) => new Date(j.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === todayIST);

  const counts = {
    new: todayJobs.filter((j) => ['received', 'checking', 'waiting_approval'].includes(j.status)).length,
    ready: todayJobs.filter((j) => j.status === 'ready').length,
    delivered: todayJobs.filter((j) => j.status === 'delivered').length,
    pending: todayJobs.filter((j) => ['waiting_part', 'in_repair'].includes(j.status)).length,
  };

  // Ready for 3+ days but not delivered
  const readyOld = jobs
    .filter((j) => j.status === 'ready' && j.ready_at &&
      (Date.now() - new Date(j.ready_at).getTime()) / 86400000 >= 3)
    .sort((a, b) => (a.ready_at || '').localeCompare(b.ready_at || ''))
    .slice(0, 5);

  const sales7Rows = sales7.filter((r) => r.invoice_type === 'all');
  const maxSale = Math.max(1, ...sales7Rows.map((r) => Number(r.sales)));

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <div className="mb-4">
        <p className="text-xs text-ink-400">{fmtDate(new Date().toISOString())}</p>
        <h2 className="text-section font-bold text-ink-800">{shop.shop_logo && <img src={shop.shop_logo} alt="Shop logo" className="inline-block h-8 w-8 mr-2 object-contain" />}{shopName ? `${shopName} · ` : ''}Today’s Summary</h2>
      </div>

      {error && <ErrorBanner message={error} />}

      <Card className="mb-4">
        <h2 className="font-bold text-sm mb-3 text-ink-700">Today’s Activity</h2>
        <div className="grid grid-cols-2 gap-3 min-w-0 mb-3">
          <StatCard icon={<ClipboardList size={18} />} label="New Jobs" value={counts.new} onClick={() => nav('/jobs')} />
          <StatCard icon={<CheckCircle2 size={18} />} label="Ready" value={counts.ready} onClick={() => nav('/jobs?status=ready')} />
          <StatCard icon={<Receipt size={18} />} label="Today’s Sales" value={money0(dayClose?.sales_total ?? stats?.today_sales ?? 0)} onClick={() => nav('/bills')} />
          <StatCard icon={<Wallet size={18} />} label="Collection" value={money0(dayClose?.collection_total ?? stats?.today_collection ?? 0)} onClick={() => nav('/dues')} />
        </div>
        {todayJobs.length === 0 ? (
          <EmptyState title="No jobs today" sub="Create a job sheet to get started" action={<Button onClick={() => nav('/jobs/new')}>New Job</Button>} />
        ) : (
          <div className="px-4 min-w-0">
            {todayJobs.slice(0, 5).map((j) => (
              <ListItem
                key={j.id}
                primary={j.job_no}
                secondary={`${j.customer_name}${j.brand || j.model ? ' · ' + (j.brand || '') + ' ' + (j.model || '') : ''}`}
                right={<StatusBadge status={j.status} />}
                onClick={() => nav(`/jobs/${j.id}`)}
              />
            ))}
          </div>
        )}
      </Card>

      <Card className="mb-4">
        <h2 className="font-bold text-sm mb-3 text-ink-700">Today’s Sales and Collection</h2>
        <div className="grid grid-cols-2 gap-3 min-w-0 mb-3">
          <StatCard icon={<Receipt size={18} />} label="Sales" value={money0(dayClose?.sales_total ?? stats?.today_sales ?? 0)} onClick={() => nav('/bills')} />
          <StatCard icon={<Wallet size={18} />} label="Collection" value={money0(dayClose?.collection_total ?? stats?.today_collection ?? 0)} onClick={() => nav('/dues')} />
        </div>
        <div className="grid grid-cols-3 gap-2 text-xs min-w-0">
          <div className="bg-ink-50 rounded-lg p-2 text-center min-w-0"><div className="text-ink-400 truncate">Cash</div><div className="font-bold tnum stat-amount">{money0(dayClose?.cash ?? 0)}</div></div>
          <div className="bg-ink-50 rounded-lg p-2 text-center min-w-0"><div className="text-ink-400 truncate">UPI</div><div className="font-bold tnum stat-amount">{money0(dayClose?.upi ?? 0)}</div></div>
          <div className="bg-ink-50 rounded-lg p-2 text-center min-w-0"><div className="text-ink-400 truncate">Card+Bank</div><div className="font-bold tnum stat-amount">{money0((dayClose?.card ?? 0) + (dayClose?.bank ?? 0))}</div></div>
        </div>
        {dayClose && (
          <div className="grid grid-cols-3 gap-2 text-xs text-center mb-3 min-w-0">
            <div className="bg-slate-50 rounded-lg p-2 min-w-0"><div className="text-slate-500 truncate">Cash</div><div className="font-bold tnum stat-amount">{money(dayClose.cash)}</div></div>
            <div className="bg-slate-50 rounded-lg p-2 min-w-0"><div className="text-slate-500 truncate">UPI</div><div className="font-bold tnum stat-amount">{money(dayClose.upi)}</div></div>
            <div className="bg-slate-50 rounded-lg p-2 min-w-0"><div className="text-slate-500 truncate">Card+Bank</div><div className="font-bold tnum stat-amount">{money(dayClose.card + dayClose.bank)}</div></div>
          </div>
        )}
        {isOwner && dayClose && (
          <div className="grid grid-cols-2 gap-3 min-w-0 mt-3">
            <StatCard icon={<Wallet size={18} />} label="Today’s Expenses" value={`-${money0(dayClose.cash_expenses)}`} onClick={() => nav('/expenses')} />
            <StatCard icon={<TrendingUp size={18} />} label="Cash in Hand" value={money0(dayClose.net_cash_in_hand)} onClick={() => nav('/day-close')} />
          </div>
        )}
      </Card>

      {isOwner && (
        <>
          <Card className="mb-4">
            <h2 className="font-bold text-sm mb-3 text-ink-700">Last 7 days sales</h2>
            {sales7Rows.length === 0 ? (
              <p className="text-sm text-slate-400">No sales this week</p>
            ) : (
              <div className="flex items-end justify-between gap-1 h-28 mb-1">
                {sales7Rows.map((r) => (
                  <div key={r.day} className="flex-1 min-w-0 flex flex-col items-center gap-1">
                    <div
                      className="w-full bg-brand-500 rounded-t cursor-pointer hover:bg-brand-600 transition"
                      style={{ height: `${Math.max(4, (Number(r.sales) / maxSale) * 100)}%` }}
                      title={`${r.day}: ${money(r.sales)}`}
                      onClick={() => nav('/reports')}
                    />
                    <span className="text-[9px] text-slate-400">{r.day.slice(5)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {monthProfit && (
            <Card className="mb-4">
              <h2 className="font-bold text-sm mb-3">Last 7 days comparison</h2>
              <div className="grid grid-cols-3 gap-2 text-center min-w-0">
                <MonthCard label="Sales" value={money(monthProfit.sales)} delta={monthProfit.sales_delta} onClick={() => nav('/reports')} />
                <MonthCard label="Expenses" value={money(monthProfit.expenses)} delta={-monthProfit.expenses} onClick={() => nav('/reports')} />
                <MonthCard label="Net profit" value={money(monthProfit.net_profit)} delta={monthProfit.net_delta} onClick={() => nav('/reports')} />
              </div>
              <p className="text-xs text-slate-400 mt-2">Compared with last month</p>
            </Card>
          )}

          <Card className="mb-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-sm text-ink-700">Outstanding Payments</h2>
              <Button variant="ghost" size="sm" onClick={() => nav('/dues')}>View all</Button>
            </div>
            {dues.length === 0 ? (
              <p className="text-sm text-ink-400">No dues</p>
            ) : (
              <div className="px-4 min-w-0">
                {dues.map((d) => (
                  <ListItem
                    key={d.customer_mobile}
                    primary={d.customer_name || 'Walk-in'}
                    secondary="Due"
                    right={<span className="font-bold text-danger-600 tnum">{money0(d.balance_due)}</span>}
                    onClick={() => nav('/dues')}
                  />
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {isOwner && (
        <Card className="mb-4">
          <div className="flex items-center gap-2 mb-3">
            <Clock size={16} className="text-warning-600" />
            <h2 className="font-bold text-sm text-ink-700">Ready, delivery pending ({readyOld.length})</h2>
          </div>
          {readyOld.length === 0 ? (
            <p className="text-sm text-ink-400">All clear</p>
          ) : (
            <div className="px-4 min-w-0">
              {readyOld.map((j) => (
                <ListItem
                  key={j.id}
                  primary={`${j.job_no} · ${j.customer_name}`}
                  secondary={`${daysSince(j.created_at)} · ${money0(j.estimate)}`}
                  right={<StatusBadge status="ready" />}
                  onClick={() => nav(`/jobs/${j.id}`)}
                />
              ))}
            </div>
          )}
        </Card>
      )}

      <Card className="mb-4">
        <div className="flex items-center gap-2 mb-3">
          <Package size={16} className="text-warning-600" />
          <h2 className="font-bold text-sm text-ink-700">Low Stock ({lowStock.length})</h2>
        </div>
        {lowStock.length === 0 ? (
          <p className="text-sm text-ink-400">Stock is fine</p>
        ) : (
          <div className="px-4 min-w-0">
            {lowStock.slice(0, 5).map((i) => (
              <ListItem
                key={i.id}
                primary={i.name}
                secondary={i.item_code}
                right={<span className="font-bold text-danger-600 tnum">{i.stock_qty}</span>}
                onClick={() => nav(`/items/${i.id}`)}
              />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function MonthCard({ label, value, delta, onClick }: { label: string; value: string; delta: number; onClick: () => void }) {
  return (
    <StatCard
      icon={delta > 0 ? <ArrowUpRight size={16} className="text-success-600" /> : delta < 0 ? <ArrowDownRight size={16} className="text-danger-600" /> : <AlertCircle size={16} className="text-ink-400" />}
      label={label}
      value={value}
      trend={delta === 0 ? 'No change' : `${delta > 0 ? '+' : '-'}${money0(Math.abs(delta))}`}
      onClick={onClick}
    />
  );
}
