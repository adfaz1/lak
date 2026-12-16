// Order detail (`#/m/orders/<ref>`, `?act=confirm|fulfil|ship|deliver|refund|cancel|message`): state, money (by role), items,
// the customer with their history, COD confirmation with a risk hint, notes, sub-status, timeline, the order code, and a
// fixed bar with the ONE next step. Actions open bottom sheets (sheets.tsx).
import { useEffect, useState, type ReactNode } from 'react';
import {
  AlarmClock, Ban, CheckCircle2, Copy, CreditCard, ExternalLink, FileText, Hourglass, Lock, MapPin, MessageCircle, MoreHorizontal,
  PackageCheck, PhoneCall, Printer, QrCode, RotateCcw, SearchX, ShieldAlert, StickyNote, Truck, UserRound,
} from 'lucide-react';
import { useLang } from '../../../core/lang';
import { link, navigate, replace, type Route } from '../../../core/router';
import { CARRIERS, LOCATIONS, total, type LogEntry, type Order } from '../../merchant/domain';
import { addNote, entries, parcelsAt, payView, placedAt, type Activity, type Entry } from '../../merchant/ops';
import { canRefundOrder, contactOf, lineViews, moneyBreakdown, methodOf } from '../../dashboard/orders/model';
import { FulBadge, PayBadge, ShipBadge, saveOrder, useAge, useLabels, useRoleLabel } from '../../dashboard/orders/ui';
import { SubBadge, SubPicker } from '../../dashboard/orders/substatus-ui';
import { printHref } from '../../dashboard/orders/print-link';
import { qrPath } from '../../dashboard/orders/qr';
import { useHold } from '../../dashboard/apps/free/checkout-order';
import { skuPhoto } from '../../dashboard/model/media';
import { Input, useToast } from '../../../ds/kit';
import { Badge, EmptyState, Money, ProductImage, Ref, cn, toneDot, useTx, type Tone } from '../../../ds/ui';
import { BarButton, BigButton, TopBar } from '../kit';
import { codOpen, codRisk, customerHistory, mNext, orderCode, phoneDigits, type MNext, type RiskReason } from './model';
import { ActionBar, Card, CodBadge, KV, clearAct, ohrefM, useCodInfo, useCustomers, useOrderAccess, useOrders, useCod } from './ui';
import { CancelSheet, CodSheet, ICONS, MoreSheet, PrinterSheet, RefundSheet, ShipSheet, TransferSheet, WaSheet, printToPaired, printerStore } from './sheets';

type SheetId = 'cod' | 'wa' | 'cancel' | 'ship' | 'deliver' | 'refund' | 'more' | 'printer' | 'transfer' | null;
const ACTS: SheetId[] = ['cod', 'wa', 'cancel', 'ship', 'deliver', 'refund', 'transfer'];

