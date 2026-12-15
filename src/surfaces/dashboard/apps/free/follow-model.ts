// Contact & follow buttons (free app «follow»): pure rules. The merchant lists channels (WhatsApp, call, email and
// social accounts); each is validated in its own format and turned into the right link (wa.me with the number in
// international form, tel:, mailto:, profile URLs from handles or pasted links). No follower counts are shown or
// fetched. Clicks are counted from real clicks in this session.
import type { L } from '../../../merchant/domain';
import { normalisePhone } from './whatsapp-model';

export type ChannelKind = 'whatsapp' | 'phone' | 'email' | 'instagram' | 'tiktok' | 'snapchat' | 'x' | 'telegram' | 'youtube';
export const KINDS: ChannelKind[] = ['whatsapp', 'phone', 'email', 'instagram', 'tiktok', 'snapchat', 'x', 'telegram', 'youtube'];
/** Social accounts (the «Follow us» row); the others are ways to reach the store. */
export const SOCIAL: ChannelKind[] = ['instagram', 'tiktok', 'snapchat', 'x', 'telegram', 'youtube'];
export const KIND_NAME: Record<ChannelKind, L> = {
  whatsapp: { ar: 'واتساب', en: 'WhatsApp' }, phone: { ar: 'اتصال', en: 'Call' }, email: { ar: 'البريد', en: 'Email' },
  instagram: { ar: 'إنستغرام', en: 'Instagram' }, tiktok: { ar: 'تيك توك', en: 'TikTok' }, snapchat: { ar: 'سناب شات', en: 'Snapchat' },
  x: { ar: 'إكس', en: 'X' }, telegram: { ar: 'تيليجرام', en: 'Telegram' }, youtube: { ar: 'يوتيوب', en: 'YouTube' },
};
export const KIND_HINT: Record<ChannelKind, L> = {
  whatsapp: { ar: 'رقم واتساب مثل 05xxxxxxxx', en: 'WhatsApp number like 05xxxxxxxx' }, phone: { ar: 'جوال أو هاتف ثابت أو 9200 أو 800', en: 'Mobile, landline, 9200 or 800 number' },
  email: { ar: 'name@example.com', en: 'name@example.com' }, instagram: { ar: '@اسم_الحساب أو رابط الحساب', en: '@handle or profile link' },
  tiktok: { ar: '@اسم_الحساب أو رابط الحساب', en: '@handle or profile link' }, snapchat: { ar: 'اسم المستخدم أو رابط الإضافة', en: 'Username or add link' },
  x: { ar: '@اسم_الحساب أو رابط الحساب', en: '@handle or profile link' }, telegram: { ar: '@اسم_القناة أو رابط t.me', en: '@channel or t.me link' },
  youtube: { ar: '@اسم_القناة أو رابط القناة', en: '@handle or channel link' },
};

const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/** A phone number to dial: Saudi mobile (+9665…), landline (+9661…), unified 9200…, toll-free 800…, or international. */
export function normaliseDial(input: string): string | null {
  let d = latin(input).replace(/[\s\-().]/g, '');
  if (/^9200\d{5}$/.test(d)) return d;
  if (/^800\d{7}$/.test(d)) return d;
  const plus = d.startsWith('+') || d.startsWith('00');
  d = d.replace(/^\+|^00/, '');
  if (!/^\d+$/.test(d)) return null;
  if (!plus && /^01[1-7]\d{7}$/.test(d)) d = `966${d.slice(1)}`;
  else if (!plus && /^05\d{8}$/.test(d)) d = `966${d.slice(1)}`;
  else if (!plus && /^5\d{8}$/.test(d)) d = `966${d}`;
  if (d.startsWith('966')) return /^966(5\d{8}|1[1-7]\d{7})$/.test(d) ? `+${d}` : null;
  return plus && d.length >= 8 && d.length <= 15 ? `+${d}` : null;
}

