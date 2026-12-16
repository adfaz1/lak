// Talking to the «لك التاجر» API (server/). The session token is kept outside the demo stores (they reset with
// each deploy) so a merchant stays signed in across updates. Signed out = the app keeps working on local demo data.
import { createStore } from '../../../core/store';
import type { Role } from '../../merchant/perms';

declare const __LAK_API__: string | undefined;
const DEFAULT_API = typeof __LAK_API__ === 'string' && __LAK_API__ ? __LAK_API__ : 'https://lak-merchant-api.onrender.com';
const API_KEY = 'lak.m.api';
const SESSION_KEY = 'lak.m.session';

/** API base: a tester can point the app at another server with `localStorage['lak.m.api']`. */
export function apiBase(): string {
  try { const o = localStorage.getItem(API_KEY); if (o && /^https?:\/\//.test(o)) return o.replace(/\/$/, ''); } catch { /* private mode */ }
  return DEFAULT_API;
}

export interface Session {
  token: string; userId: string; storeId: string; deviceId: string; role: Role;
  storeName?: string; name?: string; phone?: string;
}
const readSession = (): Session | null => {
  try { const raw = localStorage.getItem(SESSION_KEY); return raw ? (JSON.parse(raw) as Session) : null; } catch { return null; }
};
export const sessionStore = createStore<Session | null>(readSession);
sessionStore.set = ((orig) => (next) => {
  orig(next);
  const v = sessionStore.get();
  try { if (v) localStorage.setItem(SESSION_KEY, JSON.stringify(v)); else localStorage.removeItem(SESSION_KEY); } catch { /* stays in memory */ }
})(sessionStore.set);
// Another tab signed in or out.
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === SESSION_KEY) sessionStore.set(readSession()); });

/** Why the last session ended without the merchant signing out (shown once on the account screen). */
export type EndedReason = 'removed' | 'expired';
export const sessionEnded = createStore<EndedReason | null>(() => null);

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, readonly body: Record<string, unknown> = {}) { super(code); }
}
/** `status 0` = no connection (offline, server asleep or unreachable). */
export async function api<T = Record<string, unknown>>(method: string, path: string, body?: unknown, opts: { signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
  const s = sessionStore.get();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 20_000);
  opts.signal?.addEventListener('abort', () => ctl.abort());
  let res: Response;
  try {
    res = await fetch(apiBase() + path, {
      method, signal: ctl.signal,
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(s ? { authorization: `Bearer ${s.token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline');
  } finally { clearTimeout(timer); }
  let json: Record<string, unknown> = {};
  try { json = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    // The session ended on the server (signed out elsewhere, removed from the store, expired).
    if (res.status === 401 && s && path !== '/auth/verify' && sessionStore.get()?.token === s.token) { sessionEnded.set(json.error === 'removed_from_store' ? 'removed' : 'expired'); sessionStore.set(null); }
    throw new ApiError(res.status, String(json.error ?? res.status), json);
  }
  return json as T;
}

/** Arabic message for an API error, for the screens. */
export function errorText(e: unknown, tx: (a: string, en: string) => string): string {
  const c = e instanceof ApiError ? e.code : 'offline';
  const map: Record<string, [string, string]> = {
    offline: ['تعذّر الوصول إلى الخادم. تحقق من الاتصال وحاول مرة أخرى (قد يحتاج الخادم نصف دقيقة ليستيقظ).', 'Could not reach the server. Check the connection and try again (the server may need half a minute to wake up).'],
    invalid_phone: ['اكتب رقم جوال سعودي يبدأ بـ 05', 'Enter a Saudi mobile number starting with 05'],
    invalid_code: ['الرمز 6 أرقام', 'The code is 6 digits'],
    wrong_code: ['الرمز غير صحيح', 'Wrong code'],
    code_expired: ['انتهت صلاحية الرمز. اطلب رمزًا جديدًا', 'The code expired. Ask for a new one'],
    too_many_attempts: ['محاولات كثيرة. اطلب رمزًا جديدًا', 'Too many tries. Ask for a new code'],
    too_many: ['طلبات كثيرة. انتظر قليلًا ثم حاول', 'Too many requests. Wait a little and try again'],
    sms_unavailable: ['إرسال الرسائل غير مفعّل بعد', 'Text messages are not switched on yet'],
    already_member: ['هذا الرقم عضو في المتجر', 'This number is already a member'],
    invalid_role: ['اختر دورًا', 'Choose a role'],
    forbidden: ['دورك لا يسمح بهذا', 'Your role does not allow this'],
    cannot_change_self: ['لا يمكنك تغيير دورك بنفسك', 'You cannot change your own role'],
    cannot_remove_self: ['لا يمكنك إزالة نفسك', 'You cannot remove yourself'],
    not_subscribed: ['هذا الجهاز غير مشترك في الإشعارات بعد', 'This device is not subscribed to notifications yet'],
  };
  const m = map[c] ?? ['حدث خطأ في الخادم. حاول مرة أخرى', 'Server error. Try again'];
  return tx(m[0], m[1]);
}

export const deviceInfo = () => {
  const ua = navigator.userAgent;
  const platform = (window as unknown as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.();
  const p = platform === 'ios' || platform === 'android' ? platform : 'web';
  const os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'متصفح';
  const br = p !== 'web' ? 'التطبيق' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : '';
  return { platform: p, label: [os, br].filter(Boolean).join(' · ') };
};
