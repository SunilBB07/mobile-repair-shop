// Type definitions — Supabase tables ke saath match

export type JobStatus =
  | 'received' | 'checking' | 'waiting_approval' | 'waiting_part'
  | 'in_repair' | 'ready' | 'delivered' | 'not_repairable' | 'returned';

export const JOB_STATUSES: JobStatus[] = [
  'received', 'checking', 'waiting_approval', 'waiting_part',
  'in_repair', 'ready', 'delivered', 'not_repairable', 'returned',
];

export type Role = 'owner' | 'staff';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export type CustomerTag = 'Regular' | 'VIP' | 'Dealer' | 'Blacklist';

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  alt_mobile?: string | null;
  area?: string | null;
  notes?: string | null;
  tag?: CustomerTag;
  address?: string | null;
  created_at?: string;
  updated_at?: string;
  visit_count?: number;
  total_spent?: number;
  current_due?: number;
}

export interface Expense {
  id: string;
  expense_date: string;
  category: string;
  amount: number;
  mode: 'cash' | 'upi' | 'bank';
  note?: string | null;
  bill_photo_path?: string | null;
  status: string;
  created_by_email?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ExpenseCategory {
  name: string;
  sort_order: number;
  active: boolean;
}

export interface CustomerDetail {
  customer: Customer;
  jobs: Job[];
  bills: Invoice[];
  payments: Payment[];
  returns: Return[];
  due: number;
  total_spent: number;
  job_advance: number;
  job_pending: number;
  devices: { brand: string; model: string; imei1: string; imei2: string }[];
}

export interface SalesReportRow {
  day: string;
  invoice_type: string;
  invoice_count: number;
  sales: number;
  cash: number;
  upi: number;
  card: number;
  bank: number;
  due: number;
  discount: number;
  returns_amount: number;
  gst: number;
}

export interface ProfitReport {
  sales: number;
  parts_cost: number;
  expenses: number;
  gross_profit: number;
  net_profit: number;
  last_month_sales: number;
  last_month_expenses: number;
  last_month_net_profit: number;
  sales_delta: number;
  net_delta: number;
}

export interface RepairsReport {
  received: number;
  ready: number;
  delivered: number;
  cancelled: number;
  avg_turnaround_days: number;
  top_problems: { problem: string; count: number }[];
  top_brands: { brand: string; count: number }[];
  technician_counts: { technician: string; count: number }[];
}

export interface StockReport {
  total_value: number;
  low_stock: { id: string; name: string; item_code: string; stock: number; low_level: number }[];
  dead_stock: { id: string; name: string; item_code: string; stock: number }[];
  top_selling: { id: string; name: string; item_code: string; qty: number; revenue: number }[];
}

export interface PurchasesReport {
  purchases: { id: string; purchase_no: string; supplier: string; purchased_on: string; total: number; paid: number; due: number }[];
  supplier_dues: { supplier: string; mobile: string; bought: number; paid: number; due: number }[];
}

export interface CustomerDueRow {
  customer_name: string;
  customer_mobile: string;
  due: number;
  oldest_billed_on: string;
}

export interface ExpenseReportRow {
  category: string;
  total: number;
  cash: number;
  upi: number;
  bank: number;
  count: number;
}

export interface JobHistoryEntry {
  id: string;
  job_id: string;
  from_status?: string | null;
  to_status: string;
  by_user?: string | null;
  note?: string | null;
  created_at: string;
}

export interface Job {
  id: string;
  job_no: string;
  customer_id?: string | null;
  customer_name: string;
  customer_mobile: string;
  brand?: string | null;
  model?: string | null;
  colour?: string | null;
  imei1?: string | null;
  imei2?: string | null;
  problems?: string;
  device_condition?: Record<string, boolean>;
  accessories?: string[];
  estimate: number;
  advance: number;
  expected_delivery?: string | null;
  technician?: string | null;
  internal_note?: string | null;
  warranty_days: number;
  status: JobStatus;
  tracking_token: string;
  photos: string[];
  signature_url?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
  ready_at?: string | null;
  delivered_at?: string | null;
  closed_at?: string | null;
}

export type JobInput = Omit<Job, 'id' | 'job_no' | 'status' | 'tracking_token' | 'photos' | 'signature_url' | 'created_by' | 'created_at' | 'updated_at' | 'ready_at' | 'delivered_at' | 'closed_at'>;

export interface AuditEntry {
  id: string;
  user_email?: string | null;
  action: string;
  entity: string;
  entity_id?: string | null;
  detail?: Record<string, unknown> | null;
  created_at: string;
}

/* =====================================================================
 * PHASE 3 — Inventory, Purchases & Suppliers
 * ===================================================================== */

export type ItemType = 'Spare part' | 'Accessory' | 'Tool' | 'Other';
export type ItemQuality = 'Original' | 'OG' | 'Copy' | 'A-grade';
export type MovementType =
  | 'opening' | 'purchase' | 'sale' | 'used_in_job'
  | 'return_in' | 'return_to_supplier' | 'adjustment' | 'damaged';
export type PaymentMode = 'Cash' | 'UPI' | 'Bank';

export interface Item {
  id: string;
  item_code: string;
  name: string;
  type: ItemType;
  category: string | null;
  brand: string | null;
  compatible_models: string[];
  quality: ItemQuality;
  colour: string | null;
  barcode: string | null;
  rack: string | null;
  buy_price: number;
  sell_price: number;
  mrp: number;
  stock_qty: number;
  unit: string;
  low_stock_level: number;
  photo_path: string | null;
  active: boolean;
  notes: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ItemStaff {
  id: string;
  item_code: string;
  name: string;
  type: ItemType;
  category: string | null;
  brand: string | null;
  compatible_models: string[];
  quality: ItemQuality;
  colour: string | null;
  barcode: string | null;
  rack: string | null;
  sell_price: number;
  mrp: number;
  stock_qty: number;
  unit: string;
  low_stock_level: number;
  photo_path: string | null;
  active: boolean;
  notes: string | null;
  updated_at: string;
}

export type ItemInput = Omit<Item, 'id' | 'item_code' | 'stock_qty' | 'created_by' | 'created_at' | 'updated_at'> & {
  opening_stock?: number;
};

/** Filters for list_items / list_items_staff */
export interface ItemFilters {
  q?: string;          // search name, brand, compatible_models, barcode
  type?: string;       // Spare part | Accessory | Tool | Other
  category?: string;
  brand?: string;
  model?: string;      // exact match in compatible_models (case-insensitive)
  quality?: string;
  lowOnly?: boolean;
  outOnly?: boolean;
  page?: number;
  limit?: number;
}

/** A facet count row returned by item_facet_counts */
export interface ItemFacet {
  dimension: 'category' | 'brand';
  name: string;
  count: number;
}

/** Result of the duplicate compatible-model check */
export interface ItemDuplicateResult {
  duplicate: boolean;
  overlapping: string[];
}

export interface StockMovement {
  id: string;
  item_id: string;
  qty_change: number;
  movement_type: MovementType;
  ref_type: string | null;
  ref_id: string | null;
  cost_price: number;
  note: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface Supplier {
  id: string;
  name: string;
  shop_name: string | null;
  mobile: string;
  whatsapp: string | null;
  city: string | null;
  gstin: string | null;
  notes: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupplierSummary {
  supplier: Supplier;
  total_bought: number;
  total_paid: number;
  balance_due: number;
}

export interface PurchaseItemInput {
  item_id: string;
  qty: number;
  buy_price: number;
  sell_price_updated?: number | null;
}

export interface Purchase {
  id: string;
  purchase_no: string;
  supplier_id: string;
  bill_no: string | null;
  purchased_on: string;
  extra_charges: number;
  discount: number;
  total: number;
  paid_amount: number;
  bill_photo_path: string | null;
  status: 'open' | 'cancelled';
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupplierPayment {
  id: string;
  supplier_id: string;
  amount: number;
  mode: PaymentMode;
  paid_on: string;
  note: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface DashboardStats {
  low_stock_count: number;
  stock_value?: number;
  supplier_dues?: number;
}

export interface LowStockItem {
  id: string;
  item_code: string;
  name: string;
  category: string | null;
  brand: string | null;
  compatible_models: string[];
  quality: ItemQuality;
  stock_qty: number;
  unit: string;
  low_stock_level: number;
  sell_price: number;
  mrp: number;
}

export interface ImportResult {
  ok: boolean;
  item_code: string | null;
  message: string;
}

/* =====================================================================
 * PHASE 4 — Billing, Counter Sale & Dues
 * ===================================================================== */

export type InvoiceType = 'job' | 'sale';
export type InvoiceStatus = 'final' | 'cancelled';
export type BillLineType = 'item' | 'labour' | 'other';
export type BillPaymentMode = 'cash' | 'upi' | 'card' | 'bank' | 'due';
export type ReturnMode = 'cash' | 'credit';

export interface BillLineInput {
  line_type: BillLineType;
  item_id?: string | null;
  description?: string;
  qty: number;
  rate: number;
  discount?: number;
  hsn_sac?: string | null;
  warranty_days?: number;
  line_no?: number;
}

export interface BillInput {
  lines: BillLineInput[];
  discount?: number;
  round_off?: number;
  gst_enabled?: boolean;
}

export interface InvoiceLine {
  id: string;
  invoice_id: string;
  line_no: number;
  line_type: BillLineType;
  item_id?: string | null;
  description: string;
  qty: number;
  rate: number;
  discount: number;
  sell_price: number;
  hsn_sac?: string | null;
  warranty_days: number;
  line_total: number;
}

export interface Invoice {
  id: string;
  invoice_no: string;
  type: InvoiceType;
  job_id?: string | null;
  customer_name?: string | null;
  customer_mobile?: string | null;
  billed_on: string;
  line_total: number;
  discount: number;
  round_off: number;
  gst_enabled: boolean;
  gst_rate: number;
  tax_mode: string;
  gst_amount: number;
  gstin?: string | null;
  total: number;
  advance: number;
  paid_amount: number;
  balance_due: number;
  status: InvoiceStatus;
  cancel_reason?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  invoice_id: string;
  mode: BillPaymentMode;
  amount: number;
  upi_ref?: string | null;
  receipt_no: string;
  status: 'active' | 'reversed';
  created_by?: string | null;
  created_at: string;
}

export interface ReturnLine {
  item_id: string;
  qty: number;
}

export interface Return {
  id: string;
  credit_no: string;
  invoice_id: string;
  reason: string;
  refund_mode: ReturnMode;
  refund_amount: number;
  status: 'active' | 'reversed';
  created_by?: string | null;
  created_at: string;
}

export interface DueEntry {
  type: InvoiceType;
  billed_on: string | null;
  invoice_id: string | null;
  invoice_no: string;
  balance_due: number;
  days_pending: number;
  customer_name?: string | null;
  customer_mobile?: string | null;
}

export interface DayCloseSummary {
  today: string;
  sales_total: number;
  sales_count: number;
  cash: number;
  upi: number;
  card: number;
  bank: number;
  collection_total: number;
  cash_expenses: number;
  net_cash_in_hand: number;
  returns_total: number;
  dues_created: number;
  dues_created_count: number;
  dues_collected: number;
  total_dues: number;
}

export interface BillingStats {
  today_sales: number;
  today_collection: number;
  total_dues: number;
}
