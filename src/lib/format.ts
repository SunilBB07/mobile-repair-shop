import { STATUS_LABEL, STATUS_SHORT, PAYMENT_MODE_LABEL, REL_TODAY, REL_YESTERDAY, relDays } from './strings';

// Re-exported so existing imports from './format' keep working.
export { STATUS_LABEL, STATUS_SHORT, PAYMENT_MODE_LABEL };

export const money = (n: number | string | null | undefined): string => {
  const v = Number(n || 0);
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

/** Money without paise — for cards and lists */
export const money0 = (n: number | string | null | undefined): string => {
  const v = Number(n || 0);
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 0 });
};

/** Phone number — 9XXXX XXXXX format */
export const phone = (s?: string | null): string => {
  if (!s) return '—';
  const d = s.replace(/\D/g, '');
  if (d.length <= 5) return d;
  return d.slice(0, 5) + ' ' + d.slice(5, 10);
};

/** IMEI mask — ••••3809 (last 4 visible) */
export const maskImei = (s?: string | null): string => {
  if (!s) return '—';
  const d = s.replace(/\D/g, '');
  if (d.length <= 4) return '••••' + d;
  return '••••' + d.slice(-4);
};

/** Timestamp — "30 Nov 2026, 11:55 AM" */
export const fmtDateTime = (s?: string | null): string => {
  if (!s) return '—';
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
};

/** Day label — "Today" or "2 days ago" */
export const daysSince = (s?: string | null): string => {
  if (!s) return '—';
  const d = new Date(s);
  if (isNaN(d.getTime())) return '—';
  const diff = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (diff <= 0) return REL_TODAY;
  if (diff === 1) return REL_YESTERDAY;
  return relDays(diff);
};

export const nowIST = (): string => new Date().toLocaleString('en-GB', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  hour12: false,
});

export const toLocalInput = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const fromLocalInput = (v: string): string | null => {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  return d.toISOString();
};

export const fmtDate = (s?: string | null): string => {
  if (!s) return '—';
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
};

export const isTerminal = (s: string): boolean => s === 'delivered' || s === 'not_repairable' || s === 'returned';

/* =====================================================================
 * Amount in words (lakh / thousand style, Indian numbering) — English
 * ===================================================================== */

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const TEENS = ['Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const HUNDRED = 'Hundred';
const LAKH = 'Lakh';

function twoDigits(n: number): string {
  if (n < 10) return ONES[n];
  if (n < 20) return TEENS[n - 10];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return TENS[t] + (o ? ' ' + ONES[o] : '');
}

function uptoThousand(n: number): string {
  let out = '';
  if (n >= 100) {
    out += ONES[Math.floor(n / 100)] + ' ' + HUNDRED;
    n %= 100;
    if (n) out += ' ';
  }
  if (n >= 20) {
    out += twoDigits(Math.floor(n / 10) * 10);
    n %= 10;
    if (n) out += ' ' + ONES[n];
  } else if (n > 0) {
    out += twoDigits(n);
  }
  return out.trim();
}

/** Amount in words for the Indian numbering system (lakh / thousand) */
export const amountInWords = (amount: number | string | null | undefined): string => {
  const v = Number(amount || 0);
  if (v === 0) return 'Zero rupee';
  const sign = v < 0 ? 'Minus ' : '';
  const n = Math.abs(Math.round(v * 100));
  let rupee = Math.floor(n / 100);
  const paise = n % 100;
  let words = '';
  const lakh = Math.floor(rupee / 100000);
  if (lakh > 0) {
    words += uptoThousand(lakh) + ' ' + LAKH;
    rupee %= 100000;
  }
  const thousands = Math.floor(rupee / 1000);
  if (thousands > 0) {
    words += (words ? ' ' : '') + uptoThousand(thousands);
    rupee %= 1000;
  }
  if (rupee > 0) {
    words += (words ? ' ' : '') + uptoThousand(rupee);
  }
  if (!words) words = 'Zero rupee';
  if (paise > 0) {
    words += ' rupee ' + uptoThousand(paise) + ' paisa';
  } else {
    words += ' rupee';
  }
  return sign + words;
};

/** Today's date — IST (Asia/Kolkata), not UTC */
export const istToday = (): string =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
