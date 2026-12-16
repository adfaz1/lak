// Order sync between the app and the server (phase 2). While signed in, the orders book (`ordersStore`) and the order
// apps' records (COD confirmation…, `orderAppsStore`) are the store's shared copy on the server:
// - start: the server copy replaces the local demo one (an owner with an empty store sends theirs once);
// - a local change is sent with the version it was based on; the server answers with the new version, or 409 with
//   its newer copy (taken, and the merchant told), or 403 with the fields their role may not change (undone);
// - other devices' changes arrive over a live stream (polling when it can't stay open) and are applied in place.
// Signed out, nothing here runs and the app keeps its local demo data.
import { createStore, type Store } from '../../../core/store';
import { ordersStore, testStore } from '../../merchant/stores';
import { orderAppsStore } from '../../dashboard/apps/free/checkout-apps';
import { nextOrderRef, type Order } from '../../merchant/domain';
import { api, apiBase, ApiError, sessionStore, type Session } from './api';
import { noticesLog, pushNotice, type MNotice } from '../pwa';
import { isNative } from '../native';
import { mhref } from '../nav';

type Doc = Record<string, unknown>;
type CollName = 'orders' | 'orderApps';
interface Adapter<T> { coll: CollName; store: Store<T>; toMap: (v: T) => Record<string, Doc>; fromMap: (m: Record<string, Doc>, prev: T) => T }

/** Keeps the local order of the list; orders new to this device go first (newest on top, as the app shows them). */
export function ordersFromMap(m: Record<string, Doc>, prev: Order[]): Order[] {
  const known = new Set(prev.map((o) => o.ref));
  const fresh = Object.keys(m).filter((k) => !known.has(k)).sort((a, b) => String(m[b].placedAt ?? '').localeCompare(String(m[a].placedAt ?? '')) || Number(b) - Number(a));
  return [...fresh.map((k) => m[k] as unknown as Order), ...prev.filter((o) => o.ref in m).map((o) => m[o.ref] as unknown as Order)];
}
const ADAPTERS: Adapter<unknown>[] = [
  { coll: 'orders', store: ordersStore, toMap: (v) => Object.fromEntries((v as Order[]).map((o) => [o.ref, o as unknown as Doc])), fromMap: (m, prev) => ordersFromMap(m, prev as Order[]) } as Adapter<Order[]> as unknown as Adapter<unknown>,
  { coll: 'orderApps', store: orderAppsStore, toMap: (v) => v as Record<string, Doc>, fromMap: (m) => m } as Adapter<unknown>,
];

/** Keys whose content differs from the last copy agreed with the server (deletions are not synced). */
export function changedKeys(map: Record<string, Doc>, shadow: Map<string, { v: number; json: string }>): string[] {
  return Object.keys(map).filter((k) => shadow.get(k)?.json !== JSON.stringify(map[k]));
}

export type SyncState = 'off' | 'connecting' | 'live' | 'polling' | 'offline' | 'error';
export interface SyncStatus { state: SyncState; pending: number; at: number | null; note: { ar: string; en: string } | null }
export const syncStatus = createStore<SyncStatus>(() => ({ state: 'off', pending: 0, at: null, note: null }));
const note = (ar: string, en: string) => syncStatus.set((s) => ({ ...s, note: { ar, en } }));

let running: { stop: () => void } | null = null;

/** Starts or stops sync as the session appears or ends. Called once by the app. */
export function mountSync(): () => void {
  const follow = (s: Session | null) => {
    if (s && running) return;
    running?.stop(); running = null;
    if (s) running = start(s);
    else syncStatus.set({ state: 'off', pending: 0, at: null, note: null });
  };
  let last = sessionStore.get()?.token;
  follow(sessionStore.get());
  const un = subscribe(sessionStore, () => { const s = sessionStore.get(); if (s?.token !== last) { last = s?.token; running?.stop(); running = null; } follow(s); });
  return () => { un(); running?.stop(); running = null; };
}

/** Store change listener (stores expose only a React hook, so poll the reference cheaply). */
function subscribe<T>(store: Store<T>, fn: () => void): () => void {
  let prev = store.get();
  const set = store.set;
  // Wrap `set` so changes made anywhere in the app reach the engine at once.
  store.set = (n) => { set(n); const cur = store.get(); if (cur !== prev) { prev = cur; fn(); } };
  const onStorage = () => { const cur = store.get(); if (cur !== prev) { prev = cur; fn(); } };
  window.addEventListener('storage', onStorage);
  return () => { store.set = set; window.removeEventListener('storage', onStorage); };
}

