// «الأخيرة»: pages and records the viewer opened lately, shown in the command palette.
// Pure: the dashboard records the route; the palette resolves each entry against today's data, so a record that no
// longer exists, or a page the current role cannot open, simply drops out (nothing stale or invented is shown).
import { total, type L, type Order } from '../../merchant/domain';
import type { Product } from '../../merchant/catalog';
import type { Customer } from '../../merchant/workspace';
import { canSee, type Role } from '../../merchant/perms';
import { TOOLS, canUseTool, matchTool, pageOf, type Tool } from './tools';

/** Steps of a flow are not places to come back to (a new draft, a print preview). */
const SKIP = /(^|\/)(new|print)(\/|$)/;

/**
 * What to remember for a route: `path?query`, or null for routes that are not worth listing (home, the tool
 * directory, creation flows). Records keep no query; list pages keep their filters, minus transient keys.
 */
export function placeKey(path: string[], query: URLSearchParams): string | null {
  const p = path.filter(Boolean).join('/');
  if (!p || p === 'tools' || SKIP.test(p)) return null;
  if (isRecord(path)) return p;
  const q = new URLSearchParams(query);
  for (const k of ['focus', 'act', 'dlg', 'compose', 'page']) q.delete(k);
  q.sort();
  const s = q.toString();
  return s ? `${p}?${s}` : p;
}

const RECORD_SECTIONS = new Set(['orders', 'products', 'customers']);
function isRecord(path: string[]): boolean {
  return path.length === 2 && RECORD_SECTIONS.has(path[0]) && !['segments', 'import', 'collections', 'returns'].includes(path[1]);
}

export type PlaceKind = 'order' | 'product' | 'customer' | 'page';
export interface Place { key: string; kind: PlaceKind; title: L; sub: L; path: string; query?: Record<string, string> }

export interface PlaceData { orders: Order[]; products: Product[]; customers: Customer[]; role: Role; tools?: Tool[] }

/** Today's title for a remembered place, or null when it cannot be shown any more. */
export function describePlace(key: string, d: PlaceData): Place | null {
  const [p, qs = ''] = key.split('?');
  const path = p.split('/');
  const query = new URLSearchParams(qs);
  const page = pageOf(p);
  if (page && !canSee(d.role, page)) return null;
  const qObj = qs ? Object.fromEntries(query.entries()) : undefined;
  if (isRecord(path)) {
    const id = path[1];
    if (path[0] === 'orders') {
      const o = d.orders.find((x) => x.ref === id);
      if (!o) return null;
      const amount = (total(o) / 100).toLocaleString('en-US');
      return { key, kind: 'order', title: { ar: `الطلب \u2066#${o.ref}\u2069`, en: `Order #${o.ref}` }, sub: { ar: `${o.customer.ar} · ${amount} ر.س`, en: `${o.customer.en} · SAR ${amount}` }, path: p };
    }
    if (path[0] === 'products') {
      const x = d.products.find((y) => y.id === id);
      return x ? { key, kind: 'product', title: x.name, sub: { ar: `منتج · ${x.sku}`, en: `Product · ${x.sku}` }, path: p } : null;
    }
    const c = d.customers.find((y) => y.id === id);
    return c ? { key, kind: 'customer', title: c.name, sub: { ar: `عميل · ${c.city.ar}`, en: `Customer · ${c.city.en}` }, path: p } : null;
  }
  const tools = d.tools ?? TOOLS;
  const exact = matchTool(path, query, tools);
  // A filtered list the registry does not name keeps the section's own name and says it is filtered.
  const tool = exact ?? matchTool(path, new URLSearchParams(), tools);
  if (!tool || !canUseTool(tool, d.role)) return null;
  const filtered = !exact || Object.keys(tool.query ?? {}).length < [...query.keys()].length;
  const sub: L = filtered ? { ar: `${tool.desc.ar} · بتصفية`, en: `${tool.desc.en} · filtered` } : tool.desc;
  return { key, kind: 'page', title: tool.label, sub, path: p, query: qObj };
}

/** Up to `max` places that can still be shown, newest first, without the page being viewed now. */
export function recentPlaces(keys: string[], d: PlaceData, current: string | null, max = 6): Place[] {
  const out: Place[] = [];
  for (const k of keys) {
    if (k === current) continue;
    const pl = describePlace(k, d);
    if (pl) out.push(pl);
    if (out.length >= max) break;
  }
  return out;
}
