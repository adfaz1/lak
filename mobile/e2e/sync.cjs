// «لك التاجر» phase 3: the team journey on the real API and the built app, as separate phones.
//   API=http://localhost:8799 BASE=http://localhost:5300 SPAWN=1 node mobile/e2e/sync.cjs
// SPAWN=1 starts the API itself (from server/dist) so it can also be restarted mid-journey. Without it, the journey runs
// against API as given (e.g. the live preview) and skips the restart step.
// Needs `playwright`. Writes screenshots and results.json to OUT.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const BASE = process.env.BASE || 'http://localhost:5300';
const API = process.env.API || 'http://localhost:8799';
const OUT = process.env.OUT || path.join(process.cwd(), 'sync-evidence');
const SPAWN = process.env.SPAWN === '1';
const SUF = String(Date.now()).slice(-7);
const num = (p) => `05${p}${SUF}`.slice(0, 10);
const P = { owner: num('51'), packer: num('52'), finance: num('53'), marketer: num('54'), slow: num('55'), wide: num('56') };
const results = []; const errors = [];
const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond, info: String(info) }); console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${info !== '' ? ' — ' + info : ''}`); };
fs.mkdirSync(OUT, { recursive: true });

let server = null;
async function startServer() {
  const port = new URL(API).port || '80';
  server = spawn(process.execPath, [path.join(__dirname, '../../server/dist/index.mjs')], { env: { ...process.env, PORT: port }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stderr.on('data', (d) => { if (!/ExperimentalWarning|OTP_PEPPER|trace-warnings/.test(String(d))) console.log('[api]', String(d).trim()); });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(API + '/health')).ok) return; } catch { /* starting */ } await sleep(200); }
  throw new Error('API did not start');
}
const stopServer = () => new Promise((r) => { if (!server) return r(); server.once('exit', r); server.kill('SIGTERM'); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function phone(browser, label, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.width ?? 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar', hasTouch: true, isMobile: (opts.width ?? 390) < 600, colorScheme: opts.dark ? 'dark' : 'light' });
  await ctx.addInitScript(([api, dark]) => { try { localStorage.setItem('lak.m.api', api); if (dark) localStorage.setItem('lak.theme', 'dark'); } catch {} }, [API, !!opts.dark]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  const hits = { me: 0, team: 0, after401: [] };
  page.on('request', (r) => { const u = r.url(); if (u.startsWith(API)) { const p = new URL(u).pathname; if (p === '/me') hits.me++; if (p === '/team') hits.team++; } });
  page.on('response', (r) => { if (r.url().startsWith(API) && r.status() === 401) hits.after401.push(new URL(r.url()).pathname); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::|ERR_/.test(m.text())) errors.push(`${label} console: ${m.text()}`); });
  return { ctx, page, label, hits };
}
const session = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('lak.m.session') || 'null'));
const refs = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('lak.fx.merchant.ordersStore') || '[]')).map((o) => o.ref));
const order = (page, ref) => page.evaluate((r) => (JSON.parse(localStorage.getItem('lak.fx.merchant.ordersStore') || '[]')).find((o) => o.ref === r), ref);
const notices = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('lak.fx.m.notices') || sessionStorage.getItem('lak.fx.m.notices') || '[]'));
const apiCall = async (token, method, p, body) => { const r = await fetch(API + p, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
const until = async (fn, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return true; } catch { /* page navigating */ } await sleep(300); } return false; };
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const syncState = (page) => page.locator('[data-m-sync]').first().getAttribute('data-m-sync');

async function signIn(page, phoneNo, storeName, shot) {
  await page.goto(`${BASE}/#/m/login`);
  await page.waitForSelector('[data-m-login="phone"]');
  await page.fill('input[type=tel]', phoneNo);
  await page.click('[data-m-login="phone"] button[type=submit]');
  const code = await page.locator('[data-m-preview-code]').getAttribute('data-m-preview-code', { timeout: 60000 });
  if (shot) await page.screenshot({ path: `${OUT}/${shot}.png` });
  await page.fill('input[autocomplete="one-time-code"]', code);
  if (storeName) await page.fill('[data-m-login="code"] input:not([autocomplete])', storeName);
  await page.click('[data-m-login="code"] button[type=submit]');
  await page.waitForSelector('[data-m-account-role]', { timeout: 60000 });
  return code;
}
async function invite(page, phoneNo, role) {
  await page.goto(`${BASE}/#/m/account`);
  await page.waitForSelector('[data-m-invite-form]');
  await page.fill('[data-m-invite-form] input[type=tel]', phoneNo);
  await page.selectOption('[data-m-invite-form] select', role);
  await page.click('[data-m-invite-form] button[type=submit]');
  return page.locator(`[data-m-invite="${role}"]`).first().waitFor({ timeout: 15000 }).then(() => true, () => false);
}
async function demoOrder(page) {
  await page.goto(`${BASE}/#/m`);
  const before = new Set(await refs(page));
  await page.click('[data-m-demo-run]');
  let ref = null;
  await until(async () => { ref = (await refs(page)).find((r) => !before.has(r)); return !!ref; });
  return ref;
}
async function confirmCod(page, ref) {
  await page.goto(`${BASE}/#/m/orders/${ref}?act=confirm`);
  await page.click('[data-m-cod-confirm]', { timeout: 15000 });
}

