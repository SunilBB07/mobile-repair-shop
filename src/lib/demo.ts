import type { Customer, Expense, Invoice, InvoiceLine, Item, Job, JobStatus, Payment, Supplier } from './types';
import { istToday } from './format';

/** Fictional, browser-only fixtures. Never uploaded to a connected database. */
export function seedDemo() {
  const today = istToday();
  if (localStorage.getItem('om_demo_seed_v2') === today) return;
  const now = new Date().toISOString();
  const names = ['Aarav Shah', 'Meera Joshi', 'Kabir Rao', 'Riya Desai', 'Ishan Mehta', 'Tara Verma', 'Dev Soni', 'Nisha Kapoor', 'Neel Vora', 'Anaya Patel'];
  const customers: Customer[] = names.map((name, i) => ({
    id: `demo-customer-${i}`, name, mobile: `90000000${String(i + 1).padStart(2, '0')}`,
    area: ['Sample Market', 'Demo Park', 'Example Colony'][i % 3], tag: i === 1 ? 'VIP' : 'Regular', created_at: now,
  }));
  const statuses: JobStatus[] = ['received', 'checking', 'waiting_approval', 'waiting_part', 'in_repair', 'ready', 'delivered', 'not_repairable', 'returned', 'delivered'];
  const devices = [['Samsung', 'Galaxy A14'], ['Vivo', 'Y21'], ['Apple', 'iPhone 12'], ['Redmi', 'Note 12'], ['Oppo', 'A78'], ['Realme', 'C55'], ['Samsung', 'Galaxy M14'], ['OnePlus', 'Nord CE 3'], ['Motorola', 'G54'], ['Apple', 'iPhone 11']];
  const problems = ['Cracked display', 'Battery drains quickly', 'Charging port loose', 'Replacement display ordered', 'Microphone not working', 'Battery replaced; tested', 'Screen replacement complete', 'Board damage; repair declined', 'Returned after diagnosis', 'Charging repair complete'];
  const jobs: Job[] = customers.map((c, i) => ({
    id: `demo-job-${i}`, job_no: `DEMO-${String(i + 1).padStart(4, '0')}`, customer_id: c.id,
    customer_name: c.name, customer_mobile: c.mobile, brand: devices[i][0], model: devices[i][1],
    problems: problems[i], estimate: [1800, 950, 1200, 2200, 800, 950, 1800, 0, 300, 1500][i],
    advance: 0, warranty_days: 30, status: statuses[i], technician: i % 2 ? 'Demo Technician' : 'Owner',
    tracking_token: `demo-token-${i}`, photos: [], created_at: now, updated_at: now,
    ready_at: ['ready', 'delivered'].includes(statuses[i]) ? now : null,
    delivered_at: statuses[i] === 'delivered' ? now : null,
    closed_at: ['delivered', 'not_repairable', 'returned'].includes(statuses[i]) ? now : null,
    device_condition: { screen: true, frame: true }, accessories: ['SIM tray'],
  }));
  const stock: [string, Item['type'], string, string, string[], number, number, number][] = [
    ['Galaxy A14 display', 'Spare part', 'Display', 'Samsung', ['Galaxy A14', 'Galaxy A14 5G'], 1100, 1800, 2],
    ['Vivo Y21 battery', 'Spare part', 'Battery', 'Vivo', ['Y21', 'Y21s'], 400, 950, 8],
    ['iPhone 12 charging flex', 'Spare part', 'Flex', 'Apple', ['iPhone 12', 'iPhone 12 Pro'], 500, 1200, 6],
    ['Redmi Note 12 display', 'Spare part', 'Display', 'Redmi/Xiaomi', ['Note 12'], 1450, 2200, 4],
    ['Oppo A78 microphone board', 'Spare part', 'Speaker/Mic', 'Oppo', ['A78'], 250, 800, 7],
    ['Realme C55 battery', 'Spare part', 'Battery', 'Realme', ['C55'], 450, 950, 3],
    ['Galaxy M14 back panel', 'Spare part', 'Back panel', 'Samsung', ['Galaxy M14'], 250, 600, 9],
    ['USB-C braided cable', 'Accessory', 'Cable', 'Generic', ['USB-C devices'], 80, 150, 24],
    ['20W USB-C charger', 'Accessory', 'Charger', 'Generic', ['USB-C devices', 'iPhone 12'], 350, 650, 12],
    ['iPhone 12 clear case', 'Accessory', 'Cover', 'Generic', ['iPhone 12'], 75, 250, 18],
    ['Galaxy A14 tempered glass', 'Accessory', 'Tempered glass', 'Generic', ['Galaxy A14'], 25, 100, 35],
    ['Wireless earbuds', 'Accessory', 'Earphone/Buds', 'Generic', ['Bluetooth devices'], 800, 1299, 10],
    ['Portable power bank', 'Accessory', 'Power bank', 'Generic', ['USB-C devices', 'Micro-USB devices'], 650, 999, 5],
    ['Precision screwdriver kit', 'Tool', 'Screwdriver', 'Generic', ['Universal'], 300, 550, 6],
    ['Digital multimeter', 'Tool', 'Multimeter', 'Generic', ['Universal'], 450, 750, 2],
  ];
  const items: Item[] = stock.map(([name, type, category, brand, compatible_models, buy_price, sell_price, stock_qty], i) => ({
    id: `demo-item-${i}`, item_code: `ITEM-${String(i + 1).padStart(3, '0')}`, name, type, category, brand,
    compatible_models, buy_price, sell_price, stock_qty, mrp: sell_price, quality: 'A-grade',
    colour: null, barcode: null, rack: `${type === 'Spare part' ? 'A' : type === 'Accessory' ? 'B' : 'C'}-${i % 4 + 1}`,
    unit: 'pcs', low_stock_level: 3, photo_path: null, active: true, notes: 'Fictional demo item', created_at: now, updated_at: now,
  }));
  const suppliers: Supplier[] = ['Demo Parts Supply', 'Example Accessories', 'Sample Tools Depot'].map((name, i) => ({
    id: `demo-supplier-${i}`, name, shop_name: name, mobile: `90000000${31 + i}`, whatsapp: null,
    city: 'Demo City', gstin: null, notes: 'Fictional supplier', created_at: now, updated_at: now,
  }));
  const totals = [1800, 950, 1299, 600, 1500];
  const paid = [1800, 700, 1299, 600, 1500];
  const modes: Payment['mode'][] = ['cash', 'upi', 'card', 'cash', 'upi'];
  const jobIndexes = [6, 5, null, null, 9];
  const customerIndexes = [6, 5, 1, 2, 9];
  const invoices: Invoice[] = totals.map((total, i) => ({
    id: `demo-invoice-${i}`, invoice_no: `DEMO-INV-${String(i + 1).padStart(3, '0')}`,
    type: jobIndexes[i] === null ? 'sale' : 'job', job_id: jobIndexes[i] === null ? null : jobs[jobIndexes[i]!].id,
    customer_name: customers[customerIndexes[i]].name, customer_mobile: customers[customerIndexes[i]].mobile,
    billed_on: today, line_total: total, total, discount: 0, round_off: 0, advance: 0,
    gst_enabled: false, gst_rate: 0, gst_amount: 0, tax_mode: 'exclusive', paid_amount: paid[i], balance_due: total - paid[i],
    status: 'final', created_at: now, updated_at: now,
  }));
  const descriptions = ['Display replacement and fitting', 'Battery replacement', 'Wireless earbuds', 'Galaxy M14 back panel', 'Charging port repair'];
  const invoiceLines: InvoiceLine[] = invoices.map((inv, i) => ({
    id: `demo-invoice-line-${i}`, invoice_id: inv.id, line_no: 1, line_type: inv.type === 'job' ? 'labour' : 'item',
    item_id: i === 2 ? 'demo-item-11' : i === 3 ? 'demo-item-6' : null, description: descriptions[i],
    qty: 1, rate: inv.total, sell_price: inv.total, discount: 0, warranty_days: 30, line_total: inv.total,
  }));
  const payments: Payment[] = invoices.map((inv, i) => ({
    id: `demo-payment-${i}`, invoice_id: inv.id, mode: modes[i], amount: paid[i], receipt_no: `DEMO-RCPT-${i + 1}`,
    status: 'active', created_at: now,
  }));
  const expenses: Expense[] = [
    { id: 'demo-expense-0', expense_date: today, category: 'Transport', amount: 450, mode: 'cash', note: 'Sample parts delivery', status: 'active', created_at: now },
    { id: 'demo-expense-1', expense_date: today, category: 'Repair tools', amount: 250, mode: 'upi', note: 'Sample workbench supplies', status: 'active', created_at: now },
  ];
  for (const customer of customers) {
    const bills = invoices.filter(i => i.customer_mobile === customer.mobile);
    customer.visit_count = jobs.filter(j => j.customer_id === customer.id).length;
    customer.total_spent = bills.reduce((sum, i) => sum + i.total, 0);
    customer.current_due = bills.reduce((sum, i) => sum + i.balance_due, 0);
  }
  // Upgrade bundled fixtures while preserving records the visitor created.
  for (const [key, fixtures] of Object.entries({ om_customers: customers, om_jobs: jobs, om_items: items, om_suppliers: suppliers, om_invoices: invoices, om_invoice_lines: invoiceLines, om_invoice_payments: payments, om_expenses: expenses })) {
    const existing = JSON.parse(localStorage.getItem(key) || '[]') as { id: string }[];
    const kept = existing.filter(row => !row.id.startsWith('demo-'));
    localStorage.setItem(key, JSON.stringify([...fixtures, ...kept]));
  }
  const settings = JSON.parse(localStorage.getItem('om_settings') || '{}');
  localStorage.setItem('om_settings', JSON.stringify({ shop_address: '12 Sample Market, Demo City', shop_phone: '9000000099', shop_whatsapp: '919000000099', ...settings }));
  localStorage.setItem('om_demo_seed_v2', today);
}
