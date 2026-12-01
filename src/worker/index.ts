/**
 * Mobile Repair Shop Manager — Cloudflare Worker
 * 1. Serves the built SPA (dist/) via the wrangler ASSETS binding
 * 2. Nightly cron (02:15 IST): full JSON backup → Supabase Storage private
 *    bucket "backups", backups table record, last 30 kept
 *
 * Env vars (wrangler vars / secrets):
 *   SUPABASE_URL          — e.g. https://YOUR-PROJECT-REF.supabase.co
 *   SUPABASE_SERVICE_KEY  — service role key (secret, never in repo)
 */

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  ASSETS: Fetcher;
}

interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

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

/** Nightly backup cron entry point */
export async function handleCron(env: Env, _ctx: ExecutionContext): Promise<Response> {
  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = `backup-${stamp}.json`;

  const headers = new Headers({
    apikey: env.SUPABASE_SERVICE_KEY,
    'Content-Type': 'application/json',
  });

  const dump: Record<string, unknown[]> = {};
  let totalRows = 0;

  for (const table of BACKUP_TABLES) {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}?select=*`, { headers });
    if (!res.ok) continue; // table missing → skip, baki chale
    const rows = (await res.json()) as unknown[];
    dump[table] = rows;
    totalRows += rows.length;
  }

  const payload = JSON.stringify(dump);

  // Upload to Supabase Storage private bucket "backups" (service key)
  let stored = 'db-record-only';
  const up = await fetch(`${env.SUPABASE_URL}/storage/v1/object/backups/${fileName}`, {
    method: 'POST',
    headers,
    body: payload,
  });
  stored = up.ok ? 'storage' : `storage-failed(${up.status})`;

  // backups table record
  await fetch(`${env.SUPABASE_URL}/rest/v1/backups`, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      backup_date: stamp,
      file_name: fileName,
      tables_count: Object.keys(dump).length,
      row_count: totalRows,
    }),
  });

  // keep last 30 — delete older
  await fetch(
    `${env.SUPABASE_URL}/rest/v1/backups?select=id&order=backup_date.desc&limit=9999`,
    { headers }
  )
    .then((r) => r.json() as Promise<Array<{ id: string }>>)
    .then((all) => {
      const stale = all.slice(30);
      if (stale.length === 0) return;
      return fetch(`${env.SUPABASE_URL}/rest/v1/backups?id=in.(${stale.map((s) => s.id).join(',')})`, {
        method: 'DELETE',
        headers,
      });
    })
    .catch(() => {});

  return new Response(
    JSON.stringify({ ok: true, file: fileName, tables: Object.keys(dump).length, rows: totalRows, stored }),
    { headers: { 'Content-Type': 'application/json' } }
  );
}

/** Worker entry — assets + cron */
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const cron = request.headers.get('cf-cron') || '';
    if (cron === '15 2 * * *') {
      return handleCron(env, ctx);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Service running', { headers: { 'Content-Type': 'text/plain' } });
  },
};
