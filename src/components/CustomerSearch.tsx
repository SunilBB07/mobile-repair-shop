import { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { Customer } from '../lib/types';
import { getDataApi } from '../lib/data';

/** Existing customer search while typing + new customer create */
export function CustomerSearch({
  onPick,
  onCreate,
}: {
  onPick: (c: Customer) => void;
  onCreate: (name: string, mobile: string, address: string) => Promise<Customer>;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Customer[]>([]);
  const [showList, setShowList] = useState(false);
  const [newMode, setNewMode] = useState(false);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    if (!q.trim()) {
      setResults([]);
      return;
    }
    timer.current = window.setTimeout(async () => {
      try {
        setResults(await getDataApi().searchCustomers(q.trim()));
        setShowList(true);
      } catch {
        /* ignore */
      }
    }, 250);
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, [q]);

  const submitNew = async () => {
    setErr(null);
    if (!name.trim() || !mobile.replace(/\D/g, '')) {
      setErr('Name and mobile are both required');
      return;
    }
    setBusy(true);
    try {
      const c = await onCreate(name.trim(), mobile.replace(/\D/g, ''), address.trim());
      setNewMode(false);
      setQ('');
      setName(''); setMobile(''); setAddress('');
      setShowList(false);
      onPick(c);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save customer');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <input
        className="input"
        placeholder="Search by customer name or mobile…"
        value={q}
        onChange={(e) => { setQ(e.target.value); setNewMode(false); }}
        onFocus={() => { if (q.trim()) setShowList(true); }}
      />

      {showList && (results.length > 0 || newMode) && (
        <div className="absolute z-30 w-full mt-1 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden max-h-72 overflow-y-auto">
          {results.map((c) => (
            <button
              key={c.id}
              onClick={() => { onPick(c); setShowList(false); setQ(''); }}
              className="w-full text-left px-4 py-3 hover:bg-brand-50 flex justify-between items-center gap-2"
            >
              <span className="font-semibold">{c.name}</span>
              <span className="text-sm text-slate-500">{c.mobile}</span>
            </button>
          ))}
          {!newMode && (
            <button
              onClick={() => setNewMode(true)}
              className="w-full text-left px-4 py-3 hover:bg-brand-50 text-brand-700 font-semibold text-sm"
            >
              + New customer
            </button>
          )}
          {newMode && (
            <div className="p-4 border-t border-slate-100 space-y-2">
              <input className="input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
              <input className="input" placeholder="Mobile" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 15))} />
              <input className="input" placeholder="Address (optional)" value={address} onChange={(e) => setAddress(e.target.value)} />
              {err && <p className="text-sm text-rose-600 font-semibold"><AlertTriangle size={16} className="inline" /> {err}</p>}
              <button onClick={submitNew} disabled={busy} className="btn-primary w-full">
                {busy ? 'Saving…' : 'Save'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
