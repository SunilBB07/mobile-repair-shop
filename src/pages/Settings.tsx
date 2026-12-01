import { useEffect, useState } from 'react';
import { Boxes, Hash, MessageCircle, Settings, SlidersHorizontal, Store, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { getDataApi } from '../lib/data';
import { Button, Card, ErrorBanner, Field, Spinner } from '../components/ui';

/**
 * Settings — owner ke liye (Phase 6).
 * Shop profile, numbering, warranty, terms, print size, WhatsApp templates,
 * toggles, and My account (password, sessions, sign out everywhere).
 * Staff management is a separate page: /staff.
 */
export function SettingsPage() {
  const { user, signOut } = useAuth();
  const [s, setS] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /* My account */
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwOk, setPwOk] = useState<string | null>(null);

  useEffect(() => {
    getDataApi()
      .getSettings()
      .then((all) => setS(all))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const set = (k: string, v: string) => setS((prev) => ({ ...prev, [k]: v }));

  const save = async (keys: string[], msg = 'Settings saved') => {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      await Promise.all(keys.map((k) => getDataApi().saveSetting(k, s[k])));
      setOk(msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save settings');
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    setPwError(null);
    setPwOk(null);
    if (pwNew.length < 6) {
      setPwError('New password must be at least 6 characters');
      return;
    }
    if (pwNew !== pwConfirm) {
      setPwError('Passwords do not match');
      return;
    }
    setPwBusy(true);
    try {
      const { error } = await supabase!.auth.updateUser({ password: pwNew });
      if (error) {
        setPwError('Password change failed — ' + (error.message || 'try again'));
        return;
      }
      setPwOk('Password changed — use the new password at your next login');
      setPwNew('');
      setPwConfirm('');
    } catch (e) {
      setPwError(e instanceof Error ? e.message : 'Server error');
    } finally {
      setPwBusy(false);
    }
  };

  const signOutEverywhere = async () => {
    if (!confirm('Sign out of all devices? You will need to sign in again.')) return;
    setPwError(null);
    setPwOk(null);
    try {
      await supabase!.auth.signOut();
      await signOut();
    } catch (e) {
      setPwError(e instanceof Error ? e.message : 'Sign out failed');
    }
  };

  if (user?.role !== 'owner') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="p-6 text-center">
          <p className="text-sm text-slate-500">This screen is for owners only.</p>
        </Card>
      </div>
    );
  }

  if (loading) return <Spinner label="Loading settings…" />;

  return (
    <div className="min-h-screen p-4 max-w-lg mx-auto">
      <h1 className="text-xl font-extrabold text-slate-800 mb-4"><Settings size={16} className="inline" />️ Settings</h1>

      {error && <ErrorBanner message={error} />}
      {ok && (
        <div className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700 font-semibold mb-4">
          {ok}
        </div>
      )}

      {/* ---- Shop profile ---- */}
      <Card className="p-6 mb-4">
        <h2 className="text-base font-bold text-slate-700 mb-3"><Store size={18} className="inline" /> Shop profile</h2>
        <div className="space-y-3">
          <Field label="Shop logo URL (HTTPS or /icon.svg)">
            <input className="input" value={s.shop_logo || ''} onChange={(e) => set('shop_logo', e.target.value)} />
          </Field>
          <Field label="Shop name">
            <input className="input" value={s.shop_name || ''} onChange={(e) => set('shop_name', e.target.value)} />
          </Field>
          <Field label="Address">
            <textarea
              className="input"
              rows={2}
              value={s.shop_address || ''}
              onChange={(e) => set('shop_address', e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3 min-w-0">
            <Field label="Phone">
              <input
                className="input"
                inputMode="tel"
                value={s.shop_phone || ''}
                onChange={(e) => set('shop_phone', e.target.value.replace(/[^\d+]/g, ''))}
              />
            </Field>
            <Field label="WhatsApp">
              <input
                className="input"
                inputMode="tel"
                value={s.shop_whatsapp || ''}
                onChange={(e) => set('shop_whatsapp', e.target.value.replace(/[^\d+]/g, ''))}
              />
            </Field>
          </div>
          <Field label="UPI ID (optional)" hint="Used in payment reminder templates">
            <input className="input" value={s.shop_upi_id || ''} onChange={(e) => set('shop_upi_id', e.target.value)} />
          </Field>
          <Field label="GSTIN (optional)" hint="If left blank, bill of supply">
            <input className="input" value={s.gst_in || ''} onChange={(e) => set('gst_in', e.target.value)} />
          </Field>
          <Button
            className="w-full"
            onClick={() =>
              save(['shop_name', 'shop_address', 'shop_phone', 'shop_whatsapp', 'shop_upi_id', 'gst_in', 'shop_logo'], 'Shop profile saved')
            }
            disabled={busy}
          >
            Save Profile
          </Button>
        </div>
      </Card>

      {/* ---- Numbering & repair terms ---- */}
      <Card className="p-6 mb-4">
        <h2 className="text-base font-bold text-slate-700 mb-3"><Hash size={18} className="inline" /> Numbering &amp; repair</h2>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 min-w-0">
            <Field label="Job no prefix">
              <input className="input" maxLength={4} value={s.prefix_job || 'OM'} onChange={(e) => set('prefix_job', e.target.value)} />
            </Field>
            <Field label="Invoice prefix">
              <input className="input" maxLength={4} value={s.prefix_invoice || 'INV'} onChange={(e) => set('prefix_invoice', e.target.value)} />
            </Field>
            <Field label="Credit note prefix">
              <input className="input" maxLength={4} value={s.prefix_credit_note || 'CN'} onChange={(e) => set('prefix_credit_note', e.target.value)} />
            </Field>
            <Field label="Purchase prefix">
              <input className="input" maxLength={4} value={s.prefix_purchase || 'PU'} onChange={(e) => set('prefix_purchase', e.target.value)} />
            </Field>
          </div>
          <Field label="Default warranty (days)" hint="Job card par default warranty days">
            <input
              type="number"
              className="input"
              value={s.default_warranty_days || '30'}
              onChange={(e) => set('default_warranty_days', e.target.value)}
            />
          </Field>
          <Field label="Job card terms" hint="Shown on the printed job card">
            <textarea
              className="input"
              rows={3}
              value={s.job_card_terms || ''}
              onChange={(e) => set('job_card_terms', e.target.value)}
            />
          </Field>
          <Field label="Print size">
            <select className="input" value={s.print_size || 'a4'} onChange={(e) => set('print_size', e.target.value)}>
              <option value="a4">A4</option>
              <option value="80mm">80mm</option>
              <option value="58mm">58mm</option>
            </select>
          </Field>
          <Button
            className="w-full"
            onClick={() =>
              save(
                ['prefix_job', 'prefix_invoice', 'prefix_credit_note', 'prefix_purchase', 'default_warranty_days', 'job_card_terms', 'print_size'],
                'Numbering & repair settings saved'
              )
            }
            disabled={busy}
          >
            Save Numbering
          </Button>
        </div>
      </Card>

      {/* ---- WhatsApp templates (wa.me only, no auto-send) ---- */}
      <Card className="p-6 mb-4">
        <h2 className="text-base font-bold text-slate-700 mb-1"><MessageCircle size={14} className="inline" /> WhatsApp templates</h2>
        <p className="text-xs text-slate-400 mb-3">
          Placeholders: {'{name}'}, {'{job_no}'}, {'{amount}'}, {'{date}'}. wa.me link only — no auto-send.
        </p>
        <div className="space-y-3">
          {[
            ['wa_template_received', 'Received — job accept kiya'],
            ['wa_template_ready', 'Ready — the job is ready'],
            ['wa_template_delivered', 'Delivered — job deliver kiya'],
            ['wa_template_due', 'Due — payment is pending'],
          ].map(([key, label]) => (
            <Field key={key} label={label}>
              <textarea
                className="input font-mono text-sm"
                rows={2}
                value={s[key] || ''}
                onChange={(e) => set(key, e.target.value)}
              />
            </Field>
          ))}
          <Button
            className="w-full"
            onClick={() => save(['wa_template_received', 'wa_template_ready', 'wa_template_delivered', 'wa_template_due'], 'Templates saved')}
            disabled={busy}
          >
            Save Templates
          </Button>
        </div>
      </Card>

      {/* ---- Toggles ---- */}
      <Card className="p-6 mb-4">
        <h2 className="text-base font-bold text-slate-700 mb-3"><SlidersHorizontal size={18} className="inline" /> Toggles</h2>
        <div className="space-y-3">
          <label className="flex items-center justify-between text-sm font-semibold">
            <span>Negative stock allowed</span>
            <input
              type="checkbox"
              checked={s.allow_negative_stock === 'true'}
              onChange={(e) => set('allow_negative_stock', e.target.checked ? 'true' : 'false')}
            />
          </label>
          <Field label="Staff discount limit ₹" hint="0 = no limit">
            <input
              type="number"
              className="input"
              value={s.staff_discount_limit ?? '10'}
              onChange={(e) => set('staff_discount_limit', e.target.value)}
            />
          </Field>
          <label className="flex items-center justify-between text-sm font-semibold">
            <span>Staff rate edit allowed</span>
            <input
              type="checkbox"
              checked={s.staff_rate_edit === 'true'}
              onChange={(e) => set('staff_rate_edit', e.target.checked ? 'true' : 'false')}
            />
          </label>
          <Button
            className="w-full"
            onClick={() => save(['allow_negative_stock', 'staff_discount_limit', 'staff_rate_edit'], 'Toggles saved')}
            disabled={busy}
          >
            Save Toggles
          </Button>
        </div>
      </Card>

      {/* ---- Inventory lists: categories per type + brands ---- */}
      <Card className="p-6 mb-4">
        <h2 className="text-base font-bold text-slate-700 mb-3"><Boxes size={18} className="inline" /> Inventory lists</h2>
        <p className="text-xs text-slate-400 mb-3">
          Categories shown under each item type tab, and the brand filter list. One item per row, comma separated.
        </p>
        <div className="space-y-3">
          <Field label="Spare Parts categories" hint="Display, Battery, Charging port…">
            <textarea className="input font-mono text-sm" rows={2} value={s.item_cat_spare || ''} onChange={(e) => set('item_cat_spare', e.target.value)} />
          </Field>
          <Field label="Accessories categories" hint="Charger, Cable, Cover…">
            <textarea className="input font-mono text-sm" rows={2} value={s.item_cat_accessory || ''} onChange={(e) => set('item_cat_accessory', e.target.value)} />
          </Field>
          <Field label="Tools categories">
            <textarea className="input font-mono text-sm" rows={2} value={s.item_cat_tool || ''} onChange={(e) => set('item_cat_tool', e.target.value)} />
          </Field>
          <Field label="Other categories">
            <textarea className="input font-mono text-sm" rows={2} value={s.item_cat_other || ''} onChange={(e) => set('item_cat_other', e.target.value)} />
          </Field>
          <Field label="Brand list" hint="Vivo, Oppo, Samsung… — shown in the brand filter">
            <textarea className="input font-mono text-sm" rows={2} value={s.item_brands || ''} onChange={(e) => set('item_brands', e.target.value)} />
          </Field>
          <Button
            className="w-full"
            onClick={() => save(['item_cat_spare', 'item_cat_accessory', 'item_cat_tool', 'item_cat_other', 'item_brands'], 'Inventory lists saved')}
            disabled={busy}
          >
            Save Inventory lists
          </Button>
        </div>
      </Card>

      {/* ---- My account ---- */}
      <Card className="p-6 mb-4">
        <h2 className="text-base font-bold text-slate-700 mb-1"><User size={18} className="inline" /> My account</h2>
        <p className="text-xs text-slate-400 mb-3">{user?.email}</p>
        <div className="space-y-3">
          {pwError && <ErrorBanner message={pwError} />}
          {pwOk && (
            <div className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700 font-semibold">
              {pwOk}
            </div>
          )}
          <Field label="New password" hint="At least 6 characters">
            <input
              className="input font-mono"
              type="password"
              value={pwNew}
              onChange={(e) => setPwNew(e.target.value)}
            />
          </Field>
          <Field label="Confirm password">
            <input
              className="input font-mono"
              type="password"
              value={pwConfirm}
              onChange={(e) => setPwConfirm(e.target.value)}
            />
          </Field>
          <Button className="w-full" onClick={changePassword} disabled={pwBusy}>
            {pwBusy ? 'Changing…' : 'Change password'}
          </Button>
          <Button className="w-full" variant="danger" onClick={signOutEverywhere}>
            Sign out everywhere
          </Button>
        </div>
      </Card>

      <p className="text-center text-xs text-slate-400 pb-4">
        Staff manage: <a className="text-brand-700" href="/staff">/staff</a> · Backup:{' '}
        <a className="text-brand-700" href="/backup">/backup</a>
      </p>
    </div>
  );
}
