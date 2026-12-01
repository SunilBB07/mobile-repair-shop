import { useEffect, useState } from 'react';
import { useToast, useConfirm } from '../components/feedback';
import { useNavigate, useParams } from 'react-router-dom';
import type { Job, JobStatus, JobHistoryEntry, JobInput } from '../lib/types';
import { getDataApi, signatureSrc } from '../lib/data';
import { useAuth } from '../lib/auth';
import { imeiError } from '../lib/validation';
import { Button, Card, Field, Spinner, ErrorBanner, Modal, StatusBadge } from '../components/ui';
import { STATUS_LABEL, phone, maskImei, money, money0, fmtDate } from '../lib/format';
import { Phone, MessageCircle, Pencil, Trash2, Wrench, Shield, AlertTriangle, Link, Printer, RefreshCw } from 'lucide-react';
import { StatusFlow } from '../components/StatusFlow';
import { PhotoUpload, JobPhoto } from '../components/PhotoUpload';
import { SignaturePad } from '../components/SignaturePad';
import { LockPattern } from '../components/LockPattern';
import { WhatsAppButtons } from '../components/WhatsAppButtons';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { trackUrl, waTrackMessage } from '../lib/track';
import { getSender } from '../lib/whatsapp';

const CONDITION_FIELDS: [string, string][] = [
  ['screen', 'Screen'], ['back', 'Back'], ['frame', 'Frame'],
  ['camera', 'Camera'], ['buttons', 'Buttons'], ['charging', 'Charging'],
  ['speaker', 'Speaker'], ['mic', 'Mic'],
  ['fingerprint_face', 'Fingerprint / Face'], ['water_marks', 'Water marks'],
];

