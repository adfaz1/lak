import { describe, expect, it } from 'vitest';
import { BOT_DEFAULTS, BOT_START, MAX_TRIES, botProblems, botStats, convOutcome, detectIntent, langOf, matchFaq, normalise, numbersIn, respond, verifyOrder, words, type BotConv, type BotCtx, type BotData, type BotState } from './aibot-model';

const order = (ref: string, phone: string, extra: Partial<BotData['orders'][number]> = {}): BotData['orders'][number] => ({
  ref, contact: { phone }, ful: 'fulfilled', shipment: 'in_transit', trackingNo: 'TRK-77', eta: { from: Date.UTC(2026, 11, 16), to: Date.UTC(2026, 11, 18) },
  pay: { method: 'card', state: 'paid', attempts: [] }, returns: [], ...extra,
});
const DATA: BotData = {
  store: { ar: 'دار نوى', en: 'Dar Nuwa' },
  orders: [order('10484', '501234567'), order('1234', '555550000', { shipment: 'delivered', deliveredAt: Date.UTC(2026, 11, 10) }), order('10490', '')],
  products: [
    { id: 'abaya', name: { ar: 'عباية سوداء مطرّزة', en: 'Embroidered black abaya' }, variants: [{ id: 'a~S', size: 'S', price: 29000, stock: 0 }, { id: 'a~M', size: 'M', price: 29000, stock: 3 }] },
    { id: 'oud', name: { ar: 'زجاجة عطر كوبالت', en: 'Cobalt perfume bottle' }, variants: [{ id: 'o~1', price: 12900, stock: 0 }] },
  ],
  methods: ['card', 'applepay', 'cod'], bnplNames: [], codMax: 200000,
  zones: [{ id: 'z1', name: { ar: 'منطقة الرياض', en: 'Riyadh region' }, cities: { ar: 'الرياض، الخرج', en: 'Riyadh, Al Kharj' }, rateType: 'flat', rate: 2500, perKg: 0, freeOver: 30000 }],
  shipMethods: [{ name: { ar: 'توصيل عادي', en: 'Standard delivery' }, price: null, eta: [2, 4], freeOver: null }],
  shipPolicy: null,
  returnsPolicy: { ar: 'نقبل الإرجاع خلال 14 يومًا من الاستلام.', en: 'Returns within 14 days of delivery.' }, returnDays: 14,
  hours: null, chat: { days: [0, 1, 2, 3, 4], from: '09:00', to: '22:00' },
  faq: [{ id: 'FQ-1', q: { ar: 'هل تغلفون الهدايا؟', en: 'Do you gift wrap?' }, a: { ar: 'نعم، نغلف الهدايا مجانًا.', en: 'Yes, we gift wrap for free.' } }],
};
const CTX: BotCtx = { now: Date.UTC(2026, 11, 15, 10), officeOpen: true, lang: 'ar' };
/** Run a conversation, returning every reply. */
function chat(msgs: string[], ctx: BotCtx = CTX, data = DATA, s = BOT_DEFAULTS) {
  let st: BotState = BOT_START;
  return msgs.map((m) => { const r = respond(m, st, data, s, ctx); st = r.state; return r; });
}

describe('normalise', () => {
  it('unifies alef, ya, ta marbuta, hamza seats and strips diacritics and tatweel', () => {
    expect(normalise('أَهْلًا إِلَى آلـــة مكتبةٌ مسؤول شاطئ')).toBe('اهلا الي اله مكتبه مسوول شاطي');
  });
  it('turns Arabic-Indic and Persian digits into Latin ones and drops punctuation', () => {
    expect(normalise('طلبي رقم #١٠٤٨٤؟!')).toBe('طلبي رقم #10484');
    expect(numbersIn('رقم ۱۲۳۴ و ٥٦٧٨')).toEqual(['1234', '5678']);
  });
  it('lower-cases English and picks the reply language', () => {
    expect(normalise('Where IS my Order?')).toBe('where is my order');
    expect(langOf('where is my order', 'ar')).toBe('en');
    expect(langOf('وين طلبي', 'en')).toBe('ar');
    expect(langOf('1234', 'en')).toBe('en');
  });
  it('drops the article and stop words from content words', () => {
    expect(words('هل عندكم العباية السوداء؟')).toEqual(['عبايه', 'سوداء']);
  });
});

