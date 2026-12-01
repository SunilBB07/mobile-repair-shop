-- ============================================================================
-- 0003_tracking.sql — Public Repair Tracking (Phase 2)
-- ----------------------------------------------------------------------------
-- Customer bina login ke apne job ka status dekh sake (QR / WhatsApp link /
-- job no + mobile last 4). Safety: sirf safe fields, koi listing/guessing nahi.
--
-- Idempotent — safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. track_attempts — wrong last-4 rate limiting (per job, 1 hour window)
--    Purani attempts (7 din se zyaada) track_by_job ke andar auto-clean hoti
--    rahti hain (trigger ki zaroorat nahi).
-- ---------------------------------------------------------------------------
create table if not exists public.track_attempts (
  job_no text not null,
  attempted_at timestamptz not null default now()
);

-- 7 din purana data hataao (manual ya track_by_job ke andar both work)
create or replace function public.cleanup_track_attempts()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.track_attempts
  where attempted_at < now() - interval '7 days';
end;
$$;

create index if not exists track_attempts_job_idx on public.track_attempts (job_no, attempted_at desc);

-- RLS on — anon ko direct access nahi, sirf security definer functions se
alter table public.track_attempts enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Shared safe-JSON builder — sirf public-safe fields, kisi bhi personal
--    data (customer name/mobile/IMEI/lock/photos/signature/note/technician)
--    kabhi nahi. Timeline = job_history ke status steps.
-- ---------------------------------------------------------------------------

-- Step labels in Hinglish timeline order
--   received → Checking → waiting_approval/waiting_part → in_repair → ready → delivered
create or replace function public.build_track_payload(p_job public.jobs)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select jsonb_build_object(
    'job_no', p_job.job_no,
    'brand', p_job.brand,
    'model', p_job.model,
    'status', p_job.status,
    'expected_delivery', p_job.expected_delivery,
    'estimate', p_job.estimate,
    'advance', p_job.advance,
    'amount_due', p_job.estimate - p_job.advance,
    'warranty_days', p_job.warranty_days,
    'delivered_at', p_job.delivered_at,
    'closed_at', p_job.closed_at,
    -- timeline: har step ka date-time (job_history se)
    'timeline', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'step', case h.to_status
            when 'received' then 'Received'
            when 'checking' then 'Checking'
            when 'waiting_approval' then 'Waiting approval'
            when 'waiting_part' then 'Waiting part'
            when 'in_repair' then 'In repair'
            when 'ready' then 'Ready'
            when 'delivered' then 'Delivered'
            when 'not_repairable' then 'Not repairable'
            when 'returned' then 'Returned'
            else h.to_status
          end,
          'at', h.created_at
        )
        order by h.created_at asc
      ), '[]'::jsonb)
      from public.job_history h
      where h.job_id = p_job.id
        and h.to_status in ('received','checking','waiting_approval','waiting_part','in_repair','ready','delivered','not_repairable','returned')
    ),
    'shop', (
      select jsonb_build_object(
        'name', coalesce(s.value, 'Mobile Repair Shop'),
        'address', coalesce((select s2.value from public.settings s2 where s2.key = 'shop_address'), ''),
        'phone', coalesce((select s3.value from public.settings s3 where s3.key = 'shop_phone'), '+91 9XXXX XXXXX')
      )
      from public.settings s
      where s.key = 'shop_name'
    )
  );
$$;

-- expired check — delivered/closed ke 30 din baad tracking band
create or replace function public.is_track_expired(p_job public.jobs)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(p_job.delivered_at, p_job.closed_at) is not null
     and coalesce(p_job.delivered_at, p_job.closed_at) < now() - interval '30 days';
$$;

