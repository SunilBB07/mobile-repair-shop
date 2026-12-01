import { seedDemo } from './demo';
import { SHOP_DEFAULTS } from './shop-defaults';
import type {
  Job, JobInput, JobStatus, JobHistoryEntry, Customer,
  Item, ItemStaff, ItemInput, ItemFilters, ItemFacet, ItemDuplicateResult, StockMovement, Supplier, SupplierSummary,
  Purchase, SupplierPayment, DashboardStats, LowStockItem, ImportResult, PurchaseItemInput,
  Invoice, InvoiceLine, Payment, Return, ReturnLine, DueEntry, DayCloseSummary, BillingStats,
  BillInput, BillPaymentMode, ReturnMode, InvoiceType,
  CustomerTag, Expense, ExpenseCategory, CustomerDetail,
  SalesReportRow, ProfitReport, RepairsReport, StockReport,
  PurchasesReport, CustomerDueRow, ExpenseReportRow,
} from './types';
import { supabase, IS_MOCK, photoPath, sigPath } from './supabase';
import { istToday } from './format';

export interface DataApi {
  listJobs(): Promise<Job[]>;
  getJob(id: string): Promise<Job>;
  createJob(input: JobInput): Promise<Job>;
  createJobWithCustomer(input: JobInput & { customerMobile: string; customerAddress?: string | null }): Promise<Job>;
  updateJob(id: string, input: Partial<Job>): Promise<Job>;
  deleteJob(id: string): Promise<void>;
  setJobStatus(id: string, status: JobStatus, note?: string): Promise<Job>;
  getJobHistory(id: string): Promise<JobHistoryEntry[]>;
  nextJobNo(): Promise<string>;

  listCustomers(): Promise<Customer[]>;
  searchCustomers(q: string): Promise<Customer[]>;
  createCustomer(input: Pick<Customer, 'name' | 'mobile' | 'address'>): Promise<Customer>;
  updateCustomer(id: string, input: Partial<Pick<Customer, 'name' | 'mobile' | 'address'>>): Promise<Customer>;

  setJobLock(jobId: string, pattern: string): Promise<void>;
  getJobLock(jobId: string): Promise<string | null>;
  regenTrackingToken(jobId: string): Promise<string>;

  getSettings(): Promise<Record<string, string>>;
  saveSetting(key: string, value: string): Promise<void>;

  uploadPhoto(jobId: string, dataUrl: string, name: string): Promise<string>;
  deletePhoto(path: string): Promise<void>;
  uploadSignature(jobId: string, dataUrl: string, name: string): Promise<string>;

  /* ---- Phase 3: Inventory ---- */
  listItems(opts: ItemFilters): Promise<Item[]>;
  listItemsStaff(opts: ItemFilters): Promise<ItemStaff[]>;
  itemFacetCounts(type: string, category?: string): Promise<ItemFacet[]>;
  itemModelNames(): Promise<string[]>;
  checkItemDuplicate(input: { type: string; category?: string; brand?: string; models: string[]; excludeId?: string }): Promise<ItemDuplicateResult>;
  getItem(id: string): Promise<Item>;
  getItemStaff(id: string): Promise<ItemStaff>;
  createItem(input: ItemInput): Promise<Item>;
  updateItem(id: string, input: Partial<ItemInput>): Promise<void>;
  updateItemCosts(id: string, buyPrice?: number, sellPrice?: number, mrp?: number): Promise<void>;
  itemMovements(itemId: string): Promise<StockMovement[]>;
  nextItemNo(): Promise<string>;
  itemPhotoSrc(path: string): Promise<string>;
  importItems(rows: Record<string, unknown>[]): Promise<ImportResult[]>;

  /* ---- Phase 3: Suppliers & Purchases ---- */
  createSupplier(input: Pick<Supplier, 'name' | 'shop_name' | 'mobile' | 'whatsapp' | 'city' | 'gstin' | 'notes'>): Promise<Supplier>;
  listSuppliers(): Promise<Supplier[]>;
  supplierSummary(supplierId: string): Promise<SupplierSummary>;
  supplierPurchases(supplierId: string, limit?: number): Promise<Purchase[]>;
  addSupplierPayment(input: { supplierId: string; amount: number; mode: string; paidOn: string; note?: string }): Promise<SupplierPayment>;
  createPurchase(input: {
    supplierId: string; billNo: string; purchasedOn: string;
    extraCharges: number; discount: number; paidAmount: number;
    billPhotoPath?: string | null;
    items: PurchaseItemInput[];
  }): Promise<Purchase>;
  cancelPurchase(purchaseId: string): Promise<void>;
  lowStockItems(): Promise<LowStockItem[]>;
  dashboardStats(): Promise<DashboardStats>;
  dashboardStatsStaff(): Promise<DashboardStats>;
  uploadBillPhoto(purchaseId: string, dataUrl: string, name: string): Promise<string>;
  deleteBillPhoto(path: string): Promise<void>;
  supplierPayments(supplierId: string): Promise<SupplierPayment[]>;

  /* ---- Phase 4: Billing, Counter Sale & Dues ---- */
  createJobInvoice(jobId: string, input: BillInput): Promise<Invoice>;
  createCounterSale(input: BillInput & { customerName?: string; customerMobile?: string }): Promise<Invoice>;
  listInvoices(opts: { type?: InvoiceType; status?: string; q?: string; limit?: number }): Promise<Invoice[]>;
  getInvoice(id: string): Promise<Invoice>;
  invoiceLines(invoiceId: string): Promise<InvoiceLine[]>;
  invoicePayments(invoiceId: string): Promise<Payment[]>;
  recordPayment(invoiceId: string, input: { mode: BillPaymentMode; amount: number; upiRef?: string }): Promise<Payment>;
  invoiceReturns(invoiceId: string): Promise<Return[]>;
  createReturn(invoiceId: string, input: { lines: ReturnLine[]; reason: string; mode: ReturnMode }): Promise<Return>;
  cancelInvoice(invoiceId: string, reason: string): Promise<Invoice>;
  markJobDelivered(jobId: string, reason?: string): Promise<Job>;
  getDues(): Promise<DueEntry[]>;
  getDayClose(): Promise<DayCloseSummary>;
  billingStats(): Promise<BillingStats>;
  getMyPermissions(): Promise<string[]>;

  /* ---- Phase 5: Customers (full) ---- */
  listCustomersFull(opts: { q?: string; sort?: 'recent' | 'highest_due' | 'visits' }): Promise<Customer[]>;
  getCustomerDetail(id: string): Promise<CustomerDetail>;
  createCustomerFull(input: { name: string; mobile: string; altMobile?: string | null; area?: string | null; notes?: string | null; tag: CustomerTag }): Promise<Customer>;
  updateCustomerFull(id: string, input: { name?: string; mobile?: string; altMobile?: string | null; area?: string | null; notes?: string | null; tag?: CustomerTag }): Promise<Customer>;
  softDeleteCustomer(id: string, reason?: string): Promise<void>;
  mergeCustomers(keepId: string, mergeId: string, reason?: string): Promise<{ ok: boolean; keep: string; merged: string }>;
  customerDueTotal(id: string): Promise<number>;

  /* ---- Phase 5: Expenses ---- */
  listExpenses(opts: { from?: string | null; to?: string | null; category?: string; mode?: string }): Promise<Expense[]>;
  expenseTotals(opts: { from?: string | null; to?: string | null }): Promise<{ category: string; total: number; cash: number; upi: number; bank: number }[]>;
  createExpense(input: { expenseDate: string; category: string; amount: number; mode: 'cash' | 'upi' | 'bank'; note?: string | null; billPhotoPath?: string | null }): Promise<Expense>;
  updateExpense(id: string, input: { expenseDate?: string; category?: string; amount?: number; mode?: 'cash' | 'upi' | 'bank'; note?: string | null; billPhotoPath?: string | null }): Promise<Expense>;
  softDeleteExpense(id: string, reason?: string): Promise<void>;
  todayCashExpenses(): Promise<number>;
  listExpenseCategories(): Promise<ExpenseCategory[]>;
  updateExpenseCategories(categories: { name: string; sort_order: number; active: boolean }[]): Promise<void>;

  /* ---- Phase 5: Reports (owner only) ---- */
  reportSales(from: string, to: string): Promise<SalesReportRow[]>;
  reportProfit(from: string, to: string): Promise<ProfitReport>;
  reportRepairs(from: string, to: string): Promise<RepairsReport>;
  reportStock(): Promise<StockReport>;
  reportPurchases(from: string, to: string): Promise<PurchasesReport>;
  reportCustomerDues(): Promise<CustomerDueRow[]>;
  reportExpenses(from: string, to: string): Promise<ExpenseReportRow[]>;
}

const err = (e: unknown, fallback = 'An error occurred, please try again'): Error => {
  // Supabase PostgrestError is a plain object — String(e) yields "[object Object]"
  const anyE = e as { message?: unknown; details?: unknown; hint?: unknown } | null | undefined;
  if (anyE && typeof anyE === 'object') {
    const parts: string[] = [];
    if (anyE.message) parts.push(String(anyE.message));
    if (anyE.details) parts.push(String(anyE.details));
    if (anyE.hint) parts.push(String(anyE.hint));
    const msg = parts.filter(Boolean).join(' — ');
    if (msg) return new Error(msg);
  }
  if (e instanceof Error && e.message) return new Error(e.message);
  const msg = String(e);
  return new Error(msg && msg !== '[object Object]' ? msg : fallback);
};

/* =====================================================================
 * SUPABASE IMPLEMENTATION
 * ===================================================================== */
export class SupabaseDataApi implements DataApi {
  async listJobs(): Promise<Job[]> {
    const { data, error } = await supabase!.from('jobs').select('*').order('created_at', { ascending: false });
    if (error) throw err(error, 'Could not load Jobs');
    return data as Job[];
  }

