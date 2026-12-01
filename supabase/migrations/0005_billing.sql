-- =============================================================================
-- 0005_billing.sql - PHASE 4: Billing, Counter Sale, Payments, Dues, Returns
-- Job invoice + counter sale (POS), payments & dues, returns/cancel, day close.
-- Re-run safe: create table if not exists, create or replace, drop policy if exists.
-- Stock kabhi direct UPDATE nahi - sirf public.apply_stock_movement() (0004) se.
-- Money numeric(12,2); totals server-side; roles DB mein enforce.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. invoices - job bill + counter sale (ek hi table, type se alag)
-- ---------------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,                 -- INV/26-27/0001 (FY April-March)
  type text not null check (type in ('job','sale')),
  job_id uuid references public.jobs(id) on delete restrict,      -- job bills ka job
  customer_name text not null default '',
  customer_mobile text,
  billed_on timestamptz not null default now(),    -- IST display frontend par
  line_total numeric(12,2) not null default 0 check (line_total >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),   -- bill discount
  round_off numeric(12,2) not null default 0,
  gst_enabled boolean not null default false,
  gst_rate numeric(6,2) not null default 0 check (gst_rate >= 0 and gst_rate <= 100),
  tax_mode text not null default 'exclusive' check (tax_mode in ('exclusive','inclusive')),
  gst_amount numeric(12,2) not null default 0 check (gst_amount >= 0),
  gstin text,                                      -- GSTIN (Settings se)
  total numeric(12,2) not null default 0 check (total >= 0),
  advance numeric(12,2) not null default 0 check (advance >= 0),   -- job bills ka advance
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0),
  balance_due numeric(12,2) not null default 0 check (balance_due >= 0),
  status text not null default 'final' check (status in ('draft','final','cancelled')),
  cancel_reason text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.invoices enable row level security;

create index if not exists invoices_job_idx on public.invoices (job_id);
create index if not exists invoices_billed_idx on public.invoices (billed_on desc);
create index if not exists invoices_due_idx on public.invoices (status, balance_due);

-- ---------------------------------------------------------------------------
-- 2. invoice_lines - bill lines (item / labour / other)
-- ---------------------------------------------------------------------------
create table if not exists public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  line_no int not null,
  line_type text not null check (line_type in ('item','labour','other')),
  item_id uuid references public.items(id) on delete restrict,
  description text not null default '',
  qty int not null check (qty > 0 and qty <= 9999),
  rate numeric(12,2) not null check (rate >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  sell_price numeric(12,2) not null default 0,     -- item ke sell_price ka snapshot
  hsn_sac text,                                    -- GST ke liye (optional)
  warranty_days int not null default 0 check (warranty_days >= 0),
  line_total numeric(12,2) not null default 0 check (line_total >= 0),
  created_at timestamptz not null default now()
);

alter table public.invoice_lines enable row level security;

create index if not exists invoice_lines_invoice_idx on public.invoice_lines (invoice_id, line_no);

-- ---------------------------------------------------------------------------
-- 3. payments - cash/upi/card/bank/due (split allowed), receipt no RC-0001
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  mode text not null check (mode in ('cash','upi','card','bank','due')),
  amount numeric(12,2) not null check (amount > 0),
  upi_ref text,
  receipt_no text not null unique,
  status text not null default 'active' check (status in ('active','reversed')),
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.payments enable row level security;

