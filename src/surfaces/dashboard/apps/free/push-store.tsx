// Browser notifications at work (free app «push»). In the store: a soft prompt after real engagement; «Subscribe»
// calls the browser's own `Notification.requestPermission()`, and only a granted answer records this browser as a
// subscriber (with the pages it opens, the products it views and its bag, for targeting). Sending: the browser this
// session runs in gets a real `new Notification(...)` (clicking opens the link); every other subscriber record is
// delivered as «محاكاة» — there is no push server in this preview. Automatic back-in-stock / price-drop alerts are
// checked whenever the catalogue changes and when the store or the app screen opens.
import { useEffect, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { createStore } from '../../../../core/store';
import { navigate, type Route } from '../../../../core/router';
import { Button, useTx } from '../../../../ds/ui';
import { levelsStore, productsStore, settingsStore } from '../../../merchant/stores';
import { formatMoney } from '../../../../core/format';
import { shopperView } from '../../storefront/model';
import { fromPrice, inStock, pricedLines } from '../../../storefront/domain';
import { cartStore, liveCatalog, ordersStore as checkoutsStore } from '../../../storefront/state';
import { to, useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { notePage, overlayVisitStore } from './overlay-runtime';
import { PUSH_DEFAULTS, alertText, dueAlerts, mayPrompt, selectAudience, type Delivery, type Permission, type PushSend, type PushSettings, type PushSubscriber } from './push-model';

export interface PushState { subs: PushSubscriber[]; log: PushSend[] }
/** Subscribers and the send log (session data). */
export const pushStore = createStore.key('dashboard.freeApps.push')<PushState>(() => ({ subs: [], log: [] }));
/** The shopper's answer to the soft prompt in this visit. */
const promptStore = createStore.key('storefront.push')<{ firstAt: number; laterAt?: number; asked?: Permission }>(() => ({ firstAt: Date.now() }));

export const notifSupported = () => typeof window !== 'undefined' && 'Notification' in window;
export const permissionNow = (): Permission => (notifSupported() ? (Notification.permission as Permission) : 'unsupported');

let memoId: string | null = null;
/** This browser's subscriber id (kept in localStorage; a session fallback when storage is blocked). */
export function browserId(): string {
  if (memoId) return memoId;
  try {
    memoId = localStorage.getItem('lak.push.browser');
    if (!memoId) { memoId = `B-${Math.random().toString(36).slice(2, 8).toUpperCase()}`; localStorage.setItem('lak.push.browser', memoId); }
  } catch { memoId = `B-${Math.random().toString(36).slice(2, 8).toUpperCase()}`; }
  return memoId;
}
export const mySub = (s: PushState) => s.subs.find((x) => x.id === browserId() && !x.removed);
const pushSettings = () => settingsOf<PushSettings>(freeAppsStore.get(), 'push', PUSH_DEFAULTS);
const money = (lang: 'ar' | 'en') => (v: number) => `${formatMoney(v)} ${lang === 'ar' ? 'ر.س' : 'SAR'}`;
const updMine = (f: (s: PushSubscriber) => PushSubscriber) => pushStore.set((st) => ({ ...st, subs: st.subs.map((x) => (x.id === browserId() && !x.removed ? f(x) : x)) }));

/** Show the real notification in this browser. Returns the delivery status. */
function showHere(send: Pick<PushSend, 'id' | 'title' | 'body' | 'link' | 'image'>): Pick<Delivery, 'status' | 'note'> {
  if (permissionNow() !== 'granted') return { status: 'failed', note: 'permission' };
  try {
    const n = new Notification(send.title, { body: send.body, tag: send.id, ...(send.image ? { image: send.image } : {}) } as NotificationOptions);
    n.onclick = () => {
      try { window.focus(); } catch { /* ignore */ }
      pushStore.set((st) => ({ ...st, log: st.log.map((x) => (x.id === send.id ? { ...x, clicks: x.clicks + 1 } : x)) }));
      navigate(to(send.link.split('?')[0]));
      n.close();
    };
    return { status: 'shown' };
  } catch {
    // Some phone browsers only show notifications from a service worker.
    return { status: 'failed', note: 'unsupported' };
  }
}

let seq = 0;
/** Send to the given subscribers and log it. The browser in this session gets the real notification. */
export function sendPush(p: Omit<PushSend, 'id' | 'at' | 'deliveries' | 'clicks'>, to: PushSubscriber[]): PushSend {
  const id = `PS-${Date.now().toString(36)}${(seq++).toString(36)}`.toUpperCase();
  const me = browserId();
  const deliveries: Delivery[] = to.map((s) => (s.id === me ? { sub: s.id, real: true, ...showHere({ id, title: p.title, body: p.body, link: p.link, image: p.image }) } : { sub: s.id, real: false, status: 'simulated' }));
  const rec: PushSend = { ...p, id, at: Date.now(), deliveries, clicks: 0 };
  pushStore.set((st) => ({ ...st, log: [rec, ...st.log].slice(0, 200) }));
  return rec;
}

/** Automatic alerts due now (only while the app is installed and on). */
export function runAlerts(): number {
  const apps = freeAppsStore.get();
  if (!isOn(apps, 'push')) return 0;
  const s = pushSettings();
  const st = pushStore.get();
  if (!st.subs.length) return 0;
  const cat = liveCatalog();
  const due = dueAlerts(st.subs, cat.map((p) => ({ pid: p.id, name: p.name, price: fromPrice(p), inStock: inStock(p) })), st.log, s);
  let n = 0;
  for (const a of due) {
    const p = cat.find((x) => x.id === a.pid);
    if (!p) continue;
    const subs = pushStore.get().subs.filter((x) => a.subs.includes(x.id));
    for (const lang of ['ar', 'en'] as const) {
      const group = subs.filter((x) => x.lang === lang);
      if (!group.length) continue;
      const { to: rcpt, skippedCap } = selectAudience(group, { kind: 'all' }, pushStore.get().log, s.dailyCap, Date.now());
      if (!rcpt.length && !skippedCap) continue;
      const t = alertText(a, p.name, lang, money(lang));
      sendPush({ kind: a.kind, title: t.title, body: t.body, link: t.link, audience: { kind: 'viewed', pid: a.pid }, pid: a.pid, price: a.kind === 'priceDrop' ? a.price : undefined, skippedCap, by: 'auto' }, rcpt);
      n++;
    }
  }
  return n;
}

type W = typeof globalThis & { __lakPush?: boolean };
if (!(globalThis as W).__lakPush) {
  (globalThis as W).__lakPush = true;
  // Watch the catalogue: a restock or a price change can make an alert due.
  for (const store of [productsStore, levelsStore] as { get: () => unknown; set: (n: never) => void }[]) {
    const write = store.set;
    store.set = (next: never) => { const before = store.get(); write(next); if (store.get() !== before) { try { runAlerts(); } catch { /* never break the store write */ } } };
  }
}

/** Store side: track the subscribed browser, check alerts, and show the soft prompt when its moment comes. */
export function StorePush({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useS();
  const apps = freeAppsStore.use();
  const status = settingsStore.use().status;
  const st = pushStore.use();
  const ask = promptStore.use();
  const visit = overlayVisitStore.use();
  const cart = cartStore.use();
  const checkouts = checkoutsStore.use();
  const products = productsStore.use();
  const levels = levelsStore.use();
  const [, tick] = useState(0);
  const [msg, setMsg] = useState<'denied' | 'unsupported' | 'ok' | null>(null);
  const on = isOn(apps, 'push') && shopperView(status) === 'open';
  const s = settingsOf<PushSettings>(apps, 'push', PUSH_DEFAULTS);
  const me = mySub(st);
  const path = route.path.join('/');
  useEffect(() => { notePage(path); }, [path]);

  // Subscribed browser: pages, product views (with the price and stock seen), permission changes.
  useEffect(() => {
    if (!on || !me) return;
    const perm = permissionNow();
    const pid = route.path[0] === 'p' ? route.path[1] : undefined;
    const p = pid ? liveCatalog().find((x) => x.id === pid) : undefined;
    updMine((x) => ({ ...x, pages: x.pages + 1, permission: perm, lang, viewed: p ? [...x.viewed, { pid: p.id, at: Date.now(), price: fromPrice(p), inStock: inStock(p) }].slice(-50) : x.viewed }));
  }, [path, on, !!me]); // eslint-disable-line react-hooks/exhaustive-deps
  // The bag as it stands (for «left items in the bag»).
  useEffect(() => {
    if (!on || !me) return;
    const lines = pricedLines(cart, liveCatalog());
    updMine((x) => ({ ...x, bag: { lines: lines.length, value: lines.reduce((a, l) => a + l.amount, 0), changedAt: Date.now() } }));
  }, [cart, on, !!me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (on && me && checkouts.length) updMine((x) => ({ ...x, lastOrderAt: Date.now() })); }, [checkouts.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (on) runAlerts(); }, [on, products, levels]);

  // Engagement clock for the prompt.
  useEffect(() => {
    if (!on || me) return;
    const h = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(h);
  }, [on, !!me]);

  const perm = permissionNow();
  const show = on && !msg && !ask.asked && visit.guard.open === null && mayPrompt(s, { permission: perm, subscribed: !!me, pages: visit.pages, seconds: (Date.now() - ask.firstAt) / 1000, laterAt: ask.laterAt, now: Date.now() });

  const subscribe = async () => {
    if (!notifSupported()) { setMsg('unsupported'); promptStore.set((x) => ({ ...x, asked: 'unsupported' })); return; }
    let r: Permission = 'default';
    try { r = (await Notification.requestPermission()) as Permission; } catch { r = 'denied'; }
    if (r === 'granted') {
      const id = browserId();
      const lines = pricedLines(cartStore.get(), liveCatalog());
      pushStore.set((x) => ({ ...x, subs: [...x.subs.filter((y) => y.id !== id), { id, at: Date.now(), permission: 'granted', pages: 1, viewed: [], bag: { lines: lines.length, value: lines.reduce((a, l) => a + l.amount, 0), changedAt: Date.now() }, lang, consent: true }] }));
      setMsg('ok');
      window.setTimeout(() => setMsg(null), 4000);
    } else if (r === 'denied') setMsg('denied');
    else promptStore.set((x) => ({ ...x, laterAt: Date.now() }));
    promptStore.set((x) => ({ ...x, asked: r }));
  };
  const later = () => promptStore.set((x) => ({ ...x, laterAt: Date.now() }));

  if (!on) return null;
  if (!show && !msg) return null;
  const store = settingsStore.get().store.name;
  return (
    <div role="region" aria-label={tx('إشعارات المتجر', 'Store notifications')} data-free-app="push" className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-2xl border border-border bg-surface p-4 shadow-pop sm:inset-x-auto sm:end-4">
      {msg ? (
        <div className="flex items-start gap-3 text-sm">
          <BellRing className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-fg" role="status">{msg === 'ok' ? tx('تم! ستصلك إشعارات المتجر على هذا المتصفح. توقفها متى شئت من إعدادات المتصفح.', 'Done! This browser will get the store’s notifications. Turn them off any time in browser settings.')
            : msg === 'denied' ? tx('رفض المتصفح الإذن، فلن نرسل لك شيئًا. لتفعيلها لاحقًا: إعدادات الموقع في المتصفح ← الإشعارات.', 'The browser declined, so we won’t send anything. To turn them on later: the site settings in your browser → Notifications.')
            : tx('متصفحك لا يدعم إشعارات المواقع.', 'Your browser doesn’t support site notifications.')}</p>
          <button type="button" onClick={() => setMsg(null)} aria-label={tx('إغلاق', 'Close')} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2"><X className="size-4" aria-hidden="true" /></button>
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          <div className="flex items-start gap-3">
            <BellRing className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden="true" />
            <div className="min-w-0 flex-1"><p className="font-semibold text-fg" dir="auto">{s.promptText[lang]}</p>
              <p className="mt-1 text-xs text-muted">{tx(`إشعارات من ${store} فقط، بحد أقصى ${s.dailyCap} في اليوم. يطلب المتصفح إذنك بعد الضغط.`, `Only from ${store}, at most ${s.dailyCap} a day. Your browser asks for permission after you tap.`)}</p></div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={later}>{tx('لاحقًا', 'Later')}</Button>
            <Button onClick={() => void subscribe()}>{tx('اشترك', 'Subscribe')}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
