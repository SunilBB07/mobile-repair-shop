import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Production URL — auth redirects (OAuth callback / OTP), tracking QR/links
 *  yahan bheji jati hain. VITE_SITE_URL env var se, fallback production URL
 *  (odhavshopmanager.sunil-1f6.workers.dev) — QR kabhi bhi production URL
 *  pointing stays. */
export const SITE_URL =
  (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/+$/, '') ||
  'https://odhavshopmanager.sunil-1f6.workers.dev';

const FORCE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
const isLocalhost =
  typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);

/**
 * Demo mode: runs only with VITE_USE_MOCK=true and on localhost.
 * Never in production — the mock fallback is off when env vars are missing.
 */
export const IS_MOCK = FORCE_MOCK && isLocalhost;

/**
 * Env vars are missing and demo mode is not enabled →
 * the app setup gate shows, login does not appear.
 */
export const SETUP_INCOMPLETE = !IS_MOCK && (!SUPABASE_URL || !SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null =
  IS_MOCK || SETUP_INCOMPLETE
    ? null
    : createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
        auth: { persistSession: true, autoRefreshToken: true },
      });

export const SUPER_ERROR = (msg: string) => new Error(msg);

/** Storage paths — private buckets mein */
export const photoPath = (jobId: string, name: string) => `job-photos/${jobId}/${name}`;
export const sigPath = (jobId: string, name: string) => `signatures/${jobId}/${name}`;

/** Compress image in browser — max 1080px, JPEG 0.7 (slow 4G friendly) */
export async function compressImage(file: File, maxSize = 1080, quality = 0.7): Promise<string> {
  const dataUrl = await fileToDataUrl(file);
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxSize || height > maxSize) {
        const scale = Math.min(maxSize / width, maxSize / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas is not supported'));
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Image failed to load'));
    img.src = dataUrl;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as string);
    fr.onerror = () => reject(new Error('Could not read the file'));
    fr.readAsDataURL(file);
  });
}