describe('detectIntent', () => {
  const d = { products: DATA.products, faq: DATA.faq };
  it.each([
    ['وين طلبي؟', 'order'], ['طلبي رقم 1234', 'order'], ['where is my order', 'order'], ['10484', 'order'],
    ['كم ياخذ التوصيل للرياض؟', 'shipping'], ['how much is shipping', 'shipping'],
    ['ابي ارجع المنتج', 'returns'], ['أبغى استبدال المقاس', 'returns'], ['can I get a refund', 'returns'],
    ['وش طرق الدفع؟ فيه دفع عند الاستلام؟', 'payment'], ['do you take apple pay', 'payment'],
    ['عندكم عباية سوداء؟', 'product'], ['is the cobalt perfume bottle available', 'product'],
    ['متى تفتحون؟', 'hours'], ['هل تغلفون الهدايا', 'faq'],
    ['أبي موظف', 'human'], ['ابغى اكلم خدمة العملاء', 'human'], ['talk to a real person', 'human'],
    ['السلام عليكم', 'greeting'], ['مشكور', 'thanks'], ['قطة زرقاء تطير', 'unknown'],
  ])('%s → %s', (text, intent) => expect(detectIntent(text, d)).toBe(intent));
  it('matches an FAQ entry by meaning words, not exact text', () => {
    expect(matchFaq('تغليف هدايا؟', DATA.faq)?.id).toBe('FQ-1');
    expect(matchFaq('كم سعر العباية', DATA.faq)).toBeNull();
  });
});

describe('order verification', () => {
  it('asks for the number, then the last 4 digits, then reveals status and tracking', () => {
    const [a, b, c] = chat(['وين طلبي', '10484', '٤٥٦٧']);
    expect(a.outcome).toBe('ask'); expect(a.state.await).toBe('ref');
    expect(b.outcome).toBe('ask'); expect(b.state).toMatchObject({ await: 'last4', ref: '10484' });
    expect(b.text).not.toMatch(/الطريق|TRK/);
    expect(c.outcome).toBe('answer'); expect(c.text).toContain('في الطريق'); expect(c.text).toContain('TRK-77');
  });
  it('accepts the number and the 4 digits in one English message', () => {
    const [r] = chat(['order #10484, my phone ends 4567']);
    expect(r.outcome).toBe('answer'); expect(r.lang).toBe('en'); expect(r.text).toContain('on its way');
  });
  it('a 4-digit order number is treated as the order, not as the phone digits', () => {
    const [a, b] = chat(['طلبي رقم 1234', '0000']);
    expect(a.state).toMatchObject({ await: 'last4', ref: '1234' });
    expect(b.outcome).toBe('answer'); expect(b.text).toContain('تم التسليم');
  });
  it('wrong last 4 never reveals status, tracking or delivery date', () => {
    const replies = chat(['وين طلبي 10484', '1111', '2222']);
    for (const r of replies) { expect(r.text).not.toMatch(/في الطريق|TRK-77|التوصيل المتوقع|تم التسليم/); expect(r.orderRef).toBeUndefined(); }
    expect(replies[1].outcome).toBe('refuse'); expect(replies[2].outcome).toBe('refuse');
  });
  it('hands over after three failed attempts', () => {
    const r = chat(['10484', '1111', '2222', '3333']);
    expect(r[MAX_TRIES].outcome).toBe('handover');
    expect(r[MAX_TRIES].text).not.toContain('TRK-77');
  });
  it('a missing order and a wrong number get the same answer (no order-number probing)', () => {
    const [, missing] = chat(['99999', '4567']);
    const [, wrong] = chat(['10484', '9999']);
    expect(missing.text.replace(/\d+/g, '')).toBe(wrong.text.replace(/\d+/g, ''));
  });
  it('an order without a mobile can never be verified', () => {
    expect(verifyOrder(DATA.orders, '10490', '')).toBeNull();
    expect(chat(['10490', '0000'])[1].outcome).toBe('refuse');
  });
  it('a WhatsApp sender whose mobile is on the order needs no extra check; another mobile does', () => {
    expect(respond('وين طلبي 10484', BOT_START, DATA, BOT_DEFAULTS, { ...CTX, knownPhone: '+966 50 123 4567' }).outcome).toBe('answer');
    expect(respond('وين طلبي 10484', BOT_START, DATA, BOT_DEFAULTS, { ...CTX, knownPhone: '0559999999' }).outcome).toBe('ask');
  });
  it('another question while waiting for the digits is answered normally', () => {
    const [, b] = chat(['10484', 'وش طرق الدفع']);
    expect(b.intent).toBe('payment'); expect(b.state.await).toBeUndefined();
  });
});

