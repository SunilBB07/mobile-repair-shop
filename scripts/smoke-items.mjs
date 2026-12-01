// Start npm run demo first. Optional test dependencies (not needed for app builds):
// npm install --no-save --package-lock=false playwright @sparticuz/chromium bwip-js
// node scripts/smoke-items.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import serverChromium from '@sparticuz/chromium';
import bwip from 'bwip-js';

const browser = await chromium.launch({ executablePath: await serverChromium.executablePath(), args: serverChromium.args, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://localhost:5173/login');
  await page.evaluate(() => localStorage.setItem('om_user', JSON.stringify({ id: 'mock-owner', name: 'Owner', email: 'owner@example.com', role: 'owner' })));
  await page.goto('http://localhost:5173/items');
  await page.getByText('Galaxy A14 display', { exact: true }).waitFor();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  const search = page.getByRole('textbox', { name: 'Search items', exact: true });

  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await page.getByPlaceholder('15-digit IMEI').count(), 0);
    assert.equal(await page.getByText(/Scan with the camera or type the 15-digit IMEI/).count(), 0);
    assert.ok(await search.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
    const scanBox = await page.getByRole('button', { name: 'Scan barcode', exact: true }).boundingBox();
    assert.equal(scanBox.width, 40);
    assert.equal(scanBox.height, 40);
    if (width === 390) {
      const fits = await search.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const placeholder = getComputedStyle(el, '::placeholder');
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.font = `${placeholder.fontSize} ${placeholder.fontFamily}`;
        const textWidth = ctx.measureText(el.placeholder).width + (parseFloat(placeholder.letterSpacing) || 0) * el.placeholder.length;
        return textWidth <= rect.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      });
      assert.ok(fits, 'Full placeholder should fit at 390px');
    }
    await page.getByRole('button', { name: 'Find by model', exact: true }).click();
    const model = page.getByRole('combobox', { name: 'Phone model', exact: true });
    const modelBox = await model.boundingBox();
    const searchBox = await search.boundingBox();
    assert.ok(modelBox.y >= searchBox.y + searchBox.height, 'Model input must have its own row');
    assert.ok(await model.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await model.fill('Y21');
    await model.press('Enter');
    await page.getByText('Vivo Y21 battery', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Clear model filter', exact: true }).click();
    await page.getByText('Galaxy A14 display', { exact: true }).waitFor();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await search.fill('charging flex');
  await page.getByText('iPhone 12 charging flex', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await page.getByText('Galaxy A14 display', { exact: true }).waitFor();

  // Simulate a camera stream from a generated barcode image. ZXing performs the
  // actual decoding; neither the component nor its result callback is mocked.
  const camera = async (bcid, text, mode = 'image') => {
    const buffer = await bwip.toBuffer({ bcid, text, scale: 3, height: 22, padding: 20, includetext: false });
    await page.evaluate(({ uri, mode }) => {
      window.__stockCamera = { stopped: 0, requested: 0, tracks: [] };
      const state = window.__stockCamera;
      const makeStream = async () => {
        const image = new Image(); image.src = uri; await image.decode();
        const canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = 700;
        const context = canvas.getContext('2d');
        const scale = Math.min(850 / image.width, 550 / image.height, 1);
        const width = image.width * scale, height = image.height * scale;
        const draw = () => { context.fillStyle = 'white'; context.fillRect(0, 0, 1000, 700); if (mode !== 'blank') context.drawImage(image, (1000 - width) / 2, (700 - height) / 2, width, height); };
        draw();
        const stream = canvas.captureStream(15);
        const interval = setInterval(draw, 60);
        state.tracks = stream.getTracks();
        for (const track of state.tracks) {
          const stop = track.stop.bind(track);
          track.stop = () => { clearInterval(interval); state.stopped += 1; stop(); };
        }
        return stream;
      };
      navigator.mediaDevices.getUserMedia = async constraints => {
        state.requested += 1;
        state.constraints = constraints;
        if (mode === 'denied') throw new DOMException('Permission denied', 'NotAllowedError');
        if (mode === 'pending') return new Promise(resolve => { window.__resolveStockCamera = async () => resolve(await makeStream()); });
        return makeStream();
      };
    }, { uri: `data:image/png;base64,${buffer.toString('base64')}`, mode });
  };
  const stopped = () => page.waitForFunction(() => window.__stockCamera.tracks.length > 0 && window.__stockCamera.tracks.every(track => track.readyState === 'ended'));
  const setBarcodes = (assignments) => page.evaluate(assignments => {
    const items = JSON.parse(localStorage.getItem('om_items'));
    for (const item of items) item.barcode = assignments[item.id] ?? null;
    localStorage.setItem('om_items', JSON.stringify(items));
  }, assignments);
  const scan = () => page.getByRole('button', { name: 'Scan barcode', exact: true }).click();

  await camera('qrcode', 'permission-test', 'denied');
  await scan();
  await page.getByRole('alert').filter({ hasText: 'Camera access was denied' }).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.ok(page.url().endsWith('/items'));
  await page.goBack();
  assert.ok(page.url().endsWith('/login'), 'Closing a scanner must not leave duplicate Items history entries in StrictMode');
  await page.goto('http://localhost:5173/items');
  await page.getByText('Galaxy A14 display', { exact: true }).waitFor();

  // Cancel and Back must close immediately, even before camera permission resolves.
  for (const action of ['cancel', 'back']) {
    await camera('qrcode', 'pending-camera-test', 'pending');
    await scan();
    await page.waitForFunction(() => typeof window.__resolveStockCamera === 'function');
    if (action === 'back') await page.goBack();
    else await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    assert.ok(page.url().endsWith('/items'));
    await page.evaluate(() => window.__resolveStockCamera());
    await stopped();
    await page.evaluate(() => { delete window.__resolveStockCamera; });
  }

  for (const action of ['cancel', 'back', 'escape']) {
    await camera('qrcode', 'active-camera-test', 'blank');
    await scan();
    await page.getByRole('status').filter({ hasText: 'Point the camera' }).waitFor();
    if (action === 'back') await page.goBack();
    else if (action === 'escape') await page.keyboard.press('Escape');
    else await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await stopped();
    assert.ok(page.url().endsWith('/items'));
  }

  // EAN-13 and Code 128 must not go through 15-digit IMEI validation.
  const ean = '5901234' + '123457';
  for (const [bcid, text, itemId] of [['ean13', ean, 'demo-item-0'], ['code128', 'STOCK-USB-C-42', 'demo-item-7']]) {
    await setBarcodes({ [itemId]: text });
    await camera(bcid, text);
    await scan();
    await page.waitForURL(`**/items/${itemId}`);
    await stopped();
    await page.goto('http://localhost:5173/items');
    await search.waitFor();
  }
  const raw = ' Part / QR 42 ';
  await setBarcodes({ 'demo-item-0': raw, 'demo-item-1': raw });
  await camera('qrcode', raw);
  await scan();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.waitForFunction(value => document.querySelector('[aria-label="Search items"]').value === value, raw);
  await page.getByText('Vivo Y21 battery', { exact: true }).waitFor();
  assert.equal(await search.inputValue(), raw, 'QR text must be returned without trimming');
  assert.ok(page.url().endsWith('/items'), 'Duplicate barcode must not open an arbitrary item');
  await stopped();
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await page.getByText('Galaxy A14 display', { exact: true }).waitFor();

  // A second exact barcode on a later page prevents false "unique" navigation.
  await page.evaluate(async () => {
    const { MockDataApi } = await import('/src/lib/data.ts');
    const original = MockDataApi.prototype.listItems;
    MockDataApi.prototype.listItems = async function (opts) {
      if (opts.q !== 'PAGED-SKU' || opts.type) return original.call(this, opts);
      const [item] = await original.call(this, {});
      return Array.from({ length: opts.page === 1 ? 30 : 1 }, (_, i) => ({
        ...item, id: `page-${opts.page}-${i}`, barcode: i === 0 ? 'PAGED-SKU' : `PAGED-SKU-${i}`, total_count: 31,
      }));
    };
  });
  await camera('qrcode', 'PAGED-SKU');
  await scan();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelector('[aria-label="Search items"]').value === 'PAGED-SKU');
  await page.getByText('No items found', { exact: true }).waitFor();
  assert.ok(page.url().endsWith('/items'));
  await page.evaluate(() => localStorage.setItem('om_user', JSON.stringify({ id: 'mock-staff', name: 'Staff', email: 'staff@example.com', role: 'staff' })));
  await page.reload();
  await search.waitFor();
  await setBarcodes({ 'demo-item-7': 'STAFF-SKU-42' });
  await camera('code128', 'STAFF-SKU-42');
  await scan();
  await page.waitForURL('**/items/demo-item-7');
  await stopped();
  assert.deepEqual(errors, []);
  console.log('PASS: 360/390/412px layouts, full 390px placeholder, 16px inputs, model Enter/clear, text search/clear, EAN-13/Code128/QR camera decoding, raw text, exact/duplicate/paginated matches, permission denial, Cancel/Back, and camera-track cleanup.');
} finally {
  await browser.close();
}
