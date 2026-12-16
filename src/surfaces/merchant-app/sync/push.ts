// Server notifications on this device. Web Push (browser or installed web app) works now. The native app (Capacitor)
// needs FCM (Android) and APNs (iOS) accounts first; until then it is told so honestly, and it still gets new orders
// while open over the live stream (shown as a system notice by the app itself).
import { api, ApiError } from './api';
import { registerWorker } from '../pwa';
import { isNative } from '../native';

export type PushSupport = 'webpush' | 'native-pending' | 'unsupported' | 'ios-needs-install';

export function pushSupport(): PushSupport {
  if (isNative()) return 'native-pending';
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    // iPhone Safari offers Web Push only to a web app added to the home screen (iOS 16.4+).
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    return ios ? 'ios-needs-install' : 'unsupported';
  }
  return 'webpush';
}

const b64ToBytes = (s: string) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** Subscribes this device (asks the system permission if needed) and registers it with the server. */
export async function enableServerPush(): Promise<'on' | 'denied' | 'unsupported' | 'no-key' | 'no-service'> {
  if (pushSupport() !== 'webpush') return 'unsupported';
  const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (perm !== 'granted') return 'denied';
  const reg = await registerWorker();
  if (!reg) return 'unsupported';
  await navigator.serviceWorker.ready;
  const { webpush } = await api<{ webpush: string | null }>('GET', '/push/key');
  if (!webpush) return 'no-key';
  let sub = await reg.pushManager.getSubscription();
  // A subscription made for another server key can't be used: replace it.
  const key = sub?.options?.applicationServerKey;
  if (sub && key && btoa(String.fromCharCode(...new Uint8Array(key))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== webpush) { await sub.unsubscribe(); sub = null; }
  // Some browsers have no push service (or it is blocked) and never answer: give up after 20 seconds.
  if (!sub) {
    const made = await Promise.race([
      reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(webpush) }).catch(() => null),
      new Promise<null>((r) => setTimeout(() => r(null), 20_000)),
    ]);
    if (!made) return 'no-service';
    sub = made;
  }
  await api('POST', '/push/subscribe', { kind: 'webpush', subscription: sub.toJSON() });
  return 'on';
}

export async function disableServerPush(): Promise<void> {
  try { await api('DELETE', '/push/subscribe'); } catch (e) { if (!(e instanceof ApiError)) throw e; }
  const reg = await registerWorker();
  await (await reg?.pushManager.getSubscription())?.unsubscribe();
}

export const testServerPush = () => api<{ ok: boolean; result: string }>('POST', '/push/test');
