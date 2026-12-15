// The global «أنشئ» menu and keyboard shortcuts. Pure: the shell renders them and runs the result.
// Every entry is a real tool from the registry (same route, same role rules), so nothing here invents a screen.
// Keys are matched by physical key (KeyboardEvent.code), so they work with an Arabic keyboard layout too.
import type { L } from '../../merchant/domain';
import { can, canSee, type Action, type Page, type Role } from '../../merchant/perms';
import { canUseTool, toolById, type Tool } from './tools';

export interface CreateItem {
  id: string;
  /** Letter pressed after N (physical key). */
  key: string;
  label: L;
  sub: L;
  /** Registry tool that holds the route and the role rule; the first one that exists is used. */
  tools: string[];
  need?: Action;
  /** «page» creates a draft store page first (the same as the button on the pages list), then opens it. */
  run?: 'page';
}

export const CREATE: CreateItem[] = [
  { id: 'order', key: 'O', label: { ar: 'طلب يدوي', en: 'Manual order' }, sub: { ar: 'لعميل بالهاتف أو المتجر، مسودة حتى «إنشاء»', en: 'For a phone or in-store customer; a draft until “Create”' }, tools: ['orders-new'], need: 'order.fulfil' },
  { id: 'product', key: 'P', label: { ar: 'منتج', en: 'Product' }, sub: { ar: 'الاسم والسعر والمتغيرات والصور', en: 'Name, price, variants and images' }, tools: ['product-new'], need: 'product.edit' },
  // A single-customer form is not built yet; until it is, the honest entry is the CSV import with a row preview.
  { id: 'customer', key: 'C', label: { ar: 'عملاء', en: 'Customers' }, sub: { ar: 'استيراد من ملف بمعاينة كل سطر', en: 'Import a file with every row previewed' }, tools: ['customer-new', 'customers-import'], need: 'marketing.manage' },
  { id: 'coupon', key: 'D', label: { ar: 'كوبون خصم', en: 'Discount coupon' }, sub: { ar: 'تعاين أثره قبل الحفظ', en: 'Its effect is previewed before saving' }, tools: ['coupon-new'], need: 'marketing.manage' },
  { id: 'page', key: 'G', label: { ar: 'صفحة في المتجر', en: 'Store page' }, sub: { ar: 'مسودة لا تظهر للعملاء قبل النشر', en: 'A draft customers cannot see until you publish' }, tools: ['store-pages'], run: 'page' },
  { id: 'landing', key: 'L', label: { ar: 'صفحة هبوط', en: 'Landing page' }, sub: { ar: 'صفحة حملة تبدأ مسودة', en: 'A campaign page that starts as a draft' }, tools: ['landing-new'] },
  { id: 'transfer', key: 'T', label: { ar: 'تحويل مخزون', en: 'Stock transfer' }, sub: { ar: 'بين المستودعات، لا تتحرك وحدات قبل الإرسال', en: 'Between warehouses; nothing moves until sent' }, tools: ['transfer-new'], need: 'inventory.transfer' },
  { id: 'segment', key: 'S', label: { ar: 'شريحة عملاء', en: 'Customer segment' }, sub: { ar: 'قواعد بعدد مباشر', en: 'Rules with a live count' }, tools: ['segment-new'], need: 'marketing.manage' },
];

export interface CreateEntry extends CreateItem { tool: Tool }

/** Entries the role may use, each bound to the first registry tool that exists. */
export function createFor(role: Role, items: CreateItem[] = CREATE): CreateEntry[] {
  const out: CreateEntry[] = [];
  for (const i of items) {
    const tool = i.tools.map(toolById).find((t): t is Tool => !!t);
    if (!tool || !canUseTool(tool, role) || (i.need && !can(role, i.need))) continue;
    out.push({ ...i, tool });
  }
  return out;
}

/* ---------- «G then …» go-to shortcuts ---------- */

