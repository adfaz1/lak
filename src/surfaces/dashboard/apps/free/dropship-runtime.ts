// Supplier import app at work: while «dropship» is installed and on with automatic forwarding, every order that
// becomes paid (a new paid order, or one whose payment is confirmed) and holds supplier-linked items gets a purchase
// order per supplier, sent at once. Sending is simulated (nothing leaves the browser). Loaded by the store and the app.
import { locationsStore, logAction, ordersStore } from '../../../merchant/stores';
import { freeAppsStore, isOn, saveAppSettings } from './registry';
import { settingsOf } from './store-runtime';
import { DROP_DEFAULTS, forwardOrder, type DropSettings } from './dropship-model';

type W = typeof globalThis & { __lakDropship?: boolean };
if (!(globalThis as W).__lakDropship) {
  (globalThis as W).__lakDropship = true;
  const write = ordersStore.set;
  ordersStore.set = (next) => {
    const before = ordersStore.get();
    write(next);
    try {
      const apps = freeAppsStore.get();
      if (!isOn(apps, 'dropship')) return;
      const s = settingsOf<DropSettings>(apps, 'dropship', DROP_DEFAULTS);
      if (!s.autoForward || !Object.keys(s.links).length) return;
      const was = new Map(before.map((o) => [o.ref, o.pay]));
      const fresh = ordersStore.get().filter((o) => o.pay === 'paid' && !o.cancelled && was.get(o.ref) !== 'paid');
      if (!fresh.length) return;
      const loc = locationsStore.get().find((l) => l.isDefault)?.id ?? 'ryd';
      const at = new Date().toISOString();
      let pos = s.pos;
      for (const o of fresh) {
        const made = forwardOrder(o, { ...s, pos }, loc, at, 'تلقائي', true, true);
        if (!made.length) continue;
        pos = [...made, ...pos];
        logAction('apps', { ar: `حُوّل الطلب #${o.ref} للمورد تلقائيًا (${made.map((p) => p.id).join('، ')})`, en: `Order #${o.ref} forwarded to the supplier automatically (${made.map((p) => p.id).join(', ')})` }, { target: 'dropship' });
      }
      if (pos !== s.pos) saveAppSettings('dropship', { pos });
    } catch { /* never break an order write */ }
  };
}
