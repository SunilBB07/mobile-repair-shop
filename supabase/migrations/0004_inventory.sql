-- ============================================================================
-- 0004_inventory.sql — Inventory, Purchases aur Suppliers (Phase 3)
-- ----------------------------------------------------------------------------
-- Spare parts / accessories ka stock, purchase entries, suppliers.
-- Stock ledger (stock_movements) — stock_qty kabhi direct UPDATE nahi,
-- sirf apply_stock_movement() security definer function se (transaction mein).
-- Idempotent — safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. items — spare parts / accessories / tools
-- ---------------------------------------------------------------------------
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  item_code text not null unique,
  name text not null,
  type text not null default 'Spare part'
    check (type in ('Spare part','Accessory','Tool','Other')),
  category text,
  brand text,
  compatible_models text[] not null default '{}',
  quality text not null default 'Copy'
    check (quality in ('Original','OG','Copy','A-grade')),
  colour text,
  barcode text,
  rack text,
  buy_price numeric(12,2) not null default 0 check (buy_price >= 0),
  sell_price numeric(12,2) not null default 0 check (sell_price >= 0),
  mrp numeric(12,2) not null default 0 check (mrp >= 0),
  stock_qty int not null default 0 check (stock_qty >= 0),
  unit text not null default 'pcs',
  low_stock_level int not null default 5 check (low_stock_level >= 0),
  photo_path text,
  active boolean not null default true,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.items enable row level security;

-- search indexes
create index if not exists items_name_idx on public.items (name);
create index if not exists items_barcode_idx on public.items (barcode);
create index if not exists items_category_idx on public.items (category);
create index if not exists items_low_stock_idx on public.items (stock_qty, low_stock_level);

-- RLS: items direct select sirf owner — staff sirf list_items_staff RPC se (buy_price nahi dekhta)
drop policy if exists "items select for staff" on public.items;
drop policy if exists "items select owner" on public.items;
create policy "items select owner"
  on public.items for select
  to authenticated
  using (is_owner(auth.uid()));

-- insert/update/delete sirf security definer functions se
drop policy if exists "items insert via definer" on public.items;
create policy "items insert via definer"
  on public.items for insert
  to authenticated
  with check (false);
drop policy if exists "items update via definer" on public.items;
create policy "items update via definer"
  on public.items for update
  to authenticated
  using (false)
  with check (false);
drop policy if exists "items delete owner" on public.items;
create policy "items delete owner"
  on public.items for delete
  to authenticated
  using (is_owner(auth.uid()));

-- ---------------------------------------------------------------------------
-- 2. stock_movements — stock ledger (har stock change ka record)
-- ---------------------------------------------------------------------------
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(id) on delete cascade,
  qty_change int not null,
  movement_type text not null
    check (movement_type in ('opening','purchase','sale','used_in_job','return_in','return_to_supplier','adjustment','damaged')),
  ref_type text,
  ref_id uuid,
  cost_price numeric(12,2) not null default 0 check (cost_price >= 0),
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.stock_movements enable row level security;

create index if not exists stock_movements_item_idx on public.stock_movements (item_id, created_at desc);

-- staff + owner dekh sakte hain
drop policy if exists "stock_movements select for staff" on public.stock_movements;
create policy "stock_movements select for staff"
  on public.stock_movements for select
  to authenticated
  using (is_staff(auth.uid()));

-- insert sirf security definer se
drop policy if exists "stock_movements insert via definer" on public.stock_movements;
create policy "stock_movements insert via definer"
  on public.stock_movements for insert
  to authenticated
  with check (false);

-- ---------------------------------------------------------------------------
-- 3. suppliers
-- ---------------------------------------------------------------------------
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  shop_name text,
  mobile text not null,
  whatsapp text,
  city text,
  gstin text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.suppliers enable row level security;

create index if not exists suppliers_name_idx on public.suppliers (name);

drop policy if exists "suppliers select staff" on public.suppliers;
create policy "suppliers select staff"
  on public.suppliers for select
  to authenticated
  using (is_staff(auth.uid()));
