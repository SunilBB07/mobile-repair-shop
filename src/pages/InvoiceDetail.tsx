import { useShop } from '../lib/shop';
import { useEffect, useState } from 'react';
import { ClipboardList, MessageCircle, Printer, Wallet, X } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Invoice, InvoiceLine, Payment, Return } from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { money, fmtDate, amountInWords, PAYMENT_MODE_LABEL } from '../lib/format';
import { Button, Card, Badge, Spinner, ErrorBanner, EmptyState, Modal, Field, ResponsiveTable } from '../components/ui';
import { getSender } from '../lib/whatsapp';

/** A4 / thermal invoice print — CSS print ke through (browser print dialog) */
function InvoicePrint({ inv, lines }: { inv: Invoice; lines: InvoiceLine[] }) {
  const shop = useShop();
  return (
    <div id="print-area" className="print-area">
      <div className="flex justify-between items-start border-b-2 border-black pb-2">
        <div>
          <div className="text-lg font-extrabold">{shop.shop_name}</div>
          <div className="text-xs">{shop.shop_address}<br />{shop.shop_phone}</div>
          {shop.shop_logo && <img src={shop.shop_logo} alt="Shop logo" className="h-10" />}
        </div>
        <div className="text-right text-xs">
          <div className="font-bold">{inv.invoice_no}</div>
          <div>{fmtDate(inv.billed_on)}</div>
        </div>
      </div>
      <div className="text-xs mt-2 flex justify-between">
        <div>
          <b>Customer:</b> {inv.customer_name || 'Walk-in'}{' '}
          <b>Mob:</b> {inv.customer_mobile || '-'}
        </div>
        <div className="text-right">
          {inv.type === 'job' ? <>Job: {jobNoPlaceholder()}</> : <>Counter sale</>}
        </div>
      </div>
      <ResponsiveTable
        columns={[
          {
            key: 'desc',
            label: 'Item / Service',
            primary: true,
            render: (l) => (
              <span>
                {l.description}
                {l.warranty_days > 0 && <div className="text-[10px] text-slate-500">Warranty: {l.warranty_days} din</div>}
              </span>
            ),
          },
          { key: 'qty', label: 'Qty', render: (l) => <span className="text-center block">{l.qty}</span> },
          { key: 'rate', label: 'Rate', align: 'right', render: (l) => money(l.rate) },
          { key: 'amount', label: 'Amount', align: 'right', render: (l) => money(l.line_total) },
        ]}
        rows={lines}
      />
      <div className="text-xs mt-2 space-y-0.5">
        <div className="flex justify-between"><span>Subtotal</span><span>{money(inv.line_total)}</span></div>
        {inv.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>- {money(inv.discount)}</span></div>}
        {inv.round_off !== 0 && <div className="flex justify-between"><span>Round off</span><span>{money(inv.round_off)}</span></div>}
        {inv.gst_enabled && (
          <div className="flex justify-between">
            <span>GST {inv.gst_rate}%</span><span>{money(inv.gst_amount)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-base border-t border-black pt-1">
          <span>Total</span><span>{money(inv.total)}</span>
        </div>
        <div className="flex justify-between">
          <span>Paid</span><span>{money(inv.paid_amount)}</span>
        </div>
        <div className="flex justify-between font-bold">
          <span>Bakaya (due)</span><span>{money(inv.balance_due)}</span>
        </div>
        <div className="pt-1 text-[10px]">{amountInWords(inv.total)}</div>
      </div>
      {inv.gst_enabled ? (
        inv.gstin ? (
          <div className="text-[10px] mt-2">GSTIN: {inv.gstin}</div>
        ) : (
          <div className="text-[10px] mt-2">Bill of Supply — GST is applied but GSTIN is not registered</div>
        )
      ) : (
        <div className="text-[10px] mt-2">GST is not applied</div>
      )}
    </div>
  );
}

function jobNoPlaceholder(): string {
  return '-';
}

export function InvoiceDetailPage() {
  const shop = useShop();
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const nav = useNavigate();
  const isOwner = user?.role === 'owner';
  const [inv, setInv] = useState<Invoice | null>(null);
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [returns, setReturns] = useState<Return[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [payMode, setPayMode] = useState<'cash' | 'upi' | 'card' | 'bank'>('cash');
  const [payAmount, setPayAmount] = useState('');
  const [upiRef, setUpiRef] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returnMode, setReturnMode] = useState<'cash' | 'credit'>('credit');
  const [waMsg, setWaMsg] = useState('');

  const load = async () => {
    try {
      const api = getDataApi();
      const [i, ls, pms, rns] = await Promise.all([
        api.getInvoice(id!),
        api.invoiceLines(id!),
        api.invoicePayments(id!),
        api.invoiceReturns(id!),
      ]);
      setInv(i);
      setLines(ls);
      setPayments(pms);
      setReturns(rns);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bill failed to load');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  const doPrint = () => window.print();

  const sendWa = async () => {
    const msg = [
      `*${inv!.invoice_no}*`,
      `Khatedar: ${inv!.customer_name || 'Walk-in'}`,
      `Samay: ${fmtDate(inv!.billed_on)}`,
      `Total amount: ${money(inv!.total)}`,
      inv!.balance_due > 0 ? `Bakaya: ${money(inv!.balance_due)}` : 'Bakaya: 0',
      `Paid: ${money(inv!.paid_amount)}`,
      '---',
      `Thanks — ${shop.shop_name}`,
    ].join('\n');
    try {
      await getSender().send(inv!.customer_mobile || '9XXXXXXXXX', msg);
    } catch (e) {
      setWaMsg(e instanceof Error ? e.message : 'Could not open WhatsApp');
    }
  };

  const doPay = async () => {
    const amt = Number(payAmount);
    if (!amt || amt <= 0) { setError('Enter the amount'); return; }
    if (amt > inv!.balance_due) { setError(`Payment is more than due — balance ${money(inv!.balance_due)}`); return; }
    try {
      await getDataApi().recordPayment(id!, { mode: payMode, amount: amt, upiRef: upiRef || undefined });
      setPayOpen(false);
      setPayAmount('');
      setUpiRef('');
      setError(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not record payment');
    }
  };

  const doCancel = async () => {
    if (!cancelReason.trim()) { setError('Cancel reason likhein'); return; }
    try {
      await getDataApi().cancelInvoice(id!, cancelReason.trim());
      setCancelOpen(false);
      setCancelReason('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cancel failed');
    }
  };

  const doReturn = async () => {
    if (!returnReason.trim()) { setError('Return reason likhein'); return; }
    try {
      const itemLines = lines.filter((l) => l.line_type === 'item' && l.item_id);
      await getDataApi().createReturn(id!, {
        lines: itemLines.map((l) => ({ item_id: l.item_id!, qty: 1 })),
        reason: returnReason.trim(),
        mode: returnMode,
      });
      setReturnOpen(false);
      setReturnReason('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Return failed');
    }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Spinner label="Loading bill…" /></div>;
  if (!inv) return (
    <div className="p-4">
      <ErrorBanner message={error || 'Bill not found'} />
      <Button onClick={() => nav(-1)}>Back</Button>
    </div>
  );

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-3 no-print">
        <div>
          <h1 className="text-lg font-extrabold">{inv.invoice_no}</h1>
          <div className="text-xs text-slate-500">{inv.type === 'job' ? 'Job bill' : 'Counter sale'} · {fmtDate(inv.billed_on)}</div>
        </div>
        <Badge status={inv.status}>{inv.status === 'final' ? 'Final' : 'Cancelled'}</Badge>
      </div>

      {error && <ErrorBanner message={error} />}
      {waMsg && <ErrorBanner message={waMsg} />}

      <Card className="no-print">
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div><span className="text-slate-500">Customer:</span> <b>{inv.customer_name || 'Walk-in'}</b></div>
          <div><span className="text-slate-500">Mobile:</span> {inv.customer_mobile || '-'}</div>
          <div><span className="text-slate-500">Kul:</span> {money(inv.total)}</div>
          <div><span className="text-slate-500">Paid:</span> {money(inv.paid_amount)}</div>
          <div className="col-span-2"><span className="text-slate-500">Bakaya:</span> <b>{money(inv.balance_due)}</b></div>
        </div>

        {inv.status === 'final' && (
          <div className="flex flex-wrap gap-2 mt-3">
            <Button size="sm" onClick={doPrint}><Printer size={14} className="inline" /> Print bill</Button>
            <Button size="sm" variant="secondary" onClick={sendWa}><MessageCircle size={14} className="inline" /> WhatsApp bill</Button>
            {inv.balance_due > 0 && <Button size="sm" onClick={() => setPayOpen(true)}><Wallet size={16} className="inline" /> Payment len</Button>}
            {isOwner && <>
              <Button size="sm" variant="secondary" onClick={() => setReturnOpen(true)}>↩ Return</Button>
              <Button size="sm" variant="danger" onClick={() => setCancelOpen(true)}><X size={14} className="inline" /> Cancel</Button>
            </>}
          </div>
        )}
        {inv.status === 'cancelled' && inv.cancel_reason && (
          <div className="mt-3 text-sm text-rose-700 bg-rose-50 p-2 rounded">Cancel reason: {inv.cancel_reason}</div>
        )}
      </Card>

      <Card className="mt-3 no-print">
        <h2 className="font-bold text-sm mb-2">Kharch / lines</h2>
        {lines.length === 0 ? <EmptyState icon={<ClipboardList size={20} />} title="No lines" /> : (
          <ResponsiveTable
            columns={[
              {
                key: 'desc',
                label: 'Item / Service',
                primary: true,
                render: (l) => (
                  <span>
                    {l.description}
                    {l.line_type !== 'item' && <span className="text-xs text-slate-400"> · {l.line_type}</span>}
                  </span>
                ),
              },
              { key: 'qty', label: 'Qty', render: (l) => <span className="text-center block">{l.qty}</span> },
              { key: 'rate', label: 'Rate', align: 'right', render: (l) => money(l.rate) },
              { key: 'amount', label: 'Amount', align: 'right', render: (l) => <span className="font-semibold">{money(l.line_total)}</span> },
            ]}
            rows={lines}
          />
        )}
        <div className="text-sm mt-2 space-y-0.5">
          <div className="flex justify-between"><span>Subtotal</span><span>{money(inv.line_total)}</span></div>
          {inv.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>- {money(inv.discount)}</span></div>}
          {inv.gst_enabled && <div className="flex justify-between"><span>GST {inv.gst_rate}%</span><span>{money(inv.gst_amount)}</span></div>}
          <div className="flex justify-between font-bold"><span>Total</span><span>{money(inv.total)}</span></div>
        </div>
      </Card>

      <Card className="mt-3 no-print">
        <h2 className="font-bold text-sm mb-2">Payments ({payments.length})</h2>
        {payments.length === 0 ? <div className="text-sm text-slate-500">No payments</div> : (
          <div className="space-y-1 text-sm">
            {payments.map((p) => (
              <div key={p.id} className="flex justify-between border-b border-slate-100 last:border-0 py-1">
                <span>{PAYMENT_MODE_LABEL[p.mode]} {p.receipt_no}{p.upi_ref ? ` · ${p.upi_ref}` : ''}</span>
                <span className="font-semibold">{money(p.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {returns.length > 0 && (
        <Card className="mt-3 no-print">
          <h2 className="font-bold text-sm mb-2">Returns</h2>
          {returns.map((r) => (
            <div key={r.id} className="text-sm py-1 border-b border-slate-100 last:border-0">
              <b>{r.credit_no}</b> · {r.reason} · {PAYMENT_MODE_LABEL[r.refund_mode as 'cash']} {money(r.refund_amount)}
            </div>
          ))}
        </Card>
      )}

      {/* Print area — screen pe preview, print pe full page */}
      <div className="mt-4">
        <InvoicePrint inv={inv} lines={lines} />
      </div>

      {/* Payment modal */}
      {payOpen && (
      <Modal title="Record payment" onClose={() => setPayOpen(false)}>
        <Field label="Payment mode">
          <select value={payMode} onChange={(e) => setPayMode(e.target.value as typeof payMode)} className="input">
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="bank">Bank</option>
          </select>
        </Field>
        <Field label="Amount" hint={`Bakaya: ${money(inv.balance_due)}`}>
          <input type="number" className="input" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="0" />
        </Field>
        {payMode === 'upi' && (
          <Field label="UPI reference (optional)">
            <input className="input" value={upiRef} onChange={(e) => setUpiRef(e.target.value)} />
          </Field>
        )}
        <div className="flex gap-2">
          <Button onClick={doPay}>Confirm payment</Button>
          <Button variant="secondary" onClick={() => setPayOpen(false)}>Cancel</Button>
        </div>
      </Modal>
      )}

      {/* Cancel modal */}
      {cancelOpen && (
      <Modal title="Cancel bill" onClose={() => setCancelOpen(false)}>
        <p className="text-sm text-slate-500">The bill will be cancelled — stock and payments will be reversed. The bill stays visible (as Cancelled).</p>
        <Field label="Reason (required)">
          <textarea className="input" rows={3} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Kaaran likhein..." />
        </Field>
        <div className="flex gap-2">
          <Button variant="danger" onClick={doCancel}>Cancel Bill</Button>
          <Button variant="secondary" onClick={() => setCancelOpen(false)}>Back</Button>
        </div>
      </Modal>
      )}

      {/* Return modal */}
      {returnOpen && (
      <Modal title="Return" onClose={() => setReturnOpen(false)}>
        <p className="text-sm text-slate-500">Returning will bring the stock back. Returning 1 qty of the first line.</p>
        <Field label="Reason (required)">
          <textarea className="input" rows={3} value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="Kaaran likhein..." />
        </Field>
        <Field label="Refund mode">
          <select className="input" value={returnMode} onChange={(e) => setReturnMode(e.target.value as typeof returnMode)}>
            <option value="credit">Credit (reduce balance)</option>
            <option value="cash">Cash refund</option>
          </select>
        </Field>
        <div className="flex gap-2">
          <Button onClick={doReturn}>Return</Button>
          <Button variant="secondary" onClick={() => setReturnOpen(false)}>Back</Button>
        </div>
      </Modal>
      )}
    </div>
  );
}
