// «شاحن»: which device each product fits, read only from what the merchant entered: an option named like
// «الجهاز / Model / Compatible with», a product field with such a label, or option/size values that name a device
// («iPhone 15», «Galaxy S24», «USB-C»). Nothing is guessed from photos or descriptions. Pure functions.
import type { ProductCardProps } from '../contract';

export type Product = ProductCardProps['product'];
type L = { ar: string; en: string };
export interface Device { key: string; label: L; ids: string[] }

/** Labels of options/fields that list the devices a product fits. */
export const COMPAT_LABEL = /compat|fits|device|model|works with|توافق|متوافق|يناسب|يتوافق|الجهاز|جهاز|موديل|الموديل|طراز/i;
/** Values that name a device or a connector. */
export const DEVICE_VALUE = /\b(i\s?phone|i\s?pad|airpods|apple\s?watch|mac\s?book|galaxy|samsung|pixel|huawei|xiaomi|redmi|oppo|honor|oneplus|nokia|usb[\s-]?c|type[\s-]?c|lightning|magsafe)(?![a-z])|آيفون|ايفون|آيباد|ايباد|جالكسي|جالاكسي|جلاكسي|سامسونج|هواوي|شاومي|ريدمي|ايربودز|آيربودز/i;

const DIGITS = /[٠-٩]/g;
/** One key per device however it is typed: lower case, Latin digits, single spaces, «iphone15» = «iPhone 15». */
export function deviceKey(s: string): string {
  return s.replace(DIGITS, (d) => String(d.charCodeAt(0) - 0x0660)).toLowerCase().replace(/[‐-―_]/g, '-')
    .replace(/([a-z])(\d)/g, '$1 $2').replace(/\s+/g, ' ').trim();
}
/** A field value listing several devices: «iPhone 15, Galaxy S24 / Pixel 8» → three. */
export function splitDevices(s: string): string[] {
  return s.split(/\s*(?:[,،;|/]|\s+و\s+|\s+and\s+|\s+&\s+)\s*/i).map((x) => x.trim()).filter((x) => x.length > 1 && x.length <= 40);
}

/** The devices one product fits (unique by key, in the merchant's order). */
export function devicesOf(p: Product): { key: string; label: L }[] {
  const out: { key: string; label: L }[] = [];
  const add = (label: L) => { const key = deviceKey(label.en || label.ar); if (key && !out.some((d) => d.key === key)) out.push({ key, label }); };
  for (const o of p.options ?? []) {
    const named = COMPAT_LABEL.test(o.name.ar) || COMPAT_LABEL.test(o.name.en);
    for (const v of o.values) if (named || DEVICE_VALUE.test(v.label.en) || DEVICE_VALUE.test(v.label.ar)) add(v.label);
  }
  if (!p.options?.length) for (const s of p.sizes) if (DEVICE_VALUE.test(s)) add({ ar: s, en: s });
  for (const a of p.x?.attrs ?? []) {
    if (a.kind === 'file') continue;
    const named = COMPAT_LABEL.test(a.label.ar) || COMPAT_LABEL.test(a.label.en);
    if (!named && !DEVICE_VALUE.test(a.value.en)) continue;
    const en = splitDevices(a.value.en), ar = splitDevices(a.value.ar);
    en.forEach((x, i) => add({ ar: ar.length === en.length ? ar[i] : x, en: x }));
  }
  return out;
}

/** Every device in the catalogue with the products that fit it, most products first. */
export function compatIndex(products: Product[]): Device[] {
  const m = new Map<string, Device>();
  for (const p of products) for (const d of devicesOf(p)) {
    const cur = m.get(d.key) ?? { key: d.key, label: d.label, ids: [] };
    if (!cur.ids.includes(p.id)) cur.ids.push(p.id);
    m.set(d.key, cur);
  }
  return [...m.values()].sort((a, b) => b.ids.length - a.ids.length || a.key.localeCompare(b.key));
}
export const fits = (p: Product, key: string | null | undefined) => !key || devicesOf(p).some((d) => d.key === key);

/** Bundle builder: the picked products that can go straight into the bag, and what they cost together (no discount). */
export function bundleOf(products: Product[], picked: string[], canAdd: (p: Product) => boolean, price: (p: Product) => number): { items: Product[]; total: number } {
  const items = products.filter((p) => picked.includes(p.id) && canAdd(p));
  return { items, total: items.reduce((a, p) => a + price(p), 0) };
}
