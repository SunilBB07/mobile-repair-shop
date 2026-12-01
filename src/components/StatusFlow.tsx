import { useState } from 'react';
import type { JobStatus, JobHistoryEntry } from '../lib/types';
import { JOB_STATUSES } from '../lib/types';
import { STATUS_LABEL, STATUS_SHORT, fmtDate, isTerminal } from '../lib/format';
import { Button, Modal } from './ui';
import { ArrowRight } from 'lucide-react';

/** Status flow buttons + full history timeline */
export function StatusFlow({
  status, history, onChange,
}: {
  status: JobStatus;
  history: JobHistoryEntry[];
  onChange: (s: JobStatus, note: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const apply = async (s: JobStatus) => {
    setBusy(true);
    try {
      await onChange(s, note.trim());
      setNote('');
      setOpen(false);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Could not change status');
    } finally {
      setBusy(false);
    }
  };

  const currentIdx = JOB_STATUSES.indexOf(status);
  const mainFlow = JOB_STATUSES.slice(0, 7); // received..delivered

  return (
    <div className="space-y-4">
      {/* current status big badge + change button */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="text-xs font-semibold text-ink-400 uppercase tracking-wide">Current status</div>
          <span className={`badge badge-${status} text-sm mt-1`}>{STATUS_LABEL[status]}</span>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)} disabled={isTerminal(status)}>
          <ArrowRight size={14} /> Change status
        </Button>
      </div>

      {/* main flow steps */}
      <div className="flex flex-wrap gap-1.5">
        {mainFlow.map((s, i) => {
          const done = i < currentIdx;
          const active = i === currentIdx;
          return (
            <span
              key={s}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold ${done ? 'bg-brand-600 text-white' : active ? 'bg-brand-100 text-brand-700 border border-brand-400' : 'bg-slate-100 text-slate-400'}`}
            >
              {STATUS_SHORT[s]}
            </span>
          );
        })}
      </div>

      {/* history timeline */}
      <div>
        <h4 className="font-bold text-sm text-ink-500 mb-2">Status history</h4>
        <div className="space-y-2">
          {history.length === 0 && <p className="text-sm text-slate-400">No history yet</p>}
          {history.map((h) => (
            <div key={h.id} className="flex gap-3 items-start">
              <div className="w-2.5 h-2.5 rounded-full bg-brand-500 mt-1.5 shrink-0" />
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm">{STATUS_SHORT[h.to_status as JobStatus] || h.to_status}</span>
                  {h.from_status && h.from_status !== h.to_status && (
                    <span className="text-xs text-slate-400">from {STATUS_SHORT[h.from_status as JobStatus] || h.from_status}</span>
                  )}
                </div>
                {h.note && <p className="text-sm text-slate-600">{h.note}</p>}
                <p className="text-xs text-slate-400">{fmtDate(h.created_at)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {open && (
        <Modal title="Change status" onClose={() => setOpen(false)}>
          <p className="text-sm text-slate-500 mb-3">Pick the next status and add a note if needed:</p>
          <div className="grid grid-cols-2 gap-2">
            {JOB_STATUSES.map((s) => (
              <button
                key={s}
                disabled={busy || s === status}
                onClick={() => apply(s)}
                className={`px-3 py-3 rounded-xl text-sm font-bold border transition ${s === status ? 'bg-slate-100 border-slate-300 text-slate-400 cursor-default' : 'bg-white border-slate-300 hover:border-brand-500 hover:text-brand-700'}`}
              >
                {STATUS_SHORT[s]}
              </button>
            ))}
          </div>
          <input className="input mt-4" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        </Modal>
      )}
    </div>
  );
}
