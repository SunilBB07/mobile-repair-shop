import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { Job, JobHistoryEntry } from '../lib/types';
import { STATUS_SHORT, fmtDate, money } from '../lib/format';
import { SITE_URL } from '../lib/supabase';

function QrCode({ token }: { token: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    // Use the configured public site URL for shared QR codes.
    QRCode.toDataURL(`${SITE_URL}/track?token=${token}`, { width: 240, margin: 1 })
      .then(setSrc)
      .catch(() => {});
  }, [token]);
  if (!src) return <div className="w-24 h-24 skeleton" />;
  return <img src={src} alt="track QR" className="w-24 h-24" />;
}

export type PrintFormat = 'a4' | '58' | '80';

/** Job card — A4 and thermal (58/80mm) layouts */
export function PrintJobCard({
  job, history, shop, warrantyText, format,
}: {
  job: Job;
  history: JobHistoryEntry[];
  shop: { name: string; address: string; phone: string; logo?: string };
  warrantyText: string;
  format: PrintFormat;
}) {
  const cls = format === 'a4' ? 'print-a4' : format === '58' ? 'print-thermal-58' : 'print-thermal-80';
  const small = format !== 'a4';

  const rows: [string, string][] = [
    ['Job No', job.job_no],
    ['Customer', job.customer_name],
    ['Mobile', job.customer_mobile],
    ['Device', `${job.brand || '—'} ${job.model || '—'} ${job.colour || ''}`],
    ['IMEI 1', job.imei1 || '—'],
    ['IMEI 2', job.imei2 || '—'],
    ['Problems', job.problems || '—'],
    ['Estimate', money(job.estimate)],
    ['Advance', money(job.advance)],
    ['Warranty', `${job.warranty_days} days`],
    ['Received', fmtDate(job.created_at)],
    ['Expected', job.expected_delivery ? fmtDate(job.expected_delivery) : '—'],
  ];

  return (
    <div className={cls}>
      {shop.logo && <img src={shop.logo} alt="Shop logo" style={{ height: 40, marginBottom: 8 }} />}
      {small ? (
        /* ---------- thermal ---------- */
        <div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontWeight: 800, fontSize: 13 }}>{shop.name}</div>
            <div>{shop.address}</div>
            <div>Ph: {shop.phone}</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 4 }}>
            <div>
              <div><b>Job:</b> {job.job_no}</div>
              <div><b>Customer:</b> {job.customer_name}</div>
              <div><b>Mobile:</b> {job.customer_mobile}</div>
              <div><b>Device:</b> {job.brand} {job.model}</div>
              <div><b>Status:</b> {STATUS_SHORT[job.status]}</div>
            </div>
            <QrCode token={job.tracking_token} />
          </div>
          <table style={{ marginTop: 4 }}>
            <tbody>
              {rows.slice(4).map(([k, v]) => (
                <tr key={k}><td style={{ fontWeight: 700 }}>{k}</td><td>{v}</td></tr>
              ))}
            </tbody>
          </table>
          <div style={{ textAlign: 'center', marginTop: 4 }}>{warrantyText}</div>
        </div>
      ) : (
        /* ---------- A4 ---------- */
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h1>🛠 {shop.name}</h1>
              <div style={{ color: '#444' }}>{shop.address}</div>
              <div style={{ color: '#444' }}>Phone / WhatsApp: {shop.phone}</div>
            </div>
            <QrCode token={job.tracking_token} />
          </div>
          <div style={{ border: '1pt solid #333', padding: 6, marginTop: 8, fontWeight: 800, textAlign: 'center' }}>
            REPAIR WORK ORDER — JOB CARD
          </div>
          <table style={{ marginTop: 6 }}>
            <tbody>
              {rows.map(([k, v]) => (
                <tr key={k}>
                  <td style={{ width: '30%', fontWeight: 700, background: '#f5f5f5' }}>{k}</td>
                  <td>{v}</td>
                </tr>
              ))}
              <tr>
                <td style={{ width: '30%', fontWeight: 700, background: '#f5f5f5' }}>Status</td>
                <td style={{ fontWeight: 700 }}>{STATUS_SHORT[job.status]} — {fmtDate(job.updated_at)}</td>
              </tr>
            </tbody>
          </table>

          {job.problems && (
            <div style={{ marginTop: 6 }}>
              <b>Problem details:</b>
              <div>{job.problems}</div>
            </div>
          )}

          {history.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <b>Status history:</b>
              <table style={{ marginTop: 3 }}>
                <thead>
                  <tr><th>Time</th><th>From</th><th>To</th><th>Note</th></tr>
                </thead>
                <tbody>
                  {history.slice(0, 12).reverse().map((h) => (
                    <tr key={h.id}>
                      <td>{fmtDate(h.created_at)}</td>
                      <td>{h.from_status ? STATUS_SHORT[h.from_status as Job['status']] || h.from_status : '—'}</td>
                      <td>{STATUS_SHORT[h.to_status as Job['status']] || h.to_status}</td>
                      <td>{h.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ marginTop: 10, borderTop: '1pt solid #999', paddingTop: 6, fontSize: 10, color: '#333' }}>
            <b>Warranty:</b> {warrantyText}
          </div>
          <div style={{ marginTop: 10, fontSize: 10, color: '#333' }}>
            <b>Customer signature:</b> ______________________ &nbsp;&nbsp;&nbsp; <b>Date:</b> ______________
          </div>
          <div style={{ marginTop: 6, fontSize: 9, color: '#666' }}>
            Check status: {SITE_URL}/track, Job No + last 4 digits of mobile
          </div>
        </div>
      )}
    </div>
  );
}
