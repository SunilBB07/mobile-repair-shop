import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export const PAGE_SIZE = 20;

export interface PageResult<T> {
  rows: T[];
  total: number;
}

/**
 * Paginated list via server-side RPC (list_jobs_page / list_customers_page /
 * list_invoices_page / list_expenses_page). Infinite-scroll ready.
 */
export function usePaginatedRpc<T>(
  fn: 'list_jobs_page' | 'list_customers_page' | 'list_invoices_page' | 'list_expenses_page',
  args: Record<string, unknown>,
  pageSize = PAGE_SIZE
) {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(
    async (offset: number, replace: boolean) => {
      if (!supabase) return;
      if (replace) setLoading(true);
      else setLoadingMore(true);
      setError(null);
      try {
        const { data, error } = await supabase.rpc(fn, {
          ...args,
          p_limit: pageSize,
          p_offset: offset,
        });
        if (error) throw error;
        const d = data as Array<T & { total?: number }>;
        const t = d.length ? Number(d[0].total ?? 0) : 0;
        setTotal(t);
        setRows((prev) => (replace ? d.map(stripTotal) : [...prev, ...d.map(stripTotal)]));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [fn, pageSize, args]
  );

  useEffect(() => {
    void load(0, true);
    setPage(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const loadMore = () => {
    if (loadingMore || rows.length >= total) return;
    const next = page + 1;
    setPage(next);
    void load(next * pageSize, false);
  };

  return { rows, total, page, loading, loadingMore, error, loadMore, setError, reload: () => load(0, true) };
}

/** Remove the total column — sometimes the RPC sends it too */
function stripTotal<T extends Record<string, unknown>>(row: T): T {
  const { total: _total, ...rest } = row as T & { total?: unknown };
  return rest as T;
}
