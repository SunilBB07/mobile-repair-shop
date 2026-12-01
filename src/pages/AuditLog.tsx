import { useCallback, useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Button, Card, EmptyState, ErrorBanner, Field, Spinner, ResponsiveTable } from '../components/ui';

interface AuditRow {
  total: string;
  id: string;
  user_email: string;
  action: string;
  entity: string;
  entity_id: string;
  detail: Record<string, unknown> | null;
  created_at: string;
}

const PAGE_SIZE = 25;

/** Audit log — only owners can view (RPC + RLS double check) */
export function AuditLogPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [userQ, setUserQ] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = useCallback(
    async (offset: number) => {
      if (!supabase) return;
      setLoading(true);
      setError(null);
      const { data, error } = await supabase.rpc('list_audit_log', {
        p_user_email: userQ,
        p_action: action,
        p_from: from || null,
        p_to: to || null,
        p_limit: PAGE_SIZE,
        p_offset: offset,
      });
      if (error) {
        setError(error.message);
        setRows([]);
        setTotal(0);
      } else {
        const d = data as AuditRow[];
        setRows(d);
        setTotal(d.length ? Number(d[0].total) : 0);
      }
      setLoading(false);
    },
    [userQ, action, from, to]
  );

  useEffect(() => {
    void load(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const search = () => {
    setPage(0);
    void load(0);
  };

  const reset = () => {
    setUserQ('');
    setAction('');
    setFrom('');
    setTo('');
    setPage(0);
    setTimeout(() => void load(0), 0);
  };

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Audit Log</h1>
        <p className="text-sm text-slate-500">
          All actions — filter by user, date and action. Owners only can view.
        </p>
      </div>

      <Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="User (email)">
            <input
              value={userQ}
              onChange={(e) => setUserQ(e.target.value)}
              placeholder="naam ya email ka hissa"
            />
          </Field>
          <Field label="Action">
            <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="example: job_create" />
          </Field>
          <Field label="From date">
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To date">
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <div className="flex gap-2">
          <Button onClick={search}>Search</Button>
          <Button variant="secondary" onClick={reset}>
            Reset
          </Button>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <Spinner label="Loading log…" />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState icon={<ClipboardList size={20} />} title="No records" sub="Change the filter to view" />
        </Card>
      ) : (
        <Card>
          <ResponsiveTable
            empty={<p className="py-4 text-center text-slate-400">No entries</p>}
            columns={[
              {
                key: 'time',
                label: 'Time',
                primary: true,
                render: (r) => (
                  <span className="whitespace-normal">
                    {fmtDate(r.created_at)} <span className="text-slate-400">{fmtTime(r.created_at)}</span>
                  </span>
                ),
              },
              { key: 'user', label: 'User', render: (r) => r.user_email || '-' },
              { key: 'action', label: 'Action', render: (r) => <span className="font-mono text-xs">{r.action}</span> },
              {
                key: 'entity',
                label: 'Entity',
                render: (r) => (
                  <span className="whitespace-normal">
                    {r.entity}
                    {r.entity_id ? ` · ${r.entity_id.slice(0, 8)}…` : ''}
                  </span>
                ),
              },
              {
                key: 'detail',
                label: 'Detail',
                render: (r) => (r.detail ? JSON.stringify(r.detail).slice(0, 80) : '-'),
              },
            ]}
            rows={rows}
          />

          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-slate-500">
              {total} entries · page {page + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page === 0}
                onClick={() => {
                  const np = page - 1;
                  setPage(np);
                  void load(np * PAGE_SIZE);
                }}
              >
                ← Pehla
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={(page + 1) * PAGE_SIZE >= total}
                onClick={() => {
                  const np = page + 1;
                  setPage(np);
                  void load(np * PAGE_SIZE);
                }}
              >
                Agla →
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
