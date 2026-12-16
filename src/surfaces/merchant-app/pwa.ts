// Install-to-home-screen and notifications for the merchant app. Head tags are added only while the app is open, so
// the rest of the preview is not presented as this app. The service worker (public/m-sw.js) caches nothing.
import { createStore } from '../../core/store';
import type { L } from '../../core/lang';
import { isNative, nativeAskPermission, nativePermission, showNative } from './native';

const TAGS: [string, Record<string, string>][] = [
  ['link', { rel: 'manifest', href: '/m/manifest.webmanifest' }],
  ['link', { rel: 'apple-touch-icon', href: '/m/apple-touch-icon.png' }],
  ['meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }],
  ['meta', { name: 'mobile-web-app-capable', content: 'yes' }],
  ['meta', { name: 'apple-mobile-web-app-title', content: 'لك التاجر' }],
  ['meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'default' }],
  ['meta', { name: 'theme-color', content: '#5c45d8' }],
];
/** Adds the app's head tags; returns a cleanup that removes them. */
export function mountHead(): () => void {
  const made = TAGS.map(([tag, attrs]) => { const el = document.createElement(tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); el.dataset.mApp = '1'; document.head.appendChild(el); return el; });
  const vp = document.querySelector('meta[name=viewport]'); const prev = vp?.getAttribute('content');
  vp?.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
  return () => { made.forEach((el) => el.remove()); if (vp && prev) vp.setAttribute('content', prev); };
}

let reg: Promise<ServiceWorkerRegistration | null> | null = null;
export function registerWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  reg ??= navigator.serviceWorker.register('/m-sw.js', { scope: '/' }).catch(() => null);
  return reg;
}

/** Installed as an app (home screen) rather than a browser tab. */
export const isStandalone = () => isNative() || matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
/** The browser's install prompt when it offers one (Android/desktop Chrome); iOS needs Share → Add to Home Screen. */
export const installStore = createStore<InstallEvent | null>(() => null);
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installStore.set(e as InstallEvent); });

/* ───────────── Notices: one log in the app + a system notification when allowed ───────────── */

export interface MNotice {
  id: string; at: number; read: boolean;
  kind: 'order' | 'cod' | 'chat' | 'stock' | 'money' | 'shipping' | 'system';
  title: L; body: L;
  /** App link to open (e.g. `#/m/orders/10482`). */
  href: string;
  /** Up to two quick actions; each opens its link (with an `act` query the screen acts on). */
  actions?: { id: string; label: L; href: string }[];
}
/** In-app notification log (kept per build like the other demo data). Never lost if the system notification isn't shown. */
export const noticesLog = createStore.key('m.notices')<MNotice[]>(() => []);
export const notifPrefs = createStore.key('m.notifPrefs')<Record<MNotice['kind'], boolean> & { system: boolean }>(() => ({ order: true, cod: true, chat: true, stock: true, money: true, shipping: true, system: true }));

export const notifPermission = (): NotificationPermission | 'unsupported' => (isNative() ? nativePermission() : typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
export async function askNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (isNative()) return nativeAskPermission();
  if (typeof Notification === 'undefined') return 'unsupported';
  await registerWorker();
  return Notification.requestPermission();
}

/** Records a notice in the in-app log and, if the merchant allowed it and the kind is on, shows a system notification. */
export async function pushNotice(n: Omit<MNotice, 'id' | 'at' | 'read'>, lang: 'ar' | 'en'): Promise<MNotice> {
  const full: MNotice = { ...n, id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), read: false };
  noticesLog.set((l) => [full, ...l].slice(0, 200));
  const prefs = notifPrefs.get();
  if (prefs.system && prefs[n.kind] && notifPermission() === 'granted' && isNative()) {
    try {
      await showNative({ id: full.id, title: n.title[lang], body: n.body[lang], href: n.href, actions: (n.actions ?? []).map((a) => ({ id: a.id, title: a.label[lang], href: a.href })) });
    } catch { /* the in-app log still has it */ }
  } else if (prefs.system && prefs[n.kind] && notifPermission() === 'granted') {
    const r = await registerWorker();
    const base = `${location.origin}${location.pathname}`;
    const url = base + n.href;
    const actions = Object.fromEntries((n.actions ?? []).map((a) => [a.id, base + a.href]));
    try {
      await r?.showNotification(n.title[lang], { body: n.body[lang], tag: full.id, lang, dir: lang === 'ar' ? 'rtl' : 'ltr', icon: '/m/icon-192.png', badge: '/m/icon-192.png',
        data: { url, actions }, actions: (n.actions ?? []).slice(0, 2).map((a) => ({ action: a.id, title: a.label[lang] })) } as NotificationOptions);
    } catch { /* the in-app log still has it */ }
  }
  return full;
}
