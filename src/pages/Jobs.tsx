import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Job, JobStatus } from '../lib/types';
import { supabase, IS_MOCK } from '../lib/supabase';
import { getDataApi } from '../lib/data';
import { daysSince, money0, phone } from '../lib/format';
import { Button, Skeleton, EmptyState, Card, Input, StatusFilterChip, StatusBadge } from '../components/ui';
import { Plus, Search, Wrench } from 'lucide-react';

const FILTERS: { key: 'all' | JobStatus; label: string; status: string }[] = [
  { key: 'all', label: 'All', status: 'all' },
  { key: 'received', label: 'Received', status: 'received' },
  { key: 'in_repair', label: 'In Repair', status: 'in_repair' },
  { key: 'ready', label: 'Ready', status: 'ready' },
  { key: 'delivered', label: 'Delivered', status: 'delivered' },
];

const PAGE_SIZE = 20;

export function JobsPage() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [filter, setFilter] = useState<'all' | JobStatus>('all');
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async (offset: number, replace: boolean) => {
    if (IS_MOCK) {
      const all = (await getDataApi().listJobs()).filter((j) =>
        (filter === 'all' || j.status === filter) &&
        `${j.job_no} ${j.customer_name} ${j.customer_mobile} ${j.brand || ''} ${j.model || ''}`.toLowerCase().includes(q.trim().toLowerCase())
      );
      const rows = all.slice(offset, offset + PAGE_SIZE);
      setTotal(all.length);
      setJobs((prev) => replace ? rows : [...(prev || []), ...rows]);
      setPage(offset / PAGE_SIZE);
      setLoadingMore(false);
      return;
    }
    if (!supabase) return;
    if (replace) setLoadingMore(false);
    else setLoadingMore(true);
    try {
      const { data, error } = await supabase.rpc('list_jobs_page', {
        p_q: q.trim(),
        p_status: filter === 'all' ? '' : filter,
        p_limit: PAGE_SIZE,
        p_offset: offset,
      });
      if (error) throw error;
      const d = data as Array<Job & { total?: number }>;
      if (d.length) setTotal(Number(d[0].total ?? 0));
      const rows = d.map(({ total: _t, ...rest }) => rest as Job);
      setJobs((prev) => (replace ? rows : [...(prev || []), ...rows]));
      setPage(offset / PAGE_SIZE);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoadingMore(false);
    }
  }, [q, filter]);

  useEffect(() => {
    let alive = true;
    setJobs(null);
    load(0, true).then(() => {
      if (!alive) return;
    });
    return () => {
      alive = false;
    };
  }, [load]);

  // infinite scroll — IntersectionObserver
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const ob = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && jobs && jobs.length < total && !loadingMore) {
          load((page + 1) * PAGE_SIZE, false);
        }
      },
      { rootMargin: '200px' }
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, [jobs, total, loadingMore, page, load]);

  const visible = (jobs || []).filter((j) => {
    if (q.trim()) {
      const s = `${j.job_no} ${j.customer_name} ${j.customer_mobile} ${j.brand || ''} ${j.model || ''}`.toLowerCase();
      if (!s.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  const allJobs = jobs ?? [];
  const counts: Record<string, number> = { all: allJobs.length };
  for (const f of FILTERS) { if (f.key !== 'all') counts[f.key] = allJobs.filter((j) => j.status === f.key).length; }

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-28">
      <div className="relative mb-3">
        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400">
          <Search size={18} />
        </div>
        <Input className="pl-10" placeholder="Search job no, customer or device" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="chip-row">
        {FILTERS.map((f) => (
          <StatusFilterChip
            key={f.key}
            active={filter === f.key}
            label={f.label}
            count={counts[f.key] ?? 0}
            status={f.status}
            onClick={() => setFilter(f.key)}
          />
        ))}
      </div>

      {error && <p className="text-sm text-danger-600 font-semibold mb-3">{error}</p>}

      {jobs === null ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : visible.length === 0 ? (
        <EmptyState title="No jobs found" sub="Create a job or change the filter" action={<Link to="/jobs/new"><Button>New Job</Button></Link>} />
      ) : (
        <div className="space-y-3">
          {visible.map((j) => (
            <Link key={j.id} to={`/jobs/${j.id}`} className="block">
              <Card className="active:scale-[0.99] transition p-0 overflow-hidden">
                <div className="flex items-start gap-3 p-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
                    <Wrench size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink-800">{j.job_no}</span>
                      <StatusBadge status={j.status} />
                    </div>
                    <p className="text-sm font-semibold mt-1 truncate text-ink-700">{j.customer_name}</p>
                    <p className="text-xs text-ink-500 mt-0.5 truncate">{phone(j.customer_mobile)} · {j.brand || ''} {j.model || ''}</p>
                    {j.problems && <p className="text-xs text-ink-400 mt-0.5 truncate flex items-center gap-1"><Wrench size={12} />{j.problems}</p>}
                    <div className="flex items-center justify-between mt-1.5 text-xs">
                      <span className="text-ink-400">{daysSince(j.created_at)}</span>
                      {j.estimate > 0 && <span className="font-semibold text-ink-600 tnum">{money0(j.estimate)}</span>}
                    </div>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
          <div ref={sentinelRef} />
          {loadingMore && <p className="text-center text-sm text-ink-400 py-3">Loading more</p>}
          {!loadingMore && jobs.length >= total && total > 0 && (
            <p className="text-center text-xs text-ink-400 py-3">Showing all {total} jobs</p>
          )}
        </div>
      )}

      {/* FAB — New Job */}
      <Link to="/jobs/new" className="fixed right-5 bottom-[calc(64px + env(safe-area-inset-bottom))] z-30 no-print">
        <div className="w-14 h-14 rounded-full bg-brand-700 text-white shadow-card flex items-center justify-center active:scale-95 transition">
          <Plus size={26} />
        </div>
      </Link>
    </div>
  );
}
