/**
 * invite-staff — add a staff member (auth account + staff row).
 * Access: owner OR any role with `staff_manage` permission.
 * Env (auto-injected by Supabase): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// Set APP_ORIGIN as an Edge Function secret to your deployed HTTPS origin.
const APP_ORIGIN = (Deno.env.get('APP_ORIGIN') || '').replace(/\/+$/, '');
const ALLOWED_ORIGINS = [APP_ORIGIN, 'http://localhost:5173', 'http://localhost:3000'];

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : APP_ORIGIN,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function json(req: Request, body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(req) },
  });
}

// supabase-js v2 has no getUserByEmail, so search with listUsers
async function findAuthUserByEmail(email: string) {
  const perPage = 1000;
  let page = 1;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const found = data.users.find((u) => (u.email || '').toLowerCase() === email);
    if (found) return found;
    if (data.users.length < perPage) return null;
    page++;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return json(req, { error: 'Method not allowed. Use POST.' }, 405);
  }

  try {
    const body = await req.json();
    const email = String(body?.email || '').trim().toLowerCase();
    const name = String(body?.name || '').trim();
    const phone = String(body?.phone || '').trim();
    const role = String(body?.role || 'staff').trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json(req, { error: 'Please enter a valid email address.' }, 400);
    }
    if (!name) {
      return json(req, { error: 'Staff name is required.' }, 400);
    }
    if (!role) {
      return json(req, { error: 'Role is required.' }, 400);
    }

    const authHeader = req.headers.get('Authorization') || '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '');

    const caller = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    });

    // 1. Verify caller
    const { data: userData, error: userErr } = await caller.auth.getUser(jwt);
    if (userErr || !userData?.user) {
      return json(req, { error: 'Please sign in to add staff.' }, 401);
    }

    // 2. Permission check (owner passes automatically inside user_can)
    const { data: canData, error: canErr } = await caller.rpc('user_can', {
      p_permission: 'staff_manage',
    });
    if (canErr) {
      return json(req, { error: `Could not verify permissions. ${canErr.message}` }, 500);
    }
    if (!canData) {
      return json(req, { error: 'Only the owner or a role with staff_manage permission can add staff.' }, 403);
    }

    // 3. Does the email already have an auth account?
    let existingUser = null;
    try {
      existingUser = await findAuthUserByEmail(email);
    } catch (e) {
      return json(req, { error: `Could not check the existing account. ${(e as Error).message}` }, 500);
    }
    const emailExists = Boolean(existingUser);

    // 4. Invite if new
    if (!emailExists) {
      const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
        redirectTo: `${APP_ORIGIN}/auth/callback`,
        data: { name, phone, role },
      });
      if (inviteErr) {
        const msg = String(inviteErr.message || '').toLowerCase();
        const alreadyThere = msg.includes('already') || msg.includes('exists') || msg.includes('registered');
        if (!alreadyThere) {
          return json(req, { error: `Could not send the invite email. ${inviteErr.message}` }, 500);
        }
      }
    }

    // 5. Insert or update staff row
    const { data: listData, error: listErr } = await caller.rpc('list_staff_admin');
    if (listErr) {
      return json(req, { error: `Could not check existing staff. ${listErr.message}` }, 500);
    }
    const existingRow = (listData as { id: string; email: string }[] | null)?.find(
      (r) => r.email?.toLowerCase() === email,
    );

    let staffId: string | null = null;

    if (existingRow) {
      const { error: updErr } = await caller.rpc('update_staff', {
        p_staff_id: existingRow.id,
        p_name: name,
        p_phone: phone,
        p_role: role,
        p_active: true,
      });
      if (updErr) {
        return json(req, { error: `Could not update the staff record. ${updErr.message}` }, 500);
      }
      staffId = existingRow.id;
    } else {
      const { data: addData, error: addErr } = await caller.rpc('add_staff', {
        p_email: email,
        p_name: name,
        p_phone: phone,
        p_role: role,
      });
      if (addErr) {
        return json(req, { error: `Could not save the staff record. ${addErr.message}` }, 500);
      }
      staffId = addData as string;
    }

    const action = emailExists || existingRow ? 'linked' : 'invited';
    const message = emailExists
      ? 'This email already has an account — linked it to the staff list.'
      : `Staff invited — a confirmation link was sent to ${email}.`;

    return json(req, { ok: true, email, action, staff_id: staffId, message }, 200);
  } catch (e) {
    return json(req, { error: `Server error. ${(e as Error).message}` }, 500);
  }
});
