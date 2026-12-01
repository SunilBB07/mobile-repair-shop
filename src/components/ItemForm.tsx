import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { Item, ItemInput, ItemType, ItemQuality } from '../lib/types';
import { Button, Field, ErrorBanner } from './ui';
import { compressImage } from '../lib/supabase';
import { getDataApi } from '../lib/data';

const TYPES: ItemType[] = ['Spare part', 'Accessory', 'Tool', 'Other'];
const QUALITIES: ItemQuality[] = ['Original', 'OG', 'Copy', 'A-grade'];

export interface ItemFormValues {
  name: string;
  type: ItemType;
  category: string;
  brand: string;
  compatibleModels: string[];
  quality: ItemQuality;
  colour: string;
  barcode: string;
  rack: string;
  buyPrice: string;
  sellPrice: string;
  mrp: string;
  unit: string;
  lowStockLevel: string;
  photoPath: string | null;
  notes: string;
  openingStock: string;
  active: boolean;
}

const EMPTY: ItemFormValues = {
  name: '', type: 'Spare part', category: '', brand: '', compatibleModels: [],
  quality: 'Copy', colour: '', barcode: '', rack: '',
  buyPrice: '', sellPrice: '', mrp: '', unit: 'pcs', lowStockLevel: '5',
  photoPath: null, notes: '', openingStock: '', active: true,
};

function fromItem(i: Item): ItemFormValues {
  return {
    name: i.name, type: i.type, category: i.category || '', brand: i.brand || '',
    compatibleModels: i.compatible_models, quality: i.quality,
    colour: i.colour || '', barcode: i.barcode || '', rack: i.rack || '',
    buyPrice: String(i.buy_price), sellPrice: String(i.sell_price), mrp: String(i.mrp),
    unit: i.unit, lowStockLevel: String(i.low_stock_level),
    photoPath: i.photo_path, notes: i.notes || '', openingStock: '', active: i.active,
  };
}

/** Tag input for compatible models — autocomplete from previously used names,
 *  normalized to "Brand Model" to avoid duplicates like "y91" / "Y 91". */
