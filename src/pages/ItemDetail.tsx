import { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, NotebookText, Pencil, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Item, ItemStaff, StockMovement, MovementType } from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { Button, Card, ErrorBanner, Skeleton, EmptyState, Modal, Field } from '../components/ui';
import { ItemForm } from '../components/ItemForm';

function splitList(v: string | undefined): string[] {
  return (v || '').split(',').map((x) => x.trim()).filter(Boolean);
}

const MOVEMENT_LABEL: Record<MovementType, string> = {
  opening: 'Opening stock',
  purchase: 'Purchase in',
  sale: 'Sale',
  used_in_job: 'Job mein use',
  return_in: 'Return in',
  return_to_supplier: 'Supplier ko return',
  adjustment: 'Adjustment',
  damaged: 'Damaged',
};

export function ItemDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const [item, setItem] = useState<Item | ItemStaff | null>(null);
  const [categoriesByType, setCategoriesByType] = useState<Record<string, string[]>>({});
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showEdit, setShowEdit] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustType, setAdjustType] = useState<MovementType>('adjustment');
  const [adjustNote, setAdjustNote] = useState('');

  const load = async () => {
    setError(null);
    try {
      const api = getDataApi();
      const [data, mvs] = await Promise.all([
        isOwner ? api.getItem(id) : api.getItemStaff(id),
        api.itemMovements(id),
      ]);
      setItem(data as Item | ItemStaff);
      setMovements(mvs);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Item failed to load');
    }
  };

  useEffect(() => {
    getDataApi().getSettings()
      .then((s) => setCategoriesByType({
        'Spare part': splitList(s.item_cat_spare),
        'Accessory': splitList(s.item_cat_accessory),
        'Tool': splitList(s.item_cat_tool),
        'Other': splitList(s.item_cat_other),
      }))
      .catch(() => {});
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isOwner]);

  const applyAdjustment = async () => {
    setError(null);
    const qty = Number(adjustQty);
    if (!qty || qty === 0) { setError('Enter quantity'); return; }
    if (!adjustNote.trim()) { setError('Reason/note is required'); return; }
    try {
      const api = getDataApi();
      if (isOwner) {
        await api.listItems({}); // noop ensure api
        // owner-only: direct RPC via apply_stock_movement — supabase RPC access
        const { supabase } = await import('../lib/supabase');
        if (!supabase) throw new Error('Supabase is not connected');
        const { error: rpcErr } = await supabase.rpc('apply_stock_movement', {
          p_item_id: id, p_qty_change: qty, p_movement_type: adjustType,
          p_note: adjustNote.trim(),
        });
        if (rpcErr) throw rpcErr;
      }
      setAdjustOpen(false);
      setAdjustQty('');
      setAdjustNote('');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Adjustment failed');
    }
  };

  const fmt = (n: number | null | undefined) => `₹${Number(n || 0).toFixed(2)}`;

  if (!item && !error) return <div className="max-w-3xl mx-auto px-4 pt-4"><Skeleton className="h-32" /></div>;

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => navigate(-1)} className="text-sm font-semibold text-brand-700">← Back</button>
        {isOwner && item && (
          <Button size="sm" variant="secondary" onClick={() => setShowEdit(true)}><Pencil size={14} className="inline" />️ Edit</Button>
        )}
      </div>

      {error && <ErrorBanner message={error} />}

      {item && (
        <>
          <Card className="mb-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-extrabold">{item.item_code}</h1>
                  {item.stock_qty <= item.low_stock_level && (
                    <span className="badge badge-waiting_part"><AlertTriangle size={16} className="inline" /> Low stock</span>
                  )}
                  {item.stock_qty === 0 && <span className="badge badge-not_repairable"><X size={14} className="inline" /> Out</span>}
                </div>
                <p className="font-bold text-lg mt-1">{item.name}</p>
                <p className="text-sm text-slate-500">{item.type}{item.category ? ` · ${item.category}` : ''} · {item.quality}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-3xl font-extrabold">{item.stock_qty}</p>
                <p className="text-xs text-slate-400">{item.unit} available</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4 text-sm">
              <Info label="Brand" value={item.brand || '—'} />
              <Info label="Colour" value={item.colour || '—'} />
              <Info label="Rack / location" value={item.rack || '—'} />
              <Info label="Barcode / SKU" value={item.barcode || '—'} />
              <Info label="Unit" value={item.unit} />
              <Info label="Low-stock level" value={String(item.low_stock_level)} />
              {isOwner ? (
                <>
                  <Info label="Buy price" value={fmt((item as Item).buy_price)} />
                  <Info label="Sell price" value={fmt(item.sell_price)} />
                  <Info label="MRP" value={fmt(item.mrp)} />
                </>
              ) : (
                <>
                  <Info label="Sell price" value={fmt(item.sell_price)} />
                  <Info label="MRP" value={fmt(item.mrp)} />
                </>
              )}
            </div>

            {item.compatible_models.length > 0 && (
              <div className="mt-4">
                <p className="label">Compatible models</p>
                <div className="flex flex-wrap gap-2">
                  {item.compatible_models.map((m) => (
                    <span key={m} className="chip chip-off">{m}</span>
                  ))}
                </div>
              </div>
            )}

            {item.notes && <p className="text-sm text-slate-600 mt-3 bg-slate-50 rounded-xl p-3"><NotebookText size={14} className="inline" /> {item.notes}</p>}
          </Card>

          {isOwner && (
            <div className="flex gap-2 mb-4">
              <Button size="sm" onClick={() => setAdjustOpen(true)}>↕ Adjust Stock</Button>
              <Link to="/purchases/new"><Button size="sm" variant="secondary">＋ Purchase entry</Button></Link>
            </div>
          )}

          <h2 className="font-bold mb-2">Stock ledger</h2>
          <Card>
            {movements.length === 0 ? (
              <EmptyState icon={<BookOpen size={20} />} title="No movement yet" sub="Purchase ya adjustment ke baad ledger dikhegi" />
            ) : (
              <div className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm">
                        {MOVEMENT_LABEL[m.movement_type] || m.movement_type}
                        <span className={`font-extrabold ml-2 ${m.qty_change > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {m.qty_change > 0 ? '+' : ''}{m.qty_change}
                        </span>
                      </p>
                      <p className="text-xs text-slate-400">{new Date(m.created_at).toLocaleString('en-IN')}</p>
                      {m.note && <p className="text-xs text-slate-500 truncate">{m.note}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {showEdit && item && (
        <Modal title="Edit item" onClose={() => setShowEdit(false)}>
          <ItemForm
            item={item as Item}
            categoriesByType={categoriesByType}
            onCancel={() => setShowEdit(false)}
            onSaved={() => { setShowEdit(false); load(); }}
          />
        </Modal>
      )}

      {adjustOpen && (
        <Modal title="Adjust stock (owner only)" onClose={() => setAdjustOpen(false)}>
          <div className="mb-4">
            <p className="text-sm text-slate-600">A reason is required for stock — every adjustment shows in the ledger.</p>
          </div>
          <ErrorBanner message={error || ''} />
          <Field label="Qty (negative = reduce)">
            <input type="number" className="input" value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} placeholder="+5 ya -2" />
          </Field>
          <Field label="Type">
            <select className="input" value={adjustType} onChange={(e) => setAdjustType(e.target.value as MovementType)}>
              <option value="adjustment">Adjustment</option>
              <option value="damaged">Damaged</option>
              <option value="return_in">Return in</option>
            </select>
          </Field>
          <Field label="Reason / note *">
            <textarea className="input" rows={2} value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button onClick={applyAdjustment}>Apply</Button>
            <Button variant="secondary" onClick={() => setAdjustOpen(false)}>Cancel</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-400">{label}</p>
      <p className="font-semibold">{value}</p>
    </div>
  );
}