drop policy if exists "suppliers insert via definer" on public.suppliers;
create policy "suppliers insert via definer"
  on public.suppliers for insert
  to authenticated
  with check (false);
drop policy if exists "suppliers update owner" on public.suppliers;
create policy "suppliers update owner"
  on public.suppliers for update
  to authenticated
  using (is_owner(auth.uid()))
  with check (is_owner(auth.uid()));
drop policy if exists "suppliers delete owner" on public.suppliers;
create policy "suppliers delete owner"
  on public.suppliers for delete
  to authenticated
  using (is_owner(auth.uid()));

-- ---------------------------------------------------------------------------
-- 4. purchases + purchase_items
-- ---------------------------------------------------------------------------
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  purchase_no text not null unique,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  bill_no text,
  purchased_on date not null default now()::date,
  extra_charges numeric(12,2) not null default 0 check (extra_charges >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0),
  bill_photo_path text,
  status text not null default 'open'
    check (status in ('open','cancelled')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.purchases enable row level security;

create index if not exists purchases_supplier_idx on public.purchases (supplier_id, purchased_on desc);

-- purchases: sirf owner dekh sake (staff costs nahi dekhna)
drop policy if exists "purchases owner select" on public.purchases;
create policy "purchases owner select"
  on public.purchases for select
  to authenticated
  using (is_owner(auth.uid()));
drop policy if exists "purchases owner insert" on public.purchases;
create policy "purchases owner insert"
  on public.purchases for insert
  to authenticated
  with check (false);
drop policy if exists "purchases owner update" on public.purchases;
create policy "purchases owner update"
  on public.purchases for update
  to authenticated
  using (is_owner(auth.uid()))
  with check (is_owner(auth.uid()));
drop policy if exists "purchases owner delete" on public.purchases;
create policy "purchases owner delete"
  on public.purchases for delete
  to authenticated
  using (is_owner(auth.uid()));

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  qty int not null check (qty > 0),
  buy_price numeric(12,2) not null default 0 check (buy_price >= 0),
  sell_price_updated numeric(12,2)
);

alter table public.purchase_items enable row level security;

drop policy if exists "purchase_items owner select" on public.purchase_items;
create policy "purchase_items owner select"
  on public.purchase_items for select
  to authenticated
  using (is_owner(auth.uid()));
drop policy if exists "purchase_items owner insert" on public.purchase_items;
create policy "purchase_items owner insert"
  on public.purchase_items for insert
  to authenticated
  with check (false);

-- ---------------------------------------------------------------------------
-- 5. supplier_payments
-- ---------------------------------------------------------------------------
create table if not exists public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  mode text not null default 'Cash'
    check (mode in ('Cash','UPI','Bank')),
  paid_on date not null default now()::date,
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.supplier_payments enable row level security;

create index if not exists supplier_payments_supplier_idx on public.supplier_payments (supplier_id, paid_on desc);

-- payments sirf owner dekh sakta hai (dues sensitive)
drop policy if exists "supplier_payments owner select" on public.supplier_payments;
create policy "supplier_payments owner select"
  on public.supplier_payments for select
  to authenticated
  using (is_owner(auth.uid()));
drop policy if exists "supplier_payments owner insert" on public.supplier_payments;
create policy "supplier_payments owner insert"
  on public.supplier_payments for insert
  to authenticated
  with check (false);

-- ---------------------------------------------------------------------------
-- 6. Settings seeds — category list + stock settings
-- ---------------------------------------------------------------------------
insert into public.settings (key, value) values
  ('item_categories', 'Display/Combo,Battery,Charging port/board,Back panel,Camera,Speaker/Mic,Flex,IC,Tempered glass,Cover,Charger,Cable,Earphones/Buds,Power bank,Other'),
  ('allow_negative_stock', 'false'),
  ('allow_staff_opening_stock', 'false')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 7. Auto number sequences + functions