/** Handle rules per network, and the hosts a pasted profile link may come from. */
const HANDLE: Partial<Record<ChannelKind, { re: RegExp; hosts: string[]; path: (u: URL) => string | null }>> = {
  instagram: { re: /^(?!.*\.\.)(?!.*\.$)[a-z0-9._]{1,30}$/i, hosts: ['instagram.com'], path: (u) => u.pathname.split('/')[1] ?? null },
  tiktok: { re: /^[a-z0-9._]{2,24}$/i, hosts: ['tiktok.com'], path: (u) => (u.pathname.split('/')[1] ?? '').replace(/^@/, '') || null },
  snapchat: { re: /^[a-z][a-z0-9._-]{2,14}$/i, hosts: ['snapchat.com'], path: (u) => { const p = u.pathname.split('/').filter(Boolean); return p[0] === 'add' ? p[1] ?? null : p[0]?.replace(/^@/, '') ?? null; } },
  x: { re: /^[a-z0-9_]{1,15}$/i, hosts: ['x.com', 'twitter.com'], path: (u) => u.pathname.split('/')[1] ?? null },
  telegram: { re: /^[a-z][a-z0-9_]{4,31}$/i, hosts: ['t.me', 'telegram.me'], path: (u) => u.pathname.split('/')[1] ?? null },
  youtube: { re: /^[a-z0-9._-]{3,30}$/i, hosts: ['youtube.com'], path: (u) => { const p = u.pathname.split('/').filter(Boolean); return p[0]?.startsWith('@') ? p[0].slice(1) : null; } },
};
const RESERVED = new Set(['p', 'reel', 'reels', 'explore', 'stories', 'share', 'video', 'watch', 'channel', 'c', 'user', 'home', 'i', 'intent']);

/** The account name from "@name", "name" or a pasted profile link on the right network; null when not valid. */
export function parseHandle(kind: ChannelKind, input: string): string | null {
  const rule = HANDLE[kind];
  if (!rule) return null;
  let v = latin(input).trim();
  if (/^(https?:\/\/)?(www\.|m\.)?[a-z0-9.-]+\.[a-z]{2,}\//i.test(v)) {
    let u: URL;
    try { u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); } catch { return null; }
    const host = u.hostname.replace(/^(www\.|m\.)/, '').toLowerCase();
    if (!rule.hosts.includes(host)) return null;
    v = rule.path(u) ?? '';
  }
  v = v.replace(/^@/, '');
  return v && !RESERVED.has(v.toLowerCase()) && rule.re.test(v) ? v : null;
}
export const validEmail = (s: string) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s.trim()) && s.trim().length <= 120;

export interface Channel { id: string; kind: ChannelKind; value: string; on: boolean }

/** The link a shopper's tap opens, or null when the value is not valid for its kind. */
export function channelLink(c: Pick<Channel, 'kind' | 'value'>, waText = ''): string | null {
  switch (c.kind) {
    case 'whatsapp': { const n = normalisePhone(c.value); return n ? `https://wa.me/${n}${waText.trim() ? `?text=${encodeURIComponent(waText.trim())}` : ''}` : null; }
    case 'phone': { const n = normaliseDial(c.value); return n ? `tel:${n}` : null; }
    case 'email': return validEmail(c.value) ? `mailto:${c.value.trim()}` : null;
    default: {
      const h = parseHandle(c.kind, c.value);
      if (!h) return null;
      return { instagram: `https://www.instagram.com/${h}/`, tiktok: `https://www.tiktok.com/@${h}`, snapchat: `https://www.snapchat.com/add/${h}`, x: `https://x.com/${h}`, telegram: `https://t.me/${h}`, youtube: `https://www.youtube.com/@${h}` }[c.kind] ?? null;
    }
  }
}
/** What the shopper reads next to the channel: the number, address or @handle. */
export function channelShown(c: Pick<Channel, 'kind' | 'value'>): string {
  if (c.kind === 'whatsapp') { const n = normalisePhone(c.value); return n ? `+${n}` : c.value; }
  if (c.kind === 'phone') return normaliseDial(c.value) ?? c.value;
  if (c.kind === 'email') return c.value.trim();
  const h = parseHandle(c.kind, c.value);
  return h ? `@${h}` : c.value;
}

/* ---------- Settings ---------- */

