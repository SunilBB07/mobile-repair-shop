-- 0011_inventory_navigation.sql — Inventory / Stock Items navigation + filters
--
-- Replaces the flat item list with tab (type) + category + brand navigation,
-- a "find by model" filter, facet counts for chips, model-name autocomplete,
-- and a duplicate check. All changes are additive / create-or-replace so the
-- migration is idempotent. Old migrations are not edited.
--
-- 1. GIN index on compatible_models (fast model-array lookups).
-- 2. list_items — add p_type, p_brand, p_model filters (p_search renames p_q;
--    search now covers name, brand, compatible_models, barcode).
-- 3. list_items_staff — same filters, still hides buy_price.
-- 4. item_facet_counts(p_type, p_category) — counts per category and per brand
--    for the chips. Returns dimension('category'|'brand'), name, count.
-- 5. item_model_names() — distinct compatible model names for autocomplete.
-- 6. item_duplicate_check(...) — warns on overlapping compatible models.
-- 7. Seed settings: item categories per type + brand list.
-- 8. Grant executes to authenticated.

-- ---------------------------------------------------------------------------
-- 1. GIN index on compatible_models
-- ---------------------------------------------------------------------------
create index if not exists items_compatible_models_idx
  on public.items using gin (compatible_models);

-- ---------------------------------------------------------------------------
-- 2. list_items — owner view (full fields incl. buy_price)
-- ---------------------------------------------------------------------------
create or replace function public.list_items(
  p_search text, p_type text, p_category text, p_brand text, p_model text,
  p_quality text, p_low_only boolean, p_out_only boolean,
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
              (coalesce(p_search, '') = ''
               or x.name ilike '%' || p_search || '%'
               or coalesce(x.brand, '') ilike '%' || p_search || '%'
               or exists (select 1 from unnest(x.compatible_models) m
                          where m ilike '%' || p_search || '%')
               or coalesce(x.barcode, '') ilike '%' || p_search || '%')
              and (coalesce(p_type, '') = '' or x.type = p_type)
              and (coalesce(p_category, '') = '' or x.category = p_category)
              and (coalesce(p_brand, '') = '' or lower(x.brand) = lower(p_brand))
              and (coalesce(p_model, '') = ''
                   or exists (select 1 from unnest(x.compatible_models) m2
                              where lower(m2) like '%' || lower(p_model) || '%'))
              and (coalesce(p_quality, '') = '' or x.quality = p_quality)
              and (not p_low_only or x.stock_qty <= x.low_stock_level)
              and (not p_out_only or x.stock_qty = 0)
            )
         ) as total_count
  from public.items i
  where i.active
    and (
      (coalesce(p_search, '') = ''
       or i.name ilike '%' || p_search || '%'
       or coalesce(i.brand, '') ilike '%' || p_search || '%'
       or exists (select 1 from unnest(i.compatible_models) m
                  where m ilike '%' || p_search || '%')
       or coalesce(i.barcode, '') ilike '%' || p_search || '%')
      and (coalesce(p_type, '') = '' or i.type = p_type)
      and (coalesce(p_category, '') = '' or i.category = p_category)
      and (coalesce(p_brand, '') = '' or lower(i.brand) = lower(p_brand))
      and (coalesce(p_model, '') = ''
           or exists (select 1 from unnest(i.compatible_models) m2
                      where lower(m2) like '%' || lower(p_model) || '%'))
      and (coalesce(p_quality, '') = '' or i.quality = p_quality)
      and (not p_low_only or i.stock_qty <= i.low_stock_level)
      and (not p_out_only or i.stock_qty = 0)
    )
  order by i.name
  limit coalesce(p_limit, 20) offset skip;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. list_items_staff — staff view (buy_price hidden), same filters
-- ---------------------------------------------------------------------------
create or replace function public.list_items_staff(
  p_search text, p_type text, p_category text, p_brand text, p_model text,
  p_quality text, p_low_only boolean, p_out_only boolean,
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
              (coalesce(p_search, '') = ''
               or x.name ilike '%' || p_search || '%'
               or coalesce(x.brand, '') ilike '%' || p_search || '%'
               or exists (select 1 from unnest(x.compatible_models) m
                          where m ilike '%' || p_search || '%')
               or coalesce(x.barcode, '') ilike '%' || p_search || '%')
              and (coalesce(p_type, '') = '' or x.type = p_type)
              and (coalesce(p_category, '') = '' or x.category = p_category)
              and (coalesce(p_brand, '') = '' or lower(x.brand) = lower(p_brand))
              and (coalesce(p_model, '') = ''
                   or exists (select 1 from unnest(x.compatible_models) m2
                              where lower(m2) like '%' || lower(p_model) || '%'))
              and (coalesce(p_quality, '') = '' or x.quality = p_quality)
              and (not p_low_only or x.stock_qty <= x.low_stock_level)
              and (not p_out_only or x.stock_qty = 0)
            )
         ) as total_count
  from public.items i
  where i.active
    and is_staff(auth.uid())
    and (
      (coalesce(p_search, '') = ''
       or i.name ilike '%' || p_search || '%'
       or coalesce(i.brand, '') ilike '%' || p_search || '%'
       or exists (select 1 from unnest(i.compatible_models) m
                  where m ilike '%' || p_search || '%')
       or coalesce(i.barcode, '') ilike '%' || p_search || '%')
      and (coalesce(p_type, '') = '' or i.type = p_type)
      and (coalesce(p_category, '') = '' or i.category = p_category)
      and (coalesce(p_brand, '') = '' or lower(i.brand) = lower(p_brand))
      and (coalesce(p_model, '') = ''
           or exists (select 1 from unnest(i.compatible_models) m2
                      where lower(m2) like '%' || lower(p_model) || '%'))
      and (coalesce(p_quality, '') = '' or i.quality = p_quality)
      and (not p_low_only or i.stock_qty <= i.low_stock_level)
      and (not p_out_only or i.stock_qty = 0)
    )
  order by i.name
  limit coalesce(p_limit, 20) offset skip;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. item_facet_counts — counts per category and per brand for a type.
