// Webhooks free app at work: watches the order book, catalogue and customer list for changes and, while the app is
// installed and on, records one delivery per active endpoint subscribed to the event — with its JSON body and
// signature. Delivery is simulated (nothing leaves the browser): it succeeds unless the review panel's «fail bulk
// actions» switch is on, which lets the merchant see failures and retries. Loaded by the store and the app screen.
import { createStore } from '../../../../core/store';
import { customersStore, ordersStore, productsStore, settingsStore, testStore } from '../../../merchant/stores';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import {
  WEBHOOK_DEFAULTS, customerEvents, eventBody, orderEvents, productEvents, sign, signatureHeader, withAttempt,
  type Delivery, type Endpoint, type EventType, type WebhookSettings,
} from './webhooks-model';

export const deliveriesStore = createStore.key('dashboard.freeApps.webhooks.deliveries')<Delivery[]>(() => []);
const CAP = 200;
let seq = 0;
const nextId = (p: string) => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;

/** The simulated receiver's answer: 200, or 500 while the review switch forces failures. */
export const simulatedCode = () => (testStore.get().failBulk ? 500 : 200);
const ms = (body: string) => 60 + (body.length % 240);

/** Record a delivery of one event to one endpoint and sign it. Returns the delivery id. */
export function deliver(ep: Endpoint, type: EventType, data: unknown, test = false, eventId = nextId('evt')): string {
  const at = new Date().toISOString();
  const body = eventBody(settingsStore.get().domain.slug, { id: eventId, type, created_at: at, data });
  const id = nextId('dlv');
  const d = withAttempt({ id, endpoint: ep.id, eventId, type, at, body, status: 'failed', attempts: [], test }, { at, code: simulatedCode(), ms: ms(body), by: 'auto' });
  deliveriesStore.set((all) => [d, ...all].slice(0, CAP));
  const ts = Math.floor(Date.parse(at) / 1000);
  void sign(ep.secret, ts, body).then((hex) => deliveriesStore.set((all) => all.map((x) => (x.id === id ? { ...x, signature: signatureHeader(ts, hex) } : x)))).catch(() => { /* no Web Crypto: leave unsigned in the log */ });
  return id;
}
/** Send the same body again (manual retry); the event id stays the same so receivers can de-duplicate. */
export function retry(id: string, by: string): void {
  deliveriesStore.set((all) => all.map((d) => (d.id === id ? withAttempt(d, { at: new Date().toISOString(), code: simulatedCode(), ms: ms(d.body), by }) : d)));
}

function emit(events: { type: EventType; data: unknown }[]): void {
  if (!events.length) return;
  const apps = freeAppsStore.get();
  if (!isOn(apps, 'webhooks')) return;
  const eps = settingsOf<WebhookSettings>(apps, 'webhooks', WEBHOOK_DEFAULTS).endpoints.filter((e) => e.active);
  for (const ev of events) { const eid = nextId('evt'); for (const ep of eps) if (ep.events.includes(ev.type)) deliver(ep, ev.type, ev.data, false, eid); }
}

type W = typeof globalThis & { __lakWebhooks?: boolean };
if (!(globalThis as W).__lakWebhooks) {
  (globalThis as W).__lakWebhooks = true;
  const wrap = <T,>(store: { get: () => T; set: (n: T | ((p: T) => T)) => void }, diff: (a: T, b: T) => { type: EventType; data: unknown }[]) => {
    const write = store.set;
    store.set = (next) => {
      const before = store.get();
      write(next);
      const after = store.get();
      if (after !== before) { try { emit(diff(before, after)); } catch { /* never break the store write */ } }
    };
  };
  wrap(ordersStore, orderEvents);
  wrap(productsStore, productEvents);
  wrap(customersStore, customerEvents);
}
