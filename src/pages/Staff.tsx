import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Button, Card, ErrorBanner, Field, Modal, Spinner, ResponsiveTable } from '../components/ui';

interface StaffRow {
  id: string;
  email: string;
  name: string;
  phone: string;
  role: string;
  active: boolean;
  can_login: boolean;
  created_at: string;
}

interface PermRow {
  permission: string;
  label: string;
  allowed: boolean;
}

/** Permission matrix — only owners can edit */
const PERMISSIONS: { key: string; label: string }[] = [
  { key: 'jobs_create', label: 'Create new job' },
  { key: 'jobs_edit', label: 'Edit job details' },
  { key: 'jobs_status_change', label: 'Change job status' },
  { key: 'jobs_assign', label: 'Assign job technician' },
  { key: 'discount_give', label: 'Give discount' },
  { key: 'rates_edit', label: 'Edit item rates' },
  { key: 'billing_create', label: 'Create bill' },
  { key: 'payment_collect', label: 'Record payments' },
  { key: 'returns_cancel', label: 'Return / cancel bill' },
  { key: 'inventory_edit', label: 'Add / edit items' },
  { key: 'purchases_manage', label: 'Manage purchases' },
  { key: 'expenses_manage', label: 'Manage expenses' },
  { key: 'reports_view', label: 'View reports' },
  { key: 'profit_view', label: 'View profit' },
  { key: 'buy_price_view', label: 'View buy price' },
  { key: 'delete_anything', label: 'Delete anything' },
  { key: 'staff_manage', label: 'Add / manage staff' },
];

const ROLES: { key: string; label: string }[] = [
  { key: 'manager', label: 'Manager' },
  { key: 'technician', label: 'Technician' },
  { key: 'counter', label: 'Counter' },
];

/**
 * Staff and role administration for owners.
 * Add staff: Edge Function "invite-staff" (Admin API, not a raw INSERT).
 * Roles and permissions are controlled here; enforcement is in RLS + RPCs.
 */
