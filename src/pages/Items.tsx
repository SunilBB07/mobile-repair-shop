import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Package, Search, X, Boxes, ChevronRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { Item, ItemStaff, ItemType, ItemFacet } from '../lib/types';
import { getDataApi } from '../lib/data';
import { supabase, IS_MOCK } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { Button, Card, EmptyState, Skeleton, ErrorBanner } from '../components/ui';
import { ItemForm } from '../components/ItemForm';
import { ScanButton } from '../components/ScanButton';

const PAGE_SIZE = 30;
const LAST_TYPE_KEY = 'items_last_type';

const TYPES: ItemType[] = ['Spare part', 'Accessory', 'Tool', 'Other'];

/** Map an item type to its settings key for categories. */
function catSettingsKey(type: ItemType): string {
  switch (type) {
    case 'Spare part': return 'item_cat_spare';
    case 'Accessory': return 'item_cat_accessory';
    case 'Tool': return 'item_cat_tool';
    default: return 'item_cat_other';
  }
}

function splitList(v: string | undefined): string[] {
  return (v || '').split(',').map((x) => x.trim()).filter(Boolean);
}

export function ItemsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const scanRequestRef = useRef(0);
  const isOwner = user?.role === 'owner';

  const [settings, setSettings] = useState<Record<string, string>>({});
  const [type, setType] = useState<ItemType>(() => {
    const saved = localStorage.getItem(LAST_TYPE_KEY) as ItemType | null;
    return saved && TYPES.includes(saved) ? saved : 'Spare part';
  });
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [q, setQ] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [outOnly, setOutOnly] = useState(false);

  // find-by-model mode
  const [modelMode, setModelMode] = useState(false);
  const [modelQuery, setModelQuery] = useState('');
  const [modelSubmitted, setModelSubmitted] = useState('');

  const [items, setItems] = useState<(Item | ItemStaff)[] | null>(null);
  const [facets, setFacets] = useState<ItemFacet[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Load settings (categories per type + brands)
  useEffect(() => {
    getDataApi()
      .getSettings()
      .then(setSettings)
      .catch(() => {});
  }, []);

  const categories = useMemo(() => splitList(settings[catSettingsKey(type)]), [settings, type]);
  const categoriesByType = useMemo(() => ({
    'Spare part': splitList(settings.item_cat_spare),
    'Accessory': splitList(settings.item_cat_accessory),
    'Tool': splitList(settings.item_cat_tool),
    'Other': splitList(settings.item_cat_other),
  }), [settings]);
  const [modelNames, setModelNames] = useState<string[]>([]);
  const brands = useMemo(() => splitList(settings.item_brands), [settings]);

  // Persist last opened tab
  useEffect(() => { localStorage.setItem(LAST_TYPE_KEY, type); }, [type]);

  // Reset category/brand when the tab changes
  useEffect(() => { setCategory(''); setBrand(''); }, [type]);

  // Load model names for autocomplete
  useEffect(() => {
    getDataApi().itemModelNames().then(setModelNames).catch(() => {});
  }, []);

  // Load facet counts for the current type + category
  const loadFacets = useCallback(async () => {
    try {
      const f = await getDataApi().itemFacetCounts(type, category || undefined);
      setFacets(f);
    } catch {
      setFacets([]);
    }
  }, [type, category]);

  useEffect(() => { void loadFacets(); }, [loadFacets]);

  const countFor = (name: string) =>
    facets.find((f) => f.dimension === 'category' && f.name === name)?.count ??
    facets.find((f) => f.dimension === 'brand' && f.name === name)?.count ?? 0;

  const load = useCallback(
    async (pageNum: number, replace: boolean) => {
      if (!supabase && !IS_MOCK) return;
      if (replace) setLoadingMore(false); else setLoadingMore(true);
      setError(null);
      try {
        const api = getDataApi();
        const opts = {
          q: q.trim(),
          type,
          category: category || undefined,
          brand: brand || undefined,
          model: modelSubmitted || undefined,
          lowOnly,
          outOnly,
          page: pageNum,
          limit: PAGE_SIZE,
        };
        let rows: (Item | ItemStaff)[];
        if (isOwner) rows = (await api.listItems(opts)) as Item[];
        else rows = (await api.listItemsStaff(opts)) as ItemStaff[];
        setTotalCount((rows[0] as { total_count?: number } | undefined)?.total_count ?? rows.length);
        setItems((prev) => (replace ? rows : [...(prev || []), ...rows]));
        setPage(pageNum);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load items');
      } finally {
        setLoadingMore(false);
      }
    },
    [q, type, category, brand, modelSubmitted, lowOnly, outOnly, isOwner],
  );

  // Debounced reload on filter change
  useEffect(() => {
    const t = setTimeout(() => { setItems(null); void load(1, true); }, 300);
    return () => clearTimeout(t);
  }, [load]);

  // Infinite scroll
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const ob = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && items && items.length < totalCount && !loadingMore) {
          load(page + 1, false);
        }
      },
      { rootMargin: '200px' },
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, [items, totalCount, loadingMore, page, load]);

  const fmt = (n: number | null | undefined) => `₹${Number(n || 0).toFixed(2)}`;

  // Group items by category for find-by-model mode
  const grouped = useMemo(() => {
    if (!items) return [];
    const map = new Map<string, (Item | ItemStaff)[]>();
    for (const i of items) {
      const key = i.category || 'Other';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(i);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [items]);

  const submitModel = () => {
    const m = modelQuery.trim();
    if (m === modelSubmitted) {
      setItems(null);
      void load(1, true);
    } else {
      // The debounced effect reloads with the new model, not the previous closure.
      setModelSubmitted(m);
    }
  };
  const clearModel = () => {
    setModelMode(false);
    setModelQuery('');
    setModelSubmitted('');
  };

  useEffect(() => () => { scanRequestRef.current += 1; }, []);

  const scanBarcode = useCallback(async (code: string) => {
    const request = ++scanRequestRef.current;
    setQ(code);
    setCategory('');
    setBrand('');
    setLowOnly(false);
    setOutOnly(false);
    setModelQuery('');
    setModelSubmitted('');
    setModelMode(false);
    setError(null);
    try {
      const api = getDataApi();
      const matches: (Item | ItemStaff)[] = [];
      const seen = new Set<string>();
      // Search every item type, using the caller's existing owner/staff API.
      // Check all result pages before treating a barcode as unique.
      for (let pageNum = 1; ; pageNum += 1) {
        const opts = { q: code, page: pageNum, limit: PAGE_SIZE };
        const rows = isOwner ? await api.listItems(opts) : await api.listItemsStaff(opts);
        if (request !== scanRequestRef.current) return;
        const fresh = rows.filter(row => !seen.has(row.id));
        for (const row of fresh) {
          seen.add(row.id);
          if (row.barcode === code) matches.push(row);
        }
        const total = (rows[0] as { total_count?: number } | undefined)?.total_count;
        if (matches.length > 1 || fresh.length === 0 || rows.length < PAGE_SIZE || (total !== undefined && seen.size >= Number(total))) break;
      }
      if (matches.length === 1) navigate(`/items/${matches[0].id}`);
      else if (matches.length > 1 && !matches.some(item => item.type === type)) setType(matches[0].type);
    } catch (cause) {
      if (request === scanRequestRef.current) setError(cause instanceof Error ? cause.message : 'Could not look up this barcode. Try searching by name.');
    }
  }, [isOwner, navigate, type]);

  const ItemCard = ({ i }: { i: Item | ItemStaff }) => {
    const low = i.stock_qty <= i.low_stock_level;
    return (
      <Link key={i.id} to={`/items/${i.id}`}>
        <Card className="active:scale-[0.99] transition">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-extrabold">{i.item_code}</span>
                <span className="text-xs text-slate-500 truncate">{i.name}</span>
              </div>
              <p className="text-xs text-slate-500 mt-1 truncate">
                {i.category || 'no category'} · {i.quality} · {i.brand || ''}
              </p>
              {i.compatible_models.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  <span className="text-[10px] text-slate-400 self-center">Fits:</span>
                  {i.compatible_models.map((m) => (
                    <span key={m} className="badge bg-ink-100 text-ink-600">{m}</span>
                  ))}
                </div>
              )}
            </div>
            <div className="text-right shrink-0">
              <p className={`font-extrabold ${low ? 'text-rose-600' : 'text-slate-700'}`}>{i.stock_qty}</p>
              <p className="text-xs text-slate-400">{i.unit} stock</p>
              {isOwner ? (
                <p className="text-xs text-slate-500 mt-1">{fmt((i as Item).buy_price)} / {fmt(i.sell_price)}</p>
              ) : (
                <p className="text-xs text-slate-500 mt-1">{fmt(i.sell_price)}</p>
              )}
            </div>
          </div>
        </Card>
      </Link>
    );
  };

  const renderList = (list: (Item | ItemStaff)[]) => (
    <>
      {list.map((i) => <ItemCard key={i.id} i={i} />)}
      <div ref={sentinelRef} />
      {loadingMore && <p className="text-center text-sm text-slate-400 py-3">Loading more…</p>}
      {!loadingMore && items && items.length >= totalCount && totalCount > 0 && (
        <p className="text-center text-xs text-slate-400 py-3">Showing all {totalCount} items</p>
      )}
    </>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <header className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-extrabold"><Package size={18} className="inline" /> Items</h1>
          <p className="text-xs text-slate-400">{isOwner ? 'Owner view' : 'Staff view'}</p>
        </div>
        {isOwner && (
          <Button size="sm" onClick={() => setShowForm(true)}>＋ New item</Button>
        )}
      </header>

      {/* Type tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 mb-3 no-scrollbar">
        {TYPES.map((t) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`chip shrink-0 ${type === t ? 'chip-on' : 'chip-off'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Breadcrumb drill-down */}
      <div className="flex items-center gap-1 text-xs text-slate-500 mb-3 flex-wrap">
        <span className="font-semibold">{type}</span>
        {category && (<><ChevronRight size={12} className="inline" /><button className="text-brand-700 font-semibold" onClick={() => setCategory('')}>{category}</button></>)}
        {brand && (<><ChevronRight size={12} className="inline" /><button className="text-brand-700 font-semibold" onClick={() => setBrand('')}>{brand}</button></>)}
      </div>

      {/* Keep the item search independent of the model filter on narrow phones. */}
      <div className="mb-3 flex min-w-0 flex-col gap-2">
        <div className="relative flex w-full min-w-0 items-center rounded-xl border border-ink-300 bg-white pr-1 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-200">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-2 text-ink-400" />
          <input
            className="min-w-0 flex-1 rounded-xl bg-transparent py-3 pl-7 pr-0 text-base placeholder:tracking-tight placeholder:text-ink-400 focus:outline-none"
            aria-label="Search items"
            placeholder="Search name, brand, model or barcode"
            value={q}
            onChange={(event) => { scanRequestRef.current += 1; setQ(event.target.value); }}
          />
          {q && (
            <button
              type="button"
              aria-label="Clear search"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-100"
              onClick={() => { scanRequestRef.current += 1; setQ(''); }}
            ><X size={18} aria-hidden="true" /></button>
          )}
          <ScanButton onResult={scanBarcode} />
        </div>
        {modelMode ? (
          <form
            className="flex w-full min-w-0 items-center gap-2"
            onSubmit={(event) => { event.preventDefault(); scanRequestRef.current += 1; submitModel(); }}
          >
            <input
              className="input min-w-0 flex-1 !text-base"
              aria-label="Phone model"
              placeholder="Phone model"
              list="item-phone-models"
              value={modelQuery}
              onChange={(event) => setModelQuery(event.target.value)}
              autoFocus
            />
            <datalist id="item-phone-models">{modelNames.map(model => <option key={model} value={model} />)}</datalist>
            <Button type="submit" size="sm" className="shrink-0">Find</Button>
            <button
              type="button"
              aria-label="Clear model filter"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-500 hover:bg-white"
              onClick={() => { scanRequestRef.current += 1; clearModel(); }}
            ><X size={18} aria-hidden="true" /></button>
          </form>
        ) : (
          <button type="button" className="chip chip-off self-start" onClick={() => setModelMode(true)}>
            <Search size={14} aria-hidden="true" className="mr-1.5" /> Find by model
          </button>
        )}
      </div>
      {modelSubmitted && (
        <p className="text-xs text-slate-400 mb-3">
          Parts that fit <b>{modelSubmitted}</b> · <button className="text-brand-700 font-semibold" onClick={clearModel}>Clear</button>
        </p>
      )}

      {/* Filters */}
      <div className="chip-row mb-2">
        <button className={`chip shrink-0 ${lowOnly ? 'chip-on' : 'chip-off'}`} onClick={() => { setLowOnly((v) => !v); setOutOnly(false); }}><AlertTriangle size={16} className="inline" /> Low stock</button>
        <button className={`chip shrink-0 ${outOnly ? 'chip-on' : 'chip-off'}`} onClick={() => { setOutOnly((v) => !v); setLowOnly(false); }}><X size={14} className="inline" /> Out of stock</button>
      </div>

      {/* Category chips for this type */}
      <div className="chip-row mb-2">
        <button className={`chip shrink-0 ${category === '' ? 'chip-on' : 'chip-off'}`} onClick={() => setCategory('')}>All</button>
        {categories.map((c) => (
          <button key={c} className={`chip shrink-0 ${category === c ? 'chip-on' : 'chip-off'}`} onClick={() => { setCategory(c); setBrand(''); }}>
            {c} <span className="opacity-60">{countFor(c)}</span>
          </button>
        ))}
      </div>

      {/* Brand filter */}
      <div className="chip-row mb-4">
        <button className={`chip shrink-0 ${brand === '' ? 'chip-on' : 'chip-off'}`} onClick={() => setBrand('')}>All brands</button>
        {brands.map((b) => (
          <button key={b} className={`chip shrink-0 ${brand === b ? 'chip-on' : 'chip-off'}`} onClick={() => setBrand(b)}>
            {b} <span className="opacity-60">{countFor(b)}</span>
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} />}

      {items === null ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Package size={20} />}
          title={modelSubmitted ? 'No parts fit this model' : 'No items found'}
          sub={modelSubmitted ? 'Try a different model name' : 'Create an item or change the filter'}
          action={!modelSubmitted && isOwner ? <Button onClick={() => setShowForm(true)}>New item</Button> : undefined}
        />
      ) : modelSubmitted ? (
        // Find-by-model: grouped by category
        <div className="space-y-5">
          {grouped.map(([cat, list]) => (
            <div key={cat}>
              <h2 className="text-sm font-bold text-slate-600 mb-2 flex items-center gap-1"><Boxes size={14} className="inline" /> {cat} · {list.length}</h2>
              <div className="space-y-3">{list.map((i) => <ItemCard key={i.id} i={i} />)}</div>
            </div>
          ))}
          <div ref={sentinelRef} />
          {loadingMore && <p className="text-center text-sm text-slate-400 py-3">Loading more…</p>}
          {!loadingMore && items.length >= totalCount && totalCount > 0 && (
            <p className="text-center text-xs text-slate-400 py-3">Showing all {totalCount} items</p>
          )}
        </div>
      ) : (
        <div className="space-y-3">{renderList(items)}</div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 animate-fade-in" onClick={() => setShowForm(false)}>
          <div className="card w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-b-none sm:rounded-2xl animate-slide-up p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="font-bold text-lg">＋ New item</h2>
              <button onClick={() => setShowForm(false)} className="text-2xl text-slate-400 px-2 leading-none"><X size={18} className="inline" /></button>
            </div>
            <ItemForm
              categoriesByType={categoriesByType}
              brands={brands}
              modelNames={modelNames}
              initialType={type}
              initialCategory={category}
              onCancel={() => setShowForm(false)}
              onSaved={() => { setShowForm(false); void load(1, true); }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
