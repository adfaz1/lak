// «تجربة: طلب جديد» — places a real demo order through the online store's own checkout path (storefront/state:
// submit + payEvent with cash on delivery), exactly as a shopper's order arrives: it lands in the merchant's order
// book unconfirmed, with stock held, the customer matched and the store's own shipping and COD rules applied.
// Then it records an app notice with «أكّد» / «افتح». Nothing leaves the browser (simulated preview).
import { customersStore, logAction, ordersStore, locationsStore } from '../../merchant/stores';
import { total } from '../../merchant/domain';
import { pushNotice } from '../pwa';
import { mhref } from '../nav';

export type DemoResult =
  | { ok: true; ref: string }
  | { ok: false; reason: 'noProduct' | 'noShipping' | 'codBlocked' | 'failed' };

/** Places the order and pushes the notice. `showMoney` = the viewer may see amounts (the notice body follows it). */
export async function placeDemoOrder(lang: 'ar' | 'en', showMoney: boolean): Promise<DemoResult> {
  const [st, dom, br] = await Promise.all([import('../../storefront/state'), import('../../storefront/domain'), import('../../storefront/bridge')]);
  const now = Date.now();
  const products = st.liveCatalog().filter((p) => !p.digital && p.x?.ships !== false && !p.x?.perishable && !p.x?.preorder && !p.x?.bundle?.length);
  const choices = products.flatMap((p) => p.variants.filter((v) => v.stock > 0).map((v) => ({ p, v })));
  if (!choices.length) return { ok: false, reason: 'noProduct' };

  const cfg = st.liveConfig();
  const customers = customersStore.get().filter((c) => !c.blocked && c.phone);
  const seq = ordersStore.get().length;
  // Try a few product/customer pairs: the store's own rules decide whether COD and delivery are offered.
  let lastReason: 'noShipping' | 'codBlocked' = 'noShipping';
  for (let k = 0; k < Math.min(choices.length, 12); k++) {
    const { v } = choices[(seq + k * 7) % choices.length];
    const c = customers.length ? customers[(seq + k) % customers.length] : undefined;
    const city = dom.CITIES.find((x) => c && (x.name.en.toLowerCase() === c.city.en.toLowerCase() || x.name.ar === c.city.ar)) ?? dom.CITIES[0];
    const lines = dom.pricedLines({ lines: [{ vid: v.id, qty: 1 }] }, st.liveCatalog());
    if (!lines.length) continue;
    const opts = br.shipOptions(cfg, city.id, lines, { now, cod: true, locations: locationsStore.get() }).filter((o) => o.codOk && o.id !== 'pickup');
    const ship = opts[0];
    if (!ship) { lastReason = 'noShipping'; continue; }
    const totals = dom.computeTotals(lines, { ship, cod: true, codFee: cfg.codFee });
    const why = dom.payEligibility('cod', { total: totals.total, applePayDevice: false, openCod: 0, ship: ship.id, codFee: cfg.codFee, codMin: cfg.codMin, codMax: cfg.codMax, codOpenLimit: null, codOk: ship.codOk });
    if (why) { lastReason = 'codBlocked'; continue; }
    const phone = br.phoneKey(c?.phone ?? '') || '500000000';
    const name = c ? c.name[lang] : lang === 'ar' ? 'عميل تجريبي' : 'Demo customer';
    const draft = {
      sessionId: `mapp-demo-${now.toString(36)}`, lines, discount: 0, ship: ship.id, city: city.id, method: 'cod' as const,
      address: { name, phone, city: city.id, district: city.districts[0].en, street: lang === 'ar' ? 'شارع تجريبي' : 'Demo street', building: '1' },
      contact: { phone, email: c?.email || undefined }, customerId: c?.id, shipMethod: ship, codFee: cfg.codFee,
      ref: br.nextStoreRef(ordersStore.get(), st.ordersStore.get()),
    };
    try {
      const { order } = st.submit(draft);
      st.payEvent(order.ref, { type: 'cod' }, 'cod');
      const placed = ordersStore.get().find((o) => o.ref === order.ref);
      if (!placed) return { ok: false, reason: 'failed' };
      logAction('orders', { ar: `طلب تجريبي من تطبيق الجوال (دفع عند الاستلام) · #${order.ref}`, en: `Demo order from the mobile app (cash on delivery) · #${order.ref}` }, { target: order.ref });
      const amount = (total(placed) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      await pushNotice({
        kind: 'cod',
        title: { ar: `طلب جديد #${order.ref} · دفع عند الاستلام`, en: `New order #${order.ref} · cash on delivery` },
        body: showMoney
          ? { ar: `${placed.customer.ar} · ${amount} ر.س · ${placed.city.ar} — أكّده قبل التجهيز`, en: `${placed.customer.en} · SAR ${amount} · ${placed.city.en} — confirm before fulfilling` }
          : { ar: `${placed.customer.ar} · ${placed.city.ar} — أكّده قبل التجهيز`, en: `${placed.customer.en} · ${placed.city.en} — confirm before fulfilling` },
        href: mhref(`orders/${order.ref}`),
        actions: [
          { id: 'confirm', label: { ar: 'أكّد', en: 'Confirm' }, href: mhref(`orders/${order.ref}`, { act: 'confirm' }) },
          { id: 'open', label: { ar: 'افتح', en: 'Open' }, href: mhref(`orders/${order.ref}`) },
        ],
      }, lang);
      return { ok: true, ref: order.ref };
    } catch {
      return { ok: false, reason: 'failed' };
    }
  }
  return { ok: false, reason: lastReason };
}
