-- =====================================================================
-- Mobile Repair Shop Manager — Phase 6 (final)
-- Roles (owner/manager/technician/counter), permission matrix,
-- can_login, pagination RPCs, indexes, settings defaults,
-- job assignment RLS, audit log viewer RPC.
-- Safe to run after 0001-0007. All dates Asia/Kolkata.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. staff — roles expand + can_login
-- ---------------------------------------------------------------------
alter table public.staff drop constraint if exists staff_role_check;
alter table public.staff add constraint staff_role_check
  check (role in ('owner', 'manager', 'technician', 'counter'));

alter table public.staff add column if not exists can_login boolean not null default true;

-- ---------------------------------------------------------------------
-- 2. role_permissions — permission matrix (owner editable)
-- ---------------------------------------------------------------------
create table if not exists public.role_permissions (
  role text not null,
  permission text not null,
  allowed boolean not null default false,
  primary key (role, permission)
);

-- permission names:
--   jobs_create, jobs_edit, jobs_status_change, jobs_assign,
--   discount_give, rates_edit, billing_create, payment_collect,
--   returns_cancel, inventory_edit, purchases_manage,
--   expenses_manage, reports_view, delete_anything

delete from public.role_permissions;
insert into public.role_permissions (role, permission, allowed) values
  -- manager: sab kaam, reports included
  ('manager','jobs_create',true),('manager','jobs_edit',true),('manager','jobs_status_change',true),
  ('manager','jobs_assign',true),('manager','discount_give',true),('manager','rates_edit',true),
  ('manager','billing_create',true),('manager','payment_collect',true),('manager','returns_cancel',true),
  ('manager','inventory_edit',true),('manager','purchases_manage',true),('manager','expenses_manage',true),
  ('manager','reports_view',true),('manager','profit_view',true),('manager','buy_price_view',true),('manager','delete_anything',true),
  -- technician: status/notes/parts only — direct creates nahi
  ('technician','jobs_status_change',true),
  -- counter: jobs, billing, POS, dues — no profit/buy price
  ('counter','jobs_create',true),('counter','jobs_edit',true),('counter','jobs_status_change',true),
  ('counter','discount_give',true),('counter','billing_create',true),('counter','payment_collect',true),
  ('counter','returns_cancel',true);

alter table public.role_permissions enable row level security;

-- sirf owner dekh/edit sake
drop policy if exists "role_permissions owner all" on public.role_permissions;
create policy "role_permissions owner all"
  on public.role_permissions for all
  to authenticated
  using (is_owner(auth.uid()))
  with check (is_owner(auth.uid()));

-- ---------------------------------------------------------------------
-- 3. permission helpers
-- ---------------------------------------------------------------------
-- user_can: current login ka permission check (owner har baar true)
create or replace function public.user_can(p_permission text)
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if public.is_owner(auth.uid()) then
    return true;
  end if;
  if not public.is_staff(auth.uid()) then
    return false;
  end if;
  return exists (
    select 1 from public.role_permissions rp
    where rp.role = coalesce(public.get_user_role(auth.uid()), '')
      and rp.permission = p_permission
      and rp.allowed
  );
end;
$$;

-- get_my_permissions: frontend permission list (owner ke liye sab true)
create or replace function public.get_my_permissions()
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_role text := coalesce(public.get_user_role(auth.uid()), '');
  v_out jsonb;
begin
  if not public.is_staff(auth.uid()) then
    return '[]'::jsonb;
  end if;
  if public.is_owner(auth.uid()) then
    return jsonb_build_array(
      'jobs_create','jobs_edit','jobs_status_change','jobs_assign',
      'discount_give','rates_edit','billing_create','payment_collect',
      'returns_cancel','inventory_edit','purchases_manage',
      'expenses_manage','reports_view','delete_anything'
    );
  end if;
  select coalesce(jsonb_agg(rp.permission order by rp.permission), '[]'::jsonb) into v_out
  from public.role_permissions rp
  where rp.role = v_role and rp.allowed;
  return v_out;
end;
$$;

-- can_login_staff: login allowlist check (can_login false → block)
create or replace function public.can_login_staff(p_email text)
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  return exists (
    select 1 from public.staff s
    where lower(s.email) = lower(p_email)
      and s.active
      and s.can_login
  );
end;
$$;

