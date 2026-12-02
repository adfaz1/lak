// Store check-up free app: pure rules. Reads the store's real setup (status, payments, shipping, policies, identity,
// verification, products and stock) and returns every check with whether it passes, how much it matters and where to
// fix it. Failing checks are ranked by impact; the score weighs passed checks by impact.
import type { L } from '../../../merchant/domain';
import type { Product } from '../../../merchant/catalog';
import type { Policy, Provider, StoreDetails, StoreStatus, Zone, DomainSettings } from '../../../merchant/workspace';
import type { VStatus } from '../../../merchant/verification';

export type Area = 'status' | 'payments' | 'shipping' | 'policies' | 'identity' | 'products' | 'verification';
export const AREAS: Area[] = ['status', 'payments', 'shipping', 'policies', 'identity', 'products', 'verification'];
export const AREA_LABEL: Record<Area, L> = {
  status: { ar: 'حالة المتجر', en: 'Store status' },
  payments: { ar: 'الدفع', en: 'Payments' },
  shipping: { ar: 'الشحن', en: 'Shipping' },
  policies: { ar: 'السياسات', en: 'Policies' },
  identity: { ar: 'الهوية والتواصل', en: 'Identity & contact' },
  products: { ar: 'المنتجات', en: 'Products' },
  verification: { ar: 'التوثيق', en: 'Verification' },
};
/** 3 = blocks sales, 2 = loses sales or trust, 1 = polish. */
export type Impact = 1 | 2 | 3;

export interface Check {
  id: string;
  area: Area;
  impact: Impact;
  ok: boolean;
  title: L;
  /** What is wrong (or right), with the real counts. */
  detail: L;
  /** Dashboard path (router path) and query to fix it. */
  fix: { path: string; query?: Record<string, string> };
  /** Items involved (e.g. product ids) for the fix page. */
  items?: string[];
}

export interface HealthInput {
  status: StoreStatus;
  providers: Provider[];
  zones: Zone[];
  policies: Policy[];
  store: StoreDetails;
  domain: DomainSettings;
  logo: string | null;
  verification: VStatus;
  products: Pick<Product, 'id' | 'name' | 'status' | 'type' | 'channels' | 'media' | 'desc' | 'price'>[];
  /** Units available to sell per product id (sum over variants and locations); absent = not stocked (digital etc.). */
  available: Record<string, number | undefined>;
}

const l = (ar: string, en: string): L => ({ ar, en });
const CARD_IDS = ['mada', 'cards', 'applepay', 'stcpay'];