export interface GoItem { key: string; section: string; page: Page; label: L }
export const GO: GoItem[] = [
  { key: 'H', section: '', page: 'home', label: { ar: 'الرئيسية', en: 'Home' } },
  { key: 'W', section: 'work', page: 'home', label: { ar: 'مركز العمل', en: 'Work centre' } },
  { key: 'O', section: 'orders', page: 'orders', label: { ar: 'الطلبات', en: 'Orders' } },
  { key: 'P', section: 'products', page: 'products', label: { ar: 'المنتجات', en: 'Products' } },
  { key: 'I', section: 'inventory', page: 'inventory', label: { ar: 'المخزون', en: 'Inventory' } },
  { key: 'C', section: 'customers', page: 'customers', label: { ar: 'العملاء', en: 'Customers' } },
  { key: 'M', section: 'marketing', page: 'marketing', label: { ar: 'التسويق والعروض', en: 'Marketing' } },
  { key: 'F', section: 'finance', page: 'finance', label: { ar: 'المالية', en: 'Finance' } },
  { key: 'R', section: 'analytics', page: 'analytics', label: { ar: 'التقارير', en: 'Reports' } },
  { key: 'S', section: 'settings', page: 'settings', label: { ar: 'الإعدادات', en: 'Settings' } },
];
export const goFor = (role: Role, items: GoItem[] = GO) => items.filter((g) => canSee(role, g.page));

/** Shortcut text shown next to a section in the palette (`G O`), or null. */
export function goKeysFor(path: string, role: Role): string | null {
  const g = goFor(role).find((x) => x.section === path);
  return g ? `G ${g.key}` : null;
}

/* ---------- Key handling ---------- */

export type Pending = 'g' | 'n' | null;
export type KeyResult =
  | { kind: 'none' }
  | { kind: 'pending'; pending: 'g' | 'n' }
  | { kind: 'go'; section: string }
  | { kind: 'create'; entry: CreateEntry }
  | { kind: 'search' } | { kind: 'help' } | { kind: 'notifications' } | { kind: 'cancel' };

export interface KeyLike { code: string; key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }

/** Letter of a physical key («KeyO» → «O»), whatever the keyboard layout. */
export const letter = (code: string) => (/^Key[A-Z]$/.test(code) ? code.slice(3) : null);

/**
 * One step of the shortcut state machine. `typing` is true while focus is in a field: nothing fires then except
 * Ctrl/Cmd+K. Modifier chords other than Ctrl/Cmd+K are left to the browser.
 */
export function resolveKey(pending: Pending, e: KeyLike, ctx: { role: Role; typing: boolean; dialogOpen: boolean }): KeyResult {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && letter(e.code) === 'K') return { kind: 'search' };
  if (ctx.typing || ctx.dialogOpen || e.ctrlKey || e.metaKey || e.altKey) return { kind: 'none' };
  if (e.key === 'Escape') return pending ? { kind: 'cancel' } : { kind: 'none' };
  const l = letter(e.code);
  if (pending === 'g') {
    if (l === 'N') return { kind: 'notifications' };
    const g = l ? goFor(ctx.role).find((x) => x.key === l) : undefined;
    return g ? { kind: 'go', section: g.section } : { kind: 'cancel' };
  }
  if (pending === 'n') {
    const c = l ? createFor(ctx.role).find((x) => x.key === l) : undefined;
    return c ? { kind: 'create', entry: c } : { kind: 'cancel' };
  }
  if (e.key === '?' || e.key === '؟' || (e.code === 'Slash' && e.shiftKey)) return { kind: 'help' };
  if (e.key === '/' || (e.code === 'Slash' && !e.shiftKey)) return { kind: 'search' };
  if (l === 'G' && !e.shiftKey) return { kind: 'pending', pending: 'g' };
  if (l === 'N' && !e.shiftKey) return createFor(ctx.role).length ? { kind: 'pending', pending: 'n' } : { kind: 'none' };
  return { kind: 'none' };
}

/** A second key must follow within this time, or the sequence is dropped. */
export const SEQUENCE_MS = 1500;
