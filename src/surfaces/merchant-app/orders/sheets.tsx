// Bottom sheets of the order screen. Each one changes the order through the same functions the dashboard's dialogs
// use (merchant/ops.ts, merchant/domain.ts, the COD app's codByStaff) and saves it with the dashboard's saveOrder, so
// the activity log, the account audit, stock and customer messages behave exactly as in the dashboard.
import { useEffect, useState } from 'react';
import { Ban, Bluetooth, CheckCircle2, Copy, MessageCircle, PhoneCall, Printer, RotateCcw, Send, Truck } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { createStore } from '../../../core/store';
import { formatMoney } from '../../../core/format';
import {
  LOCATIONS, LOC_IDS, refundQuote, refundable, refundedQty, requestRefund, shippingRefunded, total, type LocId, type Order,
} from '../../merchant/domain';
import {
  act, addNote, cancelBlock, cancelOrder, cancelPlan, caseMessage, customerLang, markDelivered, markShipped, parcelShip, parcelsAt, payView, stamp,
} from '../../merchant/ops';
import { refundTx } from '../../merchant/finance';
import { customersStore, financeStore, levelsStore, logAction, noticeMute, noticesStore, ordersStore, settingsStore, stockLogStore } from '../../merchant/stores';
import { applyRestock, confirmTransferWithStock, contactOf, REFUND_REASONS, type RefundReason } from '../../dashboard/orders/model';
import { applyEffects, saveOrder } from '../../dashboard/orders/ui';
import { NoticeNote } from '../../dashboard/orders/notices-ui';
import { COD_TAG, codByStaff } from '../../dashboard/apps/free/checkout-apps';
import { skuPhoto } from '../../dashboard/model/media';
import { Alert, Input, Simulated, Switch, Textarea, useToast } from '../../../ds/kit';
import { Money, ProductImage, Ref, cn, useTx } from '../../../ds/ui';
import { BigButton, Sheet } from '../kit';
import { codMessage, confirmCod, refundedInParcels, type CodInfo } from './model';
import { Chips, KV, useOrderAccess } from './ui';

const live = (ref: string) => ordersStore.get().find((x) => x.ref === ref);

/* ---------- Confirm a cash-on-delivery order ---------- */

type How = 'call' | 'whatsapp' | 'sms';
export function CodSheet({ o, info, onClose, onMessage }: { o: Order; info: CodInfo; onClose: (msg?: string) => void; onMessage: () => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const { who, fulfil, contact, money } = useOrderAccess();
  const [mode, setMode] = useState<'confirm' | 'cancel'>('confirm');
  const [how, setHow] = useState<How | ''>('');
  const howText: Record<How, string> = { call: 'بالاتصال', whatsapp: 'عبر واتساب', sms: 'برسالة نصية' };
  const confirm = () => {
    const now = Date.now();
    if (info.held) {
      codByStaff(o.ref, true, who, now);
      const after = live(o.ref);
      if (after && how) saveOrder(addNote(after, `طريقة التأكيد: ${howText[how]}`, who, now));
    } else {
      saveOrder(confirmCod(o, who, now, COD_TAG, how ? howText[how] : ''));
    }
    onClose(tx(`أُكّد الطلب #${o.ref}. يمكن تجهيزه الآن.`, `Order #${o.ref} confirmed. It can be fulfilled now.`));
  };
  if (mode === 'cancel') return <CancelSheet o={o} cod={info} onClose={(m) => (m ? onClose(m) : setMode('confirm'))} />;
  return (
    <Sheet title={tx(`تأكيد الطلب #${o.ref}`, `Confirm order #${o.ref}`)} onClose={() => onClose()}
      footer={fulfil ? <><BigButton tone="secondary" onClick={() => setMode('cancel')} data-m-cod-cancel><Ban className="size-5" aria-hidden="true" />{tx('ألغِ', 'Cancel')}</BigButton><BigButton onClick={confirm} data-m-cod-confirm><CheckCircle2 className="size-5" aria-hidden="true" />{tx('أكّد الطلب', 'Confirm')}</BigButton></> : undefined}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{tx('تواصل مع العميل وتأكد أنه يريد الطلب ويستلمه نقدًا، ثم أكّده هنا. لا يُرسل شيء للعميل من هذه الخطوة.', 'Reach the customer and check they want the order and will pay cash on delivery, then confirm it here. Nothing is sent to the customer from this step.')}</p>
        <dl className="divide-y divide-border rounded-2xl border border-border px-4">
          <KV k={tx('العميل', 'Customer')}>{o.customer[lang]}</KV>
          {money && <KV k={tx('يُحصّل عند التسليم', 'To collect on delivery')} strong><Money v={total(o)} /></KV>}
          <KV k={tx('القطع', 'Items')}>{o.items.reduce((s, i) => s + i.qty, 0)}</KV>
          {info.held && <KV k={tx('تطبيق التأكيد', 'Confirmation app')} tone="amber">{tx('يعلّق التجهيز حتى التأكيد', 'Holds fulfilment until confirmed')}</KV>}
        </dl>
        {contact && <BigButton tone="secondary" className="w-full flex-none" onClick={onMessage} data-m-wa><MessageCircle className="size-5" aria-hidden="true" />{tx('جهّز رسالة تأكيد واتساب', 'Prepare a WhatsApp confirmation')}</BigButton>}
        {fulfil ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-fg">{tx('كيف أكّد العميل؟', 'How did the customer confirm?')} <span className="font-normal text-muted">{tx('(اختياري، يُكتب في السجل)', '(optional, kept in the log)')}</span></p>
            <Chips label={tx('طريقة التأكيد', 'How confirmed')} value={how} onChange={setHow} options={[{ value: 'call', label: tx('اتصال', 'Call') }, { value: 'whatsapp', label: tx('واتساب', 'WhatsApp') }, { value: 'sms', label: tx('رسالة نصية', 'SMS') }]} />
          </div>
        ) : <Alert tone="info">{tx('تأكيد الطلبات وإلغاؤها يحتاج دور المالك أو التجهيز.', 'Confirming and cancelling orders needs the owner or fulfilment role.')}</Alert>}
      </div>
    </Sheet>
  );
}

