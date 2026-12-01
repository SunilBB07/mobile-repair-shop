/**
 * Shared English UI copy.
 *
 * Database values / RPC names do not change — only user-facing text is kept here
 * so the text can be changed easily later.
 * Use title case for buttons/headings and sentence case for messages.
 */

import type { BillPaymentMode, JobStatus, Role } from './types';

/* ===================== Job status ===================== */

export const STATUS_LABEL: Record<JobStatus, string> = {
  received: 'Received',
  checking: 'Diagnosing',
  waiting_approval: 'Awaiting Approval',
  waiting_part: 'Awaiting Part',
  in_repair: 'In Repair',
  ready: 'Ready',
  delivered: 'Delivered',
  not_repairable: 'Not Repairable',
  returned: 'Returned',
};

export const STATUS_SHORT: Record<JobStatus, string> = {
  received: 'Received',
  checking: 'Diagnosing',
  waiting_approval: 'Approval',
  waiting_part: 'Part',
  in_repair: 'Repair',
  ready: 'Ready',
  delivered: 'Delivered',
  not_repairable: 'Not Repairable',
  returned: 'Returned',
};

/* ===================== Payment modes ===================== */

export const PAYMENT_MODE_LABEL: Record<BillPaymentMode, string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  bank: 'Bank',
  due: 'Due',
};

/* ===================== Roles ===================== */

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  staff: 'Staff',
};

/* ===================== Relative dates ===================== */

export const REL_TODAY = 'Today';
export const REL_YESTERDAY = 'Yesterday';
export const relDays = (n: number): string => `${n} day${n === 1 ? '' : 's'} ago`;

/* ===================== Auth / Login ===================== */

export const AUTH = {
  appName: 'Mobile Repair Shop Manager',
  tagline: 'Mobile Repair Shop — repair, billing and inventory',
  demoMode: 'Demo: fictional data, saved only in this browser. Use owner@example.com or staff@example.com with code 123456, or any demo password of at least 6 characters. Sample invoices and sales reports are included. Billing changes, staff invites and backups need Supabase.',
  email: 'Email',
  emailPlaceholder: 'Your email',
  password: 'Password',
  passwordPlaceholder: 'Your password',
  otp: 'OTP',
  otpPlaceholder: '6 digits',
  otpSent: 'OTP sent to your email',
  sendOtp: 'Send OTP',
  otpSentTo: 'Enter the code sent to your email',
  useEmailPassword: 'Email + Password',
  loginWithGoogle: 'Sign in with Google',
  signIn: 'Sign In',
  signingIn: 'Signing in…',
  invalidEmail: 'Enter a valid email',
  invalidOtp: 'Enter the OTP',
  passwordMin: 'Password must be at least 6 characters',
  forgotPassword: 'Forgot password?',
  resetPassword: 'Reset Password',
  resetSent: 'If an account exists, a reset link has been sent.',
  newPassword: 'New Password',
  confirmPassword: 'Confirm Password',
  passwordsDontMatch: 'Passwords do not match',
  backToLogin: 'Back to sign in',
  resetSuccess: 'Password updated. You can now sign in.',
  resetError: 'Could not reset password. Try again.',
  noAccess: 'Your account does not have access. Contact the shop owner.',
  wrongCredentials: 'Wrong email or password',
  tooManyAttempts: 'Too many attempts. Wait a moment and try again.',
  otpFailed: 'Could not verify the OTP. Try again.',
  emailNotSent: 'OTP could not be sent. Try again.',
  loginFailed: 'Sign in failed. Try again.',
  googleFailed: 'Google sign-in failed. Try again.',
  onlyStaff: 'Only emails on the shop staff list can sign in.',
  callbackTitle: 'Signing you in',
  processing: 'Processing…',
  tryAgain: 'Try again',
  callbackErrors: {
    server: 'A server issue occurred. Wait and try again.',
    captcha: 'Verification failed. Try signing in again.',
    rate: 'Too many attempts. Wait and try again.',
    redirect: 'Redirect URL is misconfigured. Check the setup steps.',
    generic: 'Sign-in failed. Try again.',
  },
} as const;

/* ===================== Common actions ===================== */

export const ACTIONS = {
  save: 'Save',
  saved: 'Saved',
  cancel: 'Cancel',
  delete: 'Delete',
  deleted: 'Deleted',
  edit: 'Edit',
  back: 'Back',
  close: 'Close',
  add: 'Add',
  search: 'Search',
  filter: 'Filter',
  viewAll: 'View all',
  confirm: 'Confirm',
  done: 'Done',
  retry: 'Retry',
} as const;

/* ===================== Dashboard ===================== */