(async () => {
  if (SPAWN) await startServer();
  const browser = await chromium.launch();
  const A = await phone(browser, 'owner');
  const B = await phone(browser, 'packer');
  const C = await phone(browser, 'finance');
  const D = await phone(browser, 'marketer');
  try {
    // ── Sign-in and first sync ──
    await A.page.goto(`${BASE}/#/m/more`);
    ok('menu offers sign-in when signed out', /تسجيل الدخول/.test(await A.page.locator('[data-m-more="account"]').textContent()));
    await A.page.screenshot({ path: `${OUT}/01-more-signed-out.png` });
    const code = await signIn(A.page, P.owner, 'متجر نورة', '02-owner-code');
    ok('preview code is shown and labelled', /^\d{6}$/.test(code));
    const sa = await session(A.page);
    ok('owner session stored, role owner', sa?.role === 'owner', sa?.role);
    ok('owner sync goes live', await until(async () => (await syncState(A.page)) === 'live', 30000));
    const localA = await refs(A.page);
    const srvA = await apiCall(sa.token, 'GET', '/sync/orders');
    ok('owner orders uploaded to the server', srvA.json.items.length === localA.length && localA.length > 10, `${srvA.json.items.length}/${localA.length}`);
    await A.page.screenshot({ path: `${OUT}/03-owner-account.png`, fullPage: true });
    ok('account page: no horizontal scroll', await noHScroll(A.page));
    { const m0 = A.hits.me, t0 = A.hits.team; await sleep(6000);
      ok('account page stays quiet while open (no request loop)', A.hits.me - m0 <= 1 && A.hits.team - t0 <= 1, `/me +${A.hits.me - m0}, /team +${A.hits.team - t0} in 6 s`); }

    // ── Team joins with roles ──
    ok('owner invites fulfilment, finance and marketing', (await invite(A.page, P.packer, 'fulfilment')) && (await invite(A.page, P.finance, 'finance')) && (await invite(A.page, P.marketer, 'marketing')));
    await signIn(B.page, P.packer, '', '04-packer-code');
    await signIn(C.page, P.finance);
    await signIn(D.page, P.marketer);
    const [sb, sc, sd] = [await session(B.page), await session(C.page), await session(D.page)];
    ok('each joins the same store with the invited role', [sb, sc, sd].every((s) => s.storeId === sa.storeId) && sb.role === 'fulfilment' && sc.role === 'finance' && sd.role === 'marketing', `${sb.role}/${sc.role}/${sd.role}`);
    ok('fulfilment and finance sync go live', await until(async () => (await syncState(B.page)) === 'live' && (await syncState(C.page)) === 'live', 30000));
    ok('packer sees the same order book', JSON.stringify([...(await refs(B.page))].sort()) === JSON.stringify([...localA].sort()));
    await B.page.screenshot({ path: `${OUT}/05-packer-account.png`, fullPage: true });
    await B.page.goto(`${BASE}/#/m/team`);
    ok('team screen shows the server role, not the demo switch', await B.page.locator('[data-m-server-role="fulfilment"]').waitFor({ timeout: 10000 }).then(() => true, () => false) && !(await B.page.locator('[data-m-demo-role]').count()));
    await D.page.goto(`${BASE}/#/m/orders`);
    ok('marketing: orders say «no access», no order data loaded from the server', await D.page.getByText('لا تملك صلاحية عرض الطلبات').waitFor({ timeout: 15000 }).then(() => true, () => false)
      && !(await D.page.locator('[data-m-tab="orders"] .absolute').count()));
    await D.page.screenshot({ path: `${OUT}/06-marketing-orders.png` });
    await D.page.goto(`${BASE}/#/m/account`);
    ok('marketing: sync settles (live/polling) with nothing «pending»', await until(async () => ['live', 'polling'].includes(await syncState(D.page)), 20000)
      && !/بانتظار الإرسال/.test(await D.page.locator('[data-m-sync]').first().textContent()), `${await syncState(D.page)} · ${(await D.page.locator('[data-m-sync]').first().textContent()).trim()}`);

    // ── A new order reaches the team, each role sees what it may ──
    const r1 = await demoOrder(A.page);
    ok('owner made a new order', !!r1, r1);
    const t0 = Date.now();
    ok('it reached fulfilment and finance live', await until(async () => (await refs(B.page)).includes(r1) && (await refs(C.page)).includes(r1), 15000), `${Date.now() - t0} ms`);
    const nb = (await notices(B.page)).find((x) => x.id === `r${r1}`);
    const nc = (await notices(C.page)).find((x) => x.id === `r${r1}`);
    ok('fulfilment notice has no amount; finance notice has it', !!nb && !/ر\.س/.test(nb.body.ar) && !!nc && /ر\.س/.test(nc.body.ar), `${nb?.body?.ar} | ${nc?.body?.ar}`);

    // ── Fulfilment confirms → owner sees it; the server refuses money edits from fulfilment ──
    await confirmCod(B.page, r1);
    await B.page.screenshot({ path: `${OUT}/07-packer-confirmed.png` });
    ok('packer’s confirmation reached the owner', await until(async () => (await order(A.page, r1))?.confirmed === true, 15000));
    const doc = (await apiCall(sa.token, 'GET', `/sync/orders/${r1}`)).json;
    const forged = await apiCall(sb.token, 'PUT', `/sync/orders/${r1}`, { baseVersion: doc.version, data: { ...doc.data, refunds: [{ amount: 100 }] } });
    ok('server refuses a refund written by fulfilment (403)', forged.status === 403 && forged.json?.fields?.includes('refunds'), JSON.stringify(forged.json));

    // ── Conflict: the packer edits offline while the owner edits the same order ──
    const r2 = await demoOrder(A.page);
    await until(async () => (await refs(B.page)).includes(r2), 15000);
    await B.ctx.setOffline(true);
    await confirmCod(B.page, r2);
    await confirmCod(A.page, r2);
    await until(async () => (await apiCall(sa.token, 'GET', `/sync/orders/${r2}`)).json?.version >= 2, 10000);
    await B.ctx.setOffline(false);
    await B.page.evaluate(() => window.dispatchEvent(new Event('online')));
    const noteShown = await until(async () => (await B.page.locator('[data-m-sync-note]').count()) > 0, 30000);
    const srv2 = (await apiCall(sa.token, 'GET', `/sync/orders/${r2}`)).json;
    const b2 = await order(B.page, r2);
    ok('stale offline edit: the packer is told and shows the server’s copy', noteShown && JSON.stringify(b2) === JSON.stringify(srv2.data), (await B.page.locator('[data-m-sync-note]').first().textContent().catch(() => '')).slice(0, 90));
    await B.page.screenshot({ path: `${OUT}/08-conflict-note.png` });
    await B.page.locator('[data-m-sync-note] button').click().catch(() => {});

    // ── Offline order is sent later ──
    await A.ctx.setOffline(true);
    const off = await demoOrder(A.page);
    await sleep(1500);
    const notYet = !(await refs(B.page)).includes(off);
    await A.ctx.setOffline(false);
    await A.page.evaluate(() => window.dispatchEvent(new Event('online')));
    ok('order made offline is sent when the connection returns', notYet && await until(async () => (await refs(B.page)).includes(off), 30000), off);

    // ── Slow network (3G-like) sign-in ──
    {
      const E = await phone(browser, 'slow');
      const cdp = await E.ctx.newCDPSession(E.page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 400 * 1024 / 8 * 4, uploadThroughput: 200 * 1024 / 8 * 4 });
      await invite(A.page, P.slow, 'fulfilment');
      const t = Date.now();
      await signIn(E.page, P.slow);
      const live = await until(async () => (await syncState(E.page)) === 'live', 120000);
      ok('slow network (400 ms, ~1.6 Mbps): signs in and loads the whole book', live && (await refs(E.page)).length >= localA.length, `${((Date.now() - t) / 1000).toFixed(1)} s`);
      await E.ctx.close();
    }

    // ── Other screens: 360 dark, 768 tablet ──
    for (const [w, dark, tag] of [[360, true, '360-dark'], [768, false, '768']]) {
      const F = await phone(browser, `w${w}`, { width: w, dark });
      await F.page.goto(`${BASE}/#/m/login`);
      await F.page.waitForSelector('[data-m-login="phone"]');
      const a = await noHScroll(F.page);
      await F.page.screenshot({ path: `${OUT}/09-login-${tag}.png` });
      await invite(A.page, w === 360 ? P.wide : num('57'), 'finance');
      await signIn(F.page, w === 360 ? P.wide : num('57'));
      const b = await noHScroll(F.page);
      await F.page.screenshot({ path: `${OUT}/10-account-${tag}.png`, fullPage: true });
      ok(`${tag}: login and account fit the screen`, a && b);
      await F.ctx.close();
    }

    // ── A device signed out from another device: it learns at once, without opening the account page ──
    {
      const C2 = await phone(browser, 'finance-2');
      await signIn(C2.page, P.finance);
      await C.page.goto(`${BASE}/#/m/orders`);
      await C.page.waitForTimeout(1500);
      const devC = (await session(C.page)).deviceId;
      await C2.page.goto(`${BASE}/#/m/account`);
      C2.page.once('dialog', (d) => d.accept());
      await C2.page.locator('[data-m-device="other"]').first().waitFor({ timeout: 10000 });
      const r = await apiCall((await session(C2.page)).token, 'DELETE', `/devices/${devC}`);
      const t = Date.now();
      ok('device signed out from another device: its app ends the session within seconds, on any screen', r.status === 200 && await until(async () => (await session(C.page)) === null, 15000), `${Date.now() - t} ms`);
      await C.page.goto(`${BASE}/#/m/more`);
      await C.page.screenshot({ path: `${OUT}/10b-device-removed.png` });
      await C2.ctx.close();
    }

    // ── Removal: the member is signed out and told why ──
    await A.page.goto(`${BASE}/#/m/account`);
    await A.page.waitForSelector('[data-m-member="fulfilment"]');
    A.page.once('dialog', (d) => d.accept());
    const before = await A.page.locator('[data-m-member="fulfilment"]').count();
    await A.page.locator('[data-m-member="fulfilment"] button[aria-label^="أزل"]').first().click();
    await until(async () => (await A.page.locator('[data-m-member="fulfilment"]').count()) < before, 10000);
    await B.page.goto(`${BASE}/#/m/account`);
    ok('removed member: signed out with «أُزلت من المتجر»', await until(async () => (await B.page.locator('[data-m-session-ended="removed"]').count()) === 1, 20000));
    await B.page.screenshot({ path: `${OUT}/11-removed.png` });

    // ── Server restart (in-memory preview server): sessions end; the app says so; signing in again recovers ──
    if (SPAWN) {
      await stopServer(); await startServer();
      await A.page.goto(`${BASE}/#/m/account`);
      ok('after a server restart: «انتهت جلستك» instead of a silent sign-out', await until(async () => (await A.page.locator('[data-m-session-ended="expired"]').count()) === 1, 30000));
      await A.page.screenshot({ path: `${OUT}/12-session-ended.png` });
      await signIn(A.page, P.owner, 'متجر نورة');
      const again = await until(async () => (await syncState(A.page)) === 'live', 30000);
      const s2 = await session(A.page);
      ok('signing in again re-creates the store from this phone', again && (await apiCall(s2.token, 'GET', '/sync/orders')).json.items.length === (await refs(A.page)).length);
    } else ok('server restart step', true, 'skipped (SPAWN not set)');

    // ── Sign out ──
    const sNow = await session(A.page);
    await A.page.click('[data-m-signout]');
    await A.page.waitForURL(/#\/m\/more/);
    const n401 = A.hits.after401.length; await sleep(4000);
    ok('after sign-out the app stops calling the server with the old session', A.hits.after401.length === n401, A.hits.after401.slice(n401).join(','));
    ok('owner signed out; token no longer valid', (await session(A.page)) === null && (await apiCall(sNow.token, 'GET', '/me')).status === 401);
  } catch (e) {
    ok('journey ran to the end', false, e.message.split('\n')[0]);
    for (const x of [A, B, C, D]) await x.page.screenshot({ path: `${OUT}/zz-${x.label}-fail.png` }).catch(() => {});
  }
  ok('no JS errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ base: BASE, api: API, at: new Date().toISOString(), results, errors }, null, 1));
  const f = results.filter((r) => !r.pass).length;
  console.log(`\n${results.length - f}/${results.length} PASS`);
  await browser.close();
  await stopServer();
  process.exit(f ? 1 : 0);
})();