export function checks(x: HealthInput): Check[] {
  const out: Check[] = [];
  const add = (c: Check) => out.push(c);
  const live = x.products.filter((p) => p.status === 'active' && p.channels.online);

  add({ id: 'published', area: 'status', impact: 3, ok: x.status.published && !x.status.maintenance, title: l('المتجر منشور ومفتوح', 'Store is published and open'),
    detail: !x.status.published ? l('المتجر غير منشور؛ لا يراه أحد.', 'The store is unpublished; nobody can see it.') : x.status.maintenance ? l('وضع الصيانة مفعّل.', 'Maintenance mode is on.') : l('يراه العملاء الآن.', 'Shoppers can see it now.'),
    fix: { path: '/dashboard/storefront' } });
  add({ id: 'accepting', area: 'status', impact: 3, ok: x.status.accepting, title: l('يستقبل الطلبات', 'Accepting orders'),
    detail: x.status.accepting ? l('الشراء متاح.', 'Buying is open.') : l('الطلبات موقوفة؛ العملاء يتصفحون فقط.', 'Orders are paused; shoppers can only browse.'), fix: { path: '/dashboard/storefront' } });

  const active = x.providers.filter((p) => p.state === 'active');
  const cards = active.filter((p) => CARD_IDS.includes(p.id));
  add({ id: 'pay-online', area: 'payments', impact: 3, ok: cards.length > 0, title: l('دفع إلكتروني مفعّل', 'Online payment is on'),
    detail: cards.length ? l(`مفعّل: ${cards.map((p) => p.name.ar).join('، ')}`, `On: ${cards.map((p) => p.name.en).join(', ')}`) : l('لا بطاقات ولا محافظ مفعّلة؛ يبقى الدفع اليدوي فقط.', 'No cards or wallets are on; only manual payment is left.'),
    fix: { path: '/dashboard/settings/payments' } });
  const mada = x.providers.find((p) => p.id === 'mada');
  if (mada) add({ id: 'pay-mada', area: 'payments', impact: 2, ok: mada.state === 'active', title: l('مدى مفعّلة', 'Mada is on'),
    detail: mada.state === 'active' ? l('يدفع العملاء ببطاقات مدى.', 'Shoppers can pay with Mada.') : l('أغلب العملاء في السعودية يدفعون بمدى.', 'Most shoppers in Saudi Arabia pay with Mada.'), fix: { path: '/dashboard/settings/payments' } });
  const stuck = x.providers.filter((p) => p.state === 'action_required' || p.state === 'pending');
  add({ id: 'pay-stuck', area: 'payments', impact: 2, ok: stuck.length === 0, title: l('لا طرق دفع معلّقة', 'No payment methods stuck'),
    detail: stuck.length ? l(`تحتاج متابعة: ${stuck.map((p) => p.name.ar).join('، ')}`, `Need follow-up: ${stuck.map((p) => p.name.en).join(', ')}`) : l('كل الطرق المضافة مكتملة.', 'Every added method is complete.'), fix: { path: '/dashboard/settings/payments' } });

  add({ id: 'ship-zones', area: 'shipping', impact: 3, ok: x.zones.length > 0, title: l('مناطق شحن معرّفة', 'Shipping zones set'),
    detail: x.zones.length ? l(`${x.zones.length} مناطق`, `${x.zones.length} zones`) : l('لا مناطق شحن؛ لا يمكن إتمام طلب يحتاج توصيلًا.', 'No zones; orders that need delivery can’t be completed.'), fix: { path: '/dashboard/settings/shipping' } });
  const free = x.zones.filter((z) => z.freeOver !== null);
  add({ id: 'ship-free', area: 'shipping', impact: 1, ok: free.length > 0, title: l('حد للشحن المجاني', 'A free-delivery amount'),
    detail: free.length ? l(`في ${free.length} من ${x.zones.length} مناطق`, `In ${free.length} of ${x.zones.length} zones`) : l('حد الشحن المجاني يرفع متوسط الطلب.', 'A free-delivery amount raises order value.'), fix: { path: '/dashboard/settings/shipping' } });

  const pol = (id: Policy['id'], impact: Impact, ar: string, en: string) => {
    const p = x.policies.find((y) => y.id === id);
    const ok = !!p && p.state === 'published';
    add({ id: `policy-${id}`, area: 'policies', impact, ok, title: l(`سياسة ${ar} منشورة`, `${en} policy published`),
      detail: ok ? l('يقرؤها العملاء في المتجر.', 'Shoppers can read it in the store.') : p?.state === 'draft' ? l('مسودة غير منشورة.', 'A draft, not published.') : l('غير مكتوبة. نظام التجارة الإلكترونية يطلبها.', 'Not written. E-commerce rules require it.'),
      fix: { path: '/dashboard/settings/policies', query: { p: id } } });
  };
  pol('returns', 2, 'الاستبدال والاسترجاع', 'Returns'); pol('shipping', 2, 'الشحن', 'Shipping'); pol('privacy', 2, 'الخصوصية', 'Privacy'); pol('terms', 1, 'الشروط والأحكام', 'Terms');

  add({ id: 'logo', area: 'identity', impact: 1, ok: !!x.logo, title: l('شعار المتجر', 'Store logo'),
    detail: x.logo ? l('مرفوع.', 'Uploaded.') : l('يظهر اسم المتجر مكتوبًا بدل الشعار.', 'The store name shows as text instead of a logo.'), fix: { path: '/dashboard/storefront' } });
  const phoneOk = /\d{4}$/.test(x.store.phone.replace(/\s/g, '')) && !/x/i.test(x.store.phone);
  const contactOk = !!x.store.email.trim() && phoneOk;
  add({ id: 'contact', area: 'identity', impact: 2, ok: contactOk, title: l('بريد وجوال للتواصل', 'Contact email and phone'),
    detail: contactOk ? l('يظهران للعملاء.', 'Shown to shoppers.') : l('رقم الجوال ناقص أو غير مكتمل.', 'The phone number is missing or incomplete.'), fix: { path: '/dashboard/settings/store' } });
  add({ id: 'domain', area: 'identity', impact: 1, ok: x.domain.state === 'verified', title: l('نطاق خاص بالمتجر', 'Own domain'),
    detail: x.domain.state === 'verified' ? l(x.domain.host, x.domain.host) : x.domain.state === 'pending' ? l('بانتظار التحقق من سجلات DNS.', 'Waiting for DNS verification.') : l(`يعمل على ${x.domain.slug}.lak.store`, `Runs on ${x.domain.slug}.lak.store`),
    fix: { path: '/dashboard/settings/domains' } });

  const noImg = live.filter((p) => !p.media.length);
  add({ id: 'img', area: 'products', impact: 2, ok: !noImg.length, title: l('كل المنتجات لها صور', 'Every product has photos'),
    detail: noImg.length ? l(`${noImg.length} من ${live.length} منتجًا بلا صورة`, `${noImg.length} of ${live.length} products without a photo`) : l(`${live.length} منتجًا بصور`, `${live.length} products with photos`),
    fix: { path: '/dashboard/products' }, items: noImg.map((p) => p.id) });
  const noDesc = live.filter((p) => !p.desc.ar.trim() && !p.desc.en.trim());
  add({ id: 'desc', area: 'products', impact: 2, ok: !noDesc.length, title: l('كل المنتجات لها وصف', 'Every product has a description'),
    detail: noDesc.length ? l(`${noDesc.length} منتجًا بلا وصف`, `${noDesc.length} products without a description`) : l('مكتمل.', 'Complete.'), fix: { path: '/dashboard/products' }, items: noDesc.map((p) => p.id) });
  const out0 = live.filter((p) => x.available[p.id] !== undefined && x.available[p.id]! <= 0);
  add({ id: 'stock', area: 'products', impact: 2, ok: !out0.length, title: l('لا منتجات نافدة معروضة', 'No sold-out products on show'),
    detail: out0.length ? l(`${out0.length} منتجًا معروضًا بلا مخزون متاح`, `${out0.length} products on show with no stock available`) : l('كل المعروض متاح.', 'Everything shown is available.'), fix: { path: '/dashboard/inventory' }, items: out0.map((p) => p.id) });
  add({ id: 'catalogue', area: 'products', impact: 3, ok: live.length > 0, title: l('منتجات منشورة', 'Products on sale'),
    detail: live.length ? l(`${live.length} منتجًا معروضًا أونلاين`, `${live.length} products online`) : l('لا منتج معروض في المتجر.', 'No product is on sale online.'), fix: { path: '/dashboard/products' } });

  const v = x.verification;
  add({ id: 'kyc', area: 'verification', impact: v === 'rejected' || v === 'needs_info' ? 3 : 2, ok: v === 'verified', title: l('المتجر موثّق', 'Store verified'),
    detail: v === 'verified' ? l('التحويلات تصل لحسابك.', 'Payouts reach your account.') : v === 'needs_info' ? l('المراجع طلب معلومات إضافية؛ التحويلات محجوزة.', 'The reviewer asked for more; payouts are held.') : v === 'rejected' ? l('رُفض الطلب؛ التحويلات محجوزة.', 'Rejected; payouts are held.') : v === 'not_started' ? l('لم يبدأ التوثيق؛ التحويلات محجوزة.', 'Not started; payouts are held.') : l('قيد المراجعة؛ التحويلات محجوزة حتى الاعتماد.', 'Under review; payouts are held until approved.'),
    fix: { path: '/dashboard/settings/verification' } });
  return out;
}

/** Failing checks, highest impact first, then by area order. */
export const ranked = (cs: Check[]) => cs.filter((c) => !c.ok).sort((a, b) => b.impact - a.impact || AREAS.indexOf(a.area) - AREAS.indexOf(b.area));
/** Passed impact over total impact, 0–100. */
export function healthScore(cs: Check[]): number {
  const all = cs.reduce((s, c) => s + c.impact, 0);
  return all ? Math.round((cs.filter((c) => c.ok).reduce((s, c) => s + c.impact, 0) / all) * 100) : 100;
}

export interface HealthRun { at: string; by: string; score: number; failing: number }
export interface HealthSettings extends Record<string, unknown> { runs: HealthRun[]; hidden: string[] }
export const HEALTH_DEFAULTS: HealthSettings = { runs: [], hidden: [] };
