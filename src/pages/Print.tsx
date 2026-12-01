import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { Job, JobHistoryEntry } from '../lib/types';
import { getDataApi } from '../lib/data';
import { PrintJobCard, type PrintFormat } from '../components/PrintJobCard';
import { Button, Spinner, ErrorBanner } from '../components/ui';

export function PrintPage() {
  const { id } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const format = (params.get('format') as PrintFormat) || 'a4';
  const [job, setJob] = useState<Job | null>(null);
  const [history, setHistory] = useState<JobHistoryEntry[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDataApi().getJob(id!).then(setJob).catch((e) => setError(e.message));
    getDataApi().getJobHistory(id!).then(setHistory).catch(() => {});
    getDataApi().getSettings().then(setSettings).catch(() => {});
  }, [id]);

  const setFormat = (f: PrintFormat) => {
    params.set('format', f);
    setParams(params);
  };

  if (error) return <div className="p-6"><ErrorBanner message={error} /><Button variant="secondary" onClick={() => nav('/jobs')}>← Jobs</Button></div>;
  if (!job) return <div className="p-6"><Spinner label="Loading job…" /></div>;

  return (
    <div className="min-h-screen bg-slate-100">
      {/* controls — not shown in print */}
      <div className="no-print max-w-2xl mx-auto px-4 py-4 flex items-center justify-between gap-2 flex-wrap">
        <button onClick={() => nav(`/jobs/${id}`)} className="text-brand-700 font-bold text-sm">← Job {job.job_no}</button>
        <div className="flex gap-2">
          {(['a4', '58', '80'] as PrintFormat[]).map((f) => (
            <button key={f} onClick={() => setFormat(f)}
              className={`px-4 py-2 rounded-xl text-sm font-bold ${format === f ? 'bg-brand-700 text-white' : 'bg-white border border-slate-300'}`}>
              {f === 'a4' ? 'A4' : `${f}mm`}
            </button>
          ))}
        </div>
      </div>

      <div className="print-area p-4">
        <PrintJobCard
          job={job}
          history={history}
          shop={{
            name: settings.shop_name || 'Mobile Repair Shop',
            address: settings.shop_address || '',
            phone: settings.shop_phone || '',
            logo: settings.shop_logo,
          }}
          warrantyText={settings.warranty_text || 'The repaired part carries the shop warranty.'}
          format={format}
        />
      </div>

      <div className="no-print max-w-2xl mx-auto px-4 pb-8 flex justify-center">
        <Button onClick={() => window.print()}>Print</Button>
      </div>
    </div>
  );
}
