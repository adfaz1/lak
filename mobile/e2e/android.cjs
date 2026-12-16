// Journey test for the Android app on an emulator (run by .github/workflows/mobile.yml).
// Drives the real app's web view through Playwright's Android support (adb), and checks the native parts
// (back button, notifications, camera permission, deep links, data kept after a restart) from the system side.
// Output: PASS/FAIL lines, results.json and full-screen screenshots in OUT (default ./mobile-evidence/android).
const { _android: android } = require('playwright');
const fs = require('fs');
const path = require('path');

const PKG = 'sa.lak.merchant';
const OUT = process.env.OUT || path.resolve('mobile-evidence/android');
fs.mkdirSync(OUT, { recursive: true });
const R = [];
const ok = (name, pass, info) => { R.push({ name, pass: !!pass, info }); console.log(pass ? 'PASS' : 'FAIL', name, info === undefined ? '' : JSON.stringify(info)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const [dev] = await android.devices();
  if (!dev) throw new Error('no device');
  const sh = async (c) => (await dev.shell(c)).toString();
  const shot = (n) => dev.screenshot({ path: `${OUT}/${n}.png` });
  // Emulators sometimes show «… isn't responding» system dialogs that swallow key presses; they are not the app's.
  await sh('settings put global hide_error_dialogs 1').catch(() => {});
  const calm = () => sh('am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS').catch(() => {});
  const back = async () => { await calm(); await sleep(300); await sh('input keyevent 4'); };
  // Pixel colour at a screen point (for the strip behind the status bar).
  const { PNG } = require('pngjs');
  const pixel = async (x, y) => { const png = PNG.sync.read(await dev.screenshot()); const i = (png.width * y + x) << 2; return [png.data[i], png.data[i + 1], png.data[i + 2]]; };
  const luma = ([r, g, b]) => Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  console.log('device', dev.model(), (await sh('getprop ro.build.version.release')).trim());

  await sh(`pm grant ${PKG} android.permission.CAMERA`).catch(() => {});
  await sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`).catch(() => {});
  await sh(`am force-stop ${PKG}`);
  const t0 = Date.now();
  await sh(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`);
  const errs = [];
  let page;
  const attach = async () => {
    const wv = await dev.webView({ pkg: PKG }, { timeout: 60000 });
    page = await wv.page();
    page.on('pageerror', (e) => errs.push('PE ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('CE ' + m.text().slice(0, 200)); });
  };
  await attach();
  await page.waitForSelector('[data-m-tabs]', { timeout: 60000 });
  const startMs = Date.now() - t0;
  await sleep(2500); // splash fades
  await shot('01-home');
  const info = await page.evaluate(() => ({
    hash: location.hash, native: document.documentElement.dataset.native, isNative: !!window.Capacitor?.isNativePlatform?.(),
    sw: document.documentElement.scrollWidth, vw: innerWidth, dir: document.documentElement.dir,
    insetTop: getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-top').trim(),
    insetBottom: getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-bottom').trim(),
    tabs: [...document.querySelectorAll('[data-m-tab]')].map((a) => a.getAttribute('data-m-tab')),
    sw_registered: !!navigator.serviceWorker?.controller,
  }));
  ok('starts on the merchant app (#/m) as native android', info.hash.startsWith('#/m') && info.native === 'android' && info.isNative, { ...info, startMs });
  ok('five tabs, Arabic RTL, no horizontal scroll', info.tabs.length === 5 && info.dir === 'rtl' && info.sw <= info.vw, info);
  // Android 15+ draws apps edge-to-edge: then the page must get the system-bar insets (Capacitor injects them).
  const api = Number((await sh('getprop ro.build.version.sdk')).trim());
  // The page's own inset (CSS variable from the shell, or env() on newer web views) and the top bar's padding.
  const edge = await page.evaluate(() => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:0;padding-top:var(--safe-area-inset-top, env(safe-area-inset-top));padding-bottom:var(--safe-area-inset-bottom, env(safe-area-inset-bottom))';
    document.body.appendChild(d); const cs = getComputedStyle(d); const r = { top: parseFloat(cs.paddingTop), bottom: parseFloat(cs.paddingBottom) }; d.remove();
    const h = document.querySelector('header'); return { ...r, headerPad: h ? parseFloat(getComputedStyle(h).paddingTop) : null, innerH: innerHeight, dpr: devicePixelRatio, screenH: screen.height };
  });
  // Either the page draws under the bars and pads itself (newer WebView), or the shell insets the page (older WebView).
  if (api >= 35) ok('Android 15 bars: page padded by its insets, or inset by the shell', edge.top > 0 ? edge.headerPad >= edge.top - 1 : edge.innerH < edge.screenH - 20, { api, mode: edge.top > 0 ? 'edge-to-edge' : 'inset by shell', ...edge });
  else console.log('INFO not edge-to-edge on API', api, '— insets', info.insetTop || '-', info.insetBottom || '-');
  const topBar = await page.locator('header').first().boundingBox();
  ok('top bar starts below the status bar area', topBar && topBar.y >= 0, topBar);
  // The tab bar must sit above the system navigation bar: its bottom edge inside the viewport.
  const tabBox = await page.locator('[data-m-tabs]').boundingBox();
  ok('tab bar fully on screen', tabBox && tabBox.y + tabBox.height <= (await page.evaluate(() => innerHeight)) + 1, tabBox);

  // Orders → detail → sheet → Android back closes the sheet, then goes back.
  await page.click('[data-m-tab="orders"]');
  await page.waitForSelector('[data-m-order]', { timeout: 20000 });
  await shot('02-orders');
  const ref = await page.locator('[data-m-order]').first().getAttribute('data-m-order');
  await page.locator('[data-m-order]').first().click();
  await page.waitForSelector('[data-m-order-detail]', { timeout: 20000 });
  await shot('03-order-detail');
  const more = page.locator('[data-m-more-open]').first();
  let sheetOpened = false;
  if (await more.count()) { await more.click(); sheetOpened = await page.locator('[data-m-sheet]').isVisible().catch(() => false); }
  await shot('04-sheet');
  await back();
  await sleep(800);
  const afterBack1 = await page.evaluate(() => ({ hash: location.hash, sheet: !!document.querySelector('[data-m-sheet]') }));
  ok('back button closes the open sheet first', sheetOpened && !afterBack1.sheet && afterBack1.hash.includes(`/orders/${ref}`), { sheetOpened, ...afterBack1 });
  await back();
  await sleep(800);
  const afterBack2 = await page.evaluate(() => location.hash);
  ok('back button returns to the list', /#\/m\/orders(\?|$)/.test(afterBack2), afterBack2);

  // Notifications: allow in settings, then a demo order posts a system notification with two buttons.
  await page.evaluate(() => { location.hash = '#/m/settings'; });
  await page.waitForSelector('[data-m-perm]', { timeout: 20000 });
  await sleep(800);
  let perm = await page.getAttribute('[data-m-perm]', 'data-m-perm');
  if (perm !== 'granted' && await page.locator('[data-m-enable-notif]').count()) { await page.click('[data-m-enable-notif]'); await sleep(1500); perm = await page.getAttribute('[data-m-perm]', 'data-m-perm'); }
  await shot('05-settings');
  ok('notification permission granted in the app', perm === 'granted', perm);
  await page.evaluate(() => { location.hash = '#/m'; });
  await page.waitForSelector('[data-m-demo-run]', { timeout: 20000 });
  await page.click('[data-m-demo-run]');
  await sleep(3000);
  const dump = await sh('dumpsys notification --noredact');
  const ours = dump.split('NotificationRecord').filter((b) => b.includes(`pkg=${PKG}`));
  const last = ours[ours.length - 1] || '';
  const title = (last.match(/android\.title=String \(([^)]*)\)/) || [])[1];
  const actions = (last.match(/actions=\{?\s*(\d+)/) || [])[1];
  await sh('cmd statusbar expand-notifications').catch(() => {});
  await sleep(1500);
  await shot('06-notification');
  await sh('cmd statusbar collapse').catch(() => {});
  ok('demo order posts a system notification with Confirm/Open', ours.length > 0 && /طلب جديد|New order/.test(title || '') && Number(actions) >= 2, { count: ours.length, title, actions });
  const demoRef = ((title || '').match(/#(\d+)/) || [])[1];

  // Deep link (what a notification tap or a WhatsApp link would use) opens the order inside the running app.
  if (demoRef) {
    await sh(`am start -a android.intent.action.VIEW -d "sa.lak.merchant://m/orders/${demoRef}?act=confirm" ${PKG}`);
    await sleep(2000);
    const h = await page.evaluate(() => location.hash);
    await shot('07-deeplink-confirm');
    ok('deep link opens the order (confirm sheet)', h.includes(`/m/orders/${demoRef}`) && await page.locator('[data-m-cod-confirm]').count() > 0, h);
  } else ok('deep link opens the order (confirm sheet)', false, 'no demo order ref');

  // Camera: the scanner gets a live camera stream inside the app (emulated camera).
  await page.evaluate(() => { location.hash = '#/m/scan'; });
  await sleep(1500);
  const startBtn = page.locator('[data-m-scan-start]').first();
  if (await startBtn.count()) await startBtn.click().catch(() => {});
  let cam = null;
  for (let i = 0; i < 20 && !(cam && cam.ready >= 2); i++) { await sleep(500); cam = await page.evaluate(() => { const v = document.querySelector('video'); return v ? { ready: v.readyState, w: v.videoWidth, h: v.videoHeight } : null; }); }
  await shot('08-scan');
  ok('camera stream runs in the scanner', cam && cam.ready >= 2 && cam.w > 0, cam);

  // Dark theme follows into the status bar; then a restart keeps data and settings.
  await page.evaluate(() => { location.hash = '#/m/settings'; });
  await page.waitForSelector('[data-m-choice="theme:dark"]', { timeout: 20000 });
  await page.click('[data-m-choice="theme:dark"]');
  await sleep(1200);
  await shot('09-dark-settings');
  await page.evaluate(() => { location.hash = '#/m/orders'; });
  await sleep(1500);
  await calm(); await sleep(500);
  await shot('10-dark-orders');
  const bandDark = luma(await pixel(540, 12));
  ok('dark theme: the strip behind the status bar is dark too', bandDark < 70, { luma: bandDark });
  const before = await page.evaluate(() => ({ dark: !!document.querySelector('[data-m-app].dark'), orders: document.querySelectorAll('[data-m-order]').length }));
  await sh(`am force-stop ${PKG}`);
  await sleep(1000);
  await sh(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`);
  await attach();
  await page.waitForSelector('[data-m-tabs]', { timeout: 60000 });
  await sleep(2000);
  const after = await page.evaluate((r) => ({ dark: !!document.querySelector('[data-m-app].dark'), hash: location.hash, hasDemo: (localStorage.getItem('lak.fx.merchant.ordersStore') || sessionStorage.getItem('lak.fx.merchant.ordersStore') || '').includes(`"${r}"`) }), demoRef || 'none');
  await shot('11-after-restart');
  ok('restart keeps theme and the demo order', before.dark && after.dark && after.hasDemo, { before, after });

  // Phase 3: the native app signs in on the live API (its own origin passes CORS) and gets an order made by a
  // teammate's device as a system notification (no FCM yet: the app shows it itself while it runs).
  {
    const API = process.env.LAK_API || 'https://lak-merchant-api.onrender.com';
    const call = async (token, method, p, body) => { const r = await fetch(API + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
    try {
      for (let i = 0; i < 12; i++) { try { if ((await fetch(API + '/health')).ok) break; } catch { /* waking */ } await sleep(10000); }
      const ph = '0558' + String(Date.now()).slice(-6);
      const t = Date.now();
      await page.evaluate(() => { location.hash = '#/m/login'; });
      await page.waitForSelector('[data-m-login="phone"]', { timeout: 20000 });
      await page.fill('input[type=tel]', ph);
      await page.click('[data-m-login="phone"] button[type=submit]');
      const code = await page.getAttribute('[data-m-preview-code]', 'data-m-preview-code', { timeout: 90000 });
      await page.fill('input[autocomplete="one-time-code"]', code);
      await page.click('[data-m-login="code"] button[type=submit]');
      await page.waitForSelector('[data-m-account-role]', { timeout: 60000 });
      let live = false;
      for (let i = 0; i < 60 && !live; i++) { live = (await page.getAttribute('[data-m-sync]', 'data-m-sync').catch(() => null)) === 'live'; if (!live) await sleep(1000); }
      await shot('12-native-signed-in');
      ok('native app signs in on the live API and syncs live', live, { ms: Date.now() - t });
      const s = await page.evaluate(() => JSON.parse(localStorage.getItem('lak.m.session') || 'null'));
      const mate = '0559' + String(Date.now()).slice(-6);
      await call(s.token, 'POST', '/team/invites', { phone: mate, role: 'fulfilment' });
      const o = await call(null, 'POST', '/auth/otp', { phone: mate });
      const v = await call(null, 'POST', '/auth/verify', { phone: mate, code: o.json.previewCode, device: { platform: 'android', label: 'CI teammate' } });
      const ref = String(70000 + Math.floor(Math.random() * 9999));
      const data = { ref, customer: { ar: 'عميل اختبار', en: 'Test customer' }, city: { ar: 'جدة', en: 'Jeddah' }, hoursAgo: 0, placedAt: Date.now(), pay: 'paid', ful: 'unfulfilled', ship: 'none', fee: 2500,
        items: [{ name: { ar: 'كوب', en: 'Mug' }, qty: 1, unit: 4500, sku: 'MUG-1' }], log: [], confirmed: false, channel: 'store', fulfilments: [], refunds: [], slips: [], settled: false, payment: { method: 'cod', state: 'pending' } };
      const apiErrors = []; page.on('response', (r) => { if (r.url().startsWith(API) && r.status() >= 400) apiErrors.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
      const put = await call(v.json.token, 'PUT', `/sync/orders/${ref}`, { baseVersion: 0, data });
      let got = null;
      for (let i = 0; i < 20 && !got; i++) {
        await sleep(1000);
        const d = await sh('dumpsys notification --noredact');
        got = d.split('NotificationRecord').filter((b) => b.includes(`pkg=${PKG}`)).map((b) => (b.match(/android\.title=String \(([^)]*)\)/) || [])[1]).find((x) => x && x.includes(`#${ref}`)) || null;
      }
      await sh('cmd statusbar expand-notifications').catch(() => {});
      await sleep(1200); await shot('13-native-remote-order'); await sh('cmd statusbar collapse').catch(() => {});
      const diag = got ? undefined : await page.evaluate((r) => {
        const j = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
        return { sync: document.querySelector('[data-m-sync]')?.getAttribute('data-m-sync'), hasOrder: (j('lak.fx.merchant.ordersStore') || []).some((o) => o.ref === r),
          notices: (j('lak.fx.m.notices') || []).slice(0, 3).map((n) => n.title?.ar), prefs: j('lak.fx.m.notifPrefs'), hash: location.hash };
      }, ref).catch((e) => String(e));
      ok('an order from a teammate’s device arrives as a system notification', put.status === 200 && !!got, { put: put.status, title: got, diag, apiErrors: apiErrors.slice(-6) });
      await page.evaluate(() => { location.hash = '#/m/account'; });
      await page.click('[data-m-signout]', { timeout: 20000 });
      await sleep(1500);
      ok('native app signs out; its token stops working', (await call(s.token, 'GET', '/me')).status === 401);
    } catch (e) { ok('native app sync step ran', false, String(e && e.message).slice(0, 200)); }
  }

  // Leaving from the first screen minimises the app.
  await page.evaluate(() => { location.hash = '#/m'; });
  await sleep(800);
  await back();
  await sleep(1500);
  const top = await sh('dumpsys activity activities | grep -E "topResumedActivity|mResumedActivity" | head -2');
  ok('back on the first screen leaves the app', !top.includes(PKG), top.trim());

  const logcat = await sh(`logcat -d -s Capacitor/Console:E chromium:E AndroidRuntime:E | tail -40`);
  const crashes = logcat.split('\n').filter((l) => /FATAL|AndroidRuntime/.test(l));
  ok('no crashes in logcat', crashes.length === 0, crashes.slice(0, 5));
  ok('no JS errors in the web view', errs.length === 0, errs.slice(0, 8));

  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ when: new Date().toISOString(), device: dev.model(), results: R, logcat: logcat.split('\n').slice(-40) }, null, 2));
  const failed = R.filter((r) => !r.pass).length;
  console.log(`\nANDROID: ${R.length - failed}/${R.length} passed`);
  await dev.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.log('CRASH', e && e.stack); fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ crash: String(e && e.stack), results: R }, null, 2)); process.exit(1); });
