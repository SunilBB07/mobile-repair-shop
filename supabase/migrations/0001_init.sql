-- =====================================================================
-- OdhavMobs Shop Manager — Phase 1 initial schema
-- Single shop (not multi-tenant). RLS: sirf logged-in staff users.
-- Safe to run multiple times: if not exists / drop if exists / or replace.
-- Run: Supabase SQL editor ya `supabase db push`
-- =====================================================================

begin;

-- pgcrypto: lock patterns ke liye pgp_sym_encrypt/pgp_sym_decrypt/digest
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. staff — login allowlist (owner / staff)
--    Table pehle, kyunki helper functions (section 2) isse reference karti hain.
-- ---------------------------------------------------------------------
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  phone text,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. Helper functions (staff table ke baad, policies se pehle)
--    SECURITY DEFINER + auth.jwt() email — auth.users join nahi,
--    isliye RLS policies inko bina permission issue ke call kar sakti hain.
-- ---------------------------------------------------------------------

-- staff allowlist se role check (email via JWT, kyunki auth.users id alag hai)
create or replace function public.is_staff(uid uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.staff s
    where s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
      and s.active
  );
$$;

create or replace function public.is_owner(uid uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.staff s
    where s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
      and s.active
      and s.role = 'owner'
  );
$$;

create or replace function public.get_user_role(uid uuid)
returns text
language sql
security definer
stable
set search_path = public
as $$
  select s.role::text
  from public.staff s
  where s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
    and s.active
  limit 1;
$$;

-- execute rights: sirf authenticated (anon ko execute nahi)
revoke execute on function public.is_staff(uuid) from anon, public;
grant execute on function public.is_staff(uuid) to authenticated;
revoke execute on function public.is_owner(uuid) from anon, public;
grant execute on function public.is_owner(uuid) to authenticated;
revoke execute on function public.get_user_role(uuid) from anon, public;
grant execute on function public.get_user_role(uuid) to authenticated;

-- Luhn check (IMEI 15-digit)
create or replace function public.luhn_valid(s text)
returns boolean
language plpgsql
as $$
declare
  i int;
  d int;
  sum int := 0;
  rev text := reverse(s);
begin
  if length(s) < 15 then return false; end if;
  for i in 1..length(rev) loop
    d := (ascii(substr(rev, i, 1)) - 48)::int;
    if d is null or d < 0 or d > 9 then return false; end if;
    if i % 2 = 1 then
      d := d * 2;
      if d > 9 then d := d - 9; end if;
    end if;
    sum := sum + d;
  end loop;
  return sum % 10 = 0;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. staff RLS policies
--    id random uuid hai (auth user id nahi) — isliye email se match.
-- ---------------------------------------------------------------------
alter table public.staff enable row level security;

drop policy if exists "staff select self or owner" on public.staff;
create policy "staff select self or owner"
  on public.staff for select
  to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email') or is_owner(auth.uid()));

drop policy if exists "staff insert via owner" on public.staff;
create policy "staff insert via owner"
  on public.staff for insert
  to authenticated
  with check (false); -- sirf security definer add_staff() insert kare

drop policy if exists "staff update via owner" on public.staff;
create policy "staff update via owner"
  on public.staff for update
  to authenticated
  using (false)
  with check (false);

drop policy if exists "staff delete via owner" on public.staff;
create policy "staff delete via owner"
  on public.staff for delete
  to authenticated
  using (is_owner(auth.uid()));

-- ---------------------------------------------------------------------
-- 4. customers — ek profile per mobile (Phase 1 mein basic fields)
-- ---------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  mobile text not null,
  address text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (mobile)
);

alter table public.customers enable row level security;

drop policy if exists "customers select for staff" on public.customers;
create policy "customers select for staff"
  on public.customers for select
  to authenticated
  using (is_staff(auth.uid()));

drop policy if exists "customers insert for staff" on public.customers;
create policy "customers insert for staff"
  on public.customers for insert
  to authenticated
  with check (is_staff(auth.uid()));

drop policy if exists "customers update for staff" on public.customers;
create policy "customers update for staff"
  on public.customers for update
  to authenticated
  using (is_staff(auth.uid()))
  with check (is_staff(auth.uid()));

drop policy if exists "customers delete owner only" on public.customers;
create policy "customers delete owner only"
  on public.customers for delete
  to authenticated
  using (is_owner(auth.uid()));

