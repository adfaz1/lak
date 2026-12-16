// The native shell (Capacitor, phase 1): the same `#/m` screens inside an iPhone/Android app. Everything here is a
// no-op in a browser, and the plugins load only inside the app, so the web build carries no native code paths.
// What the app adds over the installed web app: real haptics on iPhone (Safari has no vibrate), system notifications
// with action buttons without a service worker, the Android back button, and status-bar colours that follow the theme.
import { navigate } from '../../core/router';

interface CapGlobal { isNativePlatform?: () => boolean; getPlatform?: () => string }
const cap = (): CapGlobal | undefined => (typeof window === 'undefined' ? undefined : (window as unknown as { Capacitor?: CapGlobal }).Capacitor);

/** Running inside the iPhone/Android app (the bridge injects `window.Capacitor` before the page's scripts). */
export const isNative = (): boolean => !!cap()?.isNativePlatform?.();
export const platform = (): 'ios' | 'android' | 'web' => { const p = cap()?.getPlatform?.(); return p === 'ios' || p === 'android' ? p : 'web'; };

/* ───────────── Haptics ───────────── */

export type Haptic = 'tap' | 'ok' | 'warn' | 'bad';
const PATTERN: Record<Haptic, number | number[]> = { tap: 30, ok: 40, warn: [120, 60, 120], bad: [200, 80, 200] };

/** One feedback call for scans and taps: native haptics in the app; `navigator.vibrate` in a browser after a user gesture. */
export function haptic(kind: Haptic): void {
  if (isNative()) {
    void import('@capacitor/haptics').then(({ Haptics, ImpactStyle, NotificationType }) => {
      if (kind === 'tap') return Haptics.impact({ style: ImpactStyle.Light });
      if (kind === 'ok') return Haptics.notification({ type: NotificationType.Success });
      if (kind === 'warn') return Haptics.notification({ type: NotificationType.Warning });
      return Haptics.notification({ type: NotificationType.Error });
    }).catch(() => { /* optional */ });
    return;
  }
  try {
    const active = (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
    if (active !== false) navigator.vibrate?.(PATTERN[kind]);
  } catch { /* optional */ }
}

/* ───────────── System notifications (local; the push server is phase 2) ───────────── */

export type Perm = 'granted' | 'denied' | 'default' | 'unsupported';
const mapPerm = (p: string): Perm => (p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'default');

/** Last known permission inside the app (the plugin call is async; screens read this synchronously). */
let nativePerm: Perm = 'default';
export const nativePermission = (): Perm => nativePerm;

export async function nativeCheckPermission(): Promise<Perm> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  nativePerm = mapPerm((await LocalNotifications.checkPermissions()).display);
  return nativePerm;
}
export async function nativeAskPermission(): Promise<Perm> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  nativePerm = mapPerm((await LocalNotifications.requestPermissions()).display);
  return nativePerm;
}

/** A 31-bit id the plugin accepts (Android needs a Java int). */
export const notificationId = (seed: string): number => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;
  return Math.abs(h) % 2147483647 || 1;
};

export interface NativeNotice { id: string; title: string; body: string; href: string; actions: { id: string; title: string; href: string }[] }

/** Action sets must be registered before they're used; keep the recent ones so older notifications' buttons still work. */
const typesKept: { id: string; actions: { id: string; title: string }[] }[] = [];
const CHANNEL = 'lak-orders';
let channelReady: Promise<void> | null = null;

export async function showNative(n: NativeNotice): Promise<void> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  if (platform() === 'android') {
    channelReady ??= LocalNotifications.createChannel({ id: CHANNEL, name: 'الطلبات والتنبيهات', description: 'طلبات جديدة، دفع عند الاستلام، رسائل ومخزون', importance: 4, visibility: 1, vibration: true }).catch(() => undefined);
    await channelReady;
  }
  let actionTypeId: string | undefined;
  if (n.actions.length) {
    actionTypeId = `t-${n.id}`;
    typesKept.unshift({ id: actionTypeId, actions: n.actions.slice(0, 2).map((a) => ({ id: a.id, title: a.title, foreground: true })) });
    typesKept.splice(30);
    await LocalNotifications.registerActionTypes({ types: typesKept });
  }
  await LocalNotifications.schedule({
    notifications: [{
      id: notificationId(n.id), title: n.title, body: n.body, channelId: CHANNEL, actionTypeId,
      // Shown now, not at a time: no exact-alarm permission needed (Android would otherwise open «Alarms & reminders»).
      isExactNotification: false,
      extra: { href: n.href, actions: Object.fromEntries(n.actions.map((a) => [a.id, a.href])) },
    }],
  });
}

