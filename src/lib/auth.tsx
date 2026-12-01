import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User, Role } from './types';
import { supabase, IS_MOCK, SETUP_INCOMPLETE, SITE_URL } from './supabase';
import { AUTH } from './strings';

export class AccessDeniedError extends Error {
  constructor(msg?: string) {
    super(msg ?? AUTH.noAccess);
  }
}

interface AuthContextValue {
  user: User | null;
  denied: boolean;
  loading: boolean;
  signInWithOtp(email: string, otp: string): Promise<void>;
  requestOtp(email: string): Promise<void>;
  signInWithGoogle(): Promise<void>;
  signInWithPassword(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const MOCK_USERS: Record<string, User> = {
  'owner@odhavmobs.com': { id: 'mock-owner', email: 'owner@odhavmobs.com', name: 'Owner', role: 'owner' },
  'staff@odhavmobs.com': { id: 'mock-staff', email: 'staff@odhavmobs.com', name: 'Staff', role: 'staff' },
};

function mockSession(): User | null {
  try {
    const raw = localStorage.getItem('om_user');
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

async function resolveRole(email: string, uid: string): Promise<Role | null> {
  if (IS_MOCK) return (MOCK_USERS[email.toLowerCase()]?.role) ?? null;
  const { data, error } = await supabase!.rpc('get_user_role', { uid });
  if (error) throw error;
  return (data as Role) || null;
}

/**
 * Post-login access check. Calls can_login_self() which reads the caller's own
 * JWT (no email needed). Returns true if the user may stay signed in.
 *
 * Network behaviour: can_login_self() can fail on a slow/flaky network. We
 * retry once; if it still fails we throw (caller shows an error) instead of
 * signing the user out — so a disabled check never kicks a good user out on a
 * network blip, but a genuinely disabled account is still signed out.
 *
 * Returns: true (allowed) | false (denied) | throws on persistent network error.
 */
async function checkLoginAccess(): Promise<boolean> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await supabase!.rpc('can_login_self');
    if (!error) return !!data;
    lastErr = error;
    if (attempt === 0) continue; // retry once on network error
  }
  throw lastErr;
}

function buildUser(email: string, uid: string, role: Role): User {
  return { id: uid, email, name: email, role };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      if (SETUP_INCOMPLETE) {
        // Env vars missing — setup gate will show; do not attempt login
        setLoading(false);
        return;
      }
      if (IS_MOCK) {
        setUser(mockSession());
        setLoading(false);
        return;
      }
      const { data } = await supabase!.auth.getSession();
      if (data?.session?.user) {
        const sessionUser = data.session.user;
        // Session restore: verify access. Network error → keep signed in,
        // show error later; access denied → sign out.
        let allowed = true;
        try {
          allowed = await checkLoginAccess();
        } catch {
          // network error — do not sign out; UI can surface a banner if needed
          allowed = true;
        }
        if (!allowed) {
          await supabase!.auth.signOut().catch(() => {});
          setDenied(true);
        } else {
          const role = await resolveRole(sessionUser.email || '', sessionUser.id).catch(() => null);
          if (role) {
            setUser(buildUser(sessionUser.email || '', sessionUser.id, role));
          } else {
            setDenied(true);
          }
        }
      }
      setLoading(false);
    })();
  }, []);

  const requestOtp = async (email: string): Promise<void> => {
    if (IS_MOCK) {
      if (!MOCK_USERS[email.toLowerCase()]) {
        throw new AccessDeniedError('Demo mode only works with the allowed demo accounts');
      }
      return;
    }
    // No pre-check (can_login_staff is revoked from anon). Send OTP with
    // shouldCreateUser: false so unknown emails never get an account.
    const { error: sendErr } = await supabase!.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${SITE_URL}/auth/callback`,
      },
    });
    if (sendErr) {
      // Surface the real error — helps diagnose rate limits / mailer issues
      const detail = sendErr.message || sendErr.status || 'try again';
      throw new Error(`${AUTH.emailNotSent} — ${detail}`);
    }
  };

  const signInWithOtp = async (email: string, otp: string): Promise<void> => {
    if (IS_MOCK) {
      const u = MOCK_USERS[email.toLowerCase()];
      if (!u) throw new AccessDeniedError();
      if (otp !== '123456') throw new Error('Wrong demo OTP');
      localStorage.setItem('om_user', JSON.stringify(u));
      setUser(u);
      return;
    }
    const { data, error } = await supabase!.auth.verifyOtp({ email, token: otp, type: 'email' });
    if (error) throw new Error(AUTH.otpFailed);
    if (!data?.user) throw new Error(AUTH.loginFailed);
    // Post-login access check
    let allowed = true;
    try {
      allowed = await checkLoginAccess();
    } catch {
      // network error — do not sign out, let the caller show an error
      throw new Error(AUTH.loginFailed);
    }
    if (!allowed) {
      await supabase!.auth.signOut().catch(() => {});
      setDenied(true);
      throw new AccessDeniedError();
    }
    const role = await resolveRole(data.user.email || '', data.user.id);
    if (!role) {
      setDenied(true);
      throw new AccessDeniedError();
    }
    setUser(buildUser(data.user.email || '', data.user.id, role));
  };

  const signInWithGoogle = async (): Promise<void> => {
    if (IS_MOCK) {
      const u = MOCK_USERS['owner@odhavmobs.com'];
      localStorage.setItem('om_user', JSON.stringify(u));
      setUser(u);
      return;
    }
    await supabase!.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${SITE_URL}/auth/callback` },
    });
    // The redirect reloads the app; session restore (AuthCallback → provider)
    // runs the access check on return.
    const { data } = await supabase!.auth.getSession();
    if (data?.session?.user) {
      const sessionUser = data.session.user;
      let allowed = true;
      try {
        allowed = await checkLoginAccess();
      } catch {
        throw new Error(AUTH.googleFailed);
      }
      if (!allowed) {
        await supabase!.auth.signOut().catch(() => {});
        setDenied(true);
        throw new AccessDeniedError();
      }
      const role = await resolveRole(sessionUser.email || '', sessionUser.id);
      if (role) {
        setUser(buildUser(sessionUser.email || '', sessionUser.id, role));
        return;
      }
      setDenied(true);
      throw new AccessDeniedError();
    }
    throw new Error(AUTH.googleFailed);
  };

  const signInWithPassword = async (email: string, password: string): Promise<void> => {
    if (IS_MOCK) {
      if (!MOCK_USERS[email.toLowerCase()]) throw new AccessDeniedError();
      if (!password) throw new Error('Enter your password');
      const u = MOCK_USERS[email.toLowerCase()];
      localStorage.setItem('om_user', JSON.stringify(u));
      setUser(u);
      return;
    }
    // Sign in first (no pre-check — can_login_staff is revoked from anon).
    const { data, error } = await supabase!.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      // GoTrue InvalidLogin → wrong email or password; rate limit → too many attempts
      const msg = (error.message || '').toLowerCase();
      if (msg.includes('rate') || msg.includes('too many') || error.status === 429) {
        throw new Error(AUTH.tooManyAttempts);
      }
      throw new Error(AUTH.wrongCredentials);
    }
    if (!data?.user) throw new Error(AUTH.loginFailed);
    // Post-login access check
    let allowed = true;
    try {
      allowed = await checkLoginAccess();
    } catch {
      // network error — do not sign out, let the caller show an error
      throw new Error(AUTH.loginFailed);
    }
    if (!allowed) {
      await supabase!.auth.signOut().catch(() => {});
      setDenied(true);
      throw new AccessDeniedError();
    }
    const role = await resolveRole(data.user.email || '', data.user.id);
    if (!role) {
      setDenied(true);
      throw new AccessDeniedError();
    }
    setUser(buildUser(data.user.email || '', data.user.id, role));
  };

  const signOut = async (): Promise<void> => {
    if (IS_MOCK) {
      localStorage.removeItem('om_user');
      setUser(null);
      return;
    }
    await supabase!.auth.signOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, denied, loading, signInWithOtp, requestOtp, signInWithGoogle, signInWithPassword, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside provider');
  return ctx;
}
