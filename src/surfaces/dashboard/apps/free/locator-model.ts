// «فروعنا ونقاط الاستلام» (locator): pure rules. Coordinates from a pasted Google Maps link or «lat,lng», weekly
// hours with open-now in Riyadh time (UTC+3, no daylight saving), great-circle distance for «nearest branch», and the
// official Google Maps directions URL. Short links (maps.app.goo.gl) hide the coordinates; we never fetch them.

export interface Shift { open: string; close: string }
/** Index 0 = Sunday … 6 = Saturday. An empty day is closed. Up to two shifts (e.g. 9–12 and 16–23). */
export type Week = Shift[][];
export interface Branch {
  id: string;
  name: string;
  city: string;
  district: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  hours: Week;
  pickup: boolean;
  /** Inventory location this branch is (for checkout pickup), when linked. */
  loc?: string;
  active: boolean;
}
export interface LocatorSettings extends Record<string, unknown> {
  branches: Branch[];
  /** Footer link to the page. */
  footer: boolean;
  title: { ar: string; en: string };
}
export const LOCATOR_DEFAULTS: LocatorSettings = { branches: [], footer: true, title: { ar: 'فروعنا', en: 'Our branches' } };

const DIGITS = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/٫/g, '.').replace(/،/g, ',');
const okLat = (n: number) => Number.isFinite(n) && n >= -90 && n <= 90;
const okLng = (n: number) => Number.isFinite(n) && n >= -180 && n <= 180;

export type CoordError = 'empty' | 'short' | 'notFound' | 'range';
/**
 * Coordinates from what the merchant pastes: «24.7136, 46.6753», a Google Maps link with the place pin
 * (`!3d…!4d…`, preferred because `@lat,lng` is only where the map was centred), `@lat,lng`, or `q=`/`query=`/`ll=`/
 * `destination=` parameters. Arabic digits and the Arabic comma are accepted.
 */
