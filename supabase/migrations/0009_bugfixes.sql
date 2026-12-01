-- 0009_bugfixes.sql — Phase 6 live bug fixes
-- 1. luhn_valid — doubling parity fix (valid IMEIs rejected)
-- 2. v_tax_mode — Python-style "and/or" boolean expression → CASE WHEN
--    (invalid input syntax for type boolean: "inclusive")

-- ---------------------------------------------------------------------------
-- 1. luhn_valid — fix doubling parity
-- Pehla version: reverse string + 1-based loop, doubling when i % 2 = 1
-- (Pehla digit — rightmost — double ho raha tha, galat hai).
-- Luhn: rightmost digit SECOND se double hoga — i % 2 = 0 (1-based, reversed).
-- ---------------------------------------------------------------------------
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
    if i % 2 = 0 then
      d := d * 2;
      if d > 9 then d := d - 9; end if;
    end if;
    sum := sum + d;
  end loop;
  return sum % 10 = 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. v_tax_mode fix — "coalesce(...) = 'true' and 'inclusive' or 'exclusive'"
--    PostgreSQL mein yeh boolean expression evaluate hota hai → boolean
--    ka string "inclusive"/"exclusive" numeric/text cast mein fail karta hai.
--    Replacement: CASE WHEN (... = 'true') THEN 'inclusive' ELSE 'exclusive' END
-- ---------------------------------------------------------------------------

-- create_job_invoice (0005_billing.sql ~line 471)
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

    -- GST settings — FIXED: CASE WHEN
    v_gst_rate := coalesce((select value::numeric from public.settings where key = 'gst_rate'), 18);
    v_tax_mode := case when coalesce((select value from public.settings where key = 'tax_inclusive'), 'false') = 'true'
                      then 'inclusive' else 'exclusive' end;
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

-- create_counter_sale (0005_billing.sql ~line 602)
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

    -- GST settings — FIXED: CASE WHEN
    v_gst_rate := coalesce((select value::numeric from public.settings where key = 'gst_rate'), 18);
    v_tax_mode := case when coalesce((select value from public.settings where key = 'tax_inclusive'), 'false') = 'true'
                      then 'inclusive' else 'exclusive' end;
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
-- 3. get_day_close — ek clear cash formula
-- opening + cash sales + cash collections - cash expenses - cash refunds
-- cash sales = sale bills ka cash payment; cash collections = job bills ka cash payment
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
    v_cash_sales numeric(12,2) := 0;      -- sale invoices ka cash
    v_cash_collections numeric(12,2) := 0; -- job invoices ka cash
    v_cash_refunds numeric(12,2) := 0;     -- cash refunds (returns)
    v_opening numeric(12,2) := 0;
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

    -- cash split: sale bills (counter sales) vs job bills (collections)
    select coalesce(sum(p.amount), 0), coalesce(sum(p.amount), 0)
      into v_cash_sales, v_cash_collections
      from public.payments p
      join public.invoices i on i.id = p.invoice_id
      where p.status = 'active'
        and p.mode = 'cash'
        and (p.created_at at time zone 'Asia/Kolkata')::date = v_today
        and i.status = 'final';

    -- split by invoice type
    select coalesce(sum(p.amount), 0)
      into v_cash_sales
      from public.payments p
      join public.invoices i on i.id = p.invoice_id
      where p.status = 'active' and p.mode = 'cash'
        and (p.created_at at time zone 'Asia/Kolkata')::date = v_today
        and i.status = 'final' and i.type = 'sale';

    select coalesce(sum(p.amount), 0)
      into v_cash_collections
      from public.payments p
      join public.invoices i on i.id = p.invoice_id
      where p.status = 'active' and p.mode = 'cash'
        and (p.created_at at time zone 'Asia/Kolkata')::date = v_today
        and i.status = 'final' and i.type = 'job';

    select coalesce(sum(balance_due), 0), coalesce(count(*), 0)
      into v_dues_created, v_dues_created_count
      from public.invoices
      where status = 'final' and billed_on::date = v_today and balance_due > 0;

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

    -- cash refunds — cash mode returns reduce cash
    select coalesce(sum(r.refund_amount), 0)
      into v_cash_refunds
      from public.returns r
      where r.status = 'active' and r.created_at::date = v_today
        and r.refund_mode = 'cash';

    select coalesce(sum(balance_due), 0)
      into v_total_dues
      from public.invoices
      where status = 'final' and balance_due > 0;

    -- cash expenses (cash total reduce karegi)
    select coalesce(sum(amount), 0)
      into v_cash_expenses
      from public.expenses
      where status = 'active' and mode = 'cash' and expense_date = v_today;

    -- opening cash — settings se (no row to default 0)
    v_opening := coalesce((select value::numeric from public.settings where key = 'day_opening_cash'), 0);

    -- CLEAR FORMULA: opening + cash sales + cash collections - cash expenses - cash refunds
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
      'opening_cash', v_opening,
      'cash_sales', v_cash_sales,
      'cash_collections', v_cash_collections,
      'cash_refunds', v_cash_refunds,
      'net_cash_in_hand', v_opening + v_cash_sales + v_cash_collections - v_cash_expenses - v_cash_refunds,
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
-- 4. Job advance & balance — unbilled jobs ka advance/due dikhaye
-- customer detail aur /dues mein "job balance" ke roop mein
-- ---------------------------------------------------------------------------