/** Where a tap on a notification (or one of its buttons) should go. Exported for tests. */
export function hrefForAction(actionId: string, extra: unknown): string | null {
  const e = (extra ?? {}) as { href?: unknown; actions?: Record<string, unknown> };
  const btn = e.actions?.[actionId];
  const h = typeof btn === 'string' ? btn : typeof e.href === 'string' ? e.href : null;
  return h && h.startsWith('#/m') ? h : null;
}

/* ───────────── Deep links ───────────── */

export const URL_SCHEME = 'sa.lak.merchant';
/** `sa.lak.merchant://m/orders/10482?act=confirm` → `#/m/orders/10482?act=confirm`; anything outside the app → null. Exported for tests. */
export function hashForUrl(url: string): string | null {
  const m = /^sa\.lak\.merchant:\/\/\/?(m(?:[/?].*)?)$/.exec(url.trim());
  if (!m) return null;
  const path = m[1];
  if (/[\s<>"'`]/.test(path) || path.includes('..')) return null;
  return `#/${path}`;
}

/* ───────────── Back button, status bar, splash ───────────── */

/** Android back: close an open sheet first, then go back, and leave the app from its first screen. Exported for tests. */
export function backAction(hash: string, sheetOpen: boolean): 'close-sheet' | 'back' | 'minimize' {
  if (sheetOpen) return 'close-sheet';
  const h = hash.replace(/^#/, '').split('?')[0].replace(/\/+$/, '');
  return h === '/m' || h === '/m/home' || h === '' ? 'minimize' : 'back';
}

const openSheet = () => document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');

/** Wires the app-only behaviour once; returns a cleanup. Safe to call in a browser (does nothing). */
export function mountNative(): () => void {
  if (!isNative()) return () => {};
  document.documentElement.dataset.native = platform();
  const offs: (() => void)[] = [];
  let alive = true;
  void import('@capacitor/app').then(async ({ App }) => {
    const h = await App.addListener('backButton', () => {
      const dlg = openSheet();
      const act = backAction(location.hash, !!dlg);
      if (act === 'close-sheet') dlg!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      else if (act === 'back') history.back();
      else void App.minimizeApp();
    });
    const u = await App.addListener('appUrlOpen', ({ url }) => { const to = hashForUrl(url); if (to) navigate(to); });
    // Cold start from a link: the app was opened by it before this listener existed.
    const launch = await App.getLaunchUrl().catch(() => undefined);
    const first = launch?.url ? hashForUrl(launch.url) : null;
    if (first && alive) navigate(first);
    if (alive) offs.push(() => void h.remove(), () => void u.remove()); else { void h.remove(); void u.remove(); }
  }).catch(() => { /* optional */ });
  void import('@capacitor/local-notifications').then(async ({ LocalNotifications }) => {
    const h = await LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
      const to = hrefForAction(e.actionId, e.notification.extra);
      if (to) navigate(to);
    });
    if (alive) offs.push(() => void h.remove()); else void h.remove();
    void nativeCheckPermission().catch(() => undefined);
  }).catch(() => { /* optional */ });
  void import('@capacitor/splash-screen').then(({ SplashScreen }) => SplashScreen.hide()).catch(() => undefined);
  return () => { alive = false; offs.forEach((f) => f()); delete document.documentElement.dataset.native; };
}

/** Status-bar text and background follow the app theme. */
export function nativeTheme(dark: boolean): void {
  if (!isNative()) return;
  void import('@capacitor/status-bar').then(async ({ StatusBar, Style }) => {
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
    if (platform() === 'android') await StatusBar.setBackgroundColor({ color: dark ? '#12142a' : '#ffffff' }).catch(() => undefined);
  }).catch(() => undefined);
  // Android 15+: the strips behind the bars take the container's colour (see SystemAreaPlugin.java).
  if (platform() === 'android') void import('@capacitor/core').then(({ registerPlugin }) =>
    registerPlugin<{ setColor(o: { color: string }): Promise<void> }>('LakSystemArea').setColor({ color: dark ? '#12142a' : '#ffffff' })).catch(() => undefined);
}
