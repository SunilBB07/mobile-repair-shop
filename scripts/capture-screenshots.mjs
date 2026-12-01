// Optional maintainer tool: npm install --no-save --package-lock=false playwright @sparticuz/chromium
// Start npm run demo, then node scripts/capture-screenshots.mjs.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import serverChromium from '@sparticuz/chromium';
import { mkdir, readFile } from 'node:fs/promises';

const browser = await chromium.launch({ executablePath: await serverChromium.executablePath(), args: serverChromium.args, headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const failures = [];
page.on('pageerror', e => failures.push(e.message));
await page.goto('http://localhost:5173/login');
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('om_user', JSON.stringify({ id: 'mock-owner', name: 'Owner', email: 'owner@example.com', role: 'owner' }));
});
await mkdir('docs/images/screenshots', { recursive: true });
const screens = [
  ['dashboard', 'dashboard', 'Today’s Sales'],
  ['jobs', 'jobs', 'DEMO-0001'],
  ['job-detail', 'jobs/demo-job-1', 'Meera Joshi'],
  ['stock', 'items', 'Galaxy A14 display'],
  ['customers', 'customers', 'Aarav Shah'],
  ['settings', 'settings', 'Shop profile'],
  ['pos', 'pos', 'USB-C braided cable'],
  ['reports', 'reports', 'Total sales'],
];
for (const [name, route, ready] of screens) {
  await page.goto(`http://localhost:5173/${route}`);
  await page.getByText(ready, { exact: true }).first().waitFor();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `docs/images/screenshots/${name}.png`, animations: 'disabled' });
  assert.equal(await page.evaluate(() => innerWidth), 390);
  if ((await page.locator('body').innerText()).includes('Something went wrong')) failures.push(`${route}: error boundary`);
}
// Original composition made only from the app captures above. No third-party artwork.
const image = async path => `data:image/png;base64,${(await readFile(path)).toString('base64')}`;
const [dashboard, jobs, stock] = await Promise.all(['dashboard', 'jobs', 'stock'].map(name => image(`docs/images/screenshots/${name}.png`)));
const logo = `data:image/svg+xml;base64,${(await readFile('docs/images/logo.svg')).toString('base64')}`;
const hero = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
await hero.setContent(`<!doctype html><html><head><style>
*{box-sizing:border-box}body{margin:0;width:1600px;height:900px;overflow:hidden;font-family:Arial,sans-serif;color:#064e3b;background:radial-gradient(ellipse at 15% 5%,#d1fae5 0,transparent 55%),radial-gradient(ellipse at 90% 80%,#a7f3d0 0,transparent 55%),linear-gradient(135deg,#f0fdf4,#ecfdf5 55%,#d1fae5)}
header{height:150px;padding:34px 90px;display:flex;align-items:center;justify-content:space-between}.brand{display:flex;align-items:center;gap:18px}.brand img{width:70px;height:70px}h1{font-size:34px;letter-spacing:-1px;margin:0 0 8px}p{font-size:20px;color:#047857;margin:0}.badge{border:1px solid #6ee7b7;padding:12px 18px;border-radius:24px;background:#ffffff99;font-size:15px;font-weight:700;letter-spacing:1px}
main{display:flex;justify-content:center;align-items:flex-start;gap:80px;padding-top:10px}.phone{width:300px;border:7px solid #063f32;border-radius:34px;background:#063f32;overflow:hidden;box-shadow:0 25px 50px #064e3b26;flex-shrink:0}.phone img{display:block;width:286px;height:auto}.left{transform:translateY(34px) rotate(-3deg)}.right{transform:translateY(34px) rotate(3deg)}.caption{text-align:center;font-size:14px;letter-spacing:2px;font-weight:700;color:#047857;margin-top:16px}footer{position:absolute;bottom:22px;left:0;right:0;text-align:center;font-size:15px;letter-spacing:1px;color:#047857}
</style></head><body><header><div class="brand"><img src="${logo}" alt=""><div><h1>Mobile Repair Shop Manager</h1><p>Repairs, billing and stock. All from your phone.</p></div></div><div class="badge">FREE &amp; OPEN SOURCE</div></header><main>
<div class="left"><div class="phone"><img src="${jobs}" alt="Repair jobs"></div><div class="caption">EVERY REPAIR, ORGANIZED</div></div>
<div><div class="phone"><img src="${dashboard}" alt="Dashboard"></div><div class="caption">YOUR DAY AT A GLANCE</div></div>
<div class="right"><div class="phone"><img src="${stock}" alt="Stock"></div><div class="caption">THE RIGHT PART, IN STOCK</div></div>
</main><footer>FICTIONAL DEMO DATA · INSTALLABLE ON YOUR PHONE · MIT LICENSE</footer></body></html>`);
await hero.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
await hero.screenshot({ path: 'docs/images/hero.png' });
console.log(JSON.stringify({ screenshotRoutes: screens.length, screenshotSize: '780×1688', heroSize: '1600×900', failures }));
await browser.close();
if (failures.length) process.exitCode = 1;