-- get_customer_detail — job_advance + job_pending add
create or replace function public.get_customer_detail(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_out jsonb;
  v_due numeric := 0;
  v_spent numeric := 0;
  v_job_advance numeric := 0;   -- unbilled jobs ka advance
  v_job_pending numeric := 0;   -- unbilled jobs ka pending (estimate - advance)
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

  -- unbilled jobs ka advance + pending
  select coalesce(sum(coalesce(j.advance, 0)), 0),
         coalesce(sum(greatest(coalesce(j.estimate, 0) - coalesce(j.advance, 0), 0)), 0)
  into v_job_advance, v_job_pending
  from public.jobs j
  where j.customer_id = p_id
    and not exists (
      select 1 from public.invoices i
      where i.job_id = j.id and i.type = 'job' and i.status = 'final'
    );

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
    'job_advance', v_job_advance,
    'job_pending', v_job_pending,
    'devices', (select coalesce(jsonb_agg(distinct jsonb_build_object(                    'brand', coalesce(j.brand,''),                    'model', coalesce(j.model,''),                    'imei1', coalesce(j.imei1,''),                    'imei2', coalesce(j.imei2,''))), '[]'::jsonb)
                from public.jobs j where j.customer_id = p_id                and (j.brand is not null or j.model is not null or j.imei1 is not null or j.imei2 is not null))
  ) into v_out;

  return v_out;
end;
$$;

-- get_dues — job balance entries add (unbilled jobs ka pending)
create or replace function public.get_dues()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
  declare
    v_out jsonb;
    v_inv jsonb;
    v_jobs jsonb;
  begin
    -- billed invoices ka due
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
    into v_inv
    from public.invoices i
    where i.status = 'final'
      and i.balance_due > 0
      and is_staff(auth.uid());

    -- unbilled jobs ka pending — job balance
    select jsonb_agg(
           jsonb_build_object(
             'invoice_id', j.id,
             'invoice_no', 'Job balance ' || j.job_no,
             'type', 'job',
             'customer_name', j.customer_name,
             'customer_mobile', j.customer_mobile,
             'billed_on', j.created_at,
             'balance_due', greatest(coalesce(j.estimate, 0) - coalesce(j.advance, 0), 0),
             'days_pending', floor(extract(epoch from (now() - j.created_at)) / 86400)::int
           )
           order by j.created_at asc
         )
    into v_jobs
    from public.jobs j
    where is_staff(auth.uid())
      and not exists (
        select 1 from public.invoices i
        where i.job_id = j.id and i.type = 'job' and i.status = 'final'
      )
      and greatest(coalesce(j.estimate, 0) - coalesce(j.advance, 0), 0) > 0;

    v_out := coalesce(v_inv, '[]'::jsonb) || coalesce(v_jobs, '[]'::jsonb);
    return v_out;
  end;
$$;

-- Verify Luhn fix with synthetic numeric fixtures (not customer device IDs).
-- 111111111111119 aur 123456789012347 valid honi chahiye
do $$
begin
  if not public.luhn_valid('111111111111119') then
    raise exception 'luhn_valid fix verify FAIL — 111111111111119 reject kar raha hai';
  end if;
  if not public.luhn_valid('123456789012347') then
    raise exception 'luhn_valid fix verify FAIL — 123456789012347 reject kar raha hai';
  end if;
end;
$$;
