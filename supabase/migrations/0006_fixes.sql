-- =====================================================================
-- 0006_fixes.sql — Phase 4 bug fixes
-- Safe to re-run. Fixes:
--   1. create_purchase: "foreach item_row in array p_items::jsonb[]"
--      invalid cast (jsonb -> jsonb[]) → jsonb_array_elements()
-- =====================================================================

-- ---------------------------------------------------------------------------
-- 1. create_purchase — p_items jsonb ke elements jsonb_array_elements se loop
-- ---------------------------------------------------------------------------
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
as $$
declare
  pur public.purchases;
  total numeric := 0;
  line_total numeric;
  item_row jsonb;
  item_id uuid;
  qty int;
  v_buy_price numeric;
  v_sell_price_updated numeric;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi purchase bana sakta hai';
  end if;

  -- items calculate + validate
  for item_row in select * from jsonb_array_elements(p_items) loop
    qty := (item_row ->> 'qty')::int;
    if qty is null or qty <= 0 then
      raise exception 'Qty > 0 hona chahiye';
    end if;
    v_buy_price := coalesce((item_row ->> 'buy_price')::numeric, 0);
    line_total := v_buy_price * qty;
    total := total + line_total;
  end loop;

  total := total + coalesce(p_extra_charges, 0) - coalesce(p_discount, 0);
  if total < 0 then
    raise exception 'Total negative nahi ho sakta';
  end if;

  insert into public.purchases (
    purchase_no, supplier_id, bill_no, purchased_on,
    extra_charges, discount, total, paid_amount, bill_photo_path, created_by
  )
  values (
    public.next_purchase_no(), p_supplier_id, p_bill_no, p_purchased_on,
    coalesce(p_extra_charges, 0), coalesce(p_discount, 0), total,
    coalesce(p_paid_amount, 0), p_bill_photo_path, auth.uid()
  )
  returning * into pur;

  -- purchase items + stock movements (stock up) ek transaction mein
  for item_row in select * from jsonb_array_elements(p_items) loop
    item_id := (item_row ->> 'item_id')::uuid;
    qty := (item_row ->> 'qty')::int;
    v_buy_price := coalesce((item_row ->> 'buy_price')::numeric, 0);
    v_sell_price_updated := (item_row ->> 'sell_price_updated')::numeric;

    insert into public.purchase_items (purchase_id, item_id, qty, buy_price, sell_price_updated)
    values (pur.id, item_id, qty, v_buy_price, v_sell_price_updated);

    perform public.apply_stock_movement(
      item_id, qty, 'purchase', 'purchase', pur.id, v_buy_price,
      'Purchase ' || pur.purchase_no
    );

    -- optional: item ki buy/sell price update
    if v_sell_price_updated is not null then
      update public.items
        set buy_price = v_buy_price,
            sell_price = v_sell_price_updated,
            updated_at = now()
      where id = item_id;
    else
      update public.items
        set buy_price = v_buy_price,
            updated_at = now()
      where id = item_id;
    end if;
  end loop;

    return pur;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. create_job_with_customer — job + customer ek transaction mein
--    Customer find by mobile → agar nahi toh insert; phir job insert.
--    JobNew screen is function ko call karta hai.
-- ---------------------------------------------------------------------------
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
    if not is_staff(auth.uid()) then
      raise exception 'Login karo';
    end if;

    v_mobile := btrim(p_customer_mobile);
    if v_mobile = '' then
      raise exception 'Customer mobile dalein';
    end if;
    if not (v_mobile similar to '[0-9]{10}') then
      raise exception 'Mobile number 10 digit hona chahiye';
    end if;
    if trim(p_customer_name) = '' then
      raise exception 'Customer name dalein';
    end if;

    -- customer find by mobile → agar nahi toh insert
    select * into v_customer from public.customers where mobile = v_mobile;
    if v_customer is null then
      insert into public.customers (name, mobile, address, created_by)
      values (trim(p_customer_name), v_mobile, p_customer_address, auth.uid())
      returning * into v_customer;
    else
      -- existing customer — name update kar sakte hain agar fill kiya hai
      if trim(p_customer_name) <> v_customer.name then
        update public.customers
           set name = trim(p_customer_name),
               updated_at = now()
         where id = v_customer.id;
        select * into v_customer from public.customers where id = v_customer.id;
      end if;
    end if;

    insert into public.jobs (
      job_no, customer_id, customer_name, customer_mobile,
      brand, model, colour, imei1, imei2, problems, device_condition,
      accessories, estimate, advance, expected_delivery, technician,
      internal_note, warranty_days, created_by
    ) values (
      public.next_job_no(), v_customer.id, trim(p_customer_name), v_mobile,
      p_brand, p_model, p_colour, p_imei1, p_imei2, p_problems, p_device_condition,
      p_accessories, coalesce(p_estimate, 0), coalesce(p_advance, 0), p_expected_delivery,
      p_technician, p_internal_note, coalesce(p_warranty_days, 30), auth.uid()
    )
    returning * into v_job;

    return v_job;
  end;
$$;

grant execute on function public.create_job_with_customer(text, text, text, text, text, text, text, text, text, jsonb, jsonb, numeric, numeric, timestamptz, text, text, int) to authenticated;
