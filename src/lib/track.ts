import { SITE_URL } from './supabase';

/** Tracking page URL — from the production URL, shared via QR/WhatsApp */
export function trackUrl(token?: string): string {
  const base = `${SITE_URL}/track`;
  return token ? `${base}?token=${token}` : base;
}

export type TrackStatus =
  | 'received'
  | 'checking'
  | 'waiting_approval'
  | 'waiting_part'
  | 'in_repair'
  | 'ready'
  | 'delivered'
  | 'not_repairable'
  | 'returned';

export interface TrackStep {
  step: string;
  at: string; // ISO
}

export interface TrackShop {
  name: string;
  address: string;
  phone: string;
}

export interface TrackData {
  found: boolean;
  expired?: boolean;
  blocked?: boolean;
  message?: string;
  job_no?: string;
  brand?: string;
  model?: string;
  status?: TrackStatus;
  expected_delivery?: string;
  estimate?: number;
  advance?: number;
  amount_due?: number;
  warranty_days?: number;
  delivered_at?: string;
  closed_at?: string;
  timeline?: TrackStep[];
  shop?: TrackShop;
}

/** Status badge colour + Hinglish label (CSS classes badge-<status> hain) */
export function statusStyle(status?: string): { label: string; cls: string } {
  switch (status) {
    case 'received':
      return { label: 'Received', cls: 'badge-received' };
    case 'checking':
      return { label: 'Checking', cls: 'badge-checking' };
    case 'waiting_approval':
      return { label: 'Waiting approval', cls: 'badge-waiting_approval' };
    case 'waiting_part':
      return { label: 'Waiting part', cls: 'badge-waiting_part' };
    case 'in_repair':
      return { label: 'In repair', cls: 'badge-in_repair' };
    case 'ready':
      return { label: 'Ready', cls: 'badge-ready' };
    case 'delivered':
      return { label: 'Delivered', cls: 'badge-delivered' };
    case 'not_repairable':
      return { label: 'Not repairable', cls: 'badge-not_repairable' };
    case 'returned':
      return { label: 'Returned', cls: 'badge-delivered' };
    default:
      return { label: status || '—', cls: 'badge-delivered' };
  }
}

/** Special customer messages by status */
export function statusMessage(status?: string): string | null {
  switch (status) {
    case 'ready':
      return 'Your phone is ready, please collect it from the shop during shop opening hours';
    case 'waiting_approval':
      return 'Please WhatsApp us to approve the estimate';
    case 'not_repairable':
      return 'The phone could not be repaired, please collect it from the shop';
    default:
      return null;
  }
}

/** WhatsApp tracking share message (used on Job Detail) */
export function waTrackMessage(name: string, model: string, jobNo: string, token: string, shopName = 'Mobile Repair Shop'): string {
  return `Hello ${name}, check the status of your ${model} (Job ${jobNo}) here: ${trackUrl(token)} - ${shopName}`;
}
