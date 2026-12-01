import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Button, Card, ErrorBanner, Spinner, ResponsiveTable } from '../components/ui';

interface BackupRow {
  id: string;
  backup_date: string;
  file_name: string;
  tables_count: number;
  row_count: number;
  created_at: string;
}

/** Tables jo backup mein shamil hain (owner full backup) */
const BACKUP_TABLES = [
  'jobs',
  'customers',
  'items',
  'suppliers',
  'invoices',
  'invoice_lines',
  'payments',
  'returns',
  'return_lines',
  'expenses',
  'purchases',
  'purchase_items',
  'stock_movements',
  'settings',
  'staff',
  'role_permissions',
  'audit_log',
];

function fmtDate(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Backup & Export — owner ke liye.
 * Pehla option: right now ek full JSON dump download (client-side, tables RLS-readable).
 * Dusra option: Cloudflare cron ki nightly backups ki list (private storage mein rahti hain).
 * Restore is not in the app — follow the README steps.
 */
export function BackupPage() {
  const [rows, setRows] = useState<BackupRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const { data, error } = await supabase.rpc('list_backups');
    if (error) {
      setError(error.message);
    } else {
      setRows(data as BackupRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Owner full backup — sab tables RLS check ke saath fetch karke ek JSON file */
  const downloadBackup = async () => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setProgress('Preparing backup…');
    try {
      const dump: Record<string, unknown[]> = {};
      for (const t of BACKUP_TABLES) {
        setProgress(`Preparing backup — ${t}…`);
        const { data, error } = await supabase.from(t).select('*');
        if (error) {
          setError(`${t}: ${error.message}`);
          setProgress(null);
          setBusy(false);
          return;
        }
        dump[t] = (data ?? []) as unknown[];
      }
      const stamp = new Date()
        .toLocaleDateString('en-CA')
        .replace(/-/g, '');
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mobile-repair-backup-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setProgress('Backup downloaded!');
    } finally {
      setBusy(false);
      setTimeout(() => setProgress(null), 4000);
    }
  };

  /** Nightly backup file download — signed URL (owner RLS select) */
  const downloadFile = async (fileName: string) => {
    if (!supabase) return;
    setError(null);
    try {
      const { data, error } = await supabase.storage.from('backups').createSignedUrl(fileName, 3600);
      if (error || !data?.signedUrl) {
        setError(error?.message || 'Could not create signed URL');
        return;
      }
      const a = document.createElement('a');
      a.href = data.signedUrl;
      a.download = fileName;
      a.click();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Backup &amp; Export</h1>
        <p className="text-sm text-slate-500">
          Backup for owners. The nightly backup runs automatically — last 30 rakhi jati hain. Restore
          not in the app — use the README steps.
        </p>
      </div>

      {error && <ErrorBanner message={error} />}
      {progress && (
        <div className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-700">{progress}</div>
      )}

      <Card>
        <h2 className="mb-2 font-semibold">Abhi backup lein</h2>
        <p className="mb-3 text-sm text-slate-500">
          JSON dump of all tables in one file. not a backup for the app, only to keep a record.
        </p>
        <Button onClick={downloadBackup} disabled={busy}>
          {busy ? 'Creating backup…' : 'Download backup now'}
        </Button>
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Automatic nightly backups</h2>
        <p className="mb-3 text-sm text-slate-500">
          The Cloudflare Worker cron creates a backup at night and stores it in private storage.
          Last 30 backups rahi jati hain.
        </p>
        {loading ? (
          <Spinner label="Loading backups…" />
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-400">
            The first nightly backup has not been created yet — it takes some time or the cron must be deployed.
          </p>
        ) : (
          <ResponsiveTable
            empty={<p className="py-4 text-center text-slate-400">No backups</p>}
            columns={[
              { key: 'date', label: 'Date', primary: true, render: (r) => fmtDate(r.backup_date) },
              { key: 'file', label: 'File', render: (r) => <span className="font-mono text-xs break-all">{r.file_name}</span> },
              { key: 'tables', label: 'Tables', render: (r) => r.tables_count },
              { key: 'rows', label: 'Rows', render: (r) => r.row_count },
              {
                key: 'action',
                label: 'Action',
                align: 'right',
                render: (r) => <Button size="sm" onClick={() => downloadFile(r.file_name)}>Download</Button>,
              },
            ]}
            rows={rows}
          />
        )}
      </Card>
    </div>
  );
}