-- ---------------------------------------------------------------------------
-- 3. track_by_token(p_token text) — QR / WhatsApp link se direct entry
--    Token = 24 hex chars. Galti pe wahi generic message.
-- ---------------------------------------------------------------------------
create or replace function public.track_by_token(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  j public.jobs;
  payload jsonb;
begin
  -- strict token validation: 24 hex chars
  if p_token is null or length(p_token) <> 24 or p_token !~ '^[0-9a-f]{24}$' then
    return jsonb_build_object('found', false, 'message', 'Job nahi mila, details check karein');
  end if;

  select * into j from public.jobs where tracking_token = lower(p_token) limit 1;
  if not found then
    return jsonb_build_object('found', false, 'message', 'Job nahi mila, details check karein');
  end if;

  if public.is_track_expired(j) then
    return jsonb_build_object('found', true, 'expired', true, 'message', 'Ye job band ho chuka hai, dukaan se sampark karein');
  end if;

  payload := public.build_track_payload(j);
  return jsonb_build_object('found', true, 'expired', false) || payload;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. track_by_job(p_job_no text, p_last4 text) — manual entry
--    job no = OM-\d{4}; last4 = 4 digits. Rate limit: 1 ghanta mein 5 galat
--    last4 tries → job 1 ghanta block. Sab galti pe ek hi generic message.
-- ---------------------------------------------------------------------------
create or replace function public.track_by_job(p_job_no text, p_last4 text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  j public.jobs;
  payload jsonb;
  wrong_count int;
  blocked boolean;
begin
  -- 7 din purani attempts saaf kar do (har call pe, asar tab bhi hai)
  perform public.cleanup_track_attempts();

  -- strict input validation
  if p_job_no is null or p_job_no !~ '^OM-[0-9]{4}$' then
    return jsonb_build_object('found', false, 'message', 'Job nahi mila, details check karein');
  end if;
  if p_last4 is null or length(p_last4) <> 4 or p_last4 !~ '^[0-9]{4}$' then
    return jsonb_build_object('found', false, 'message', 'Job nahi mila, details check karein');
  end if;

  -- rate limit check: pichhle 1 ghante mein 5+ galat attempts → block
  select count(*) into wrong_count
  from public.track_attempts
  where job_no = p_job_no
    and attempted_at > now() - interval '1 hour';

  blocked := wrong_count >= 5;
  if blocked then
    return jsonb_build_object('found', false, 'blocked', true, 'message', 'Job nahi mila, details check karein');
  end if;

  select * into j from public.jobs where job_no = p_job_no limit 1;
  if not found then
    return jsonb_build_object('found', false, 'message', 'Job nahi mila, details check karein');
  end if;

  -- last 4 digits match nahi → attempt record + generic message
  if right(coalesce(j.customer_mobile, ''), 4) <> p_last4 then
    insert into public.track_attempts (job_no) values (p_job_no);
    return jsonb_build_object('found', false, 'message', 'Job nahi mila, details check karein');
  end if;

  if public.is_track_expired(j) then
    return jsonb_build_object('found', true, 'expired', true, 'message', 'Ye job band ho chuka hai, dukaan se sampark karein');
  end if;

  payload := public.build_track_payload(j);
  return jsonb_build_object('found', true, 'expired', false) || payload;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. regen_tracking_token — owner hi call kar sakta hai; naya token banate
--    hain, purana link/QR band ho jata hai.
-- ---------------------------------------------------------------------------
create or replace function public.regen_tracking_token(p_job_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  new_token text;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi link badal sakta hai';
  end if;
  new_token := encode(gen_random_bytes(12), 'hex');
  update public.jobs
    set tracking_token = new_token,
        updated_at = now()
  where id = p_job_id;
  return new_token;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Execute rights — anon aur authenticated dono call kar sakte hain
--    (public tracking ke liye anon bhi allowed — sirf dono functions tak)
-- ---------------------------------------------------------------------------
revoke execute on function public.track_by_token(text) from public;
grant execute on function public.track_by_token(text) to anon, authenticated;
revoke execute on function public.track_by_job(text, text) from public;
grant execute on function public.track_by_job(text, text) to anon, authenticated;

-- internal helpers — anon ko execute nahi
revoke execute on function public.build_track_payload(public.jobs) from anon, public;
grant execute on function public.build_track_payload(public.jobs) to authenticated;
revoke execute on function public.is_track_expired(public.jobs) from anon, public;
grant execute on function public.is_track_expired(public.jobs) to authenticated;
revoke execute on function public.cleanup_track_attempts() from anon, public;
grant execute on function public.cleanup_track_attempts() to authenticated;