export const DASH = {
  todaySummary: 'Today’s Summary',
  todayActivity: 'Today’s Activity',
  newJobs: 'New Jobs',
  ready: 'Ready',
  todaySales: 'Today’s Sales',
  collection: 'Collection',
  salesAndCollection: 'Sales and Collection',
  cash: 'Cash',
  upi: 'UPI',
  cardBank: 'Card + Bank',
  expenses: 'Expenses',
  netCash: 'Cash in Hand',
  readyDeliver: 'Ready, delivery pending',
  readyDeliverSub: 'Ready for 3+ days but not delivered',
  allGood: 'All clear',
  pendingDues: 'Outstanding Payments',
  noDues: 'No dues',
  lowStock: 'Low Stock',
  noLowStock: 'Stock is fine',
  weekSales: 'Last 7 days sales',
  monthCards: {
    sales: 'Sales',
    collection: 'Collection',
    profit: 'Profit',
    expenses: 'Expenses',
    unchanged: 'No change',
  },
  noJobsToday: 'No jobs today',
  noJobsTodaySub: 'Create a job sheet to get started',
  newJob: 'New Job',
} as const;

/* ===================== Jobs ===================== */

export const JOBS = {
  title: 'Jobs',
  searchPlaceholder: 'Search job no, customer or device',
  all: 'All',
  filterReceived: 'Received',
  filterRepair: 'Repair',
  filterReady: 'Ready',
  filterDelivered: 'Delivered',
  noJobs: 'No jobs found',
  noJobsSub: 'Create a job or change the filter',
  loading: 'Loading more',
  allShown: 'All jobs shown',
  newJob: 'New Job',
  daysAgo: 'days ago',
} as const;

/* ===================== Job detail ===================== */

export const JOB_DETAIL = {
  edit: 'Edit',
  deviceAndCharges: 'Device and Charges',
  device: 'Device',
  imei1: 'IMEI 1',
  imei2: 'IMEI 2',
  problems: 'Problems',
  estimate: 'Estimate',
  advance: 'Advance',
  expected: 'Expected',
  technician: 'Technician',
  warranty: 'Warranty',
  received: 'Received',
  internalNote: 'Internal note',
  conditionAccessories: 'Condition and Accessories',
  deviceLock: 'Device Lock',
  photos: 'Device Photos',
  photosMax: 'Max 6 photos',
  signature: 'Customer Signature',
  billing: 'Billing',
  billExists: 'Bill is ready',
  billNotExists: 'No bill for this job yet',
  viewBill: 'View Bill',
  createBill: 'Create Bill',
  deliver: 'Deliver',
  delivering: 'Delivering…',
  tracking: 'Tracking Link',
  copyTracking: 'Copy tracking link',
  sendTracking: 'Send tracking link on WhatsApp',
  regenerate: 'Regenerate link',
  regenerateConfirm: 'Changing the link will disable the old QR/link. Are you sure?',
  regenerateTitle: 'Change link?',
  regenerateConfirmLabel: 'Change',
  printJob: 'Print Job Card',
  printA4: 'A4',
  print58: '58mm',
  print80: '80mm',
  deleteJob: 'Delete Job',
  deleteConfirmTitle: 'Delete job?',
  deleteConfirmMsg: 'This job will be permanently deleted. This action is for the owner.',
  deleteConfirmLabel: 'Delete',
  deleted: 'Job deleted',
  statusChanged: (label: string) => `Status set to ${label}`,
  delivered: 'Job delivered',
} as const;

/* ===================== New Job ===================== */

export const JOB_NEW = {
  title: 'New Job',
  sections: {
    customer: 'Customer',
    device: 'Device',
    notes: 'Notes and Charges',
  },
  save: 'Save Job',
  saving: 'Saving…',
  saveSuccess: (no: string) => `${no} saved`,
  backToJobs: 'Jobs',
} as const;

/* ===================== POS / Bill ===================== */

export const POS = {
  title: 'Counter Sale',
  scan: 'Scan',
  wa: 'WA',
  cart: 'Cart',
  cartEmpty: 'Cart is empty',
  cartItems: (n: number) => `${n} item${n === 1 ? '' : 's'}`,
  customerName: 'Customer name (optional)',
  mobile: 'Mobile (optional)',
  discount: 'Discount',
  subtotal: 'Subtotal',
  gst: 'GST 18%',
  total: 'Total',
  makeBill: (total: string) => `Make Bill — ${total}`,
  making: 'Creating…',
  billSuccess: 'Bill created',
  noItems: 'No items found',
  noItemsSub: 'Search or scan an item',
} as const;

export const BILL = {
  billLines: 'Bill Lines',
  item: 'Item',
  labour: 'Labour',
  other: 'Other',
  noLines: 'No lines — add an item or labour',
} as const;

/* ===================== Confirm dialogs (generic) ===================== */

export const CONFIRM = {
  deleteTitle: 'Delete?',
  deleteMsg: 'This will be permanently deleted.',
  deleteLabel: 'Delete',
} as const;

/* ===================== Empty states ===================== */

