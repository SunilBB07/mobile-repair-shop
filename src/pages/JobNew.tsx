import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Customer, JobInput } from '../lib/types';
import { getDataApi } from '../lib/data';
import { fromLocalInput } from '../lib/format';
import { imeiError, mobileError, numError } from '../lib/validation';
import { Button, Card, Field, ErrorBanner, Spinner } from '../components/ui';
import { ArrowLeft, Save, AlertTriangle } from 'lucide-react';
import { useToast } from '../components/feedback';
import { CustomerSearch } from '../components/CustomerSearch';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { LockPattern } from '../components/LockPattern';

const PROBLEM_CHIPS = [
  'Display', 'Battery', 'Charging', 'Speaker', 'Mic', 'Camera',
  'Software', 'Water damage', 'Dead', 'Back glass', 'Motherboard',
  'Buttons / keys', 'Overheating', 'Other',
];

const CONDITION_FIELDS: [string, string][] = [
  ['screen', 'Screen'], ['back', 'Back'], ['frame', 'Frame'],
  ['camera', 'Camera'], ['buttons', 'Buttons'], ['charging', 'Charging'],
  ['speaker', 'Speaker'], ['mic', 'Mic'],
  ['fingerprint_face', 'Fingerprint / Face'], ['water_marks', 'Water marks'],
];

const ACCESSORY_CHIPS = ['SIM tray', 'SIM card', 'Memory card', 'Cover', 'Charger', 'Box', 'Earphones', 'Other'];