  async getJob(id: string): Promise<Job> {
    const { data, error } = await supabase!.from('jobs').select('*').eq('id', id).maybeSingle();
    if (error) throw err(error, 'Could not load Job');
    if (!data) throw new Error('Job not found');
    return data as Job;
  }

  async nextJobNo(): Promise<string> {
    const { data, error } = await supabase!.rpc('next_job_no');
    if (error) throw err(error, 'Could not generate Job no');
    return data as string;
  }

  async createJob(input: JobInput): Promise<Job> {
    const jobNo = await this.nextJobNo();
    const { data, error } = await supabase!.from('jobs').insert({
      job_no: jobNo,
      customer_id: input.customer_id ?? null,
      customer_name: input.customer_name,
      customer_mobile: input.customer_mobile,
      brand: input.brand ?? null,
      model: input.model ?? null,
      colour: input.colour ?? null,
      imei1: input.imei1 ?? null,
      imei2: input.imei2 ?? null,
      problems: input.problems ?? '',
      device_condition: input.device_condition ?? {},
      accessories: input.accessories ?? [],
      estimate: input.estimate ?? 0,
      advance: input.advance ?? 0,
      expected_delivery: input.expected_delivery ?? null,
      technician: input.technician ?? null,
      internal_note: input.internal_note ?? null,
      warranty_days: input.warranty_days ?? 0,
      status: 'received',
    }).select('*').single();
    if (error) throw err(error, 'Could not save Job');
    return data as Job;
  }

  async createJobWithCustomer(input: JobInput & { customerMobile: string; customerAddress?: string | null }): Promise<Job> {
    const { data, error } = await supabase!.rpc('create_job_with_customer', {
      p_customer_name: input.customer_name,
      p_customer_mobile: input.customerMobile,
      p_customer_address: input.customerAddress ?? null,
      p_brand: input.brand ?? null,
      p_model: input.model ?? null,
      p_colour: input.colour ?? null,
      p_imei1: input.imei1 ?? null,
      p_imei2: input.imei2 ?? null,
      p_problems: input.problems ?? '',
      p_device_condition: input.device_condition ?? {},
      p_accessories: input.accessories ?? [],
      p_estimate: input.estimate ?? 0,
      p_advance: input.advance ?? 0,
      p_expected_delivery: input.expected_delivery ?? null,
      p_technician: input.technician ?? null,
      p_internal_note: input.internal_note ?? null,
      p_warranty_days: input.warranty_days ?? 30,
    });
    if (error) throw err(error, 'Could not save Job');
    return data as Job;
  }

