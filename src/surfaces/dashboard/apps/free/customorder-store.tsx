// Custom requests & quotes in the online store (free app «customorder», only when installed and on): the request page
// `#/store/request`, the request's own page `#/store/request/<id>` where the quote shows and can be accepted, and the
// actions shared with the dashboard screen (open the inbox case, send the quote, turn an accepted quote into a manual
// order through the orders section's createManual). Messages to the shopper are simulated.
import { useState } from 'react';
import { CheckCircle2, ClipboardList, FileText, Send, Sparkles } from 'lucide-react';
import { createStore } from '../../../../core/store';
import { navigate } from '../../../../core/router';
import { Button, LinkButton, Money, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Select, Textarea } from '../../../../ds/kit';
import { customersStore, inboxStore, levelsStore, ordersStore, productsStore, settingsStore } from '../../../merchant/stores';
import { CITIES } from '../../../merchant/domain';
import { addCaseNote, customerWrites, nextCaseId, replyCase, setStatus, type Case } from '../../../merchant/inbox';
import { CUSTOMER, type Actor } from '../../../merchant/ops';
import { riyadhToday } from '../../../merchant/catalog-extras';
import { matchCustomer, riyadhDate } from '../../../storefront/bridge';
import { H1, PANEL, SimNote, WRAP, to, useS } from '../../../storefront/kit';
import { createManual } from '../../orders/model';
import { auditOrder } from '../../orders/ui';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import {
  CUSTOM_DEFAULTS, TEXT_MAX, customOption, emptyRequest, intOf, makeQuote, moneyOf, nextRequestId, quoteTotal, requestProblems, toManualDraft, viewState,
  type CustomRequest, type CustomSettings, type QuoteForm, type ReqError, type RequestForm,
} from './customorder-model';

export const requestsStore = createStore.key('dashboard.freeApps.customRequests')<CustomRequest[]>(() => []);
/** The shopper's half-typed request (kept for the session) and the requests they sent. */
const formStore = createStore.key('storefront.freeApps.customForm')<RequestForm>(emptyRequest);
export const customOf = () => settingsOf<CustomSettings>(freeAppsStore.get(), 'customorder', CUSTOM_DEFAULTS);
const findCity = (en: string) => CITIES.find((c) => c.en === en) ?? { ar: en, en };

/** Send a request: the customer is matched (or added) and a case opens in the service inbox. */
export function sendRequest(f: RequestForm, lang: 'ar' | 'en', now = Date.now()): CustomRequest {
  const s = customOf();
  const city = findCity(f.city);
  const m = matchCustomer(customersStore.get(), { name: f.name, phone: f.phone, email: f.email.trim() || undefined, city }, riyadhDate(now));
  if (m.created) customersStore.set(m.customers);
  const id = nextRequestId(requestsStore.get());
  const caseId = nextCaseId(inboxStore.get());
  const qty = intOf(f.qty);
  const budget = s.askBudget && f.budget.trim() ? moneyOf(f.budget) ?? undefined : undefined;
  const lines = [f.text.trim(), `الكمية: ${qty}`, budget ? `الميزانية: ${(budget / 100).toFixed(2)} ر.س` : '', s.askDate && f.needBy ? `مطلوب قبل: ${f.needBy}` : '', `المدينة: ${city.ar}`].filter(Boolean);
  const name = f.name.trim();
  const c: Case = {
    id: caseId, type: 'question', status: 'new', priority: 'normal', source: 'store', sourceId: `RQ:${id}`,
    subject: { ar: `طلب خاص ${id}: ${f.text.trim().slice(0, 40)}`, en: `Custom request ${id}: ${f.text.trim().slice(0, 40)}` },
    customerId: m.customer.id, customer: { ar: name, en: name }, lang, openedAt: now, updatedAt: now, waitingSince: now,
    messages: [{ id: `${caseId}-M1`, from: 'customer', text: lines.join('\n').slice(0, TEXT_MAX + 200), lang, at: now, channel: 'store' }],
    notes: [], actions: [], log: [{ what: 'opened', by: 'customer', at: now, detail: 'custom-request' }],
  };
  inboxStore.set((list) => [c, ...list]);
  const r: CustomRequest = {
    id, at: now, name, phone: f.phone.trim(), email: f.email.trim() || undefined, city, text: f.text.trim(), qty, budget,
    needBy: s.askDate && f.needBy ? f.needBy : undefined, caseId, customerId: m.customer.id, status: 'new', log: [{ what: 'sent', by: 'customer', at: now }],
  };
  requestsStore.set((list) => [r, ...list]);
  return r;
}

