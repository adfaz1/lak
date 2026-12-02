// What the checkout & orders free apps add to an order in the dashboard: the hold (suspicious order, COD awaiting
// confirmation) with the actions that lift it, the delivery slot, gift wrap and the round-up donation; the packing-slip
// line; and the fulfilment guard. Each is one small component dropped into the orders section's own pages.
import { useEffect, useState } from 'react';
import { CalendarClock, Gift, HandHeart, ShieldAlert, ShieldCheck, PhoneCall, XCircle, Hourglass } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, InfoHint, Money, cn, useTx } from '../../../../ds/ui';
import { Alert, Input, Modal, Simulated } from '../../../../ds/kit';
import { testStore } from '../../../merchant/stores';
import type { Order } from '../../../merchant/domain';
import { orderPerms } from '../../orders/model';
import { useActor } from '../../orders/ui';
import { freeAppsStore } from './registry';
import { REASON_TEXT, cancelFraud, codByStaff, holdOf, orderAppsStore, releaseFraud, sweepCod } from './checkout-apps';
import { leftOf } from './codconfirm-model';

const fmtDay = (key: string, lang: 'ar' | 'en') => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Riyadh' }).format(Date.parse(`${key.split('|')[0]}T12:00:00+03:00`));

/** Is fulfilment of this order held by an app now? */
export function useHold(ref: string): 'fraud' | 'cod' | null {
  const rec = orderAppsStore.use()[ref];
  const apps = freeAppsStore.use();
  return holdOf(rec, apps);
}

/** Inside the fulfil dialog: why it cannot go ahead and where to lift the hold. */
export function FulfilHold({ refId }: { refId: string }) {
  const tx = useTx();
  const hold = useHold(refId);
  if (!hold) return null;
  return (
    <Alert tone="warn" title={hold === 'fraud' ? tx('الطلب معلّق للمراجعة', 'This order is held for review') : tx('بانتظار تأكيد العميل', 'Awaiting the customer’s confirmation')}>
      {hold === 'fraud' ? tx('طابق قاعدة في فلتر الطلبات المشبوهة. راجعه وأفرج عنه من صفحة الطلب قبل التجهيز.', 'It matched a suspicious-order rule. Review and release it on the order page before fulfilling.') : tx('طلب دفع عند الاستلام لم يؤكده العميل بعد. أكّده نيابة عنه من صفحة الطلب إن تواصلت معه.', 'A cash-on-delivery order the customer has not confirmed yet. Confirm it for them on the order page if you reached them.')}
    </Alert>
  );
}