function TagInput({
  value, suggestions, brand, onChange,
}: {
  value: string[];
  suggestions: string[];
  brand: string;
  onChange: (v: string[]) => void;
}) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  // Normalize a raw model entry to "Brand Model".
  const normalize = (raw: string): string => {
    const t = raw.trim();
    if (!t) return '';
    // If it already matches a known suggestion (case-insensitive), use canonical.
    const hit = suggestions.find((s) => s.toLowerCase() === t.toLowerCase());
    if (hit) return hit;
    // If brand is set and the entry doesn't already start with the brand, prepend it.
    if (brand.trim()) {
      const b = brand.trim();
      if (!t.toLowerCase().startsWith(b.toLowerCase())) return `${b} ${t}`;
    }
    return t;
  };

  const add = (raw: string) => {
    const n = normalize(raw);
    if (!n) return;
    if (value.some((m) => m.toLowerCase() === n.toLowerCase())) { setText(''); setOpen(false); return; }
    onChange([...value, n]);
    setText('');
    setOpen(false);
  };

  const remove = (idx: number) => onChange(value.filter((_, i) => i !== idx));

  const filtered = useMemo(() => {
    const t = text.trim().toLowerCase();
    if (!t) return suggestions.slice(0, 8);
    return suggestions.filter((s) => s.toLowerCase().includes(t)).slice(0, 8);
  }, [text, suggestions]);

  return (
    <div className="relative" ref={boxRef}>
      <div className="flex flex-wrap gap-1.5 items-center px-2 py-2 min-h-[44px] border border-ink-300 rounded-xl bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-200">
        {value.map((m, idx) => (
          <span key={`${m}-${idx}`} className="badge bg-brand-100 text-brand-700 gap-1">
            {m}
            <button type="button" onClick={() => remove(idx)} className="leading-none ml-0.5"><X size={12} /></button>
          </span>
        ))}
        <input
          className="flex-1 min-w-[120px] outline-none text-sm"
          value={text}
          placeholder={value.length ? '' : 'Type a model, e.g. Vivo Y91'}
          onChange={(e) => { setText(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text); }
            if (e.key === 'Backspace' && !text && value.length) remove(value.length - 1);
          }}
        />
      </div>
      {open && filtered.length > 0 && (
        <div className="absolute z-20 mt-1 w-full max-h-48 overflow-y-auto bg-white border border-ink-200 rounded-xl shadow-lg">
          {filtered.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => add(s)}
              className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Item create/edit form — can be used in a modal or a full page */
export function ItemForm({
  item, categoriesByType, brands, modelNames, initialType, initialCategory, onSaved, onCancel,
}: {
  item?: Item | null;
  categoriesByType: Record<ItemType, string[]>;
  brands?: string[];
  modelNames?: string[];
  initialType?: ItemType;
  initialCategory?: string;
  onSaved?: (i: Item) => void;
  onCancel?: () => void;
}) {
  const [v, setV] = useState<ItemFormValues>(() => {
    if (item) return fromItem(item);
    return { ...EMPTY, type: initialType ?? EMPTY.type, category: initialCategory ?? '' };
  });
  const [error, setError] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [modelNamesState, setModelNamesState] = useState<string[]>(modelNames ?? []);

  const set = <K extends keyof ItemFormValues>(k: K, val: ItemFormValues[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  // Fetch model names for autocomplete if not provided
  useEffect(() => {
    if (modelNames) return;
    getDataApi().itemModelNames().then(setModelNamesState).catch(() => {});
  }, [modelNames]);

  const categories = categoriesByType[v.type] ?? [];

  const submit = async () => {
    setError(null);
    if (!v.name.trim()) { setError('Enter the item name'); return; }
    if (!v.buyPrice || Number(v.buyPrice) < 0) { setError('Enter a valid buy price'); return; }

    const input: ItemInput = {
      name: v.name.trim(),
      type: v.type,
      category: v.category.trim() || null,
      brand: v.brand.trim() || null,
      compatible_models: v.compatibleModels,
      quality: v.quality,
      colour: v.colour.trim() || null,
      barcode: v.barcode.trim() || null,
      rack: v.rack.trim() || null,
      buy_price: Number(v.buyPrice),
      sell_price: Number(v.sellPrice) || 0,
      mrp: Number(v.mrp) || 0,
      unit: v.unit.trim() || 'pcs',
      low_stock_level: Number(v.lowStockLevel) || 5,
      photo_path: v.photoPath,
      notes: v.notes.trim() || null,
      active: v.active,
    };

    setBusy(true);
    try {
      // Optional duplicate check for new items
      if (!item) {
        try {
          const dup = await getDataApi().checkItemDuplicate({
            type: v.type,
            category: v.category.trim() || undefined,
            brand: v.brand.trim() || undefined,
            models: v.compatibleModels,
          });
          if (dup.duplicate) {
            setWarn(`A similar item already has compatible model(s): ${dup.overlapping.join(', ')}. Check before saving.`);
          }
        } catch { /* duplicate check is best-effort */ }
      }
      if (item) {
        await getDataApi().updateItem(item.id, input);
        if (v.buyPrice !== String(item.buy_price) || v.sellPrice !== String(item.sell_price)) {
          await getDataApi().updateItemCosts(item.id, Number(v.buyPrice), Number(v.sellPrice) || undefined, Number(v.mrp) || undefined);
        }
        onSaved?.(item);
      } else {
        const created = await getDataApi().createItem({ ...input, opening_stock: Number(v.openingStock) || 0 });
        onSaved?.(created);
      }
      onCancel?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save item');
    } finally {
      setBusy(false);
    }
  };

  const uploadPhoto = async (files: FileList | null) => {
    if (!files || !files.length || !item) return;
    const file = files[0];
    try {
      const dataUrl = await compressImage(file);
      const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const path = await getDataApi().uploadPhoto(item.id, dataUrl, name).catch(async () => {
        const { supabase } = await import('../lib/supabase');
        if (!supabase) throw new Error('Supabase is not connected');
        const base64 = dataUrl.split(',')[1];
        const blob = new Blob([base64], { type: 'image/jpeg' });
        const path = `item-photos/${item.id}/${name}`;
        const { error } = await supabase.storage.from('item-photos').upload(path, blob, { upsert: false });
        if (error) throw error;
        return path;
      });
      setV((prev) => ({ ...prev, photoPath: path }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Photo upload failed');
    }
  };

  return (
    <div>
      {error && <ErrorBanner message={error} />}
      {warn && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800 font-semibold mb-4">
          ⚠ {warn}
        </div>
      )}

      <Field label="Item name *">
        <input className="input" value={v.name} onChange={(e) => set('name', e.target.value)} placeholder="Vivo Y91 display" />
      </Field>

      <div className="grid grid-cols-2 gap-3 min-w-0">
        <Field label="Type">
          <select className="input" value={v.type} onChange={(e) => set('type', e.target.value as ItemType)}>
            {TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Category">
          <select className="input" value={v.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">— select —</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
      </div>

      <Field label="Brand">
        <input
          className="input"
          list="item-brands-list"
          value={v.brand}
          onChange={(e) => set('brand', e.target.value)}
          placeholder="Vivo / Oppo / Samsung..."
        />
        <datalist id="item-brands-list">
          {(brands || []).map((b) => <option key={b} value={b} />)}
        </datalist>
      </Field>

      <Field label="Compatible models" hint="Type a model and pick from suggestions — saved as Brand Model. One item can fit many models.">
        <TagInput
          value={v.compatibleModels}
          suggestions={modelNamesState}
          brand={v.brand}
          onChange={(m) => set('compatibleModels', m)}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3 min-w-0">
        <Field label="Quality">
          <select className="input" value={v.quality} onChange={(e) => set('quality', e.target.value as ItemQuality)}>
            {QUALITIES.map((q) => <option key={q}>{q}</option>)}
          </select>
        </Field>
        <Field label="Colour">
          <input className="input" value={v.colour} onChange={(e) => set('colour', e.target.value)} />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3 min-w-0">
        <Field label="Barcode / SKU">
          <input className="input" value={v.barcode} onChange={(e) => set('barcode', e.target.value)} />
        </Field>
        <Field label="Rack / location">
          <input className="input" value={v.rack} onChange={(e) => set('rack', e.target.value)} placeholder="A-12" />
        </Field>
      </div>

      <div className="grid grid-cols-3 gap-3 min-w-0">
        <Field label="Buy price ₹">
          <input type="number" inputMode="decimal" min="0" step="0.01" className="input" value={v.buyPrice} onChange={(e) => set('buyPrice', e.target.value)} />
        </Field>
        <Field label="Sell price ₹">
          <input type="number" inputMode="decimal" min="0" step="0.01" className="input" value={v.sellPrice} onChange={(e) => set('sellPrice', e.target.value)} />
        </Field>
        <Field label="MRP ₹">
          <input type="number" inputMode="decimal" min="0" step="0.01" className="input" value={v.mrp} onChange={(e) => set('mrp', e.target.value)} />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3 min-w-0">
        <Field label="Unit">
          <input className="input" value={v.unit} onChange={(e) => set('unit', e.target.value)} placeholder="pcs" />
        </Field>
        <Field label="Low-stock level">
          <input type="number" inputMode="decimal" min="0" className="input" value={v.lowStockLevel} onChange={(e) => set('lowStockLevel', e.target.value)} />
        </Field>
      </div>

      {!item && (
        <Field label="Opening stock" hint="To add stock to a new item — recorded in the movement ledger">
          <input type="number" inputMode="decimal" min="0" className="input" value={v.openingStock} onChange={(e) => set('openingStock', e.target.value)} />
        </Field>
      )}

      {item?.photo_path && (
        <div className="mb-4">
          <img src={item.photo_path} alt="item" className="w-24 h-24 object-cover rounded-xl border border-slate-200" />
        </div>
      )}
      {item && (
        <label className="block mb-4">
          <span className="label">Item photo</span>
          <input type="file" accept="image/*" capture="environment" onChange={(e) => uploadPhoto(e.target.files)} />
        </label>
      )}

      <Field label="Notes">
        <textarea className="input" rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} />
      </Field>

      {item && (
        <label className="flex items-center gap-2 mb-4">
          <input type="checkbox" checked={v.active} onChange={(e) => set('active', e.target.checked)} className="w-5 h-5" />
          <span className="font-semibold">Active (inactive items are hidden from the list)</span>
        </label>
      )}

      <div className="flex gap-2">
        <Button onClick={submit} disabled={busy} className="flex-1">
          {busy ? 'Saving…' : item ? 'Save changes' : 'Create item'}
        </Button>
        {onCancel && <Button variant="secondary" onClick={onCancel}>Cancel</Button>}
      </div>
    </div>
  );
}
