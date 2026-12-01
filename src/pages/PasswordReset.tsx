import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, IS_MOCK } from '../lib/supabase';
import { AUTH } from '../lib/strings';
import { Button, ErrorBanner, Field } from '../components/ui';
import { CheckCircle2, Mail, Lock as LockIcon, ArrowLeft } from 'lucide-react';

/**
 * /auth/reset — password reset.
 * Two phases:
 *  1. request: enter email → resetPasswordForEmail (redirect back here).
 *  2. set: Supabase email link carries a #access_token / #hash_token; when
 *     present, swap it for a session and let the user pick a new password.
 */
export function PasswordResetPage() {
  const nav = useNavigate();
  const [phase, setPhase] = useState<'request' | 'set'>('request');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Detect a reset token in the URL hash (#access_token=...&hash_token=...)
  useEffect(() => {
    if (IS_MOCK || !supabase) return;
    const hash = window.location.hash;
    const token =
      new URLSearchParams(hash.replace(/^#/, '')).get('access_token') ||
      new URLSearchParams(hash.replace(/^#/, '')).get('hash_token');
    if (token) {
      // Swap the token for a session so updatePassword works.
      const urlParams = new URLSearchParams(hash.replace(/^#/, ''));
      supabase.auth.setSession({
        access_token: token,
        refresh_token: urlParams.get('refresh_token') || '',
      }).then(({ error: sessErr }) => {
        if (sessErr) {
          setError(AUTH.resetError);
        } else {
          setPhase('set');
        }
      });
    }
  }, []);

  const requestReset = async () => {
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(AUTH.invalidEmail);
      return;
    }
    if (IS_MOCK) {
      setSent(true);
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await supabase!.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/reset`,
      });
      if (err) throw err;
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : AUTH.resetError);
    } finally {
      setBusy(false);
    }
  };

  const setPassword = async () => {
    setError(null);
    if (newPw.length < 6) {
      setError(AUTH.passwordMin);
      return;
    }
    if (newPw !== confirmPw) {
      setError(AUTH.passwordsDontMatch);
      return;
    }
    if (IS_MOCK) {
      nav('/login', { replace: true });
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await supabase!.auth.updateUser({ password: newPw });
      if (err) throw err;
      nav('/login', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : AUTH.resetError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-ink-100">
      <div className="w-full max-w-sm">
        <div className="text-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-brand-700 text-white flex items-center justify-center mx-auto mb-3 shadow-card">
            <LockIcon size={32} />
          </div>
          <h1 className="text-page-title font-bold text-ink-900">{AUTH.resetPassword}</h1>
        </div>

        <div className="card p-6">
          {error && <ErrorBanner message={error} />}

          {phase === 'request' && !sent && (
            <div className="space-y-3">
              <Field label={AUTH.email}>
                <input
                  className="input"
                  type="email"
                  placeholder={AUTH.emailPlaceholder}
                  value={email}
                  autoFocus
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') requestReset(); }}
                />
              </Field>
              <Button className="w-full" onClick={requestReset} disabled={busy}>
                {busy ? AUTH.processing : AUTH.resetPassword}
              </Button>
              <Button className="w-full" variant="secondary" onClick={() => nav('/login')}>
                <ArrowLeft size={14} /> {AUTH.backToLogin}
              </Button>
            </div>
          )}

          {phase === 'request' && sent && (
            <div className="text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-success-50 text-success-600 flex items-center justify-center mx-auto">
                <CheckCircle2 size={28} />
              </div>
              <p className="text-sm text-ink-600">{AUTH.resetSent}</p>
              <Button className="w-full" onClick={() => nav('/login', { replace: true })}>
                {AUTH.backToLogin}
              </Button>
            </div>
          )}

          {phase === 'set' && (
            <div className="space-y-3">
              <p className="text-sm text-ink-500 flex items-center gap-2">
                <Mail size={14} className="inline" /> {AUTH.newPassword}
              </p>
              <Field label={AUTH.newPassword}>
                <input
                  className="input"
                  type="password"
                  placeholder={AUTH.passwordPlaceholder}
                  value={newPw}
                  autoFocus
                  onChange={(e) => setNewPw(e.target.value)}
                />
              </Field>
              <Field label={AUTH.confirmPassword}>
                <input
                  className="input"
                  type="password"
                  placeholder={AUTH.confirmPassword}
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') setPassword(); }}
                />
              </Field>
              <Button className="w-full" onClick={setPassword} disabled={busy}>
                {busy ? AUTH.processing : AUTH.resetPassword}
              </Button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
