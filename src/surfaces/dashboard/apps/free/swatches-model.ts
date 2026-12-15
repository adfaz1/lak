// Linked colour swatches free app: pure rules. The merchant groups separate products (the same abaya listed once per
// colour) and gives each a colour (hex + name) or its own photo. Rules: a group has a name and at least two products,
// a product sits in one group only, colours are valid hex with a name. In the store a group shows only with two or more
// products still on sale; a product removed or unpublished drops out, a sold-out one stays, crossed out.
import type { L } from '../../../merchant/domain';

export interface SwatchMember { pid: string; kind: 'color' | 'image'; hex: string; name: L }
export interface SwatchGroup { id: string; name: string; members: SwatchMember[] }
export interface SwatchSettings {
  groups: SwatchGroup[];
  /** Small dots on product cards in listings too. */
  onCards: boolean;
  /** Text above the swatches on the product page. */
  title: L;
}

export const SWATCHES_DEFAULTS: SwatchSettings = { groups: [], onCards: true, title: { ar: 'الألوان المتوفرة', en: 'Available colours' } };

const toLatin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/** «#AbC», «abc», «#a1b2c3» or with Arabic digits → «#aabbcc»; undefined when not a colour. */
export function parseHex(raw: string): string | undefined {
  const t = toLatin(raw.trim()).replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(t)) return `#${[...t].map((c) => c + c).join('')}`;
  if (/^[0-9a-f]{6}$/.test(t)) return `#${t}`;
  return undefined;
}

/** Common colour words (masculine and feminine forms) → a starting hex and names. The merchant can change both. */
const COLOUR_WORDS: [RegExp, string, L][] = [
  [/(اسود|سوداء|سودا|\bblack\b)/, '#1f1f1f', { ar: 'أسود', en: 'Black' }],
  [/(ابيض|بيضاء|بيضا|\bwhite\b)/, '#f5f5f2', { ar: 'أبيض', en: 'White' }],
  [/(كحلي|كحليه|\bnavy\b)/, '#1f2a44', { ar: 'كحلي', en: 'Navy' }],
  [/(ازرق|زرقاء|زرقا|\bblue\b)/, '#2f5fb3', { ar: 'أزرق', en: 'Blue' }],
  [/(احمر|حمراء|حمرا|\bred\b)/, '#b3261e', { ar: 'أحمر', en: 'Red' }],
  [/(عنابي|عنابيه|\bmaroon\b|\bburgundy\b)/, '#6d1a2a', { ar: 'عنابي', en: 'Maroon' }],
  [/(اخضر|خضراء|خضرا|\bgreen\b)/, '#2e7d4f', { ar: 'أخضر', en: 'Green' }],
  [/(زيتي|زيتيه|\bolive\b)/, '#6b6b2a', { ar: 'زيتي', en: 'Olive' }],
  [/(بني|بنيه|\bbrown\b|\btan\b)/, '#8b5a2b', { ar: 'بني', en: 'Brown' }],
  [/(بيج|\bbeige\b|\bsand\b)/, '#d8c3a5', { ar: 'بيج', en: 'Beige' }],
  [/(رمادي|رماديه|\bgr[ae]y\b)/, '#8a8a8a', { ar: 'رمادي', en: 'Grey' }],
  [/(وردي|ورديه|\bpink\b)/, '#e8a0b4', { ar: 'وردي', en: 'Pink' }],
  [/(ذهبي|ذهبيه|\bgold\b)/, '#c9a227', { ar: 'ذهبي', en: 'Gold' }],
  [/(فضي|فضيه|\bsilver\b)/, '#c0c0c0', { ar: 'فضي', en: 'Silver' }],
  [/(بنفسجي|بنفسجيه|\bpurple\b)/, '#6a3d9a', { ar: 'بنفسجي', en: 'Purple' }],
];
const fold = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ً-ٟـ]/g, '');

