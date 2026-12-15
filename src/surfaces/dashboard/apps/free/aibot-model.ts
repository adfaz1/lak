// Auto-reply assistant (free app «aibot»): pure rules. No language model runs in this preview, so the assistant is a
// deterministic intent engine over the store's real data: it normalises Arabic (Saudi dialect included) and English,
// detects what the shopper asks, and answers from the order book, shipping settings, published policies, payment
// providers, the catalogue, the «hours» app and the «faq» app. An order's status is revealed only after the shopper
// proves the order is theirs with the last four digits of the mobile on it. Anything it cannot answer goes to a person.
import type { L } from '../../../merchant/domain';
import type { Zone } from '../../../merchant/workspace';
import type { Order, PayMethod, Product } from '../../../storefront/domain';
import type { FaqItem } from './faq-model';
import type { HoursSettings } from './hours-model';

/* ---------- Normalisation ---------- */

const DIACRITICS = /[ً-ٰٟۖ-ۭـ]/g;
/** Latin digits for Arabic-Indic (٠-٩) and Persian (۰-۹) digits. */
export const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
/**
 * Text as the engine compares it: lower case, no diacritics or tatweel, one alef (أ إ آ ٱ → ا), ى → ي, ة → ه,
 * ؤ → و, ئ → ي, Latin digits, punctuation as spaces, single spaces.
 */
export function normalise(s: string): string {
  return latinDigits(s).toLowerCase()
    .replace(DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}#]+/gu, ' ')
    .replace(/\s+/g, ' ').trim();
}
const hasArabic = (s: string) => /[؀-ۿ]/.test(s);
/** Reply language: Arabic letters → Arabic, Latin letters → English, else the fallback. */
export function langOf(s: string, fallback: 'ar' | 'en'): 'ar' | 'en' {
  if (hasArabic(s)) return 'ar';
  return /[a-z]/i.test(s) ? 'en' : fallback;
}
/** Whole numbers in the text (Arabic digits accepted), in order. "#10484" → "10484". */
export const numbersIn = (s: string) => [...latinDigits(s).matchAll(/\d+/g)].map((m) => m[0]);

/* ---------- Intents ---------- */

export type BotIntent = 'order' | 'shipping' | 'returns' | 'payment' | 'product' | 'hours' | 'faq' | 'greeting' | 'human' | 'unknown';
/** Names shown to the merchant. */
export const INTENT_NAME: Record<BotIntent, L> = {
  order: { ar: 'حالة الطلب', en: 'Order status' }, shipping: { ar: 'الشحن والتوصيل', en: 'Delivery' }, returns: { ar: 'الإرجاع والاستبدال', en: 'Returns & exchanges' },
  payment: { ar: 'طرق الدفع', en: 'Payment methods' }, product: { ar: 'توفر المنتج وسعره', en: 'Product availability & price' }, hours: { ar: 'أوقات العمل', en: 'Working hours' },
  faq: { ar: 'الأسئلة الشائعة', en: 'FAQ' }, greeting: { ar: 'الترحيب', en: 'Greeting' }, human: { ar: 'طلب موظف', en: 'Asked for a person' }, unknown: { ar: 'غير مفهوم', en: 'Not understood' },
};
/** Intents the merchant can switch on and off (handing over to a person is always available). */
export const SWITCHABLE: BotIntent[] = ['order', 'shipping', 'returns', 'payment', 'product', 'hours', 'faq', 'greeting'];

