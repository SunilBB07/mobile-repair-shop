// Optional maintainer tool: npm install --no-save --package-lock=false playwright @sparticuz/chromium
// Run npm run demo in another terminal, then node scripts/capture-screenshots.mjs.
import { chromium } from 'playwright';
import serverChromium from '@sparticuz/chromium';
import { mkdir, readFile, copyFile } from 'node:fs/promises';
const browser = await chromium.launch({ executablePath: await serverChromium.executablePath(), args: serverChromium.args, headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const failures = [];
page.on('pageerror', e => failures.push(e.message));
await page.goto('http://localhost:5173/login');
await page.evaluate(() => localStorage.setItem('om_user', JSON.stringify({ id: 'mock-owner', name: 'Owner', email: 'owner@example.com', role: 'owner' })));
await mkdir('docs/images/screenshots', { recursive: true });
for (const [name, route] of [['dashboard','dashboard'], ['jobs','jobs'], ['job-detail','jobs/demo-job-1'], ['stock','items'], ['customers','customers'], ['settings','settings'], ['pos','pos'], ['reports','reports']]) {
  await page.goto(`http://localhost:5173/${route}`);
  await page.waitForLoadState('networkidle');
  const ready = { jobs: 'DEMO-0001', stock: 'Galaxy A14 display', customers: 'Sample Customer A' }[name];
  if (ready) await page.getByText(ready, { exact: true }).first().waitFor();
  await page.screenshot({ path: `docs/images/screenshots/${name}.png` });
  if ((await page.locator('body').innerText()).includes('Something went wrong')) failures.push(`${route}: error boundary`);
}
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto('http://localhost:5173/dashboard');
await page.waitForLoadState('networkidle');
await page.screenshot({ path: 'docs/images/hero.png' });
// Replace legacy mockups too: they may contain old shop/customer details.
for (const [oldName, newName] of [['dashboard-390','dashboard'], ['jobs-list-390','jobs'], ['job-detail-390','job-detail']]) {
  await copyFile(`docs/images/screenshots/${newName}.png`, `mockups/${oldName}.png`);
}
const logo = (await readFile('docs/images/logo-dark.svg')).toString('base64');
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<html><body style="margin:0;background:#052e26;color:#ecfdf5;font-family:Arial,sans-serif"><main style="padding:64px"><img src="data:image/svg+xml;base64,${logo}" width="104" height="104"><div style="color:#6ee7b7;font-size:20px;letter-spacing:4px;margin-top:26px">FREE · OPEN SOURCE · MADE FOR YOUR SHOP</div><h1 style="font-size:62px;line-height:1.05;margin:22px 0">Mobile Repair<br>Shop Manager</h1><p style="font-size:27px;color:#a7f3d0">Repairs. Billing. Stock. Staff. All from your phone.</p><div style="margin-top:32px;font-size:18px">React + Supabase · Installable PWA · MIT License</div></main></body></html>`);
await page.screenshot({ path: 'public/og-image.png', scale: 'css' });
console.log(JSON.stringify({ screenshotRoutes: 8, failures }));
await browser.close();
if (failures.length) process.exitCode = 1;