export function parseCoords(input: string): { lat: number; lng: number } | { error: CoordError } {
  const s = DIGITS(input.trim());
  if (!s) return { error: 'empty' };
  const pair = (a: string, b: string) => { const lat = Number(a); const lng = Number(b); return okLat(lat) && okLng(lng) ? { lat, lng } : { error: 'range' as const }; };
  const plain = s.match(/^\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/);
  if (plain) return pair(plain[1], plain[2]);
  let url: URL | null = null;
  try { url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { url = null; }
  if (!url || !/\./.test(url.hostname)) return { error: 'notFound' };
  if (/(^|\.)goo\.gl$|^maps\.app\.goo\.gl$/i.test(url.hostname)) return { error: 'short' };
  const full = decodeURIComponent(url.href);
  const pin = full.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pin) return pair(pin[1], pin[2]);
  for (const k of ['q', 'query', 'll', 'destination', 'center', 'daddr']) {
    const v = url.searchParams.get(k);
    const m = v && DIGITS(v).match(/^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
    if (m) return pair(m[1], m[2]);
  }
  const at = full.match(/@(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/);
  if (at) return pair(at[1], at[2]);
  return { error: 'notFound' };
}

/** Great-circle distance in kilometres (haversine, mean Earth radius 6371 km). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Branches with coordinates, nearest first, each with its distance. */
export function byDistance<T extends Pick<Branch, 'lat' | 'lng'>>(list: T[], from: { lat: number; lng: number }): (T & { km: number })[] {
  return list.filter((b) => b.lat !== null && b.lng !== null).map((b) => ({ ...b, km: distanceKm(from, { lat: b.lat!, lng: b.lng! }) })).sort((x, y) => x.km - y.km);
}

/** Google Maps directions to the branch (official Maps URLs, opens the app on phones). */
export const directionsUrl = (b: Pick<Branch, 'lat' | 'lng' | 'name' | 'address' | 'city'>) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(b.lat !== null && b.lng !== null ? `${b.lat},${b.lng}` : [b.name, b.address, b.city].filter(Boolean).join(', '))}`;

const RIYADH_MS = 3 * 3_600_000;
const mins = (hhmm: string) => { const m = hhmm.match(/^(\d{1,2}):(\d{2})$/); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
export const validTime = (t: string) => { const m = t.match(/^(\d{1,2}):(\d{2})$/); return !!m && Number(m[1]) <= 24 && Number(m[2]) < 60 && mins(t) <= 1440; };
/** Riyadh weekday (0 = Sunday) and minute of day. */
export function riyadhNow(now: number): { day: number; min: number } {
  const t = new Date(now + RIYADH_MS);
  return { day: t.getUTCDay(), min: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

export type OpenState = { open: true; closesAt: string } | { open: false; opensAt: { day: number; time: string } | null };
/**
 * Open now in Riyadh time. A shift whose close is earlier than (or equal to) its open runs past midnight, so the
 * previous day's late shift is checked too. When closed, the next opening within a week is returned.
 */
export function openState(week: Week, now: number): OpenState {
  const { day, min } = riyadhNow(now);
  const prev = (day + 6) % 7;
  for (const s of week[day] ?? []) {
    const o = mins(s.open); const c = mins(s.close);
    if (c > o ? min >= o && min < c : min >= o) return { open: true, closesAt: s.close };
  }
  for (const s of week[prev] ?? []) {
    const o = mins(s.open); const c = mins(s.close);
    if (c <= o && min < c) return { open: true, closesAt: s.close };
  }
  for (let i = 0; i < 8; i++) {
    const d = (day + i) % 7;
    const shifts = [...(week[d] ?? [])].sort((a, b) => mins(a.open) - mins(b.open));
    for (const s of shifts) if (i > 0 || mins(s.open) > min) return { open: false, opensAt: { day: d, time: s.open } };
  }
  return { open: false, opensAt: null };
}

export const SA_WEEK = (open = '09:00', close = '22:00', friday: Shift[] = [{ open: '16:00', close: '22:00' }]): Week =>
  [0, 1, 2, 3, 4, 5, 6].map((d) => (d === 5 ? friday.map((x) => ({ ...x })) : [{ open, close }]));

export const validPhone = (p: string) => /^\+?[\d\s-]{7,16}$/.test(DIGITS(p).trim());
export const telHref = (p: string) => `tel:${DIGITS(p).replace(/[^\d+]/g, '')}`;

export type BranchError = 'name' | 'city' | 'coords' | 'phone' | 'hours' | 'taken' | 'loc';
export function branchErrors(b: Branch, all: Branch[], pickupLocs: string[]): BranchError[] {
  const e: BranchError[] = [];
  if (!b.name.trim()) e.push('name');
  else if (all.some((x) => x.id !== b.id && x.name.trim() === b.name.trim())) e.push('taken');
  if (!b.city.trim()) e.push('city');
  if ((b.lat === null) !== (b.lng === null) || (b.lat !== null && (!okLat(b.lat) || !okLng(b.lng!)))) e.push('coords');
  if (b.phone.trim() && !validPhone(b.phone)) e.push('phone');
  if (b.hours.length !== 7 || b.hours.some((d) => d.length > 2 || d.some((s) => !validTime(s.open) || !validTime(s.close) || s.open === s.close))) e.push('hours');
  if (b.loc && !pickupLocs.includes(b.loc)) e.push('loc');
  return e;
}
export const nextBranchId = (all: Branch[]) => `BR-${Math.max(0, ...all.map((b) => Number(b.id.slice(3)) || 0)) + 1}`;

/** Branches shown in the store: active ones, by city then name. */
export const storeBranches = (s: LocatorSettings) => s.branches.filter((b) => b.active).sort((a, b) => a.city.localeCompare(b.city, 'ar') || a.name.localeCompare(b.name, 'ar'));

/**
 * Locations shoppers can really collect from at checkout: an active pickup shipping method points at it, and the
 * location itself is active and allows pickup (otherwise checkout hides the method).
 */
export function checkoutPickupLocs(methods: { on: boolean; cat: string; pickupLoc?: string }[], locations: { id: string; active: boolean; pickup: boolean }[]): Set<string> {
  return new Set(methods.filter((m) => m.on && m.cat === 'pickup' && m.pickupLoc && locations.some((l) => l.id === m.pickupLoc && l.active && l.pickup)).map((m) => m.pickupLoc!));
}
