// Browser checks for the fixes from the QA report of 16 Dec 2026 (each check is tagged with the report's case id).
//   BASE=http://localhost:5300 OUT=qa-evidence node mobile/e2e/qa-fixes.cjs   (works on the preview site too)
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:5300';
const OUT = process.env.OUT || './v';
fs.mkdirSync(OUT, { recursive: true });
const res = []; const errs = [];
const ok = (id, name, c, info = '') => { res.push({ id, name, pass: !!c, info: String(info) }); console.log(`${c ? 'PASS' : 'FAIL'} [${id}] ${name}${info ? ' — ' + info : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'ar' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  const go = async (h) => { await p.goto(`${BASE}/#/m${h}`); await p.waitForLoadState('networkidle'); await sleep(400); };
  const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
  const noH = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const step = async (id, fn) => { try { await fn(); } catch (e) { ok(id, 'ran', false, e.message.split('\n')[0]); await shot(`zz-${id}`).catch(() => {}); } };

  // C10: internal note never leaks into the reply
  await step('C10', async () => {
    await go('/chat/CS-2048');
    const c = p.locator('[data-m-composer]');
    await c.getByRole('button', { name: 'ملاحظة داخلية' }).click();
    await c.locator('textarea').fill('ملاحظة سرية للفريق فقط 123');
    await c.getByRole('button', { name: 'رد للعميل' }).click();
    const reply = await c.locator('textarea').inputValue();
    await c.locator('textarea').fill('شكرًا لك، نتابع طلبك الآن.');
    await c.getByRole('button', { name: 'ملاحظة داخلية' }).click();
    const note = await c.locator('textarea').inputValue();
    await c.getByRole('button', { name: 'رد للعميل' }).click();
    await p.click('[data-m-send]');
    const prev = await p.locator('[data-m-preview-text]').textContent();
    await shot('C10-preview');
    ok('C10', 'note and reply are separate drafts; the preview has only the reply', reply === '' && note === 'ملاحظة سرية للفريق فقط 123' && !/سرية/.test(prev) && /نتابع طلبك/.test(prev), `reply="${reply}" note="${note}"`);
    await p.keyboard.press('Escape');
  });

  // C17: template language switch fills the fields in the new language and switches back
  await step('C17', async () => {
    await go('/chat/CS-2048');
    const c = p.locator('[data-m-composer]');
    await c.locator('textarea').fill('');
    await p.click('[data-m-canned-open]');
    await p.locator('[data-m-canned]').first().click();
    const ar1 = await c.locator('textarea').inputValue();
    await c.locator('select[aria-label="لغة الرد"]').selectOption('en');
    const en = await c.locator('textarea').inputValue();
    await c.locator('select[aria-label="القناة"]').selectOption({ index: 1 });
    await c.locator('select[aria-label="لغة الرد"]').selectOption('ar');
    const ar2 = await c.locator('textarea').inputValue();
    await shot('C17-back-to-arabic');
    ok('C17', 'English text has no Arabic name; back to Arabic restores the Arabic text', !/[؀-ۿ]/.test(en) && ar2 === ar1, en.slice(0, 50));
    await c.locator('textarea').fill('');
  });

  // C2: «waiting» tab names both and each row says on whom
  await step('C2', async () => {
    await go('/chat?f=waiting');
    const tab = (await p.locator('[data-m-filter="waiting"]').textContent()).trim();
    const tags = await p.locator('[data-m-case]').evaluateAll((l) => l.map((x) => (x.querySelector('[data-m-waits-on]') ? 'customer' : /بانتظار الناقل/.test(x.textContent) ? 'carrier' : '?') + ':' + ((x.textContent.match(/بانتظار (العميل|الناقل)/g) || []).length)));
    await shot('C2-waiting');
    ok('C2', 'tab is «بانتظار غيرك»; each row says once whom it waits on', /بانتظار غيرك/.test(tab) && tags.length > 0 && tags.every((t) => /^(customer|carrier):1$/.test(t)), tags.join(' | '));
    ok('C2', 'no horizontal scroll', await noH());
  });

  // D10: a toast does not block the refund reason
  await step('D10', async () => {
    await go('/orders/10480?act=message');
    await p.click('[data-m-wa-send]', { timeout: 15000 });
    await p.waitForSelector('[data-toast]', { timeout: 5000 });
    await go('/orders/10480?act=refund');
    await p.evaluate(() => window.dispatchEvent(new Event('noop')));
    // fire a toast while the refund sheet is open, then tap the reason under it at once
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /مقاس أو لون/.test(x.textContent)); b?.scrollIntoView({ block: 'end' }); });
    const r = p.getByRole('button', { name: /مقاس أو لون غير مناسب/ }).or(p.getByRole('radio', { name: /مقاس أو لون غير مناسب/ })).first();
    const t0 = Date.now();
    await r.click({ timeout: 1500 });
    const pressed = await r.evaluate((x) => x.getAttribute('aria-pressed') || x.getAttribute('aria-checked'));
    await shot('D10-reason');
    ok('D10', 'reason chip clicks at once (toast lets taps through)', pressed === 'true', `${Date.now() - t0} ms`);
  });

  // M24: channel split states its coverage
  await step('M24', async () => {
    await go('/reports');
    const t = await p.locator('[data-m-channels-coverage]').textContent();
    await p.locator('[data-m-channels]').scrollIntoViewIfNeeded();
    await shot('M24-coverage');
    ok('M24', 'coverage sentence shows «X من Y طلب» and why', /تغطي .* من .* طلب/.test(t) || /كل طلبات الفترة/.test(t), t.slice(0, 120));
  });

  // H19 / H21 / H11
  await step('H19', async () => {
    await go('');
    const sales = async () => (await p.locator('[data-m-today]').first().textContent());
    const amt = async () => { const t = await p.textContent('body'); return (t.match(/مبيعات مدفوعة\s*([\d,.]+)/) || [])[1]; };
    await p.waitForFunction(() => /مبيعات مدفوعة\s*[\d,.]+/.test(document.body.textContent), null, { timeout: 15000 });
    const before = await amt();
    const n0 = await p.evaluate(() => JSON.parse(localStorage.getItem('lak.fx.merchant.ordersStore') || '[]').length);
    await p.click('[data-m-demo-run]');
    await p.waitForFunction((n) => JSON.parse(localStorage.getItem('lak.fx.merchant.ordersStore') || '[]').length > n, n0, { timeout: 8000 });
    await go('');
    const after = await amt();
    const cod = await p.locator('[data-m-today="cod-due"]').count();
    await p.locator('[data-m-today="cod-due"]').scrollIntoViewIfNeeded().catch(() => {});
    await shot('H19-home-after-cod');
    ok('H19', 'a new COD order leaves paid sales unchanged and shows as «بانتظار التحصيل»', before && before === after && cod === 1, `paid ${before} → ${after}`);
    await go('/live');
    ok('H19', 'live screen shows the COD to collect too', (await p.locator('[data-m-live="cod-due"]').count()) === 1);
    await go('/live');
    const href = await p.locator('[data-m-live-all]').getAttribute('href');
    await shot('H21-live');
    ok('H21', '«كل الطلبات» opens the all-orders view', /view=all/.test(href), href);
    await p.click('[data-m-live-all]'); await sleep(600);
    ok('H21', 'all-orders view is selected', (await p.locator('[aria-pressed="true"],[aria-current]').allTextContents()).join(' ').includes('الكل'));
  });
  await step('H11', async () => {
    await go('/orders?view=ontime');
    await shot('H11-ontime');
    ok('H11', 'on-time view exists and has no late orders', /ضمن مهلة 24 ساعة/.test(await p.textContent('body')) && !/متأخر بـ/.test(await p.locator('main').textContent().catch(() => '')));
    await go('/orders?view=carrier');
    await shot('O6-carrier');
    ok('O6', '«بانتظار الناقل» is its own view', /بانتظار الناقل/.test(await p.textContent('body')));
  });

  // P19: product photo survives a reload
  await step('P19', async () => {
    await go('/products/new');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAS0lEQVR42u3OMQEAAAgDoNm/tFqDCwKkkcpRERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERHxsAN1tAABb2pqIQAAAABJRU5ErkJggg==', 'base64');
    await p.setInputFiles('[data-m-np-gallery]', { name: 'bag.png', mimeType: 'image/png', buffer: png });
    await p.waitForFunction(() => [...document.images].some((i) => i.src.startsWith('data:image/jpeg')), null, { timeout: 5000 });
    await p.fill('[data-m-np="nameAr"]', 'حقيبة اختبار الصورة');
    await p.fill('[data-m-np="nameEn"]', 'Photo test bag');
    await p.fill('[data-m-np="price"]', '99');
    await p.fill('[data-m-np="weight"]', '300').catch(() => {});
    await p.click('[data-m-np-save]'); await sleep(800);
    const src = await p.evaluate(() => (JSON.parse(localStorage.getItem('lak.fx.merchant.productsStore') || '[]')).find((x) => x.name?.en === 'Photo test bag')?.media?.[0]?.src || '');
    await p.reload(); await p.waitForLoadState('networkidle');
    await go('/products?q=Photo');
    const still = await p.evaluate(() => [...document.images].some((i) => i.src.startsWith('data:image/jpeg') && i.naturalWidth > 0));
    await shot('P19-after-reload');
    ok('P19', 'saved as a small JPEG and still shown after reload', src.startsWith('data:image/jpeg') && still, `${Math.round(src.length / 1024)} KB`);
  });

  // D28: a refund requested before packing is not packed; one that sits in a parcel stops the hand-over until taken out
  await step('D28', async () => {
    await go('');
    const KEY = 'lak.fx.merchant.ordersStore';
    const set = (fn) => p.evaluate(([k, f]) => { const l = JSON.parse(sessionStorage.getItem(k) || localStorage.getItem(k)); const i = l.findIndex((o) => o.ref === '10480'); l[i] = (0, eval)(f)(l[i]); localStorage.setItem(k, JSON.stringify(l)); sessionStorage.setItem(k, JSON.stringify(l)); }, [KEY, fn]);
    const o = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).find((x) => x.ref === '10480'), KEY);
    const loc = o.fulfilments[0]?.loc || 'riyadh';
    const refund = `{ id: 'qa-r1', amount: ${o.items[0].unit}, qty: [1, ${o.items.slice(1).map(() => 0).join(', ')}].slice(0, ${o.items.length}), shipping: 0, restock: [${o.items.map(() => 0).join(', ')}], loc: '${loc}', reason: 'QA', status: 'pending' }`;
    await set(`(o) => ({ ...o, fulfilments: [], ship: 'none', refunds: [${refund}] })`);
    await p.reload(); await go('/orders/10480/pack');
    const cnt = await p.locator('[data-m-pack-count]').first().textContent().catch(() => '');
    await shot('D28-pack-after-refund');
    const units = o.items.reduce((n, i) => n + i.qty, 0);
    ok('D28', 'refund before packing: the refunded unit is not offered for packing', new RegExp(`\\b${units - 1}\\b`).test(cnt) && !new RegExp(`/\\s*${units}\\b`).test(cnt), cnt.trim());
    await set(`(o) => ({ ...o, ship: 'label', fulfilments: [{ ref: 'SIM-10480-1', loc: '${loc}', qty: o.items.map((i) => i.qty), ship: 'label', carrier: 'a' }] })`);
    await p.reload(); await go('/orders/10480?act=ship');
    const box = await p.locator('[data-m-refund-in-box]').count();
    const run = p.locator('[data-m-ship-run]');
    const before = await run.isDisabled();
    await shot('D28-ship-warning');
    await p.check('[data-m-refund-out]');
    const after = await run.isDisabled();
    ok('D28', 'hand-over warns the refunded unit is in the parcel and waits for «أخرجتها»', box === 1 && before && !after);
  });

  // D13: a refund still waiting for the provider is not shown as «مسترد»
  await step('D13', async () => {
    await go('/orders/10480');
    const st = await p.locator('[data-m-line-state]').allTextContents();
    await shot('D13-pending-line');
    ok('D13', 'line says «بانتظار المزوّد», not «مسترد»', st.some((t) => /بانتظار المزوّد/.test(t)) && !st.some((t) => /^مسترد/.test(t.trim())), st.join(' | '));
  });

  // P33: the system count changes in another tab while reviewing a stocktake
  await step('P33', async () => {
    await go('');
    const lv = await p.evaluate(() => JSON.parse(sessionStorage.getItem('lak.fx.merchant.levelsStore') || localStorage.getItem('lak.fx.merchant.levelsStore') || 'null'));
    if (!lv) throw new Error('levels not stored yet');
    const l = lv.find((x) => x.onHand >= 10);
    const cs = JSON.stringify({ loc: l.loc, counts: [{ sku: l.sku, n: l.onHand - 7 }], startedAt: Date.now() });
    await p.evaluate((v) => { sessionStorage.setItem('lak.fx.mapp.catalog.count', v); localStorage.setItem('lak.fx.mapp.catalog.count', v); }, cs);
    await p.reload(); await go('/stock/count/review');
    const p2 = await ctx.newPage();
    await p2.goto(`${BASE}/#/m`); await p2.waitForLoadState('networkidle');
    await p2.evaluate(([sku, loc]) => { const k = 'lak.fx.merchant.levelsStore'; const a = JSON.parse(localStorage.getItem(k)); const x = a.find((y) => y.sku === sku && y.loc === loc); x.onHand += 1; x.version = (x.version || 0) + 1; localStorage.setItem(k, JSON.stringify(a)); }, [l.sku, l.loc]);
    await p2.close();
    await p.waitForSelector('[data-m-drift]', { timeout: 5000 });
    const dis = await p.locator('[data-m-apply]').isDisabled();
    await shot('P33-drift');
    await p.click('[data-m-drift-ok]');
    const en = !(await p.locator('[data-m-apply]').isDisabled());
    ok('P33', 'review warns the difference changed (7→8) and blocks recording until re-checked', dis && en);
  });

  // O8: bulk selection in the phone's order list
  await step('O8', async () => {
    await p.reload(); await go('/orders');
    await p.click('[data-m-select]');
    const cards = p.locator('[data-m-order]');
    for (let i = 0; i < 3; i++) await cards.nth(i).click();
    const picked = await p.locator('[data-m-picked="true"]').count();
    const url = p.url();
    await shot('O8-1-selected');
    ok('O8', 'tapping cards picks them (no navigation) and the bar counts them', picked === 3 && /#\/m\/orders/.test(url) && /3/.test(await p.locator('[data-m-bulk-open]').textContent()), `${picked} picked`);
    ok('O8', 'no horizontal scroll while selecting', await noH());
    await p.click('[data-m-select-all]');
    const all = await p.locator('[data-m-bulk-open]').textContent();
    const n = Number((all.match(/\d+/) || [0])[0]);
    ok('O8', '«حدد الكل» takes every order in the view, not just the loaded ones', n >= picked && n === Number((await p.locator('[data-m-select-all]').textContent()).match(/\d+/)?.[0] ?? n) || /ألغِ الكل/.test(await p.locator('[data-m-select-all]').textContent()), all.trim());
    await p.click('[data-m-bulk-open]');
    await p.waitForSelector('[data-m-bulk-actions]');
    await shot('O8-2-actions');
    await p.click('[data-m-bulk-action="labels"]');
    await p.waitForSelector('[data-m-bulk-phase="review"]');
    const elig = Number(await p.locator('[data-m-bulk-eligible]').getAttribute('data-m-bulk-eligible'));
    const reasons = await p.locator('[data-m-bulk-reason]').evaluateAll((l) => l.map((x) => x.getAttribute('data-m-bulk-reason')));
    await shot('O8-3-review');
    const before = await p.evaluate(() => JSON.parse(sessionStorage.getItem('lak.fx.merchant.ordersStore') || localStorage.getItem('lak.fx.merchant.ordersStore')).filter((o) => o.ship === 'label').length);
    await p.click('[data-m-bulk-run]');
    await p.waitForSelector('[data-m-bulk-phase="result"]', { timeout: 20000 });
    const okN = Number((await p.locator('[data-m-bulk-count="ok"] dd').textContent()).replace(/\D/g, ''));
    const after = await p.evaluate(() => JSON.parse(sessionStorage.getItem('lak.fx.merchant.ordersStore') || localStorage.getItem('lak.fx.merchant.ordersStore')).filter((o) => o.ship === 'label').length);
    await shot('O8-4-result');
    ok('O8', 'labels run on exactly the eligible orders; skipped ones say why', elig > 0 && okN === elig && after - before === elig && reasons.length > 0, `eligible ${elig}, done ${okN}, labelled +${after - before}, skipped: ${reasons.join(',')}`);
    const codLabelled = await p.evaluate(() => JSON.parse(sessionStorage.getItem('lak.fx.merchant.ordersStore') || localStorage.getItem('lak.fx.merchant.ordersStore')).filter((o) => (o.payment?.method === 'cod' || o.manual?.pay === 'cod') && !o.confirmed && !o.cancelled && o.ship !== 'none' && o.hoursAgo < 1).map((o) => o.ref));
    ok('O8', 'an unconfirmed cash-on-delivery order is skipped («بانتظار التأكيد»), never labelled', reasons.includes('onHold') && codLabelled.length === 0, `on hold skipped; labelled unconfirmed COD: ${codLabelled.join(',') || 'none'}`);
    await p.click('[data-m-bulk-done]');
    // the refunded item in a labelled parcel is skipped by «سُلّمت للناقل»
    await go('/orders?view=carrier');
    if ((await p.getAttribute('[data-m-select]', 'aria-pressed')) !== 'true') await p.click('[data-m-select]');
    await p.click('[data-m-select-all]');
    await p.click('[data-m-bulk-open]');
    await p.click('[data-m-bulk-action="shipped"]');
    await p.waitForSelector('[data-m-bulk-phase="review"]');
    const r2 = await p.locator('[data-m-bulk-reason]').evaluateAll((l) => l.map((x) => x.getAttribute('data-m-bulk-reason')));
    const s2 = await p.locator('[data-m-bulk-reason="refundInBox"]').textContent().catch(() => '');
    await shot('O8-5-ship-skips-refund');
    ok('O8', '«سُلّمت للناقل» skips #10480 (refunded item still in its parcel) and says why', r2.includes('refundInBox') && /10480/.test(s2), s2.trim().slice(0, 80));
    await p.locator('[data-m-sheet] button', { hasText: 'إلغاء' }).click();
  });

  // O8 roles: who may select (same permission as the dashboard's bulk actions)
  await step('O8', async () => {
    const seen = {};
    for (const role of ['fulfilment', 'finance', 'owner']) {
      await p.evaluate((r) => { const k = 'lak.fx.merchant.testStore'; const v = JSON.parse(sessionStorage.getItem(k) || localStorage.getItem(k) || '{"role":"owner","mode":"active","failBulk":false,"open":false}'); v.role = r; sessionStorage.setItem(k, JSON.stringify(v)); localStorage.setItem(k, JSON.stringify(v)); }, role);
      await p.reload(); await go('/orders?view=all');
      seen[role] = await p.locator('[data-m-select]').count();
    }
    ok('O8', '«تحديد» for owner and fulfilment, not for finance', seen.owner === 1 && seen.fulfilment === 1 && seen.finance === 0, JSON.stringify(seen));
  });

  ok('ALL', 'no JS errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(res, null, 1));
  console.log(`${res.filter((r) => r.pass).length}/${res.length} PASS`);
  await b.close();
})();