  async updateJob(id: string, input: Partial<JobInput>): Promise<Job> {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const [k, v] of Object.entries(input)) {
      if (v !== undefined) patch[k] = v;
    }
    const { data, error } = await supabase!.from('jobs').update(patch).eq('id', id).select('*').single();
    if (error) throw err(error, 'Could not update Job');
    return data as Job;
  }

  async deleteJob(id: string): Promise<void> {
    // RLS allows only the owner to delete — staff are blocked by the DB itself
    const { error } = await supabase!.from('jobs').delete().eq('id', id);
    if (error) throw err(error, 'Cannot delete (only the owner can delete)');
  }

  async setJobStatus(id: string, status: JobStatus, note = ''): Promise<Job> {
    const { data, error } = await supabase!.rpc('set_job_status', { job_id: id, new_status: status, note });
    if (error) throw err(error, 'Could not change status');
    return data as Job;
  }

  async getJobHistory(id: string): Promise<JobHistoryEntry[]> {
    const { data, error } = await supabase!
      .from('job_history').select('*').eq('job_id', id).order('created_at', { ascending: false });
    if (error) throw err(error, 'Could not load history');
    return data as JobHistoryEntry[];
  }

  async listCustomers(): Promise<Customer[]> {
    const { data, error } = await supabase!.from('customers').select('*').order('name');
    if (error) throw err(error, 'Could not load Customers');
    return data as Customer[];
  }

  async searchCustomers(q: string): Promise<Customer[]> {
    const { data, error } = await supabase!.rpc('search_customers', { q });
    if (error) throw err(error, 'Customer search failed');
    return data as Customer[];
  }

  async createCustomer(input: Pick<Customer, 'name' | 'mobile' | 'address'>): Promise<Customer> {
    const { data, error } = await supabase!.from('customers').insert(input).select('*').single();
    if (error) throw err(error, 'Could not save Customer');
    return data as Customer;
  }

  async updateCustomer(id: string, input: Partial<Pick<Customer, 'name' | 'mobile' | 'address'>>): Promise<Customer> {
    const { data, error } = await supabase!.from('customers').update(input).eq('id', id).select('*').single();
    if (error) throw err(error, 'Could not update Customer');
    return data as Customer;
  }

  async setJobLock(jobId: string, pattern: string): Promise<void> {
    const { error } = await supabase!.rpc('set_job_lock', { job_id: jobId, pattern });
    if (error) throw err(error, 'Could not save Lock');
  }

  async getJobLock(jobId: string): Promise<string | null> {
    const { data, error } = await supabase!.rpc('get_job_lock', { job_id: jobId });
    if (error) throw err(error, 'Could not load Lock');
    return (data as string) || null;
  }

  async regenTrackingToken(id: string): Promise<string> {
    const { data, error } = await supabase!.rpc('regen_tracking_token', { p_job_id: id });
    if (error) throw err(error, 'Could not change link');
    return data as string;
  }

  async getSettings(): Promise<Record<string, string>> {
    const { data, error } = await supabase!.rpc('get_settings');
    if (error) throw err(error, 'Could not load Settings');
    const out: Record<string, string> = {};
    for (const row of data as { key: string; value: string }[]) out[row.key] = row.value;
    return { ...SHOP_DEFAULTS, ...out };
  }

  async saveSetting(key: string, value: string): Promise<void> {
    const { error } = await supabase!.rpc('set_settings', { k: key, v: value });
    if (error) throw err(error, 'Could not save Setting');
  }

  async uploadPhoto(jobId: string, dataUrl: string, name: string): Promise<string> {
    const base64 = dataUrl.split(',')[1];
    const path = photoPath(jobId, name);
    const blob = new Blob([base64], { type: 'image/jpeg' });
    const { error } = await supabase!.storage.from('job-photos').upload(path, blob, { upsert: false });
    if (error) throw err(error, 'Photo upload failed');
    return path;
  }

  async deletePhoto(path: string): Promise<void> {
    const { error } = await supabase!.storage.from('job-photos').remove([path]);
    if (error) throw err(error, 'Could not delete Photo');
  }

  async uploadSignature(jobId: string, dataUrl: string, name: string): Promise<string> {
    const base64 = dataUrl.split(',')[1];
    const path = sigPath(jobId, name);
    const blob = new Blob([base64], { type: 'image/jpeg' });
    const { error } = await supabase!.storage.from('signatures').upload(path, blob, { upsert: false });
    if (error) throw err(error, 'Signature upload failed');
    return path;
  }

  /* ---- Phase 3: Inventory ---- */
  async listItems(opts: ItemFilters): Promise<Item[]> {
    const { data, error } = await supabase!.rpc('list_items', {
      p_search: opts.q ?? '', p_type: opts.type ?? '', p_category: opts.category ?? '',
      p_brand: opts.brand ?? '', p_model: opts.model ?? '', p_quality: opts.quality ?? '',
      p_low_only: opts.lowOnly ?? false, p_out_only: opts.outOnly ?? false,
      p_page: opts.page ?? 1, p_limit: opts.limit ?? 50,
    });
    if (error) throw err(error, 'Could not load Items');
    return data as Item[];
  }

  async listItemsStaff(opts: ItemFilters): Promise<ItemStaff[]> {
    const { data, error } = await supabase!.rpc('list_items_staff', {
      p_search: opts.q ?? '', p_type: opts.type ?? '', p_category: opts.category ?? '',
      p_brand: opts.brand ?? '', p_model: opts.model ?? '', p_quality: opts.quality ?? '',
      p_low_only: opts.lowOnly ?? false, p_out_only: opts.outOnly ?? false,
      p_page: opts.page ?? 1, p_limit: opts.limit ?? 50,
    });
    if (error) throw err(error, 'Could not load Items');
    return data as ItemStaff[];
  }

  async itemFacetCounts(type: string, category?: string): Promise<ItemFacet[]> {
    const { data, error } = await supabase!.rpc('item_facet_counts', {
      p_type: type ?? '', p_category: category ?? '',
    });
    if (error) throw err(error, 'Could not load counts');
    return data as ItemFacet[];
  }

  async itemModelNames(): Promise<string[]> {
    const { data, error } = await supabase!.rpc('item_model_names');
    if (error) throw err(error, 'Could not load models');
    return (data as { model: string }[]).map((r) => r.model);
  }

  async checkItemDuplicate(input: { type: string; category?: string; brand?: string; models: string[]; excludeId?: string }): Promise<ItemDuplicateResult> {
    const { data, error } = await supabase!.rpc('item_duplicate_check', {
      p_type: input.type ?? '', p_category: input.category ?? '', p_brand: input.brand ?? '',
      p_models: input.models ?? [], p_exclude_id: input.excludeId ?? null,
    });
    if (error) throw err(error, 'Could not check duplicate');
    return data as ItemDuplicateResult;
  }

  async getItem(id: string): Promise<Item> {
    const { data, error } = await supabase!.rpc('get_item', { p_item_id: id });
    if (error) throw err(error, 'Could not load Item');
    if (!data) throw new Error('Item not found');
    return data as Item;
  }

  async getItemStaff(id: string): Promise<ItemStaff> {
    const { data, error } = await supabase!.rpc('get_item_staff', { p_item_id: id });
    if (error) throw err(error, 'Could not load Item');
    if (!data) throw new Error('Item not found');
    return data as ItemStaff;
  }

  async createItem(input: ItemInput): Promise<Item> {
    const { data, error } = await supabase!.rpc('create_item', {
      p_name: input.name, p_type: input.type, p_category: input.category ?? null,
      p_brand: input.brand ?? null, p_compatible_models: input.compatible_models ?? [],
      p_quality: input.quality, p_colour: input.colour ?? null, p_barcode: input.barcode ?? null,
      p_rack: input.rack ?? null, p_buy_price: input.buy_price, p_sell_price: input.sell_price,
      p_mrp: input.mrp, p_unit: input.unit, p_low_stock_level: input.low_stock_level,
      p_photo_path: input.photo_path ?? null, p_notes: input.notes ?? null,
    });
    if (error) throw err(error, 'Could not save Item');
    const item = data as Item;
    if (input.opening_stock && input.opening_stock > 0) {
      const { error: mvErr } = await supabase!.rpc('apply_stock_movement', {
        p_item_id: item.id, p_qty_change: input.opening_stock, p_movement_type: 'opening',
        p_ref_type: null, p_ref_id: null, p_cost_price: input.buy_price,
        p_note: 'Naya item — khole waali stock',
      });
      if (mvErr) throw err(mvErr, 'Could not save Opening stock');
    }
    return this.getItem(item.id);
  }

  async updateItem(id: string, input: Partial<ItemInput>): Promise<void> {
    const { error } = await supabase!.rpc('update_item', {
      p_item_id: id, p_name: input.name ?? null, p_type: input.type ?? null,
      p_category: input.category ?? null, p_brand: input.brand ?? null,
      p_compatible_models: input.compatible_models ?? null, p_quality: input.quality ?? null,
      p_colour: input.colour ?? null, p_barcode: input.barcode ?? null, p_rack: input.rack ?? null,
      p_sell_price: input.sell_price ?? null, p_mrp: input.mrp ?? null, p_unit: input.unit ?? null,
      p_low_stock_level: input.low_stock_level ?? null, p_active: input.active ?? null,
      p_notes: input.notes ?? null,
    });
    if (error) throw err(error, 'Could not update Item');
  }

  async updateItemCosts(id: string, buyPrice?: number, sellPrice?: number, mrp?: number): Promise<void> {
    const { error } = await supabase!.rpc('update_item_costs', {
      p_item_id: id, p_buy_price: buyPrice ?? null, p_sell_price: sellPrice ?? null, p_mrp: mrp ?? null,
    });
    if (error) throw err(error, 'Could not update Price');
  }

  async itemMovements(itemId: string): Promise<StockMovement[]> {
    const { data, error } = await supabase!.rpc('item_movements', { p_item_id: itemId });
    if (error) throw err(error, 'Could not load Movements');
    return data as StockMovement[];
  }

  async nextItemNo(): Promise<string> {
    const { data, error } = await supabase!.rpc('next_item_no');
    if (error) throw err(error, 'Could not generate Item no');
    return data as string;
  }

  async itemPhotoSrc(path: string): Promise<string> {
    if (IS_MOCK) return path;
    if (!path) return '';
    const { data } = await supabase!.storage.from('item-photos').createSignedUrl(path, 3600);
    return data?.signedUrl || '';
  }

  async importItems(rows: Record<string, unknown>[]): Promise<ImportResult[]> {
    const { data, error } = await supabase!.rpc('import_items', { p_rows: rows });
    if (error) throw err(error, 'Import failed');
    return data as ImportResult[];
  }

  /* ---- Phase 3: Suppliers & Purchases ---- */
  async createSupplier(input: Pick<Supplier, 'name' | 'shop_name' | 'mobile' | 'whatsapp' | 'city' | 'gstin' | 'notes'>): Promise<Supplier> {
    const { data, error } = await supabase!.rpc('create_supplier', {
      p_name: input.name, p_shop_name: input.shop_name ?? null, p_mobile: input.mobile,
      p_whatsapp: input.whatsapp ?? null, p_city: input.city ?? null,
      p_gstin: input.gstin ?? null, p_notes: input.notes ?? null,
    });
    if (error) throw err(error, 'Could not save Supplier');
    return data as Supplier;
  }

  async listSuppliers(): Promise<Supplier[]> {
    const { data, error } = await supabase!.rpc('list_suppliers');
    if (error) throw err(error, 'Could not load Suppliers');
    return data as Supplier[];
  }

  async supplierSummary(supplierId: string): Promise<SupplierSummary> {
    const { data, error } = await supabase!.rpc('supplier_summary', { p_supplier_id: supplierId });
    if (error) throw err(error, 'Could not load Summary');
    if (!data) throw new Error('Supplier not found');
    return data as SupplierSummary;
  }

  async supplierPurchases(supplierId: string, limit = 50): Promise<Purchase[]> {
    const { data, error } = await supabase!.rpc('supplier_purchases', { p_supplier_id: supplierId, p_limit: limit });
    if (error) throw err(error, 'Could not load Purchases');
    return data as Purchase[];
  }

  async addSupplierPayment(input: { supplierId: string; amount: number; mode: string; paidOn: string; note?: string }): Promise<SupplierPayment> {
    const { data, error } = await supabase!.rpc('add_supplier_payment', {
      p_supplier_id: input.supplierId, p_amount: input.amount, p_mode: input.mode,
      p_paid_on: input.paidOn, p_note: input.note ?? null,
    });
    if (error) throw err(error, 'Could not save Payment');
    return data as SupplierPayment;
  }

  async createPurchase(input: {
    supplierId: string; billNo: string; purchasedOn: string;
    extraCharges: number; discount: number; paidAmount: number;
    billPhotoPath?: string | null;
    items: PurchaseItemInput[];
  }): Promise<Purchase> {
    const { data, error } = await supabase!.rpc('create_purchase', {
      p_supplier_id: input.supplierId, p_bill_no: input.billNo,
      p_purchased_on: input.purchasedOn, p_extra_charges: input.extraCharges,
      p_discount: input.discount, p_paid_amount: input.paidAmount,
      p_bill_photo_path: input.billPhotoPath ?? null,
      p_items: input.items,
    });
    if (error) throw err(error, 'Could not save Purchase');
    return data as Purchase;
  }

  async cancelPurchase(purchaseId: string): Promise<void> {
    const { error } = await supabase!.rpc('cancel_purchase', { p_purchase_id: purchaseId });
    if (error) throw err(error, 'Could not cancel Purchase');
  }

  async lowStockItems(): Promise<LowStockItem[]> {
    const { data, error } = await supabase!.rpc('low_stock_items');
    if (error) throw err(error, 'Could not load Low stock');
    return data as LowStockItem[];
  }

  async dashboardStats(): Promise<DashboardStats> {
    const { data, error } = await supabase!.rpc('dashboard_stats');
    if (error) throw err(error, 'Could not load Dashboard');
    if (!data) throw new Error('Dashboard not found');
    return data as DashboardStats;
  }

  async dashboardStatsStaff(): Promise<DashboardStats> {
    const { data, error } = await supabase!.rpc('dashboard_stats_staff');
    if (error) throw err(error, 'Could not load Dashboard');
    if (!data) throw new Error('Dashboard not found');
    return data as DashboardStats;
  }

  async uploadBillPhoto(purchaseId: string, dataUrl: string, name: string): Promise<string> {
    const base64 = dataUrl.split(',')[1];
    const path = `purchase-bills/${purchaseId}/${name}`;
    const blob = new Blob([base64], { type: 'image/jpeg' });
    const { error } = await supabase!.storage.from('bill-photos').upload(path, blob, { upsert: false });
    if (error) throw err(error, 'Bill photo upload failed');
    return path;
  }

  async deleteBillPhoto(path: string): Promise<void> {
    const { error } = await supabase!.storage.from('bill-photos').remove([path]);
    if (error) throw err(error, 'Could not delete Bill photo');
  }

  async supplierPayments(supplierId: string): Promise<SupplierPayment[]> {
    const { data, error } = await supabase!
      .from('supplier_payments')
      .select('*')
      .eq('supplier_id', supplierId)
      .order('paid_on', { ascending: false });
    if (error) throw err(error, 'Could not load Payments');
    return data as SupplierPayment[];
  }

  /* ===================== Phase 4: Billing, Counter Sale & Dues ===================== */

  async createJobInvoice(jobId: string, input: BillInput): Promise<Invoice> {
    const { data, error } = await supabase!.rpc('create_job_invoice', {
      p_job_id: jobId,
      p_lines: input.lines,
      p_discount: input.discount ?? 0,
      p_round_off: input.round_off ?? 0,
      p_gst_enabled: input.gst_enabled ?? false,
    });
    if (error) throw err(error, 'Could not create Bill');
    return data as Invoice;
  }

  async createCounterSale(input: BillInput & { customerName?: string; customerMobile?: string }): Promise<Invoice> {
    const { data, error } = await supabase!.rpc('create_counter_sale', {
      p_lines: input.lines,
      p_customer_name: input.customerName ?? '',
      p_customer_mobile: input.customerMobile ?? null,
      p_discount: input.discount ?? 0,
      p_round_off: input.round_off ?? 0,
      p_gst_enabled: input.gst_enabled ?? false,
    });
    if (error) throw err(error, 'Could not create Sale');
    return data as Invoice;
  }

  async listInvoices(opts: { type?: InvoiceType; status?: string; q?: string; limit?: number }): Promise<Invoice[]> {
    const { data, error } = await supabase!
      .from('invoices')
      .select('*')
      .eq('type', opts.type ?? 'job')
      .eq('status', opts.status ?? 'final')
      .order('billed_on', { ascending: false })
      .limit(opts.limit ?? 100);
    if (error) throw err(error, 'Could not load Bills');
    return data as Invoice[];
  }

  async getInvoice(id: string): Promise<Invoice> {
    const { data, error } = await supabase!.from('invoices').select('*').eq('id', id).maybeSingle();
    if (error) throw err(error, 'Could not load Bill');
    if (!data) throw new Error('Bill not found');
    return data as Invoice;
  }

  async invoiceLines(invoiceId: string): Promise<InvoiceLine[]> {
    const { data, error } = await supabase!
      .from('invoice_lines')
      .select('*')
      .eq('invoice_id', invoiceId)
      .order('line_no', { ascending: true });
    if (error) throw err(error, 'Could not load Bill lines');
    return data as InvoiceLine[];
  }

  async invoicePayments(invoiceId: string): Promise<Payment[]> {
    const { data, error } = await supabase!
      .from('payments')
      .select('*')
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: true });
    if (error) throw err(error, 'Could not load Payments');
    return data as Payment[];
  }

  async recordPayment(invoiceId: string, input: { mode: BillPaymentMode; amount: number; upiRef?: string }): Promise<Payment> {
    const { data, error } = await supabase!.rpc('record_payment', {
      p_invoice_id: invoiceId,
      p_mode: input.mode,
      p_amount: input.amount,
      p_upi_ref: input.upiRef ?? null,
    });
    if (error) throw err(error, 'Could not record payment');
    return data as Payment;
  }

  async invoiceReturns(invoiceId: string): Promise<Return[]> {
    const { data, error } = await supabase!
      .from('returns')
      .select('*')
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: false });
    if (error) throw err(error, 'Could not load Returns');
    return data as Return[];
  }

  async createReturn(invoiceId: string, input: { lines: ReturnLine[]; reason: string; mode: ReturnMode }): Promise<Return> {
    const { data, error } = await supabase!.rpc('create_return', {
      p_invoice_id: invoiceId,
      p_lines: input.lines,
      p_reason: input.reason,
      p_mode: input.mode,
    });
    if (error) throw err(error, 'Could not create Return');
    return data as Return;
  }

  async cancelInvoice(invoiceId: string, reason: string): Promise<Invoice> {
    const { data, error } = await supabase!.rpc('cancel_invoice', {
      p_invoice_id: invoiceId,
      p_reason: reason,
    });
    if (error) throw err(error, 'Could not cancel Bill');
    return data as Invoice;
  }

  async markJobDelivered(jobId: string, reason?: string): Promise<Job> {
    const { data, error } = await supabase!.rpc('mark_job_delivered', {
      p_job_id: jobId,
      p_reason: reason ?? '',
    });
    if (error) throw err(error, 'Could not update Deliver');
    return data as Job;
  }

  async getDues(): Promise<DueEntry[]> {
    const { data, error } = await supabase!.rpc('get_dues');
    if (error) throw err(error, 'Could not load Dues');
    return (data as DueEntry[]) ?? [];
  }

  async getDayClose(): Promise<DayCloseSummary> {
    const { data, error } = await supabase!.rpc('get_day_close');
    if (error) throw err(error, 'Could not load Day close');
    return data as DayCloseSummary;
  }

  async billingStats(): Promise<BillingStats> {
    const { data, error } = await supabase!.rpc('dashboard_billing_stats');
    if (error) throw err(error, 'Could not load Billing stats');
    return data as BillingStats;
  }

  async getMyPermissions(): Promise<string[]> {
    const { data, error } = await supabase!.rpc('get_my_permissions');
    if (error) throw err(error, 'Could not load Permissions');
    return (data as string[]) ?? [];
  }

  /* ---- Phase 5: Customers ---- */
  async listCustomersFull(opts: { q?: string; sort?: 'recent' | 'highest_due' | 'visits' }): Promise<Customer[]> {
    const { data, error } = await supabase!.rpc('list_customers', {
      p_search: opts.q ?? '',
      p_sort: opts.sort ?? 'recent',
    });
    if (error) throw err(error, 'Could not load Customers');
    return (data as Customer[]) ?? [];
  }

  async getCustomerDetail(id: string): Promise<CustomerDetail> {
    const { data, error } = await supabase!.rpc('get_customer_detail', { p_id: id });
    if (error) throw err(error, 'Could not load Customer detail');
    return data as CustomerDetail;
  }

  async createCustomerFull(input: { name: string; mobile: string; altMobile?: string | null; area?: string | null; notes?: string | null; tag: CustomerTag }): Promise<Customer> {
    const { data, error } = await supabase!.rpc('create_customer', {
      p_name: input.name, p_mobile: input.mobile,
      p_alt_mobile: input.altMobile ?? null, p_area: input.area ?? null,
      p_notes: input.notes ?? null, p_tag: input.tag,
    });
    if (error) throw err(error, 'Could not save Customer');
    return data as Customer;
  }

  async updateCustomerFull(id: string, input: { name?: string; mobile?: string; altMobile?: string | null; area?: string | null; notes?: string | null; tag?: CustomerTag }): Promise<Customer> {
    const { data, error } = await supabase!.rpc('update_customer', {
      p_id: id, p_name: input.name ?? null, p_mobile: input.mobile ?? null,
      p_alt_mobile: input.altMobile ?? null, p_area: input.area ?? null,
      p_notes: input.notes ?? null, p_tag: input.tag ?? null,
    });
    if (error) throw err(error, 'Could not update Customer');
    return data as Customer;
  }

  async softDeleteCustomer(id: string, reason?: string): Promise<void> {
    const { error } = await supabase!.rpc('soft_delete_customer', { p_id: id, p_reason: reason ?? null });
    if (error) throw err(error, 'Could not delete Customer');
  }

  async mergeCustomers(keepId: string, mergeId: string, reason?: string): Promise<{ ok: boolean; keep: string; merged: string }> {
    const { data, error } = await supabase!.rpc('merge_customers', {
      p_keep: keepId, p_merge: mergeId, p_reason: reason ?? null,
    });
    if (error) throw err(error, 'Could not merge customers');
    return data as { ok: boolean; keep: string; merged: string };
  }

  async customerDueTotal(id: string): Promise<number> {
    const { data, error } = await supabase!.rpc('customer_due_total', { p_customer_id: id });
    if (error) throw err(error, 'Could not load Due');
    return data as number;
  }

  /* ---- Phase 5: Expenses ---- */
  async listExpenses(opts: { from?: string | null; to?: string | null; category?: string; mode?: string }): Promise<Expense[]> {
    const { data, error } = await supabase!.rpc('list_expenses', {
      p_from: opts.from ?? null, p_to: opts.to ?? null,
      p_category: opts.category ?? '', p_mode: opts.mode ?? '',
    });
    if (error) throw err(error, 'Could not load Expenses');
    return (data as Expense[]) ?? [];
  }

  async expenseTotals(opts: { from?: string | null; to?: string | null }): Promise<{ category: string; total: number; cash: number; upi: number; bank: number }[]> {
    const { data, error } = await supabase!.rpc('expense_totals', { p_from: opts.from ?? null, p_to: opts.to ?? null });
    if (error) throw err(error, 'Could not load Expense totals');
    return (data as { category: string; total: number; cash: number; upi: number; bank: number }[]) ?? [];
  }

  async createExpense(input: { expenseDate: string; category: string; amount: number; mode: 'cash' | 'upi' | 'bank'; note?: string | null; billPhotoPath?: string | null }): Promise<Expense> {
    const { data, error } = await supabase!.rpc('create_expense', {
      p_expense_date: input.expenseDate, p_category: input.category,
      p_amount: input.amount, p_mode: input.mode,
      p_note: input.note ?? null, p_bill_photo_path: input.billPhotoPath ?? null,
    });
    if (error) throw err(error, 'Could not save Expense');
    return data as Expense;
  }

  async updateExpense(id: string, input: { expenseDate?: string; category?: string; amount?: number; mode?: 'cash' | 'upi' | 'bank'; note?: string | null; billPhotoPath?: string | null }): Promise<Expense> {
    const { data, error } = await supabase!.rpc('update_expense', {
      p_id: id, p_expense_date: input.expenseDate ?? null, p_category: input.category ?? null,
      p_amount: input.amount ?? null, p_mode: input.mode ?? null,
      p_note: input.note ?? null, p_bill_photo_path: input.billPhotoPath ?? null,
    });
    if (error) throw err(error, 'Could not update Expense');
    return data as Expense;
  }

  async softDeleteExpense(id: string, reason?: string): Promise<void> {
    const { error } = await supabase!.rpc('soft_delete_expense', { p_id: id, p_reason: reason ?? null });
    if (error) throw err(error, 'Could not delete Expense');
  }

  async todayCashExpenses(): Promise<number> {
    const { data, error } = await supabase!.rpc('today_cash_expenses');
    if (error) throw err(error, 'Could not load Cash expense');
    return data as number;
  }

  async listExpenseCategories(): Promise<ExpenseCategory[]> {
    const { data, error } = await supabase!.rpc('list_expense_categories');
    if (error) throw err(error, 'Could not load Categories');
    return (data as ExpenseCategory[]) ?? [];
  }

  async updateExpenseCategories(categories: { name: string; sort_order: number; active: boolean }[]): Promise<void> {
    const { error } = await supabase!.rpc('update_expense_categories', { p_categories: categories });
    if (error) throw err(error, 'Could not update Categories');
  }

  /* ---- Phase 5: Reports (owner only) ---- */
  async reportSales(from: string, to: string): Promise<SalesReportRow[]> {
    const { data, error } = await supabase!.rpc('report_sales', { p_from: from, p_to: to });
    if (error) throw err(error, 'Could not load Sales report');
    return (data as SalesReportRow[]) ?? [];
  }

  async reportProfit(from: string, to: string): Promise<ProfitReport> {
    const { data, error } = await supabase!.rpc('report_profit', { p_from: from, p_to: to });
    if (error) throw err(error, 'Could not load Profit report');
    return data as ProfitReport;
  }

  async reportRepairs(from: string, to: string): Promise<RepairsReport> {
    const { data, error } = await supabase!.rpc('report_repairs', { p_from: from, p_to: to });
    if (error) throw err(error, 'Could not load Repairs report');
    return data as RepairsReport;
  }

  async reportStock(): Promise<StockReport> {
    const { data, error } = await supabase!.rpc('report_stock');
    if (error) throw err(error, 'Could not load Stock report');
    return data as StockReport;
  }

  async reportPurchases(from: string, to: string): Promise<PurchasesReport> {
    const { data, error } = await supabase!.rpc('report_purchases', { p_from: from, p_to: to });
    if (error) throw err(error, 'Could not load Purchases report');
    return data as PurchasesReport;
  }

  async reportCustomerDues(): Promise<CustomerDueRow[]> {
    const { data, error } = await supabase!.rpc('report_customer_dues');
    if (error) throw err(error, 'Could not load Dues report');
    return (data as CustomerDueRow[]) ?? [];
  }

  async reportExpenses(from: string, to: string): Promise<ExpenseReportRow[]> {
    const { data, error } = await supabase!.rpc('report_expenses', { p_from: from, p_to: to });
    if (error) throw err(error, 'Could not load Expenses report');
    return (data as ExpenseReportRow[]) ?? [];
  }
}

