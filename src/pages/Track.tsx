import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, Phone, Satellite, Search, Wrench } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import {
  trackUrl, statusStyle, statusMessage,
  type TrackData, type TrackStep,
} from '../lib/track';
import { fmtDate, money } from '../lib/format';
import { Button, Card } from '../components/ui';

type Phase = 'loading' | 'form' | 'found' | 'notfound' | 'expired' | 'blocked' | 'network';

/**
 * /track — public tracking page (bina login).
 * (a) /track?token=... → direct job
 * (b) Job No + mobile last 4 form
 * Shows only safe fields — never customer data.
 */
export function TrackPage() {
  const [params, setParams] = useSearchParams();
  const [phase, setPhase] = useState<Phase>('loading');
  const [data, setData] = useState<TrackData | null>(null);
  const [jobNo, setJobNo] = useState('');
  const [last4, setLast4] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);
  const token = params.get('token') || '';
  const lastRun = useRef(0);

  const run = useCallback(async (tok: string, jn: string, l4: string) => {
    setPhase('loading');
    setFormErr(null);
    if (supabase === null) {
      setPhase('network');
      return;
    }
    const { data, error } = tok
      ? await supabase.rpc('track_by_token', { p_token: tok })
      : await supabase.rpc('track_by_job', { p_job_no: jn, p_last4: l4 });
    if (error) {
      setPhase('network');
      return;
    }
    lastRun.current = Date.now();
    setData(data as TrackData);
    if (!data?.found) {
      setPhase(data?.blocked ? 'blocked' : 'notfound');
    } else if (data?.expired) {
      setPhase('expired');
    } else {
      setPhase('found');
    }
  }, []);

  // (a) token present → direct job
  useEffect(() => {
    if (token) run(token, '', '');
    else setPhase('form');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Auto refresh every 60s (only while the job is open)
  useEffect(() => {
    if (phase !== 'found') return;
    const t = setInterval(() => {
      if (Date.now() - lastRun.current < 55000) return;
      if (token) run(token, '', '');
    }, 60000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, token]);

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const jn = jobNo.trim().toUpperCase();
    if (!/^OM-\d{4}$/.test(jn)) {
      setFormErr('Job no should be in OM-1234 format');
      return;
    }
    if (!/^\d{4}$/.test(last4.trim())) {
      setFormErr('Enter the last 4 mobile digits');
      return;
    }
    setParams({});
    run('', jn, last4.trim());
  };

  const waLink = (msg: string) => {
    const phone = data?.shop?.phone || '+919XXXXXXXXX';
    window.open(`https://wa.me/${phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  // ---- render states ----
  const shop = data?.shop;

  if (phase === 'loading') {
    return (
      <Shell shopName={shop?.name}>
        <div className="text-center py-10 text-slate-400 text-sm">Loading status…</div>
      </Shell>
    );
  }

  if (phase === 'network') {
    return (
      <Shell shopName={shop?.name}>
        <div className="text-center py-10">
          <div className="text-4xl mb-3"><Satellite size={40} /></div>
          <p className="text-slate-600 font-semibold">Network issue</p>
          <p className="text-sm text-slate-400 mt-1">Check your internet, then try again.</p>
          <Button className="mt-4" onClick={() => (token ? run(token, '', '') : setPhase('form'))}>
            Try again
          </Button>
        </div>
      </Shell>
    );
  }

  if (phase === 'form') {
    return (
      <Shell shopName={shop?.name}>
        <div className="text-center py-6">
          <div className="text-4xl mb-3"><Search size={24} className="inline" /></div>
          <p className="text-slate-600 font-semibold">Check job status</p>
          <p className="text-sm text-slate-400 mt-1">Enter Job No + the last 4 digits of mobile</p>
          <TrackForm jobNo={jobNo} setJobNo={setJobNo} last4={last4} setLast4={setLast4} formErr={formErr} onSubmit={submitForm} />
        </div>
      </Shell>
    );
  }

  if (phase === 'notfound' || phase === 'blocked') {
    return (
      <Shell shopName={shop?.name}>
        <div className="text-center py-10">
          <div className="text-4xl mb-3"><Search size={24} className="inline" /></div>
          <p className="text-slate-600 font-semibold">Job not found, check the details</p>
          <p className="text-sm text-slate-400 mt-1">
            QR scanned or Job No + last 4 mobile correct, showkhein.
          </p>
          {!token && (
            <TrackForm jobNo={jobNo} setJobNo={setJobNo} last4={last4} setLast4={setLast4} formErr={formErr} onSubmit={submitForm} />
          )}
        </div>
      </Shell>
    );
  }

  if (phase === 'expired') {
    return (
      <Shell shopName={shop?.name}>
        <div className="text-center py-10">
          <div className="text-4xl mb-3">⏳</div>
          <p className="text-slate-600 font-semibold">This job is closed, contact the shop</p>
          {shop && (
            <div className="mt-4 space-y-2 text-sm">
              <p className="text-slate-500">{shop.address}</p>
              <a className="block btn-primary" href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`}><Phone size={14} className="inline" /> Call {shop.phone}</a>
            </div>
          )}
        </div>
      </Shell>
    );
  }

  // phase === 'found'
  if (!data) return null;
  const { label, cls } = statusStyle(data.status);
  const special = statusMessage(data.status);
  const timeline: TrackStep[] = data.timeline || [];
  const warranty = data.warranty_days || 0;

  return (
    <Shell shopName={shop?.name}>
      <div className="space-y-4">
        {/* status header */}
        <Card>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-slate-400">Job No</p>
              <p className="text-lg font-extrabold text-slate-800">{data.job_no}</p>
            </div>
            <span className={`badge ${cls} text-sm px-4 py-2`}>{label}</span>
          </div>
          {data.brand || data.model ? (
            <p className="text-sm text-slate-600 mt-2">
              {[data.brand, data.model].filter(Boolean).join(' ')}
            </p>
          ) : null}
          {special && (
            <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-700 font-semibold">
              {special}
            </div>
          )}
        </Card>

        {/* timeline */}
        {timeline.length > 0 && (
          <Card>
            <h2 className="font-bold text-slate-700 mb-3">Status timeline</h2>
            <ol className="space-y-3">
              {timeline.map((s, i) => (
                <li key={i} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={`w-3 h-3 rounded-full ${i === timeline.length - 1 ? 'bg-emerald-500' : 'bg-slate-300'}`}
                    />
                    {i < timeline.length - 1 && <span className="w-0.5 flex-1 bg-slate-200 mt-1" />}
                  </div>
                  <div>
                    <p className={`text-sm font-semibold ${i === timeline.length - 1 ? 'text-slate-800' : 'text-slate-500'}`}>
                      {s.step}
                    </p>
                    <p className="text-xs text-slate-400">{fmtDate(s.at)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        )}

        {/* charges */}
        <Card>
          <h2 className="font-bold text-slate-700 mb-2">Charges</h2>
          <dl className="space-y-1.5 text-sm">
            <Row k="Estimate" v={money(data.estimate || 0)} />
            <Row k="Advance" v={money(data.advance || 0)} />
            <Row k="Baki raha" v={money(data.amount_due || 0)} bold />
            {data.expected_delivery && (
              <Row k="Expected delivery" v={fmtDate(data.expected_delivery)} />
            )}
            {warranty > 0 && (
              <Row
                k="Warranty"
                v={
                  data.delivered_at
                    ? `${warranty} days after delivery`
                    : `${warranty} days on delivery`
                }
              />
            )}
          </dl>
        </Card>

        {/* shop contact */}
        {shop && (
          <Card>
            <h2 className="font-bold text-slate-700 mb-2">Dukaan se sampark</h2>
            <p className="text-sm text-slate-600 mb-1">{shop.name}</p>
            <p className="text-xs text-slate-400 mb-3">{shop.address}</p>
            <div className="grid grid-cols-2 gap-2">
              <a className="btn-primary text-center" href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`}>
                <Phone size={14} className="inline" /> Call
              </a>
              <button
                className="btn-secondary text-center"
                onClick={() => waLink(`Check the status of job ${data.job_no}`)}
              >
                <MessageCircle size={14} className="inline" /> WhatsApp
              </button>
            </div>
          </Card>
        )}

        <p className="text-center text-xs text-slate-400">
          Status refreshes every 60 seconds · {trackUrl().replace('/track', '')}
        </p>
      </div>
    </Shell>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className="flex justify-between">
      <dt className="text-slate-500">{k}</dt>
      <dd className={`${bold ? 'font-bold text-slate-800' : 'text-slate-700'}`}>{v}</dd>
    </div>
  );
}

function Shell({ children, shopName }: { children: React.ReactNode; shopName?: string }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-md mx-auto p-4 pt-6">
        <div className="text-center mb-4">
          <div className="text-3xl mb-1"><Wrench size={40} /></div>
          <h1 className="text-lg font-extrabold text-slate-800">{shopName || 'Mobile Repair Shop'}</h1>
          <p className="text-xs text-slate-400">Repair status tracking</p>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Job No + last 4 mobile form — used on /track */
function TrackForm({
  jobNo, setJobNo, last4, setLast4, formErr, onSubmit,
}: {
  jobNo: string;
  setJobNo: (v: string) => void;
  last4: string;
  setLast4: (v: string) => void;
  formErr: string | null;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="mt-5 space-y-3 text-left">
      <input
        className="input"
        placeholder="Job No (OM-0001)"
        value={jobNo}
        onChange={(e) => setJobNo(e.target.value)}
      />
      <input
        className="input"
        inputMode="numeric"
        placeholder="Mobile ka last 4 digit"
        value={last4}
        maxLength={4}
        onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))}
      />
      {formErr && <p className="text-xs text-red-600">{formErr}</p>}
      <Button type="submit" className="w-full">Status dekhein</Button>
    </form>
  );
}