export function JobNewPage() {
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [cName, setCName] = useState('');
  const [cMobile, setCMobile] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [colour, setColour] = useState('');
  const [imei1, setImei1] = useState('');
  const [imei2, setImei2] = useState('');
  const [problems, setProblems] = useState<string[]>([]);
  const [otherProblem, setOtherProblem] = useState('');
  const [condition, setCondition] = useState<Record<string, boolean>>({});
  const [accessories, setAccessories] = useState<string[]>([]);
  const [estimate, setEstimate] = useState('');
  const [advance, setAdvance] = useState('');
  const [expected, setExpected] = useState('');
  const [technician, setTechnician] = useState('');
  const [warrantyDays, setWarrantyDays] = useState('30');
  const [internalNote, setInternalNote] = useState('');
  const [lockPattern, setLockPattern] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const toggle = <T,>(arr: T[], v: T, set: (x: T[]) => void) =>
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  // Customer detail se "new job" button — customer pre-select karke
  useEffect(() => {
    const cid = searchParams.get('customer');
    if (!cid) return;
    getDataApi().getCustomerDetail(cid)
      .then((d) => setCustomer(d.customer))
      .catch(() => {});
  }, [searchParams]);

  const submit = async () => {
    setError(null);
    const imei1Err = imeiError(imei1);
    const imei2Err = imeiError(imei2);
    const estErr = numError(estimate);
    const advErr = numError(advance);

    // customer: pick existing or type a new name/mobile
    const useExisting = !!customer?.id;
    let custName = useExisting ? customer!.name : cName.trim();
    let custMobile = useExisting ? customer!.mobile : cMobile.replace(/\D/g, '');

    if (!custName) {
      setError('Select a customer or enter a name');
      return;
    }
    if (mobileError(custMobile)) {
      setError('Enter the customer’s 10-digit mobile');
      return;
    }
    if (imei1Err || imei2Err || estErr || advErr) {
      setError([imei1Err, imei2Err, estErr, advErr].filter(Boolean).join(' · '));
      return;
    }

    setBusy(true);
    try {
      const base: JobInput = {
        customer_id: null,
        customer_name: custName,
        customer_mobile: custMobile,
        brand, model, colour,
        imei1: imei1 || null,
        imei2: imei2 || null,
        problems: [...problems, otherProblem.trim()].filter(Boolean).join(', '),
        device_condition: condition,
        accessories,
        estimate: Number(estimate || 0),
        advance: Number(advance || 0),
        expected_delivery: fromLocalInput(expected),
        technician: technician || null,
        internal_note: internalNote || null,
        warranty_days: Number(warrantyDays || 0),
      };

      // Existing customer → normal insert; otherwise the server function
      // customer (find by mobile, else insert) + job in one transaction
      const job = useExisting
        ? await getDataApi().createJob({ ...base, customer_id: customer!.id })
        : await getDataApi().createJobWithCustomer({ ...base, customerMobile: custMobile, customerAddress: cAddress.trim() || null });

      // if a lock pattern exists, save it (after the job is created)
      if (lockPattern) {
        try {
          await getDataApi().setJobLock(job.id, lockPattern);
        } catch {
          /* lock save error — the job is already created */
        }
      }
      toast(`${job.job_no} saved`, 'success');
      nav(`/jobs/${job.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save job');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-40">
      <div className="flex items-center gap-2 mb-4">
        <button onClick={() => nav('/jobs')} className="inline-flex items-center gap-1 text-brand-700 font-bold text-sm"><ArrowLeft size={14} /> Jobs</button>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* 1. Customer */}
      <Card className="mb-4">
        <h2 className="font-bold mb-3">1. Customer</h2>
        <CustomerSearch
          onPick={(c) => { setCustomer(c); }}
          onCreate={async (name, mobile, address) => getDataApi().createCustomer({ name, mobile, address })}
        />
        {customer?.tag === 'Blacklist' && (
          <div className="rounded-lg bg-rose-50 border border-rose-300 text-rose-700 text-sm p-3 mt-2 font-semibold">
            <AlertTriangle size={14} className="inline text-warning-600" /> This mobile is blacklisted — confirm before creating the job.
          </div>
        )}
        <p className="text-xs text-slate-400 mt-2">For a new customer, enter the name/mobile directly — it is created automatically on save</p>
        <div className="grid grid-cols-1 gap-3 mt-3">
          <Field label="Customer name">
            <input className="input" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Customer ka naam" />
          </Field>
          <Field label="Mobile (10 digit)" hint="If the customer already exists, pick them from the search above">
            <input
              className="input"
              inputMode="numeric"
              value={cMobile}
              onChange={(e) => setCMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="9XXXXXXXXX"
            />
          </Field>
          <Field label="Address (optional)">
            <input className="input" value={cAddress} onChange={(e) => setCAddress(e.target.value)} placeholder="Address optional" />
          </Field>
        </div>
        {customer && (
          <div className="mt-3 rounded-xl bg-brand-50 px-4 py-3 text-sm">
            <b>{customer.name}</b> · {customer.mobile}
            {customer.address ? <div className="text-slate-500">{customer.address}</div> : null}
            <button onClick={() => setCustomer(null)} className="text-xs text-rose-500 mt-1 font-semibold">Change</button>
          </div>
        )}
      </Card>

      {/* 2. Device */}
      <Card className="mb-4">
        <h2 className="font-bold mb-3">2. Device details</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Brand"><input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Samsung, Apple..." /></Field>
          <Field label="Model"><input className="input" value={model} onChange={(e) => setModel(e.target.value)} placeholder="A54, iPhone 13..." /></Field>
        </div>
        <Field label="Colour"><input className="input" value={colour} onChange={(e) => setColour(e.target.value)} placeholder="Black, Blue..." /></Field>
        <BarcodeScanner label="IMEI 1" onResult={setImei1} />
        <BarcodeScanner label="IMEI 2 (optional)" onResult={setImei2} />
      </Card>

      {/* 3. Problems */}
      <Card className="mb-4">
        <h2 className="font-bold mb-3">3. Problems (chips chunein)</h2>
        <div className="flex flex-wrap gap-2">
          {PROBLEM_CHIPS.map((p) => (
            <button key={p} type="button" onClick={() => toggle(problems, p, setProblems)}
              className={`chip text-base !px-4 !py-2.5 ${problems.includes(p) ? 'chip-on' : 'chip-off'}`}>{p}</button>
          ))}
        </div>
        <div className="mt-3">
          <input className="input" placeholder="Other problem detail (optional)" value={otherProblem} onChange={(e) => setOtherProblem(e.target.value)} />
        </div>
      </Card>

      {/* 4. Condition checklist */}
      <Card className="mb-4">
        <h2 className="font-bold mb-3">4. Device condition checklist</h2>
        <div className="grid grid-cols-2 gap-2">
          {CONDITION_FIELDS.map(([key, label]) => (
            <button key={key} type="button" onClick={() => setCondition((c) => ({ ...c, [key]: !c[key] }))}
              className={`px-3 py-3 rounded-xl text-sm font-semibold border ${condition[key] ? 'bg-brand-600 text-white border-brand-600' : 'bg-white border-slate-300'}`}>
              {condition[key] ? '<Check size={14} className="inline" /> ' : ''}{label}
            </button>
          ))}
        </div>
      </Card>

      {/* 5. Accessories */}
      <Card className="mb-4">
        <h2 className="font-bold mb-3">5. Accessories received</h2>
        <div className="flex flex-wrap gap-2">
          {ACCESSORY_CHIPS.map((a) => (
            <button key={a} type="button" onClick={() => toggle(accessories, a, setAccessories)}
              className={`chip ${accessories.includes(a) ? 'chip-on' : 'chip-off'}`}>{a}</button>
          ))}
        </div>
      </Card>

      {/* 6. Lock */}
      <Card className="mb-4">
        <h2 className="font-bold mb-1">6. Device lock (pattern ya PIN)</h2>
        <p className="text-xs text-slate-400 mb-3">Customer’s lock pattern/PIN — masked, visible to logged-in users only</p>
        <LockPattern mode="pattern" value={lockPattern} onSet={setLockPattern} />
        <div className="text-xs text-slate-400 mt-2">To set a PIN, switch it on in settings</div>
      </Card>

      {/* 7. Commercial */}
      <Card className="mb-4">
        <h2 className="font-bold mb-3">7. Estimate, delivery and warranty</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Estimate (₹)"><input className="input" type="number" inputMode="decimal" value={estimate} onChange={(e) => setEstimate(e.target.value)} placeholder="0" /></Field>
          <Field label="Advance (₹)"><input className="input" type="number" inputMode="decimal" value={advance} onChange={(e) => setAdvance(e.target.value)} placeholder="0" /></Field>
          <Field label="Expected delivery" hint="IST date-time"><input className="input" type="datetime-local" value={expected} onChange={(e) => setExpected(e.target.value)} /></Field>
          <Field label="Warranty days"><input className="input" type="number" inputMode="numeric" value={warrantyDays} onChange={(e) => setWarrantyDays(e.target.value)} /></Field>
        </div>
        <Field label="Technician (if assigned)"><input className="input" value={technician} onChange={(e) => setTechnician(e.target.value)} placeholder="Technician ka name" /></Field>
        <Field label="Internal note (staff only)"><textarea className="input" value={internalNote} onChange={(e) => setInternalNote(e.target.value)} placeholder="Internal note..." /></Field>
      </Card>

      <div className="fixed left-0 right-0 bg-white border-t border-slate-200 p-3 flex gap-2 max-w-2xl mx-auto z-30 no-print" style={{ bottom: 'calc(56px + env(safe-area-inset-bottom))' }}>
        <Button className="flex-1" onClick={submit} disabled={busy}>
          {busy ? <Spinner label="Saving…" /> : <><Save size={18} /> Save Job</>}
        </Button>
        <Button variant="secondary" onClick={() => nav('/jobs')} disabled={busy}>Cancel</Button>
      </div>
      <p className="text-xs text-slate-400 mt-2 text-center">After the job is created, add photos and signature on the detail page</p>
    </div>
  );
}
