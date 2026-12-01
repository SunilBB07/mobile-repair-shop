// Optional browser check. Start npm run demo; install the optional browser
// dependencies documented in CONTRIBUTING.md before running this script.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import serverChromium from '@sparticuz/chromium';
const browser = await chromium.launch({ executablePath: await serverChromium.executablePath(), args: serverChromium.args, headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
const backendRequests = [];
const observe = p => {
  p.on('pageerror', e => errors.push(e.message));
  p.on('request', req => { if (/supabase\.(co|com)/.test(req.url())) backendRequests.push(req.url()); });
};
observe(page);
await page.goto('http://localhost:5173/login');
await page.getByPlaceholder('Your email').fill('owner@example.com');
await page.getByRole('button', { name: 'Send OTP', exact: true }).click();
await page.getByPlaceholder('6 digits').fill('123456');
await page.getByRole('button', { name: 'Sign In', exact: true }).click();
await page.waitForURL('**/jobs');
await page.getByText('DEMO-0001', { exact: true }).waitFor();
const data = await page.evaluate(async () => {
  const { getDataApi } = await import('/src/lib/data.ts');
  const api = getDataApi();
  return {
    jobs: await api.listJobs(), items: await api.listItems({}), suppliers: await api.listSuppliers(),
    invoices: await api.listInvoices({}), expenses: await api.listExpenses({}),
    payments: JSON.parse(localStorage.getItem('om_invoice_payments')),
    day: await api.getDayClose(),
  };
});
assert.equal(data.jobs.length, 10);
assert.equal(new Set(data.jobs.map(j => j.status)).size, 9);
assert.equal(data.items.length, 15);
assert.equal(new Set(data.items.map(i => i.type)).size, 3);
assert.equal(data.suppliers.length, 3);
assert.equal(data.expenses.length, 2);
assert.equal(data.invoices.length, 5);
assert.deepEqual([...new Set(data.payments.map(p => p.mode))].sort(), ['card', 'cash', 'upi']);
assert.equal(data.day.sales_total, data.invoices.reduce((sum, i) => sum + i.total, 0));
assert.equal(data.day.collection_total, data.payments.reduce((sum, p) => sum + p.amount, 0));
assert.equal(data.day.net_cash_in_hand, data.day.cash - data.day.cash_expenses);
assert.ok(data.day.sales_total > 0 && data.day.collection_total > 0 && data.day.net_cash_in_hand > 0);
for (const invoice of data.invoices) {
  assert.equal(invoice.paid_amount, data.payments.filter(p => p.invoice_id === invoice.id).reduce((sum, p) => sum + p.amount, 0));
  assert.equal(invoice.total, invoice.paid_amount + invoice.balance_due);
}
await page.getByRole('button', { name: 'More menu', exact: true }).click();
await page.getByRole('button', { name: 'Settings', exact: true }).click();
await page.waitForURL('**/settings');
await page.locator('input').nth(1).fill('Sample Test Shop');
await page.getByRole('button', { name: 'Save Profile', exact: true }).click();
await page.getByText('Shop profile saved', { exact: true }).waitFor();
await page.goto('http://localhost:5173/dashboard');
await page.getByRole('heading', { name: /Sample Test Shop/ }).waitFor();
await page.reload();
await page.getByRole('heading', { name: /Sample Test Shop/ }).waitFor();
const collection = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Today’s Sales and Collection', exact: true }) });
for (const label of ['Cash', 'UPI', 'Card+Bank']) assert.equal(await collection.getByText(label, { exact: true }).count(), 1);
assert.equal(await collection.getByText('₹1,950', { exact: true }).count(), 1);
// Confirm invoice and expense lists use the local fixtures instead of waiting on RPCs.
await page.goto('http://localhost:5173/bills');
await page.getByText('DEMO-INV-001', { exact: false }).waitFor();
await page.getByRole('button', { name: 'Counter sales', exact: true }).click();
await page.getByText('DEMO-INV-003', { exact: false }).waitFor();
await page.goto('http://localhost:5173/bills/demo-invoice-2');
await page.getByText('Wireless earbuds', { exact: true }).first().waitFor();
await page.goto('http://localhost:5173/expenses');
await page.getByText('Sample parts delivery', { exact: true }).waitFor();
await page.goto('http://localhost:5173/reports');
await page.getByText('₹6,149', { exact: true }).first().waitFor();
// Seed upgrades preserve visitor-created records and remain idempotent.
await page.evaluate(async () => {
  const { getDataApi } = await import('/src/lib/data.ts');
  const jobs = JSON.parse(localStorage.getItem('om_jobs'));
  localStorage.setItem('om_jobs', JSON.stringify([...jobs, { ...jobs[0], id: 'visitor-job' }]));
  localStorage.removeItem('om_demo_seed_v2');
  getDataApi();
  getDataApi();
});
assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('om_jobs')).length), 11);
// A separate context verifies staff password login without sharing the owner session.
const staff = await browser.newPage();
observe(staff);
await staff.goto('http://localhost:5173/login');
await staff.getByRole('button', { name: 'Email + Password', exact: true }).click();
await staff.getByPlaceholder('Your email').fill('staff@example.com');
await staff.getByPlaceholder('Your password').fill('sample-demo-only');
await staff.getByRole('button', { name: 'Sign In', exact: true }).click();
await staff.waitForURL('**/jobs');
assert.equal(await staff.evaluate(() => JSON.parse(localStorage.getItem('om_user')).role), 'staff');
assert.deepEqual(errors, []);
assert.deepEqual(backendRequests, []);
console.log('PASS: owner/staff login; fixture counts/statuses; consistent invoices, payments and day totals; one payment-method row; invoice/expense/report screens; profile persistence; idempotent seed upgrade; no Supabase requests or page errors.');
await browser.close();