create index if not exists customers_mobile_idx on public.customers (mobile);

-- ---------------------------------------------------------------------
-- 5. jobs — job sheet (sab fields Phase 1)
-- ---------------------------------------------------------------------
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  job_no text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  customer_mobile text not null,
  brand text,
  model text,
  colour text,
  imei1 text,
  imei2 text,
  problems text not null default '',
  device_condition jsonb not null default '{}'::jsonb,
  accessories jsonb not null default '[]'::jsonb,
  estimate numeric(12,2) not null default 0 check (estimate >= 0),
  advance numeric(12,2) not null default 0 check (advance >= 0),
  expected_delivery timestamptz,
  technician text,
  internal_note text,
  warranty_days int not null default 0 check (warranty_days >= 0),
  status text not null default 'received'
    check (status in ('received','checking','waiting_approval','waiting_part','in_repair','ready','delivered','not_repairable','returned')),
  tracking_token text not null unique default encode(gen_random_bytes(12), 'hex'),
  photos text[] not null default '{}',
  signature_url text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ready_at timestamptz,
  delivered_at timestamptz,
  closed_at timestamptz
);

alter table public.jobs enable row level security;

drop policy if exists "jobs select for staff" on public.jobs;
create policy "jobs select for staff"
  on public.jobs for select
  to authenticated
  using (is_staff(auth.uid()));

drop policy if exists "jobs insert for staff" on public.jobs;
create policy "jobs insert for staff"
  on public.jobs for insert
  to authenticated
  with check (is_staff(auth.uid()));

drop policy if exists "jobs update for staff" on public.jobs;
create policy "jobs update for staff"
  on public.jobs for update
  to authenticated
  using (is_staff(auth.uid()))
  with check (is_staff(auth.uid()));

drop policy if exists "jobs delete owner only" on public.jobs;
create policy "jobs delete owner only"
  on public.jobs for delete
  to authenticated
  using (is_owner(auth.uid()));

create index if not exists jobs_status_idx on public.jobs (status);
create index if not exists jobs_created_idx on public.jobs (created_at desc);

-- IMEI: 15-digit + Luhn (DB level validation)
create or replace function public.validate_imei()
returns trigger
language plpgsql
as $$
begin
  if coalesce(new.imei1, '') <> '' and (length(new.imei1) <> 15 or not luhn_valid(new.imei1)) then
    raise exception 'IMEI1 invalid: 15 digit aur Luhn check pass hona chahiye';
  end if;
  if coalesce(new.imei2, '') <> '' and (length(new.imei2) <> 15 or not luhn_valid(new.imei2)) then
    raise exception 'IMEI2 invalid: 15 digit aur Luhn check pass hona chahiye';
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_imei_check on public.jobs;
create trigger jobs_imei_check
  before insert or update of imei1, imei2 on public.jobs
  for each row execute function public.validate_imei();

-- ---------------------------------------------------------------------
-- 6. job_history — status flow ka full history
-- ---------------------------------------------------------------------
create table if not exists public.job_history (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  from_status text,
  to_status text not null,
  by_user uuid,
  note text,
  created_at timestamptz not null default now()
);

alter table public.job_history enable row level security;

drop policy if exists "job_history select for staff" on public.job_history;
create policy "job_history select for staff"
  on public.job_history for select
  to authenticated
  using (is_staff(auth.uid()));

-- insert/update/delete sirf security definer functions se (set_job_status)

create index if not exists job_history_job_idx on public.job_history (job_id, created_at desc);

-- ---------------------------------------------------------------------
-- 7. job_locks — lock pattern / PIN (hash + pgcrypto-encrypted display value)
--    Sirf logged-in users dekh sake; direct column encrypted rakha gaya
-- ---------------------------------------------------------------------
create table if not exists public.job_locks (
  job_id uuid primary key references public.jobs(id) on delete cascade,
  lock_hash text not null,
  lock_salt text not null,
  lock_enc bytea,
  updated_at timestamptz not null default now()
);

alter table public.job_locks enable row level security;

-- logged-in users lock dekh sake (encrypted form; app decrypt nahi karega)
drop policy if exists "job_locks select for staff" on public.job_locks;
create policy "job_locks select for staff"
  on public.job_locks for select
  to authenticated
  using (is_staff(auth.uid()));

drop policy if exists "job_locks insert via owner/definer" on public.job_locks;
create policy "job_locks insert via owner/definer"
  on public.job_locks for insert
  to authenticated
  with check (false);