const patchReq = (id: string, fn: (r: CustomRequest) => CustomRequest) => requestsStore.set((list) => list.map((r) => (r.id === id ? fn(r) : r)));
const patchCase = (id: string, fn: (c: Case) => Case) => inboxStore.set((list) => list.map((c) => (c.id === id ? fn(c) : c)));

/** The merchant sends a quote: kept on the request and sent as a (simulated) reply on the inbox case. */
export function sendQuote(id: string, q: QuoteForm, who: Actor, now = Date.now()): void {
  const r = requestsStore.get().find((x) => x.id === id);
  if (!r) return;
  const quote = makeQuote(q, riyadhToday(now), who.name, now);
  patchReq(id, (x) => ({ ...x, status: 'quoted', quote, log: [...x.log, { what: 'quoted', by: who.name, at: now }] }));
  const text = `عرض السعر لطلبك ${id}: ${quote.details}\nالسعر ${(quote.unit / 100).toFixed(2)} ر.س × ${quote.qty} = ${(quoteTotal(quote) / 100).toFixed(2)} ر.س شامل الضريبة${quote.freeShipping ? '، والتوصيل مجاني' : ''}.\nصالح حتى ${quote.validUntil}. اقبله من صفحة طلبك.`;
  patchCase(r.caseId, (c) => replyCase(c, { text, lang: 'ar', channel: r.email ? 'email' : 'sms', status: 'sent' }, who.name, now));
}

/**
 * The quote is accepted (by the shopper on the request page, or by staff for them): it becomes a manual order through
 * createManual, with the request's customer and city and the address given. Returns the order ref or an error.
 */
export function acceptQuote(id: string, address: string, who: Actor, now = Date.now()): { ref?: string; error?: 'state' | 'expired' | 'address' | 'order' } {
  const r = requestsStore.get().find((x) => x.id === id);
  if (!r || !r.quote || r.status !== 'quoted') return { error: 'state' };
  if (viewState(r, riyadhToday(now)) === 'expired') return { error: 'expired' };
  if (address.trim().length < 5) return { error: 'address' };
  const withAddr = { ...r, address: address.trim() };
  const res = createManual(toManualDraft(withAddr), { orders: ordersStore.get(), levels: levelsStore.get(), customers: customersStore.get(), products: productsStore.get() }, [customOption(withAddr)], settingsStore.get().zones, who, now);
  if (!res.order) return { error: 'order' };
  customersStore.set(res.customers);
  levelsStore.set(res.levels);
  ordersStore.set((all) => [res.order!, ...all]);
  auditOrder(undefined, res.order);
  const ref = res.order.ref;
  patchReq(id, (x) => ({ ...x, address: address.trim(), status: 'ordered', orderRef: ref, log: [...x.log, { what: 'accepted', by: who.name, at: now }, { what: 'ordered', by: who.name, at: now }] }));
  patchCase(r.caseId, (c) => setStatus(addCaseNote(who.name === CUSTOMER.name ? customerWrites(c, `قبلت عرض السعر. العنوان: ${address.trim()}`, now) : c, `قُبل عرض السعر وأُنشئ الطلب اليدوي #${ref}`, who.name, now), 'resolved', who.name, now));
  return { ref };
}

export function declineQuote(id: string, now = Date.now()): void {
  const r = requestsStore.get().find((x) => x.id === id);
  if (!r || r.status !== 'quoted') return;
  patchReq(id, (x) => ({ ...x, status: 'declined', log: [...x.log, { what: 'declined', by: 'customer', at: now }] }));
  patchCase(r.caseId, (c) => customerWrites(c, 'لم أقبل عرض السعر.', now));
}