/** Signed URL helper for private bucket photos */
export async function photoSrc(job: Job, idx: number): Promise<string> {
  if (IS_MOCK) return job.photos[idx] || '';
  const p = job.photos[idx];
  if (!p) return '';
  const { data } = await supabase!.storage.from('job-photos').createSignedUrl(p, 3600);
  return data?.signedUrl || '';
}

export async function signatureSrc(job: Job): Promise<string> {
  if (IS_MOCK) return job.signature_url || '';
  if (!job.signature_url) return '';
  const { data } = await supabase!.storage.from('signatures').createSignedUrl(job.signature_url, 3600);
  return data?.signedUrl || '';
}

/* =====================================================================
 * DEMO IMPLEMENTATION (browser-local storage only)
 * ===================================================================== */
const K = {
  jobs: 'om_jobs',
  customers: 'om_customers',
  settings: 'om_settings',
  locks: 'om_locks',
  seq: 'om_seq',
  items: 'om_items',
  movements: 'om_movements',
  suppliers: 'om_suppliers',
  purchases: 'om_purchases',
  supplier_payments: 'om_supplier_payments',
  expenses: 'om_expenses',
};

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function saveK(key: string, val: unknown) {
  localStorage.setItem(key, JSON.stringify(val));
}

const SEED_SETTINGS: Record<string, string> = {
  ...SHOP_DEFAULTS,
  shop_whatsapp: '919XXXXXXXXX',
  warranty_text: 'The repaired part carries the shop warranty. Terms and conditions apply at the shop.',
  invoice_terms: 'Payment policy: advance plus balance on delivery. Due amounts clear within 7 days.',
  gst_enabled: 'false',
  gst_rate: '18',
  gstin: '',
  wa_template_receipt: 'Hello {name}, your repair receipt is ready. Job {job_no} — total {total}, advance {advance} already received. Your device {model} status: {status}. Check status: {track_link} - {shop}',
  wa_template_status: 'Hello {name}, the status of job {job_no} has changed: {status}. Expected delivery: {expected}. Check status: {track_link} - {shop}',
  wa_template_ready: 'Hello {name}, your device {model} is ready! Your job is {job_no}. Please collect it.',
  wa_template_invoice: 'Hello {name}, your bill {bill_no} is ready. Total {total}. Please pay and request a receipt. Thank you!',
  item_cat_spare: 'Display,Combo,Battery,Charging port/board,Back panel,Camera,Speaker/Mic,Flex,IC',
  item_cat_accessory: 'Charger,Cable,Earphone/Buds,Cover,Tempered glass,Power bank,Other',
  item_cat_tool: 'Soldering,Screwdriver,Multimeter,Other',
  item_cat_other: 'Other',
  item_brands: 'Vivo,Oppo,Samsung,Redmi/Xiaomi,Realme,Apple,Motorola,OnePlus,iQOO,Infinix,Tecno,Nokia,Other',
};

