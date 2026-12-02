// Link-in-bio free app: pure rules. One page (`/store/links`) in the store's identity with the merchant's links.
// Store links carry `?lb=<id>`, so a visit is remembered and an order placed afterwards is credited to that link;
// outside links (https only) count clicks.
import type { L } from '../../../merchant/domain';

export type BioKind = 'home' | 'category' | 'product' | 'page' | 'url';
export const BIO_KINDS: BioKind[] = ['home', 'category', 'product', 'page', 'url'];
export interface BioLink { id: string; label: L; kind: BioKind; target: string; on: boolean }
export interface LinkBioSettings extends Record<string, unknown> { bio: L; links: BioLink[]; social: boolean }
export const BIO_DEFAULTS: LinkBioSettings = {
  bio: { ar: 'تسوّق أحدث القطع واطلب بسهولة', en: 'Shop our latest pieces and order with ease' },
  links: [], social: true,
};
export const BIO_MAX_LINKS = 15;
export const LABEL_MAX = 40;
export const BIO_TOUCH_DAYS = 7;

export const nextBioId = (links: BioLink[]) => `L${links.reduce((m, x) => Math.max(m, Number(x.id.replace(/\D/g, '')) || 0), 0) + 1}`;

export const validUrl = (u: string) => { try { const x = new URL(u.trim()); return x.protocol === 'https:' && !!x.hostname.includes('.'); } catch { return false; } };

export type BioError = 'labelAr' | 'labelEn' | 'long' | 'target' | 'url';
export function linkErrors(x: BioLink, ok: { category: (id: string) => boolean; product: (id: string) => boolean; page: (id: string) => boolean }): BioError[] {
  const out: BioError[] = [];
  if (!x.label.ar.trim()) out.push('labelAr');
  if (!x.label.en.trim()) out.push('labelEn');
  if ([...x.label.ar].length > LABEL_MAX || [...x.label.en].length > LABEL_MAX) out.push('long');
  if (x.kind === 'url' && !validUrl(x.target)) out.push('url');
  if ((x.kind === 'category' && !ok.category(x.target)) || (x.kind === 'product' && !ok.product(x.target)) || (x.kind === 'page' && !ok.page(x.target))) out.push('target');
  return out;
}
export type BioSettingsError = 'bio' | 'links' | 'none' | 'tooMany';
export function bioErrors(s: LinkBioSettings, ok: Parameters<typeof linkErrors>[1]): BioSettingsError[] {
  const out: BioSettingsError[] = [];
  if ([...s.bio.ar].length > 160 || [...s.bio.en].length > 160) out.push('bio');
  if (s.links.some((x) => linkErrors(x, ok).length)) out.push('links');
  if (!s.links.some((x) => x.on)) out.push('none');
  if (s.links.length > BIO_MAX_LINKS) out.push('tooMany');
  return out;
}

/** Path inside the store for a link (store links only). */
export function bioPath(x: Pick<BioLink, 'kind' | 'target'>): string | null {
  switch (x.kind) {
    case 'home': return '';
    case 'category': return `/c/${x.target}`;
    case 'product': return `/p/${x.target}`;
    case 'page': return `/page/${x.target}`;
    case 'url': return null;
  }
}
/** Where a click goes: a store address that carries the link id, or the outside https address. */
export const bioHref = (x: BioLink) => { const p = bioPath(x); return p === null ? x.target.trim() : `#/store${p}?lb=${x.id}`; };
/** Link id from a store address `?lb=L3`. */
export const bioIdOf = (q: URLSearchParams) => { const v = (q.get('lb') ?? '').trim(); return /^L\d{1,3}$/.test(v) ? v : undefined; };

/** Per-link clicks and the orders credited to each link (from the attribution map). */
export function bioStats(links: BioLink[], clicks: Record<string, number>, credited: Record<string, { src: string; id: string }>, orders: { ref: string; total: number }[]) {
  return links.map((l) => {
    const refs = new Set(Object.entries(credited).filter(([, v]) => v.src === 'lb' && v.id === l.id).map(([k]) => k));
    const mine = orders.filter((o) => refs.has(o.ref));
    return { id: l.id, clicks: clicks[l.id] ?? 0, orders: mine.length, revenue: mine.reduce((s, o) => s + o.total, 0) };
  });
}