/** Footer link to the request page while the app is on. */
export function CustomRequestLink({ className }: { className?: string }) {
  const tx = useTx();
  const apps = freeAppsStore.use();
  if (!isOn(apps, 'customorder')) return null;
  return <li><a href={to('/request')} className={className} data-free-app="customorder">{tx('اطلب منتجًا خاصًا', 'Request something special')}</a></li>;
}

/** `#/store/request` and `#/store/request/<id>`. */
export function CustomRequestRoute({ id }: { id?: string }) {
  const tx = useTx();
  const apps = freeAppsStore.use();
  if (!isOn(apps, 'customorder')) return (
    <div className={cn(WRAP, 'max-w-xl py-14')}><Alert tone="info" title={tx('هذه الصفحة غير متاحة الآن', 'This page is not available now')}><a className="font-semibold underline" href={to()}>{tx('الرئيسية', 'Home')}</a></Alert></div>
  );
  return id ? <RequestStatus id={id} /> : <RequestForm />;
}

function RequestForm() {
  const tx = useTx();
  const { lang } = useS();
  const s = settingsOf<CustomSettings>(freeAppsStore.use(), 'customorder', CUSTOM_DEFAULTS);
  const f = formStore.use();
  const [tried, setTried] = useState(false);
  const today = riyadhToday();
  const errs = requestProblems(f, s, today);
  const set = (p: Partial<RequestForm>) => formStore.set((x) => ({ ...x, ...p }));
  const e = (k: ReqError) => (tried && errs.includes(k) ? MSG[k](tx) : null);
  const submit = () => {
    setTried(true);
    if (errs.length) { document.getElementById(`rq-${errs[0] === 'long' ? 'text' : errs[0]}`)?.focus(); return; }
    const r = sendRequest(f, lang);
    formStore.set(emptyRequest());
    navigate(to(`/request/${r.id}`));
  };
  return (
    <div className={cn(WRAP, 'max-w-2xl py-8 sm:py-12')} data-free-app="customorder">
      <h1 className={H1}>{tx('اطلب منتجًا خاصًا', 'Request something special')}</h1>
      {s.intro.trim() && <p className="mt-2 text-muted">{s.intro}</p>}
      <div className={cn(PANEL, 'mt-6 grid gap-4 p-5 sm:grid-cols-2 sm:p-6')}>
        <Field id="rq-text" label={tx('ماذا تريد؟', 'What would you like?')} error={e('text') ?? e('long')} hint={tx('المقاس، اللون، الخامة، النقش… كل ما يساعدنا', 'Size, colour, material, engraving… anything that helps')} className="sm:col-span-2">
          {(p) => <Textarea {...p} rows={4} maxLength={TEXT_MAX + 50} value={f.text} onChange={(ev) => set({ text: ev.target.value })} />}
        </Field>
        <Field id="rq-qty" label={tx('الكمية', 'Quantity')} error={e('qty')}>{(p) => <Input {...p} inputMode="numeric" dir="ltr" value={f.qty} onChange={(ev) => set({ qty: ev.target.value })} className="h-11" />}</Field>
        {s.askBudget && <Field id="rq-budget" label={tx('ميزانيتك (ر.س)', 'Your budget (SAR)')} optional error={e('budget')}>{(p) => <Input {...p} inputMode="decimal" dir="ltr" value={f.budget} onChange={(ev) => set({ budget: ev.target.value })} className="h-11" />}</Field>}
        {s.askDate && <Field id="rq-date" label={tx('تحتاجه قبل', 'Needed by')} optional error={e('date')}>{(p) => <Input {...p} type="date" dir="ltr" min={today} value={f.needBy} onChange={(ev) => set({ needBy: ev.target.value })} className="h-11" />}</Field>}
        <Field id="rq-name" label={tx('الاسم', 'Name')} error={e('name')}>{(p) => <Input {...p} autoComplete="name" value={f.name} onChange={(ev) => set({ name: ev.target.value })} className="h-11" />}</Field>
        <Field id="rq-phone" label={tx('الجوال', 'Mobile')} error={e('phone')} hint="05X XXX XXXX">{(p) => <Input {...p} type="tel" inputMode="tel" dir="ltr" autoComplete="tel" value={f.phone} onChange={(ev) => set({ phone: ev.target.value })} className="h-11" />}</Field>
        <Field id="rq-email" label={tx('البريد', 'Email')} optional error={e('email')}>{(p) => <Input {...p} type="email" dir="ltr" value={f.email} onChange={(ev) => set({ email: ev.target.value })} className="h-11" />}</Field>
        <Field id="rq-city" label={tx('المدينة', 'City')} error={e('city')}>{(p) => (
          <Select {...p} value={f.city} onChange={(ev) => set({ city: ev.target.value })} className="h-11"><option value="">{tx('اختر المدينة', 'Choose a city')}</option>{CITIES.map((c) => <option key={c.en} value={c.en}>{lang === 'ar' ? c.ar : c.en}</option>)}</Select>
        )}</Field>
        <div className="space-y-2 sm:col-span-2">
          <Button size="lg" className="w-full sm:w-auto" onClick={submit}><Send className="size-4" aria-hidden="true" />{tx('أرسل الطلب', 'Send request')}</Button>
          <p className="text-xs text-muted">{tx('يصل طلبك لفريق المتجر ويردون بعرض سعر. لا تدفع شيئًا الآن.', 'Your request reaches the store team, who reply with a quote. You pay nothing now.')}</p>
        </div>
      </div>
    </div>
  );
}