function start(session: Session) {
  let stopped = false;
  const shadows: Record<CollName, Map<string, { v: number; json: string }>> = { orders: new Map(), orderApps: new Map() };
  let cursor = 0;
  let ready = false;
  let applying = false;
  let flushTimer: ReturnType<typeof setTimeout> | undefined;
  let retryMs = 2000;
  let es: EventSource | null = null;
  let poll: ReturnType<typeof setInterval> | undefined;
  let reopen: ReturnType<typeof setTimeout> | undefined;
  const unsubs: (() => void)[] = [];

  const setState = (state: SyncState) => syncStatus.set((s) => ({ ...s, state, at: state === 'live' || state === 'polling' ? Date.now() : s.at }));
  // Marketing has no orders on this server (same as the app's role table): its local book is never sent, so nothing is «pending».
  const noOrders = () => (sessionStore.get()?.role ?? session.role) === 'marketing';
  const pendingCount = () => (noOrders() ? 0 : ADAPTERS.reduce((n, a) => n + changedKeys(a.toMap(a.store.get()), shadows[a.coll]).length, 0));

  const applyDocs = (a: Adapter<unknown>, docs: { key: string; version: number; data: Doc }[]) => {
    if (!docs.length) return;
    applying = true;
    try {
      a.store.set((prev: unknown) => {
        const m = { ...a.toMap(prev) };
        for (const d of docs) { m[d.key] = d.data; shadows[a.coll].set(d.key, { v: d.version, json: JSON.stringify(d.data) }); }
        return a.fromMap(m, prev);
      });
    } finally { applying = false; }
  };

  async function refreshMe() {
    const me = await api<{ role: Session['role']; store: { name: string }; user: { name: string; phone: string } }>('GET', '/me');
    sessionStore.set((s) => (s ? { ...s, role: me.role, storeName: me.store.name, name: me.user.name, phone: me.user.phone } : s));
    // The server's role is the one that counts while signed in (it also enforces it).
    testStore.set((t) => ({ ...t, role: me.role }));
    return me.role;
  }

  async function hydrate() {
    setState('connecting');
    const role = await refreshMe();
    if (role === 'marketing') { ready = true; syncStatus.set((s) => ({ ...s, pending: 0 })); restoreState(); return; } // no orders for marketing (same as the app's role table)
    for (const a of ADAPTERS) {
      const r = await api<{ items: { key: string; version: number; data: Doc }[]; cursor: number }>('GET', `/sync/${a.coll}`);
      cursor = Math.max(cursor, r.cursor);
      if (!r.items.length && role === 'owner') {
        // First sign-in of an owner: this device's book becomes the store's.
        const items = a.toMap(a.store.get());
        try { await api('POST', `/sync/${a.coll}/bootstrap`, { items }, { timeoutMs: 60_000 }); } catch (e) { if (!(e instanceof ApiError && e.status === 409)) throw e; }
        const again = await api<{ items: { key: string; version: number; data: Doc }[]; cursor: number }>('GET', `/sync/${a.coll}`);
        cursor = Math.max(cursor, again.cursor);
        replaceAll(a, again.items);
      } else replaceAll(a, r.items);
    }
    ready = true;
    restoreState();
  }
  /** After a re-read while the stream or polling already runs, show that state again rather than «connecting». */
  const restoreState = () => { if (es) setState('live'); else if (poll) setState('polling'); };
  const replaceAll = (a: Adapter<unknown>, items: { key: string; version: number; data: Doc }[]) => {
    shadows[a.coll].clear();
    applying = true;
    try {
      const m = Object.fromEntries(items.map((i) => [i.key, i.data]));
      items.forEach((i) => shadows[a.coll].set(i.key, { v: i.version, json: JSON.stringify(i.data) }));
      a.store.set((prev: unknown) => a.fromMap(m, prev));
    } finally { applying = false; }
  };

  const schedule = (ms = 250) => { clearTimeout(flushTimer); flushTimer = setTimeout(() => void flush(), ms); };
  let flushing = false; let again = false;
  async function flush() {
    if (!ready || stopped) return;
    if (flushing) { again = true; return; }
    flushing = true;
    try {
      for (const a of ADAPTERS) {
        if (noOrders()) break;
        const map = a.toMap(a.store.get());
        const keys = changedKeys(map, shadows[a.coll]);
        // «Reset data» or another build rewrote the whole book: take the store's copy again rather than overwrite it.
        if (keys.length > 25) { await rehydrate(); return; }
        for (const k of keys) await put(a, k, map[k]);
      }
      retryMs = 2000;
      if (syncStatus.get().state === 'offline') setState(es ? 'live' : 'polling');
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) { setState('offline'); schedule(retryMs); retryMs = Math.min(retryMs * 2, 60_000); }
      else if (e instanceof ApiError && e.status === 401) { /* signed out: mountSync stops us */ }
      else { setState('error'); schedule(15_000); }
    } finally {
      flushing = false;
      syncStatus.set((s) => ({ ...s, pending: pendingCount() }));
      if (again) { again = false; schedule(0); }
    }
  }

  async function put(a: Adapter<unknown>, key: string, data: Doc) {
    const base = shadows[a.coll].get(key)?.v ?? 0;
    try {
      const r = await api<{ version: number }>('PUT', `/sync/${a.coll}/${encodeURIComponent(key)}`, { baseVersion: base, data });
      shadows[a.coll].set(key, { v: r.version, json: JSON.stringify(data) });
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (e.status === 409 && e.code === 'conflict') {
        const cur = e.body.current as { version: number; data: Doc | null };
        // Two devices made a new order with the same number at once: this one takes the next free number.
        if (a.coll === 'orders' && base === 0 && cur.data) {
          const all = [...ordersStore.get(), cur.data as unknown as Order];
          const ref = nextOrderRef(all);
          applying = true;
          try { ordersStore.set((l) => l.map((o) => (o.ref === key ? { ...o, ref } : o))); } finally { applying = false; }
          applyDocs(a, [{ key, version: cur.version, data: cur.data }]);
          note(`وصل طلب بنفس الرقم #${key} من جهاز آخر؛ صار طلبك #${ref}`, `Another device made order #${key} at the same time; yours is now #${ref}`);
          schedule(0);
          return;
        }
        if (cur.data && JSON.stringify(cur.data) !== JSON.stringify(data)) note(`تغيّر ${label(a, key)} من جهاز آخر قبل حفظ تعديلك؛ يظهر الآن آخر نسخة. أعد التعديل إن لزم.`, `${labelEn(a, key)} changed on another device before your edit was saved; showing the latest copy. Redo your edit if needed.`);
        if (cur.data) applyDocs(a, [{ key, version: cur.version, data: cur.data }]);
        return;
      }
      if (e.status === 403 && e.code === 'forbidden_fields') {
        const [doc] = await fetchDoc(a.coll, key);
        if (doc) applyDocs(a, [doc]);
        note(`دورك لا يسمح بتغيير هذا في ${label(a, key)}؛ أُعيد كما كان.`, `Your role may not change this in ${labelEn(a, key)}; it was put back.`);
        return;
      }
      if (e.status === 403) { await refreshMe(); return; }
      throw e;
    }
  }
  const label = (a: Adapter<unknown>, k: string) => (a.coll === 'orders' ? `الطلب #${k}` : `بيانات الطلب #${k}`);
  const labelEn = (a: Adapter<unknown>, k: string) => (a.coll === 'orders' ? `Order #${k}` : `Order #${k} details`);

  async function fetchDoc(coll: CollName, key: string): Promise<{ key: string; version: number; data: Doc }[]> {
    try { return [await api('GET', `/sync/${coll}/${encodeURIComponent(key)}`)]; } catch (e) { if (e instanceof ApiError && e.status === 404) return []; throw e; }
  }

  async function rehydrate() { ready = false; await hydrate(); }

  interface Ev { id: number; kind: string; coll?: CollName; key?: string; version?: number; device?: string | null }
  async function onEvent(ev: Ev) {
    cursor = Math.max(cursor, ev.id);
    if (ev.kind.startsWith('team.')) { await refreshMe().catch(() => {}); return; }
    if (ev.kind === 'sync.bootstrap' && ev.device !== session.deviceId) { await rehydrate(); return; }
    if (!ev.kind.startsWith('doc.') || !ev.coll || !ev.key) return;
    const a = ADAPTERS.find((x) => x.coll === ev.coll);
    if (!a || ev.device === session.deviceId) return;
    if ((shadows[a.coll].get(ev.key)?.v ?? 0) >= (ev.version ?? 0)) return;
    const docs = await fetchDoc(a.coll, ev.key);
    // An edit here not sent yet loses to the newer copy; tell the merchant rather than silently overwrite.
    const local = a.toMap(a.store.get())[ev.key];
    const mine = shadows[a.coll].get(ev.key);
    if (local && mine && JSON.stringify(local) !== mine.json) note(`وصل تحديث ${label(a, ev.key)} من جهاز آخر قبل حفظ تعديلك؛ يظهر الآن آخر نسخة.`, `${labelEn(a, ev.key)} was updated on another device before your edit was saved; showing the latest copy.`);
    applyDocs(a, docs);
    if (ev.kind === 'doc.created' && a.coll === 'orders' && docs[0]) remoteNotice(docs[0].data as unknown as Order);
    setState(es ? 'live' : 'polling');
  }

  /** A new order from another device: in the app's log; on the native app also a system notice (no remote push there yet). */
  function remoteNotice(o: Order) {
    const role = sessionStore.get()?.role ?? 'owner';
    const money = role === 'owner' || role === 'finance';
    const cod = o.payment?.method === 'cod' || o.manual?.pay === 'cod';
    const amt = ((o.items.reduce((s, i) => s + i.qty * i.unit, 0) - (o.discount ?? 0) + o.fee) / 100).toFixed(2);
    const n: Omit<MNotice, 'id' | 'at' | 'read'> = {
      kind: cod ? 'cod' : 'order',
      title: { ar: `طلب جديد #${o.ref}${cod ? ' · دفع عند الاستلام' : ''}`, en: `New order #${o.ref}${cod ? ' · cash on delivery' : ''}` },
      body: { ar: `${o.customer.ar} · ${o.city.ar}${money ? ` · ${amt} ر.س` : ''}${cod ? ' — أكّده قبل التجهيز' : ''}`, en: `${o.customer.en} · ${o.city.en}${money ? ` · SAR ${amt}` : ''}${cod ? ' — confirm before fulfilling' : ''}` },
      href: mhref(`orders/${o.ref}`),
      actions: cod ? [{ id: 'confirm', label: { ar: 'أكّد', en: 'Confirm' }, href: mhref(`orders/${o.ref}`, { act: 'confirm' }) }, { id: 'open', label: { ar: 'افتح', en: 'Open' }, href: mhref(`orders/${o.ref}`) }] : [{ id: 'open', label: { ar: 'افتح', en: 'Open' }, href: mhref(`orders/${o.ref}`) }],
    };
    // On the web the server's Web Push shows the system notification; here it only joins the in-app log.
    if (isNative()) void pushNotice(n, document.documentElement.lang === 'en' ? 'en' : 'ar');
    else noticesLog.set((l) => [{ ...n, id: `r${o.ref}`, at: Date.now(), read: false }, ...l.filter((x) => x.id !== `r${o.ref}`)].slice(0, 200));
  }

  let chain = Promise.resolve();
  const enqueue = (ev: Ev) => { chain = chain.then(() => onEvent(ev)).catch((e) => { console.warn('[lak sync] event not applied', ev.kind, ev.key, e); }); };

  async function openStream() {
    if (stopped) return;
    try {
      const { ticket } = await api<{ ticket: string }>('POST', '/events/ticket');
      es = new EventSource(`${apiBase()}/events/stream?ticket=${encodeURIComponent(ticket)}&after=${cursor}`);
      es.addEventListener('change', (m) => enqueue(JSON.parse((m as MessageEvent).data)));
      es.addEventListener('ready', () => { clearInterval(poll); poll = undefined; setState('live'); });
      es.onerror = () => { es?.close(); es = null; startPolling(); clearTimeout(reopen); reopen = setTimeout(() => void openStream(), 30_000); };
    } catch { startPolling(); clearTimeout(reopen); reopen = setTimeout(() => void openStream(), 30_000); }
  }
  function startPolling() {
    if (poll || stopped) return;
    setState('polling');
    const tick = async () => {
      try {
        const r = await api<{ events: Ev[] }>('GET', `/events?after=${cursor}`);
        for (const ev of r.events) enqueue(ev);
        if (!es) setState('polling');
      } catch (e) { if (e instanceof ApiError && e.status === 0) setState('offline'); }
    };
    void tick();
    poll = setInterval(tick, 10_000);
  }

  // Changes made in this app (or another tab) → send them.
  for (const a of ADAPTERS) unsubs.push(subscribe(a.store, () => { if (!applying && !noOrders()) { schedule(); syncStatus.set((s) => ({ ...s, pending: s.pending + 1 })); } }));
  const online = () => { schedule(0); if (!es) void openStream(); };
  window.addEventListener('online', online);
  unsubs.push(() => window.removeEventListener('online', online));
  // Back from the background: catch up at once (mobile browsers may have dropped the stream).
  const vis = () => { if (document.visibilityState === 'visible' && !es) { void openStream(); schedule(0); } };
  document.addEventListener('visibilitychange', vis);
  unsubs.push(() => document.removeEventListener('visibilitychange', vis));

  (async () => {
    for (let wait = 2000; !stopped; wait = Math.min(wait * 2, 60_000)) {
      try { await hydrate(); break; } catch (e) {
        if (e instanceof ApiError && e.status === 401) return;
        setState(e instanceof ApiError && e.status === 0 ? 'offline' : 'error');
        await new Promise((r) => setTimeout(r, wait));
      }
    }
    if (stopped) return;
    await openStream();
    schedule(0);
  })();

  return {
    stop() {
      stopped = true; ready = false;
      clearTimeout(flushTimer); clearInterval(poll); clearTimeout(reopen);
      es?.close(); es = null;
      unsubs.forEach((u) => u());
    },
  };
}
