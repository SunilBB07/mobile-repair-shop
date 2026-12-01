import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase, IS_MOCK } from '../lib/supabase';
import { Button, Spinner } from '../components/ui';
import { AUTH } from '../lib/strings';
import { Lock as LockIcon } from 'lucide-react';

/**
 * /auth/callback — Google OAuth + OTP redirect landing page.
 * 1. URL has error/error_description → show a clear message + try again
 * 2. URL has code → exchangeCodeForSession → session resolve → access check → /jobs
 * 3. Nothing → if a session exists go to /jobs, else /login
 */
export function AuthCallbackPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [message, setMessage] = useState<string | null>(null);
  const [rawError, setRawError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const err = params.get('error');
    const errDesc = params.get('error_description');

    // 1. error → clear message + raw detail for diagnosis
    if (err || errDesc) {
      const raw = (errDesc || err || 'unknown error').toLowerCase();
      const hint =
        raw.includes('server_error') || raw.includes('500')
          ? AUTH.callbackErrors.server
          : raw.includes('captcha')
            ? AUTH.callbackErrors.captcha
            : raw.includes('rate')
              ? AUTH.callbackErrors.rate
              : raw.includes('redirect') || raw.includes('origin') || raw.includes('uri')
                ? AUTH.callbackErrors.redirect
                : AUTH.callbackErrors.generic;
      setMessage(hint);
      setRawError(errDesc || err || 'unknown error');
      return;
    }

    if (IS_MOCK || !supabase) {
      nav('/jobs', { replace: true });
      return;
    }

    const code = params.get('code');

    /** Run the post-login access check; sign out + navigate if denied. */
    const resolveAfterLogin = async (uid: string) => {
      if (!supabase) {
        nav('/login', { replace: true });
        return;
      }
      // Access check with one retry on network error.
      let allowed = true;
      for (let attempt = 0; attempt < 2; attempt++) {
        const { data: allowedData, error: allowErr } = await supabase.rpc('can_login_self');
        if (!allowErr) {
          allowed = !!allowedData;
          break;
        }
        if (attempt === 0) continue;
        allowed = true; // network error → do not sign out
      }
      if (!allowed) {
        await supabase.auth.signOut().catch(() => {});
        setMessage(AUTH.noAccess);
        return;
      }
      const { data: roleData } = await supabase.rpc('get_user_role', { uid });
      if (!roleData) {
        await supabase.auth.signOut().catch(() => {});
        setMessage(AUTH.noAccess);
        return;
      }
      nav('/jobs', { replace: true });
    };

    if (code) {
      // 2. OAuth code → session exchange
      setBusy(true);
      (async () => {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        setBusy(false);
        if (error) {
          setMessage(`${AUTH.loginFailed}: ${error.message}`);
          return;
        }
        const { data } = await supabase.auth.getSession();
        if (data?.session?.user) {
          await resolveAfterLogin(data.session.user.id);
        } else {
          setMessage(AUTH.callbackErrors.generic);
        }
      })();
      return;
    }

    // 3. no code (OTP redirect or direct load) — existing session check
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.user) {
        await resolveAfterLogin(data.session.user.id);
      } else {
        nav('/login', { replace: true });
      }
    })();
  }, [params, nav]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-ink-100">
      <div className="w-full max-w-sm">
        {busy ? (
          <Spinner label={AUTH.processing} />
        ) : (
          <div className="card p-6 text-center">
            <div className="text-5xl mb-3"><LockIcon size={48} /></div>
            <h1 className="text-lg font-extrabold text-ink-900">{AUTH.callbackTitle}</h1>
            {message ? (
              <>
                <p className="text-sm text-danger-600 mt-3 break-words">{message}</p>
                {rawError && (
                  <p className="text-xs text-ink-500 mt-2 break-words font-mono bg-ink-50 rounded-lg px-3 py-2">
                    {rawError}
                  </p>
                )}
                <Button className="w-full mt-4" onClick={() => nav('/login', { replace: true })}>
                  {AUTH.tryAgain}
                </Button>
              </>
            ) : (
              <p className="text-sm text-ink-500 mt-3">{AUTH.processing}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