const MSG: Record<ReqError, (tx: (a: string, e: string) => string) => string> = {
  name: (tx) => tx('اكتب اسمك', 'Enter your name'), phone: (tx) => tx('جوال سعودي يبدأ بـ 05', 'A Saudi mobile starting 05'), email: (tx) => tx('بريد غير صحيح', 'Not a valid email'),
  city: (tx) => tx('اختر المدينة', 'Choose a city'), text: (tx) => tx('صف طلبك في 10 أحرف على الأقل', 'Describe it in at least 10 characters'), long: (tx) => tx(`الحد ${TEXT_MAX} حرف`, `${TEXT_MAX} characters at most`),
  qty: (tx) => tx('رقم صحيح من 1 إلى 999', 'A whole number from 1 to 999'), budget: (tx) => tx('مبلغ بالريال مثل 250', 'An amount in riyals, e.g. 250'), date: (tx) => tx('تاريخ اليوم أو بعده', 'Today or later'),
};

function RequestStatus({ id }: { id: string }) {
  const tx = useTx();
  const { m } = useS();
  const r = requestsStore.use().find((x) => x.id === id);
  const [addr, setAddr] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (!r) return <div className={cn(WRAP, 'max-w-xl py-14')}><Alert tone="bad" title={tx('لا طلب بهذا الرقم', 'No request with this number')}><a className="font-semibold underline" href={to('/request')}>{tx('أرسل طلبًا جديدًا', 'Send a new request')}</a></Alert></div>;
  const st = viewState(r, riyadhToday());
  const accept = () => {
    const res = acceptQuote(r.id, addr, CUSTOMER);
    if (res.error) setErr(res.error === 'address' ? tx('اكتب الحي والشارع ورقم المبنى', 'Enter the district, street and building') : res.error === 'expired' ? tx('انتهت صلاحية العرض', 'The quote has expired') : tx('تعذّر إنشاء الطلب، أعد المحاولة', 'Couldn’t create the order; try again'));
  };
  return (
    <div className={cn(WRAP, 'max-w-2xl py-8 sm:py-12')} data-free-app="customorder">
      <h1 className={H1}>{tx('طلبك الخاص', 'Your special request')} <bdi dir="ltr" className="text-muted">{r.id}</bdi></h1>
      <div className={cn(PANEL, 'mt-6 space-y-5 p-5 sm:p-6')}>
        <p className="flex items-start gap-2 text-sm"><ClipboardList className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><span className="whitespace-pre-line">{r.text}<span className="block text-muted">{tx(`الكمية ${r.qty}`, `Quantity ${r.qty}`)}</span></span></p>
        {st === 'new' && <Alert tone="info" title={tx('وصل طلبك للمتجر', 'The store has your request')}>{tx('سيصلك عرض السعر هنا وبرسالة على جوالك.', 'The quote will appear here and by text message.')}</Alert>}
        {(st === 'quoted' || st === 'expired') && r.quote && (
          <div className="space-y-4 rounded-xl border border-border p-4">
            <p className="flex items-center gap-2 font-semibold"><FileText className="size-4 text-brand-600" aria-hidden="true" />{tx('عرض السعر', 'Quote')}</p>
            <p className="text-sm whitespace-pre-line">{r.quote.details}</p>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted">{tx(`${r.quote.qty} × سعر القطعة`, `${r.quote.qty} × unit price`)}</dt><dd><Money v={r.quote.unit} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{tx('التوصيل', 'Delivery')}</dt><dd>{r.quote.freeShipping ? tx('مجاني', 'Free') : tx('حسب مدينتك', 'By your city')}</dd></div>
              <div className="flex justify-between gap-3 border-t border-border pt-2 text-base font-semibold"><dt>{r.quote.freeShipping ? tx('الإجمالي شامل الضريبة', 'Total incl. VAT') : tx('الإجمالي قبل التوصيل، شامل الضريبة', 'Total before delivery, incl. VAT')}</dt><dd><Money v={quoteTotal(r.quote)} /></dd></div>
            </dl>
            <p className="text-xs text-muted">{tx(`صالح حتى ${r.quote.validUntil} · الدفع ${r.quote.pay === 'cod' ? 'عند الاستلام' : 'برابط دفع يصلك بعد القبول'}`, `Valid until ${r.quote.validUntil} · Pay ${r.quote.pay === 'cod' ? 'on delivery' : 'by a payment link sent after you accept'}`)}</p>
            {st === 'expired' ? <Alert tone="warn" title={tx('انتهت صلاحية العرض', 'This quote has expired')}>{tx('تواصل مع المتجر لعرض جديد.', 'Contact the store for a new quote.')}</Alert> : <>
              <Field id="rq-addr" label={tx(`عنوان التوصيل في ${r.city.ar}`, `Delivery address in ${r.city.en}`)} error={err} hint={tx('الحي، الشارع، رقم المبنى', 'District, street, building')}>
                {(p) => <Input {...p} value={addr} onChange={(ev) => { setAddr(ev.target.value); setErr(null); }} className="h-11" />}
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button size="lg" onClick={accept}><CheckCircle2 className="size-4" aria-hidden="true" />{tx(`اقبل العرض بـ ${m(quoteTotal(r.quote))}`, `Accept for ${m(quoteTotal(r.quote))}`)}</Button>
                <Button size="lg" variant="ghost" onClick={() => declineQuote(r.id)}>{tx('لا أريده', 'No thanks')}</Button>
              </div>
            </>}
          </div>
        )}
        {st === 'ordered' && r.orderRef && <Alert tone="ok" title={tx(`أُنشئ طلبك #${r.orderRef}`, `Order #${r.orderRef} created`)}>{r.quote?.pay === 'cod' ? tx('تدفع عند الاستلام. سيتواصل المتجر معك بموعد التسليم.', 'You pay on delivery. The store will contact you about delivery.') : tx('سيصلك رابط الدفع برسالة (محاكاة).', 'A payment link will reach you by text (simulated).')}</Alert>}
        {st === 'declined' && <Alert tone="info" title={tx('لم تقبل العرض', 'You declined the quote')}><LinkButton size="sm" variant="secondary" href={to('/request')}><Sparkles className="size-4" aria-hidden="true" />{tx('طلب جديد', 'New request')}</LinkButton></Alert>}
        <SimNote>{tx('الرسائل إلى جوالك محاكاة في هذه المعاينة.', 'Messages to your mobile are simulated in this preview.')}</SimNote>
      </div>
    </div>
  );
}
