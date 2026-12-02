// Custom requests & quotes (`#/dashboard/apps/free/customorder`): the request page's intro and fields, then every
// request with its inbox case. The merchant sends a quote (unit price, quantity, details, validity, payment); an
// accepted quote becomes a manual order via the orders section's createManual. Messages to shoppers are simulated.
import { useState } from 'react';
import { ExternalLink, FileText, Inbox, Send } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, InfoHint, LinkButton, Money, Ref, useTx } from '../../../../ds/ui';
import { Field, Input, Modal, Simulated, Switch, Textarea, useToast } from '../../../../ds/kit';
import { logAction, ordersStore } from '../../../merchant/stores';
import { total } from '../../../merchant/domain';
import { riyadhToday } from '../../../merchant/catalog-extras';
import { useActor } from '../../orders/ui';
import { CUSTOM_DEFAULTS, customProblems, moneyOf, quoteProblems, quoteTotal, requestStats, viewState, type CustomRequest, type CustomSetError, type CustomSettings, type QuoteError, type QuoteForm } from './customorder-model';
import { acceptQuote, requestsStore, sendQuote } from './customorder-store';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import type { FreeAppId } from './registry';

export default function CustomOrderScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<CustomSettings>(id, CUSTOM_DEFAULTS, customProblems);
  const s = d.draft;
  const errs = d.errs as CustomSetError[];
  const list = requestsStore.use();
  const orders = ordersStore.use();
  const st = requestStats(list, (ref) => { const o = orders.find((x) => x.ref === ref); return o ? total(o) : null; });
  const [open, setOpen] = useState<{ r: CustomRequest; mode: 'quote' | 'accept' } | null>(null);
  const today = riyadhToday();
  const errText: Record<CustomSetError, string> = { intro: tx('160 حرفًا على الأكثر', '160 characters at most'), days: tx('من يوم إلى 60 يومًا', 'From 1 to 60 days') };
  const status = (r: CustomRequest) => {
    const v = viewState(r, today);
    const map = { new: [tx('جديد', 'New'), 'brand'], quoted: [tx('أُرسل العرض', 'Quoted'), 'sky'], expired: [tx('انتهى العرض', 'Quote expired'), 'amber'], accepted: [tx('قُبل', 'Accepted'), 'green'], ordered: [tx('صار طلبًا', 'Ordered'), 'green'], declined: [tx('رُفض', 'Declined'), 'gray'], closed: [tx('مغلق', 'Closed'), 'gray'] } as const;
    return <Badge tone={map[v][1]}>{map[v][0]}</Badge>;
  };

  const results = (
    <Results items={[
      { label: tx('طلبات خاصة', 'Requests'), value: st.requests },
      { label: tx('بانتظار عرض', 'Awaiting a quote'), value: st.open },
      { label: tx('صارت طلبات', 'Became orders'), value: st.rate === null ? st.ordered : `${st.ordered} (${Math.round(st.rate * 100)}${lang === 'ar' ? '٪' : '%'})`, hint: tx('من العروض المرسلة', 'Of quotes sent') },
      { label: tx('قيمتها', 'Their value'), value: <Money v={st.value} /> },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="co-l">
        <CardHeader id="co-l" title={tx('الطلبات الواردة', 'Incoming requests')} action={<LinkButton size="sm" variant="secondary" href={link('/dashboard/inbox')}><Inbox className="size-4" aria-hidden="true" />{tx('صندوق الخدمة', 'Inbox')}</LinkButton>} />
        {list.length ? (
          <ul className="divide-y divide-border px-5 pb-3 text-sm">
            {list.map((r) => (
              <li key={r.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center gap-2"><b className="text-fg"><Ref>{r.id}</Ref></b><span className="text-muted">· {r.name} · {r.city[lang]}</span>{status(r)}</div>
                <p className="line-clamp-2 text-fg">{r.text}</p>
                <p className="text-xs text-muted">{tx(`الكمية ${r.qty}`, `Qty ${r.qty}`)}{r.budget ? <> · {tx('الميزانية', 'Budget')} <Money v={r.budget} /></> : null}{r.needBy ? ` · ${tx('قبل', 'by')} ${r.needBy}` : ''}{r.quote ? <> · {tx('العرض', 'Quote')} <Money v={quoteTotal(r.quote)} /></> : null}</p>
                <div className="flex flex-wrap gap-2">
                  {(r.status === 'new' || viewState(r, today) === 'expired') && <Button size="sm" onClick={() => setOpen({ r, mode: 'quote' })}><FileText className="size-4" aria-hidden="true" />{r.quote ? tx('عرض جديد', 'New quote') : tx('أرسل عرض سعر', 'Send a quote')}</Button>}
                  {viewState(r, today) === 'quoted' && <Button size="sm" variant="secondary" onClick={() => setOpen({ r, mode: 'accept' })}>{tx('قبِله العميل معي', 'Customer accepted with me')}</Button>}
                  {r.orderRef && <LinkButton size="sm" variant="secondary" href={link(`/dashboard/orders/${r.orderRef}`)}>{tx(`الطلب #${r.orderRef}`, `Order #${r.orderRef}`)}</LinkButton>}
                  <LinkButton size="sm" variant="ghost" href={link(`/dashboard/inbox/${r.caseId}`)}><Ref>{r.caseId}</Ref></LinkButton>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="px-5 pb-5 text-sm text-muted">{tx('لا طلبات بعد. شارك رابط صفحة الطلب الخاص، أو تظهر للعميل في تذييل المتجر.', 'No requests yet. Share the request page link; it is also in your store footer.')}</p>}
      </Card>
      <Card aria-labelledby="co-s">
        <CardHeader id="co-s" title={tx('صفحة الطلب الخاص', 'Request page')} />
        <div className="space-y-4 px-5 pb-5">
          <Field id="co-i" label={tx('سطر تعريفي', 'Intro line')} optional error={errs.includes('intro') ? errText.intro : null}>{(p) => <Textarea {...p} rows={2} value={s.intro} onChange={(e) => d.set({ intro: e.target.value })} />}</Field>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3"><span className="text-sm font-medium text-fg">{tx('اسأل عن الميزانية', 'Ask for a budget')}</span><Switch checked={s.askBudget} onChange={(v) => d.set({ askBudget: v })} label={tx('اسأل عن الميزانية', 'Ask for a budget')} /></label>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3"><span className="text-sm font-medium text-fg">{tx('اسأل عن التاريخ المطلوب', 'Ask for a needed-by date')}</span><Switch checked={s.askDate} onChange={(v) => d.set({ askDate: v })} label={tx('اسأل عن التاريخ', 'Ask for a date')} /></label>
          <Field id="co-d" label={tx('صلاحية العرض الافتراضية (أيام)', 'Default quote validity (days)')} error={errs.includes('days') ? errText.days : null}>{(p) => <NumInput {...p} value={s.validDays} onChange={(n) => d.set({ validDays: n })} />}</Field>
        </div>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('اطلب منتجًا خاصًا', 'Request something special')} note={tx('في المتجر على الرابط /request ومن التذييل.', 'In the store at /request and from the footer.')}>
      <div className="space-y-2 text-sm">
        <p className="font-semibold">{tx('اطلب منتجًا خاصًا', 'Request something special')}</p>
        {s.intro.trim() && <p className="text-muted">{s.intro}</p>}
        <div className="h-16 rounded-lg border border-border bg-surface" aria-hidden="true" />
        <div className="grid grid-cols-2 gap-2" aria-hidden="true">{[tx('الكمية', 'Qty'), ...(s.askBudget ? [tx('الميزانية', 'Budget')] : []), ...(s.askDate ? [tx('تحتاجه قبل', 'Needed by')] : []), tx('الجوال', 'Mobile')].map((x) => <span key={x} className="rounded-lg border border-border px-2 py-1.5 text-xs text-muted">{x}</span>)}</div>
        <LinkButton size="sm" href={link('/store/request')} target="_blank" rel="noopener"><ExternalLink className="size-4" aria-hidden="true" />{tx('افتح الصفحة', 'Open the page')}</LinkButton>
      </div>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
      {open?.mode === 'quote' && <QuoteModal r={open.r} days={s.validDays} onClose={() => setOpen(null)} />}
      {open?.mode === 'accept' && <AcceptModal r={open.r} onClose={() => setOpen(null)} />}
    </>
  );
}

function QuoteModal({ r, days, onClose }: { r: CustomRequest; days: number; onClose: () => void }) {
  const tx = useTx();
  const toast = useToast();
  const who = useActor();
  const [q, setQ] = useState<QuoteForm>({ unit: r.budget ? String(Math.round(r.budget / r.qty) / 100) : '', qty: String(r.qty), details: '', days: String(Number.isFinite(days) ? days : 7), pay: 'link', freeShipping: false });
  const [tried, setTried] = useState(false);
  const errs = quoteProblems(q);
  const e = (k: QuoteError) => (tried && errs.includes(k) ? { unit: tx('سعر بالريال أكبر من صفر', 'A price in riyals above zero'), qty: tx('من 1 إلى 999', 'From 1 to 999'), details: tx('صف ما ستصنعه (500 حرف على الأكثر)', 'Describe what you will make (500 characters max)'), days: tx('من يوم إلى 60', 'From 1 to 60') }[k] : null);
  const unit = moneyOf(q.unit) ?? 0;
  const n = Number(q.qty) || 0;
  const send = () => {
    setTried(true);
    if (errs.length) return;
    sendQuote(r.id, q, who);
    logAction('apps', { ar: `أرسل عرض سعر للطلب الخاص ${r.id}`, en: `Sent a quote for custom request ${r.id}` }, { target: r.id, after: String(unit * n) });
    toast({ tone: 'ok', text: tx('أُرسل العرض للعميل (محاكاة) وأُضيف للحالة في صندوق الخدمة', 'Quote sent to the customer (simulated) and added to the inbox case') });
    onClose();
  };
  return (
    <Modal size="lg" title={tx(`عرض سعر لـ ${r.id}`, `Quote for ${r.id}`)} description={r.text.slice(0, 160)} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={send}><Send className="size-4" aria-hidden="true" />{tx('أرسل العرض', 'Send quote')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="q-u" label={tx('سعر القطعة شامل الضريبة (ر.س)', 'Unit price incl. VAT (SAR)')} error={e('unit')}>{(p) => <Input {...p} inputMode="decimal" dir="ltr" value={q.unit} onChange={(ev) => setQ({ ...q, unit: ev.target.value })} />}</Field>
        <Field id="q-q" label={tx('الكمية', 'Quantity')} error={e('qty')}>{(p) => <Input {...p} inputMode="numeric" dir="ltr" value={q.qty} onChange={(ev) => setQ({ ...q, qty: ev.target.value })} />}</Field>
        <Field id="q-d" label={tx('التفاصيل', 'Details')} error={e('details')} className="sm:col-span-2">{(p) => <Textarea {...p} rows={3} value={q.details} onChange={(ev) => setQ({ ...q, details: ev.target.value })} />}</Field>
        <Field id="q-v" label={tx('صالح لمدة (أيام)', 'Valid for (days)')} error={e('days')}>{(p) => <Input {...p} inputMode="numeric" dir="ltr" value={q.days} onChange={(ev) => setQ({ ...q, days: ev.target.value })} />}</Field>
        <fieldset className="space-y-1.5"><legend className="text-sm font-medium text-fg">{tx('الدفع', 'Payment')}</legend>
          {(['link', 'cod'] as const).map((p) => <label key={p} className="flex items-center gap-2 text-sm"><input type="radio" name="q-pay" className="accent-brand-600" checked={q.pay === p} onChange={() => setQ({ ...q, pay: p })} />{p === 'link' ? tx('رابط دفع بعد القبول', 'Payment link after acceptance') : tx('عند الاستلام', 'Cash on delivery')}</label>)}
        </fieldset>
        <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 sm:col-span-2"><span className="text-sm font-medium text-fg">{tx('التوصيل مجاني', 'Free delivery')}</span><Switch checked={q.freeShipping} onChange={(v) => setQ({ ...q, freeShipping: v })} label={tx('التوصيل مجاني', 'Free delivery')} /></label>
        <p className="flex items-center gap-2 text-sm sm:col-span-2"><span className="text-muted">{tx('الإجمالي', 'Total')}</span><Money v={unit * n} className="font-semibold" />{!q.freeShipping && <span className="text-xs text-muted">{tx('+ الشحن حسب المدينة', '+ delivery by city')}</span>}<InfoHint>{tx('يصل العميل بالرسالة (محاكاة) ويراه في صفحة طلبه.', 'The customer gets it by message (simulated) and sees it on the request page.')}</InfoHint><Simulated /></p>
      </div>
    </Modal>
  );
}

function AcceptModal({ r, onClose }: { r: CustomRequest; onClose: () => void }) {
  const tx = useTx();
  const toast = useToast();
  const who = useActor();
  const [addr, setAddr] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const go = () => {
    const res = acceptQuote(r.id, addr, who);
    if (res.error) { setErr(res.error === 'address' ? tx('اكتب الحي والشارع ورقم المبنى', 'Enter district, street and building') : res.error === 'expired' ? tx('انتهت صلاحية العرض', 'The quote has expired') : tx('تعذّر إنشاء الطلب (تحقق من منطقة الشحن للمدينة)', 'Couldn’t create the order (check the city has a shipping zone)')); return; }
    toast({ tone: 'ok', text: tx(`أُنشئ الطلب اليدوي #${res.ref}`, `Manual order #${res.ref} created`) });
    onClose();
  };
  return (
    <Modal title={tx(`تحويل ${r.id} إلى طلب`, `Turn ${r.id} into an order`)} description={tx('للعميل الذي قبل العرض بالهاتف أو الرسائل. يُنشأ طلب يدوي بنفس الطريقة المعتادة.', 'For a customer who accepted by phone or message. A manual order is created the usual way.')} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={go}>{tx('أنشئ الطلب', 'Create order')}</Button></>}>
      <Field id="acc-a" label={tx(`عنوان التوصيل في ${r.city.ar}`, `Delivery address in ${r.city.en}`)} error={err}>{(p) => <Input {...p} value={addr} onChange={(e) => { setAddr(e.target.value); setErr(null); }} />}</Field>
      {r.quote && <p className="mt-3 text-sm"><span className="text-muted">{tx('العرض', 'Quote')}: </span><Money v={quoteTotal(r.quote)} /> · {r.quote.pay === 'cod' ? tx('عند الاستلام', 'Cash on delivery') : tx('رابط دفع', 'Payment link')}</p>}
    </Modal>
  );
}