export class MockDataApi implements DataApi {
  constructor() {
    seedDemo();
  }

  private invoices(): Invoice[] { return load<Invoice[]>('om_invoices', []); }
  private invoicePaymentRows(): Payment[] { return load<Payment[]>('om_invoice_payments', []); }

  private jobs(): Job[] { return load<Job[]>(K.jobs, []); }
  private setJobs(j: Job[]) { saveK(K.jobs, j); }
  private customers(): Customer[] { return load<Customer[]>(K.customers, []); }
  private setCustomers(c: Customer[]) { saveK(K.customers, c); }
  private expenses(): Expense[] { return load<Expense[]>(K.expenses, []); }
  private setExpenses(e: Expense[]) { saveK(K.expenses, e); }
  private settings(): Record<string, string> {
    const s = load<Record<string, string>>(K.settings, {});
    if (!s || Object.keys(s).length === 0) { saveK(K.settings, SEED_SETTINGS); return SEED_SETTINGS; }
    return { ...SEED_SETTINGS, ...s };
  }

  async listJobs(): Promise<Job[]> {
    return [...this.jobs()].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }
  async getJob(id: string): Promise<Job> {
    const j = this.jobs().find((x) => x.id === id);
    if (!j) throw new Error('Job not found');
    return j;
  }
  async nextJobNo(): Promise<string> {
    const seq = load<number>(K.seq, 0) + 1;
    saveK(K.seq, seq);
    return `OM-${String(seq).padStart(4, '0')}`;
  }
  async createJobWithCustomer(input: JobInput & { customerMobile: string; customerAddress?: string | null }): Promise<Job> {
    return this.createJob(input);
  }
  async createJob(input: JobInput): Promise<Job> {
    const jobNo = await this.nextJobNo();
    const job: Job = {
      id: crypto.randomUUID(),
      job_no: jobNo,
      customer_id: input.customer_id ?? null,
      customer_name: input.customer_name,
      customer_mobile: input.customer_mobile,
      brand: input.brand ?? null,
      model: input.model ?? null,
      colour: input.colour ?? null,
      imei1: input.imei1 ?? null,
      imei2: input.imei2 ?? null,
      problems: input.problems ?? '',
      device_condition: input.device_condition ?? {},
      accessories: input.accessories ?? [],
      estimate: Number(input.estimate || 0),
      advance: Number(input.advance || 0),
      expected_delivery: input.expected_delivery ?? null,
      technician: input.technician ?? null,
      internal_note: input.internal_note ?? null,
      warranty_days: input.warranty_days ?? 0,
      status: 'received',
      tracking_token: crypto.randomUUID().replace(/-/g, ''),
      photos: [],
      signature_url: null,
      created_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ready_at: null,
      delivered_at: null,
      closed_at: null,
    };
    const jobs = this.jobs();
    jobs.push(job);
    this.setJobs(jobs);
    return job;
  }
  async updateJob(id: string, input: Partial<JobInput>): Promise<Job> {
    const jobs = this.jobs();
    const job = jobs.find((x) => x.id === id);
    if (!job) throw new Error('Job not found');
    Object.assign(job, input, { updated_at: new Date().toISOString() });
    this.setJobs(jobs);
    return job;
  }
  async deleteJob(id: string): Promise<void> {
    const jobs = this.jobs();
    const i = jobs.findIndex((x) => x.id === id);
    if (i >= 0) jobs.splice(i, 1);
    this.setJobs(jobs);
  }

