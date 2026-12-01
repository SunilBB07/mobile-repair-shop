-- 0007_phase5.sql — Phase 5: customers (full), expenses, reports
-- Re-run safe: create table if not exists / create or replace / alter ... if not exists.
-- Koi literal \n nahi. Purane Phase 1-4 tables/functions chhora.

-- ---------------------------------------------------------------------------
-- 1. customers — Phase 1 ke fields + Phase 5 additions
-- ---------------------------------------------------------------------------
alter table public.customers add column if not exists alt_mobile text;
alter table public.customers add column if not exists area text;
alter table public.customers add column if not exists notes text;
alter table public.customers add column if not exists tag text not null default 'Regular'
  check (tag in ('Regular','VIP','Dealer','Blacklist'));

create index if not exists customers_tag_idx on public.customers (tag);

-- ---------------------------------------------------------------------------
-- 2. expenses — shop ka expense ledger
-- ---------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null,
  category text not null,
  amount numeric(12,2) not null check (amount >= 0),
  mode text not null check (mode in ('cash','upi','bank')),
  note text,
  bill_photo_path text,
  created_by uuid,
  created_by_email text,
  status text not null default 'active' check (status in ('active','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.expenses enable row level security;

-- sirf owner delete/cancel (soft delete)
drop policy if exists "expenses select staff" on public.expenses;
create policy "expenses select staff"
  on public.expenses for select
  to authenticated
  using (is_staff(auth.uid()));

drop policy if exists "expenses insert staff" on public.expenses;
create policy "expenses insert staff"
  on public.expenses for insert
  to authenticated
  with check (is_staff(auth.uid()));

drop policy if exists "expenses update owner" on public.expenses;
create policy "expenses update owner"
  on public.expenses for update
  to authenticated
  using (is_owner(auth.uid()))
  with check (is_owner(auth.uid()));

drop policy if exists "expenses delete owner" on public.expenses;
create policy "expenses delete owner"
  on public.expenses for delete
  to authenticated
  using (is_owner(auth.uid()));

-- indexes for reports
create index if not exists expenses_date_idx on public.expenses (expense_date desc);
create index if not exists expenses_category_idx on public.expenses (category);
create index if not exists expenses_mode_idx on public.expenses (mode);
create index if not exists expenses_status_idx on public.expenses (status);

-- ---------------------------------------------------------------------------
-- 3. Expense categories — Settings (owner) se edit
-- ---------------------------------------------------------------------------
create table if not exists public.expense_categories (
  name text primary key,
  sort_order int not null default 0,
  active boolean not null default true
);

alter table public.expense_categories enable row level security;

-- sirf owner dekh/edit
drop policy if exists "expense_categories owner select" on public.expense_categories;
create policy "expense_categories owner select"
  on public.expense_categories for select
  to authenticated
  using (is_owner(auth.uid()));

drop policy if exists "expense_categories owner all" on public.expense_categories;
create policy "expense_categories owner all"
  on public.expense_categories for all
  to authenticated
  using (is_owner(auth.uid()))
  with check (is_owner(auth.uid()));

insert into public.expense_categories (name, sort_order) values
  ('Rent', 1), ('Light bill', 2), ('Salary', 3), ('Tea/nasta', 4),
  ('Transport', 5), ('Internet/recharge', 6), ('Repair tools', 7),
  ('Marketing', 8), ('Other', 9)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- 4. RPCs — customers
-- ---------------------------------------------------------------------------

-- list customers: search by name/mobile/IMEI, sort recent/highest_due/visits
create or replace function public.list_customers(p_search text default '', p_sort text default 'recent')
returns table (
  id uuid, name text, mobile text, alt_mobile text, area text, notes text,
  tag text, created_at timestamptz, updated_at timestamptz,
  visit_count int, total_spent numeric, current_due numeric
)
language sql
security definer
set search_path = public
stable
as $$
  select id, name, mobile, alt_mobile, area, notes, tag, created_at, updated_at, visit_count, total_spent, current_due
  from (
    select
      c.id, c.name, c.mobile, c.alt_mobile, c.area, c.notes, c.tag,
      c.created_at, c.updated_at,
      (select count(*) from public.jobs j where j.customer_id = c.id)::int as visit_count,
      coalesce((
        select sum(i.total) from public.invoices i
        where i.customer_mobile = c.mobile and i.status <> 'cancelled'
      ), 0) as total_spent,
      coalesce((
        select sum(i.balance_due) from public.invoices i
        where i.customer_mobile = c.mobile and i.status = 'final' and i.balance_due > 0
      ), 0) as current_due
    from public.customers c
    where (p_search = '' or
           lower(c.name) like '%' || lower(p_search) || '%' or
           c.mobile like '%' || p_search || '%' or
           c.mobile like '%' || left(p_search, 10) || '%' or
           c.id::text like '%' || p_search || '%' or
           exists (select 1 from public.jobs j2 where j2.customer_id = c.id and lower(coalesce(j2.imei1,'') || coalesce(j2.imei2,'')) like '%' || lower(p_search) || '%'))
  ) t
  order by
    case when p_sort = 'highest_due' then current_due else 0 end desc,
    case when p_sort = 'visits' then visit_count else 0 end desc,
    case when p_sort in ('highest_due','visits') then 0 else 1 end,
    updated_at desc
  limit 200;
$$;
-- customer detail: jobs, bills, payments, returns, due, total spent, devices
create or replace function public.get_customer_detail(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$\
declare
  v_out jsonb;
  v_due numeric := 0;
  v_spent numeric := 0;
begin
  if not is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;

  select coalesce((
      select sum(i.balance_due) from public.invoices i
      where i.customer_mobile = (select c.mobile from public.customers c where c.id = p_id)
        and i.status = 'final' and i.balance_due > 0
    ), 0) into v_due;

  select coalesce((
      select sum(i.total) from public.invoices i
      where i.customer_mobile = (select c.mobile from public.customers c where c.id = p_id)
        and i.status <> 'cancelled'
    ), 0) into v_spent;

  select jsonb_build_object(
    'customer', (select row_to_json(c) from public.customers c where c.id = p_id),
    'jobs', (select coalesce(jsonb_agg(row_to_json(j) order by j.created_at desc), '[]'::jsonb)
             from public.jobs j where j.customer_id = p_id),
    'bills', (select coalesce(jsonb_agg(row_to_json(i) order by i.billed_on desc), '[]'::jsonb)
              from public.invoices i where i.customer_mobile = (select c.mobile from public.customers c where c.id = p_id)
              and i.status <> 'cancelled'),
    'payments', (select coalesce(jsonb_agg(row_to_json(p) order by p.created_at desc), '[]'::jsonb)
                 from public.payments p
                 join public.invoices i on i.id = p.invoice_id
                 where i.customer_mobile = (select c.mobile from public.customers c where c.id = p_id)),
    'returns', (select coalesce(jsonb_agg(row_to_json(r) order by r.created_at desc), '[]'::jsonb)
                from public.returns r
                join public.invoices i on i.id = r.invoice_id
                where i.customer_mobile = (select c.mobile from public.customers c where c.id = p_id)),
    'due', v_due,
    'total_spent', v_spent,
    'devices', (select coalesce(jsonb_agg(distinct jsonb_build_object(
                    'brand', coalesce(j.brand,''),
                    'model', coalesce(j.model,''),
                    'imei1', coalesce(j.imei1,''),
                    'imei2', coalesce(j.imei2,''))), '[]'::jsonb)
                from public.jobs j where j.customer_id = p_id
                and (j.brand is not null or j.model is not null or j.imei1 is not null or j.imei2 is not null))
  ) into v_out;

  return v_out;
end;
$$;

-- customer due total
create or replace function public.customer_due_total(p_customer_id uuid)
returns numeric
language sql
security definer
set search_path = public
stable
as $$\
  select coalesce((
    select sum(i.balance_due) from public.invoices i
    where i.customer_mobile = (select c.mobile from public.customers c where c.id = p_customer_id)
      and i.status = 'final' and i.balance_due > 0
  ), 0);
$$;

-- create customer
create or replace function public.create_customer(
  p_name text, p_mobile text, p_alt_mobile text default null,
  p_area text default null, p_notes text default null, p_tag text default 'Regular'
)
returns public.customers
language plpgsql
security definer
set search_path = public
as $$\
declare
  v_cust public.customers;
  v_mobile text := btrim(p_mobile);
begin
  if not is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;
  if trim(p_name) = '' then
    raise exception 'Customer name dalein';
  end if;
  if v_mobile = '' or not (v_mobile similar to '[0-9]{10}') then
    raise exception 'Mobile number 10 digit hona chahiye';
  end if;
  if p_tag not in ('Regular','VIP','Dealer','Blacklist') then
    raise exception 'Tag sahi nahi hai';
  end if;
  insert into public.customers (name, mobile, alt_mobile, area, notes, tag, created_by)
  values (trim(p_name), v_mobile, p_alt_mobile, p_area, p_notes, p_tag, auth.uid())
  returning * into v_cust;
  return v_cust;
end;
$$;

-- update customer — owner/staff edit
create or replace function public.update_customer(
  p_id uuid, p_name text default null, p_mobile text default null,
  p_alt_mobile text default null, p_area text default null,
  p_notes text default null, p_tag text default null
)
returns public.customers
language plpgsql
security definer
set search_path = public
as $$\
declare
  v_cust public.customers;
begin
  if not is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;
  update public.customers c
    set name = coalesce(p_name, c.name),
        mobile = coalesce(btrim(p_mobile), c.mobile),
        alt_mobile = coalesce(p_alt_mobile, c.alt_mobile),
        area = coalesce(p_area, c.area),
        notes = coalesce(p_notes, c.notes),
        tag = coalesce(p_tag, c.tag),
        updated_at = now()
  where c.id = p_id
  returning * into v_cust;
  if v_cust is null then
    raise exception 'Customer nahi mila';
  end if;
  return v_cust;
end;
$$;

-- soft delete customer — owner
create or replace function public.soft_delete_customer(p_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$\
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi delete kar sakta hai';
  end if;
  insert into public.audit_log (user_id, user_email, action, entity, entity_id, detail)
  values (auth.uid(),
          (select u.email from auth.users u where u.id = auth.uid()),
          'soft_delete_customer', 'customers', p_id::text,
          jsonb_build_object('reason', coalesce(p_reason, ''), 'at', now()));
  -- mark deleted by clearing identity fields
  update public.customers
     set name = name || ' (deleted)',
         mobile = mobile || '_del',
         notes = coalesce(notes || ' | deleted', 'deleted'),
         updated_at = now()
   where id = p_id;
end;
$$;

-- merge duplicate customers — owner only
-- jobs/bills/payments/returns move to keep record; old record marked
create or replace function public.merge_customers(p_keep uuid, p_merge uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$\
declare
  v_keep public.customers;
  v_merge public.customers;
  v_out jsonb;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi merge kar sakta hai';
  end if;
  select * into v_keep from public.customers where id = p_keep;
  select * into v_merge from public.customers where id = p_merge;
  if v_keep is null or v_merge is null then
    raise exception 'Customer nahi mila';
  end if;
  if v_keep.id = v_merge.id then
    raise exception 'Dono same customer hain';
  end if;

  -- jobs: move customer_id to keep (customer_name/mobile bhi update karein)
  update public.jobs
     set customer_id = v_keep.id,
         customer_name = v_keep.name,
         customer_mobile = v_keep.mobile
   where customer_id = v_merge.id;

  -- invoices: migrate by mobile (job bills + counter sales)
  update public.invoices
     set customer_name = v_keep.name,
         customer_mobile = v_keep.mobile
   where customer_mobile = v_merge.mobile
     and status <> 'cancelled';

  -- old record mark (soft)
  update public.customers
     set name = v_merge.name || ' (merged into ' || v_keep.name || ')',
         mobile = v_merge.mobile || '_merged',
         notes = coalesce(notes || ' | merged', 'merged'),
         updated_at = now()
   where id = v_merge.id;

  insert into public.audit_log (user_id, user_email, action, entity, entity_id, detail)
  values (auth.uid(),
          (select u.email from auth.users u where u.id = auth.uid()),
          'merge_customers', 'customers', p_keep::text,
          jsonb_build_object('merged_from', p_merge::text, 'reason', coalesce(p_reason, ''), 'at', now()));

  select jsonb_build_object('ok', true, 'keep', v_keep.id, 'merged', v_merge.id) into v_out;
  return v_out;
end;
$$;

revoke execute on function public.list_customers(text, text) from anon, public;
grant execute on function public.list_customers(text, text) to authenticated;
revoke execute on function public.get_customer_detail(uuid) from anon, public;
grant execute on function public.get_customer_detail(uuid) to authenticated;
revoke execute on function public.customer_due_total(uuid) from anon, public;
grant execute on function public.customer_due_total(uuid) to authenticated;
revoke execute on function public.create_customer(text, text, text, text, text, text) from anon, public;
grant execute on function public.create_customer(text, text, text, text, text, text) to authenticated;
revoke execute on function public.update_customer(uuid, text, text, text, text, text, text) from anon, public;
grant execute on function public.update_customer(uuid, text, text, text, text, text, text) to authenticated;
revoke execute on function public.soft_delete_customer(uuid, text) from anon, public;
grant execute on function public.soft_delete_customer(uuid, text) to authenticated;
revoke execute on function public.merge_customers(uuid, uuid, text) from anon, public;
grant execute on function public.merge_customers(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. RPCs — expenses
-- ---------------------------------------------------------------------------

create or replace function public.list_expenses(
  p_from date default null, p_to date default null,
  p_category text default '', p_mode text default ''
)
returns table (
  id uuid, expense_date date, category text, amount numeric, mode text,
  note text, bill_photo_path text, status text, created_by_email text,
  created_at timestamptz, updated_at timestamptz
)
language sql
security definer
set search_path = public
stable
as $$\
  select e.id, e.expense_date, e.category, e.amount, e.mode, e.note,
         e.bill_photo_path, e.status, e.created_by_email, e.created_at, e.updated_at
  from public.expenses e
  where e.status = 'active'
    and (p_from is null or e.expense_date >= p_from)
    and (p_to is null or e.expense_date <= p_to)
    and (p_category = '' or e.category = p_category)
    and (p_mode = '' or e.mode = p_mode)
  order by e.expense_date desc, e.created_at desc;
$$;

-- expense category totals for the list page
create or replace function public.expense_totals(
  p_from date default null, p_to date default null
)
returns table (category text, total numeric, cash numeric, upi numeric, bank numeric)
language sql
security definer
set search_path = public
stable
as $$\
  select e.category,
         sum(e.amount) as total,
         sum(case when e.mode = 'cash' then e.amount else 0 end) as cash,
         sum(case when e.mode = 'upi' then e.amount else 0 end) as upi,
         sum(case when e.mode = 'bank' then e.amount else 0 end) as bank
  from public.expenses e
  where e.status = 'active'
    and (p_from is null or e.expense_date >= p_from)
    and (p_to is null or e.expense_date <= p_to)
  group by e.category
  order by total desc;
$$;

create or replace function public.create_expense(
  p_expense_date date, p_category text, p_amount numeric,
  p_mode text, p_note text default null, p_bill_photo_path text default null
)
returns public.expenses
language plpgsql
security definer
set search_path = public
as $$\
declare
  v_exp public.expenses;
begin
  if not is_staff(auth.uid()) then
    raise exception 'Login karo';
  end if;
  if p_expense_date is null then
    raise exception 'Expense date dalein';
  end if;
  if trim(p_category) = '' then
    raise exception 'Category dalein';
  end if;
  if p_amount is null or p_amount < 0 then
    raise exception 'Amount sahi hona chahiye';
  end if;
  if p_mode not in ('cash','upi','bank') then
    raise exception 'Payment mode cash/upi/bank hona chahiye';
  end if;
  insert into public.expenses (expense_date, category, amount, mode, note, bill_photo_path, created_by, created_by_email)
  values (p_expense_date, trim(p_category), p_amount, p_mode, p_note, p_bill_photo_path,
          auth.uid(), (select u.email from auth.users u where u.id = auth.uid()))
  returning * into v_exp;
  return v_exp;
end;
$$;

-- update expense — owner only
create or replace function public.update_expense(
  p_id uuid, p_expense_date date default null, p_category text default null,
  p_amount numeric default null, p_mode text default null,
  p_note text default null, p_bill_photo_path text default null
)
returns public.expenses
language plpgsql
security definer
set search_path = public
as $$\
declare
  v_exp public.expenses;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi edit kar sakta hai';
  end if;
  update public.expenses e
    set expense_date = coalesce(p_expense_date, e.expense_date),
        category = coalesce(trim(p_category), e.category),
        amount = coalesce(p_amount, e.amount),
        mode = coalesce(p_mode, e.mode),
        note = coalesce(p_note, e.note),
        bill_photo_path = coalesce(p_bill_photo_path, e.bill_photo_path),
        updated_at = now()
  where e.id = p_id and e.status = 'active'
  returning * into v_exp;
  if v_exp is null then
    raise exception 'Expense nahi mila';
  end if;
  return v_exp;
end;
$$;

-- soft delete expense — owner only
create or replace function public.soft_delete_expense(p_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$\
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi delete kar sakta hai';
  end if;
  update public.expenses
     set status = 'cancelled',
         updated_at = now()
   where id = p_id and status = 'active';
  insert into public.audit_log (user_id, user_email, action, entity, entity_id, detail)
  values (auth.uid(),
          (select u.email from auth.users u where u.id = auth.uid()),
          'soft_delete_expense', 'expenses', p_id::text,
          jsonb_build_object('reason', coalesce(p_reason, ''), 'at', now()));
end;
$$;

-- today's cash expenses (for /day-close cash total)
create or replace function public.today_cash_expenses()
returns numeric
language sql
security definer
set search_path = public
stable
as $$\
  select coalesce(sum(e.amount), 0)
  from public.expenses e
  where e.status = 'active'
    and e.mode = 'cash'
    and e.expense_date = (current_date at time zone 'Asia/Kolkata')::date;
$$;

-- expense categories list (owner)
create or replace function public.list_expense_categories()
returns table (name text, sort_order int, active boolean)
language sql
security definer
set search_path = public
stable
as $$\
  select name, sort_order, active
  from public.expense_categories
  where active
  order by sort_order, name;
$$;

-- update expense categories — owner only
create or replace function public.update_expense_categories(p_categories jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$\
  declare
    v_cat jsonb;
  begin
    if not is_owner(auth.uid()) then
      raise exception 'Owner hi change kar sakta hai';
    end if;
    -- clear + re-insert
    delete from public.expense_categories;
    for v_cat in select jsonb_array_elements(p_categories) loop
      insert into public.expense_categories (name, sort_order, active)
      values (coalesce(v_cat ->> 'name', 'Other'),
              coalesce((v_cat ->> 'sort_order')::int, 100),
              coalesce((v_cat ->> 'active')::boolean, true));
    end loop;
  end;
$$;

revoke execute on function public.list_expenses(date, date, text, text) from anon, public;
grant execute on function public.list_expenses(date, date, text, text) to authenticated;
revoke execute on function public.expense_totals(date, date) from anon, public;
grant execute on function public.expense_totals(date, date) to authenticated;
revoke execute on function public.create_expense(date, text, numeric, text, text, text) from anon, public;
grant execute on function public.create_expense(date, text, numeric, text, text, text) to authenticated;
revoke execute on function public.update_expense(uuid, date, text, numeric, text, text, text) from anon, public;
grant execute on function public.update_expense(uuid, date, text, numeric, text, text, text) to authenticated;
revoke execute on function public.soft_delete_expense(uuid, text) from anon, public;
grant execute on function public.soft_delete_expense(uuid, text) to authenticated;
revoke execute on function public.today_cash_expenses() from anon, public;
grant execute on function public.today_cash_expenses() to authenticated;
revoke execute on function public.list_expense_categories() from anon, public;
grant execute on function public.list_expense_categories() to authenticated;
revoke execute on function public.update_expense_categories(jsonb) from anon, public;
grant execute on function public.update_expense_categories(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. RPCs — reports (owner only; buy_price/profit restricted)
-- ---------------------------------------------------------------------------

-- Sales: job bills + counter sales by day, mode split, discounts, returns
create or replace function public.report_sales(p_from date, p_to date)
returns table (
  day date, invoice_type text, invoice_count int, sales numeric,
  cash numeric, upi numeric, card numeric, bank numeric, due numeric,
  discount numeric, returns_amount numeric, gst numeric
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi report dekh sakta hai';
  end if;
  return query
    select
      d.day,
      'all'::text as invoice_type,
      (select count(*)::int from public.invoices i
        where i.status <> 'cancelled' and (i.billed_on at time zone 'Asia/Kolkata')::date = d.day) as invoice_count,
      (select coalesce(sum(i.total), 0) from public.invoices i
        where i.status <> 'cancelled' and (i.billed_on at time zone 'Asia/Kolkata')::date = d.day) as sales,
      (select coalesce(sum(p.amount), 0) from public.payments p
        join public.invoices i on i.id = p.invoice_id
        where i.status <> 'cancelled' and p.status = 'active' and p.mode = 'cash'
          and (p.created_at at time zone 'Asia/Kolkata')::date = d.day) as cash,
      (select coalesce(sum(p.amount), 0) from public.payments p
        join public.invoices i on i.id = p.invoice_id
        where i.status <> 'cancelled' and p.status = 'active' and p.mode = 'upi'
          and (p.created_at at time zone 'Asia/Kolkata')::date = d.day) as upi,
      (select coalesce(sum(p.amount), 0) from public.payments p
        join public.invoices i on i.id = p.invoice_id
        where i.status <> 'cancelled' and p.status = 'active' and p.mode = 'card'
          and (p.created_at at time zone 'Asia/Kolkata')::date = d.day) as card,
      (select coalesce(sum(p.amount), 0) from public.payments p
        join public.invoices i on i.id = p.invoice_id
        where i.status <> 'cancelled' and p.status = 'active' and p.mode = 'bank'
          and (p.created_at at time zone 'Asia/Kolkata')::date = d.day) as bank,
      (select coalesce(sum(i.balance_due), 0) from public.invoices i
        where i.status = 'final' and (i.billed_on at time zone 'Asia/Kolkata')::date = d.day) as due,
      (select coalesce(sum(i.discount), 0) from public.invoices i
        where i.status <> 'cancelled' and (i.billed_on at time zone 'Asia/Kolkata')::date = d.day) as discount,
      (select coalesce(sum(r.refund_amount), 0) from public.returns r
        join public.invoices i on i.id = r.invoice_id
        where (r.created_at at time zone 'Asia/Kolkata')::date = d.day) as returns_amount,
      (select coalesce(sum(i.gst_amount), 0) from public.invoices i
        where i.status <> 'cancelled' and (i.billed_on at time zone 'Asia/Kolkata')::date = d.day) as gst
    from (select generate_series(p_from, p_to, interval '1 day')::date as day) d;
end;
$$;- Profit: sales - parts cost (buy price at sale time) - expenses
create or replace function public.report_profit(p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$\
declare
  v_out jsonb;
  v_sales numeric;
  v_cost numeric;
  v_expenses numeric;
  v_gross numeric;
  v_net numeric;
  v_sales_last numeric;
  v_expenses_last numeric;
  v_net_last numeric;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi report dekh sakta hai';
  end if;

  -- sales (non-cancelled invoices in range, IST day)
  select coalesce(sum(i.total), 0) into v_sales
  from public.invoices i
  where i.status <> 'cancelled'
    and (i.billed_on at time zone 'Asia/Kolkata')::date >= p_from
    and (i.billed_on at time zone 'Asia/Kolkata')::date <= p_to;

  -- parts cost: item lines ki buy price at sale time (invoice_profits snapshot)
  select coalesce(sum(ip.buy_price_total), 0) into v_cost
  from public.invoice_profits ip
  join public.invoices i on i.id = ip.invoice_id
  where i.status <> 'cancelled'
    and (i.billed_on at time zone 'Asia/Kolkata')::date >= p_from
    and (i.billed_on at time zone 'Asia/Kolkata')::date <= p_to;

  -- expenses (active)
  select coalesce(sum(e.amount), 0) into v_expenses
  from public.expenses e
  where e.status = 'active'
    and e.expense_date >= p_from
    and e.expense_date <= p_to;

  v_gross := v_sales - v_cost;
  v_net := v_gross - v_expenses;

  -- last month same-range for comparison
  select coalesce(sum(i.total), 0) into v_sales_last
  from public.invoices i
  where i.status <> 'cancelled'
    and (i.billed_on at time zone 'Asia/Kolkata')::date >= (p_from - interval '1 month')::date
    and (i.billed_on at time zone 'Asia/Kolkata')::date <= (p_to - interval '1 month')::date;
  select coalesce(sum(e.amount), 0) into v_expenses_last
  from public.expenses e
  where e.status = 'active'
    and e.expense_date >= (p_from - interval '1 month')
    and e.expense_date <= (p_to - interval '1 month');
  v_net_last := (v_sales_last - coalesce((
    select sum(ip.buy_price_total) from public.invoice_profits ip
    join public.invoices i on i.id = ip.invoice_id
    where i.status <> 'cancelled'
      and (i.billed_on at time zone 'Asia/Kolkata')::date >= (p_from - interval '1 month')::date
      and (i.billed_on at time zone 'Asia/Kolkata')::date <= (p_to - interval '1 month')::date
  ), 0)) - v_expenses_last;

  select jsonb_build_object(
    'sales', v_sales,
    'parts_cost', v_cost,
    'expenses', v_expenses,
    'gross_profit', v_gross,
    'net_profit', v_net,
    'last_month_sales', v_sales_last,
    'last_month_expenses', v_expenses_last,
    'last_month_net_profit', v_net_last,
    'sales_delta', v_sales - v_sales_last,
    'net_delta', v_net - v_net_last
  ) into v_out;
  return v_out;
end;
$$;

-- Repairs: status counts, avg turnaround, top problems/brands, per-technician
create or replace function public.report_repairs(p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$\
declare
  v_out jsonb;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi report dekh sakta hai';
  end if;

  select jsonb_build_object(
    'received', (select count(*)::int from public.jobs
                 where (created_at at time zone 'Asia/Kolkata')::date >= p_from
                   and (created_at at time zone 'Asia/Kolkata')::date <= p_to),
    'ready', (select count(*)::int from public.jobs
              where status = 'ready'
                and (created_at at time zone 'Asia/Kolkata')::date >= p_from
                and (created_at at time zone 'Asia/Kolkata')::date <= p_to),
    'delivered', (select count(*)::int from public.jobs
                  where status = 'delivered'
                    and (created_at at time zone 'Asia/Kolkata')::date >= p_from
                    and (created_at at time zone 'Asia/Kolkata')::date <= p_to),
    'cancelled', (select count(*)::int from public.jobs
                   where status in ('not_repairable','returned')
                     and (created_at at time zone 'Asia/Kolkata')::date >= p_from
                     and (created_at at time zone 'Asia/Kolkata')::date <= p_to),
    'avg_turnaround_days', coalesce((
      select round(avg(extract(epoch from (delivered_at - created_at)) / 86400)::numeric, 1)
      from public.jobs
      where delivered_at is not null
        and (created_at at time zone 'Asia/Kolkata')::date >= p_from
        and (created_at at time zone 'Asia/Kolkata')::date <= p_to
    ), 0),
    'top_problems', (select coalesce(jsonb_agg(
                     jsonb_build_object('problem', split_part, 'count', cnt)
                     order by cnt desc), '[]'::jsonb)
                     from (
                       select trim(split_part(p, ',', 1)) as split_part, count(*)::int as cnt
                       from public.jobs, unnest(string_to_array(coalesce(problems, ''), ',')) as p
                       where trim(p) <> ''
                         and (created_at at time zone 'Asia/Kolkata')::date >= p_from
                         and (created_at at time zone 'Asia/Kolkata')::date <= p_to
                       group by trim(split_part(p, ',', 1))
                       order by count(*) desc
                       limit 10
                     ) t),
    'top_brands', (select coalesce(jsonb_agg(
                    jsonb_build_object('brand', brand, 'count', cnt) order by cnt desc), '[]'::jsonb)
                   from (
                     select brand, count(*)::int as cnt
                     from public.jobs
                     where brand is not null and brand <> ''
                       and (created_at at time zone 'Asia/Kolkata')::date >= p_from
                       and (created_at at time zone 'Asia/Kolkata')::date <= p_to
                     group by brand order by count(*) desc limit 10
                   ) t),
    'technician_counts', (select coalesce(jsonb_agg(
                        jsonb_build_object('technician', technician, 'count', cnt) order by cnt desc), '[]'::jsonb)
                         from (
                           select technician, count(*)::int as cnt
                           from public.jobs
                           where technician is not null and technician <> ''
                             and (created_at at time zone 'Asia/Kolkata')::date >= p_from
                             and (created_at at time zone 'Asia/Kolkata')::date <= p_to
                           group by technician order by count(*) desc
                         ) t)
  ) into v_out;
  return v_out;
end;
$$;

-- Stock: value at buy price, low stock, dead stock, top-selling
create or replace function public.report_stock()
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$\
declare
  v_out jsonb;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi report dekh sakta hai';
  end if;

  select jsonb_build_object(
    'total_value', (select coalesce(sum(i.buy_price * i.stock_qty), 0) from public.items i where i.active),
    'low_stock', (select coalesce(jsonb_agg(
                    jsonb_build_object('id', t.id, 'name', t.name, 'item_code', t.item_code,
                                       'stock', t.stock_qty, 'low_level', t.low_stock_level)
                    order by t.stock_qty asc), '[]'::jsonb)
                  from (select i.id, i.name, i.item_code, i.stock_qty, i.low_stock_level
                        from public.items i
                        where i.active and i.stock_qty <= coalesce(i.low_stock_level, 5)
                        order by i.stock_qty asc limit 20) t),
    'dead_stock', (select coalesce(jsonb_agg(
                     jsonb_build_object('id', t.id, 'name', t.name, 'item_code', t.item_code, 'stock', t.stock_qty)
                     order by t.name), '[]'::jsonb)
                   from (select i.id, i.name, i.item_code, i.stock_qty
                         from public.items i
                         where i.active and i.stock_qty > 0
                           and not exists (
                             select 1 from public.stock_movements sm
                             where sm.item_id = i.id and sm.movement_type = 'sale'
                               and sm.created_at >= now() - interval '60 days'
                           )
                         order by i.name) t),
    'top_selling', (select coalesce(jsonb_agg(
                     jsonb_build_object('id', t.id, 'name', t.name, 'item_code', t.item_code,
                                        'qty', t.qty, 'revenue', t.revenue)
                     order by t.qty desc), '[]'::jsonb)
                    from (
                      select i.id, i.name, i.item_code,
                             sum(sm.qty_change)::int as qty,
                             sum(sm.qty_change * sm.cost_price)::numeric(12,2) as revenue
                      from public.stock_movements sm
                      join public.items i on i.id = sm.item_id
                      where sm.movement_type = 'sale'
                        and sm.created_at >= now() - interval '60 days'
                      group by i.id, i.name, i.item_code
                      order by sum(sm.qty_change) desc limit 10
                    ) t)
  ) into v_out;
  return v_out;
end;
$$;

-- Purchases + supplier dues
create or replace function public.report_purchases(p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$\
declare
  v_out jsonb;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi report dekh sakta hai';
  end if;

  select jsonb_build_object(
    'purchases', (select coalesce(jsonb_agg(
                    jsonb_build_object(
                      'id', p.id, 'purchase_no', p.purchase_no, 'supplier', s.name,
                      'purchased_on', p.purchased_on, 'total', p.total,
                      'paid', p.paid_amount, 'due', p.total - p.paid_amount
                    ) order by p.purchased_on desc), '[]'::jsonb)
                  from public.purchases p
                  left join public.suppliers s on s.id = p.supplier_id
                  where p.purchased_on >= p_from and p.purchased_on <= p_to),
    'supplier_dues', (select coalesce(jsonb_agg(
                     jsonb_build_object(
                       'supplier', t.supplier, 'mobile', t.mobile,
                       'bought', t.total_bought, 'paid', t.total_paid, 'due', t.balance_due
                     ) order by t.balance_due desc), '[]'::jsonb)
                      from (
                        select s.id as sid, s.name as supplier, s.mobile,
                               coalesce(b.total_bought, 0) as total_bought,
                               coalesce(b.total_paid, 0) as total_paid,
                               coalesce(b.total_bought, 0) - coalesce(b.total_paid, 0) as balance_due
                        from public.suppliers s
                        left join lateral (
                          select coalesce(sum(p.total), 0) as total_bought,
                                 coalesce(sum(sp.amount), 0) as total_paid
                          from public.purchases p
                          left join public.supplier_payments sp on sp.supplier_id = p.supplier_id
                          where p.supplier_id = s.id and p.status <> 'cancelled'
                        ) b on true
                        order by balance_due desc
                      ) t)
  ) into v_out;
  return v_out;
end;
$$;

-- Customer dues — who owes how much, oldest first
create or replace function public.report_customer_dues()
returns table (
  customer_name text, customer_mobile text, due numeric, oldest_billed_on timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi report dekh sakta hai';
  end if;
  return query
    select c.name, c.mobile,
           sum(i.balance_due) as due,
           min(i.billed_on) as oldest_billed_on
    from public.customers c
    join public.invoices i on i.customer_mobile = c.mobile
    where i.status = 'final' and i.balance_due > 0
    group by c.name, c.mobile
    having sum(i.balance_due) > 0
    order by min(i.billed_on) asc;
end;
$$;
-- Expenses by category (report)
create or replace function public.report_expenses(p_from date, p_to date)
returns table (
  category text, total numeric, cash numeric, upi numeric, bank numeric, count int
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi report dekh sakta hai';
  end if;
  return query
    select e.category,
           sum(e.amount) as total,
           sum(case when e.mode = 'cash' then e.amount else 0 end) as cash,
           sum(case when e.mode = 'upi' then e.amount else 0 end) as upi,
           sum(case when e.mode = 'bank' then e.amount else 0 end) as bank,
           count(*)::int as count
    from public.expenses e
    where e.status = 'active'
      and e.expense_date >= p_from
      and e.expense_date <= p_to
    group by e.category
    order by total desc;
end;
$$;
revoke execute on function public.report_sales(date, date) from anon, public;
grant execute on function public.report_sales(date, date) to authenticated;
revoke execute on function public.report_profit(date, date) from anon, public;
grant execute on function public.report_profit(date, date) to authenticated;
revoke execute on function public.report_repairs(date, date) from anon, public;
grant execute on function public.report_repairs(date, date) to authenticated;
revoke execute on function public.report_stock() from anon, public;
grant execute on function public.report_stock() to authenticated;
revoke execute on function public.report_purchases(date, date) from anon, public;
grant execute on function public.report_purchases(date, date) to authenticated;
revoke execute on function public.report_customer_dues() from anon, public;
grant execute on function public.report_customer_dues() to authenticated;
revoke execute on function public.report_expenses(date, date) from anon, public;
grant execute on function public.report_expenses(date, date) to authenticated;