export function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const nav = useNavigate();
  const [job, setJob] = useState<Job | null>(null);
  const [history, setHistory] = useState<JobHistoryEntry[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [sigUrl, setSigUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [trackMsg, setTrackMsg] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const isOwner = user?.role === 'owner';

  const load = async () => {
    try {
      const [j, h] = await Promise.all([getDataApi().getJob(id!), getDataApi().getJobHistory(id!)]);
      setJob(j);
      setHistory(h);
      setSigUrl(await signatureSrc(j));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Job failed to load');
    }
  };

  useEffect(() => {
    getDataApi().getSettings().then(setSettings).catch(() => {});
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const changeStatus = async (s: JobStatus, note: string) => {
    const updated = await getDataApi().setJobStatus(id!, s, note);
    setJob(updated);
    const h = await getDataApi().getJobHistory(id!);
    setHistory(h);
    toast(`Status → ${STATUS_LABEL[s]}`, 'success');
  };

  const savePhotos = async (paths: string[]) => {
    const updated = await getDataApi().updateJob(id!, { photos: paths });
    setJob(updated);
  };

  const saveSignature = async (dataUrl: string | null) => {
    let updated: Job;
    if (dataUrl) {
      const path = await getDataApi().uploadSignature(id!, dataUrl, `${Date.now()}.jpg`);
      updated = await getDataApi().updateJob(id!, { signature_url: path });
    } else {
      updated = await getDataApi().updateJob(id!, { signature_url: null });
    }
    setJob(updated);
    setSigUrl(await signatureSrc(updated));
  };

  const removeJob = async () => {
    const ok = await confirm({ title: 'Job hataein?', message: `This job ${job?.job_no} will be permanently deleted. This action is for the owner.`, confirmLabel: 'Hataein', danger: true });
    if (!ok) return;
    try {
      await getDataApi().deleteJob(id!);
      toast('Job hata diya', 'success');
      nav('/jobs');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Delete failed', 'error');
    }
  };

  if (error) return <div className="p-6"><ErrorBanner message={error} /><Button variant="secondary" onClick={() => nav('/jobs')}>← Jobs</Button></div>;
  if (!job) return <div className="p-6"><Spinner label="Loading job…" /></div>;

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-28">
      {/* header card */}
      <Card className="mb-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-page-title font-bold text-ink-900">{job.job_no}</h1>
              <StatusBadge status={job.status} />
            </div>
            <p className="text-sm font-semibold text-ink-700 mt-2 truncate">{job.customer_name}</p>
            <div className="flex items-center gap-3 mt-1">
              <a href={`tel:${job.customer_mobile}`} className="flex items-center gap-1 text-xs text-brand-700 font-semibold">
                <Phone size={14} /> {phone(job.customer_mobile)}
              </a>
              <a href={`https://wa.me/${job.customer_mobile}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-brand-700 font-semibold">
                <MessageCircle size={14} /> WhatsApp
              </a>
            </div>
            {(job.brand || job.model) && <p className="text-xs text-ink-500 mt-1">{job.brand || ''} {job.model || ''}{job.colour ? ' · ' + job.colour : ''}</p>}
          </div>
          <div className="flex flex-col gap-2 shrink-0">
            <Button size="sm" variant="secondary" onClick={() => setEditOpen(true)}>
              <Pencil size={14} /> Edit
            </Button>
            {isOwner && <Button size="sm" variant="danger" onClick={removeJob}><Trash2 size={14} /></Button>}
          </div>
        </div>
      </Card>

      {/* status flow */}
      <Card className="mb-4">
        <StatusFlow status={job.status} history={history} onChange={changeStatus} />
      </Card>

      {/* Phase 4: billing actions */}
      <Card className="mb-4">
        <h2 className="font-bold mb-2 text-ink-700">Billing</h2>
        <BillActions jobId={id!} status={job.status} isOwner={isOwner} onChanged={load} nav={nav} />
      </Card>

      {/* device + commercial */}
      <Card className="mb-4">
        <div className="flex items-center gap-2 mb-3">
          <Wrench size={16} className="text-brand-700" />
          <h2 className="font-bold text-ink-700">Device and Charges</h2>
        </div>
        <div className="grid grid-cols-2 gap-y-1 text-sm">
          <Info k="Device" v={`${job.brand || '—'} ${job.model || '—'} ${job.colour || ''}`} />
          <Info k="IMEI 1" v={maskImei(job.imei1)} />
          <Info k="IMEI 2" v={maskImei(job.imei2)} />
          <Info k="Problems" v={job.problems || '—'} />
          <Info k="Estimate" v={money0(job.estimate)} />
          <Info k="Advance" v={money0(job.advance)} />
          <Info k="Expected" v={job.expected_delivery ? fmtDate(job.expected_delivery) : '—'} />
          <Info k="Technician" v={job.technician || '—'} />
          <Info k="Warranty" v={`${job.warranty_days} days`} />
          <Info k="Received" v={fmtDate(job.created_at)} />
        </div>
        {job.internal_note && (
          <div className="mt-3 pt-3 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-400">Internal note</p>
            <p className="text-sm">{job.internal_note}</p>
          </div>
        )}
      </Card>

      {/* condition + accessories */}
      <Card className="mb-4">
        <h2 className="font-bold mb-2 text-ink-700">Condition and Accessories</h2>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {CONDITION_FIELDS.map(([k, label]) => (
            <span key={k} className={`chip text-xs ${job.device_condition?.[k] ? 'chip-on' : 'chip-off'}`}>{label}</span>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(job.accessories || []).map((a) => (
            <span key={a} className="chip chip-off text-xs">{a}</span>
          ))}
          {(job.accessories || []).length === 0 && <span className="text-sm text-slate-400">No accessories recorded</span>}
        </div>
      </Card>

      {/* lock */}
      <Card className="mb-4">
        <div className="flex items-center gap-2 mb-2"><Shield size={16} className="text-brand-700" /><h2 className="font-bold text-ink-700">Device lock</h2></div>
        <LockPattern mode="pattern" value={null} onSet={async (v) => { await getDataApi().setJobLock(id!, v); toast('Lock saved', 'success'); }} />
        <LockRead jobId={id!} />
      </Card>

      {/* photos */}
      <Card className="mb-4">
        <h2 className="font-bold mb-2">Device photos (max 6)</h2>
        <PhotoUpload jobId={id!} photos={job.photos} onChange={savePhotos} />
        <div className="flex flex-wrap gap-3 mt-3">
          {job.photos.map((_, idx) => <JobPhoto key={idx} job={job} idx={idx} />)}
        </div>
      </Card>

      {/* signature */}
      <Card className="mb-4">
        <h2 className="font-bold mb-2">Customer signature</h2>
        {sigUrl ? (
          <div>
            <img src={sigUrl} alt="signature" className="w-full max-h-48 object-contain rounded-xl border border-slate-200 bg-white" />
            <Button size="sm" variant="secondary" className="mt-2" onClick={() => saveSignature(null)}>Signature mittaein</Button>
          </div>
        ) : (
          <SignaturePad value={null} onChange={(v) => saveSignature(v)} />
        )}
      </Card>

      {/* whatsapp */}
      {settings.shop_phone && (
        <Card className="mb-4">
          <h2 className="font-bold mb-2">WhatsApp actions</h2>
          <WhatsAppButtons
            shopPhone={settings.shop_phone}
            templates={settings}
            vars={{
              shop: settings.shop_name,
              name: job.customer_name,
              job_no: job.job_no,
              status: STATUS_LABEL[job.status],
              model: `${job.brand || ''} ${job.model || ''}`.trim(),
              expected: job.expected_delivery ? fmtDate(job.expected_delivery) : 'will be shown later',
              advance: money(job.advance),
              track_link: trackUrl(job.tracking_token),
            }}
          />
        </Card>
      )}

      {/* tracking link — customer ko status dekhne ke liye */}
      {job && (
        <Card className="mb-4">
          <h2 className="font-bold mb-2 text-ink-700">Tracking link</h2>
          <div className="space-y-2">
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(trackUrl(job.tracking_token));
                  setTrackMsg('Tracking link copied');
                } catch {
                  setTrackMsg('Could not copy — copy the link manually');
                }
              }}
            >
              <Link size={14} className="inline" /> Copy tracking link
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={() => {
                const msg = waTrackMessage(
                  job.customer_name,
                  `${job.brand || ''} ${job.model || ''}`.trim(),
                  job.job_no,
                  job.tracking_token,
                  settings.shop_name,
                );
                getSender().send(settings.shop_whatsapp || settings.shop_phone || '919XXXXXXXXX', msg).catch(() => {
                  toast('Could not open WhatsApp', 'error');
                });
              }}
            >
              <MessageCircle size={14} className="inline" /> WhatsApp par tracking link bhejo
            </Button>
            {isOwner && (
              <Button
                size="sm"
                variant="danger"
                className="w-full"
                onClick={async () => {
                  const ok = await confirm({ title: 'Change link?', message: 'Changing the link will disable the old QR/link. Are you sure?', confirmLabel: 'Change', danger: true });
                  if (!ok) return;
                  try {
                    const newToken = await getDataApi().regenTrackingToken(job.id);
                    setTrackMsg(`New link generated: ${newToken}`);
                    load();
                  } catch (e) {
                    setTrackMsg(e instanceof Error ? e.message : 'Could not change link');
                  }
                }}
              >
                <RefreshCw size={14} className="inline" /> Regenerate link
              </Button>
            )}
            {trackMsg && <p className="text-xs text-slate-500 text-center">{trackMsg}</p>}
            <p className="text-xs text-slate-400">
              {trackUrl(job.tracking_token)}
            </p>
          </div>
        </Card>
      )}

      {/* print */}
      <Card className="mb-4">
        <h2 className="font-bold mb-2">Job card print</h2>
        <div className="grid grid-cols-3 gap-2 min-w-0">
          <Button size="sm" variant="secondary" onClick={() => nav(`/print/${id}?format=a4`)}><Printer size={14} className="inline" /> A4</Button>
          <Button size="sm" variant="secondary" onClick={() => nav(`/print/${id}?format=58`)}><Printer size={14} className="inline" /> 58mm</Button>
          <Button size="sm" variant="secondary" onClick={() => nav(`/print/${id}?format=80`)}><Printer size={14} className="inline" /> 80mm</Button>
        </div>
        <p className="text-xs text-slate-400 mt-2">The QR code takes the customer to the tracking page</p>
      </Card>

      {editOpen && (
        <EditJobModal
          job={job}
          onClose={() => setEditOpen(false)}
          onSaved={(updated) => { setJob(updated); setEditOpen(false); }}
        />
      )}
    </div>
  );
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <span className="text-slate-400">{k}: </span>
      <span className="font-semibold">{v}</span>
    </div>
  );
}

/** Lock read — masked, visible to logged-in users */
function LockRead({ jobId }: { jobId: string }) {
  const [value, setValue] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      getDataApi().getJobLock(jobId)
        .then((v) => setValue(v))
        .catch((e) => setErr(e.message));
    }
  }, [open, jobId]);

  return (
    <div className="mt-2">
      <Button size="sm" variant="secondary" onClick={() => setOpen(!open)}>{open ? 'Conceal' : 'View lock'}</Button>
      {open && (
        <div className="mt-2">
          {err && <p className="text-sm text-rose-600 font-semibold"><AlertTriangle size={16} className="inline" /> {err}</p>}
          <LockPattern mode="pattern" value={value} onSet={() => {}} />
        </div>
      )}
    </div>
  );
}

/** Edit core job fields */
function EditJobModal({ job, onClose, onSaved }: { job: Job; onClose: () => void; onSaved: (j: Job) => void }) {
  const [form, setForm] = useState<JobInput>({
    customer_id: job.customer_id,
    customer_name: job.customer_name,
    customer_mobile: job.customer_mobile,
    brand: job.brand || '',
    model: job.model || '',
    colour: job.colour || '',
    imei1: job.imei1 || '',
    imei2: job.imei2 || '',
    problems: job.problems || '',
    device_condition: job.device_condition || {},
    accessories: job.accessories || [],
    estimate: job.estimate,
    advance: job.advance,
    expected_delivery: job.expected_delivery,
    technician: job.technician || '',
    internal_note: job.internal_note || '',
    warranty_days: job.warranty_days,
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setErr(null);
    const e1 = imeiError(form.imei1);
    const e2 = imeiError(form.imei2);
    if (e1 || e2) {
      setErr([e1, e2].filter(Boolean).join(' · '));
      return;
    }
    setBusy(true);
    try {
      const updated = await getDataApi().updateJob(job.id, form);
      onSaved(updated);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  const set = <K extends keyof JobInput>(k: K, v: JobInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Modal title={`Edit — ${job.job_no}`} onClose={onClose}>
      {err && <ErrorBanner message={err} />}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Customer name"><input className="input" value={form.customer_name} onChange={(e) => set('customer_name', e.target.value)} /></Field>
        <Field label="Mobile"><input className="input" value={form.customer_mobile} onChange={(e) => set('customer_mobile', e.target.value.replace(/\D/g, '').slice(0, 15))} /></Field>
        <Field label="Brand"><input className="input" value={form.brand || ''} onChange={(e) => set('brand', e.target.value)} /></Field>
        <Field label="Model"><input className="input" value={form.model || ''} onChange={(e) => set('model', e.target.value)} /></Field>
        <Field label="Colour"><input className="input" value={form.colour || ''} onChange={(e) => set('colour', e.target.value)} /></Field>
        <Field label="Warranty days"><input className="input" type="number" value={form.warranty_days} onChange={(e) => set('warranty_days', Number(e.target.value))} /></Field>
        <Field label="Estimate (₹)"><input className="input" type="number" value={form.estimate} onChange={(e) => set('estimate', Number(e.target.value))} /></Field>
        <Field label="Advance (₹)"><input className="input" type="number" value={form.advance} onChange={(e) => set('advance', Number(e.target.value))} /></Field>
        <Field label="Technician"><input className="input" value={form.technician || ''} onChange={(e) => set('technician', e.target.value)} /></Field>
      </div>
      <BarcodeScanner label="IMEI 1" onResult={(v) => set('imei1', v)} />
      <BarcodeScanner label="IMEI 2" onResult={(v) => set('imei2', v)} />
      <Field label="Problems"><input className="input" value={form.problems || ''} onChange={(e) => set('problems', e.target.value)} /></Field>
      <Field label="Expected delivery"><input className="input" type="datetime-local" value={form.expected_delivery ? form.expected_delivery.slice(0, 16) : ''} onChange={(e) => set('expected_delivery', e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>
      <Field label="Internal note"><textarea className="input" value={form.internal_note || ''} onChange={(e) => set('internal_note', e.target.value)} /></Field>
      <div className="flex justify-end gap-2 mt-4">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
      </div>
    </Modal>
  );
}

/** Phase 4 — bill create / view / deliver actions for a job */
function BillActions({
  jobId, status, isOwner, onChanged, nav,
}: {
  jobId: string;
  status: JobStatus;
  isOwner: boolean;
  onChanged: () => void;
  nav: ReturnType<typeof useNavigate>;
}) {
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const loadInvoice = async () => {
    setLoading(true);
    try {
      const all = await getDataApi().listInvoices({ type: 'job' });
      const found = all.find((i) => i.job_id === jobId && i.status === 'final');
      setInvoiceId(found ? found.id : null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Bill failed to load');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadInvoice(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [jobId]);

  const deliver = async () => {
    if (!reason.trim() && !invoiceId) { setErr('Bill na hone par owner override ke liye reason likhein'); return; }
    setBusy(true);
    setErr(null);
    try {
      await getDataApi().markJobDelivered(jobId, reason.trim());
      setReason('');
      await onChanged();
      await loadInvoice();
      toast('Job delivered', 'success');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Delivery update failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {err && <ErrorBanner message={err} />}
      {loading ? <div className="text-sm text-slate-500">Checking bill…</div> :
        invoiceId ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-success-700">Bill is ready</span>
            <Button size="sm" onClick={() => nav(`/bills/${invoiceId}`)}>View Bill</Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-500">No bill for this job yet</span>
            <Button size="sm" onClick={() => nav(`/bills/new/${jobId}`)}>Create Bill</Button>
          </div>
        )}

      {status !== 'delivered' && status !== 'not_repairable' && status !== 'returned' && (
        <div className="mt-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={deliver} disabled={busy}>
              {busy ? 'Delivering…' : 'Deliver'}
            </Button>
            {!invoiceId && (
              <input
                className="input !py-1 text-sm flex-1"
                placeholder="Owner override — reason likhein (bill na hone par)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            )}
          </div>
          {!invoiceId && !isOwner && (
            <p className="text-[10px] text-slate-400 mt-1">Staff must create a bill first</p>
          )}
        </div>
      )}
    </div>
  );
}