-- ---------------------------------------------------------------------------
create sequence if not exists public.items_item_no_seq start 1;
create sequence if not exists public.purchases_purchase_no_seq start 1;

create or replace function public.next_item_no()
returns text
language sql
security definer
set search_path = public
as $$
  select 'P-' || lpad((nextval('public.items_item_no_seq')::int)::text, 4, '0');
$$;

create or replace function public.next_purchase_no()
returns text
language sql
security definer
set search_path = public
as $$
  select 'PU-' || lpad((nextval('public.purchases_purchase_no_seq')::int)::text, 4, '0');
$$;

-- ---------------------------------------------------------------------------
-- 8. apply_stock_movement — STOCK KA EKHI RASTAN
--    stock_qty update + stock_movements insert, ek transaction mein.
--    Negative stock sirf allow_negative_stock=true hone par.
-- ---------------------------------------------------------------------------
create or replace function public.apply_stock_movement(
  p_item_id uuid,
  p_qty_change int,
  p_movement_type text,
  p_ref_type text default null,
  p_ref_id uuid default null,
  p_cost_price numeric default 0,
  p_note text default ''
)
returns public.stock_movements
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.stock_movements;
  new_qty int;
begin
  if p_qty_change = 0 then
    raise exception 'Qty change 0 nahi hona chahiye';
  end if;
  if p_movement_type not in ('opening','purchase','sale','used_in_job','return_in','return_to_supplier','adjustment','damaged') then
    raise exception 'Movement type galat hai';
  end if;

  select stock_qty into new_qty from public.items where id = p_item_id;
  if new_qty is null then
    raise exception 'Item nahi mila';
  end if;

  new_qty := new_qty + p_qty_change;

  -- negative stock allowed sirf owner setting se
  if new_qty < 0 then
    if coalesce((select value from public.settings where key = 'allow_negative_stock'), 'false') != 'true' then
      raise exception 'Stock zero se kam nahi ho sakta — Settings mein allow_negative_stock on karein';
    end if;
  end if;

  update public.items
    set stock_qty = new_qty,
        updated_at = now()
  where id = p_item_id;

  insert into public.stock_movements (item_id, qty_change, movement_type, ref_type, ref_id, cost_price, note, created_by)
  values (p_item_id, p_qty_change, p_movement_type, p_ref_type, p_ref_id, coalesce(p_cost_price, 0), p_note, auth.uid())
  returning * into m;

  return m;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Item CRUD (security definer)
-- ---------------------------------------------------------------------------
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
as $$
declare
  i public.items;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi naya item bana sakta hai';
  end if;
  insert into public.items (
    item_code, name, type, category, brand, compatible_models, quality,
    colour, barcode, rack, buy_price, sell_price, mrp, stock_qty,
    unit, low_stock_level, photo_path, notes, created_by
  )
  values (
    public.next_item_no(), p_name, p_type, p_category, p_brand,
    coalesce(p_compatible_models, '{}'), p_quality, p_colour, p_barcode,
    p_rack, coalesce(p_buy_price, 0), coalesce(p_sell_price, 0), coalesce(p_mrp, 0),
    0, coalesce(p_unit, 'pcs'), coalesce(p_low_stock_level, 5),
    p_photo_path, p_notes, auth.uid()
  )
  returning * into i;
  return i;
end;
$$;

-- Owner: full item + cost fields
create or replace function public.get_item(p_item_id uuid)
returns public.items
language sql
security definer
set search_path = public
as $$
  select i.* from public.items i where i.id = p_item_id and is_owner(auth.uid());
$$;

-- Staff: safe fields — buy_price chhupa (sell price dikhega)
create or replace function public.get_item_staff(p_item_id uuid)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', i.id, 'item_code', i.item_code, 'name', i.name, 'type', i.type,
    'category', i.category, 'brand', i.brand, 'compatible_models', i.compatible_models,
    'quality', i.quality, 'colour', i.colour, 'barcode', i.barcode, 'rack', i.rack,
    'sell_price', i.sell_price, 'mrp', i.mrp, 'stock_qty', i.stock_qty,
    'unit', i.unit, 'low_stock_level', i.low_stock_level, 'photo_path', i.photo_path,
    'active', i.active, 'notes', i.notes, 'updated_at', i.updated_at
  )
  from public.items i
  where i.id = p_item_id and is_staff(auth.uid());