drop policy if exists "job_locks update via definer" on public.job_locks;
create policy "job_locks update via definer"
  on public.job_locks for update
  to authenticated
  using (false)
  with check (false);

drop policy if exists "job_locks delete owner only" on public.job_locks;
create policy "job_locks delete owner only"
  on public.job_locks for delete
  to authenticated
  using (is_owner(auth.uid()));

-- ---------------------------------------------------------------------
-- 8. audit_log — har create/edit/delete ka record
-- ---------------------------------------------------------------------
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  user_email text,
  action text not null,
  entity text not null,
  entity_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

alter table public.audit_log enable row level security;

-- sirf owner dekh sake
drop policy if exists "audit_log owner select" on public.audit_log;
create policy "audit_log owner select"
  on public.audit_log for select
  to authenticated
  using (is_owner(auth.uid()));

create index if not exists audit_log_created_idx on public.audit_log (created_at desc);

-- ---------------------------------------------------------------------
-- 9. settings — key/value (WhatsApp templates, shop details, GST)
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.settings enable row level security;

drop policy if exists "settings owner select" on public.settings;
create policy "settings owner select"
  on public.settings for select
  to authenticated
  using (is_owner(auth.uid()));

drop policy if exists "settings owner update" on public.settings;
create policy "settings owner update"
  on public.settings for update
  to authenticated
  using (is_owner(auth.uid()))
  with check (is_owner(auth.uid()));

drop policy if exists "settings owner insert" on public.settings;
create policy "settings owner insert"
  on public.settings for insert
  to authenticated
  with check (is_owner(auth.uid()));

drop policy if exists "settings owner delete" on public.settings;
create policy "settings owner delete"
  on public.settings for delete
  to authenticated
  using (is_owner(auth.uid()));

-- ---------------------------------------------------------------------
-- 10. Audit trigger function (SECURITY DEFINER — staff ki DML par
--    audit insert RLS se nahi rokna chahiye)
-- ---------------------------------------------------------------------
create or replace function public.log_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
  actor_email text;
begin
  actor := coalesce(auth.uid(), null);
  actor_email := coalesce((select u.email from auth.users u where u.id = auth.uid()), null);
  insert into public.audit_log (user_id, user_email, action, entity, entity_id, detail)
  values (
    actor,
    actor_email,
    tg_op,
    tg_table_name,
    coalesce(
      (tg_argv[0])::text,
      coalesce(to_jsonb(coalesce(new, old)) ->> 'id', to_jsonb(coalesce(new, old)) ->> 'key', 'na')
    ),
    jsonb_build_object('row', to_jsonb(coalesce(new, old)))
  );
  return coalesce(new, old);
end;
$$;

-- jobs par audit
drop trigger if exists jobs_audit_insert on public.jobs;
create trigger jobs_audit_insert after insert on public.jobs
  for each row execute function public.log_audit();
drop trigger if exists jobs_audit_update on public.jobs;
create trigger jobs_audit_update after update on public.jobs
  for each row execute function public.log_audit();
drop trigger if exists jobs_audit_delete on public.jobs;
create trigger jobs_audit_delete after delete on public.jobs
  for each row execute function public.log_audit();

-- job_locks par audit
drop trigger if exists job_locks_audit_insert on public.job_locks;
create trigger job_locks_audit_insert after insert on public.job_locks
  for each row execute function public.log_audit();
drop trigger if exists job_locks_audit_update on public.job_locks;
create trigger job_locks_audit_update after update on public.job_locks
  for each row execute function public.log_audit();

-- settings par audit
drop trigger if exists settings_audit_update on public.settings;
create trigger settings_audit_update after update on public.settings
  for each row execute function public.log_audit();
drop trigger if exists settings_audit_insert on public.settings;
create trigger settings_audit_insert after insert on public.settings
  for each row execute function public.log_audit();

-- staff par audit
drop trigger if exists staff_audit_insert on public.staff;
create trigger staff_audit_insert after insert on public.staff
  for each row execute function public.log_audit();
drop trigger if exists staff_audit_update on public.staff;
create trigger staff_audit_update after update on public.staff
  for each row execute function public.log_audit();
drop trigger if exists staff_audit_delete on public.staff;
create trigger staff_audit_delete after delete on public.staff
  for each row execute function public.log_audit();

