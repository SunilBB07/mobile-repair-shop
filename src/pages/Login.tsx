import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, AccessDeniedError } from '../lib/auth';
import { IS_MOCK } from '../lib/supabase';
import { AUTH } from '../lib/strings';
import { Button, ErrorBanner } from '../components/ui';
import { ArrowLeft, Globe, Wrench } from 'lucide-react';

export function LoginPage() {
  const { signInWithOtp, requestOtp, signInWithGoogle, signInWithPassword } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [phase, setPhase] = useState<'email' | 'otp' | 'password'>('email');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const askOtp = async () => {
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(AUTH.invalidEmail);
      return;
    }
    setBusy(true);
    try {
      await requestOtp(email.trim());
      setPhase('otp');
    } catch (e) {
      setError(e instanceof Error ? e.message : AUTH.emailNotSent);
    } finally {
      setBusy(false);
    }
  };

  const submitOtp = async () => {
    setError(null);
    if (otp.length < 4) {
      setError(AUTH.invalidOtp);
      return;
    }
    setBusy(true);
    try {
      await signInWithOtp(email.trim(), otp.trim());
      nav('/jobs');
    } catch (e) {
      setError(e instanceof AccessDeniedError ? e.message : e instanceof Error ? e.message : AUTH.loginFailed);
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      nav('/jobs');
    } catch (e) {
      setError(e instanceof Error ? e.message : AUTH.googleFailed);
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = async () => {
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(AUTH.invalidEmail);
      return;
    }
    if (password.length < 6) {
      setError(AUTH.passwordMin);
      return;
    }
    setBusy(true);
    try {
      await signInWithPassword(email.trim(), password);
      nav('/jobs');
    } catch (e) {
      setError(e instanceof AccessDeniedError ? e.message : e instanceof Error ? e.message : AUTH.loginFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-ink-100">
      <div className="w-full max-w-sm">
        <div className="text-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-brand-700 text-white flex items-center justify-center mx-auto mb-3 shadow-card">
            <Wrench size={32} />
          </div>
          <h1 className="text-page-title font-bold text-ink-900">{AUTH.appName}</h1>
          <p className="text-sm text-ink-500 mt-1">{AUTH.tagline}</p>
        </div>

        <div className="card p-6">
          {IS_MOCK && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-700 font-semibold mb-4">
              {AUTH.demoMode}
            </div>
          )}

          {error && <ErrorBanner message={error} />}

          {phase === 'email' && (
            <div className="space-y-3">
              <div>
                <label className="label">{AUTH.email}</label>
                <input
                  className="input"
                  type="email"
                  placeholder={AUTH.emailPlaceholder}
                  value={email}
                  autoFocus
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') askOtp(); }}
                />
              </div>
              <Button className="w-full" onClick={askOtp} disabled={busy}>
                {busy ? AUTH.processing : AUTH.sendOtp}
              </Button>
              <Button
                className="w-full"
                variant="ghost"
                onClick={() => { setPhase('password'); setError(null); }}
                disabled={busy}
              >
                {AUTH.useEmailPassword}
              </Button>
              <Button className="w-full" variant="secondary" onClick={google} disabled={busy}>
                <Globe size={16} className="inline" /> {AUTH.loginWithGoogle}
              </Button>
              <p className="text-center text-xs text-ink-400 pt-1">
                <a href="/auth/reset" className="text-brand-700 font-semibold">{AUTH.forgotPassword}</a>
              </p>
            </div>
          )}

          {phase === 'password' && (
            <div className="space-y-3">
              <div>
                <label className="label">{AUTH.email}</label>
                <input
                  className="input"
                  type="email"
                  placeholder={AUTH.emailPlaceholder}
                  value={email}
                  autoFocus
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') submitPassword(); }}
                />
              </div>
              <div>
                <label className="label">{AUTH.password}</label>
                <input
                  className="input font-mono"
                  type="password"
                  placeholder={AUTH.passwordPlaceholder}
                  value={password}
                  autoFocus={!email}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') submitPassword(); }}
                />
              </div>
              <Button className="w-full" onClick={submitPassword} disabled={busy}>
                {busy ? AUTH.signingIn : AUTH.signIn}
              </Button>
              <Button className="w-full" variant="secondary" onClick={() => { setPhase('email'); setError(null); }}>
                <ArrowLeft size={14} /> {AUTH.backToLogin}
              </Button>
              <p className="text-center text-xs text-ink-400 pt-1">
                <a href="/auth/reset" className="text-brand-700 font-semibold">{AUTH.forgotPassword}</a>
              </p>
            </div>
          )}

          {phase === 'otp' && (
            <div className="space-y-3">
              <div>
                <label className="label">{AUTH.otp} ({AUTH.otpSentTo})</label>
                <input
                  className="input font-mono tracking-widest text-center"
                  inputMode="numeric"
                  placeholder={AUTH.otpPlaceholder}
                  value={otp}
                  maxLength={8}
                  autoFocus
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  onKeyDown={(e) => { if (e.key === 'Enter') submitOtp(); }}
                />
              </div>
              <Button className="w-full" onClick={submitOtp} disabled={busy}>
                {busy ? AUTH.signingIn : AUTH.signIn}
              </Button>
              <Button className="w-full" variant="secondary" onClick={() => { setPhase('email'); setError(null); }}>
                <ArrowLeft size={14} /> {AUTH.backToLogin}
              </Button>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-ink-400 mt-4">
          {AUTH.onlyStaff}
        </p>
      </div>
    </div>
  );
}
