import { useEffect, useState } from 'react';
import { LockIcon, Phone, Store } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Supplier } from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { Button, Card, ErrorBanner, Skeleton, EmptyState, Modal, Field } from '../components/ui';

export function SuppliersPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const [suppliers, setSuppliers] = useState<Supplier[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const load = async () => {
    setError(null);
    try {
      if (isOwner) {
        setSuppliers(await getDataApi().listSuppliers());
      } else {
        setSuppliers([]);
        setError('Only owners can view suppliers');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load suppliers');
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [isOwner]);

  if (!isOwner) {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
        <h1 className="text-xl font-extrabold mb-4"><Store size={18} className="inline" /> Suppliers</h1>
        <EmptyState icon={<LockIcon size={20} />} title="Only owners can view suppliers" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <header className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-extrabold"><Store size={18} className="inline" /> Suppliers</h1>
        <Button size="sm" onClick={() => setShowForm(true)}>＋ Naya supplier</Button>
      </header>

      {error && <ErrorBanner message={error} />}

      {suppliers === null ? (
        <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : suppliers.length === 0 ? (
        <EmptyState icon={<Store size={20} />} title="No suppliers" sub="Create your first supplier" />
      ) : (
        <div className="space-y-3">
          {suppliers.map((s) => (
            <Link key={s.id} to={`/suppliers/${s.id}`}>
              <Card className="active:scale-[0.99] transition">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-extrabold">{s.name}</p>
                    <p className="text-xs text-slate-500">{s.shop_name || ''} {s.city ? `· ${s.city}` : ''}</p>
                    <p className="text-xs text-slate-500 mt-0.5"><Phone size={14} className="inline" /> {s.mobile}{s.whatsapp ? ` · <Mail size={14} className="inline" /> ${s.whatsapp}` : ''}</p>
                  </div>
                  <span className="text-xs font-semibold text-brand-700 shrink-0">→ Dekhein</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {showForm && (
        <SupplierForm
          onCancel={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); load(); }}
        />
      )}
    </div>
  );
}

function SupplierForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [mobile, setMobile] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [city, setCity] = useState('');
  const [gstin, setGstin] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (!name.trim()) { setError('Enter the supplier name'); return; }
    if (!mobile.trim()) { setError('Enter the mobile number'); return; }
    setBusy(true);
    try {
      await getDataApi().createSupplier({
        name: name.trim(), shop_name: shopName.trim() || null, mobile: mobile.trim(),
        whatsapp: whatsapp.trim() || null, city: city.trim() || null,
        gstin: gstin.trim() || null, notes: notes.trim() || null,
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save supplier');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="＋ Naya supplier" onClose={onCancel}>
      <ErrorBanner message={error || ''} />
      <Field label="Supplier naam *"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Shop name"><input className="input" value={shopName} onChange={(e) => setShopName(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mobile *"><input className="input" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="9XXXXXXXXX" /></Field>
        <Field label="WhatsApp"><input className="input" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="919XXXXXXXXX" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="City"><input className="input" value={city} onChange={(e) => setCity(e.target.value)} /></Field>
        <Field label="GSTIN (optional)"><input className="input" value={gstin} onChange={(e) => setGstin(e.target.value)} /></Field>
      </div>
      <Field label="Notes"><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <div className="flex gap-2">
        <Button onClick={submit} disabled={busy} className="flex-1">{busy ? 'Saving…' : 'Create supplier'}</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </Modal>
  );
}