--    category counts: filtered by type only.
--    brand counts: filtered by type + selected category.
--    Returns rows: dimension('category'|'brand'), name, count.
--    No buy_price is returned, so it is safe for staff too.
-- ---------------------------------------------------------------------------
create or replace function public.item_facet_counts(p_type text, p_category text)
returns table (dimension text, name text, count int)
language plpgsql
security definer
set search_path = public
as $$
begin
  -- category counts for the type
  return query
  select 'category'::text, i.category, count(*)::int
  from public.items i
  where i.active
    and (coalesce(p_type, '') = '' or i.type = p_type)
    and i.category is not null and btrim(i.category) <> ''
  group by i.category
  order by count(*) desc, i.category;

  -- brand counts for the type + selected category
  return query
  select 'brand'::text, i.brand, count(*)::int
  from public.items i
  where i.active
    and (coalesce(p_type, '') = '' or i.type = p_type)
    and (coalesce(p_category, '') = '' or i.category = p_category)
    and i.brand is not null and btrim(i.brand) <> ''
  group by i.brand
  order by count(*) desc, i.brand;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. item_model_names — distinct compatible model names for autocomplete.
-- ---------------------------------------------------------------------------
create or replace function public.item_model_names()
returns table (model text)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  select distinct m
  from public.items i, unnest(i.compatible_models) m
  where m is not null and btrim(m) <> ''
  order by 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. item_duplicate_check — warns if an item with the same type + category +
--    brand already has an overlapping compatible model.
-- ---------------------------------------------------------------------------
create or replace function public.item_duplicate_check(
  p_type text, p_category text, p_brand text, p_models text[], p_exclude_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  overlap text[];
  dup boolean := false;
begin
  select array_agg(m) into overlap
  from public.items i, unnest(i.compatible_models) m
  where i.active
    and (coalesce(p_type, '') = '' or i.type = p_type)
    and (coalesce(p_category, '') = '' or i.category = p_category)
    and (coalesce(p_brand, '') = '' or lower(i.brand) = lower(p_brand))
    and (p_exclude_id is null or i.id <> p_exclude_id)
    and p_models is not null and p_models <> '{}'
    and lower(m) = any(select lower(x) from unnest(p_models) x);

  if overlap is not null and array_length(overlap, 1) > 0 then
    dup := true;
  end if;

  return jsonb_build_object(
    'duplicate', dup,
    'overlapping', coalesce(overlap, '{}'::text[])
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Seed settings — categories per type + brand list (insert if missing).
-- ---------------------------------------------------------------------------
insert into public.settings (key, value) values
  ('item_cat_spare', 'Display,Combo,Battery,Charging port/board,Back panel,Camera,Speaker/Mic,Flex,IC'),
  ('item_cat_accessory', 'Charger,Cable,Earphone/Buds,Cover,Tempered glass,Power bank,Other'),
  ('item_cat_tool', 'Soldering,Screwdriver,Multimeter,Other'),
  ('item_cat_other', 'Other'),
  ('item_brands', 'Vivo,Oppo,Samsung,Redmi/Xiaomi,Realme,Apple,Motorola,OnePlus,iQOO,Infinix,Tecno,Nokia,Other')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 8. Grants — all inventory RPCs to authenticated (owner + staff).
-- ---------------------------------------------------------------------------
revoke execute on function public.list_items(text, text, text, text, text, text, boolean, boolean, int, int) from anon, public;
grant execute on function public.list_items(text, text, text, text, text, text, boolean, boolean, int, int) to authenticated;

revoke execute on function public.list_items_staff(text, text, text, text, text, text, boolean, boolean, int, int) from anon, public;
grant execute on function public.list_items_staff(text, text, text, text, text, text, boolean, boolean, int, int) to authenticated;

revoke execute on function public.item_facet_counts(text, text) from anon, public;
grant execute on function public.item_facet_counts(text, text) to authenticated;

revoke execute on function public.item_model_names() from anon, public;
grant execute on function public.item_model_names() to authenticated;

revoke execute on function public.item_duplicate_check(text, text, text, text[], uuid) from anon, public;
grant execute on function public.item_duplicate_check(text, text, text, text[], uuid) to authenticated;