/* ---------- WhatsApp confirmation text (prepared here; sending is simulated) ---------- */

export function WaSheet({ o, onClose }: { o: Order; onClose: (msg?: string) => void }) {
  const tx = useTx();
  const toast = useToast();
  const { who, contact } = useOrderAccess();
  const cfg = noticesStore.use();
  const store = settingsStore.use().store.name;
  const [lang, setLang] = useState<'ar' | 'en'>(customerLang(o, cfg));
  const [text, setText] = useState(() => codMessage(o, customerLang(o, cfg), store, formatMoney));
  const phone = contactOf(o, customersStore.get()).phone;
  useEffect(() => { setText(codMessage(o, lang, store, formatMoney)); }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const copy = () => {
    void navigator.clipboard?.writeText(text).catch(() => undefined);
    const cur = live(o.ref); if (cur) saveOrder(act(cur, 'messageCopied', who, Date.now(), { text: 'whatsapp' }));
    toast({ tone: 'info', text: tx('نُسخت الرسالة. الصقها في محادثة العميل.', 'Message copied. Paste it into the customer’s chat.') });
  };
  const send = () => {
    const cur = live(o.ref); if (!cur) return;
    saveOrder(caseMessage(cur, { channel: 'whatsapp', lang, to: phone, body: text.trim() }, who, Date.now()));
    onClose(phone ? tx('سُجّلت الرسالة كمُرسلة (محاكاة). لم يُرسل شيء فعليًا.', 'Logged as sent (simulated). Nothing was actually sent.') : tx('لا رقم جوال للعميل؛ سُجّلت «لم تُرسل».', 'No mobile on file; logged as not sent.'));
  };
  return (
    <Sheet title={tx('رسالة تأكيد واتساب', 'WhatsApp confirmation')} onClose={() => onClose()}
      footer={contact ? <><BigButton tone="secondary" onClick={copy}><Copy className="size-5" aria-hidden="true" />{tx('انسخ', 'Copy')}</BigButton><BigButton onClick={send} disabled={!text.trim()} data-m-wa-send><Send className="size-5" aria-hidden="true" />{tx('أرسل (محاكاة)', 'Send (simulated)')}</BigButton></> : undefined}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted">{tx('إلى', 'To')} <bdi dir="ltr" className="font-semibold text-fg tabular-nums">{phone ?? tx('لا رقم', 'no number')}</bdi></span>
          <Simulated />
        </div>
        <Chips label={tx('لغة الرسالة', 'Message language')} value={lang} onChange={setLang} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-fg">{tx('نص الرسالة', 'Message')}</span>
          <Textarea dir={lang === 'ar' ? 'rtl' : 'ltr'} value={text} onChange={(e) => setText(e.target.value.slice(0, 1000))} className="min-h-48 text-[15px]" data-m-wa-text />
        </label>
        <p className="text-xs text-muted">{tx('في المعاينة لا يُفتح واتساب ولا تُرسل رسالة لأي رقم. الإرسال يُسجَّل في رسائل الطلب فقط.', 'In the preview WhatsApp is not opened and nothing is sent to any number. Sending is only logged in the order’s messages.')}</p>
      </div>
    </Sheet>
  );
}

/* ---------- Cancel ---------- */

const REASONS = ['noAnswer', 'refused', 'duplicate', 'wrongData', 'stock', 'other'] as const;
type Reason = (typeof REASONS)[number];
export function CancelSheet({ o, cod, onClose }: { o: Order; cod?: CodInfo; onClose: (msg?: string) => void }) {
  const tx = useTx();
  const { who, fulfil, refund } = useOrderAccess();
  const [reason, setReason] = useState<Reason | ''>('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState(false);
  const [notify, setNotify] = useState(true);
  const plan = cancelPlan(o);
  const block = cancelBlock(o);
  const allowed = fulfil && (plan.refund === 0 || refund);
  const label: Record<Reason, [string, string]> = {
    noAnswer: ['لم يرد العميل', 'Customer did not answer'], refused: ['رفض العميل الطلب', 'Customer refused the order'], duplicate: ['طلب مكرر', 'Duplicate order'],
    wrongData: ['بيانات غير صحيحة', 'Wrong details'], stock: ['نفاد المخزون', 'Out of stock'], other: ['سبب آخر', 'Other'],
  };
  const run = () => {
    if (!reason || (reason === 'other' && !note.trim())) { setErr(true); return; }
    const text = `${label[reason][0]} · ${label[reason][1]}${note.trim() ? ` · ${note.trim()}` : ''}`;
    const now = Date.now();
    if (cod?.held) {
      // The COD app's own path: it cancels, releases stock and records its decision; the reason goes in a note first.
      saveOrder(addNote(o, `سبب الإلغاء: ${text}`, who, now));
      if (!notify) noticeMute.add(o.ref);
      codByStaff(o.ref, false, who, now);
    } else {
      const r = cancelOrder(o, text, who, now);
      if (r.order === o) return;
      if (!notify) noticeMute.add(o.ref);
      saveOrder(r.order);
      applyEffects(r.effects, who, o.ref, 'CX');
      const rf = r.order.refunds.length > o.refunds.length ? r.order.refunds[r.order.refunds.length - 1] : undefined;
      if (rf) financeStore.set((f) => ({ ...f, txs: [...f.txs, refundTx(r.order, rf, `TX-${rf.id}`, undefined, false)] }));
    }
    onClose(tx(`أُلغي الطلب #${o.ref}`, `Order #${o.ref} cancelled`));
  };
  return (
    <Sheet title={tx(`إلغاء الطلب #${o.ref}`, `Cancel order #${o.ref}`)} onClose={() => onClose()}
      footer={!block && allowed ? <><BigButton tone="secondary" onClick={() => onClose()}>{tx('تراجع', 'Keep it')}</BigButton><BigButton tone="danger" onClick={run} data-m-cancel-run><Ban className="size-5" aria-hidden="true" />{tx('ألغِ الطلب', 'Cancel order')}</BigButton></> : undefined}>
      {block ? <Alert tone="warn">{block === 'shipped' ? tx('الطرد مع الناقل أو سُلّم. افتح مرتجعًا بدل الإلغاء.', 'A parcel is with the carrier or delivered. Open a return instead.') : block === 'refunded' ? tx('الطلب مسترد بالكامل.', 'The order is fully refunded.') : tx('الطلب ملغى من قبل.', 'The order is already cancelled.')}</Alert>
        : !allowed ? <Alert tone="info">{plan.refund ? tx('إلغاء طلب مدفوع يحتاج دور المالك.', 'Cancelling a paid order needs the owner role.') : tx('الإلغاء يحتاج دور المالك أو التجهيز.', 'Cancelling needs the owner or fulfilment role.')}</Alert> : (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-fg">{tx('السبب', 'Reason')}</p>
              <Chips label={tx('سبب الإلغاء', 'Cancel reason')} value={reason} onChange={(v) => { setReason(v); setErr(false); }} options={REASONS.map((r) => ({ value: r, label: tx(label[r][0], label[r][1]) }))} />
              {err && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{tx('اختر سببًا، واكتبه إن كان «آخر»', 'Choose a reason; type it for “Other”')}</p>}
            </div>
            <label className="block space-y-1.5"><span className="text-sm font-semibold text-fg">{tx('ملاحظة', 'Note')} <span className="font-normal text-muted">{tx('(اختيارية)', '(optional)')}</span></span>
              <Input value={note} onChange={(e) => { setNote(e.target.value.slice(0, 140)); setErr(false); }} className="h-12" /></label>
            <dl className="divide-y divide-border rounded-2xl border border-border px-4">
              <KV k={tx('المبلغ', 'Money')}>{plan.refund ? <span className="inline-flex items-center gap-1">{tx('استرداد كامل', 'Full refund')} <Money v={plan.refund} /></span> : payView(o) === 'cod_due' ? tx('لا شيء: لم يُحصَّل (عند الاستلام)', 'Nothing: not collected (COD)') : tx('لا شيء: لم يُحصَّل', 'Nothing collected')}</KV>
              <KV k={tx('المخزون المحجوز', 'Reserved stock')}>{plan.units ? tx(`يُطلق ${plan.units}`, `${plan.units} released`) : tx('لا حجز', 'Nothing held')}</KV>
              {plan.voidLabels.length > 0 && <KV k={tx('الملصقات', 'Labels')}>{tx('تُلغى لدى الناقل (محاكاة)', 'Voided at the carrier (simulated)')}</KV>}
            </dl>
            <NoticeNote o={o} event="cancelled" notify={notify} onNotify={setNotify} />
          </div>
        )}
    </Sheet>
  );
}

/* ---------- Handed to the carrier / delivered ---------- */

export function ShipSheet({ o, to, onClose }: { o: Order; to: 'transit' | 'delivered'; onClose: (msg?: string) => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const { who, money } = useOrderAccess();
  const parcels = parcelsAt(o, to === 'transit' ? 'label' : 'transit');
  const [pick, setPick] = useState<number[]>(parcels);
  const [tracking, setTracking] = useState('');
  const [notify, setNotify] = useState(true);
  const cod = payView(o) === 'cod_due';
  const lastOpen = o.fulfilments.length ? o.fulfilments.every((_, i) => pick.includes(i) || parcelShip(o, i) === 'delivered') : true;
  // Packed before a refund was asked for: the refunded items are still in the box.
  const inBox = to === 'transit' ? refundedInParcels(o, parcels.includes(-1) ? 'all' : pick) : [];
  const [outOk, setOutOk] = useState(false);
  const run = () => {
    if (inBox.length && !outOk) return;
    const now = Date.now();
    const which = parcels.includes(-1) ? 'all' : pick;
    const next = to === 'transit' ? markShipped(o, which, who, now, tracking) : markDelivered(o, which, who, now);
    if (next === o) return;
    if (!notify) noticeMute.add(o.ref);
    saveOrder(next);
    onClose(to === 'transit' ? tx('سُجّل التسليم للناقل', 'Marked as handed to the carrier') : tx('سُجّل التسليم للعميل', 'Marked as delivered'));
  };
  return (
    <Sheet title={to === 'transit' ? tx('سُلّم للناقل', 'Handed to the carrier') : tx('سُلّم للعميل', 'Delivered to the customer')} onClose={() => onClose()}
      footer={<><BigButton tone="secondary" onClick={() => onClose()}>{tx('إلغاء', 'Cancel')}</BigButton><BigButton disabled={!pick.length || (inBox.length > 0 && !outOk)} onClick={run} data-m-ship-run><Truck className="size-5" aria-hidden="true" />{to === 'transit' ? tx('سجّل الشحن', 'Mark shipped') : tx('سجّل التسليم', 'Mark delivered')}</BigButton></>}>
      <div className="space-y-4">
        {inBox.length > 0 && (
          <div className="space-y-3" data-m-refund-in-box>
            <Alert tone="warn" title={tx('في الطرد قطع طُلب استردادها', 'The parcel holds items being refunded')}>
              {tx('جُهّزت قبل طلب الاسترداد. أخرجها من الطرد قبل التسليم، أو راجع الاسترداد مع المالية.', 'They were packed before the refund was requested. Take them out before handing over, or review the refund with finance.')}
              <ul className="mt-2 list-disc ps-5">{inBox.map((x) => <li key={x.idx}>{o.items[x.idx].name[lang]} × {x.units}</li>)}</ul>
            </Alert>
            <label className="flex min-h-12 items-center gap-3 rounded-2xl border border-amber-500/40 px-4 text-sm font-semibold text-fg">
              <input type="checkbox" className="size-5 accent-brand-600" checked={outOk} onChange={(e) => setOutOk(e.target.checked)} data-m-refund-out />
              {tx('أخرجتها من الطرد', 'I took them out of the parcel')}
            </label>
          </div>
        )}
        {o.fulfilments.length > 1 && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold text-fg">{tx('الطرود', 'Parcels')}</legend>
            {parcels.map((i) => {
              const f = o.fulfilments[i];
              return (
                <label key={f.ref} className="flex min-h-14 items-center gap-3 rounded-2xl border border-border px-4">
                  <input type="checkbox" className="size-5 accent-brand-600" checked={pick.includes(i)} onChange={(e) => setPick(e.target.checked ? [...pick, i] : pick.filter((x) => x !== i))} />
                  <span className="flex-1 text-sm text-fg"><Ref>{f.ref}</Ref><span className="block text-xs text-muted">{LOCATIONS[f.loc][lang]} · {tx(`${f.qty.reduce((a, b) => a + b, 0)} قطع`, `${f.qty.reduce((a, b) => a + b, 0)} items`)}</span></span>
                </label>
              );
            })}
          </fieldset>
        )}
        {to === 'transit' && <label className="block space-y-1.5"><span className="text-sm font-semibold text-fg">{tx('رقم التتبع', 'Tracking number')} <span className="font-normal text-muted">{tx('(إن اختلف عن مرجع البوليصة)', '(if it differs from the label)')}</span></span>
          <Input dir="ltr" value={tracking} onChange={(e) => setTracking(e.target.value.replace(/[^\w-]/g, '').slice(0, 40))} className="h-12" /></label>}
        <dl className="divide-y divide-border rounded-2xl border border-border px-4">
          <KV k={tx('يتغير', 'Changes')}>{to === 'transit' ? tx('الشحن ← في الطريق', 'Shipment → in transit') : tx('الشحن ← تم التسليم', 'Shipment → delivered')}</KV>
          {to === 'delivered' && cod && lastOpen && <KV k={tx('الدفع عند الاستلام', 'Cash on delivery')} tone="green">{money ? <span className="inline-flex items-center gap-1">{tx('يُسجّل التحصيل', 'Recorded as collected')} <Money v={total(o)} /></span> : tx('يُسجّل التحصيل', 'Recorded as collected')}</KV>}
        </dl>
        {(to === 'transit' || lastOpen) && <NoticeNote o={o} event={to === 'transit' ? 'shipped' : 'delivered'} notify={notify} onNotify={setNotify} />}
        <p className="text-xs text-muted">{tx('للناقل غير المربوط. التحديث الآلي من الناقل يحتاج ربطًا من الخادم.', 'For carriers that are not connected. Automatic carrier updates need a server integration.')}</p>
      </div>
    </Sheet>
  );
}

/* ---------- Refund (full or partial) ---------- */

export function RefundSheet({ o, onClose }: { o: Order; onClose: (msg?: string) => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const { who, refund: allowed } = useOrderAccess();
  const [qty, setQty] = useState<number[]>(o.items.map(() => 0));
  const [restock, setRestock] = useState<number[]>(o.items.map(() => 0));
  const [ship, setShip] = useState(false);
  const [loc, setLoc] = useState<LocId>(o.fulfilments[0]?.loc ?? 'ryd');
  const [reason, setReason] = useState<RefundReason | ''>('');
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [tried, setTried] = useState(false);
  const q = refundQuote(o, qty, ship, restock);
  const reasonText: Record<RefundReason, string> = { damaged: tx('تالف عند الاستلام', 'Damaged on arrival'), size: tx('مقاس أو لون غير مناسب', 'Wrong size or colour'), mind: tx('غيّر العميل رأيه', 'Changed their mind'), late: tx('تأخر التوصيل', 'Late delivery') };
  const shipOff = shippingRefunded(o) || o.fee === 0;
  const all = () => { setQty(o.items.map((it, i) => it.qty - refundedQty(o, i))); if (!shipOff) setShip(true); };
  const submit = () => {
    const next = stamp(o, requestRefund(o, qty, ship, restock, loc, reason ? reasonText[reason] : ''), who, Date.now());
    if (next === o) return;
    const r = next.refunds[next.refunds.length - 1];
    saveOrder(next);
    financeStore.set((f) => ({ ...f, txs: [...f.txs, refundTx(next, r, `TX-${r.id}`, undefined, false)] }));
    const rs = applyRestock(levelsStore.get(), next, r);
    if (rs.log.length) { levelsStore.set(rs.levels); stockLogStore.set((lg) => [...rs.log, ...lg]); }
    onClose(tx(`طُلب استرداد ${formatMoney(r.amount)} ر.س، بانتظار المزوّد`, `Refund of SAR ${formatMoney(r.amount)} requested, awaiting the provider`));
  };
  const err = q.error === 'qty' ? tx('كمية أكبر من القابل للاسترداد', 'A quantity exceeds what can be refunded') : q.error === 'restock' ? tx('الإعادة للمخزون أكبر من المسترد', 'Restock exceeds the refunded quantity') : q.error === 'exceeds' ? tx('المبلغ يتجاوز المتاح', 'Amount exceeds what is available') : null;
  if (!allowed) return (
    <Sheet title={tx('استرداد مبلغ', 'Refund')} onClose={() => onClose()}><Alert tone="info">{tx('الاسترداد يحتاج دور المالك أو المالية.', 'Refunds need the owner or finance role.')}</Alert></Sheet>
  );
  if (step === 'confirm') return (
    <Sheet title={tx('تأكيد طلب الاسترداد', 'Confirm the refund request')} onClose={() => onClose()}
      footer={<><BigButton tone="secondary" onClick={() => setStep('form')}>{tx('رجوع', 'Back')}</BigButton><BigButton onClick={submit} data-m-refund-run>{tx('اطلب الاسترداد', 'Request refund')}</BigButton></>}>
      <div className="space-y-3">
        <div className="rounded-2xl bg-surface-2 p-5 text-center">
          <p className="text-xs text-muted">{tx('إلى وسيلة الدفع الأصلية', 'To the original payment method')}</p>
          <p className="mt-1 text-3xl font-bold text-fg"><Money v={q.amount} /></p>
          <p className="mt-1 text-xs text-muted">{tx('منها ضريبة', 'incl. VAT')} <Money v={q.vat} />{q.shipping ? tx(' · يشمل الشحن', ' · incl. shipping') : ''}</p>
        </div>
        <dl className="divide-y divide-border rounded-2xl border border-border px-4">
          <KV k={tx('السبب', 'Reason')}>{reason ? reasonText[reason] : '—'}</KV>
          <KV k={tx('إعادة للمخزون', 'Restock')}>{restock.some(Boolean) ? tx(`${restock.reduce((a, b) => a + b, 0)} في ${LOCATIONS[loc].ar}`, `${restock.reduce((a, b) => a + b, 0)} at ${LOCATIONS[loc].en}`) : tx('لا شيء', 'Nothing')}</KV>
        </dl>
        <Alert tone="info" title={tx('يبقى «بانتظار المزوّد» حتى يؤكده', 'Stays “awaiting provider” until confirmed')}><span className="inline-flex flex-wrap items-center gap-2">{tx('لا تتغير حالة الدفع قبل التأكيد.', 'Payment state changes only on confirmation.')}<Simulated /></span></Alert>
      </div>
    </Sheet>
  );
  return (
    <Sheet title={tx(`استرداد · #${o.ref}`, `Refund · #${o.ref}`)} onClose={() => onClose()}
      footer={<><span className="flex flex-1 flex-col justify-center text-xs text-muted">{tx('الاسترداد', 'Refund')}<Money v={q.amount} className="text-base font-bold text-fg" /></span>
        <BigButton disabled={!!q.error && q.error !== 'nothing'} onClick={() => { setTried(true); if (!q.error && reason) setStep('confirm'); }} data-m-refund-review>{tx('راجع', 'Review')}</BigButton></>}>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl bg-surface-2 px-4 py-3 text-sm"><span className="text-muted">{tx('المتاح للاسترداد', 'Available')}</span><Money v={refundable(o)} className="font-bold text-fg" /></div>
        <div className="flex items-center justify-between"><p className="text-sm font-semibold text-fg">{tx('ما الذي تردّه؟', 'What are you refunding?')}</p><button type="button" onClick={all} className="min-h-11 px-2 text-sm font-semibold text-brand-700 dark:text-brand-300">{tx('الكل', 'Everything')}</button></div>
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {o.items.map((it, i) => {
            const max = it.qty - refundedQty(o, i);
            return (
              <li key={it.sku + i} className={cn('flex items-center gap-3 px-3 py-2.5', !max && 'opacity-50')}>
                <ProductImage src={skuPhoto(it.sku)} alt="" size={40} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-fg">{it.name[lang]}</p><p className="text-xs text-muted">{max ? <>{tx(`حتى ${max} × `, `up to ${max} × `)}<Money v={it.unit} /></> : tx('مسترد بالكامل', 'Fully refunded')}</p></div>
                <Stepper value={qty[i]} max={max} label={tx(`كمية الاسترداد لـ${it.name.ar}`, `Refund quantity for ${it.name.en}`)} onChange={(n) => { setQty(qty.map((x, j) => (j === i ? n : x))); if (restock[i] > n) setRestock(restock.map((x, j) => (j === i ? n : x))); }} />
              </li>
            );
          })}
          <li className={cn('flex min-h-14 items-center gap-3 px-3', shipOff && 'opacity-60')}>
            <span className="flex-1 text-sm text-fg">{tx('رد رسوم الشحن', 'Refund shipping')}<span className="block text-xs text-muted">{shippingRefunded(o) ? tx('رُدّت سابقًا', 'Already refunded') : o.fee === 0 ? tx('كان مجانيًا', 'It was free') : <Money v={o.fee} />}</span></span>
            <Switch checked={ship} disabled={shipOff} onChange={setShip} label={tx('رد رسوم الشحن', 'Refund shipping')} />
          </li>
        </ul>
        {qty.some(Boolean) && (
          <div className="space-y-2 rounded-2xl border border-border p-3">
            <p className="text-sm font-semibold text-fg">{tx('إعادة للمخزون', 'Restock')} <span className="font-normal text-muted">· {tx('قرار منفصل', 'separate decision')}</span></p>
            {o.items.map((it, i) => (qty[i] ? (
              <div key={it.sku + i} className="flex items-center gap-3"><span className="min-w-0 flex-1 truncate text-sm text-fg">{it.name[lang]}</span>
                <Stepper value={restock[i]} max={qty[i]} label={tx(`الإعادة لـ${it.name.ar}`, `Restock ${it.name.en}`)} onChange={(n) => setRestock(restock.map((x, j) => (j === i ? n : x)))} /></div>
            ) : null))}
            {restock.some(Boolean) && <Chips label={tx('موقع الإعادة', 'Restock location')} value={loc} onChange={setLoc} options={LOC_IDS.map((l) => ({ value: l, label: LOCATIONS[l][lang] }))} />}
          </div>
        )}
        <div className="space-y-2">
          <p className="text-sm font-semibold text-fg">{tx('السبب', 'Reason')}</p>
          <Chips label={tx('سبب الاسترداد', 'Refund reason')} value={reason} onChange={setReason} options={REFUND_REASONS.map((r) => ({ value: r, label: reasonText[r] }))} />
        </div>
        {(err || (tried && (q.error === 'nothing' || !reason))) && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{err ?? (q.error === 'nothing' ? tx('اختر قطعة أو رسوم الشحن', 'Choose an item or the shipping fee') : tx('اختر السبب', 'Choose a reason'))}</p>}
      </div>
    </Sheet>
  );
}

/** −/+ with a big touch target. */
export function Stepper({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  const tx = useTx();
  const b = 'grid size-11 place-items-center rounded-xl border border-border text-lg font-bold text-fg disabled:opacity-40';
  return (
    <div role="group" aria-label={label} className="flex shrink-0 items-center gap-1">
      <button type="button" className={b} disabled={value <= 0} onClick={() => onChange(value - 1)} aria-label={tx('أنقص', 'Less')}>−</button>
      <output className="w-8 text-center text-base font-bold tabular-nums text-fg" aria-live="polite">{value}</output>
      <button type="button" className={b} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={tx('زِد', 'More')}>+</button>
    </div>
  );
}

/* ---------- Bank transfer arrived ---------- */

export function TransferSheet({ o, onClose }: { o: Order; onClose: (msg?: string) => void }) {
  const tx = useTx();
  const { who, money } = useOrderAccess();
  const [note, setNote] = useState('');
  const run = () => {
    const r = confirmTransferWithStock(o, levelsStore.get(), who, Date.now(), note);
    if (r.order === o) return;
    levelsStore.set(r.levels);
    saveOrder(r.order);
    onClose(tx('أُكّد التحويل وأصبح الطلب مدفوعًا', 'Transfer confirmed; the order is paid'));
  };
  return (
    <Sheet title={tx('تأكيد استلام التحويل', 'Confirm the transfer arrived')} onClose={() => onClose()}
      footer={<><BigButton tone="secondary" onClick={() => onClose()}>{tx('إلغاء', 'Cancel')}</BigButton><BigButton onClick={run}>{tx('أكّد الاستلام', 'Confirm received')}</BigButton></>}>
      <div className="space-y-3">
        <Alert tone="warn">{tx('أكّد فقط بعد رؤية المبلغ في كشف حسابك البنكي.', 'Confirm only after you see the money in your bank statement.')}</Alert>
        {money && <dl className="rounded-2xl border border-border px-4"><KV k={tx('المبلغ المتوقع', 'Expected amount')} strong><Money v={total(o)} /></KV></dl>}
        <label className="block space-y-1.5"><span className="text-sm font-semibold text-fg">{tx('مرجع التحويل (اختياري)', 'Transfer reference (optional)')}</span><Input dir="ltr" value={note} onChange={(e) => setNote(e.target.value.slice(0, 60))} className="h-12" /></label>
      </div>
    </Sheet>
  );
}

/* ---------- Label printer (simulated Bluetooth) ---------- */

export interface Printer { id: string; name: string }
/** The paired printer on this device (a per-viewer convenience). */
export const printerStore = createStore.key('m.orders.printer')<{ paired: Printer | null }>(() => ({ paired: null }));
const SIM_PRINTER: Printer = { id: 'SIM-BT-01', name: 'LAK Label 58 (SIM)' };

/** Pair a (simulated) Bluetooth label printer, then print to it. */
export function PrinterSheet({ onClose, onPrint }: { onClose: () => void; onPrint?: () => void }) {
  const tx = useTx();
  const p = printerStore.use();
  const [phase, setPhase] = useState<'idle' | 'search' | 'found'>(p.paired ? 'found' : 'idle');
  useEffect(() => { if (phase !== 'search') return; const t = window.setTimeout(() => setPhase('found'), 900); return () => window.clearTimeout(t); }, [phase]);
  const pair = () => { printerStore.set({ paired: SIM_PRINTER }); logAction('orders', { ar: `اقتران طابعة ملصقات (محاكاة): ${SIM_PRINTER.name}`, en: `Label printer paired (simulated): ${SIM_PRINTER.name}` }); };
  return (
    <Sheet title={tx('طابعة الملصقات', 'Label printer')} onClose={onClose}
      footer={p.paired && onPrint ? <BigButton onClick={onPrint} data-m-print-bt><Printer className="size-5" aria-hidden="true" />{tx('اطبع الآن', 'Print now')}</BigButton> : undefined}>
      <div className="space-y-4">
        <Alert tone="warn" title={tx('محاكاة', 'Simulation')}>{tx('المعاينة لا تتصل بطابعات بلوتوث حقيقية. الطابعة أدناه وهمية لتجربة الخطوات، والطباعة تُسجّل في سجل الطلب فقط. للطباعة الفعلية استخدم «افتح الملصق للطباعة».', 'The preview does not connect to real Bluetooth printers. The printer below is a stand-in to try the steps; printing is only logged on the order. To print for real, use “Open the label to print”.')}</Alert>
        {p.paired ? (
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <Bluetooth className="size-6 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <div className="min-w-0 flex-1"><p className="font-semibold text-fg"><bdi dir="ltr">{p.paired.name}</bdi></p><p className="text-xs text-muted">{tx('مقترنة بهذا الجهاز', 'Paired with this device')} · <Simulated /></p></div>
            <button type="button" className="min-h-11 px-3 text-sm font-semibold text-red-600 dark:text-red-400" onClick={() => { printerStore.set({ paired: null }); setPhase('idle'); }}>{tx('افصل', 'Forget')}</button>
          </div>
        ) : phase === 'idle' ? (
          <BigButton className="w-full flex-none" onClick={() => setPhase('search')} data-m-bt-search><Bluetooth className="size-5" aria-hidden="true" />{tx('ابحث عن طابعات قريبة', 'Search for nearby printers')}</BigButton>
        ) : phase === 'search' ? (
          <p role="status" className="rounded-2xl border border-border p-4 text-center text-sm text-muted">{tx('جارٍ البحث… (محاكاة)', 'Searching… (simulated)')}</p>
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border">
            <li className="flex items-center gap-3 px-4 py-3">
              <Printer className="size-5 shrink-0 text-muted" aria-hidden="true" />
              <span className="min-w-0 flex-1"><bdi dir="ltr" className="block truncate font-semibold text-fg">{SIM_PRINTER.name}</bdi><span className="text-xs text-muted">{tx('طابعة حرارية 58 مم · تجريبية', '58 mm thermal · test device')}</span></span>
              <button type="button" onClick={pair} data-m-bt-pair className="min-h-11 rounded-xl bg-brand-600 px-4 text-sm font-bold text-white">{tx('اقترن', 'Pair')}</button>
            </li>
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/** Record a label printed to the paired printer, the same log line the dashboard's print view writes. */
export function printToPaired(o: Order, ref: string, who: { name: string; role: string }): void {
  const cur = live(o.ref) ?? o;
  saveOrder(act(cur, 'labelPrinted', who, Date.now(), { ref }));
}

/* ---------- More actions ---------- */

export function MoreSheet({ items, onClose }: { items: { key: string; icon: typeof Printer; label: string; hint?: string; href?: string; newTab?: boolean; onClick?: () => void; tone?: 'danger' }[]; onClose: () => void }) {
  const tx = useTx();
  return (
    <Sheet title={tx('إجراءات الطلب', 'Order actions')} onClose={onClose}>
      <ul className="-mx-2 divide-y divide-border">
        {items.map((it) => {
          const Icon = it.icon;
          const body = <><Icon className={cn('size-5 shrink-0', it.tone === 'danger' ? 'text-red-600 dark:text-red-400' : 'text-muted')} aria-hidden="true" /><span className="min-w-0 flex-1"><span className={cn('block text-[15px] font-semibold', it.tone === 'danger' ? 'text-red-700 dark:text-red-400' : 'text-fg')}>{it.label}</span>{it.hint && <span className="block text-xs text-muted">{it.hint}</span>}</span></>;
          const cls = 'flex min-h-14 w-full items-center gap-3 px-2 py-2 text-start no-underline';
          return <li key={it.key}>{it.href ? <a href={it.href} target={it.newTab ? '_blank' : undefined} rel={it.newTab ? 'noopener' : undefined} className={cls} data-m-more={it.key} onClick={() => { if (!it.newTab) onClose(); }}>{body}</a> : <button type="button" className={cls} data-m-more={it.key} onClick={() => { onClose(); it.onClick?.(); }}>{body}</button>}</li>;
        })}
      </ul>
    </Sheet>
  );
}

export const ICONS = { Ban, Copy, MessageCircle, PhoneCall, Printer, RotateCcw, Truck };