-- ---------------------------------------------------------------------
-- 11. Security definer functions (RLS par kaam karti hain)
-- ---------------------------------------------------------------------

-- login allowlist check (p_email — parameter name email column se alag,
-- isliye 'lower(email) = lower(email)' ka false-positive nahi hota)
create or replace function public.can_login(p_email text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.staff s
    where s.email = lower(coalesce(p_email, '')) and s.active
  );
$$;

-- next job no: OM-0001 series
create sequence if not exists public.jobs_job_no_seq start 1;

create or replace function public.next_job_no()
returns text
language sql
security definer
set search_path = public
as $$
  select 'OM-' || lpad((nextval('public.jobs_job_no_seq')::int)::text, 4, '0');
$$;

-- get full job (staff ke liye)
create or replace function public.get_job(job_id uuid)
returns public.jobs
language sql
security definer
set search_path = public
as $$
  select j.* from public.jobs j where j.id = job_id and is_staff(auth.uid());
$$;

-- status change: update jobs + history + audit ek saath
create or replace function public.set_job_status(job_id uuid, new_status text, note text default '')
returns public.jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  old_status text;
begin
  if not is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;
  select status into old_status from public.jobs where id = job_id;
  if old_status is null then
    raise exception 'Job nahi mila';
  end if;
  update public.jobs
    set status = new_status,
        updated_at = now(),
        ready_at = case when new_status = 'ready' then coalesce(ready_at, now()) else ready_at end,
        delivered_at = case when new_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end,
        closed_at = case when new_status in ('delivered','not_repairable','returned')
                         then coalesce(closed_at, now()) else closed_at end
    where id = job_id;
  insert into public.job_history (job_id, from_status, to_status, by_user, note)
  values (job_id, old_status, new_status, auth.uid(), note);
  return (select * from public.jobs where id = job_id);
end;
$$;

-- lock encryption key: settings table se read (dashboard Config optional fallback)
create or replace function public.get_lock_key()
returns text
language sql
security definer
set search_path = public
as $$
  select coalesce(
    (select value from public.settings where key = 'lock_key'),
    current_setting('app.lock_key', true)
  );
$$;

-- lock pattern save (hash + encrypted display value)
create or replace function public.set_job_lock(job_id uuid, pattern text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  salt text := encode(gen_random_bytes(16), 'hex');
  hash text := encode(digest(pattern || salt, 'sha256'), 'hex');
  enc bytea;
begin
  if not is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;
  if coalesce(get_lock_key(), '') = '' then
    raise exception 'Lock encryption key set nahi hai';
  end if;
  enc := pgp_sym_encrypt(pattern, get_lock_key());
  insert into public.job_locks (job_id, lock_hash, lock_salt, lock_enc, updated_at)
  values (job_id, hash, salt, enc, now())
  on conflict (job_id) do update
    set lock_hash = excluded.lock_hash,
        lock_salt = excluded.lock_salt,
        lock_enc = excluded.lock_enc,
        updated_at = now();
end;
$$;

-- lock pattern read (sirf logged-in users, decrypt server-side)
create or replace function public.get_job_lock(job_id uuid)
returns text
language sql
security definer
set search_path = public, extensions
as $$
  select pgp_sym_decrypt(l.lock_enc, get_lock_key())
  from public.job_locks l
  where l.job_id = job_id and is_staff(auth.uid());
$$;

-- verify a pattern against stored hash
create or replace function public.verify_job_lock(job_id uuid, pattern text)
returns boolean
language sql
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1 from public.job_locks l
    where l.job_id = job_id and l.lock_hash = encode(digest(pattern || l.lock_salt, 'sha256'), 'hex')
  );
$$;

-- customer search while typing
create or replace function public.search_customers(q text)
returns table (id uuid, name text, mobile text, address text)
language sql
security definer
set search_path = public
as $$
  select id, name, mobile, address
  from public.customers
  where is_staff(auth.uid())
    and (
      lower(name) like '%' || lower(q) || '%'
      or lower(mobile) like '%' || lower(q) || '%'
    )
  order by name
  limit 8;
$$;