/** A colour suggested from a product's name (or its only option colour); undefined when nothing is recognised. */
export function guessColour(texts: string[]): { hex: string; name: L } | undefined {
  for (const t of texts) {
    const f = fold(t);
    for (const [re, hex, name] of COLOUR_WORDS) if (re.test(f)) return { hex, name };
  }
  return undefined;
}

export type SwatchErrorCode = 'name' | 'few' | 'twice' | 'hex' | 'cname';
export interface SwatchError { gid: string; pid?: string; code: SwatchErrorCode }

/** Problems that block saving. Products that no longer exist are warnings (see `staleMembers`), not errors. */
export function swatchProblems(s: SwatchSettings): SwatchError[] {
  const out: SwatchError[] = [];
  const owner = new Map<string, string>();
  for (const g of s.groups) {
    if (!g.name.trim()) out.push({ gid: g.id, code: 'name' });
    if (new Set(g.members.map((m) => m.pid)).size < 2) out.push({ gid: g.id, code: 'few' });
    const inGroup = new Set<string>();
    for (const m of g.members) {
      if (inGroup.has(m.pid) || (owner.has(m.pid) && owner.get(m.pid) !== g.id)) out.push({ gid: g.id, pid: m.pid, code: 'twice' });
      inGroup.add(m.pid);
      if (!owner.has(m.pid)) owner.set(m.pid, g.id);
      if (m.kind === 'color') {
        if (!parseHex(m.hex)) out.push({ gid: g.id, pid: m.pid, code: 'hex' });
        if (!m.name.ar.trim()) out.push({ gid: g.id, pid: m.pid, code: 'cname' });
      }
    }
  }
  return out;
}

/** The group a product already belongs to (other than `except`). */
export const groupOf = (s: Pick<SwatchSettings, 'groups'>, pid: string, except?: string) => s.groups.find((g) => g.id !== except && g.members.some((m) => m.pid === pid));

/** Members whose product was deleted or is no longer on sale online. */
export function staleMembers(g: SwatchGroup, live: Set<string>, exists: Set<string>): { pid: string; why: 'deleted' | 'offline' }[] {
  return g.members.filter((m) => !live.has(m.pid)).map((m) => ({ pid: m.pid, why: exists.has(m.pid) ? 'offline' : 'deleted' }));
}

export interface ShownSwatch extends SwatchMember { current: boolean; soldOut: boolean }
/**
 * What the product page shows for `pid`: its group's members that are still on sale online (merchant order), the
 * current one marked, sold-out ones flagged. Nothing when the product is in no group or fewer than two remain.
 */
export function swatchesFor(s: Pick<SwatchSettings, 'groups'>, pid: string, live: Map<string, { inStock: boolean }>): { group: SwatchGroup; items: ShownSwatch[] } | undefined {
  const group = s.groups.find((g) => g.members.some((m) => m.pid === pid));
  if (!group || !live.has(pid)) return undefined;
  const seen = new Set<string>();
  const items = group.members.filter((m) => live.has(m.pid) && !seen.has(m.pid) && seen.add(m.pid))
    .map((m) => ({ ...m, current: m.pid === pid, soldOut: !live.get(m.pid)!.inStock }));
  return items.length >= 2 ? { group, items } : undefined;
}

/** Move a member one place earlier (-1) or later (+1) in its group. */
export function moveMember(g: SwatchGroup, pid: string, dir: -1 | 1): SwatchGroup {
  const i = g.members.findIndex((m) => m.pid === pid);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= g.members.length) return g;
  const ms = [...g.members];
  [ms[i], ms[j]] = [ms[j], ms[i]];
  return { ...g, members: ms };
}

/** Coverage from the real catalogue: groups that show in the store and products linked. */
export function coverage(s: Pick<SwatchSettings, 'groups'>, live: Map<string, { inStock: boolean }>) {
  let showing = 0, linked = 0, soldOut = 0;
  for (const g of s.groups) {
    const on = g.members.filter((m) => live.has(m.pid));
    if (on.length >= 2) { showing++; linked += on.length; soldOut += on.filter((m) => !live.get(m.pid)!.inStock).length; }
  }
  return { groups: s.groups.length, showing, linked, soldOut };
}