export type FollowPage = 'home' | 'product' | 'category' | 'cart' | 'other';
export const PAGES: FollowPage[] = ['home', 'product', 'category', 'cart', 'other'];
export interface FollowSettings extends Record<string, unknown> {
  channels: Channel[];
  side: 'start' | 'end';
  /** Pages where the floating button shows (never at checkout). */
  pages: FollowPage[];
  /** Seconds after the page opens before the button shows. */
  delay: number;
  devices: 'all' | 'mobile' | 'desktop';
  label: L;
  /** Prefilled WhatsApp message. */
  waText: L;
  /** The «Follow us» row in the footer. */
  footer: boolean;
}
export const FOLLOW_DEFAULTS: FollowSettings = {
  channels: [], side: 'start', pages: ['home', 'product', 'category', 'cart', 'other'], delay: 0, devices: 'all',
  label: { ar: 'تواصل معنا', en: 'Contact us' }, waText: { ar: 'مرحبًا، عندي استفسار', en: 'Hello, I have a question' }, footer: true,
};
export const MAX_CHANNELS = 12;
export const MAX_DELAY = 60;

export type FollowError = 'none' | 'invalid' | 'dup' | 'label' | 'pages' | 'delay' | 'many';
/** Problems that block saving, and the ids of the channels whose value is not valid. */
export function followProblems(s: FollowSettings): FollowError[] {
  const out: FollowError[] = [];
  if (!s.channels.some((c) => c.on)) out.push('none');
  if (s.channels.some((c) => !channelLink(c))) out.push('invalid');
  const keys = s.channels.map((c) => `${c.kind}:${channelLink(c)?.toLowerCase()}`);
  if (new Set(keys).size !== keys.length) out.push('dup');
  if (!s.label.ar.trim() || !s.label.en.trim() || s.label.ar.length > 30 || s.label.en.length > 30) out.push('label');
  if (!s.pages.length) out.push('pages');
  if (!Number.isInteger(s.delay) || s.delay < 0 || s.delay > MAX_DELAY) out.push('delay');
  if (s.channels.length > MAX_CHANNELS) out.push('many');
  return out;
}
export const invalidIds = (s: Pick<FollowSettings, 'channels'>) => s.channels.filter((c) => !channelLink(c)).map((c) => c.id);
export const nextChannelId = (all: Channel[]) => `CH-${all.reduce((m, c) => Math.max(m, Number(c.id.replace(/\D/g, '')) || 0), 0) + 1}`;
/** Move a channel up or down the list (the order shoppers see). */
export function move<T>(list: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= list.length) return list;
  const n = [...list];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}

/** Which page of the store a route is, for the page filter (checkout is never shown). */
export function pageOf(path: string[]): FollowPage | 'checkout' {
  const a = path[0];
  if (!a) return 'home';
  if (a === 'checkout') return 'checkout';
  return a === 'p' ? 'product' : a === 'c' ? 'category' : a === 'cart' ? 'cart' : 'other';
}

/**
 * The channels in the floating list. When the WhatsApp app already shows its own button, WhatsApp is left out here so
 * shoppers never see two WhatsApp bubbles.
 */
export function floatingChannels(s: Pick<FollowSettings, 'channels'>, waButton: boolean): Channel[] {
  return s.channels.filter((c) => c.on && channelLink(c) && !(waButton && c.kind === 'whatsapp'));
}
export const footerChannels = (s: Pick<FollowSettings, 'channels'>) => s.channels.filter((c) => c.on && SOCIAL.includes(c.kind) && channelLink(c));

/** Should the floating button show here, now, on this device? */
export function showsOn(s: Pick<FollowSettings, 'pages' | 'devices' | 'delay'>, page: FollowPage | 'checkout', desktop: boolean, elapsedS: number): boolean {
  if (page === 'checkout' || !s.pages.includes(page)) return false;
  if ((s.devices === 'mobile' && desktop) || (s.devices === 'desktop' && !desktop)) return false;
  return elapsedS >= s.delay;
}

/** Clicks per channel id, from the session's click log; channels with no clicks show 0. */
export function clickCounts(channels: Channel[], clicks: { id: string }[]): { id: string; n: number }[] {
  return channels.map((c) => ({ id: c.id, n: clicks.filter((x) => x.id === c.id).length })).sort((a, b) => b.n - a.n);
}