create index if not exists payments_invoice_idx on public.payments (invoice_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 4. returns - credit note CN-0001 (owner only)
-- ---------------------------------------------------------------------------
create table if not exists public.returns (
  id uuid primary key default gen_random_uuid(),
  credit_no text not null unique,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  reason text not null,
  refund_mode text not null check (refund_mode in ('cash','upi','card','bank','credit')),
  refund_amount numeric(12,2) not null default 0 check (refund_amount >= 0),
  status text not null default 'active' check (status in ('active','reversed')),
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.returns enable row level security;

create index if not exists returns_invoice_idx on public.returns (invoice_id);

-- ---------------------------------------------------------------------------
-- 5. return_lines - returned items
-- ---------------------------------------------------------------------------
create table if not exists public.return_lines (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.returns(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  qty int not null check (qty > 0),
  rate numeric(12,2) not null default 0 check (rate >= 0),
  created_at timestamptz not null default now()
);

alter table public.return_lines enable row level security;

create index if not exists return_lines_return_idx on public.return_lines (return_id);

-- ---------------------------------------------------------------------------
-- 6. invoice_profits - owner-only profit snapshot (staff RLS se chupa hua)
-- ---------------------------------------------------------------------------
create table if not exists public.invoice_profits (
  invoice_id uuid primary key references public.invoices(id) on delete cascade,
  buy_price_total numeric(12,2) not null default 0 check (buy_price_total >= 0),
  profit_total numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

alter table public.invoice_profits enable row level security;

-- ---------------------------------------------------------------------------
-- 7. Settings seeds - GST + staff limits
-- ---------------------------------------------------------------------------
insert into public.settings (key, value) values
  ('gst_enabled', 'false'),
  ('gst_in', ''),
  ('gst_rate', '18'),
  ('tax_inclusive', 'false'),
  ('staff_discount_limit', '0'),      -- 0 = koi limit nahi
  ('staff_rate_edit', 'false')        -- staff rate change allowed only if true
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 8. RLS policies
-- ---------------------------------------------------------------------------
-- invoices: staff+owner dekh sakte; insert/update/delete sirf definer functions se
drop policy if exists "invoices select staff" on public.invoices;
create policy "invoices select staff"
  on public.invoices for select
  to authenticated
  using (is_staff(auth.uid()));
drop policy if exists "invoices insert via definer" on public.invoices;
create policy "invoices insert via definer"
  on public.invoices for insert
  to authenticated
  with check (false);
drop policy if exists "invoices update owner" on public.invoices;
create policy "invoices update owner"
  on public.invoices for update
  to authenticated
  using (is_owner(auth.uid()))
  with check (is_owner(auth.uid()));

-- invoice_lines
drop policy if exists "invoice_lines select staff" on public.invoice_lines;
create policy "invoice_lines select staff"
  on public.invoice_lines for select
  to authenticated
  using (is_staff(auth.uid()));
drop policy if exists "invoice_lines insert via definer" on public.invoice_lines;
create policy "invoice_lines insert via definer"
  on public.invoice_lines for insert
  to authenticated
  with check (false);

-- payments
drop policy if exists "payments select staff" on public.payments;
create policy "payments select staff"
  on public.payments for select
  to authenticated
  using (is_staff(auth.uid()));
drop policy if exists "payments insert via definer" on public.payments;
create policy "payments insert via definer"
  on public.payments for insert
  to authenticated
  with check (false);
drop policy if exists "payments update owner" on public.payments;
create policy "payments update owner"
  on public.payments for update
  to authenticated
  using (is_owner(auth.uid()))
  with check (is_owner(auth.uid()));

-- returns
drop policy if exists "returns select staff" on public.returns;
create policy "returns select staff"
  on public.returns for select
  to authenticated
  using (is_staff(auth.uid()));
drop policy if exists "returns insert via definer" on public.returns;
create policy "returns insert via definer"
  on public.returns for insert
  to authenticated
  with check (false);

-- return_lines
drop policy if exists "return_lines select staff" on public.return_lines;
create policy "return_lines select staff"
  on public.return_lines for select
  to authenticated
  using (is_staff(auth.uid()));
drop policy if exists "return_lines insert via definer" on public.return_lines;
create policy "return_lines insert via definer"
  on public.return_lines for insert
  to authenticated
  with check (false);

-- invoice_profits - sirf owner
drop policy if exists "invoice_profits owner select" on public.invoice_profits;
create policy "invoice_profits owner select"
  on public.invoice_profits for select
  to authenticated
  using (is_owner(auth.uid()));
drop policy if exists "invoice_profits owner insert" on public.invoice_profits;
create policy "invoice_profits owner insert"
  on public.invoice_profits for insert
  to authenticated
  with check (is_owner(auth.uid()));

-- ---------------------------------------------------------------------------
-- 9. Series generators
-- ---------------------------------------------------------------------------
-- Financial year April-March: label '26-27'
create or replace function public.fy_label()
returns text
language sql
security definer
set search_path = public
as $$
  select to_char(
          case when extract(month from now() at time zone 'Asia/Kolkata') >= 4
               then date_trunc('year', now() at time zone 'Asia/Kolkata')
               else date_trunc('year', now() at time zone 'Asia/Kolkata') - interval '1 year'
          end, 'YY')
       || '-' || to_char(
          date_trunc('year', now() at time zone 'Asia/Kolkata') + interval '1 year', 'YY');
$$;

create or replace function public.next_invoice_no()
returns text
language plpgsql
security definer
set search_path = public
as $$
  declare
    v_fy text := public.fy_label();
    v_seq int;
  begin
    select coalesce(max(split_part(invoice_no, '/', 3)::int), 0) + 1
    into v_seq
    from public.invoices
    where split_part(invoice_no, '/', 2) = v_fy;
    return 'INV/' || v_fy || '/' || lpad(v_seq::text, 4, '0');
  end;
$$;

create or replace function public.next_receipt_no()
returns text
language plpgsql
security definer
set search_path = public
as $$
  declare
    v_seq int;
  begin
    select coalesce(max(split_part(receipt_no, '-', 2)::int), 0) + 1
    into v_seq
    from public.payments;
    return 'RC-' || lpad(v_seq::text, 4, '0');
  end;
$$;

create or replace function public.next_credit_no()
returns text
language plpgsql
security definer
set search_path = public
as $$
  declare
    v_seq int;
  begin
    select coalesce(max(split_part(credit_no, '-', 2)::int), 0) + 1
    into v_seq
    from public.returns;
    return 'CN-' || lpad(v_seq::text, 4, '0');
  end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Line validation helper - bill lines (item/labour/other)
--     Ek baar validate + totals compute (server-side, frontend totals trust nahi)
-- ---------------------------------------------------------------------------
-- staff rate/discount limits:
--   staff_rate_edit=false → staff item line rate = item sell_price hi
--   staff_discount_limit>0 → total discount (line+bill) limit se zyadah nahi
create or replace function public.validate_bill_lines(
  p_lines jsonb,
  p_type text
)
returns numeric  -- subtotal (line totals ka total)
language plpgsql
security definer
set search_path = public
as $$
  declare
    line jsonb;
    l_type text;
    l_item_id uuid;
    l_desc text;
    l_qty int;
    l_rate numeric(12,2);
    l_disc numeric(12,2);
    l_hsn text;
    l_warranty int;
    item_row public.items;
    v_subtotal numeric(12,2) := 0;
    v_disc_total numeric(12,2) := 0;
    v_line_no int := 0;
  begin
    if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
      raise exception 'Bill lines jsonb array honi chahiye';
    end if;
    if jsonb_array_length(p_lines) = 0 then
      raise exception 'Bill mein kam se kam ek line honi chahiye';
    end if;

    for line in select jsonb_array_elements(p_lines) loop
      v_line_no := v_line_no + 1;
      l_type := coalesce(line->>'line_type', '');
      l_desc := coalesce(line->>'description', '');
      l_qty := coalesce((line->>'qty')::int, 1);
      l_rate := coalesce((line->>'rate')::numeric, 0);
      l_disc := coalesce((line->>'discount')::numeric, 0);
      l_hsn := line->>'hsn_sac';
      l_warranty := coalesce((line->>'warranty_days')::int, 0);

      if l_type not in ('item','labour','other') then
        raise exception 'Line type galat hai (item/labour/other) - line %', v_line_no;
      end if;
      if l_qty <= 0 then
        raise exception 'Qty zero se kam nahi hona chahiye - line %', v_line_no;
      end if;
      if l_rate < 0 or l_disc < 0 or l_warranty < 0 then
        raise exception 'Qty/rate/discount negative nahi hona chahiye - line %', v_line_no;
      end if;

      if l_type = 'item' then
        l_item_id := line->>'item_id';
        if l_item_id is null then
          raise exception 'Item line mein item_id chahiye - line %', v_line_no;
        end if;
        select * into item_row from public.items where id = l_item_id;
        if item_row is null then
          raise exception 'Item nahi mila - line %', v_line_no;
        end if;
        if not item_row.active then
          raise exception 'Item inactive hai - line %', v_line_no;
        end if;
        -- staff rate check (owner ko apna rate dalne ka aukat hai)
        if not is_owner(auth.uid())
           and coalesce((select value from public.settings where key = 'staff_rate_edit'), 'false') <> 'true'
           and abs(l_rate - item_row.sell_price) > 0.01 then
          raise exception 'Staff item ka rate change nahi kar sakta - Settings mein staff_rate_edit on karein (line %)', v_line_no;
        end if;
      else
        l_item_id := null;
        if trim(l_desc) = '' then
          raise exception 'Labour/other line mein description chahiye - line %', v_line_no;
        end if;
        -- labour/other: qty default 1, amount = qty * rate
      end if;

      if l_disc > l_qty * l_rate then
        raise exception 'Line discount amount se zyadah nahi hona chahiye - line %', v_line_no;
      end if;

      v_subtotal := v_subtotal + round(l_qty * l_rate - l_disc, 2);
      v_disc_total := v_disc_total + l_disc;
    end loop;

    -- staff discount limit (bill-level discount agle function mein add hota hai)
    if not is_owner(auth.uid()) then
      if coalesce((select value from public.settings where key = 'staff_discount_limit'), '0')::numeric > 0
         and v_disc_total > (select value::numeric from public.settings where key = 'staff_discount_limit') then
        raise exception 'Discount limit se zyadah ho raha hai - owner se limit badhayen';
      end if;
    end if;

    return v_subtotal;
  end;
$$;

-- ---------------------------------------------------------------------------
-- 11. create_job_invoice - job ka bill (stock used_in_job, advance adjust)
--     Ek hi final bill per job. Short stock → exception (transaction rollback).
-- ---------------------------------------------------------------------------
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
as $$
  declare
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
    if not is_staff(auth.uid()) then
      raise exception 'Login karo';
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
    if not is_owner(auth.uid())
       and coalesce((select value from public.settings where key = 'staff_discount_limit'), '0')::numeric > 0
       and v_disc_total > (select value::numeric from public.settings where key = 'staff_discount_limit') then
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

-- ---------------------------------------------------------------------------
-- 12. create_counter_sale - accessories ka fast POS bill (stock sale, walk-in)
-- ---------------------------------------------------------------------------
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
as $$
  declare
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
    if not is_staff(auth.uid()) then
      raise exception 'Login karo';
    end if;

    if not is_owner(auth.uid())
       and coalesce((select value from public.settings where key = 'staff_discount_limit'), '0')::numeric > 0
       and v_disc_total > (select value::numeric from public.settings where key = 'staff_discount_limit') then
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

-- ---------------------------------------------------------------------------
-- 13. record_payment - payment mode (cash/upi/card/bank/due), partial allowed
-- ---------------------------------------------------------------------------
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
as $$
  declare
    v_pay public.payments;
    v_inv public.invoices;
  begin
    if not is_staff(auth.uid()) then
      raise exception 'Login karo';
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

-- ---------------------------------------------------------------------------
-- 14. create_return - item return (owner only), stock return_in, CN-0001
-- ---------------------------------------------------------------------------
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
as $$
  declare
    v_ret public.returns;
    line jsonb;
    l_item_id uuid;
    l_qty int;
    orig public.invoice_lines;
    v_refund numeric(12,2) := 0;
  begin
    if not is_owner(auth.uid()) then
      raise exception 'Return sirf owner hi kar sakta hai';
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

-- ---------------------------------------------------------------------------
-- 15. cancel_invoice - owner only, reason required; stock + payments reverse
--     Bill cancel hokar rehti hai (hard delete kabhi nahi)
-- ---------------------------------------------------------------------------
create or replace function public.cancel_invoice(
  p_invoice_id uuid,
  p_reason text
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
  declare
    v_inv public.invoices;
    l public.invoice_lines;
  begin
    if not is_owner(auth.uid()) then
      raise exception 'Bill cancel sirf owner hi kar sakta hai';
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

-- ---------------------------------------------------------------------------
-- 16. mark_job_delivered - bill-first rule; owner override with reason
-- ---------------------------------------------------------------------------
create or replace function public.mark_job_delivered(
  p_job_id uuid,
  p_reason text default ''
)
returns public.jobs
language plpgsql
security definer
set search_path = public
as $$
  declare
    v_job public.jobs;
    v_out public.jobs;
    v_billed boolean;
  begin
    select * into v_job from public.jobs where id = p_job_id;
    if v_job is null then
      raise exception 'Job nahi mila';
    end if;

    select exists (select 1 from public.invoices
                   where job_id = p_job_id and type = 'job' and status = 'final')
      into v_billed;

    if v_billed then
      -- bill ho chuki hai - staff bhi deliver kar sakta hai
      update public.jobs
         set status = 'delivered',
             delivered_at = coalesce(delivered_at, now()),
             closed_at = coalesce(closed_at, now()),
             updated_at = now()
       where id = p_job_id;
    else
      -- bill nahi bani - sirf owner reason de kar override kar sakta hai
      if not is_owner(auth.uid()) then
        raise exception 'Delivered hone ke liye job ka bill pehle banayein';
      end if;
      if trim(coalesce(p_reason, '')) = '' then
        raise exception 'Bill na hone par owner override ke liye reason likhein';
      end if;
      update public.jobs
         set status = 'delivered',
             delivered_at = coalesce(delivered_at, now()),
             closed_at = coalesce(closed_at, now()),
             updated_at = now()
       where id = p_job_id;
      insert into public.job_history (job_id, from_status, to_status, by_user, note)
      select p_job_id, 'received', 'delivered', auth.uid(), p_reason;
    end if;
    select * into v_out from public.jobs where id = p_job_id;
    return v_out;
  end;
$$;

-- ---------------------------------------------------------------------------
-- 17. get_dues - pending dues (oldest first)
-- ---------------------------------------------------------------------------
create or replace function public.get_dues()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
  declare
    v_out jsonb;
  begin
    select jsonb_agg(
           jsonb_build_object(
             'invoice_id', i.id,
             'invoice_no', i.invoice_no,
             'type', i.type,
             'customer_name', i.customer_name,
             'customer_mobile', i.customer_mobile,
             'billed_on', i.billed_on,
             'balance_due', i.balance_due,
             'days_pending', floor(extract(epoch from (now() - i.billed_on)) / 86400)::int
           )
           order by i.billed_on asc
         )
    into v_out
    from public.invoices i
    where i.status = 'final'
      and i.balance_due > 0
      and is_staff(auth.uid());
    return v_out;
  end;
$$;

-- ---------------------------------------------------------------------------
-- 18. get_day_close - ajj ki collection summary (IST din ke hisaab se)
-- ---------------------------------------------------------------------------
create or replace function public.get_day_close()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
  declare
    v_today date := (now() at time zone 'Asia/Kolkata')::date;
    v_out jsonb;
    v_sales numeric(12,2);
    v_sale_count int;
    v_cash numeric(12,2) := 0;
    v_upi numeric(12,2) := 0;
    v_card numeric(12,2) := 0;
    v_bank numeric(12,2) := 0;
    v_dues_created numeric(12,2) := 0;
    v_dues_created_count int := 0;
    v_dues_collected numeric(12,2) := 0;
    v_returns numeric(12,2) := 0;
    v_total_dues numeric(12,2) := 0;
    v_cash_expenses numeric(12,2) := 0;
  begin
    select coalesce(sum(total), 0), coalesce(count(*), 0)
      into v_sales, v_sale_count
      from public.invoices
      where status = 'final'
        and (billed_on at time zone 'Asia/Kolkata')::date = v_today;

    select coalesce(sum(amount) filter (where mode = 'cash'), 0),
           coalesce(sum(amount) filter (where mode = 'upi'), 0),
           coalesce(sum(amount) filter (where mode = 'card'), 0),
           coalesce(sum(amount) filter (where mode = 'bank'), 0)
      into v_cash, v_upi, v_card, v_bank
      from public.payments
      where status = 'active'
        and (created_at at time zone 'Asia/Kolkata')::date = v_today;

    -- ajj jo bills due banai gayi
    select coalesce(sum(balance_due), 0), coalesce(count(*), 0)
      into v_dues_created, v_dues_created_count
      from public.invoices
      where status = 'final' and billed_on::date = v_today and balance_due > 0;

    -- ajj wale payments jo dues wale invoices par hue
    select coalesce(sum(p.amount), 0)
      into v_dues_collected
      from public.payments p
      join public.invoices i on i.id = p.invoice_id
      where p.status = 'active'
        and p.created_at::date = v_today
        and i.status = 'final'
        and p.mode <> 'due';

    select coalesce(sum(refund_amount), 0)
      into v_returns
      from public.returns
      where status = 'active' and created_at::date = v_today;

    select coalesce(sum(balance_due), 0)
      into v_total_dues
      from public.invoices
      where status = 'final' and balance_due > 0;

    -- ajj ki cash expenses (cash total reduce karegi)
    select coalesce(sum(amount), 0)
      into v_cash_expenses
      from public.expenses
      where status = 'active' and mode = 'cash' and expense_date = v_today;

    v_out := jsonb_build_object(
      'today', v_today,
      'sales_total', v_sales,
      'sales_count', v_sale_count,
      'cash', v_cash,
      'upi', v_upi,
      'card', v_card,
      'bank', v_bank,
      'collection_total', v_cash + v_upi + v_card + v_bank,
      'cash_expenses', v_cash_expenses,
      'net_cash_in_hand', v_cash - v_cash_expenses,
      'dues_created', v_dues_created,
      'dues_created_count', v_dues_created_count,
      'dues_collected', v_dues_collected,
      'returns_total', v_returns,
      'total_dues', v_total_dues
    );
    return v_out;
  end;
$$;

-- ---------------------------------------------------------------------------
-- 19. dashboard_billing_stats - dashboard cards: ajj sales, collection, total dues
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_billing_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
  declare
    v_today date := (now() at time zone 'Asia/Kolkata')::date;
    v_sales numeric(12,2);
    v_collection numeric(12,2);
    v_dues numeric(12,2);
  begin
    select coalesce(sum(total), 0)
      into v_sales
      from public.invoices
      where status = 'final'
        and (billed_on at time zone 'Asia/Kolkata')::date = v_today;

    select coalesce(sum(amount), 0)
      into v_collection
      from public.payments
      where status = 'active'
        and (created_at at time zone 'Asia/Kolkata')::date = v_today;

    select coalesce(sum(balance_due), 0)
      into v_dues
      from public.invoices
      where status = 'final' and balance_due > 0;

    return jsonb_build_object(
      'today_sales', v_sales,
      'today_collection', v_collection,
      'total_dues', v_dues
    );
  end;
$$;

-- ---------------------------------------------------------------------------
-- 20. Execute rights
-- ---------------------------------------------------------------------------
revoke all on public.invoices from anon, public;
grant select on public.invoices to authenticated;
grant insert on public.invoices to authenticated;
grant update on public.invoices to authenticated;

revoke all on public.invoice_lines from anon, public;
grant select on public.invoice_lines to authenticated;
grant insert on public.invoice_lines to authenticated;

revoke all on public.payments from anon, public;
grant select on public.payments to authenticated;
grant insert on public.payments to authenticated;
grant update on public.payments to authenticated;

revoke all on public.returns from anon, public;
grant select on public.returns to authenticated;
grant insert on public.returns to authenticated;

revoke all on public.return_lines from anon, public;
grant select on public.return_lines to authenticated;
grant insert on public.return_lines to authenticated;

revoke all on public.invoice_profits from anon, public;
grant select on public.invoice_profits to authenticated;
grant insert on public.invoice_profits to authenticated;

revoke execute on function public.fy_label() from anon, public;
grant execute on function public.fy_label() to authenticated;
revoke execute on function public.next_invoice_no() from anon, public;
grant execute on function public.next_invoice_no() to authenticated;
revoke execute on function public.next_receipt_no() from anon, public;
grant execute on function public.next_receipt_no() to authenticated;
revoke execute on function public.next_credit_no() from anon, public;
grant execute on function public.next_credit_no() to authenticated;
revoke execute on function public.validate_bill_lines(jsonb, text) from anon, public;
grant execute on function public.validate_bill_lines(jsonb, text) to authenticated;
revoke execute on function public.create_job_invoice(uuid, jsonb, numeric, numeric, boolean) from anon, public;
grant execute on function public.create_job_invoice(uuid, jsonb, numeric, numeric, boolean) to authenticated;
revoke execute on function public.create_counter_sale(jsonb, text, text, numeric, numeric, boolean) from anon, public;
grant execute on function public.create_counter_sale(jsonb, text, text, numeric, numeric, boolean) to authenticated;
revoke execute on function public.record_payment(uuid, text, numeric, text) from anon, public;
grant execute on function public.record_payment(uuid, text, numeric, text) to authenticated;
revoke execute on function public.create_return(uuid, jsonb, text, text) from anon, public;
grant execute on function public.create_return(uuid, jsonb, text, text) to authenticated;
revoke execute on function public.cancel_invoice(uuid, text) from anon, public;
grant execute on function public.cancel_invoice(uuid, text) to authenticated;
revoke execute on function public.mark_job_delivered(uuid, text) from anon, public;
grant execute on function public.mark_job_delivered(uuid, text) to authenticated;
revoke execute on function public.get_dues() from anon, public;
grant execute on function public.get_dues() to authenticated;
revoke execute on function public.get_day_close() from anon, public;
grant execute on function public.get_day_close() to authenticated;
revoke execute on function public.dashboard_billing_stats() from anon, public;
grant execute on function public.dashboard_billing_stats() to authenticated;

-- ---------------------------------------------------------------------------
-- 21. Audit triggers - billing tables par
-- ---------------------------------------------------------------------------
drop trigger if exists invoices_audit_insert on public.invoices;
create trigger invoices_audit_insert after insert on public.invoices for each row execute function public.log_audit();
drop trigger if exists invoices_audit_update on public.invoices;
create trigger invoices_audit_update after update on public.invoices for each row execute function public.log_audit();

drop trigger if exists invoice_lines_audit_insert on public.invoice_lines;
create trigger invoice_lines_audit_insert after insert on public.invoice_lines for each row execute function public.log_audit();

drop trigger if exists payments_audit_insert on public.payments;
create trigger payments_audit_insert after insert on public.payments for each row execute function public.log_audit();
drop trigger if exists payments_audit_update on public.payments;
create trigger payments_audit_update after update on public.payments for each row execute function public.log_audit();

drop trigger if exists returns_audit_insert on public.returns;
create trigger returns_audit_insert after insert on public.returns for each row execute function public.log_audit();

drop trigger if exists return_lines_audit_insert on public.return_lines;
create trigger return_lines_audit_insert after insert on public.return_lines for each row execute function public.log_audit();

drop trigger if exists invoice_profits_audit_insert on public.invoice_profits;
create trigger invoice_profits_audit_insert after insert on public.invoice_profits for each row execute function public.log_audit();