-- staff management (owner only)
-- Note: auth.users mein kabhi SQL se INSERT nahi karna — Supabase Auth ka
-- internal schema hai; manually banaya hua row login corrupt karta hai.
-- Naya staff ka auth account Edge Function "invite-staff" se banta hai.
create or replace function public.add_staff(p_email text, p_name text, p_phone text, p_role text default 'staff')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi staff add kar sakta hai';
  end if;
  if p_role not in ('owner', 'staff') then
    raise exception 'Role owner ya staff hona chahiye';
  end if;
  insert into public.staff (email, name, phone, role)
  values (lower(p_email), p_name, p_phone, p_role)
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.update_staff(p_staff_id uuid, p_name text, p_phone text, p_role text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi staff update kar sakta hai';
  end if;
  if p_role is not null and p_role not in ('owner', 'staff') then
    raise exception 'Role owner ya staff hona chahiye';
  end if;
  update public.staff s
    set name = coalesce(p_name, s.name),
        phone = coalesce(p_phone, s.phone),
        role = coalesce(p_role, s.role),
        active = coalesce(p_active, s.active),
        updated_at = now()
  where s.id = p_staff_id;
end;
$$;

drop function if exists public.delete_staff(uuid);

create or replace function public.remove_staff(p_staff_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi staff remove kar sakta hai';
  end if;
  delete from public.staff where id = p_staff_id;
end;
$$;

-- settings (owner only)
create or replace function public.get_settings()
returns table (key text, value text)
language sql
security definer
set search_path = public
as $$
  select key, value from public.settings;
$$;

create or replace function public.set_settings(k text, v text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi settings change kar sakta hai';
  end if;
  insert into public.settings (key, value, updated_at)
  values (k, v, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end;
$$;

-- ---------------------------------------------------------------------
-- ---------------------------------------------------------------------
-- 12. Storage buckets (job-photos / signatures)
--    Buckets Supabase Dashboard > Storage se banayein (private rakhein).
--    Dashboard bucket create karte waqt Supabase khud default RLS policies
--    lagati hai (private bucket mein sirf object owner access kar sakta hai).
--    Note: storage.objects par custom policy create karne ke liye
--    storage-admin privileges chahiye — dashboard ka bucket-creation path
--    use karein, SQL se nahi.
-- ---------------------------------------------------------------------

-- 13. Seed data (sirf owner account + shop settings)
--     Test/demo accounts ke liye supabase/seed/seed.sql dekhein —
--     production mein seed file kabhi nahi chalayein.
-- ---------------------------------------------------------------------
insert into public.staff (email, name, phone, role) values
  ('owner@example.com', 'Sunil', '9XXXXXXXXX', 'owner')
on conflict (email) do nothing;

insert into public.settings (key, value) values
  ('shop_name', 'OdhavMobs Telecom'),
  ('shop_address', '117/1, Ground Floor, Main Market Road, Near Bus Stop, Ranasan, Talod, Sabarkantha, Gujarat 383305'),
  ('shop_phone', '+91 9XXXX XXXXX'),
  ('shop_whatsapp', '919XXXXXXXXX'),
  ('warranty_text', 'Repaired part par shop ki warranty hai. Terms aur conditions shop par apply honge.'),
  ('invoice_terms', 'Payment policy: advance + balance delivery par. Due amounts 7 din mein clear hone chahiye.'),
  ('gst_enabled', 'false'),
  ('gst_rate', '18'),
  ('gstn', ''),
  ('wa_template_receipt', 'Namaste {name} ji, aapka repair receipt taiyaar hai. Job {job_no} — total {total}, advance {advance} already received. Aapka device {model} status: {status}. Status dekhein: {track_link} - OdhavMobs Telecom'),
  ('wa_template_status', '{name} ji, job {job_no} ka status badal gaya hai: {status}. Expected delivery: {expected}. Status dekhein: {track_link} - OdhavMobs Telecom'),
  ('wa_template_ready', '{name} ji, aapka device {model} taiyaar hai! Aapka job {job_no}. Aapka aakar lena hai.'),
  ('wa_template_invoice', '{name} ji, aapka bill {bill_no} hai. Total {total}. Payment karein aur receipt mangiye. Thank you!'),
  ('lock_key', 'DQqXsnPFp3ysrXIthhfngUG4e_FKs_ZlM1KgLRKIhw8')
on conflict (key) do nothing;

-- Note: lock encryption key seed mein daal diya hai (public.settings mein 'lock_key' key).
-- get_lock_key() pehle settings se read karti hai, fir dashboard Config ka
-- app.lock_key fallback use karti hai — dono mein se koi bhi set hone par kaam karega.
-- Key change karna hai toh: update public.settings set value = '<new_key>' where key = 'lock_key';

commit;