export const EMPTY = {
  noRecords: 'No records',
  noRecordsSub: 'Change the filter to view',
  noData: 'No data',
} as const;

/* ===================== Misc page titles ===================== */

export const TITLES = {
  customers: 'Customers',
  items: 'Items',
  inventory: 'Inventory',
  suppliers: 'Suppliers',
  purchases: 'Purchases',
  dues: 'Outstanding',
  expenses: 'Expenses',
  reports: 'Reports',
  settings: 'Settings',
  staff: 'Staff',
  audit: 'Audit Log',
  backup: 'Backup',
  dayClose: 'Day Close',
  invoices: 'Invoices',
  track: 'Track Your Repair',
} as const;

/* ===================== Tracking (public) ===================== */

export const TRACK = {
  title: 'Track Your Repair',
  subtitle: 'Enter your job number or phone to check the status.',
  jobNumber: 'Job Number',
  phone: 'Phone Number',
  check: 'Check Status',
  searching: 'Checking…',
  notFound: 'No job found for this number.',
  call: 'Call',
  whatsapp: 'WhatsApp',
  shop: 'Shop',
  status: 'Status',
  jobNo: 'Job No',
  customer: 'Customer',
  device: 'Device',
  received: 'Received on',
  step: 'Step',
  history: 'History',
  noHistory: 'No history yet.',
  back: 'Back',
  scan: 'Scan QR',
} as const;

/* ===================== CSV headers ===================== */

export const CSV = {
  date: 'Date',
  day: 'Day',
  type: 'Type',
  invoiceNo: 'Invoice No',
  invoiceType: 'Invoice Type',
  customer: 'Customer',
  phone: 'Phone',
  item: 'Item',
  qty: 'Qty',
  rate: 'Rate',
  amount: 'Amount',
  sales: 'Sales',
  collection: 'Collection',
  discount: 'Discount',
  returns: 'Returns',
  bills: 'Bills',
  billCount: 'Bill Count',
  paymentMode: 'Payment Mode',
  status: 'Status',
  expenseCategory: 'Expense Category',
  note: 'Note',
  supplier: 'Supplier',
  balanceDue: 'Balance Due',
  total: 'Total',
} as const;

/* ===================== WhatsApp templates ===================== */

export const WA = {
  receipt: 'Receipt',
  statusUpdate: 'Status update',
  phoneReady: 'Phone ready',
  invoice: 'Bill (invoice)',
} as const;

/* ===================== Settings ===================== */

export const SETTINGS = {
  shopProfile: 'Shop Profile',
  numbering: 'Numbering & Repair',
  whatsapp: 'WhatsApp Templates',
  toggles: 'Toggles',
  account: 'My Account',
} as const;

/* ===================== Inventory ===================== */

export const INV = {
  lowStock: 'Low Stock',
  lowStockList: 'Low-stock list',
  stockValue: 'Stock value (buy price)',
  supplierDues: 'Total supplier dues',
  orderList: 'Send low-stock order list to supplier',
  allClear: 'Stock is fine',
  allClearSub: 'No item is below its low-stock level.',
  sendWhatsapp: 'WhatsApp',
} as const;

/* ===================== Day close ===================== */

export const DAY_CLOSE = {
  title: 'Close Today',
  closeDay: 'Close Day',
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  bank: 'Bank',
  expenses: 'Today’s Cash Expenses',
  cashMatch: 'Cash matches',
  difference: 'Difference:',
  whatsappReport: 'WhatsApp report',
} as const;

/* ===================== Dues ===================== */

export const DUE = {
  title: 'Outstanding (Dues)',
  noDues: 'No outstanding amount',
  noDuesSub: 'All bills are paid',
  remind: 'WA',
  collect: 'Collect Due',
} as const;

/* ===================== Item detail ===================== */

export const ITEM = {
  lowStock: 'Low stock',
  out: 'Out',
  noMovement: 'No movement yet',
  noMovementSub: 'The ledger will show up after a purchase or adjustment',
  notes: 'Notes',
} as const;

/* ===================== Purchase ===================== */

export const PURCHASE = {
  newEntry: 'New Purchase Entry',
  noItems: 'No item lines',
  saved: 'Purchase saved',
  ownerOnly: 'Owners only',
  ownerOnlySub: 'Sign in as the owner to view',
  addSupplierFirst: 'Add a supplier first',
  addSupplierSub: 'Add your first supplier from the Suppliers page',
} as const;

/* ===================== Supplier ===================== */

export const SUPPLIER = {
  noPurchases: 'No purchases',
} as const;

/* ===================== Reports ===================== */

export const REPORTS = {
  ownerOnly: 'Reports are for owners',
  ownerOnlySub: 'Sign in as the owner to view',
  noSale: 'No sales in this range',
  noDue: 'No dues',
  noExpense: 'No expenses in this range',
  exportCsv: 'CSV Export',
} as const;