$$;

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
as $$
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi item update kar sakta hai';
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

-- Owner-only cost fields update (buy_price etc.)
create or replace function public.update_item_costs(
  p_item_id uuid, p_buy_price numeric, p_sell_price numeric, p_mrp numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi price update kar sakta hai';
  end if;
  update public.items i
    set buy_price = coalesce(p_buy_price, i.buy_price),
        sell_price = coalesce(p_sell_price, i.sell_price),
        mrp = coalesce(p_mrp, i.mrp),
        updated_at = now()
  where i.id = p_item_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Item list — owner (cost fields) aur staff (no cost)
-- ---------------------------------------------------------------------------
create or replace function public.list_items(
  p_q text, p_category text, p_quality text,
  p_low_only boolean, p_out_only boolean,
  p_page int, p_limit int
)
returns table (
  id uuid, item_code text, name text, type text, category text, brand text,
  compatible_models text[], quality text, colour text, barcode text, rack text,
  buy_price numeric, sell_price numeric, mrp numeric, stock_qty int,
  unit text, low_stock_level int, photo_path text, active boolean, notes text,
  updated_at timestamptz, total_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  skip int := greatest((coalesce(p_page, 1) - 1) * coalesce(p_limit, 20), 0);
begin
  return query
  select i.id, i.item_code, i.name, i.type, i.category, i.brand,
         i.compatible_models, i.quality, i.colour, i.barcode, i.rack,
         i.buy_price, i.sell_price, i.mrp, i.stock_qty,
         i.unit, i.low_stock_level, i.photo_path, i.active, i.notes,
         i.updated_at,
         (select count(*) from public.items x
          where x.active
            and (
              (coalesce(p_q, '') = '' or x.name ilike '%' || p_q || '%'
               or exists (select 1 from unnest(x.compatible_models) m
                          where m ilike '%' || p_q || '%')
               or coalesce(x.barcode, '') ilike '%' || p_q || '%')
              and (coalesce(p_category, '') = '' or x.category = p_category)
              and (coalesce(p_quality, '') = '' or x.quality = p_quality)
              and (not p_low_only or x.stock_qty <= x.low_stock_level)
              and (not p_out_only or x.stock_qty = 0)
            )
         ) as total_count
  from public.items i
  where i.active
    and (
      (coalesce(p_q, '') = '' or i.name ilike '%' || p_q || '%'
       or exists (select 1 from unnest(i.compatible_models) m
                  where m ilike '%' || p_q || '%')
       or coalesce(i.barcode, '') ilike '%' || p_q || '%')
      and (coalesce(p_category, '') = '' or i.category = p_category)
      and (coalesce(p_quality, '') = '' or i.quality = p_quality)
      and (not p_low_only or i.stock_qty <= i.low_stock_level)
      and (not p_out_only or i.stock_qty = 0)
    )
  order by i.name
  limit coalesce(p_limit, 20) offset skip;
end;
$$;

-- Staff list — buy_price nahi (sirf sell price)
create or replace function public.list_items_staff(
  p_q text, p_category text, p_quality text,
  p_low_only boolean, p_out_only boolean,
  p_page int, p_limit int
)
returns table (
  id uuid, item_code text, name text, type text, category text, brand text,
  compatible_models text[], quality text, colour text, barcode text, rack text,
  sell_price numeric, mrp numeric, stock_qty int,
  unit text, low_stock_level int, photo_path text, active boolean, notes text,
  updated_at timestamptz, total_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  skip int := greatest((coalesce(p_page, 1) - 1) * coalesce(p_limit, 20), 0);
begin
  return query
  select i.id, i.item_code, i.name, i.type, i.category, i.brand,
         i.compatible_models, i.quality, i.colour, i.barcode, i.rack,
         i.sell_price, i.mrp, i.stock_qty,
         i.unit, i.low_stock_level, i.photo_path, i.active, i.notes,
         i.updated_at,
         (select count(*) from public.items x
          where x.active
            and (
              (coalesce(p_q, '') = '' or x.name ilike '%' || p_q || '%'
               or exists (select 1 from unnest(x.compatible_models) m
                          where m ilike '%' || p_q || '%')
               or coalesce(x.barcode, '') ilike '%' || p_q || '%')
              and (coalesce(p_category, '') = '' or x.category = p_category)
              and (coalesce(p_quality, '') = '' or x.quality = p_quality)
              and (not p_low_only or x.stock_qty <= x.low_stock_level)
              and (not p_out_only or x.stock_qty = 0)
            )
         ) as total_count
  from public.items i
  where i.active
    and is_staff(auth.uid())
    and (
      (coalesce(p_q, '') = '' or i.name ilike '%' || p_q || '%'
       or exists (select 1 from unnest(i.compatible_models) m
                  where m ilike '%' || p_q || '%')
       or coalesce(i.barcode, '') ilike '%' || p_q || '%')
      and (coalesce(p_category, '') = '' or i.category = p_category)
      and (coalesce(p_quality, '') = '' or i.quality = p_quality)
      and (not p_low_only or i.stock_qty <= i.low_stock_level)
      and (not p_out_only or i.stock_qty = 0)
    )
  order by i.name
  limit coalesce(p_limit, 20) offset skip;
end;
$$;

-- ---------------------------------------------------------------------------
-- 11. Movement history
-- ---------------------------------------------------------------------------
create or replace function public.item_movements(p_item_id uuid, p_page int, p_limit int)
returns table (
  id uuid, qty_change int, movement_type text, ref_type text, ref_id uuid,
  cost_price numeric, note text, created_by uuid, created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  skip int := greatest((coalesce(p_page, 1) - 1) * coalesce(p_limit, 20), 0);
begin
  return query
  select m.id, m.qty_change, m.movement_type, m.ref_type, m.ref_id,
         m.cost_price, m.note, m.created_by, m.created_at
  from public.stock_movements m
  where m.item_id = p_item_id
    and is_staff(auth.uid())
  order by m.created_at desc
  limit coalesce(p_limit, 20) offset skip;
end;
$$;

-- ---------------------------------------------------------------------------
-- 12. Suppliers
-- ---------------------------------------------------------------------------
create or replace function public.create_supplier(
  p_name text, p_shop_name text, p_mobile text, p_whatsapp text,
  p_city text, p_gstin text, p_notes text
)
returns public.suppliers
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.suppliers;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi supplier bana sakta hai';
  end if;
  insert into public.suppliers (name, shop_name, mobile, whatsapp, city, gstin, notes, created_by)
  values (p_name, p_shop_name, p_mobile, p_whatsapp, p_city, p_gstin, p_notes, auth.uid())
  returning * into s;
  return s;
end;
$$;

create or replace function public.list_suppliers()
returns table (
  id uuid, name text, shop_name text, mobile text, whatsapp text, city text,
  gstin text, notes text, total_bought numeric, total_paid numeric, balance_due numeric
)
language sql
security definer
set search_path = public
as $$
  select s.id, s.name, s.shop_name, s.mobile, s.whatsapp, s.city, s.gstin, s.notes,
         coalesce((select sum(p.total) from public.purchases p where p.supplier_id = s.id and p.status = 'open'), 0)::numeric as total_bought,
         coalesce((select sum(sp.amount) from public.supplier_payments sp where sp.supplier_id = s.id), 0)::numeric as total_paid,
         coalesce((select sum(p.total - p.paid_amount) from public.purchases p where p.supplier_id = s.id and p.status = 'open'), 0)::numeric as balance_due
  from public.suppliers s
  where is_owner(auth.uid())
  order by s.name;
$$;

create or replace function public.supplier_summary(p_supplier_id uuid)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'supplier', to_jsonb(s),
    'total_bought', coalesce((select sum(p.total) from public.purchases p where p.supplier_id = s.id and p.status = 'open'), 0),
    'total_paid', coalesce((select sum(sp.amount) from public.supplier_payments sp where sp.supplier_id = s.id), 0),
    'balance_due', coalesce((select sum(p.total - p.paid_amount) from public.purchases p where p.supplier_id = s.id and p.status = 'open'), 0)
  )
  from public.suppliers s
  where s.id = p_supplier_id and is_owner(auth.uid());
$$;

create or replace function public.supplier_purchases(p_supplier_id uuid)
returns table (
  id uuid, purchase_no text, bill_no text, purchased_on date,
  total numeric, paid_amount numeric, status text, created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select p.id, p.purchase_no, p.bill_no, p.purchased_on,
         p.total, p.paid_amount, p.status, p.created_at
  from public.purchases p
  where p.supplier_id = p_supplier_id
    and is_owner(auth.uid())
  order by p.purchased_on desc;
$$;

create or replace function public.add_supplier_payment(
  p_supplier_id uuid, p_amount numeric, p_mode text, p_note text
)
returns public.supplier_payments
language plpgsql
security definer
set search_path = public
as $$
declare
  sp public.supplier_payments;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi payment add kar sakta hai';
  end if;
  if p_mode not in ('Cash','UPI','Bank') then
    raise exception 'Payment mode Cash/UPI/Bank hona chahiye';
  end if;
  insert into public.supplier_payments (supplier_id, amount, mode, note, created_by)
  values (p_supplier_id, p_amount, p_mode, p_note, auth.uid())
  returning * into sp;
  return sp;
end;
$$;

-- ---------------------------------------------------------------------------
-- 13. Purchase entry (transaction: purchase + items + stock movements)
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

-- Cancel purchase (owner) — movements reverse
create or replace function public.cancel_purchase(p_purchase_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  pur public.purchases;
  pi public.purchase_items;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi purchase cancel kar sakta hai';
  end if;
  select * into pur from public.purchases where id = p_purchase_id;
  if not found then
    raise exception 'Purchase nahi mila';
  end if;
  if pur.status = 'cancelled' then
    raise exception 'Purchase pehle se cancelled hai';
  end if;

  -- stock reverse
  for pi in select * from public.purchase_items where purchase_id = pur.id loop
    perform public.apply_stock_movement(
      pi.item_id, -pi.qty, 'return_to_supplier', 'purchase', pur.id,
      pi.buy_price, 'Purchase cancelled: ' || pur.purchase_no
    );
  end loop;

  update public.purchases
    set status = 'cancelled', updated_at = now()
  where id = pur.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 14. Low stock + dashboard stats (owner)
-- ---------------------------------------------------------------------------
create or replace function public.low_stock_items(p_limit int)
returns table (
  id uuid, item_code text, name text, category text, brand text,
  compatible_models text[], stock_qty int, low_stock_level int, sell_price numeric
)
language sql
security definer
set search_path = public
as $$
  select i.id, i.item_code, i.name, i.category, i.brand,
         i.compatible_models, i.stock_qty, i.low_stock_level, i.sell_price
  from public.items i
  where i.active and i.stock_qty <= i.low_stock_level
  order by (i.stock_qty - i.low_stock_level) asc, i.name
  limit coalesce(p_limit, 100);
$$;

-- Owner dashboard stats — low stock count, stock value, supplier dues
create or replace function public.dashboard_stats()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'low_stock_count', (select count(*) from public.items i where i.active and i.stock_qty <= i.low_stock_level),
    'stock_value', (select coalesce(sum(i.stock_qty * i.buy_price), 0) from public.items i where i.active),
    'supplier_dues', (select coalesce(sum(p.total - p.paid_amount), 0) from public.purchases p where p.status = 'open')
  )
  where is_owner(auth.uid());
$$;

-- Staff dashboard stats — sirf low_stock_count (cost/dues nahi)
create or replace function public.dashboard_stats_staff()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'low_stock_count', (select count(*) from public.items i where i.active and i.stock_qty <= i.low_stock_level)
  )
  where is_staff(auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- 15. CSV import — opening stock as movements (owner)
--    p_rows: [{name,type,category,brand,compatible_models,quality,colour,
--              barcode,rack,buy_price,sell_price,mrp,stock_qty,unit,
--              low_stock_level,notes}]
-- ---------------------------------------------------------------------------
create or replace function public.import_items(p_rows jsonb)
returns table (ok boolean, item_code text, message text)
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb;
  new_item public.items;
begin
  if not is_owner(auth.uid()) then
    raise exception 'Owner hi import kar sakta hai';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    -- duplicate name+barcode skip
    if exists (select 1 from public.items x
               where x.name = r ->> 'name'
                 and coalesce(x.barcode, '') = coalesce(r ->> 'barcode', '')) then
      return query select false as ok, null::text as item_code, 'Duplicate: ' || coalesce(r ->> 'name', '') as message;
    end if;

    insert into public.items (
      item_code, name, type, category, brand, compatible_models, quality,
      colour, barcode, rack, buy_price, sell_price, mrp, stock_qty,
      unit, low_stock_level, notes, created_by
    )
    values (
      public.next_item_no(),
      coalesce(r ->> 'name', ''),
      coalesce(r ->> 'type', 'Spare part'),
      coalesce(r ->> 'category', null),
      coalesce(r ->> 'brand', null),
      coalesce(r #> '{compatible_models}'::text[], '{}'),
      coalesce(r ->> 'quality', 'Copy'),
      coalesce(r ->> 'colour', null),
      coalesce(r ->> 'barcode', null),
      coalesce(r ->> 'rack', null),
      coalesce((r ->> 'buy_price')::numeric, 0),
      coalesce((r ->> 'sell_price')::numeric, 0),
      coalesce((r ->> 'mrp')::numeric, 0),
      coalesce((r ->> 'stock_qty')::int, 0),
      coalesce(r ->> 'unit', 'pcs'),
      coalesce((r ->> 'low_stock_level')::int, 5),
      coalesce(r ->> 'notes', null),
      auth.uid()
    )
    returning * into new_item;

    -- opening stock as movement
    if coalesce((r ->> 'stock_qty')::int, 0) > 0 then
      perform public.apply_stock_movement(
        new_item.id, coalesce((r ->> 'stock_qty')::int, 0), 'opening',
        null, null, coalesce((r ->> 'buy_price')::numeric, 0),
        'CSV import opening stock'
      );
    end if;

    return query select true as ok, new_item.item_code, 'imported' as message;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 16. Execute rights
-- ---------------------------------------------------------------------------
revoke execute on function public.next_item_no() from anon, public;
grant execute on function public.next_item_no() to authenticated;
revoke execute on function public.next_purchase_no() from anon, public;
grant execute on function public.next_purchase_no() to authenticated;

revoke execute on function public.apply_stock_movement(uuid, int, text, text, uuid, numeric, text) from anon, public;
grant execute on function public.apply_stock_movement(uuid, int, text, text, uuid, numeric, text) to authenticated;

revoke execute on function public.create_item(text, text, text, text, text[], text, text, text, text, numeric, numeric, numeric, text, int, text, text) from anon, public;
grant execute on function public.create_item(text, text, text, text, text[], text, text, text, text, numeric, numeric, numeric, text, int, text, text) to authenticated;

revoke execute on function public.get_item(uuid) from anon, public;
grant execute on function public.get_item(uuid) to authenticated;
revoke execute on function public.get_item_staff(uuid) from anon, public;
grant execute on function public.get_item_staff(uuid) to authenticated;

revoke execute on function public.update_item(uuid, text, text, text, text, text[], text, text, text, text, numeric, numeric, text, int, boolean, text) from anon, public;
grant execute on function public.update_item(uuid, text, text, text, text, text[], text, text, text, text, numeric, numeric, text, int, boolean, text) to authenticated;
revoke execute on function public.update_item_costs(uuid, numeric, numeric, numeric) from anon, public;
grant execute on function public.update_item_costs(uuid, numeric, numeric, numeric) to authenticated;

revoke execute on function public.list_items(text, text, text, boolean, boolean, int, int) from anon, public;
grant execute on function public.list_items(text, text, text, boolean, boolean, int, int) to authenticated;
revoke execute on function public.list_items_staff(text, text, text, boolean, boolean, int, int) from anon, public;
grant execute on function public.list_items_staff(text, text, text, boolean, boolean, int, int) to authenticated;

revoke execute on function public.item_movements(uuid) from anon, public;
grant execute on function public.item_movements(uuid) to authenticated;

revoke execute on function public.create_supplier(text, text, text, text, text, text, text) from anon, public;
grant execute on function public.create_supplier(text, text, text, text, text, text, text) to authenticated;
revoke execute on function public.list_suppliers() from anon, public;
grant execute on function public.list_suppliers() to authenticated;
revoke execute on function public.supplier_summary(uuid) from anon, public;
grant execute on function public.supplier_summary(uuid) to authenticated;
revoke execute on function public.supplier_purchases(uuid, int) from anon, public;
grant execute on function public.supplier_purchases(uuid, int) to authenticated;
revoke execute on function public.add_supplier_payment(uuid, numeric, text, date, text) from anon, public;
grant execute on function public.add_supplier_payment(uuid, numeric, text, date, text) to authenticated;

revoke execute on function public.create_purchase(uuid, text, date, numeric, numeric, numeric, text, jsonb) from anon, public;
grant execute on function public.create_purchase(uuid, text, date, numeric, numeric, numeric, text, jsonb) to authenticated;
revoke execute on function public.cancel_purchase(uuid) from anon, public;
grant execute on function public.cancel_purchase(uuid) to authenticated;

revoke execute on function public.low_stock_items() from anon, public;
grant execute on function public.low_stock_items() to authenticated;
revoke execute on function public.dashboard_stats() from anon, public;
grant execute on function public.dashboard_stats() to authenticated;
revoke execute on function public.dashboard_stats_staff() from anon, public;
grant execute on function public.dashboard_stats_staff() to authenticated;
revoke execute on function public.import_items(jsonb) from anon, public;
grant execute on function public.import_items(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 17. Audit triggers — items, suppliers, purchases, payments par
-- ---------------------------------------------------------------------------
drop trigger if exists items_audit_insert on public.items;
create trigger items_audit_insert after insert on public.items for each row execute function public.log_audit();
drop trigger if exists items_audit_update on public.items;
create trigger items_audit_update after update on public.items for each row execute function public.log_audit();
drop trigger if exists items_audit_delete on public.items;
create trigger items_audit_delete after delete on public.items for each row execute function public.log_audit();

drop trigger if exists suppliers_audit_insert on public.suppliers;
create trigger suppliers_audit_insert after insert on public.suppliers for each row execute function public.log_audit();
drop trigger if exists suppliers_audit_update on public.suppliers;
create trigger suppliers_audit_update after update on public.suppliers for each row execute function public.log_audit();
drop trigger if exists suppliers_audit_delete on public.suppliers;
create trigger suppliers_audit_delete after delete on public.suppliers for each row execute function public.log_audit();

drop trigger if exists purchases_audit_insert on public.purchases;
create trigger purchases_audit_insert after insert on public.purchases for each row execute function public.log_audit();
drop trigger if exists purchases_audit_update on public.purchases;
create trigger purchases_audit_update after update on public.purchases for each row execute function public.log_audit();

drop trigger if exists supplier_payments_audit_insert on public.supplier_payments;
create trigger supplier_payments_audit_insert after insert on public.supplier_payments for each row execute function public.log_audit();