export function StaffPage() {
  const [rows, setRows] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // invite form
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('counter');

  // edit modal
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState('counter');
  const [editCanLogin, setEditCanLogin] = useState(true);

  // permission matrix
  const [permRole, setPermRole] = useState('manager');
  const [perms, setPerms] = useState<PermRow[]>([]);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    const { data, error } = await supabase.rpc('list_staff_admin');
    if (error) {
      setError(error.message);
    } else {
      setRows(data as StaffRow[]);
    }
    setLoading(false);
  }, []);

  const loadPerms = useCallback(async (r: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('role_permissions')
      .select('permission, allowed')
      .eq('role', r);
    if (error) {
      setError(error.message);
      return;
    }
    const seen = new Set((data as { permission: string }[]).map((d) => d.permission));
    setPerms(PERMISSIONS.map((p) => ({ permission: p.key, label: p.label, allowed: seen.has(p.key) })));
  }, []);

  useEffect(() => {
    void load();
    void loadPerms(permRole);
  }, [load, loadPerms, permRole]);

  const invite = async () => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke('invite-staff', {
        body: { email, name, phone, role },
      });
      if (fnErr) {
        // Map the Edge Function error to a clear English message.
        const detail = String(fnErr.message || '');
        const status = (fnErr as { status?: number }).status;
        if (status === 401) {
          setError('Please sign in to add staff.');
        } else if (status === 403) {
          setError('You do not have permission to add staff.');
        } else if (/deploy|not found|404|function/i.test(detail)) {
          setError(
            `Edge Function "invite-staff" is not deployed. Create ${email} via Supabase > Authentication > Users > Add user (tick Auto Confirm User), then refresh this page.`,
          );
        } else if (/already|exists|registered/i.test(detail)) {
          setError(`This email already has an account — it was linked to the staff account.`);
        } else {
          setError('Could not add staff. Please check the details and try again.');
        }
        return;
      }
      const result = data as { message?: string; action?: string } | null;
      setOk(
        (result && result.message) ||
          `New staff invited — a confirmation link was sent to ${email}.`,
      );
      setEmail('');
      setName('');
      setPhone('');
      setRole('counter');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (s: StaffRow) => {
    setEditId(s.id);
    setEditName(s.name);
    setEditPhone(s.phone);
    setEditRole(s.role);
    setEditCanLogin(s.can_login);
  };

  const saveEdit = async () => {
    if (!supabase || !editId) return;
    setBusy(true);
    setError(null);
    setOk(null);
    const { error: e } = await supabase.rpc('update_staff', {
      p_staff_id: editId,
      p_name: editName,
      p_phone: editPhone,
      p_role: editRole,
      p_active: true,
    });
    if (e) {
      setError(e.message);
    } else {
      const { error: l2 } = await supabase.rpc('set_staff_can_login', {
        p_id: editId,
        p_can_login: editCanLogin,
      });
      if (l2) setError(l2.message);
      else setOk('Staff details saved');
      await load();
    }
    setBusy(false);
  };

  const deactivate = async (s: StaffRow) => {
    if (!supabase) return;
    if (!confirm(`Deactivate ${s.name}? Login will also be blocked.`)) return;
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.rpc('update_staff', {
      p_staff_id: s.id,
      p_name: s.name,
      p_phone: s.phone,
      p_role: s.role,
      p_active: false,
    });
    if (e) {
      setError(e.message);
    } else {
      setOk(`${s.name} deactivated — login blocked`);
      await load();
    }
    setBusy(false);
  };

  const togglePerm = async (p: PermRow) => {
    if (!supabase) return;
    const { error: e } = await supabase.rpc('update_role_permission', {
      p_role: permRole,
      p_permission: p.permission,
      p_allowed: !p.allowed,
    });
    if (e) {
      setError(e.message);
      return;
    }
    setPerms((prev) => prev.map((x) => (x.permission === p.permission ? { ...x, allowed: !x.allowed } : x)));
  };

  if (loading) return <Spinner label="Loading staff…" />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Staff &amp; Roles</h1>
        <p className="text-sm text-slate-500">
          Only owners can add/edit staff. Permissions are enforced by RLS and RPCs.
        </p>
      </div>

      {error && <ErrorBanner message={error} />}
      {ok && (
        <div className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">{ok}</div>
      )}

      <Card>
        <h2 className="mb-3 font-semibold">Add New Staff</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Email">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@example.com"
            />
          </Field>
          <Field label="Name">
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Phone">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91..." />
          </Field>
          <Field label="Role">
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="mt-3">
          <Button onClick={invite} disabled={busy || !email || !name}>
            {busy ? 'Sending…' : 'Invite'}
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Staff list</h2>
        <ResponsiveTable
          empty={<p className="py-4 text-center text-slate-400">No staff</p>}
          columns={[
            { key: 'name', label: 'Name', primary: true, render: (s) => s.name },
            { key: 'email', label: 'Email', render: (s) => s.email },
            { key: 'phone', label: 'Phone', render: (s) => s.phone || '-' },
            { key: 'role', label: 'Role', render: (s) => <span className={`badge badge-${s.role}`}>{s.role}</span> },
            {
              key: 'login',
              label: 'Login',
              render: (s) =>
                s.can_login ? <span className="text-green-600">Active</span> : <span className="text-red-500">Blocked</span>,
            },
            {
              key: 'actions',
              label: 'Actions',
              align: 'right',
              render: (s) => (
                <div className="flex gap-1.5 justify-end items-center">
                  <Button size="sm" onClick={() => openEdit(s)}>
                    Edit
                  </Button>
                  {s.role !== 'owner' && s.active && (
                    <Button size="sm" variant="danger" onClick={() => deactivate(s)} disabled={busy}>
                      Deactivate
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
          rows={rows}
        />
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Permission matrix</h2>
        <p className="mb-3 text-sm text-slate-500">
          The owner can toggle permissions at will — the UI does not hide it, the DB enforces it.
        </p>
        <div className="mb-3 flex gap-2">
          {ROLES.map((r) => (
            <Button
              key={r.key}
              size="sm"
              variant={permRole === r.key ? 'primary' : 'secondary'}
              onClick={() => setPermRole(r.key)}
            >
              {r.label}
            </Button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {perms.map((p) => (
            <label key={p.permission} className="flex items-center justify-between rounded-lg border px-3 py-2">
              <span className="text-sm">{p.label}</span>
              <input
                type="checkbox"
                checked={p.allowed}
                onChange={() => togglePerm(p)}
                className="h-4 w-4"
              />
            </label>
          ))}
        </div>
      </Card>

      {editId && (
        <Modal title="Staff edit" onClose={() => setEditId(null)}>
          <div className="grid gap-3">
            <Field label="Name">
              <input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </Field>
            <Field label="Phone">
              <input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
            </Field>
            <Field label="Role">
              <select value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                {ROLES.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editCanLogin}
                onChange={(e) => setEditCanLogin(e.target.checked)}
                className="h-4 w-4"
              />
              Login allowed
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditId(null)}>
                Close
              </Button>
              <Button onClick={saveEdit} disabled={busy}>
                Save
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