  async setJobStatus(id: string, status: JobStatus, note = ''): Promise<Job> {
    const jobs = this.jobs();
    const job = jobs.find((x) => x.id === id);
    if (!job) throw new Error('Job not found');
    const nowIso = new Date().toISOString();
    const oldStatus = job.status;
    job.status = status;
    job.updated_at = nowIso;
    if (status === 'ready') job.ready_at = job.ready_at || nowIso;
    if (status === 'delivered') job.delivered_at = job.delivered_at || nowIso;
    if (['delivered', 'not_repairable', 'returned'].includes(status)) job.closed_at = job.closed_at || nowIso;
    const h: JobHistoryEntry = {
      id: crypto.randomUUID(), job_id: id, from_status: oldStatus, to_status: status,
      note, created_at: nowIso,
    };
    const hist = load<JobHistoryEntry[]>('om_hist', []);
    hist.push(h);
    saveK('om_hist', hist);
    this.setJobs(jobs);
    return job;
  }
  async getJobHistory(id: string): Promise<JobHistoryEntry[]> {
    const hist = load<JobHistoryEntry[]>('om_hist', []);
    return hist.filter((h) => h.job_id === id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }
  async listCustomers(): Promise<Customer[]> {
    return this.customers().slice().sort((a, b) => a.name.localeCompare(b.name));
  }
  async searchCustomers(q: string): Promise<Customer[]> {
    const ql = q.toLowerCase();
    return this.customers()
      .filter((c) => c.name.toLowerCase().includes(ql) || c.mobile.includes(ql))
      .slice(0, 8);
  }
  async createCustomer(input: Pick<Customer, 'name' | 'mobile' | 'address'>): Promise<Customer> {
    const c: Customer = { id: crypto.randomUUID(), ...input, created_at: new Date().toISOString() };
    const list = this.customers().filter((x) => x.mobile !== input.mobile);
    list.push(c);
    this.setCustomers(list);
    return c;
  }
  async updateCustomer(id: string, input: Partial<Pick<Customer, 'name' | 'mobile' | 'address'>>): Promise<Customer> {
    const list = this.customers();
    const c = list.find((x) => x.id === id);
    if (!c) throw new Error('Customer not found');
    Object.assign(c, input);
    this.setCustomers(list);
    return c;
  }
  async setJobLock(jobId: string, pattern: string): Promise<void> {
    const locks = load<Record<string, string>>(K.locks, {});
    locks[jobId] = pattern;
    saveK(K.locks, locks);
  }
  async getJobLock(jobId: string): Promise<string | null> {
    const locks = load<Record<string, string>>(K.locks, {});
    return locks[jobId] || null;
  }
  async regenTrackingToken(id: string): Promise<string> {
    const jobs = this.jobs();
    const job = jobs.find((x) => x.id === id);
    if (!job) throw new Error('Job not found');
    const token = crypto.randomUUID().replace(/-/g, '');
    job.tracking_token = token;
    this.setJobs(jobs);
    return token;
  }
  async getSettings(): Promise<Record<string, string>> {
    return { ...this.settings() };
  }
  async saveSetting(key: string, value: string): Promise<void> {
    const s = this.settings();
    s[key] = value;
    saveK(K.settings, s);
  }
  async uploadPhoto(_jobId: string, dataUrl: string, _name: string): Promise<string> {
    return dataUrl; // Demo mode keeps the data URL in the local photos array.
  }
  async deletePhoto(): Promise<void> { /* mock: removes the photo from the photos array */ }
  async uploadSignature(_jobId: string, dataUrl: string, _name: string): Promise<string> {
    return dataUrl; // mock mode: data URL sidha signature_url mein
  }

  /* ---- Phase 3 mock: Inventory ---- */
  private items(): Item[] { return load<Item[]>(K.items, []); }
  private setItems(i: Item[]) { saveK(K.items, i); }
  private movements(): StockMovement[] { return load<StockMovement[]>(K.movements, []); }
  private setMovements(m: StockMovement[]) { saveK(K.movements, m); }

  async listItems(opts: ItemFilters): Promise<Item[]> {
    return this.filterItems(opts) as Item[];
  }
  async listItemsStaff(opts: ItemFilters): Promise<ItemStaff[]> {
    const rows = this.filterItems(opts) as Item[];
    return rows.map((i) => this.toStaff(i));
  }
  private filterItems(opts: ItemFilters): Item[] {
    const q = opts.q?.trim().toLowerCase() || '';
    const model = opts.model?.trim().toLowerCase() || '';
    return this.items().filter((i) => {
      if (!i.active) return false;
      if (q) {
        const hay = `${i.name} ${i.brand || ''} ${i.barcode || ''} ${i.category || ''} ${i.compatible_models.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (opts.type && i.type !== opts.type) return false;
      if (opts.category && i.category !== opts.category) return false;
      if (opts.brand && (i.brand || '').toLowerCase() !== opts.brand.toLowerCase()) return false;
      if (model && !i.compatible_models.some((m) => m.toLowerCase().includes(model))) return false;
      if (opts.quality && i.quality !== opts.quality) return false;
      if (opts.lowOnly && i.stock_qty > i.low_stock_level) return false;
      if (opts.outOnly && i.stock_qty !== 0) return false;
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name));
  }
  async itemFacetCounts(type: string, category?: string): Promise<ItemFacet[]> {
    const cats = new Map<string, number>();
    const brands = new Map<string, number>();
    for (const i of this.items()) {
      if (!i.active) continue;
      if (type && i.type !== type) continue;
      if (i.category) cats.set(i.category, (cats.get(i.category) || 0) + 1);
      if (!category || i.category === category) {
        if (i.brand) brands.set(i.brand, (brands.get(i.brand) || 0) + 1);
      }
    }
    const out: ItemFacet[] = [];
    for (const [name, count] of [...cats.entries()].sort((a, b) => b[1] - a[1])) out.push({ dimension: 'category', name, count });
    for (const [name, count] of [...brands.entries()].sort((a, b) => b[1] - a[1])) out.push({ dimension: 'brand', name, count });
    return out;
  }
  async itemModelNames(): Promise<string[]> {
    const set = new Set<string>();
    for (const i of this.items()) for (const m of i.compatible_models) if (m.trim()) set.add(m);
    return [...set].sort();
  }
  async checkItemDuplicate(input: { type: string; category?: string; brand?: string; models: string[]; excludeId?: string }): Promise<ItemDuplicateResult> {
    const overlapping: string[] = [];
    for (const i of this.items()) {
      if (!i.active) continue;
      if (input.type && i.type !== input.type) continue;
      if (input.category && i.category !== input.category) continue;
      if (input.brand && (i.brand || '').toLowerCase() !== input.brand.toLowerCase()) continue;
      if (input.excludeId && i.id === input.excludeId) continue;
      for (const m of i.compatible_models) {
        if (input.models.includes(m) && !overlapping.includes(m)) overlapping.push(m);
      }
    }
    return { duplicate: overlapping.length > 0, overlapping };
  }
  private toStaff(i: Item): ItemStaff {
    const { buy_price, created_by, created_at, ...rest } = i;
    void buy_price; void created_by; void created_at;
    return rest as ItemStaff;
  }
  async getItem(id: string): Promise<Item> {
    const i = this.items().find((x) => x.id === id);
    if (!i) throw new Error('Item not found');
    return i;
  }
  async getItemStaff(id: string): Promise<ItemStaff> {
    const i = this.items().find((x) => x.id === id);
    if (!i) throw new Error('Item not found');
    return this.toStaff(i);
  }
  async nextItemNo(): Promise<string> {
    const seq = load<number>(K.seq, 0) + 1;
    saveK(K.seq, seq);
    return `P-${String(seq).padStart(4, '0')}`;
  }
  async createItem(input: ItemInput): Promise<Item> {
    const itemNo = await this.nextItemNo();
    const item: Item = {
      id: crypto.randomUUID(),
      item_code: itemNo,
      name: input.name,
      type: input.type,
      category: input.category ?? null,
      brand: input.brand ?? null,
      compatible_models: input.compatible_models ?? [],
      quality: input.quality,
      colour: input.colour ?? null,
      barcode: input.barcode ?? null,
      rack: input.rack ?? null,
      buy_price: Number(input.buy_price || 0),
      sell_price: Number(input.sell_price || 0),
      mrp: Number(input.mrp || 0),
      stock_qty: 0,
      unit: input.unit || 'pcs',
      low_stock_level: input.low_stock_level ?? 5,
      photo_path: input.photo_path ?? null,
      active: input.active ?? true,
      notes: input.notes ?? null,
      created_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const items = this.items();
    items.push(item);
    this.setItems(items);
    if (input.opening_stock && input.opening_stock > 0) {
      item.stock_qty = input.opening_stock;
      this.addMovement(item.id, input.opening_stock, 'opening', null, null, Number(input.buy_price || 0), 'Naya item — khole waali stock');
    }
    return item;
  }
  async updateItem(id: string, input: Partial<ItemInput>): Promise<void> {
    const items = this.items();
    const i = items.find((x) => x.id === id);
    if (!i) throw new Error('Item not found');
    for (const [k, v] of Object.entries(input)) {
      if (v !== undefined && k !== 'opening_stock') (i as unknown as Record<string, unknown>)[k] = v;
    }
    i.updated_at = new Date().toISOString();
    this.setItems(items);
  }
  async updateItemCosts(id: string, buyPrice?: number, sellPrice?: number, mrp?: number): Promise<void> {
    const items = this.items();
    const i = items.find((x) => x.id === id);
    if (!i) throw new Error('Item not found');
    if (buyPrice !== undefined) i.buy_price = buyPrice;
    if (sellPrice !== undefined) i.sell_price = sellPrice;
    if (mrp !== undefined) i.mrp = mrp;
    i.updated_at = new Date().toISOString();
    this.setItems(items);
  }
  private addMovement(itemId: string, qty: number, type: StockMovement['movement_type'], refType: string | null, refId: string | null, cost: number, note: string) {
    const items = this.items();
    const i = items.find((x) => x.id === itemId);
    if (i) {
      i.stock_qty = Math.max(0, i.stock_qty + qty);
      i.updated_at = new Date().toISOString();
      this.setItems(items);
    }
    const m: StockMovement = {
      id: crypto.randomUUID(), item_id: itemId, qty_change: qty, movement_type: type,
      ref_type: refType, ref_id: refId, cost_price: cost, note,
      created_by: null, created_at: new Date().toISOString(),
    };
    const all = this.movements();
    all.push(m);
    this.setMovements(all);
  }
  async itemMovements(itemId: string): Promise<StockMovement[]> {
    return this.movements().filter((m) => m.item_id === itemId).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }
  async itemPhotoSrc(path: string): Promise<string> { return path; }
  async importItems(rows: Record<string, unknown>[]): Promise<ImportResult[]> {
    const out: ImportResult[] = [];
    for (const r of rows) {
      try {
        const item = await this.createItem({
          name: String(r.name || ''), type: (String(r.type || 'Spare part') as Item['type']),
          category: r.category ? String(r.category) : null, brand: r.brand ? String(r.brand) : null,
          compatible_models: Array.isArray(r.compatible_models) ? (r.compatible_models as string[]) : [],
          quality: (String(r.quality || 'Copy') as Item['quality']),
          colour: r.colour ? String(r.colour) : null, barcode: r.barcode ? String(r.barcode) : null,
          rack: r.rack ? String(r.rack) : null, buy_price: Number(r.buy_price || 0),
          sell_price: Number(r.sell_price || 0), mrp: Number(r.mrp || 0),
          unit: r.unit ? String(r.unit) : 'pcs', low_stock_level: Number(r.low_stock_level || 5),
          photo_path: null, active: true,
          notes: r.notes ? String(r.notes) : null,
          opening_stock: Number(r.stock_qty || 0),
        });
        out.push({ ok: true, item_code: item.item_code, message: 'imported' });
      } catch (e) {
        out.push({ ok: false, item_code: null, message: e instanceof Error ? e.message : 'import failed' });
      }
    }
    return out;
  }

  /* ---- Phase 3 mock: Suppliers & Purchases ---- */
  private suppliers(): Supplier[] { return load<Supplier[]>(K.suppliers, []); }
  private setSuppliers(s: Supplier[]) { saveK(K.suppliers, s); }
  private purchases(): Purchase[] { return load<Purchase[]>(K.purchases, []); }
  private setPurchases(p: Purchase[]) { saveK(K.purchases, p); }
  private payments(): SupplierPayment[] { return load<SupplierPayment[]>(K.supplier_payments, []); }
  private setPayments(p: SupplierPayment[]) { saveK(K.supplier_payments, p); }

  async createSupplier(input: Pick<Supplier, 'name' | 'shop_name' | 'mobile' | 'whatsapp' | 'city' | 'gstin' | 'notes'>): Promise<Supplier> {
    const s: Supplier = {
      id: crypto.randomUUID(), name: input.name, shop_name: input.shop_name ?? null,
      mobile: input.mobile, whatsapp: input.whatsapp ?? null, city: input.city ?? null,
      gstin: input.gstin ?? null, notes: input.notes ?? null, created_by: null,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    };
    const list = this.suppliers();
    list.push(s);
    this.setSuppliers(list);
    return s;
  }
  async listSuppliers(): Promise<Supplier[]> {
    return this.suppliers().slice().sort((a, b) => a.name.localeCompare(b.name));
  }
  async supplierSummary(supplierId: string): Promise<SupplierSummary> {
    const s = this.suppliers().find((x) => x.id === supplierId);
    if (!s) throw new Error('Supplier not found');
    const bought = this.purchases().filter((p) => p.supplier_id === supplierId && p.status === 'open');
    const paid = this.payments().filter((sp) => sp.supplier_id === supplierId);
    return {
      supplier: s,
      total_bought: bought.reduce((a, p) => a + p.total, 0),
      total_paid: paid.reduce((a, sp) => a + sp.amount, 0),
      balance_due: bought.reduce((a, p) => a + (p.total - p.paid_amount), 0),
    };
  }
  async supplierPurchases(supplierId: string, limit = 50): Promise<Purchase[]> {
    return this.purchases()
      .filter((p) => p.supplier_id === supplierId)
      .sort((a, b) => (a.purchased_on < b.purchased_on ? 1 : -1))
      .slice(0, limit);
  }
  async addSupplierPayment(input: { supplierId: string; amount: number; mode: string; paidOn: string; note?: string }): Promise<SupplierPayment> {
    const sp: SupplierPayment = {
      id: crypto.randomUUID(), supplier_id: input.supplierId, amount: Number(input.amount),
      mode: input.mode as SupplierPayment['mode'], paid_on: input.paidOn,
      note: input.note ?? null, created_by: null, created_at: new Date().toISOString(),
    };
    const list = this.payments();
    list.push(sp);
    this.setPayments(list);
    return sp;
  }
  async createPurchase(input: { supplierId: string; billNo: string; purchasedOn: string; extraCharges: number; discount: number; paidAmount: number; billPhotoPath?: string | null; items: PurchaseItemInput[] }): Promise<Purchase> {
    const seq = load<number>(K.seq, 0) + 1;
    saveK(K.seq, seq);
    const itemLines = input.items.map((it) => {
      const item = this.items().find((x) => x.id === it.item_id);
      return { item_id: it.item_id, qty: it.qty, buy_price: it.buy_price, sell_price_updated: it.sell_price_updated ?? null, item_name: item?.name ?? '' };
    });
    const total = itemLines.reduce((a, l) => a + l.buy_price * l.qty, 0) + Number(input.extraCharges || 0) - Number(input.discount || 0);
    const purchase: Purchase = {
      id: crypto.randomUUID(), purchase_no: `PU-${String(seq).padStart(4, '0')}`,
      supplier_id: input.supplierId, bill_no: input.billNo, purchased_on: input.purchasedOn,
      extra_charges: Number(input.extraCharges || 0), discount: Number(input.discount || 0),
      total, paid_amount: Number(input.paidAmount || 0), bill_photo_path: input.billPhotoPath ?? null,
      status: 'open', created_by: null,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    };
    const list = this.purchases();
    list.push(purchase);
    this.setPurchases(list);
    for (const line of itemLines) {
      this.addMovement(line.item_id, line.qty, 'purchase', 'purchase', purchase.id, line.buy_price, `Purchase ${purchase.purchase_no}`);
      if (line.sell_price_updated !== null) this.updateItemCosts(line.item_id, line.buy_price, line.sell_price_updated, undefined);
    }
    return purchase;
  }
  async cancelPurchase(purchaseId: string): Promise<void> {
    const list = this.purchases();
    const p = list.find((x) => x.id === purchaseId);
    if (!p) throw new Error('Purchase not found');
    if (p.status === 'cancelled') throw new Error('This purchase is already cancelled');
    for (const line of this.purchaseLines(purchaseId)) {
      this.addMovement(line.item_id, -line.qty, 'return_to_supplier', 'purchase', p.id, line.buy_price, `Purchase cancelled: ${p.purchase_no}`);
    }
    p.status = 'cancelled';
    p.updated_at = new Date().toISOString();
    this.setPurchases(list);
  }
  private purchaseLines(purchaseId: string): { item_id: string; qty: number; buy_price: number }[] {
    // Demo purchase lines are read from browser-local storage.
    const lines = load<{ item_id: string; qty: number; buy_price: number }[]>(`om_plines_${purchaseId}`, []);
    return lines;
  }
  async lowStockItems(): Promise<LowStockItem[]> {
    return this.items()
      .filter((i) => i.active && i.stock_qty <= i.low_stock_level)
      .map((i) => ({
        id: i.id, item_code: i.item_code, name: i.name, category: i.category, brand: i.brand,
        compatible_models: i.compatible_models, quality: i.quality, stock_qty: i.stock_qty,
        unit: i.unit, low_stock_level: i.low_stock_level, sell_price: i.sell_price, mrp: i.mrp,
      }));
  }
  async dashboardStats(): Promise<DashboardStats> {
    const low = this.items().filter((i) => i.active && i.stock_qty <= i.low_stock_level).length;
    const value = this.items().filter((i) => i.active).reduce((a, i) => a + i.stock_qty * i.buy_price, 0);
    const dues = this.purchases().filter((p) => p.status === 'open').reduce((a, p) => a + (p.total - p.paid_amount), 0);
    return { low_stock_count: low, stock_value: value, supplier_dues: dues };
  }
  async dashboardStatsStaff(): Promise<DashboardStats> {
    const low = this.items().filter((i) => i.active && i.stock_qty <= i.low_stock_level).length;
    return { low_stock_count: low };
  }
  async uploadBillPhoto(_purchaseId: string, dataUrl: string, _name: string): Promise<string> {
    return dataUrl;
  }
  async deleteBillPhoto(): Promise<void> { /* mock */ }
  async supplierPayments(supplierId: string): Promise<SupplierPayment[]> {
    return this.payments().filter((sp) => sp.supplier_id === supplierId);
  }
  /* ---- Read-only demo invoices; billing mutations require a connected backend. ---- */
  async createJobInvoice(_jobId: string, _input: BillInput): Promise<Invoice> {
    throw new Error('Billing is not supported in mock mode - use Supabase mode');
  }
  async createCounterSale(_input: BillInput & { customerName?: string; customerMobile?: string }): Promise<Invoice> {
    throw new Error('Billing is not supported in mock mode - use Supabase mode');
  }
  async listInvoices(opts: { type?: InvoiceType; status?: string; q?: string; limit?: number } = {}): Promise<Invoice[]> {
    return this.invoices().filter(i => (!opts.type || i.type === opts.type) && (!opts.status || i.status === opts.status) &&
      (!opts.q || `${i.invoice_no} ${i.customer_name}`.toLowerCase().includes(opts.q.toLowerCase()))).slice(0, opts.limit ?? 50);
  }
  async getInvoice(id: string): Promise<Invoice> {
    const invoice = this.invoices().find(i => i.id === id);
    if (!invoice) throw new Error('Bill not found');
    return invoice;
  }
  async invoiceLines(invoiceId: string): Promise<InvoiceLine[]> {
    return load<InvoiceLine[]>('om_invoice_lines', []).filter(l => l.invoice_id === invoiceId);
  }
  async invoicePayments(invoiceId: string): Promise<Payment[]> {
    return this.invoicePaymentRows().filter(p => p.invoice_id === invoiceId);
  }
  async recordPayment(): Promise<Payment> { throw new Error('Payment is not supported in mock mode'); }
  async invoiceReturns(_invoiceId: string): Promise<Return[]> { return []; }
  async createReturn(): Promise<Return> { throw new Error('Returns are not supported in mock mode'); }
  async cancelInvoice(): Promise<Invoice> { throw new Error('Cancellation is not supported in mock mode'); }
  async markJobDelivered(jobId: string, _reason?: string): Promise<Job> {
    return this.getJob(jobId).then((j) => ({ ...j, status: 'delivered', delivered_at: new Date().toISOString() } as Job));
  }
  async getDues(): Promise<DueEntry[]> {
    return this.invoices().filter(i => i.status === 'final' && i.balance_due > 0).map(i => ({
      type: i.type, billed_on: i.billed_on, invoice_id: i.id, invoice_no: i.invoice_no,
      balance_due: i.balance_due, days_pending: 0, customer_name: i.customer_name, customer_mobile: i.customer_mobile,
    }));
  }
  async getDayClose(): Promise<DayCloseSummary> {
    const today = istToday();
    const invoices = this.invoices().filter(i => i.billed_on === today && i.status === 'final');
    const payments = this.invoicePaymentRows().filter(p => p.status === 'active' && new Date(p.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === today);
    const modeTotal = (mode: BillPaymentMode) => payments.filter(p => p.mode === mode).reduce((sum, p) => sum + p.amount, 0);
    const cash = modeTotal('cash');
    const cashExpenses = await this.todayCashExpenses();
    const dueInvoices = invoices.filter(i => i.balance_due > 0);
    return { today, sales_total: invoices.reduce((sum, i) => sum + i.total, 0), sales_count: invoices.length,
      cash, upi: modeTotal('upi'), card: modeTotal('card'), bank: modeTotal('bank'),
      collection_total: payments.reduce((sum, p) => sum + p.amount, 0), cash_expenses: cashExpenses,
      net_cash_in_hand: cash - cashExpenses, returns_total: 0,
      dues_created: dueInvoices.reduce((sum, i) => sum + i.balance_due, 0), dues_created_count: dueInvoices.length,
      dues_collected: 0, total_dues: (await this.getDues()).reduce((sum, d) => sum + d.balance_due, 0) };
  }
  async billingStats(): Promise<BillingStats> {
    const day = await this.getDayClose();
    return { today_sales: day.sales_total, today_collection: day.collection_total, total_dues: day.total_dues };
  }
  async getMyPermissions(): Promise<string[]> {
    const role = load<{ role?: string }>('om_user', {}).role;
    const basic = ['jobs_create', 'jobs_edit', 'jobs_status_change', 'billing_create', 'inventory_view'];
    return role === 'owner' ? [...basic, 'inventory_edit', 'purchases_manage', 'payment_collect', 'reports_view', 'expenses_manage', 'delete_anything', 'staff_manage'] : basic;
  }

  async listCustomersFull(opts: { q?: string; sort?: 'recent' | 'highest_due' | 'visits' }): Promise<Customer[]> {
    const ql = (opts.q ?? '').toLowerCase();
    return this.customers().filter((c) => c.name.toLowerCase().includes(ql) || c.mobile.includes(ql));
  }
  async getCustomerDetail(id: string): Promise<CustomerDetail> {
    const c = this.customers().find((x) => x.id === id) || { id, name: '', mobile: '' };
    const jobs = this.jobs().filter(j => j.customer_id === id);
    const bills = this.invoices().filter(i => i.customer_mobile === c.mobile);
    const ids = new Set(bills.map(i => i.id));
    return { customer: c, jobs, bills, payments: this.invoicePaymentRows().filter(p => ids.has(p.invoice_id)), returns: [],
      due: bills.reduce((sum, i) => sum + i.balance_due, 0), total_spent: bills.reduce((sum, i) => sum + i.total, 0),
      job_advance: jobs.reduce((sum, j) => sum + j.advance, 0), job_pending: 0, devices: [] };
  }
  async createCustomerFull(input: { name: string; mobile: string; altMobile?: string | null; area?: string | null; notes?: string | null; tag: CustomerTag }): Promise<Customer> {
    const c: Customer = { id: crypto.randomUUID(), name: input.name, mobile: input.mobile, alt_mobile: input.altMobile, area: input.area, notes: input.notes, tag: input.tag, address: null, created_at: new Date().toISOString() };
    this.setCustomers([c, ...this.customers()]);
    return c;
  }
  async updateCustomerFull(id: string, input: { name?: string; mobile?: string; altMobile?: string | null; area?: string | null; notes?: string | null; tag?: CustomerTag }): Promise<Customer> {
    const c = this.customers().find((x) => x.id === id);
    if (c) Object.assign(c, input);
    return c as Customer;
  }
  async softDeleteCustomer(): Promise<void> { /* mock */ }
  async mergeCustomers(keepId: string, mergeId: string): Promise<{ ok: boolean; keep: string; merged: string }> {
    return { ok: true, keep: keepId, merged: mergeId };
  }
  async customerDueTotal(): Promise<number> { return 0; }

  async listExpenses(opts: { from?: string | null; to?: string | null; category?: string; mode?: string } = {}): Promise<Expense[]> {
    return this.expenses().filter(e => e.status === 'active' && (!opts.from || e.expense_date >= opts.from) &&
      (!opts.to || e.expense_date <= opts.to) && (!opts.category || e.category === opts.category) && (!opts.mode || e.mode === opts.mode));
  }
  async expenseTotals(opts: { from?: string | null; to?: string | null } = {}): Promise<{ category: string; total: number; cash: number; upi: number; bank: number }[]> {
    const rows = await this.listExpenses(opts);
    return [...new Set(rows.map(e => e.category))].map(category => {
      const group = rows.filter(e => e.category === category);
      const total = (mode?: string) => group.filter(e => !mode || e.mode === mode).reduce((sum, e) => sum + e.amount, 0);
      return { category, total: total(), cash: total('cash'), upi: total('upi'), bank: total('bank') };
    });
  }
  async createExpense(input: { expenseDate: string; category: string; amount: number; mode: 'cash' | 'upi' | 'bank'; note?: string | null; billPhotoPath?: string | null }): Promise<Expense> {
    const e: Expense = { id: crypto.randomUUID(), expense_date: input.expenseDate, category: input.category, amount: input.amount, mode: input.mode, note: input.note, bill_photo_path: input.billPhotoPath, status: 'active', created_at: new Date().toISOString() };
    this.setExpenses([e, ...this.expenses()]);
    return e;
  }
  async updateExpense(): Promise<Expense> { throw new Error('mock'); }
  async softDeleteExpense(): Promise<void> { /* mock */ }
  async todayCashExpenses(): Promise<number> {
    return (await this.listExpenses({ from: istToday(), to: istToday(), mode: 'cash' })).reduce((sum, e) => sum + e.amount, 0);
  }
  async listExpenseCategories(): Promise<ExpenseCategory[]> {
    return ['Rent', 'Light bill', 'Salary', 'Tea/nasta', 'Transport', 'Internet/recharge', 'Repair tools', 'Marketing', 'Other'].map((n, i) => ({ name: n, sort_order: i + 1, active: true }));
  }
  async updateExpenseCategories(): Promise<void> { /* mock */ }

  async reportSales(from: string, to: string): Promise<SalesReportRow[]> {
    const invoices = this.invoices().filter(i => i.status === 'final' && i.billed_on >= from && i.billed_on <= to);
    return [...new Set(invoices.map(i => i.billed_on))].sort().map(day => {
      const rows = invoices.filter(i => i.billed_on === day);
      const ids = new Set(rows.map(i => i.id));
      const payments = this.invoicePaymentRows().filter(p => ids.has(p.invoice_id) && p.status === 'active');
      const mode = (m: BillPaymentMode) => payments.filter(p => p.mode === m).reduce((sum, p) => sum + p.amount, 0);
      return { day, invoice_type: 'all', invoice_count: rows.length, sales: rows.reduce((sum, i) => sum + i.total, 0),
        cash: mode('cash'), upi: mode('upi'), card: mode('card'), bank: mode('bank'),
        due: rows.reduce((sum, i) => sum + i.balance_due, 0), discount: rows.reduce((sum, i) => sum + i.discount, 0), returns_amount: 0, gst: 0 };
    });
  }
  async reportProfit(from: string, to: string): Promise<ProfitReport> {
    const rows = await this.reportSales(from, to);
    const sales = rows.reduce((sum, r) => sum + r.sales, 0);
    const expenses = (await this.listExpenses({ from, to })).reduce((sum, e) => sum + e.amount, 0);
    const invoiceIds = new Set(this.invoices().filter(i => i.billed_on >= from && i.billed_on <= to && i.status === 'final').map(i => i.id));
    const partsCost = load<InvoiceLine[]>('om_invoice_lines', []).filter(l => invoiceIds.has(l.invoice_id))
      .reduce((sum, l) => sum + (this.items().find(i => i.id === l.item_id)?.buy_price ?? 0) * l.qty, 0);
    return { sales, parts_cost: partsCost, expenses, gross_profit: sales - partsCost, net_profit: sales - partsCost - expenses,
      last_month_sales: 0, last_month_expenses: 0, last_month_net_profit: 0, sales_delta: 0, net_delta: 0 };
  }
  async reportRepairs(): Promise<RepairsReport> {
    return { received: 0, ready: 0, delivered: 0, cancelled: 0, avg_turnaround_days: 0, top_problems: [], top_brands: [], technician_counts: [] };
  }
  async reportStock(): Promise<StockReport> {
    return { total_value: this.items().reduce((sum, i) => sum + i.buy_price * i.stock_qty, 0),
      low_stock: this.items().filter(i => i.stock_qty <= i.low_stock_level).map(i => ({ id: i.id, name: i.name, item_code: i.item_code, stock: i.stock_qty, low_level: i.low_stock_level })),
      dead_stock: [], top_selling: [] };
  }
  async reportPurchases(): Promise<PurchasesReport> {
    return { purchases: [], supplier_dues: [] };
  }
  async reportCustomerDues(): Promise<CustomerDueRow[]> { return []; }
  async reportExpenses(from: string, to: string): Promise<ExpenseReportRow[]> {
    const rows = await this.listExpenses({ from, to });
    return (await this.expenseTotals({ from, to })).map(r => ({ ...r, count: rows.filter(e => e.category === r.category).length }));
  }
}

/** Select the development demo adapter or the connected Supabase adapter. */
export function getDataApi(): DataApi {
  return IS_MOCK ? new MockDataApi() : new SupabaseDataApi();
}