describe('answers from store data', () => {
  it('shipping: the zone of the city named, its fee and free-delivery amount', () => {
    const [r] = chat(['كم التوصيل للرياض؟']);
    expect(r.text).toContain('منطقة الرياض'); expect(r.text).toContain('25 ر.س'); expect(r.text).toContain('300 ر.س');
  });
  it('returns: the published policy and the window', () => {
    expect(chat(['ابي ارجع'])[0].text).toContain('14');
    const unpublished = chat(['ابي ارجع'], CTX, { ...DATA, returnsPolicy: null })[0];
    expect(unpublished.outcome).toBe('handover');
  });
  it('payment: only connected methods, with the COD limit', () => {
    const t = chat(['how can I pay'])[0].text;
    expect(t).toContain('Apple Pay'); expect(t).toContain('cash on delivery (up to SAR 2,000)'); expect(t).not.toContain('bank');
  });
  it('product: in-stock sizes only, sold out said honestly', () => {
    const a = chat(['عندكم عباية سوداء؟'])[0].text;
    expect(a).toContain('290 ر.س'); expect(a).toContain('M'); expect(a).not.toContain('S،');
    expect(chat(['is the cobalt perfume bottle available'])[0].text).toContain('sold out');
  });
  it('hours: from live-chat hours when the hours app is off; handover when neither is on', () => {
    expect(chat(['متى تفتحون'])[0].text).toContain('09:00');
    expect(chat(['متى تفتحون'], CTX, { ...DATA, chat: null })[0].outcome).toBe('handover');
  });
  it('FAQ answers come from the merchant’s FAQ entries', () => {
    expect(chat(['هل تغلفون الهدايا'])[0].text).toBe('نعم، نغلف الهدايا مجانًا.');
  });
});

describe('hand-over and settings', () => {
  it('«أبي موظف» hands over with the in-hours or away message', () => {
    expect(chat(['أبي موظف'])[0].text).toBe(BOT_DEFAULTS.handover.ar);
    expect(chat(['أبي موظف'], { ...CTX, officeOpen: false })[0].text).toBe(BOT_DEFAULTS.handoverAway.ar);
  });
  it('unknown twice in a row hands over; once with the setting at 1', () => {
    const r = chat(['قطة زرقاء', 'سيارة حمراء']);
    expect(r[0].outcome).toBe('ask'); expect(r[1].outcome).toBe('handover');
    expect(chat(['قطة زرقاء'], CTX, DATA, { ...BOT_DEFAULTS, unknownTries: 1 })[0].outcome).toBe('handover');
  });
  it('a topic switched off goes to a person instead of answering', () => {
    const s = { ...BOT_DEFAULTS, intents: { ...BOT_DEFAULTS.intents, payment: false } };
    expect(chat(['وش طرق الدفع'], CTX, DATA, s)[0].outcome).toBe('handover');
  });
  it('validates settings', () => {
    expect(botProblems(BOT_DEFAULTS)).toEqual([]);
    expect(botProblems({ ...BOT_DEFAULTS, intents: Object.fromEntries(Object.keys(BOT_DEFAULTS.intents).map((k) => [k, false])) })).toContain('none');
    expect(botProblems({ ...BOT_DEFAULTS, greeting: { ar: 'هلا {name}', en: 'Hi' } })).toContain('vars');
    expect(botProblems({ ...BOT_DEFAULTS, handover: { ar: '', en: 'x' } })).toContain('handover');
  });
  it('resolution rate counts shopper conversations only: resolved / (resolved + handed over)', () => {
    const t = (outcome: 'answer' | 'handover' | 'ask' | 'chat', intent: 'order' | 'greeting' = 'order') => ({ q: 'q', a: 'a', intent, outcome, at: 0 });
    const convs: BotConv[] = [
      { id: 'BC-1', source: 'store', at: 0, updatedAt: 0, turns: [t('chat', 'greeting'), t('answer')] },
      { id: 'BC-2', source: 'store', at: 0, updatedAt: 0, turns: [t('answer'), t('handover')] },
      { id: 'BC-3', source: 'store', at: 0, updatedAt: 0, turns: [t('ask')] },
      { id: 'BC-4', source: 'test', at: 0, updatedAt: 0, turns: [t('answer')] },
    ];
    expect(convOutcome(convs[1])).toBe('handover');
    const st = botStats(convs);
    expect(st).toMatchObject({ convs: 3, resolved: 1, handover: 1, open: 1, rate: 0.5 });
    expect(st.byIntent[0]).toEqual({ intent: 'order', n: 3 });
    expect(botStats([]).rate).toBeNull();
  });
});

describe('requests only a person can promise', () => {
  it('a delivery-time request goes to a person, a delivery question does not', () => {
    const d = { products: [], faq: [] };
    expect(detectIntent('ممكن التوصيل يكون بعد الساعة ٤ العصر؟', d)).toBe('unknown');
    expect(detectIntent('كم يوم التوصيل؟', d)).toBe('shipping');
  });
});