const K = (...w: string[]) => w.map(normalise);
const KW: Record<Exclude<BotIntent, 'faq' | 'unknown'> | 'thanks' | 'special', string[]> = {
  human: K('موظف', 'انسان', 'بشري', 'خدمة العملاء', 'اكلم احد', 'ابي اكلم', 'ابغى اكلم', 'ابغا اكلم', 'كلمني احد', 'تواصل معي', 'مسؤول', 'agent', 'human', 'person', 'representative', 'customer service', 'talk to someone', 'real person', 'staff'),
  order: K('طلبي', 'طلبيتي', 'طلبيه', 'رقم الطلب', 'طلب رقم', 'وين الطلب', 'حالة الطلب', 'تتبع', 'شحنتي', 'شحنتنا', 'اغراضي', 'my order', 'order status', 'where is my', 'track', 'tracking', 'parcel', 'my package', 'order number'),
  returns: K('ارجاع', 'ارجع', 'استرجاع', 'استرداد', 'ترجيع', 'رجع المنتج', 'استبدال', 'تبديل', 'ابدل', 'return', 'refund', 'exchange', 'send back'),
  payment: K('الدفع', 'ادفع', 'دفع', 'مدى', 'ابل باي', 'فيزا', 'بطاقه', 'تقسيط', 'اقساط', 'عند الاستلام', 'كاش', 'تحويل بنكي', 'payment', 'pay', 'cash on delivery', 'installments', 'credit card', 'visa', 'mada', 'apple pay', 'bank transfer', 'cod'),
  shipping: K('شحن', 'الشحن', 'توصيل', 'التوصيل', 'توصلون', 'يوصل', 'توصل', 'كم يوم', 'مده التوصيل', 'رسوم', 'shipping', 'delivery', 'deliver', 'ship to', 'how long'),
  hours: K('دوام', 'الدوام', 'ساعات العمل', 'اوقات العمل', 'تفتحون', 'تقفلون', 'مفتوحين', 'متى تفتح', 'فاتحين', 'hours', 'opening', 'open today', 'closed today', 'working hours', 'when do you open'),
  product: K('متوفر', 'متوفره', 'موجود', 'موجوده', 'عندكم', 'سعر', 'بكم', 'كم سعر', 'كم حق', 'available', 'in stock', 'price', 'how much', 'do you have', 'cost'),
  greeting: K('السلام عليكم', 'السلام', 'سلام', 'مرحبا', 'هلا', 'اهلا', 'صباح الخير', 'مساء الخير', 'هاي', 'hi', 'hello', 'hey', 'good morning', 'good evening', 'salam'),
  /** A specific time or appointment: a request for a person, not a question about delivery options. */
  special: K('الساعه', 'العصر', 'الظهر', 'الصبح', 'الصباح', 'المغرب', 'العشاء', 'بالليل', 'موعد', 'pm', 'am', 'oclock', 'specific time', 'appointment'),
  thanks: K('شكرا', 'مشكور', 'مشكورين', 'يعطيك العافيه', 'تسلم', 'thanks', 'thank you', 'thx'),
};
/** A keyword is in the text: Arabic stems anywhere in a word (clitics: «وطلبي», «بالتوصيل»), English as whole words. */
function has(t: string, kw: string): boolean {
  if (hasArabic(kw)) return t.includes(kw);
  return new RegExp(`(^|\\s)${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(t);
}
const hits = (t: string, list: string[]) => list.filter((k) => has(t, k)).length;

const STOP = new Set(K('في', 'من', 'على', 'عن', 'الى', 'هل', 'ما', 'ماذا', 'كيف', 'متى', 'وين', 'اين', 'هو', 'هي', 'لو', 'او', 'و', 'يا', 'عندكم', 'ابي', 'ابغى', 'ابغا', 'ودي', 'كم', 'فيه', 'لي', 'انا', 'the', 'a', 'an', 'is', 'are', 'do', 'you', 'have', 'of', 'for', 'to', 'in', 'on', 'can', 'i', 'my', 'what', 'how', 'when', 'where', 'your', 'it', 'me', 'any'));
/** Content words, with the Arabic article «ال» and leading «و/ب/ف/ل» joined to it dropped. */
export function words(s: string): string[] {
  return normalise(s).split(' ').map((w) => w.replace(/^(وال|بال|فال|لل|ال)(?=\S{2,})/, '')).filter((w) => w.length >= 2 && !STOP.has(w) && !/^\d+$/.test(w));
}
const close = (a: string, b: string) => a === b || (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a)));

/** Products whose name shares words with the text, best first (at most 3). */
export function matchProducts(text: string, products: Pick<Product, 'id' | 'name'>[]): { id: string; score: number }[] {
  const q = words(text);
  if (!q.length) return [];
  const out: { id: string; score: number; n: number }[] = [];
  for (const p of products) {
    const name = [...new Set([...words(p.name.ar), ...words(p.name.en)])];
    const n = q.filter((w) => name.some((x) => close(w, x))).length;
    if (n) out.push({ id: p.id, n, score: n / Math.max(1, Math.min(words(p.name.ar).length || 9, words(p.name.en).length || 9)) });
  }
  const best = Math.max(0, ...out.map((x) => x.n));
  return out.filter((x) => x.n === best).sort((a, b) => b.score - a.score).slice(0, 3).map(({ id, score }) => ({ id, score }));
}

/** The FAQ entry that best covers the text: share of the question's words found in the text. */
export function matchFaq(text: string, items: Pick<FaqItem, 'id' | 'q'>[]): { id: string; score: number } | null {
  const q = words(text);
  if (!q.length) return null;
  let best: { id: string; score: number } | null = null;
  for (const it of items) {
    for (const side of [it.q.ar, it.q.en]) {
      const w = words(side);
      if (!w.length) continue;
      const covered = w.filter((x) => q.some((y) => close(x, y))).length / w.length;
      const used = q.filter((y) => w.some((x) => close(x, y))).length / q.length;
      const score = Math.min(covered, 1) * 0.6 + used * 0.4;
      if (!best || score > best.score) best = { id: it.id, score };
    }
  }
  return best && best.score >= 0.45 ? best : null;
}

/** What the text asks, before any conversation state. FAQ entries the merchant wrote win over generic topics. */
export function detectIntent(text: string, data: Pick<BotData, 'products' | 'faq'>): BotIntent | 'thanks' {
  const t = normalise(text);
  if (!t) return 'unknown';
  if (hits(t, KW.human)) return 'human';
  const nums = numbersIn(text);
  const refLike = nums.some((n) => n.length >= 3);
  if (hits(t, KW.order) || (refLike && /(^|\s)(order|#)|طلب/.test(t)) || (nums.some((n) => n.length >= 4) && t.replace(/[#\d\s]/g, '').length <= 4)) return 'order';
  const faq = matchFaq(text, data.faq);
  if (faq && faq.score >= 0.7) return 'faq';
  const scored: [BotIntent, number][] = (['returns', 'payment', 'shipping', 'hours'] as const).map((i) => [i, hits(t, KW[i])]);
  const top = scored.sort((a, b) => b[1] - a[1])[0];
  // «Can it come after 4 pm?» is a request only a person can promise.
  if (top[1] > 0) return top[0] === 'shipping' && hits(t, KW.special) ? 'unknown' : top[0];
  const prods = matchProducts(text, data.products);
  if (hits(t, KW.product) || (prods.length && prods[0].score >= 0.5)) return 'product';
  if (faq) return 'faq';
  if (hits(t, KW.thanks)) return 'thanks';
  if (hits(t, KW.greeting)) return 'greeting';
  return 'unknown';
}

/* ---------- Settings ---------- */

export interface BotSettings extends Record<string, unknown> {
  intents: Record<string, boolean>;
  /** «friendly» answers in a warm Saudi tone; «formal» in standard Arabic. English is the same either way. */
  tone: 'friendly' | 'formal';
  greeting: L;
  /** Shown when the conversation goes to a person during office hours, and outside them. */
  handover: L;
  handoverAway: L;
  /** «always»: the assistant answers first at any time. «offHours»: only while the live-chat hours are closed. */
  mode: 'always' | 'offHours';
  /** Unanswered questions in a row before handing over. */
  unknownTries: 1 | 2;
  /** Suggest a reply on WhatsApp cases in the inbox. */
  inboxSuggest: boolean;
}
export const BOT_DEFAULTS: BotSettings = {
  intents: Object.fromEntries(SWITCHABLE.map((i) => [i, true])),
  tone: 'friendly',
  greeting: { ar: 'هلا والله! أنا المساعد الآلي لـ{store}. اسألني عن طلبك أو الشحن أو الإرجاع أو أي منتج.', en: 'Hi! I am {store}’s automatic assistant. Ask me about your order, delivery, returns or any product.' },
  handover: { ar: 'حوّلت محادثتك لفريق خدمة العملاء، وبيرد عليك موظف هنا قريب.', en: 'I have passed your chat to our customer-service team; a person will reply here shortly.' },
  handoverAway: { ar: 'فريقنا خارج الدوام الحين. تركنا رسالتك لهم ويردون عليك أول ما يرجعون.', en: 'Our team is away right now. Your message is with them and they will reply as soon as they are back.' },
  mode: 'always',
  unknownTries: 2,
  inboxSuggest: true,
};
/** The starting greeting for each tone; switching tone swaps an unedited greeting. */
export const GREETINGS: Record<BotSettings['tone'], L> = {
  friendly: BOT_DEFAULTS.greeting,
  formal: { ar: 'مرحبًا بك. أنا المساعد الآلي لـ{store}، ويمكنني إفادتك عن طلبك أو الشحن أو الإرجاع أو أي منتج.', en: BOT_DEFAULTS.greeting.en },
};
export const intentOn = (s: BotSettings, i: BotIntent) => i === 'human' || i === 'unknown' || s.intents[i] !== false;

export type BotError = 'none' | 'greeting' | 'handover' | 'handoverAway' | 'long' | 'vars';
export const BOT_TEXT_MAX = 240;
export function botProblems(s: BotSettings): BotError[] {
  const out: BotError[] = [];
  if (!SWITCHABLE.some((i) => s.intents[i] !== false)) out.push('none');
  const both = (x: L) => !!x.ar.trim() && !!x.en.trim();
  if (!both(s.greeting)) out.push('greeting');
  if (!both(s.handover)) out.push('handover');
  if (!both(s.handoverAway)) out.push('handoverAway');
  const texts = [s.greeting, s.handover, s.handoverAway].flatMap((x) => [x.ar, x.en]);
  if (texts.some((x) => x.length > BOT_TEXT_MAX)) out.push('long');
  if (texts.some((x) => [...x.matchAll(/\{([^{}]*)\}/g)].some((m) => m[1] !== 'store'))) out.push('vars');
  return out;
}
/** Does the assistant answer now? Always, or only while the live-chat hours are closed. */
export const botAnswersNow = (s: Pick<BotSettings, 'mode'>, officeOpen: boolean) => s.mode === 'always' || !officeOpen;

/* ---------- Data the answers come from ---------- */

export interface ShipMethodInfo { name: L; price: number | null; eta: [number, number] | null; freeOver: number | null }
export interface BotData {
  store: L;
  orders: Pick<Order, 'ref' | 'contact' | 'ful' | 'shipment' | 'trackingNo' | 'eta' | 'deliveredAt' | 'cancelled' | 'pay' | 'shipName' | 'returns'>[];
  products: Pick<Product, 'id' | 'name' | 'variants' | 'compareAt'>[];
  methods: PayMethod[];
  bnplNames: L[];
  codMax: number;
  zones: Zone[];
  shipMethods: ShipMethodInfo[];
  shipPolicy: L | null;
  returnsPolicy: L | null;
  returnDays: number;
  /** The «hours» app's settings when it is on. */
  hours: HoursSettings | null;
  /** Live-chat hours (customer-service hours) when that app is on. */
  chat: { days: number[]; from: string; to: string } | null;
  /** The «faq» app's published entries when it is on. */
  faq: Pick<FaqItem, 'id' | 'q' | 'a'>[];
}

/* ---------- Formatting ---------- */

export function money(h: number, lang: 'ar' | 'en'): string {
  const v = (h / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  return lang === 'ar' ? `${v} ر.س` : `SAR ${v}`;
}
export const dayDate = (ms: number, lang: 'ar' | 'en') =>
  new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { timeZone: 'Asia/Riyadh', weekday: 'long', day: 'numeric', month: 'long' }).format(ms);
const list = (xs: string[], lang: 'ar' | 'en') => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(lang === 'ar' ? '، ' : ', ')}${lang === 'ar' ? ' و' : ' and '}${xs.at(-1)}`;
const days = (r: [number, number], lang: 'ar' | 'en') => {
  const [a, b] = r;
  if (b === 0) return lang === 'ar' ? 'في نفس اليوم' : 'same day';
  const span = a === b ? `${a}` : `${a}–${b}`;
  return lang === 'ar' ? (b === 1 ? 'يوم عمل' : `${span} أيام عمل`) : `${span} working day${b === 1 ? '' : 's'}`;
};

/* ---------- Orders ---------- */

/** The last four digits of a mobile, or null. */
export const last4 = (phone: string | undefined) => { const d = latinDigits(phone ?? '').replace(/\D/g, ''); return d.length >= 4 ? d.slice(-4) : null; };
const sameMobile = (a: string | undefined, b: string | undefined) => { const x = latinDigits(a ?? '').replace(/\D/g, '').slice(-9), y = latinDigits(b ?? '').replace(/\D/g, '').slice(-9); return x.length === 9 && x === y; };
export const cleanRef = (s: string) => latinDigits(s).trim().replace(/^#/, '').toUpperCase();

/**
 * Is this order the shopper's? Only when the order exists, has a mobile, and its last four digits match. A missing
 * order and a wrong number get the same answer, so the assistant never confirms that an order number exists.
 */
export function verifyOrder(orders: BotData['orders'], ref: string, four: string): BotData['orders'][number] | null {
  const o = orders.find((x) => x.ref.toUpperCase() === cleanRef(ref));
  const l = last4(o?.contact.phone);
  return o && l && l === latinDigits(four).replace(/\D/g, '') ? o : null;
}

/** What the shopper may read about their order once verified: status, tracking and the delivery estimate. */
export function orderStatusText(o: BotData['orders'][number], lang: 'ar' | 'en', now: number): string {
  const ar = lang === 'ar';
  const head = ar ? `طلبك رقم ${o.ref}: ` : `Order ${o.ref}: `;
  const track = o.trackingNo ? (ar ? ` رقم التتبع ${o.trackingNo}.` : ` Tracking number ${o.trackingNo}.`) : '';
  const eta = o.eta && o.eta.to >= now - 86_400_000 ? (ar ? ` التوصيل المتوقع بين ${dayDate(o.eta.from, lang)} و${dayDate(o.eta.to, lang)}.` : ` Expected between ${dayDate(o.eta.from, lang)} and ${dayDate(o.eta.to, lang)}.`) : '';
  if (o.cancelled) return head + (ar ? 'أُلغي الطلب.' : 'it was cancelled.') + (ar ? ' لو عندك سؤال عن المبلغ أحوّلك لموظف.' : ' Ask for a person if you have a question about the payment.');
  if (o.returns.some((r) => r.state !== 'closed')) return head + (ar ? 'عليه طلب إرجاع قيد المعالجة.' : 'a return request on it is being handled.');
  switch (o.shipment) {
    case 'delivered': return head + (ar ? `تم التسليم${o.deliveredAt ? ` ${dayDate(o.deliveredAt, lang)}` : ''}.` : `delivered${o.deliveredAt ? ` on ${dayDate(o.deliveredAt, lang)}` : ''}.`);
    case 'out_for_delivery': return head + (ar ? 'مع المندوب وفي طريقه لك اليوم.' : 'out for delivery today.') + track;
    case 'in_transit': return head + (ar ? 'في الطريق مع شركة الشحن.' : 'on its way with the carrier.') + track + eta;
    case 'label': return head + (ar ? 'جاهز وبانتظار استلام شركة الشحن.' : 'packed and waiting for the carrier to collect it.') + track + eta;
    default: break;
  }
  if (o.pay.state === 'awaiting' || o.pay.state === 'declined' || o.pay.state === 'transfer_due' || o.pay.state === 'verifying') return head + (ar ? 'بانتظار إتمام الدفع قبل التجهيز.' : 'waiting for payment before we prepare it.');
  if (o.ful === 'preparing' || o.ful === 'packed') return head + (ar ? 'قيد التجهيز.' : 'being prepared.') + eta;
  return head + (ar ? 'استلمناه وبيبدأ تجهيزه قريب.' : 'received; we will start preparing it soon.') + eta;
}

/* ---------- Topic answers ---------- */

export function shippingText(d: BotData, text: string, lang: 'ar' | 'en'): string {
  const ar = lang === 'ar';
  const said = words(text);
  const zone = d.zones.find((z) => [...z.cities.ar.split(/[,،]/), ...z.cities.en.split(/[,،]/)].some((c) => { const w = words(c); return w.length > 0 && w.every((x) => said.some((y) => y === x || (x.length >= 4 && y.startsWith(x)))); }));
  const parts: string[] = [];
  if (zone) {
    const fee = zone.rateType === 'flat' ? money(zone.rate, lang) : (ar ? `${money(zone.rate, lang)} لأول كيلو` : `${money(zone.rate, lang)} for the first kg`);
    parts.push(ar ? `التوصيل إلى ${zone.name.ar}: ${fee}${zone.freeOver !== null ? `، ومجاني للطلبات من ${money(zone.freeOver, lang)}` : ''}.` : `Delivery to ${zone.name.en}: ${fee}${zone.freeOver !== null ? `, free on orders from ${money(zone.freeOver, lang)}` : ''}.`);
  }
  const ms = d.shipMethods.map((m) => {
    const bits = [m.price === null ? (ar ? 'حسب المنطقة' : 'by region') : m.price === 0 ? (ar ? 'مجاني' : 'free') : money(m.price, lang)];
    if (m.eta) bits.push(days(m.eta, lang));
    if (m.freeOver !== null) bits.push(ar ? `مجاني من ${money(m.freeOver, lang)}` : `free from ${money(m.freeOver, lang)}`);
    return `${m.name[lang]} (${bits.join(ar ? '، ' : ', ')})`;
  });
  if (ms.length) parts.push(ar ? `طرق التوصيل: ${list(ms, lang)}.` : `Delivery options: ${list(ms, lang)}.`);
  if (!zone) {
    const free = d.zones.filter((z) => z.freeOver !== null);
    if (free.length) parts.push(ar ? `الشحن مجاني في ${list(free.map((z) => `${z.name.ar} من ${money(z.freeOver!, lang)}`), lang)}.` : `Free delivery in ${list(free.map((z) => `${z.name.en} from ${money(z.freeOver!, lang)}`), lang)}.`);
  }
  if (d.shipPolicy) parts.push(d.shipPolicy[lang]);
  return parts.join(' ');
}

export function returnsText(d: BotData, lang: 'ar' | 'en'): string | null {
  if (!d.returnsPolicy) return null;
  const ar = lang === 'ar';
  return `${d.returnsPolicy[lang]} ${ar ? `تقدر تطلب الإرجاع من صفحة طلبك خلال ${d.returnDays} يومًا من الاستلام.` : `You can request a return from your order page within ${d.returnDays} days of delivery.`}`;
}

const PAY_NAME: Record<PayMethod, L> = {
  card: { ar: 'بطاقات مدى والبطاقات الائتمانية', en: 'mada and credit cards' },
  applepay: { ar: 'Apple Pay', en: 'Apple Pay' },
  bnpl: { ar: 'التقسيط', en: 'instalments' },
  cod: { ar: 'الدفع عند الاستلام', en: 'cash on delivery' },
  bank: { ar: 'التحويل البنكي', en: 'bank transfer' },
};
export function paymentText(d: BotData, lang: 'ar' | 'en'): string | null {
  if (!d.methods.length) return null;
  const ar = lang === 'ar';
  const names = d.methods.map((m) => {
    if (m === 'bnpl' && d.bnplNames.length) return `${PAY_NAME.bnpl[lang]} (${d.bnplNames.map((n) => n[lang]).join(ar ? '، ' : ', ')})`;
    if (m === 'cod') return `${PAY_NAME.cod[lang]} (${ar ? `حتى ${money(d.codMax, lang)}` : `up to ${money(d.codMax, lang)}`})`;
    return PAY_NAME[m][lang];
  });
  return ar ? `تقدر تدفع بـ${list(names, lang)}.` : `You can pay by ${list(names, lang)}.`;
}

export function productText(d: BotData, text: string, lang: 'ar' | 'en'): string | null {
  const ar = lang === 'ar';
  const found = matchProducts(text, d.products).map((m) => d.products.find((p) => p.id === m.id)!).filter(Boolean);
  if (!found.length) return null;
  return found.map((p) => {
    const live = p.variants.filter((v) => v.stock > 0);
    const prices = (live.length ? live : p.variants).map((v) => v.price);
    const lo = Math.min(...prices), hi = Math.max(...prices);
    const price = lo === hi ? money(lo, lang) : (ar ? `من ${money(lo, lang)} إلى ${money(hi, lang)}` : `${money(lo, lang)}–${money(hi, lang)}`);
    if (!live.length) return ar ? `${p.name.ar}: نفدت الكمية حاليًا (السعر ${price}).` : `${p.name.en}: currently sold out (price ${price}).`;
    const sizes = [...new Set(live.map((v) => v.size).filter(Boolean))] as string[];
    const sz = sizes.length && sizes.length < new Set(p.variants.map((v) => v.size).filter(Boolean)).size ? (ar ? ` المقاسات المتوفرة: ${sizes.join('، ')}.` : ` Sizes in stock: ${sizes.join(', ')}.`) : '';
    return ar ? `${p.name.ar}: متوفر بسعر ${price}.${sz}` : `${p.name.en}: in stock at ${price}.${sz}`;
  }).join('\n');
}

const DAY_L: L[] = [
  { ar: 'الأحد', en: 'Sunday' }, { ar: 'الاثنين', en: 'Monday' }, { ar: 'الثلاثاء', en: 'Tuesday' }, { ar: 'الأربعاء', en: 'Wednesday' },
  { ar: 'الخميس', en: 'Thursday' }, { ar: 'الجمعة', en: 'Friday' }, { ar: 'السبت', en: 'Saturday' },
];
export function hoursText(d: BotData, lang: 'ar' | 'en', now: number): string | null {
  const ar = lang === 'ar';
  if (d.hours) {
    const today = new Date(now + 3 * 3_600_000).getUTCDay();
    const day = new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);
    const hol = d.hours.holidays.find((h) => h.from <= day && day <= h.to);
    const w = d.hours.week[today];
    const open = d.hours.week.map((x, i) => (x.open ? `${DAY_L[i][lang]} ${x.from}–${x.to}` : null)).filter(Boolean) as string[];
    const head = hol ? `${hol.message[lang] || hol.message[ar ? 'en' : 'ar']} ` : w?.open ? (ar ? `اليوم نعمل من ${w.from} إلى ${w.to} بتوقيت الرياض. ` : `Today we work ${w.from}–${w.to} Riyadh time. `) : (ar ? 'اليوم إجازة. ' : 'We are closed today. ');
    return head + (ar ? `أوقاتنا: ${open.join('، ')}.` : `Our hours: ${open.join(', ')}.`);
  }
  if (d.chat) {
    const ds = d.chat.days.map((i) => DAY_L[i][lang]);
    return ar ? `فريق خدمة العملاء متاح ${ds.join('، ')} من ${d.chat.from} إلى ${d.chat.to} بتوقيت الرياض. والطلب من المتجر متاح طول الوقت.` : `Customer service is available ${ds.join(', ')}, ${d.chat.from}–${d.chat.to} Riyadh time. You can order from the store at any time.`;
  }
  return null;
}

/* ---------- The conversation ---------- */

export interface BotState {
  /** What the assistant is waiting for: an order number, or the last four digits of the mobile for `ref`. */
  await?: 'ref' | 'last4';
  ref?: string;
  /** Wrong verification attempts for `ref`. */
  tries: number;
  /** Unanswered questions in a row. */
  unknowns: number;
}
export const BOT_START: BotState = { tries: 0, unknowns: 0 };
/** answer = resolved from data · ask = needs more from the shopper · refuse = verification failed · chat = small talk. */
export type Outcome = 'answer' | 'ask' | 'refuse' | 'handover' | 'chat';
export interface BotReply { text: string; intent: BotIntent; outcome: Outcome; state: BotState; lang: 'ar' | 'en'; orderRef?: string }
export const MAX_TRIES = 3;

export interface BotCtx {
  now: number;
  /** Live-chat hours open (a person is around). */
  officeOpen: boolean;
  /** Fallback language when the text has no letters (e.g. just digits). */
  lang: 'ar' | 'en';
  /** A mobile the channel already proves (a WhatsApp sender): an order on this mobile needs no extra check. */
  knownPhone?: string;
}

const fill = (s: string, d: BotData, lang: 'ar' | 'en') => s.replace(/\{store\}/g, d.store[lang]);
function topics(s: BotSettings, lang: 'ar' | 'en'): string {
  const names: Partial<Record<BotIntent, L>> = { order: { ar: 'حالة طلبك', en: 'your order status' }, shipping: { ar: 'الشحن', en: 'delivery' }, returns: { ar: 'الإرجاع والاستبدال', en: 'returns and exchanges' }, payment: { ar: 'طرق الدفع', en: 'payment methods' }, product: { ar: 'توفر المنتجات وأسعارها', en: 'product availability and prices' }, hours: { ar: 'أوقات العمل', en: 'working hours' } };
  return list(SWITCHABLE.filter((i) => s.intents[i] !== false && names[i]).map((i) => names[i]![lang]), lang);
}

/**
 * One shopper message in, one reply out. Pure: the caller keeps `state` between messages and records the turn.
 * Order status is only ever revealed by a successful `verifyOrder` (or a mobile the channel already proves).
 */
export function respond(input: string, state: BotState, data: BotData, s: BotSettings, ctx: BotCtx): BotReply {
  const lang = langOf(input, ctx.lang);
  const ar = lang === 'ar';
  const warm = s.tone === 'friendly';
  const ok = ar ? (warm ? 'أبشر! ' : 'بكل سرور. ') : (warm ? 'Sure! ' : 'Certainly. ');
  const out = (text: string, intent: BotIntent, outcome: Outcome, next: Partial<BotState> = {}, orderRef?: string): BotReply =>
    ({ text, intent, outcome, lang, orderRef, state: { ...BOT_START, ...next, unknowns: outcome === 'ask' && intent === 'unknown' ? next.unknowns ?? 0 : 0 } });
  const handover = (intent: BotIntent, pre = '') => out(`${pre}${(ctx.officeOpen ? s.handover : s.handoverAway)[lang]}`, intent, 'handover');

  const nums = numbersIn(input);
  let intent = detectIntent(input, data);

  // Waiting for the last four digits: a 4-digit number is the answer; anything else that is a question moves on.
  if (state.await === 'last4' && state.ref) {
    const four = nums.find((n) => n.length === 4);
    if (four) return verifyTurn(state.ref, four);
    if (nums.length) return out(ar ? 'اكتب آخر ٤ أرقام فقط من رقم جوالك المسجّل في الطلب.' : 'Type only the last 4 digits of the mobile on the order.', 'order', 'ask', { await: 'last4', ref: state.ref, tries: state.tries });
    if (intent === 'unknown' || intent === 'order') return out(ar ? `للتحقق أنك صاحب الطلب ${state.ref}، اكتب آخر ٤ أرقام من جوالك المسجّل فيه.` : `To check order ${state.ref} is yours, type the last 4 digits of the mobile on it.`, 'order', 'ask', { await: 'last4', ref: state.ref, tries: state.tries });
  }
  if (state.await === 'ref' && nums.some((n) => n.length >= 3)) intent = 'order';

  if (intent === 'thanks') return out(ar ? (warm ? 'العفو! بالخدمة دايمًا.' : 'عفوًا، يسعدنا خدمتك.') : 'You are welcome!', 'greeting', 'chat');
  if (intent !== 'unknown' && !intentOn(s, intent)) return handover(intent);

  switch (intent) {
    case 'human': return handover('human');
    case 'greeting': return out(fill(s.greeting[lang], data, lang), 'greeting', 'chat');
    case 'order': {
      const ref = nums.find((n) => n.length >= 3);
      if (!ref) return out(ar ? `${ok}اكتب رقم طلبك (تلقاه في رسالة التأكيد).` : `${ok}Type your order number (it is in your confirmation message).`, 'order', 'ask', { await: 'ref' });
      const four = nums.filter((n) => n !== ref).find((n) => n.length === 4);
      if (ctx.knownPhone) {
        const o = data.orders.find((x) => x.ref.toUpperCase() === cleanRef(ref));
        if (o && sameMobile(o.contact.phone, ctx.knownPhone)) return out(orderStatusText(o, lang, ctx.now), 'order', 'answer', {}, o.ref);
      }
      if (four) return verifyTurn(ref, four);
      return out(ar ? `للتحقق أنك صاحب الطلب، اكتب آخر ٤ أرقام من جوالك المسجّل في الطلب ${cleanRef(ref)}.` : `To check the order is yours, type the last 4 digits of the mobile on order ${cleanRef(ref)}.`, 'order', 'ask', { await: 'last4', ref: cleanRef(ref) });
    }
    case 'shipping': {
      const t = shippingText(data, input, lang);
      return t ? out(t, 'shipping', 'answer') : handover('shipping');
    }
    case 'returns': {
      const t = returnsText(data, lang);
      return t ? out(t, 'returns', 'answer') : handover('returns', ar ? 'سياسة الإرجاع ما نُشرت بعد. ' : 'Our returns policy is not published yet. ');
    }
    case 'payment': {
      const t = paymentText(data, lang);
      return t ? out(t, 'payment', 'answer') : handover('payment');
    }
    case 'product': {
      const t = productText(data, input, lang);
      return t ? out(t, 'product', 'answer') : out(ar ? 'ما لقيت منتجًا بهذا الاسم. اكتب اسم المنتج كما يظهر في المتجر.' : 'I could not find a product by that name. Type its name as it appears in the store.', 'product', 'ask');
    }
    case 'hours': {
      const t = hoursText(data, lang, ctx.now);
      return t ? out(t, 'hours', 'answer') : handover('hours');
    }
    case 'faq': {
      const m = matchFaq(input, data.faq);
      const it = m && data.faq.find((x) => x.id === m.id);
      return it ? out(it.a[lang].trim() || it.a[ar ? 'en' : 'ar'], 'faq', 'answer') : handover('faq');
    }
    default: {
      const n = state.unknowns + 1;
      if (n >= s.unknownTries) return handover('unknown', ar ? 'ما قدرت أجاوب على سؤالك. ' : 'I could not answer that. ');
      return out(ar ? `ما فهمت سؤالك تمامًا. أقدر أساعدك في: ${topics(s, lang)}. أو اكتب «أبي موظف».` : `I did not quite get that. I can help with ${topics(s, lang)}. Or type “talk to a person”.`, 'unknown', 'ask', { unknowns: n });
    }
  }

  function verifyTurn(ref: string, four: string): BotReply {
    const o = verifyOrder(data.orders, ref, four);
    if (o) return out(orderStatusText(o, lang, ctx.now), 'order', 'answer', {}, o.ref);
    const tries = (state.ref === cleanRef(ref) ? state.tries : 0) + 1;
    if (tries >= MAX_TRIES) return handover('order', ar ? 'ما قدرت أتحقق من الطلب. ' : 'I could not verify the order. ');
    return out(ar ? `رقم الطلب وآخر ٤ أرقام من الجوال ما تطابقوا مع أي طلب. تأكد منهم وجرّب مرة ثانية (باقي ${MAX_TRIES - tries}).` : `That order number and those 4 digits do not match any order. Check them and try again (${MAX_TRIES - tries} left).`, 'order', 'refuse', { await: 'last4', ref: cleanRef(ref), tries });
  }
}

/* ---------- Conversation log and results ---------- */

export interface BotTurn { q: string; a: string; intent: BotIntent; outcome: Outcome; at: number }
export type ConvSource = 'store' | 'test' | 'inbox';
export interface BotConv { id: string; source: ConvSource; at: number; updatedAt: number; turns: BotTurn[]; caseId?: string }
export type ConvOutcome = 'resolved' | 'handover' | 'open';
/** Handed over if any turn went to a person; resolved if the assistant answered from data; else still open. */
export const convOutcome = (c: Pick<BotConv, 'turns'>): ConvOutcome =>
  c.turns.some((t) => t.outcome === 'handover') ? 'handover' : c.turns.some((t) => t.outcome === 'answer') ? 'resolved' : 'open';
/** The main question of a conversation: the first turn that was not small talk. */
export const convIntent = (c: Pick<BotConv, 'turns'>): BotIntent => (c.turns.find((t) => t.intent !== 'greeting') ?? c.turns[0])?.intent ?? 'unknown';

export interface BotStats { convs: number; resolved: number; handover: number; open: number; rate: number | null; byIntent: { intent: BotIntent; n: number }[] }
/** Results from shopper conversations only (dashboard test chats are left out). */
export function botStats(convs: BotConv[]): BotStats {
  const real = convs.filter((c) => c.source !== 'test' && c.turns.length);
  const o = real.map(convOutcome);
  const resolved = o.filter((x) => x === 'resolved').length, handover = o.filter((x) => x === 'handover').length;
  const by = new Map<BotIntent, number>();
  for (const c of real) by.set(convIntent(c), (by.get(convIntent(c)) ?? 0) + 1);
  return { convs: real.length, resolved, handover, open: real.length - resolved - handover, rate: resolved + handover ? resolved / (resolved + handover) : null, byIntent: [...by].map(([intent, n]) => ({ intent, n })).sort((a, b) => b.n - a.n) };
}
export const nextConvId = (all: BotConv[]) => `BC-${all.reduce((m, c) => Math.max(m, Number(c.id.replace(/\D/g, '')) || 0), 0) + 1}`;
/** The conversation as one text, for the case the person picks up. */
export const transcript = (c: Pick<BotConv, 'turns'>, lang: 'ar' | 'en') =>
  c.turns.map((t) => `${lang === 'ar' ? 'العميل' : 'Customer'}: ${t.q}\n${lang === 'ar' ? 'المساعد' : 'Assistant'}: ${t.a}`).join('\n');