export default function OrderDetail({ refId, route }: { refId: string; route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const age = useAge();
  const all = useOrders();
  const customers = useCustomers();
  const access = useOrderAccess();
  const codInfoOf = useCodInfo();
  const codOf = useCod();
  const hold = useHold(refId);
  const printer = printerStore.use();
  const o = all.find((x) => x.ref === refId);
  const methodName = useMethodName(o);
  const actQ = route.query.get('act');
  const initial: SheetId = actQ === 'confirm' ? 'cod' : actQ === 'message' ? 'wa' : (ACTS as string[]).includes(actQ ?? '') ? (actQ as SheetId) : null;
  const [sheet, setSheet] = useState<SheetId>(initial);
  useEffect(() => { setSheet(initial); }, [actQ, refId]); // eslint-disable-line react-hooks/exhaustive-deps
  // A notification's «جهّز» button lands on the pack screen.
  useEffect(() => { if (actQ === 'fulfil') replace(ohrefM(`${refId}/pack`)); }, [actQ, refId]);

  const back = { href: ohrefM(), label: tx('الطلبات', 'Orders') };
  if (!access.see) return (
    <><TopBar title={<Ref>#{refId}</Ref>} back={back} />
      <div className="m-4 rounded-2xl border border-border bg-surface"><EmptyState as="h2" icon={<Lock className="size-6" aria-hidden="true" />} title={tx('لا تملك صلاحية عرض الطلبات', 'You do not have access to orders')}>{tx('اطلب من مالك المتجر إضافة صلاحية الطلبات إلى دورك.', 'Ask the store owner to add orders to your role.')}</EmptyState></div></>
  );
  if (!o) return (
    <><TopBar title={tx('طلب غير موجود', 'Order not found')} back={back} />
      <div className="m-4 rounded-2xl border border-border bg-surface"><EmptyState as="h2" icon={<SearchX className="size-6" aria-hidden="true" />} title={<>{tx('لا يوجد طلب برقم ', 'No order ')}<Ref>#{refId}</Ref></>}
        action={<a href={ohrefM('', { view: 'all', q: refId.replace(/\D/g, '') || undefined })} className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-4 text-sm font-bold text-white no-underline">{tx('ابحث في الطلبات', 'Search orders')}</a>}>
        {tx('ربما الرقم غير صحيح أو أن الطلب من متجر آخر.', 'The number may be wrong, or the order belongs to another store.')}</EmptyState></div></>
  );

  const info = codInfoOf(o);
  const cod = codOf(o);
  const next = mNext(o, cod, hold);
  const m = moneyBreakdown(o);
  // Same rule as the dashboard: cancelling a paid order refunds it, so it also needs the refund permission.
  const canCancel = access.fulfil && (m.refundable === 0 || access.refund);
  const close = (msg?: string) => { setSheet(null); if (actQ) clearAct(o.ref); if (msg) toast({ tone: 'ok', text: msg }); };
  const open = (s: SheetId) => setSheet(s);
  const labelRef = o.fulfilments.filter((f) => f.ship !== 'none').at(-1)?.ref ?? (o.ship !== 'none' ? `SIM-${o.ref}-1` : null);

  const nextBtn: Partial<Record<MNext, { label: string; icon: ReactNode; run: () => void; allowed: boolean }>> = {
    codConfirm: { label: tx('أكّد الطلب', 'Confirm order'), icon: <PhoneCall className="size-5" aria-hidden="true" />, run: () => open('cod'), allowed: access.fulfil || access.contact },
    pack: { label: tx('جهّز بالمسح', 'Pack by scanning'), icon: <PackageCheck className="size-5" aria-hidden="true" />, run: () => navigate(ohrefM(`${o.ref}/pack`)), allowed: access.fulfil },
    packRest: { label: tx('جهّز المتبقي', 'Pack the rest'), icon: <PackageCheck className="size-5" aria-hidden="true" />, run: () => navigate(ohrefM(`${o.ref}/pack`)), allowed: access.fulfil },
    ship: { label: tx('سُلّم للناقل', 'Handed to carrier'), icon: <Truck className="size-5" aria-hidden="true" />, run: () => open('ship'), allowed: access.fulfil },
    deliver: { label: tx('سُلّم للعميل', 'Mark delivered'), icon: <CheckCircle2 className="size-5" aria-hidden="true" />, run: () => open('deliver'), allowed: access.fulfil },
    contact: { label: tx('راسل العميل', 'Message customer'), icon: <MessageCircle className="size-5" aria-hidden="true" />, run: () => open('wa'), allowed: access.contact },
    transfer: { label: tx('أكّد استلام التحويل', 'Confirm transfer'), icon: <CreditCard className="size-5" aria-hidden="true" />, run: () => open('transfer'), allowed: access.refund || access.fulfil },
    cancelRequest: { label: tx('راجع طلب الإلغاء', 'Review cancel request'), icon: <Ban className="size-5" aria-hidden="true" />, run: () => open('cancel'), allowed: canCancel },
    returns: { label: tx('تابع المرتجع في لوحة التحكم', 'Handle the return in the dashboard'), icon: <RotateCcw className="size-5" aria-hidden="true" />, run: () => navigate(link(`/dashboard/orders/${o.ref}`)), allowed: access.fulfil || access.refund },
    held: { label: tx('راجع الطلب في لوحة التحكم', 'Review in the dashboard'), icon: <ShieldAlert className="size-5" aria-hidden="true" />, run: () => navigate(link(`/dashboard/orders/${o.ref}`)), allowed: access.fulfil },
  };
  const primary = nextBtn[next];

  const moreItems = [
    o.pay !== 'failed' && !o.cancelled && { key: 'slip', icon: ICONS.Printer, label: tx('قائمة التعبئة للطباعة', 'Packing slip to print'), href: printHref('slip', [o.ref]), newTab: true },
    labelRef && !o.cancelled && { key: 'printer', icon: ICONS.Printer, label: printer.paired ? tx('اطبع الملصق على الطابعة', 'Print label on the printer') : tx('اربط طابعة ملصقات', 'Pair a label printer'), hint: tx('بلوتوث · محاكاة', 'Bluetooth · simulated'), onClick: () => open('printer') },
    labelRef && !o.cancelled && { key: 'label', icon: ICONS.Printer, label: tx('افتح الملصق للطباعة', 'Open the label to print'), href: printHref('label', [o.ref]), newTab: true },
    o.pay !== 'failed' && { key: 'invoice', icon: FileText, label: tx('الفاتورة الضريبية', 'Tax invoice'), href: printHref('invoice', [o.ref]), newTab: true },
    access.fulfil && next !== 'ship' && parcelsAt(o, 'label').length > 0 && { key: 'ship', icon: ICONS.Truck, label: tx('سُلّم للناقل', 'Handed to carrier'), onClick: () => open('ship') },
    access.fulfil && next !== 'deliver' && parcelsAt(o, 'transit').length > 0 && { key: 'deliver', icon: CheckCircle2, label: tx('سُلّم للعميل', 'Mark delivered'), onClick: () => open('deliver') },
    canRefundOrder(o) && (access.refund ? { key: 'refund', icon: ICONS.RotateCcw, label: tx('استرداد مبلغ', 'Refund money'), hint: tx('كامل أو جزئي', 'Full or partial'), onClick: () => open('refund') }
      : { key: 'refund-no', icon: Lock, label: tx('الاسترداد يحتاج دور المالك أو المالية', 'Refunds need the owner or finance role'), onClick: () => undefined }),
    access.contact && o.pay !== 'failed' && { key: 'wa', icon: ICONS.MessageCircle, label: tx('رسالة للعميل (واتساب)', 'Message the customer (WhatsApp)'), hint: tx('تُجهّز هنا · الإرسال محاكاة', 'Prepared here · sending simulated'), onClick: () => open('wa') },
    { key: 'copy', icon: Copy, label: tx('انسخ رقم الطلب', 'Copy order number'), onClick: () => { void navigator.clipboard?.writeText(`#${o.ref}`).catch(() => undefined); toast({ tone: 'info', text: tx(`نُسخ #${o.ref}`, `Copied #${o.ref}`) }); } },
    { key: 'dash', icon: ExternalLink, label: tx('افتحه في لوحة التحكم', 'Open in the dashboard'), href: link(`/dashboard/orders/${o.ref}`) },
    !o.cancelled && canCancel && { key: 'cancel', icon: ICONS.Ban, label: tx('ألغِ الطلب', 'Cancel order'), tone: 'danger' as const, onClick: () => open('cancel') },
  ].filter(Boolean) as Parameters<typeof MoreSheet>[0]['items'];

  return (
    <>
      <TopBar back={back} title={<span className="flex items-center gap-2"><Ref>#{o.ref}</Ref>{o.cancelled && <Badge tone="gray">{tx('ملغى', 'Cancelled')}</Badge>}</span>}
        sub={`${o.customer[lang]} · ${age(o.hoursAgo)}`}
        actions={<BarButton label={tx('إجراءات الطلب', 'Order actions')} onClick={() => open('more')} data-m-more-open><MoreHorizontal className="size-5" aria-hidden="true" /></BarButton>} />
      <div className={cn('space-y-4 pt-4', primary ? 'pb-28' : 'pb-6')} data-m-order-detail={o.ref}>
        <div className="flex flex-wrap gap-1.5 px-4" aria-label={tx('الحالة', 'Status')}>
          {o.cancelled ? <Badge tone="gray">{tx('ملغى', 'Cancelled')}</Badge> : <><PayBadge o={o} /><FulBadge o={o} /><ShipBadge o={o} /></>}
          <SubBadge o={o} /><CodBadge s={cod} />
        </div>

        <NextCard o={o} next={next} allowed={!!primary?.allowed} hold={hold} />

        {codOpen(cod) && <CodCard o={o} all={all} customers={customers} codInfo={codInfoOf} money={access.money} onConfirm={() => open('cod')} canAct={access.fulfil} />}

        <Card title={tx(`القطع (${o.items.reduce((s, i) => s + i.qty, 0)})`, `Items (${o.items.reduce((s, i) => s + i.qty, 0)})`)} id="m-h-items">
          <ul className="divide-y divide-border">
            {o.items.map((it, i) => {
              const lv = lineViews(o)[i];
              return (
                <li key={it.sku + i} className="flex items-center gap-3 py-2.5">
                  <ProductImage src={skuPhoto(it.sku)} alt={it.name[lang]} size={56} className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-fg">{it.name[lang]}</p>
                    <p className="text-xs text-muted">{it.variant && <>{it.variant[lang]} · </>}<Ref>{it.sku}</Ref></p>
                    {(lv.fulfilled > 0 || lv.refunded > 0) && <p className="text-xs text-muted" data-m-line-state>{[
                      lv.fulfilled > 0 && tx(`جُهّز ${lv.fulfilled}`, `${lv.fulfilled} fulfilled`),
                      lv.refunded - lv.refundPending > 0 && tx(`مسترد ${lv.refunded - lv.refundPending}`, `${lv.refunded - lv.refundPending} refunded`),
                      lv.refundPending > 0 && <span key="p" className="text-amber-700 dark:text-amber-300">{tx(`استرداد ${lv.refundPending} بانتظار المزوّد`, `refund of ${lv.refundPending} awaiting the provider`)}</span>,
                    ].filter(Boolean).flatMap((x, k) => (k ? [' · ', x] : [x]))}</p>}
                  </div>
                  <div className="shrink-0 text-end"><p className="text-base font-bold tabular-nums text-fg">× {it.qty}</p>{access.money && <Money v={it.unit * it.qty} className="text-xs text-muted" />}</div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title={tx('المبلغ', 'Money')} id="m-h-money">
          {access.money ? (
            <dl className="divide-y divide-border">
              <KV k={tx(`المنتجات (${m.units})`, `Items (${m.units})`)}><Money v={m.subtotal} /></KV>
              {m.discount > 0 && <KV k={<>{tx('الخصم', 'Discount')}{m.coupon && <> · <Ref>{m.coupon}</Ref></>}</>} tone="green"><span dir="ltr">−<Money v={m.discount} /></span></KV>}
              <KV k={tx('الشحن', 'Shipping')}>{m.shipping ? <Money v={m.shipping} /> : tx('مجاني', 'Free')}</KV>
              <KV k={tx('الإجمالي (شامل الضريبة)', 'Total (VAT incl.)')} strong><Money v={m.total} /></KV>
              <KV k={tx('منها ضريبة 15٪', 'of which VAT 15%')}><Money v={m.vat} /></KV>
              {m.codDue > 0 && <KV k={tx('يُحصّل عند التسليم', 'To collect on delivery')} tone="amber"><Money v={m.codDue} /></KV>}
              {m.refundPending > 0 && <KV k={tx('استرداد بانتظار المزوّد', 'Refund awaiting provider')} tone="amber"><Money v={m.refundPending} /></KV>}
              {m.refunded > 0 && <KV k={tx('مسترد', 'Refunded')} tone="red"><span dir="ltr">−<Money v={m.refunded} /></span></KV>}
              {(m.refunded > 0 || m.refundPending > 0) && <KV k={tx('الصافي', 'Net')} strong><Money v={m.net} /></KV>}
            </dl>
          ) : <p className="text-sm text-muted">{tx('المبالغ لا تظهر لدورك. يراها المالك والمالية.', 'Amounts are not shown to your role. The owner and finance see them.')}</p>}
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><CreditCard className="size-4" aria-hidden="true" />{methodName}</p>
        </Card>

        <CustomerCard o={o} all={all} customers={customers} codInfo={codInfoOf} money={access.money} showContact={access.contact || access.fulfil} />

        {access.fulfil && <Card title={tx('الحالة الفرعية', 'Sub-status')} id="m-h-sub"><SubPicker o={o} canEdit={access.fulfil && !o.cancelled} /></Card>}

        <Notes o={o} canAdd={access.note} />
        <Timeline o={o} />

        <Card title={<span className="flex items-center gap-1.5"><QrCode className="size-4 text-muted" aria-hidden="true" />{tx('رمز الطلب', 'Order code')}</span>} id="m-h-qr">
          <div className="flex items-center gap-4">
            <OrderQr text={orderCode(o)} label={tx(`رمز الطلب ${o.ref}`, `Order code ${o.ref}`)} />
            <p className="text-sm text-muted">{tx('امسحه من تبويب «امسح» ليفتح هذا الطلب. يقرأ أيضًا مرجع الملصق المطبوع ', 'Scan it from the Scan tab to open this order. Printed label references work too ')}<Ref>SIM-{o.ref}-1</Ref>.</p>
          </div>
        </Card>
      </div>

      {primary && (
        <ActionBar>
          {primary.allowed ? <BigButton onClick={primary.run} data-m-next={next}>{primary.icon}{primary.label}</BigButton>
            : <p className="flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-surface-2 px-3 text-center text-sm text-muted"><Lock className="me-1.5 size-4 shrink-0" aria-hidden="true" />{next === 'contact' ? tx('التواصل مع العميل يحتاج دورًا آخر', 'Contacting customers needs another role') : tx('هذه الخطوة تحتاج دور المالك أو التجهيز', 'This step needs the owner or fulfilment role')}</p>}
          <BigButton tone="secondary" className="flex-none px-4" onClick={() => open('more')} aria-label={tx('إجراءات أخرى', 'More actions')}><MoreHorizontal className="size-5" aria-hidden="true" /></BigButton>
        </ActionBar>
      )}

      {sheet === 'cod' && <CodSheet o={o} info={info} onClose={close} onMessage={() => setSheet('wa')} />}
      {sheet === 'wa' && <WaSheet o={o} onClose={close} />}
      {sheet === 'cancel' && canCancel && <CancelSheet o={o} cod={info} onClose={close} />}
      {sheet === 'ship' && <ShipSheet o={o} to="transit" onClose={close} />}
      {sheet === 'deliver' && <ShipSheet o={o} to="delivered" onClose={close} />}
      {sheet === 'refund' && <RefundSheet o={o} onClose={close} />}
      {sheet === 'transfer' && <TransferSheet o={o} onClose={close} />}
      {sheet === 'more' && <MoreSheet items={moreItems} onClose={() => setSheet(null)} />}
      {sheet === 'printer' && labelRef && <PrinterSheet onClose={() => setSheet(null)} onPrint={() => { printToPaired(o, labelRef, access.who); close(tx(`أُرسل الملصق ${labelRef} إلى الطابعة (محاكاة)`, `Label ${labelRef} sent to the printer (simulated)`)); }} />}
    </>
  );
}

function useMethodName(o: Order | undefined) {
  const L = useLabels();
  const tx = useTx();
  if (!o) return '';
  const m = methodOf(o);
  return m ? L.method(m) : o.pay === 'failed' ? tx('لم يكتمل الدفع', 'Not paid') : tx('دفع إلكتروني', 'Online payment');
}

export function OrderQr({ text, label, size = 96 }: { text: string; label: string; size?: number }) {
  const q = qrPath(text);
  return <svg role="img" aria-label={label} width={size} height={size} viewBox={`-2 -2 ${q.size + 4} ${q.size + 4}`} shapeRendering="crispEdges" className="shrink-0 rounded-lg bg-white" data-m-order-qr={text}><rect x="-2" y="-2" width={q.size + 4} height={q.size + 4} fill="#fff" /><path d={q.d} fill="#000" /></svg>;
}

/* ---------- Next step ---------- */

function NextCard({ o, next, allowed, hold }: { o: Order; next: MNext; allowed: boolean; hold: 'fraud' | 'cod' | null }) {
  const tx = useTx();
  const age = useAge();
  const pv = payView(o);
  const T: Record<MNext, [Tone, ReactNode, string, string]> = {
    codConfirm: ['amber', <PhoneCall className="size-5" />, tx('دفع عند الاستلام: أكّده مع العميل', 'Cash on delivery: confirm with the customer'), hold === 'cod' ? tx('تطبيق التأكيد يعلّق التجهيز حتى يؤكد العميل أو تؤكده نيابة عنه.', 'The confirmation app holds fulfilment until the customer, or you for them, confirms.') : tx('اتصل أو راسل العميل قبل الشحن لتقليل الطلبات المرفوضة عند الباب.', 'Call or message the customer before shipping to cut refusals at the door.')],
    held: ['red', <ShieldAlert className="size-5" />, tx('معلّق: طلب مشبوه', 'Held: suspicious order'), tx('طابق قاعدة في فلتر الطلبات المشبوهة. راجعه وأفرج عنه من لوحة التحكم.', 'It matched a suspicious-order rule. Review and release it in the dashboard.')],
    pack: ['brand', <PackageCheck className="size-5" />, o.hoursAgo > 24 ? tx(`متأخر: منذ ${age(o.hoursAgo)} ولم يُجهَّز`, `Late: ${age(o.hoursAgo)}, not fulfilled`) : pv === 'cod_due' ? tx('جاهز للتجهيز (عند الاستلام)', 'Ready to fulfil (cash on delivery)') : tx('مدفوع وجاهز للتجهيز', 'Paid and ready to fulfil'), tx('امسح القطع، ثم الوزن والناقل، ثم أصدر البوليصة واطبعها.', 'Scan the items, then weight and carrier, then issue and print the label.')],
    packRest: ['amber', <PackageCheck className="size-5" />, tx('مجهّز جزئيًا', 'Partly fulfilled'), tx('جهّز المتبقي من الموقع الذي فيه المخزون؛ لكل عملية بوليصة.', 'Fulfil the rest from the location holding stock; each operation has its own label.')],
    ship: ['sky', <Printer className="size-5" />, tx('صدرت البوليصة: سلّم الطرد للناقل', 'Label issued: hand the parcel to the carrier'), tx('صدور البوليصة لا يعني استلام الناقل للطرد.', 'An issued label does not mean the carrier has collected it.')],
    deliver: ['sky', <Truck className="size-5" />, tx('في الطريق مع الناقل', 'On its way with the carrier'), tx('سجّل التسليم إن كان الناقل غير مربوط.', 'Mark delivered if the carrier is not connected.')],
    contact: ['red', <CreditCard className="size-5" />, pv === 'link' ? tx('بانتظار دفع العميل عبر الرابط', 'Waiting for payment by link') : tx('الدفع لم يكتمل، لا تجهّز الطلب', 'Payment did not complete; do not fulfil'), tx('لم يُحصَّل أي مبلغ. اطلب من العميل إعادة الدفع.', 'Nothing was collected. Ask the customer to pay again.')],
    transfer: ['amber', <CreditCard className="size-5" />, tx('بانتظار التحويل البنكي', 'Awaiting the bank transfer'), tx('تحقق من وصول المبلغ ثم أكّد. لا تجهّز قبل ذلك.', 'Check the money arrived, then confirm. Do not fulfil before.')],
    cancelRequest: ['amber', <Ban className="size-5" />, tx('العميل طلب إلغاء الطلب', 'The customer asked to cancel'), o.cancelRequest?.reason ? `«${o.cancelRequest.reason}»` : tx('وافق فيُلغى ويُرد المبلغ.', 'Approve to cancel and refund.')],
    returns: ['amber', <RotateCcw className="size-5" />, tx('مرتجع مفتوح يحتاج متابعة', 'An open return needs handling'), tx('مراحل المرتجع (استلام وفحص واستبدال) في لوحة التحكم.', 'Return stages (receive, inspect, exchange) are in the dashboard.')],
    none: o.cancelled ? ['gray', <Ban className="size-5" />, tx('ملغى', 'Cancelled'), `${o.cancelled.reason}`]
      : o.refunds.some((r) => r.status === 'pending') ? ['amber', <RotateCcw className="size-5" />, tx('استرداد بانتظار مزوّد الدفع', 'Refund awaiting the payment provider'), tx('لا تخبر العميل بوصول المبلغ قبل التأكيد.', 'Do not tell the customer the money arrived until confirmed.')]
        : pv === 'verifying' ? ['amber', <Hourglass className="size-5" />, tx('الدفع بانتظار تحقق المزوّد', 'Payment pending verification'), tx('لا تجهّز حتى يؤكد المزوّد.', 'Do not fulfil until the provider confirms.')]
          : ['green', <CheckCircle2 className="size-5" />, o.pay === 'refunded' ? tx('مسترد بالكامل', 'Refunded in full') : tx('سُلّم للعميل', 'Delivered'), tx('لا شيء مطلوب منك.', 'Nothing needed from you.')],
  };
  const [tone, icon, title, hint] = T[next];
  const TINT: Record<Tone, string> = { red: 'bg-red-500/10 text-red-600 dark:text-red-400', brand: 'bg-brand-500/10 text-brand-600 dark:text-brand-300', amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300', sky: 'bg-sky-500/10 text-sky-700 dark:text-sky-300', green: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400', gray: 'bg-surface-2 text-muted' };
  const late = next === 'pack' && o.hoursAgo > 24;
  return (
    <section role="status" aria-label={tx('الخطوة التالية', 'Next step')} className="mx-4 flex items-start gap-3 rounded-2xl border border-border bg-surface p-4" data-m-next-card={next}>
      <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl', TINT[late ? 'red' : tone])} aria-hidden="true">{late ? <AlarmClock className="size-5" /> : icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted">{tx('الخطوة التالية', 'Next step')}</p>
        <p className="text-[15px] font-bold text-fg">{title}</p>
        <p className="mt-0.5 text-[13px] text-muted">{hint}</p>
        {next !== 'none' && !allowed && <p className="mt-1 text-xs text-muted">{tx('لدورك صلاحية العرض فقط هنا.', 'Your role can only view this step.')}</p>}
      </div>
    </section>
  );
}

/* ---------- COD confirmation card: history and a risk hint ---------- */

function useRiskText() {
  const tx = useTx();
  return {
    risk: { new: tx('عميل جديد', 'New customer'), low: tx('سجل جيد', 'Good record'), watch: tx('انتبه', 'Take care'), high: tx('خطر رفض مرتفع', 'High refusal risk') },
    tone: { new: 'sky', low: 'green', watch: 'amber', high: 'red' } as Record<string, Tone>,
    reason: (r: RiskReason, h: { refused: number; cancelled: number; returns: number; delivered: number; orders: number }) => ({
      firstOrder: tx('أول طلب له من متجرك', 'First order from your store'),
      refusedBefore: tx(`رفض أو لم يؤكد ${h.refused} طلب دفع عند الاستلام سابقًا`, `Refused or never confirmed ${h.refused} earlier COD orders`),
      manyCancelled: tx(`أُلغي ${h.cancelled} من ${h.orders} طلبات سابقة`, `${h.cancelled} of ${h.orders} earlier orders cancelled`),
      cancelledBefore: tx(`أُلغي له ${h.cancelled} طلب سابقًا`, `${h.cancelled} earlier order(s) cancelled`),
      returnsBefore: tx(`له ${h.returns} طلب فيه مرتجع أو استرداد`, `${h.returns} order(s) with a return or refund`),
      deliveredBefore: tx(`استلم ${h.delivered} طلبًا سابقًا`, `Received ${h.delivered} earlier order(s)`),
      highValue: tx('قيمة هذا الطلب أعلى بكثير من معتاده', 'This order is well above their usual spend'),
    })[r],
  };
}

function CodCard({ o, all, customers, codInfo, money, onConfirm, canAct }: { o: Order; all: Order[]; customers: ReturnType<typeof useCustomers>; codInfo: ReturnType<typeof useCodInfo>; money: boolean; onConfirm: () => void; canAct: boolean }) {
  const tx = useTx();
  const R = useRiskText();
  const h = customerHistory(all, o, customers, codInfo);
  const { risk, reasons } = codRisk(h, total(o));
  return (
    <section aria-label={tx('تأكيد الدفع عند الاستلام', 'Cash-on-delivery confirmation')} data-m-cod-card={risk} className="mx-4 space-y-3 rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-fg"><PhoneCall className="size-4 text-amber-700 dark:text-amber-300" aria-hidden="true" />{tx('قبل الشحن: تأكيد العميل', 'Before shipping: customer confirmation')}</p>
        <Badge tone={R.tone[risk]}>{R.risk[risk]}</Badge>
      </div>
      <ul className="space-y-1 text-[13px] text-fg">
        {reasons.map((r) => <li key={r} className="flex items-start gap-2"><span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', r === 'refusedBefore' || r === 'manyCancelled' ? 'bg-red-500' : r === 'deliveredBefore' ? 'bg-emerald-500' : 'bg-amber-500')} aria-hidden="true" />{R.reason(r, h)}</li>)}
      </ul>
      <p className="text-[11px] text-muted">{tx('تلميح من بيانات متجرك فقط (طلباته السابقة هنا)، وليس حكمًا على العميل.', 'A hint from your own store’s data only (their earlier orders here), not a judgement of the customer.')}</p>
      {canAct && <BigButton className="w-full flex-none" onClick={onConfirm}><PhoneCall className="size-5" aria-hidden="true" />{tx('أكّد أو ألغِ', 'Confirm or cancel')}</BigButton>}
      {money && h.orders > 0 && <p className="text-xs text-muted">{tx('أنفق سابقًا', 'Spent before')} <Money v={h.spent} className="font-semibold text-fg" /></p>}
    </section>
  );
}

/* ---------- Customer ---------- */

function CustomerCard({ o, all, customers, codInfo, money, showContact }: { o: Order; all: Order[]; customers: ReturnType<typeof useCustomers>; codInfo: ReturnType<typeof useCodInfo>; money: boolean; showContact: boolean }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const c = contactOf(o, customers);
  const h = customerHistory(all, o, customers, codInfo);
  const addr = o.address;
  const stat = (n: number, label: string, tone?: 'red' | 'green') => (
    <div className="rounded-xl bg-surface-2 px-2 py-2 text-center"><p className={cn('text-lg font-bold tabular-nums', tone === 'red' && n ? 'text-red-600 dark:text-red-400' : tone === 'green' && n ? 'text-emerald-700 dark:text-emerald-400' : 'text-fg')}>{n}</p><p className="text-[11px] leading-tight text-muted">{label}</p></div>
  );
  return (
    <Card title={<span className="flex items-center gap-1.5"><UserRound className="size-4 text-muted" aria-hidden="true" />{tx('العميل', 'Customer')}</span>} id="m-h-customer">
      <p className="text-[15px] font-bold text-fg">{o.customer[lang]}</p>
      {showContact && c.phone && (
        <p className="mt-1 flex items-center gap-2 text-sm text-fg">
          <bdi dir="ltr" className="tabular-nums" data-m-phone>{c.phone}</bdi>
          <button type="button" className="grid size-11 place-items-center rounded-full text-muted" aria-label={tx('انسخ الجوال', 'Copy mobile')} onClick={() => { void navigator.clipboard?.writeText(c.phone!).catch(() => undefined); toast({ tone: 'info', text: tx('نُسخ الرقم', 'Number copied') }); }}><Copy className="size-4" aria-hidden="true" /></button>
        </p>
      )}
      {showContact && c.email && <p className="truncate text-xs text-muted"><bdi dir="ltr">{c.email}</bdi></p>}
      <div className="mt-3 flex items-start gap-2 text-sm text-fg"><MapPin className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><span>{addr?.line ? <>{addr.line}<span className="text-muted"> · {addr.city[lang]}</span></> : o.city[lang]}{addr?.notes && <span className="block text-xs text-muted">{addr.notes}</span>}</span></div>
      {o.customerNote && <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-[13px] text-fg">«{o.customerNote}»</p>}
      <p className="mt-4 text-xs font-semibold text-muted">{tx('سجله في متجرك', 'Their record in your store')}</p>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5" data-m-history={`${h.orders}/${h.cancelled}/${h.refused}`}>
        {stat(h.orders, tx('طلبات سابقة', 'Earlier orders'))}
        {stat(h.delivered, tx('استلمها', 'Received'), 'green')}
        {stat(h.cancelled, tx('ملغاة', 'Cancelled'), 'red')}
        {stat(h.refused, tx('رفض عند الاستلام', 'COD refused'), 'red')}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{h.returns > 0 && tx(`${h.returns} فيها مرتجع/استرداد · `, `${h.returns} with returns/refunds · `)}{money && h.orders > 0 && <>{tx('أنفق ', 'Spent ')}<Money v={h.spent} className="font-semibold text-fg" /></>}</span>
        {h.orders > 0 && <a className="min-h-11 content-center font-semibold text-brand-700 no-underline dark:text-brand-300" href={ohrefM('', { view: 'all', q: c.phone ? phoneDigits(c.phone).replace(/^966/, '0') : o.customer[lang] })}>{tx(`كل طلباته (${h.orders + 1})`, `All their orders (${h.orders + 1})`)}</a>}
      </div>
    </Card>
  );
}

/* ---------- Notes ---------- */

function Notes({ o, canAdd }: { o: Order; canAdd: boolean }) {
  const tx = useTx();
  const { who } = useOrderAccess();
  const [text, setText] = useState('');
  const notes = [...(o.notes ?? [])].reverse();
  return (
    <Card title={<span className="flex items-center gap-1.5"><StickyNote className="size-4 text-muted" aria-hidden="true" />{tx('ملاحظات داخلية', 'Internal notes')}</span>} id="m-h-notes">
      {!notes.length && <p className="text-xs text-muted">{tx('لا ملاحظات بعد. لا يراها العميل.', 'No notes yet. Never shown to the customer.')}</p>}
      <ul className="space-y-2" data-m-notes>
        {notes.map((n) => <li key={n.id} className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-fg">{n.text}<span className="mt-0.5 block text-xs text-muted">{n.by === 'system' ? tx('النظام', 'System') : n.by} · <When at={n.at} /></span></li>)}
      </ul>
      {canAdd && (
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; saveOrder(addNote(o, text, who, Date.now())); setText(''); }}>
          <Input value={text} onChange={(e) => setText(e.target.value.slice(0, 280))} placeholder={tx('اكتب ملاحظة للفريق', 'Write a note for the team')} aria-label={tx('ملاحظة جديدة', 'New note')} className="h-12 flex-1" />
          <button type="submit" disabled={!text.trim()} className="min-h-12 rounded-2xl border border-border px-4 text-sm font-bold text-fg disabled:opacity-50">{tx('أضف', 'Add')}</button>
        </form>
      )}
    </Card>
  );
}

function When({ at }: { at: number }) {
  const { lang } = useLang();
  return <time dateTime={new Date(at).toISOString()}>{new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' }).format(at)}</time>;
}

/* ---------- Timeline ---------- */

const LOG_T: Record<LogEntry['kind'], [Tone, string, string]> = {
  created: ['green', 'استُلم الطلب', 'Order placed'], payFailed: ['red', 'لم يكتمل الدفع', 'Payment not completed'], labelIssued: ['sky', 'صدرت البوليصة', 'Label issued'],
  labelFailed: ['red', 'لم تصدر البوليصة: الناقل لم يستجب', 'Label not issued: carrier did not respond'], confirmed: ['green', 'أُكّد الطلب', 'Order confirmed'],
  slipPrinted: ['gray', 'طُبعت قائمة التعبئة', 'Packing slip printed'], partialFulfilled: ['sky', 'جُهّز وصدرت بوليصة', 'Fulfilled, label issued'],
  refundRequested: ['amber', 'طُلب استرداد', 'Refund requested'], refundConfirmed: ['green', 'أكد المزوّد الاسترداد', 'Provider confirmed refund'],
  refundFailed: ['red', 'رفض المزوّد الاسترداد', 'Provider declined refund'], restocked: ['gray', 'أُعيد للمخزون', 'Restocked'],
};
const ACT_T: Partial<Record<Activity['kind'], [Tone, string, string]>> = {
  manualCreated: ['gray', 'طلب يدوي', 'Manual order'], confirmUndone: ['gray', 'تراجع عن التأكيد', 'Confirmation undone'], cancelled: ['red', 'أُلغي الطلب', 'Order cancelled'],
  cancelRequested: ['amber', 'طلب العميل الإلغاء', 'Customer asked to cancel'], cancelDeclined: ['gray', 'رُفض طلب الإلغاء', 'Cancel request declined'], labelVoided: ['gray', 'أُلغيت البوليصة لدى الناقل', 'Label voided'],
  shipped: ['sky', 'سُلّم للناقل', 'Handed to the carrier'], delivered: ['green', 'سُلّم للعميل', 'Delivered'], codCollected: ['green', 'حُصّل الدفع عند الاستلام', 'COD collected'],
  noteAdded: ['gray', 'ملاحظة داخلية', 'Internal note'], messageCopied: ['gray', 'نُسخت رسالة للعميل', 'Customer message copied'], invoicePrinted: ['gray', 'طُبعت الفاتورة', 'Invoice printed'],
  labelPrinted: ['gray', 'طُبعت البوليصة', 'Label printed'], tagAdded: ['gray', 'أُضيف وسم', 'Tag added'], tagRemoved: ['gray', 'حُذف وسم', 'Tag removed'], assigned: ['gray', 'تغيّر المسؤول', 'Assignee changed'],
  stockReserved: ['brand', 'حُجز في المخزون', 'Stock reserved'], stockReleased: ['gray', 'أُطلق الحجز', 'Stock released'], stockShipped: ['gray', 'خرج من المخزون', 'Stock shipped'],
  returnRequested: ['amber', 'طُلب إرجاع', 'Return requested'], returnApproved: ['sky', 'وُوفق على المرتجع', 'Return approved'], returnRejected: ['gray', 'رُفض المرتجع', 'Return rejected'],
  returnReceived: ['sky', 'استُلم المرتجع', 'Return received'], returnInspected: ['sky', 'فُحص المرتجع', 'Return inspected'], returnRefunded: ['amber', 'قُرر رد مبلغ المرتجع', 'Return refund decided'],
  transferConfirmed: ['green', 'أُكّد التحويل البنكي', 'Bank transfer confirmed'], customerMessaged: ['brand', 'رسالة للعميل', 'Message to the customer'],
  subStatusSet: ['brand', 'تغيّرت الحالة الفرعية', 'Sub-status changed'], subStatusCleared: ['gray', 'أُزيلت الحالة الفرعية', 'Sub-status removed'], orderEdited: ['brand', 'عُدّل الطلب', 'Order edited'],
};
function Timeline({ o }: { o: Order }) {
  const tx = useTx();
  const { lang } = useLang();
  const roleLabel = useRoleLabel();
  const [allRows, setAllRows] = useState(false);
  const list = entries(o, Date.now()).reverse();
  const shown = allRows ? list : list.slice(0, 8);
  const row = (x: Entry): [Tone, ReactNode] => {
    if (x.source === 'log') {
      const e = x.e; const [tone, ar, en] = LOG_T[e.kind];
      const extra = [e.carrier && CARRIERS[e.carrier].name[lang], e.loc && LOCATIONS[e.loc][lang], e.units && tx(`${e.units} قطع`, `${e.units} items`)].filter(Boolean).join(' · ');
      return [tone, <>{tx(ar, en)}{extra && ` · ${extra}`}{e.amount ? <> · <Money v={e.amount} /></> : null}{e.ref && <> · <Ref>{e.ref}</Ref></>}</>];
    }
    const a = x.a; const t = ACT_T[a.kind] ?? ['gray', a.kind, a.kind];
    const text = a.kind === 'subStatusSet' || a.kind === 'subStatusCleared' ? a.text?.split('|')[lang === 'ar' ? 0 : 1] : a.kind === 'customerMessaged' || a.kind === 'messageCopied' ? undefined : a.text;
    return [t[0], <>{tx(t[1], t[2])}{text && ` · ${text}`}{a.amount ? <> · <Money v={a.amount} /></> : null}{a.ref && <> · <Ref>{a.ref}</Ref></>}</>];
  };
  const actor = (x: Entry) => (x.actor === 'system' ? tx('النظام', 'System') : x.actor === 'customer' ? tx('العميل', 'Customer') : x.actor === 'you' ? tx('أنت', 'You') : x.actor);
  return (
    <Card title={tx('السجل', 'Activity log')} id="m-h-log" action={<span className="text-xs text-muted">{tx('الأحدث أولًا', 'Newest first')}</span>}>
      <ol data-m-timeline>
        {shown.map((x, k, arr) => {
          const [tone, t] = row(x);
          return (
            <li key={`${x.source}${x.i}`} className="relative flex gap-3 pb-3 last:pb-0">
              {k < arr.length - 1 && <span className="absolute bottom-0 start-[5px] top-4 w-px bg-border" aria-hidden="true" />}
              <span className={cn('relative mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-surface', toneDot[tone])} aria-hidden="true" />
              <div className="min-w-0 flex-1"><p className="text-sm text-fg">{t}</p><p className="text-xs text-muted">{actor(x)}{x.role && !['system', 'customer', 'rule', ''].includes(x.role) && ` (${roleLabel(x.role)})`} · <When at={x.at} /></p></div>
            </li>
          );
        })}
      </ol>
      {list.length > 8 && <button type="button" className="mt-2 min-h-11 text-sm font-semibold text-brand-700 dark:text-brand-300" onClick={() => setAllRows((v) => !v)}>{allRows ? tx('اعرض أقل', 'Show less') : tx(`كل السجل (${list.length})`, `Full log (${list.length})`)}</button>}
      <p className="mt-2 text-[11px] text-muted">{tx('بدأ الطلب', 'Order placed')} <When at={placedAt(o, Date.now())} /></p>
    </Card>
  );
}
