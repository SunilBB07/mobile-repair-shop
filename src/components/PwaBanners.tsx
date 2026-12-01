import { useEffect, useState } from 'react';
import { Rocket, WifiOff } from 'lucide-react';

const VER_KEY = 'app_version_hash';

// global window augmentation — Vite build hash version
declare global {
  interface Window {
    __APP_VERSION__?: string;
  }
  interface Navigator {
    connection?: EventTarget & { slow?: boolean };
  }
}

/** App version — the hash increases after deployment, the refresh prompt shows on a new version */
export function useVersionRefresh() {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    const apply = () => {
      const cur = window.__APP_VERSION__ || '';
      if (!cur) {
        setUpdateAvailable(false);
        return;
      }
      const stored = localStorage.getItem(VER_KEY);
      if (stored === null) {
        // First load — record the current version silently, no banner.
        localStorage.setItem(VER_KEY, cur);
        setUpdateAvailable(false);
        return;
      }
      if (stored !== cur) {
        // A new version is available — show the refresh prompt.
        setUpdateAvailable(true);
        return;
      }
      setUpdateAvailable(false);
    };
    apply();
    window.addEventListener('app:version', apply);
    return () => window.removeEventListener('app:version', apply);
  }, []);

  const refresh = () => {
    if (cur()) localStorage.setItem(VER_KEY, cur());
    window.location.reload();
  };

  function cur(): string {
    return window.__APP_VERSION__ || '';
  }

  if (!updateAvailable) return null;
  return (
    <div className="fixed inset-x-0 bottom-20 z-50 mx-auto max-w-md bg-amber-50 border-2 border-amber-400 rounded-xl px-4 py-3 text-sm font-semibold text-amber-800 shadow-lg no-print flex items-center justify-between gap-3">
      <span><Rocket size={16} className="inline" /> A new version is available — refresh to update.</span>
      <button className="btn-primary btn-sm shrink-0" onClick={refresh}>
        Refresh
      </button>
    </div>
  );
}

/** Offline / slow-network banner — shown when there is no internet */
export function useOfflineStatus() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const goOnline = () => setOffline(false);
    const goOffline = () => setOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // slow network: hint when pending requests stay longer than 2.5s
  useEffect(() => {
    let timer: number | undefined;
    const conn = navigator.connection;
    if (!conn) return;
    const slowHandler = () => {
      timer = window.setTimeout(() => setSlow(true), 2500);
    };
    const fastHandler = () => {
      if (timer) window.clearTimeout(timer);
      setSlow(false);
    };
    conn.addEventListener('slowlink', slowHandler);
    conn.addEventListener('fastlink', fastHandler);
    return () => {
      conn.removeEventListener('slowlink', slowHandler);
      conn.removeEventListener('fastlink', fastHandler);
    };
  }, []);

  return { offline, slow };
}

/** Offline banner displayed inside the shared app shell. */
export function OfflineBanner({ offline }: { offline: boolean }) {
  if (!offline) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-50 bg-rose-600 text-white text-sm font-semibold px-4 py-2 text-center no-print">
      <WifiOff size={16} className="inline" /> No internet — offline data may be shown, but new bills cannot be created.
    </div>
  );
}