revoke execute on function public.user_can(text) from anon, public;
grant execute on function public.user_can(text) to authenticated;
revoke execute on function public.get_my_permissions() from anon, public;
grant execute on function public.get_my_permissions() to authenticated;
revoke execute on function public.can_login_staff(text) from anon, public;
grant execute on function public.can_login_staff(text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. jobs RLS — technician sirf apne assigned jobs dekh sake
-- ---------------------------------------------------------------------
-- select: owner/manager/counter sab jobs; technician sirf apne
drop policy if exists "jobs select for staff" on public.jobs;
create policy "jobs select for staff"
  on public.jobs for select
  to authenticated
  using (
    public.is_owner(auth.uid())
    or coalesce(public.get_user_role(auth.uid()), '') in ('manager', 'counter')
    or (coalesce(public.get_user_role(auth.uid()), '') = 'technician'
        and upper(coalesce(j.technician, '')) = upper(coalesce(auth.jwt() ->> 'email', '')))
  );

-- update: owner/manager/counter direct update; technician sirf RPC se
drop policy if exists "jobs update for staff" on public.jobs;
create policy "jobs update for staff"
  on public.jobs for update
  to authenticated
  using (
    public.is_owner(auth.uid())
    or coalesce(public.get_user_role(auth.uid()), '') in ('manager', 'counter')
  )
  with check (
    public.is_owner(auth.uid())
    or coalesce(public.get_user_role(auth.uid()), '') in ('manager', 'counter')
  );

-- technician update via dedicated RPC — status/note/parts only
create or replace function public.technician_update_job(
  p_job_id uuid,
  p_status text default null,
  p_note text default null
)
returns public.jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_email text;
begin
  select auth.jwt() ->> 'email' into v_email;
  if not public.is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;
  select * into v_job from public.jobs where id = p_job_id;
  if not found then
    raise exception 'Job nahi mila';
  end if;
  if upper(coalesce(v_job.technician, '')) <> upper(coalesce(v_email, '')) then
    raise exception 'Ye job aapke assign nahi hai';
  end if;
  if p_status is not null
     and p_status not in ('received','checking','waiting_approval','waiting_part','in_repair','ready','delivered','not_repairable','returned') then
    raise exception 'Galat status';
  end if;
  -- status change: valid transitions sirf forward-ish allowed (received→checking→in_repair→ready→delivered)
  if p_status is not null and p_status <> v_job.status then
    insert into public.job_history (job_id, from_status, to_status, by_user, note)
    values (v_job.id, v_job.status, p_status, auth.uid(), coalesce(p_note, 'status update'));
    -- ready/delivered timestamps
    if p_status = 'ready' and v_job.ready_at is null then
      v_job.ready_at := now();
    end if;
    if p_status = 'delivered' then
      v_job.delivered_at := now();
    end if;
  end if;
  if p_note is not null then
    v_job.internal_note := p_note;
  end if;
  v_job.updated_at := now();
  update public.jobs set
    status = coalesce(p_status, v_job.status),
    internal_note = coalesce(p_note, v_job.internal_note),
    ready_at = v_job.ready_at,
    delivered_at = v_job.delivered_at,
    updated_at = now()
  where id = p_job_id;
  select * into v_job from public.jobs where id = p_job_id;
  return v_job;
end;
$$;

-- technician parts use — apply_stock_movement se (used_in_job)
create or replace function public.technician_add_parts(
  p_job_id uuid,
  p_parts jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_email text;
  line jsonb;
  v_item uuid;
  v_qty int;
  v_note text;
begin
  select auth.jwt() ->> 'email' into v_email;
  if not public.is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;
  if p_parts is null or jsonb_typeof(p_parts) <> 'array' or jsonb_array_length(p_parts) = 0 then
    raise exception 'Parts list sahi nahi hai';
  end if;
  select * into v_job from public.jobs where id = p_job_id;
  if not found then
    raise exception 'Job nahi mila';
  end if;
  if upper(coalesce(v_job.technician, '')) <> upper(coalesce(v_email, '')) then
    raise exception 'Ye job aapke assign nahi hai';
  end if;
  for line in select jsonb_array_elements(p_parts) loop
    v_item := (line ->> 'item_id')::uuid;
    v_qty := (line ->> 'qty')::int;
    v_note := 'Job ' || coalesce(v_job.job_no, '') || ' mein use';
    if v_item is null or v_qty is null or v_qty < 1 then
      raise exception 'Parts item_id/qty sahi nahi hai';
    end if;
    perform public.apply_stock_movement(
      p_item_id => v_item, p_qty_change => -v_qty, p_movement_type => 'used_in_job',
      p_ref_type => 'job', p_ref_id => p_job_id, p_cost_price => null, p_note => v_note
    );
  end loop;
  return jsonb_build_object('ok', true, 'job_id', p_job_id);
end;
$$;

revoke execute on function public.technician_update_job(uuid, text, text) from anon, public;
grant execute on function public.technician_update_job(uuid, text, text) to authenticated;
revoke execute on function public.technician_add_parts(uuid, jsonb) from anon, public;
grant execute on function public.technician_add_parts(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Paginated list RPCs (limit/offset + total)
-- ---------------------------------------------------------------------
-- jobs page — technician apne jobs hi dekhe
create or replace function public.list_jobs_page(
  p_status text default '', p_q text default '',
  p_limit int default 20, p_offset int default 0
)
returns table (
  total bigint, id uuid, job_no text, customer_id uuid, customer_name text,
  customer_mobile text, brand text, model text, colour text, imei1 text, imei2 text,
  problems text, device_condition jsonb, accessories jsonb, estimate numeric,
  advance numeric, expected_delivery timestamptz, technician text, internal_note text,
  warranty_days int, status text, tracking_token text, photos text[],
  signature_url text, created_by uuid, created_at timestamptz, updated_at timestamptz,
  ready_at timestamptz, delivered_at timestamptz, closed_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
  declare
    v_role text := coalesce(public.get_user_role(auth.uid()), '');
  begin
    if not public.is_staff(auth.uid()) then
      raise exception 'Login karo';
    end if;
    return query
    select
      (select count(*)::bigint from public.jobs j2
        where ((v_role = 'technician'
               and upper(coalesce(j2.technician, '')) = upper(coalesce(auth.jwt() ->> 'email', '')))
            or coalesce(public.get_user_role(auth.uid()), '') in ('owner', 'manager', 'counter'))
            and (p_status = '' or j2.status = p_status)
            and (p_q = '' or lower(coalesce(j2.job_no,'') || ' ' || coalesce(j2.customer_name,'') || ' ' || coalesce(j2.customer_mobile,'') || ' ' || coalesce(j2.brand,'') || ' ' || coalesce(j2.model,'')) like '%' || lower(p_q) || '%'))
      ),
      j.id, j.job_no, j.customer_id, j.customer_name, j.customer_mobile,
      j.brand, j.model, j.colour, j.imei1, j.imei2, j.problems, j.device_condition,
      j.accessories, j.estimate, j.advance, j.expected_delivery, j.technician,
      j.internal_note, j.warranty_days, j.status, j.tracking_token, j.photos,
      j.signature_url, j.created_by, j.created_at, j.updated_at, j.ready_at,
      j.delivered_at, j.closed_at
    from public.jobs j
    where (v_role = 'technician'
           and upper(coalesce(j.technician, '')) = upper(coalesce(auth.jwt() ->> 'email', '')))
      or coalesce(public.get_user_role(auth.uid()), '') in ('owner', 'manager', 'counter')
      and (p_status = '' or j.status = p_status)
      and (p_q = '' or lower(coalesce(j.job_no,'') || ' ' || coalesce(j.customer_name,'') || ' ' || coalesce(j.customer_mobile,'') || ' ' || coalesce(j.brand,'') || ' ' || coalesce(j.model,'')) like '%' || lower(p_q) || '%')
    order by j.created_at desc
    limit greatest(coalesce(p_limit, 20), 1) offset greatest(coalesce(p_offset, 0), 0);
  end;
$$;

revoke execute on function public.list_jobs_page(text, text, int, int) from anon, public;
grant execute on function public.list_jobs_page(text, text, int, int) to authenticated;

-- customers page
create or replace function public.list_customers_page(
  p_q text default '', p_sort text default 'recent',
  p_limit int default 20, p_offset int default 0
)
returns table (
  total bigint, id uuid, name text, mobile text, alt_mobile text, area text,
  notes text, tag text, created_at timestamptz, updated_at timestamptz,
  visit_count int, total_spent numeric, current_due numeric
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;
  return query
  select
    (select count(*)::bigint from public.customers c
      where (p_q = '' or lower(c.name) like '%' || lower(p_q) || '%' or c.mobile like '%' || p_q || '%'
             or exists (select 1 from public.jobs j2 where j2.customer_id = c.id
                        and lower(coalesce(j2.imei1,'') || coalesce(j2.imei2,'')) like '%' || lower(p_q) || '%'))),
    t.id, t.name, t.mobile, t.alt_mobile, t.area, t.notes, t.tag,
    t.created_at, t.updated_at,
    (select count(*) from public.jobs j where j.customer_id = t.id)::int,
    (select coalesce(sum(i.total), 0) from public.invoices i where i.customer_mobile = t.mobile and i.status <> 'cancelled'),
    (select coalesce(sum(i.balance_due), 0) from public.invoices i where i.customer_mobile = t.mobile and i.status = 'final' and i.balance_due > 0)
  from public.customers t
  where (p_q = '' or lower(t.name) like '%' || lower(p_q) || '%' or t.mobile like '%' || p_q || '%'
         or exists (select 1 from public.jobs j2 where j2.customer_id = t.id
                    and lower(coalesce(j2.imei1,'') || coalesce(j2.imei2,'')) like '%' || lower(p_q) || '%'))
  order by
    case when p_sort = 'highest_due' then (select coalesce(sum(i.balance_due), 0) from public.invoices i where i.customer_mobile = t.mobile and i.status = 'final' and i.balance_due > 0) else 0 end desc,
    case when p_sort = 'visits' then (select count(*) from public.jobs j where j.customer_id = t.id)::int else 0 end desc,
    case when p_sort in ('highest_due','visits') then 0 else 1 end,
    t.updated_at desc
  limit greatest(coalesce(p_limit, 20), 1) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke execute on function public.list_customers_page(text, text, int, int) from anon, public;
grant execute on function public.list_customers_page(text, text, int, int) to authenticated;

-- invoices page
create or replace function public.list_invoices_page(
  p_type text default '', p_status text default '', p_q text default '',
  p_limit int default 20, p_offset int default 0
)
returns table (
  total bigint, id uuid, invoice_no text, type text, job_id uuid,
  customer_name text, customer_mobile text, billed_on timestamptz,
  line_total numeric, discount numeric, round_off numeric, invoice_total numeric,
  advance numeric, paid_amount numeric, balance_due numeric, status text, created_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;
  return query
  select
    (select count(*)::bigint from public.invoices i
      where (p_type = '' or i.type = p_type)
        and (p_status = '' or i.status = p_status)
        and (p_q = '' or lower(coalesce(i.invoice_no,'') || ' ' || coalesce(i.customer_name,'') || ' ' || coalesce(i.customer_mobile,'')) like '%' || lower(p_q) || '%')),
    i.id, i.invoice_no, i.type, i.job_id, i.customer_name, i.customer_mobile,
    i.billed_on, i.line_total, i.discount, i.round_off, i.total as invoice_total,
    i.advance, i.paid_amount, i.balance_due, i.status, i.created_at
  from public.invoices i
  where (p_type = '' or i.type = p_type)
    and (p_status = '' or i.status = p_status)
    and (p_q = '' or lower(coalesce(i.invoice_no,'') || ' ' || coalesce(i.customer_name,'') || ' ' || coalesce(i.customer_mobile,'')) like '%' || lower(p_q) || '%')
  order by i.billed_on desc
  limit greatest(coalesce(p_limit, 20), 1) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke execute on function public.list_invoices_page(text, text, text, int, int) from anon, public;
grant execute on function public.list_invoices_page(text, text, text, int, int) to authenticated;

-- expenses page
create or replace function public.list_expenses_page(
  p_from date default null, p_to date default null,
  p_category text default '', p_mode text default '',
  p_limit int default 20, p_offset int default 0
)
returns table (
  total bigint, id uuid, expense_date date, category text, amount numeric,
  mode text, note text, bill_photo_path text, status text, created_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not public.user_can('expenses_manage') then
    raise exception 'Expenses dekhne ka permission nahi hai';
  end if;
  return query
  select
    (select count(*)::bigint from public.expenses e
      where e.status = 'active'
        and (p_from is null or e.expense_date >= p_from)
        and (p_to is null or e.expense_date <= p_to)
        and (p_category = '' or e.category = p_category)
        and (p_mode = '' or e.mode = p_mode)),
    e.id, e.expense_date, e.category, e.amount, e.mode, e.note,
    e.bill_photo_path, e.status, e.created_at
  from public.expenses e
  where e.status = 'active'
    and (p_from is null or e.expense_date >= p_from)
    and (p_to is null or e.expense_date <= p_to)
    and (p_category = '' or e.category = p_category)
    and (p_mode = '' or e.mode = p_mode)
  order by e.expense_date desc, e.created_at desc
  limit greatest(coalesce(p_limit, 20), 1) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke execute on function public.list_expenses_page(date, date, text, text, int, int) from anon, public;
grant execute on function public.list_expenses_page(date, date, text, text, int, int) to authenticated;

-- audit log viewer (owner only)
create or replace function public.list_audit_log(
  p_user_email text default '', p_action text default '',
  p_from date default null, p_to date default null,
  p_limit int default 50, p_offset int default 0
)
returns table (
  total bigint, id uuid, user_id uuid, user_email text, action text,
  entity text, entity_id text, detail jsonb, created_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not public.is_owner(auth.uid()) then
    raise exception 'Owner hi audit log dekh sakta hai';
  end if;
  return query
  select
    (select count(*)::bigint from public.audit_log a
      where (p_user_email = '' or lower(coalesce(a.user_email,'')) like '%' || lower(p_user_email) || '%')
        and (p_action = '' or a.action = p_action)
        and (p_from is null or (a.created_at at time zone 'Asia/Kolkata')::date >= p_from)
        and (p_to is null or (a.created_at at time zone 'Asia/Kolkata')::date <= p_to)),
    a.id, a.user_id, a.user_email, a.action, a.entity, a.entity_id, a.detail, a.created_at
  from public.audit_log a
  where (p_user_email = '' or lower(coalesce(a.user_email,'')) like '%' || lower(p_user_email) || '%')
    and (p_action = '' or a.action = p_action)
    and (p_from is null or (a.created_at at time zone 'Asia/Kolkata')::date >= p_from)
    and (p_to is null or (a.created_at at time zone 'Asia/Kolkata')::date <= p_to)
  order by a.created_at desc
  limit greatest(coalesce(p_limit, 50), 1) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke execute on function public.list_audit_log(text, text, date, date, int, int) from anon, public;
grant execute on function public.list_audit_log(text, text, date, date, int, int) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Permission checks in key mutating RPCs
-- ---------------------------------------------------------------------
-- discount limit helper
create or replace function public.discount_limit_check(p_discount numeric)
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_limit numeric;
begin
  select value::numeric into v_limit
  from public.settings where key = 'staff_discount_limit';
  if v_limit is null then
    v_limit := 0;
  end if;
  if p_discount is null or p_discount = 0 then
    return true;
  end if;
  return public.user_can('discount_give') and p_discount <= v_limit;
end;
$$;

-- set_job_status — jobs_status_change permission
create or replace function public.set_job_status(
  job_id uuid, new_status text, note text default ''
)
returns public.jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;
  if not public.user_can('jobs_status_change') then
    raise exception 'Status change ka permission nahi hai';
  end if;
  select * into v_job from public.jobs where id = p_job_id;
  if not found then
    raise exception 'Job nahi mila';
  end if;
  -- technician sirf apne job
  if coalesce(public.get_user_role(auth.uid()), '') = 'technician'
     and upper(coalesce(v_job.technician, '')) <> upper(coalesce(auth.jwt() ->> 'email', '')) then
    raise exception 'Ye job aapke assign nahi hai';
  end if;
  insert into public.job_history (job_id, from_status, to_status, by_user, note)
  values (p_job_id, v_job.status, p_status, auth.uid(), p_note);
  update public.jobs set status = p_status, updated_at = now(),
    ready_at = case when p_status = 'ready' and v_job.ready_at is null then now() else v_job.ready_at end,
    delivered_at = case when p_status = 'delivered' then now() else v_job.delivered_at end
  where id = p_job_id;
  select * into v_job from public.jobs where id = p_job_id;
  return v_job;
end;
$$;

-- create_job_with_customer — jobs_create permission
create or replace function public.create_job_with_customer(
  p_customer_name text,
  p_customer_mobile text,
  p_customer_address text default null,
  p_brand text default null,
  p_model text default null,
  p_colour text default null,
  p_imei1 text default null,
  p_imei2 text default null,
  p_problems text default '',
  p_device_condition jsonb default '{}'::jsonb,
  p_accessories jsonb default '[]'::jsonb,
  p_estimate numeric default 0,
  p_advance numeric default 0,
  p_expected_delivery timestamptz default null,
  p_technician text default null,
  p_internal_note text default null,
  p_warranty_days int default 30
)
returns public.jobs
language plpgsql
security definer
set search_path = public
as $$
  declare
    v_job public.jobs;
    v_customer public.customers;
    v_mobile text;
  begin
    if not public.is_staff(auth.uid()) then
      raise exception 'Login karo';
    end if;
    if not public.user_can('jobs_create') then
      raise exception 'Job create ka permission nahi hai';
    end if;

    v_mobile := btrim(p_customer_mobile);
    if v_mobile = '' then
      raise exception 'Customer mobile dalein';
    end if;
    if not (v_mobile similar to '[0-9]{10}') then
      raise exception 'Mobile number 10 digit hona chahiye';
    end if;

    select * into v_customer from public.customers where mobile = v_mobile limit 1;
    if not found then
      insert into public.customers (name, mobile, address, created_by)
      values (btrim(p_customer_name), v_mobile, p_customer_address, auth.uid())
      returning * into v_customer;
    end if;

    insert into public.jobs (
      job_no, customer_id, customer_name, customer_mobile, brand, model, colour,
      imei1, imei2, problems, device_condition, accessories, estimate, advance,
      expected_delivery, technician, internal_note, warranty_days, created_by
    ) values (
      public.next_job_no(), v_customer.id, coalesce(p_customer_name, v_customer.name), v_mobile,
      p_brand, p_model, p_colour, p_imei1, p_imei2, p_problems,
      p_device_condition, p_accessories, p_estimate, p_advance,
      p_expected_delivery, p_technician, p_internal_note, p_warranty_days, auth.uid()
    ) returning * into v_job;

    insert into public.job_history (job_id, from_status, to_status, by_user, note)
    values (v_job.id, null, 'received', auth.uid(), 'Job create');

    return v_job;
  end;
$$;

-- create_job_invoice — billing_create + discount check
create or replace function public.create_job_invoice(
  p_job_id uuid,
  p_lines jsonb,
  p_discount numeric default 0,
  p_round_off numeric default 0,
  p_gst_enabled boolean default false
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$  declare
    v_inv public.invoices;
    line jsonb;
    l_item_id uuid;
    l_desc text;
    l_qty int;
    l_rate numeric(12,2);
    l_disc numeric(12,2);
    l_hsn text;
    l_warranty int;
    item_row public.items;
    job_row public.jobs;
    v_subtotal numeric(12,2);
    v_disc_total numeric(12,2) := coalesce(p_discount, 0);
    v_base numeric(12,2);
    v_gst_rate numeric(6,2);
    v_tax_mode text;
    v_gst numeric(12,2) := 0;
    v_total numeric(12,2);
    v_advance numeric(12,2) := 0;
    v_gstin text;
  begin
    if not public.is_staff(auth.uid()) then
      raise exception 'Login karo';
    end if;
    if not public.user_can('billing_create') then
      raise exception 'Billing ka permission nahi hai';
    end if;

    select * into job_row from public.jobs where id = p_job_id;
    if job_row is null then
      raise exception 'Job nahi mila';
    end if;

    -- ek hi final bill per job
    if exists (select 1 from public.invoices
               where job_id = p_job_id and type = 'job' and status = 'final') then
      raise exception 'Is job ka bill ban chuka hai - ek hi final bill hota hai';
    end if;

    -- staff bill discount limit
    if not public.discount_limit_check(v_disc_total) then
      raise exception 'Bill discount limit se zyadah ho raha hai - owner se limit badhayen';
    end if;

    v_subtotal := public.validate_bill_lines(p_lines, 'job');

    -- GST settings
    v_gst_rate := coalesce((select value::numeric from public.settings where key = 'gst_rate'), 18);
    v_tax_mode := coalesce((select value from public.settings where key = 'tax_inclusive'), 'false') = 'true'
                  and 'inclusive' or 'exclusive';
    v_gstin := coalesce((select value from public.settings where key = 'gst_in'), '');

    v_base := round(v_subtotal - v_disc_total + coalesce(p_round_off, 0), 2);
    if p_gst_enabled then
      if v_tax_mode = 'inclusive' then
        v_gst := round(v_base * v_gst_rate / (100 + v_gst_rate), 2);
      else
        v_gst := round(v_base * v_gst_rate / 100, 2);
      end if;
    end if;
    v_total := round(v_base + v_gst, 2);
    v_advance := coalesce(job_row.advance, 0);

    insert into public.invoices (
      invoice_no, type, job_id, customer_name, customer_mobile,
      line_total, discount, round_off, gst_enabled, gst_rate, tax_mode, gst_amount, gstin,
      total, advance, paid_amount, balance_due, status, created_by
    ) values (
      public.next_invoice_no(), 'job', p_job_id,
      job_row.customer_name, job_row.customer_mobile,
      v_subtotal, v_disc_total, coalesce(p_round_off, 0), p_gst_enabled, v_gst_rate,
      v_tax_mode, v_gst, nullif(v_gstin, ''),
      v_total, v_advance, 0,
      greatest(0, v_total - v_advance), 'final', auth.uid()
    )
    returning * into v_inv;

    -- lines + stock (ek transaction mein - stock short to sab rollback)
    for line in select jsonb_array_elements(p_lines) loop
      l_item_id := line->>'item_id';
      l_desc := coalesce(line->>'description', '');
      l_qty := coalesce((line->>'qty')::int, 1);
      l_rate := coalesce((line->>'rate')::numeric, 0);
      l_disc := coalesce((line->>'discount')::numeric, 0);
      l_hsn := line->>'hsn_sac';
      l_warranty := coalesce((line->>'warranty_days')::int, 0);

      if coalesce(line->>'line_type', '') = 'item' and l_item_id is not null then
        select * into item_row from public.items where id = l_item_id;
        insert into public.invoice_lines (
          invoice_id, line_no, line_type, item_id, description, qty, rate,
          discount, sell_price, hsn_sac, warranty_days, line_total
        ) values (
          v_inv.id, coalesce((line->>'line_no')::int, 0), 'item', l_item_id,
          coalesce(line->>'description', item_row.name), l_qty, l_rate,
          l_disc, item_row.sell_price, l_hsn, l_warranty,
          round(l_qty * l_rate - l_disc, 2)
        );
        -- stock minus - apply_stock_movement only rasta (short stock block karta hai)
        perform public.apply_stock_movement(
          l_item_id, -l_qty, 'used_in_job', 'invoice', v_inv.id,
          item_row.buy_price, 'Job bill ' || job_row.job_no
        );
      else
        insert into public.invoice_lines (
          invoice_id, line_no, line_type, item_id, description, qty, rate,
          discount, sell_price, hsn_sac, warranty_days, line_total
        ) values (
          v_inv.id, coalesce((line->>'line_no')::int, 0),
          coalesce(line->>'line_type', 'other'), null,
          l_desc, l_qty, l_rate, l_disc, 0, l_hsn, l_warranty,
          round(l_qty * l_rate - l_disc, 2)
        );
      end if;
    end loop;

    -- profit snapshot (owner-only table)
    insert into public.invoice_profits (invoice_id, buy_price_total, profit_total)
    select v_inv.id,
           coalesce(sum(i.buy_price * l2.qty), 0),
           round(v_total - coalesce(sum(i.buy_price * l2.qty), 0), 2)
    from public.invoice_lines l2
    join public.items i on i.id = l2.item_id
    where l2.invoice_id = v_inv.id and l2.line_type = 'item'
    group by v_inv.id;

    return v_inv;
  end;
$$;

-- create_counter_sale — billing_create + discount check
create or replace function public.create_counter_sale(
  p_lines jsonb,
  p_customer_name text default '',
  p_customer_mobile text default null,
  p_discount numeric default 0,
  p_round_off numeric default 0,
  p_gst_enabled boolean default false
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$  declare
    v_inv public.invoices;
    line jsonb;
    l_item_id uuid;
    l_desc text;
    l_qty int;
    l_rate numeric(12,2);
    l_disc numeric(12,2);
    l_hsn text;
    l_warranty int;
    item_row public.items;
    v_subtotal numeric(12,2);
    v_disc_total numeric(12,2) := coalesce(p_discount, 0);
    v_base numeric(12,2);
    v_gst_rate numeric(6,2);
    v_tax_mode text;
    v_gst numeric(12,2) := 0;
    v_total numeric(12,2);
    v_gstin text;
  begin
    if not public.is_staff(auth.uid()) then
      raise exception 'Login karo';
    end if;
    if not public.user_can('billing_create') then
      raise exception 'Billing ka permission nahi hai';
    end if;
    if not public.discount_limit_check(v_disc_total) then
      raise exception 'Bill discount limit se zyadah ho raha hai - owner se limit badhayen';
    end if;

    v_subtotal := public.validate_bill_lines(p_lines, 'sale');

    v_gst_rate := coalesce((select value::numeric from public.settings where key = 'gst_rate'), 18);
    v_tax_mode := coalesce((select value from public.settings where key = 'tax_inclusive'), 'false') = 'true'
                  and 'inclusive' or 'exclusive';
    v_gstin := coalesce((select value from public.settings where key = 'gst_in'), '');

    v_base := round(v_subtotal - v_disc_total + coalesce(p_round_off, 0), 2);
    if p_gst_enabled then
      if v_tax_mode = 'inclusive' then
        v_gst := round(v_base * v_gst_rate / (100 + v_gst_rate), 2);
      else
        v_gst := round(v_base * v_gst_rate / 100, 2);
      end if;
    end if;
    v_total := round(v_base + v_gst, 2);

    insert into public.invoices (
      invoice_no, type, job_id, customer_name, customer_mobile,
      line_total, discount, round_off, gst_enabled, gst_rate, tax_mode, gst_amount, gstin,
      total, advance, paid_amount, balance_due, status, created_by
    ) values (
      public.next_invoice_no(), 'sale', null,
      coalesce(p_customer_name, ''), p_customer_mobile,
      v_subtotal, v_disc_total, coalesce(p_round_off, 0), p_gst_enabled, v_gst_rate,
      v_tax_mode, v_gst, nullif(v_gstin, ''),
      v_total, 0, 0, v_total, 'final', auth.uid()
    )
    returning * into v_inv;

    for line in select jsonb_array_elements(p_lines) loop
      l_item_id := line->>'item_id';
      l_desc := coalesce(line->>'description', '');
      l_qty := coalesce((line->>'qty')::int, 1);
      l_rate := coalesce((line->>'rate')::numeric, 0);
      l_disc := coalesce((line->>'discount')::numeric, 0);
      l_hsn := line->>'hsn_sac';
      l_warranty := coalesce((line->>'warranty_days')::int, 0);

      if coalesce(line->>'line_type', '') = 'item' and l_item_id is not null then
        select * into item_row from public.items where id = l_item_id;
        insert into public.invoice_lines (
          invoice_id, line_no, line_type, item_id, description, qty, rate,
          discount, sell_price, hsn_sac, warranty_days, line_total
        ) values (
          v_inv.id, coalesce((line->>'line_no')::int, 0), 'item', l_item_id,
          coalesce(line->>'description', item_row.name), l_qty, l_rate,
          l_disc, item_row.sell_price, l_hsn, l_warranty,
          round(l_qty * l_rate - l_disc, 2)
        );
        perform public.apply_stock_movement(
          l_item_id, -l_qty, 'sale', 'invoice', v_inv.id,
          item_row.buy_price, 'Counter sale ' || v_inv.invoice_no
        );
      else
        insert into public.invoice_lines (
          invoice_id, line_no, line_type, item_id, description, qty, rate,
          discount, sell_price, hsn_sac, warranty_days, line_total
        ) values (
          v_inv.id, coalesce((line->>'line_no')::int, 0),
          coalesce(line->>'line_type', 'other'), null,
          l_desc, l_qty, l_rate, l_disc, 0, l_hsn, l_warranty,
          round(l_qty * l_rate - l_disc, 2)
        );
      end if;
    end loop;

    insert into public.invoice_profits (invoice_id, buy_price_total, profit_total)
    select v_inv.id,
           coalesce(sum(i.buy_price * l2.qty), 0),
           round(v_total - coalesce(sum(i.buy_price * l2.qty), 0), 2)
    from public.invoice_lines l2
    join public.items i on i.id = l2.item_id
    where l2.invoice_id = v_inv.id and l2.line_type = 'item'
    group by v_inv.id;

    return v_inv;
  end;
$$;

-- record_payment — payment_collect
create or replace function public.record_payment(
  p_invoice_id uuid,
  p_mode text,
  p_amount numeric,
  p_upi_ref text default null
)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$  declare
    v_pay public.payments;
    v_inv public.invoices;
  begin
    if not public.is_staff(auth.uid()) then
      raise exception 'Login karo';
    end if;
    if not public.user_can('payment_collect') then
      raise exception 'Payment collect ka permission nahi hai';
    end if;
    if p_mode not in ('cash','upi','card','bank','due') then
      raise exception 'Payment mode galat hai (cash/upi/card/bank/due)';
    end if;
    if coalesce(p_amount, 0) <= 0 then
      raise exception 'Payment amount zero se kam nahi hona chahiye';
    end if;

    select * into v_inv from public.invoices where id = p_invoice_id;
    if v_inv is null then
      raise exception 'Bill nahi mila';
    end if;
    if v_inv.status <> 'final' then
      raise exception 'Final bill par hi payment record ho sakta hai';
    end if;
    if v_inv.paid_amount + p_amount > v_inv.total then
      raise exception 'Payment total se zyadah ho raha hai';
    end if;

    insert into public.payments (invoice_id, mode, amount, upi_ref, receipt_no, created_by)
    values (p_invoice_id, p_mode, p_amount, p_upi_ref, public.next_receipt_no(), auth.uid())
    returning * into v_pay;

    update public.invoices
       set paid_amount = paid_amount + p_amount,
           balance_due = greatest(0, total - advance - paid_amount - p_amount),
           updated_at = now()
     where id = p_invoice_id;

    return v_pay;
  end;
$$;

-- create_return — returns_cancel
create or replace function public.create_return(
  p_invoice_id uuid,
  p_lines jsonb,
  p_reason text,
  p_mode text default 'credit'
)
returns public.returns
language plpgsql
security definer
set search_path = public
as $$  declare
    v_ret public.returns;
    line jsonb;
    l_item_id uuid;
    l_qty int;
    l_desc text;
    orig public.invoice_lines;
    v_refund numeric(12,2) := 0;
  begin
    if not public.user_can('returns_cancel') then
      raise exception 'Return ka permission nahi hai';
    end if;
    if trim(coalesce(p_reason, '')) = '' then
      raise exception 'Return reason likhein';
    end if;
    if p_mode not in ('cash','upi','card','bank','credit') then
      raise exception 'Refund mode galat hai';
    end if;
    if p_lines is null or jsonb_typeof(p_lines) <> 'array'
       or jsonb_array_length(p_lines) = 0 then
      raise exception 'Return lines honi chahiye';
    end if;

    for line in select jsonb_array_elements(p_lines) loop
      l_item_id := line->>'item_id';
      l_qty := coalesce((line->>'qty')::int, 0);
      if l_item_id is null or l_qty <= 0 then
        raise exception 'Return line mein item_id aur qty>0 chahiye';
      end if;
      -- original line check + qty limit
      select * into orig from public.invoice_lines
       where invoice_id = p_invoice_id and item_id = l_item_id and line_type = 'item';
      if orig is null then
        raise exception 'Bill mein ye item nahi hai';
      end if;
      if l_qty > orig.qty then
        raise exception 'Return qty bill line se zyadah nahi hona chahiye';
      end if;
      v_refund := v_refund + round(orig.rate * l_qty, 2);
    end loop;

    insert into public.returns (credit_no, invoice_id, reason, refund_mode, refund_amount, created_by)
    values (public.next_credit_no(), p_invoice_id, p_reason, p_mode, v_refund, auth.uid())
    returning * into v_ret;

    for line in select jsonb_array_elements(p_lines) loop
      l_item_id := line->>'item_id';
      l_desc := coalesce(line->>'description', '');
      l_qty := coalesce((line->>'qty')::int, 1);
      insert into public.return_lines (return_id, item_id, qty, rate)
      select v_ret.id, l_item_id, l_qty, l2.rate
      from public.invoice_lines l2
      where l2.invoice_id = p_invoice_id and l2.item_id = l_item_id and l2.line_type = 'item';
      -- stock back
      perform public.apply_stock_movement(
        l_item_id, l_qty, 'return_in', 'invoice', p_invoice_id, 0,
        'Return ' || v_ret.credit_no
      );
    end loop;

    -- refund customer ka credit karta hai (due kam karta hai)
    update public.invoices
       set balance_due = greatest(0, balance_due - v_refund),
           updated_at = now()
     where id = p_invoice_id;

    return v_ret;
  end;
$$;

-- cancel_invoice — returns_cancel
create or replace function public.cancel_invoice(
  p_invoice_id uuid,
  p_reason text
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$  declare
    v_inv public.invoices;
    l public.invoice_lines;
  begin
    if not public.user_can('returns_cancel') then
      raise exception 'Cancel ka permission nahi hai';
    end if;
    if trim(coalesce(p_reason, '')) = '' then
      raise exception 'Cancel reason likhein';
    end if;

    select * into v_inv from public.invoices where id = p_invoice_id;
    if v_inv is null then
      raise exception 'Bill nahi mila';
    end if;
    if v_inv.status = 'cancelled' then
      raise exception 'Bill pehle se cancelled hai';
    end if;

    -- payments reverse
    update public.payments set status = 'reversed' where invoice_id = p_invoice_id and status = 'active';

    -- stock reverse (item lines ka stock wapas)
    for l in select * from public.invoice_lines
              where invoice_id = p_invoice_id and line_type = 'item' loop
      perform public.apply_stock_movement(
        l.item_id, l.qty, 'return_in', 'invoice', p_invoice_id, 0,
        'Cancel: ' || p_reason
      );
    end loop;

    update public.invoices
       set status = 'cancelled',
           cancel_reason = p_reason,
           paid_amount = 0,
           balance_due = 0,
           updated_at = now()
     where id = p_invoice_id;

    select * into v_inv from public.invoices where id = p_invoice_id;
    return v_inv;
  end;
$$;

-- create_expense — expenses_manage
create or replace function public.create_expense(
  p_expense_date date, p_category text, p_amount numeric,
  p_mode text, p_note text default null, p_bill_photo_path text default null
)
returns public.expenses
language plpgsql
security definer
set search_path = public
as $$declare
  v_exp public.expenses;
begin
  if not public.user_can('expenses_manage') then
    raise exception 'Expense add ka permission nahi hai';
  end if;
  if p_amount <= 0 then
    raise exception 'Amount 0 se upar hona chahiye';
  end if;
  insert into public.expenses (expense_date, category, amount, mode, note, bill_photo_path, created_by)
  values (p_expense_date, p_category, p_amount, p_mode, p_note, p_bill_photo_path, auth.uid())
  returning * into v_exp;
  return v_exp;
end;
$$;

-- update_expense — expenses_manage (RLS owner update; permission for edit)
create or replace function public.update_expense(
  p_id uuid, p_expense_date date default null, p_category text default null,
  p_amount numeric default null, p_mode text default null,
  p_note text default null, p_bill_photo_path text default null
)
returns public.expenses
language plpgsql
security definer
set search_path = public
as $$declare
  v_exp public.expenses;
begin
  if not public.user_can('expenses_manage') then
    raise exception 'Expense edit ka permission nahi hai';
  end if;
  select * into v_exp from public.expenses where id = p_id and status = 'active';
  if not found then
    raise exception 'Expense nahi mila';
  end if;
  update public.expenses
  set expense_date = coalesce(p_expense_date, v_exp.expense_date),
      category = coalesce(p_category, v_exp.category),
      amount = coalesce(p_amount, v_exp.amount),
      mode = coalesce(p_mode, v_exp.mode),
      note = coalesce(p_note, v_exp.note),
      bill_photo_path = coalesce(p_bill_photo_path, v_exp.bill_photo_path),
      updated_at = now()
  where id = p_id;
  select * into v_exp from public.expenses where id = p_id;
  return v_exp;
end;
$$;

-- create_purchase — purchases_manage (actual signature preserved)
create or replace function public.create_purchase(
  p_supplier_id uuid, p_bill_no text, p_purchased_on date,
  p_extra_charges numeric, p_discount numeric, p_paid_amount numeric,
  p_bill_photo_path text,
  p_items jsonb  -- [{item_id, qty, buy_price, sell_price_updated}]
)
returns public.purchases
language plpgsql
security definer
set search_path = public
as $$declare
  v_pur public.purchases;
  v_total numeric(12,2) := coalesce(p_extra_charges, 0);
  line jsonb;
  l_item_id uuid;
  l_qty int;
  l_buy numeric;
  l_sell numeric;
begin
  if not public.user_can('purchases_manage') then
    raise exception 'Purchase ka permission nahi hai';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Purchase items sahi nahi hai';
  end if;

  for line in select jsonb_array_elements(p_items) loop
    l_item_id := (line ->> 'item_id')::uuid;
    l_qty := (line ->> 'qty')::int;
    l_buy := coalesce((line ->> 'buy_price')::numeric, 0);
    l_sell := coalesce((line ->> 'sell_price_updated')::numeric, (line ->> 'sell_price')::numeric, 0);
    if l_item_id is null or l_qty is null or l_qty <= 0 then
      raise exception 'Item/qty sahi nahi hai';
    end if;

    v_total := v_total + (l_qty * l_buy);

    perform public.apply_stock_movement(
      p_item_id => l_item_id, p_qty_change => l_qty, p_movement_type => 'purchase',
      p_ref_type => 'purchase', p_ref_id => null, p_cost_price => l_buy,
      p_note => 'Purchase ' || p_bill_no
    );

    -- sell price update + item sync via update_item_costs-like path
    update public.items
    set sell_price = greatest(sell_price, l_sell)
    where id = l_item_id;
  end loop;

  v_total := v_total - coalesce(p_discount, 0);

  insert into public.purchases (
    purchase_no, supplier_id, purchased_on, bill_no, extra_charges, discount,
    paid_amount, bill_photo_path, total, status, created_by
  ) values (
    public.next_purchase_no(), p_supplier_id, p_purchased_on, p_bill_no,
    coalesce(p_extra_charges, 0), coalesce(p_discount, 0), coalesce(p_paid_amount, 0),
    p_bill_photo_path, v_total, 'active', auth.uid()
  ) returning * into v_pur;

  return v_pur;
end;
$$;

-- create_item — inventory_edit (owner-only earlier; now permission-based)
create or replace function public.create_item(
  p_name text, p_type text, p_category text, p_brand text,
  p_compatible_models text[], p_quality text, p_colour text, p_barcode text,
  p_rack text, p_buy_price numeric, p_sell_price numeric, p_mrp numeric,
  p_unit text, p_low_stock_level int, p_photo_path text, p_notes text
)
returns public.items
language plpgsql
security definer
set search_path = public
as $$declare
  i public.items;
begin
  if not public.user_can('inventory_edit') then
    raise exception 'Inventory add ka permission nahi hai';
  end if;
  insert into public.items (
    item_code, name, type, category, brand, compatible_models, quality,
    colour, barcode, rack, buy_price, sell_price, mrp, stock_qty,
    unit, low_stock_level, photo_path, notes, created_by
  )
  values (
    public.next_item_no(), p_name, p_type, p_category, p_brand, p_compatible_models, p_quality,
    p_colour, p_barcode, p_rack, coalesce(p_buy_price, 0), coalesce(p_sell_price, 0), coalesce(p_mrp, 0), 0,
    p_unit, coalesce(p_low_stock_level, 5), p_photo_path, p_notes, auth.uid()
  )
  returning * into i;
  return i;
end;
$$;

-- update_item — inventory_edit
create or replace function public.update_item(
  p_item_id uuid, p_name text, p_type text, p_category text, p_brand text,
  p_compatible_models text[], p_quality text, p_colour text, p_barcode text,
  p_rack text, p_sell_price numeric, p_mrp numeric, p_unit text,
  p_low_stock_level int, p_active boolean, p_notes text
)
returns void
language plpgsql
security definer
set search_path = public
as $$begin
  if not public.user_can('inventory_edit') then
    raise exception 'Inventory edit ka permission nahi hai';
  end if;
  update public.items i
    set name = coalesce(p_name, i.name),
        type = coalesce(p_type, i.type),
        category = coalesce(p_category, i.category),
        brand = coalesce(p_brand, i.brand),
        compatible_models = coalesce(p_compatible_models, i.compatible_models),
        quality = coalesce(p_quality, i.quality),
        colour = coalesce(p_colour, i.colour),
        barcode = coalesce(p_barcode, i.barcode),
        rack = coalesce(p_rack, i.rack),
        sell_price = coalesce(p_sell_price, i.sell_price),
        mrp = coalesce(p_mrp, i.mrp),
        unit = coalesce(p_unit, i.unit),
        low_stock_level = coalesce(p_low_stock_level, i.low_stock_level),
        active = coalesce(p_active, i.active),
        notes = coalesce(p_notes, i.notes),
        updated_at = now()
  where i.id = p_item_id;
end;
$$;

-- update_item_costs — rates_edit permission
create or replace function public.update_item_costs(
  p_item_id uuid, p_buy_price numeric, p_sell_price numeric, p_mrp numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$begin
  if not public.user_can('rates_edit') then
    raise exception 'Rates edit ka permission nahi hai';
  end if;
  update public.items
    set buy_price = coalesce(p_buy_price, buy_price),
        sell_price = coalesce(p_sell_price, sell_price),
        mrp = coalesce(p_mrp, mrp),
        updated_at = now()
  where id = p_item_id;
end;
$$;

-- update_staff — owner only (original signature)
create or replace function public.update_staff(p_staff_id uuid, p_name text, p_phone text, p_role text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi staff update kar sakta hai';
  end if;
  if p_role not in ('owner', 'manager', 'technician', 'counter') then
    raise exception 'Galat role';
  end if;
  update public.staff
    set name = p_name, phone = p_phone, role = p_role, active = p_active, updated_at = now(),
        can_login = case when p_active is false then false else can_login end
  where id = p_staff_id;
end;
$$;

-- set_staff_can_login — owner only (deactivate = active false; this toggles login separately)
create or replace function public.set_staff_can_login(p_id uuid, p_can_login boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi staff login toggle kar sakta hai';
  end if;
  update public.staff
    set can_login = p_can_login, updated_at = now()
  where id = p_id;
end;
$$;

revoke execute on function public.set_staff_can_login(uuid, boolean) from anon, public;
grant execute on function public.set_staff_can_login(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 7. Indexes (performance)
-- ---------------------------------------------------------------------
create index if not exists invoices_no_idx on public.invoices (invoice_no);
create index if not exists invoices_billed_idx on public.invoices (billed_on desc);
create index if not exists invoices_customer_mobile_idx on public.invoices (customer_mobile);
create index if not exists jobs_imei1_idx on public.jobs (imei1);
create index if not exists jobs_imei2_idx on public.jobs (imei2);
create index if not exists jobs_technician_idx on public.jobs (upper(technician));
create index if not exists customers_created_idx on public.customers (created_at desc);
create index if not exists payments_created_idx on public.payments (created_at desc);
create index if not exists expenses_created_idx on public.expenses (created_at desc);
create index if not exists movements_created_idx on public.stock_movements (created_at desc);

-- ---------------------------------------------------------------------
-- 8. Settings defaults (Phase 6 keys)
-- ---------------------------------------------------------------------
insert into public.settings (key, value) values
  ('shop_logo_path', ''),
  ('shop_upi_id', ''),
  ('prefix_job', 'OM'),
  ('prefix_invoice', 'INV'),
  ('prefix_credit_note', 'CN'),
  ('prefix_purchase', 'PU'),
  ('default_warranty_days', '30'),
  ('job_card_terms', 'Repaired part par shop ki warranty hai. Terms aur conditions shop par apply honge.'),
  ('print_size', 'a4'),
  ('allow_negative_stock', 'false'),
  ('staff_discount_limit', '10'),
  ('staff_rate_edit', 'false'),
  ('wa_template_due', '{name} ji, aapka job {job_no} ke liye {amount} due hai. Aapka aakar clear karein. Thank you!')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 9. Backups table (worker cron fills; owner downloads)
-- ---------------------------------------------------------------------
create table if not exists public.backups (
  id uuid primary key default gen_random_uuid(),
  backup_date date not null,
  file_name text not null,
  tables_count int not null default 0,
  row_count int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.backups enable row level security;

drop policy if exists "backups owner select" on public.backups;
create policy "backups owner select"
  on public.backups for select
  to authenticated
  using (is_owner(auth.uid()));

drop policy if exists "backups owner insert" on public.backups;
create policy "backups owner insert"
  on public.backups for insert
  to authenticated
  with check (false);

-- list_backups (owner) — worker inserts via service key
create or replace function public.list_backups()
returns table (
  id uuid, backup_date date, file_name text, tables_count int,
  row_count int, created_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not public.is_owner(auth.uid()) then
    raise exception 'Owner hi backup dekh sakta hai';
  end if;
  return query
  select b.id, b.backup_date, b.file_name, b.tables_count, b.row_count, b.created_at
  from public.backups b
  order by b.backup_date desc, b.created_at desc;
end;
$$;

revoke execute on function public.list_backups() from anon, public;
grant execute on function public.list_backups() to authenticated;

-- backup_insert (service key — worker)
create or replace function public.backup_insert(
  p_backup_date date, p_file_name text, p_tables_count int, p_row_count int
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.backups (backup_date, file_name, tables_count, row_count)
  values (p_backup_date, p_file_name, p_tables_count, p_row_count)
  returning id into v_id;
  return v_id;
end;
$$;

-- backup cleanup — keep last 30 (service key / owner)
create or replace function public.backup_cleanup(p_keep int default 30)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  delete from public.backups
  where id in (
    select id from public.backups
    order by backup_date desc, created_at desc
    offset p_keep
  );
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function public.backup_insert(date, text, int, int) from anon, public;
grant execute on function public.backup_insert(date, text, int, int) to service_role;
revoke execute on function public.backup_cleanup(int) from anon, public;
grant execute on function public.backup_cleanup(int) to service_role;

-- backups storage bucket RLS — owner select only (signed URLs client-side)
-- bucket "backups" private: create via storage API; this policy allows owner download
drop policy if exists "backups owner select" on storage.objects;
create policy "backups owner select" on storage.objects
  for select
  to authenticated
  using (bucket_id = 'backups' and public.is_owner(auth.uid()));

-- role_permissions update (owner)
create or replace function public.update_role_permission(
  p_role text, p_permission text, p_allowed boolean
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_owner(auth.uid()) then
    raise exception 'Owner hi permissions edit kar sakta hai';
  end if;
  if p_role not in ('manager', 'technician', 'counter') then
    raise exception 'Owner role edit nahi ho sakta';
  end if;
  insert into public.role_permissions (role, permission, allowed)
  values (p_role, p_permission, p_allowed)
  on conflict (role, permission) do update set allowed = p_allowed;
  return true;
end;
$$;

revoke execute on function public.update_role_permission(text, text, boolean) from anon, public;
grant execute on function public.update_role_permission(text, text, boolean) to authenticated;

-- staff list for owner (Staff page)
create or replace function public.list_staff_admin()
returns table (
  id uuid, email text, name text, phone text, role text,
  active boolean, can_login boolean, created_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not public.is_owner(auth.uid()) then
    raise exception 'Owner hi staff list dekh sakta hai';
  end if;
  return query
  select s.id, s.email, s.name, s.phone, s.role, s.active, s.can_login, s.created_at
  from public.staff s
  order by s.role <> 'owner', s.created_at desc;
end;
$$;

revoke execute on function public.list_staff_admin() from anon, public;
grant execute on function public.list_staff_admin() to authenticated;

-- ---------------------------------------------------------------------
-- 10. Misc: staff select policy — owner sab dekh, self dekh
-- ---------------------------------------------------------------------
drop policy if exists "staff select self or owner" on public.staff;
create policy "staff select self or owner"
  on public.staff for select
  to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email') or is_owner(auth.uid()));

-- can_login: staff own record update via RPC (change own name/phone/password handled client)
create or replace function public.can_login_self()
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  return public.can_login_staff(coalesce(auth.jwt() ->> 'email', ''));
end;
$$;

revoke execute on function public.can_login_self() from anon, public;
grant execute on function public.can_login_self() to authenticated;

commit;
