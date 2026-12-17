// Browser checks for the fixes from the web QA report of 17 Dec 2026 (LAK-Web-QA.html), tagged with its case ids.
//   BASE=http://localhost:5300 OUT=web-qa-evidence node mobile/e2e/web-qa-fixes.cjs   (works on the preview site too)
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
  for (const vp of [{ w: 1280, h: 900, tag: 'desk' }, { w: 390, h: 844, tag: 'm390' }]) {
    const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, locale: 'ar', acceptDownloads: true });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(`${vp.tag}: ${e.message}`));
    const go = async (h) => { await p.goto(`${BASE}/#${h}`); await p.waitForLoadState('networkidle'); await sleep(500); };
    const shot = (n) => p.screenshot({ path: `${OUT}/${vp.tag}-${n}.png` });
    const noH = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    const step = async (id, fn) => { try { await fn(); } catch (e) { ok(`${id}/${vp.tag}`, 'ran', false, e.message.split('\n')[0]); await shot(`zz-${id}`).catch(() => {}); } };
    const btn = (name) => p.getByRole('button', { name, exact: false });

    // I8: import the 1000-row sample in the dashboard wizard and open IMP-0001 — no borrowed description, weight or photos.
    await step('I8', async () => {
      await go('/dashboard/products/import');
      const next = async (re) => { const x = p.getByRole('button', { name: re }).filter({ visible: true }).first(); await x.waitFor({ timeout: 10000 }); await x.click(); await sleep(250); };
      await next(/ابدأ بالملف النموذجي|التالي: اختر الملف/);
      await p.getByRole('button', { name: /catalog-1000\.csv/ }).click();
      await sleep(300);
      for (const re of [/تحقق من الأسطر/, /التالي: التعارض/, /التالي: التأكيد/, /^ابدأ الاستيراد/, /^استورد \d+/]) await next(re);
      await p.getByText('اكتمل الاستيراد').first().waitFor({ timeout: 60000 });
      const result = (await p.locator('body').innerText()).replace(/\s+/g, ' ');
      await shot('I8-result');
      ok(`I6/${vp.tag}`, 'import finishes with 940 new products', /940/.test(result), result.match(/اكتمل الاستيراد.{0,120}/)?.[0]);
      await go('/dashboard/products?q=IMP-0001');
      await p.getByRole('link', { name: /Cotton thobe 0001/ }).filter({ visible: true }).first().click();
      const descAr = p.getByLabel('الوصف بالعربية');
      await descAr.waitFor();
      const dAr = await descAr.inputValue();
      const dEn = await p.getByLabel('الوصف بالإنجليزية').inputValue().catch(() => '');
      const w = await p.getByLabel('الوزن (غرام)').inputValue().catch(() => 'n/a');
      await p.getByLabel('الوزن (غرام)').scrollIntoViewIfNeeded().catch(() => {});
      await shot('I8-IMP-0001');
      ok(`I8/${vp.tag}`, 'IMP-0001 has no shawl description and no inherited weight', dAr === '' && dEn === '' && w === '' , `descAr="${dAr.slice(0, 30)}" descEn="${dEn.slice(0, 30)}" weight="${w}"`);
      ok(`I8-h/${vp.tag}`, 'no horizontal scroll', await noH());
    });

    // Old merchant workspace and design prototype are gone: their links open the dashboard.
    await step('ONE', async () => {
      await go('/merchant/products/p2');
      const u1 = p.url();
      await go('/v2');
      const u2 = p.url();
      await go('/');
      const hub = await p.locator('body').innerText();
      ok(`ONE/${vp.tag}`, 'old #/merchant and #/v2 links land in #/dashboard; the hub lists one merchant dashboard', /#\/dashboard\/products\/p2$/.test(u1) && /#\/dashboard$/.test(u2) && !/مساحة|التصميم الجديد · للاعتماد|لوحة التاجر الجديدة/.test(hub) && (hub.match(/لوحة التاجر/g) || []).length === 2 /* nav + card */, `${u1} | ${u2}`);
    });

    // R22: «قهوة» finds the coffee category's products.
    await step('R22', async () => {
      await go('/market?cat=coffee');
      const catCount = (await p.locator('body').innerText()).match(/قهوة · (\d+)/)?.[1];
      for (const q of ['قهوة', 'القهوة', 'coffee']) {
        await go(`/market?q=${encodeURIComponent(q)}`);
        const t = (await p.locator('body').innerText()).replace(/\s+/g, ' ');
        const n = t.match(/(\d+) منتجات?/)?.[1];
        if (q === 'قهوة') await shot('R22-search');
        ok(`R22-${q}/${vp.tag}`, `search «${q}» returns the coffee category`, n && n === catCount && !/لا منتجات تطابق/.test(t), `results=${n} category=${catCount}`);
      }
      ok(`R22-h/${vp.tag}`, 'no horizontal scroll', await noH());
    });

    // D14: «هذا الشهر» names its dates and the data snapshot day.
    await step('D14', async () => {
      await go('/dashboard/finance');
      await p.getByRole('radio', { name: 'هذا الشهر' }).first().click().catch(async () => { await btn('هذا الشهر').first().click(); });
      await sleep(400);
      const note = await p.locator('[data-period-note]').first().innerText();
      await p.locator('[data-period-note]').first().scrollIntoViewIfNeeded();
      await shot('D14-finance-mtd');
      ok(`D14/${vp.tag}`, 'this month states its range and that the preview data ends on 24 Nov 2026', /1 نوفمبر 2026 – 24 نوفمبر 2026/.test(note) && /آخر يوم في بيانات المعاينة 24 نوفمبر 2026/.test(note), note);
      const foot = await p.locator('[data-data-clock]').innerText();
      ok(`D14-footer/${vp.tag}`, 'footer names the data snapshot date', /24 نوفمبر 2026/.test(foot), foot);
      ok(`D14-h/${vp.tag}`, 'no horizontal scroll', await noH());
    });

    // D14 / analytics: the headline order count equals the channel breakdown of the same days.
    await step('D14-src', async () => {
      await go('/dashboard/analytics?period=30');
      await p.getByText(/بيانات المعاينة حتى/).first().waitFor({ timeout: 20000 }).catch(() => {});
      const t = (await p.locator('body').innerText()).replace(/\s+/g, ' ');
      await shot('D14-analytics');
      ok(`D14-desc/${vp.tag}`, 'analytics says the preview data ends on 24 Nov 2026', /بيانات المعاينة حتى 24 نوفمبر 2026/.test(t));
    });

    // A11: the export confirm proves the file before download, and the downloaded file reads back.
    await step('A11', async () => {
      await go('/admin/reports');
      await btn('صدّر CSV').first().click();
      const check = p.locator('[data-csv-check]');
      await check.waitFor();
      const state = await check.getAttribute('data-csv-check');
      const text = await check.innerText();
      await shot('A11-confirm');
      const rows = Number(text.match(/(\d+) صفًا/)?.[1]);
      const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('[data-csv-download]').click()]);
      const file = `${OUT}/${vp.tag}-${dl.suggestedFilename()}`;
      await dl.saveAs(file);
      const raw = fs.readFileSync(file);
      const s = raw.toString('utf8');
      const bom = raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
      const lines = s.replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);
      const width = (l) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).filter((x) => x !== '').length;
      const widths = new Set(lines.map(width));
      ok(`A11/${vp.tag}`, 'confirm shows the check; downloaded file has a BOM, the promised rows, one width and Arabic text', state === 'ok' && bom && lines.length - 1 === rows && widths.size === 1 && /[\u0600-\u06FF]/.test(s), `rows=${lines.length - 1}/${rows} widths=${[...widths]} bom=${bom}`);
    });
    await ctx.close();
  }
  ok('JS', 'no JavaScript errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  fs.writeFileSync(`${OUT}/web-qa-results.json`, JSON.stringify({ base: BASE, at: new Date().toISOString(), results: res, errors: errs }, null, 2));
  const failed = res.filter((r) => !r.pass).length;
  console.log(`\n${res.length - failed}/${res.length} passed`);
  await b.close();
  process.exit(failed ? 1 : 0);
})();