/** Order page card: hold and its actions, slot, wrap, donation. Nothing when no app touched the order. */
export function OrderAppsCard({ o }: { o: Order }) {
  const tx = useTx();
  const { lang } = useLang();
  const rec = orderAppsStore.use()[o.ref];
  const apps = freeAppsStore.use();
  const perms = orderPerms(testStore.use().role);
  const who = useActor();
  const [dialog, setDialog] = useState<'release' | 'cancel' | 'codYes' | 'codNo' | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => { sweepCod(); }, []);
  if (!rec) return null;
  const hold = holdOf(rec, apps);
  const can = perms.fulfil;
  const now = Date.now();
  const rows = [
    rec.slot && <li key="slot" className="flex items-start gap-2"><CalendarClock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><span><b>{tx('موعد التوصيل', 'Delivery slot')}</b> · {fmtDay(rec.slot.key, lang)} · <bdi dir="ltr" className="tabular-nums">{rec.slot.from}–{rec.slot.to}</bdi></span></li>,
    rec.wrap !== undefined && rec.wrap > 0 && <li key="wrap" className="flex items-start gap-2"><Gift className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><span><b>{tx('تغليف هدية', 'Gift wrap')}</b> · <Money v={rec.wrap} />{o.gift?.message && <span className="block text-muted">«{o.gift.message}»</span>}</span></li>,
    rec.donation && <li key="don" className="flex items-start gap-2"><HandHeart className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><span><b>{tx('تبرع', 'Donation')}</b> · <Money v={rec.donation.amount} /> {tx(`لـ«${rec.donation.charity}»`, `to “${rec.donation.charity}”`)}<span className="block text-xs text-muted">{tx('حُصّل مع الطلب، خارج الإيرادات والضريبة، ويُحوَّل للجهة.', 'Collected with the order, outside revenue and VAT, passed on to the charity.')}</span></span></li>,
  ].filter(Boolean);
  if (!hold && !rows.length && !rec.fraud && !rec.cod) return null;
  const close = () => { setDialog(null); setNote(''); };
  const fraudDone = rec.fraud && rec.fraud.state !== 'held' ? (rec.fraud.state === 'released' ? tx(`أُفرج عنه بعد المراجعة (${rec.fraud.by})`, `Released after review (${rec.fraud.by})`) : tx('أُلغي كطلب مشبوه', 'Cancelled as suspicious')) : null;
  const codDone = rec.cod && rec.cod.state !== 'pending' ? { confirmed: tx('أكّده العميل', 'Confirmed by the customer'), declined: tx('رفضه العميل وأُلغي', 'Declined by the customer and cancelled'), expired: tx('أُلغي تلقائيًا: لم يؤكد في المهلة', 'Auto-cancelled: not confirmed in time') }[rec.cod.state] + (rec.cod.state === 'confirmed' && rec.cod.by && rec.cod.by !== 'customer' ? tx(` (نيابة عنه: ${rec.cod.by})`, ` (for them: ${rec.cod.by})`) : '') : null;
  return (
    <Card aria-labelledby="h-oapps" className={cn(hold && 'border-amber-500/40')}>
      <CardHeader id="h-oapps" title={tx('من تطبيقاتك المجانية', 'From your free apps')} hint={<InfoHint>{tx('ما أضافته تطبيقات إتمام الطلب لهذا الطلب.', 'What your checkout apps added to this order.')}</InfoHint>} />
      <div className="space-y-3 px-5 pb-5 text-sm">
        {hold === 'fraud' && rec.fraud && (
          <div className="space-y-2 rounded-xl bg-amber-500/10 p-3">
            <p className="flex items-center gap-2 font-semibold text-fg"><ShieldAlert className="size-4 text-amber-700 dark:text-amber-300" aria-hidden="true" />{tx('معلّق: طلب مشبوه', 'Held: suspicious order')}</p>
            <ul className="flex flex-wrap gap-1.5">{rec.fraud.reasons.map((r) => <li key={r}><Badge tone="amber">{REASON_TEXT[r][lang]}</Badge></li>)}</ul>
            <p className="text-xs text-muted">{tx('لا يُجهَّز حتى تراجعه.', 'It won’t be fulfilled until you review it.')} <a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/dashboard/apps/free/fraud')}>{tx('القواعد', 'Rules')}</a></p>
            {can && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => setDialog('release')}><ShieldCheck className="size-4" aria-hidden="true" />{tx('أفرج عنه', 'Release')}</Button><Button size="sm" variant="secondary" onClick={() => setDialog('cancel')}><XCircle className="size-4" aria-hidden="true" />{tx('ألغِ الطلب', 'Cancel order')}</Button></div>}
          </div>
        )}
        {hold === 'cod' && rec.cod && (
          <div className="space-y-2 rounded-xl bg-sky-500/10 p-3">
            <p className="flex items-center gap-2 font-semibold text-fg"><Hourglass className="size-4 text-sky-700 dark:text-sky-300" aria-hidden="true" />{tx('بانتظار تأكيد العميل', 'Awaiting customer confirmation')}<Simulated /></p>
            <p className="text-xs text-muted">{rec.cod.autoCancel ? tx(`يُلغى تلقائيًا بعد ${leftOf(rec.cod, now).h} س ${leftOf(rec.cod, now).m} د دون تأكيد.`, `Auto-cancels in ${leftOf(rec.cod, now).h} h ${leftOf(rec.cod, now).m} min without a confirmation.`) : tx('يبقى معلّقًا حتى يؤكد العميل أو تتصرف.', 'It stays held until the customer confirms or you act.')}</p>
            {can && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => setDialog('codYes')}><PhoneCall className="size-4" aria-hidden="true" />{tx('أكّد نيابة عنه', 'Confirm for them')}</Button><Button size="sm" variant="secondary" onClick={() => setDialog('codNo')}><XCircle className="size-4" aria-hidden="true" />{tx('ألغِ الطلب', 'Cancel order')}</Button></div>}
          </div>
        )}
        {(fraudDone || codDone) && <p className="text-xs text-muted">{[fraudDone, codDone].filter(Boolean).join(' · ')}</p>}
        {rows.length > 0 && <ul className="space-y-2">{rows}</ul>}
      </div>
      {dialog && (
        <Modal
          title={dialog === 'release' ? tx(`الإفراج عن #${o.ref}`, `Release #${o.ref}`) : dialog === 'codYes' ? tx(`تأكيد #${o.ref} نيابة عن العميل`, `Confirm #${o.ref} for the customer`) : tx(`إلغاء #${o.ref}`, `Cancel #${o.ref}`)}
          description={dialog === 'release' ? tx('يصبح جاهزًا للتجهيز، ويُسجَّل في سجل الطلب باسمك.', 'It becomes ready to fulfil; logged on the order under your name.') : dialog === 'codYes' ? tx('استخدمه إن أكّد لك العميل بالهاتف أو الرسائل.', 'Use it when the customer confirmed by phone or message.') : tx('يُلغى الطلب ويعود المخزون، ويُطلب استرداد أي مبلغ مدفوع.', 'The order is cancelled, stock returns, and any amount paid is refunded.')}
          onClose={close}
          footer={<><Button variant="secondary" onClick={close}>{tx('رجوع', 'Back')}</Button>
            <Button variant={dialog === 'cancel' || dialog === 'codNo' ? 'danger' : 'primary'} onClick={() => {
              if (dialog === 'release') releaseFraud(o.ref, who, note);
              else if (dialog === 'cancel') cancelFraud(o.ref, who, note);
              else codByStaff(o.ref, dialog === 'codYes', who);
              close();
            }}>{dialog === 'release' ? tx('أفرج عنه', 'Release') : dialog === 'codYes' ? tx('أكّد', 'Confirm') : tx('ألغِ الطلب', 'Cancel order')}</Button></>}>
          {(dialog === 'release' || dialog === 'cancel') && <label className="block space-y-1.5 text-sm"><span className="font-medium text-fg">{tx('ملاحظة (اختيارية)', 'Note (optional)')}</span><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} /></label>}
        </Modal>
      )}
    </Card>
  );
}

/** Packing slip: the delivery slot and the wrap instruction, printed for the packer. */
export function SlipAppsNote({ o }: { o: Order }) {
  const { lang } = useLang();
  const rec = orderAppsStore.get()[o.ref];
  if (!rec || (!rec.slot && !rec.wrap)) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-3 rounded border border-neutral-400 px-3 py-2 text-[12px]">
      {rec.slot && <p><b>{lang === 'ar' ? 'موعد التوصيل: ' : 'Delivery slot: '}</b>{fmtDay(rec.slot.key, lang)} <bdi dir="ltr">{rec.slot.from}–{rec.slot.to}</bdi></p>}
      {!!rec.wrap && <p><b>{lang === 'ar' ? '☐ غلّفه كهدية' : '☐ Gift wrap'}</b>{o.gift?.message ? (lang === 'ar' ? ' وأرفق بطاقة الرسالة' : ' and add the message card') : ''}</p>}
    </div>
  );
}
