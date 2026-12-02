// The checkout & orders free apps in the online store (each only when installed and on): gift wrap at a fee, round-up
// donation, delivery slot picker, minimum order message and block, what the order page shows afterwards, and the
// cash-on-delivery confirmation page reached by the (simulated) link `#/store/confirm/<ref>?k=<token>`.
import { useEffect, type ReactNode } from 'react';
import { CalendarClock, CheckCircle2, Gift, HandHeart, MessageSquare, PackageX, ShieldCheck } from 'lucide-react';
import { Button, LinkButton, cn, useTx } from '../../../../ds/ui';
import { Alert } from '../../../../ds/kit';
import { ordersStore } from '../../../merchant/stores';
import { total } from '../../../merchant/domain';
import { stripAddOns, type Totals } from '../../../storefront/domain';
import { checkoutStore } from '../../../storefront/state';
import { PANEL, SimNote, WRAP, H1, to, useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { countShown } from './store-runtime';
import {
  addOnsFor, checkoutPickStore, codAnswer, isLive, minOf, orderAppsStore, pickFor, roundOf, roundOn, setPick, slotsAsked, slotsOf, sweepCod, wrapOf,
} from './checkout-apps';
import { applyAddOns } from '../../../storefront/domain';
import { minCheck, type MinCheck } from './minorder-model';
import { roundUp } from './roundup-model';
import { bookedCounts, choiceState, openDays } from './slots-model';
import { leftOf } from './codconfirm-model';

const dayName = (date: string, lang: 'ar' | 'en') => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Riyadh' }).format(Date.parse(`${date}T12:00:00+03:00`));

/** Checkout totals with the gift-wrap fee and the round-up donation the shopper chose. */
export function useAddOnTotals(base: Totals, ships: boolean): Totals {
  const apps = freeAppsStore.use();
  const co = checkoutStore.use();
  const pick = checkoutPickStore.use();
  return applyAddOns(base, addOnsFor(base, { gift: co.gift, sid: co.sessionId, ships, cod: co.method === 'cod' }, apps, pick));
}

/** The checkout's gift tick: «Gift wrap it (+fee)» when the gift-wrap app is on, else the store's own label. */
export function GiftWrapLabel({ children, ships }: { children: ReactNode; ships: boolean }) {
  const tx = useTx();
  const { m } = useS();
  const apps = freeAppsStore.use();
  if (!isOn(apps, 'giftwrap') || !ships) return <>{children}</>;
  const w = wrapOf(apps);
  return (
    <span className="min-w-0" data-free-app="giftwrap">
      <span className="font-medium">{tx('غلّفه كهدية', 'Gift wrap it')}</span> <span className="text-muted">{w.fee ? `(+${m(w.fee)})` : tx('(مجانًا)', '(free)')}</span>
      <span className="block text-xs text-muted">{w.note.trim() || tx('نغلّفه ونطبع رسالتك على بطاقة، والفاتورة داخل الطرد بلا أسعار.', 'We wrap it and print your message on a card; no prices inside the parcel.')}</span>
    </span>
  );
}
/** Longest gift message: the gift-wrap app's limit when on, else the store's default. */
export function useGiftMax(fallback: number): number {
  const apps = freeAppsStore.use();
  return isOn(apps, 'giftwrap') ? wrapOf(apps).maxChars : fallback;
}

/** «Round up to X for <charity>»: only when the app is on, a charity is named and there is something to round. */
export function RoundUpOption({ totals }: { totals: Totals }) {
  const tx = useTx();
  const { m } = useS();
  const apps = freeAppsStore.use();
  const co = checkoutStore.use();
  const pick = pickFor(co.sessionId, checkoutPickStore.use());
  if (!roundOn(apps) || co.method === 'cod') return null;
  const r = roundOf(apps);
  const before = stripAddOns(totals).total + (totals.wrap ?? 0);
  const d = roundUp(before, r.step);
  if (!d) return null;
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-4', pick.roundup ? 'border-brand-600 bg-brand-500/[.04]' : 'border-border')} data-free-app="roundup">
      <input type="checkbox" className="mt-0.5 size-[18px] shrink-0 accent-brand-600" checked={pick.roundup} onChange={(e) => setPick(co.sessionId, { roundup: e.target.checked })} />
      <span className="min-w-0 flex-1 text-sm">
        <span className="flex items-center gap-1.5 font-semibold"><HandHeart className="size-4 shrink-0 text-brand-600" aria-hidden="true" />{tx(`قرّب المبلغ إلى ${m(before + d)} وتبرّع بـ ${m(d)}`, `Round up to ${m(before + d)} and give ${m(d)}`)}</span>
        <span className="mt-0.5 block text-[13px] text-muted">{tx(`لصالح «${r.charity.trim()}». التبرع خارج ضريبة القيمة المضافة ويُحوَّل للجهة كاملًا.`, `To “${r.charity.trim()}”. The donation carries no VAT and goes to the charity in full.`)}</span>
      </span>
    </label>
  );
}

/** Standing bookings per slot, live. */
function useBooked() {
  const recs = orderAppsStore.use();
  const orders = ordersStore.use();
  return bookedCounts(Object.values(recs), (ref) => isLive(ref, orders));
}

/** Delivery day and window picker inside the delivery step. Full windows are shown disabled. */
export function SlotPicker({ shipId, tried, earliest }: { shipId?: string; tried: boolean; /** The delivery method's first possible day (epoch ms). */ earliest?: number }) {
  const tx = useTx();
  const { lang } = useS();
  const apps = freeAppsStore.use();
  const co = checkoutStore.use();
  const pick = pickFor(co.sessionId, checkoutPickStore.use());
  const booked = useBooked();
  if (!slotsAsked(true, shipId, apps)) return null;
  const s = slotsOf(apps);
  const now = Date.now();
  const days = openDays(s, now, booked, earliest);
  const state = choiceState(s, pick.slot, now, booked, earliest);
  const err = (tried || pick.slot) && state !== 'ok' && (s.required || pick.slot) ? (state === 'none' ? tx('اختر موعد التوصيل', 'Choose a delivery time') : state === 'full' ? tx('امتلأت هذه الفترة، اختر غيرها', 'That window just filled up; choose another') : tx('لم تعد هذه الفترة متاحة، اختر غيرها', 'That window is no longer available; choose another')) : null;
  return (
    <fieldset className="space-y-3 border-t border-border pt-5" data-free-app="slots" aria-describedby={err ? 'sf-slot-err' : undefined}>
      <legend id="sf-slot-h" tabIndex={-1} className="flex items-center gap-2 text-[15px] font-semibold focus:outline-none"><CalendarClock className="size-4 text-muted" aria-hidden="true" />{tx('موعد التوصيل', 'Delivery time')}{!s.required && <span className="text-xs font-normal text-muted">{tx('(اختياري)', '(optional)')}</span>}</legend>
      {!days.length ? <p className="text-sm text-muted">{tx('لا مواعيد متاحة في الأيام القادمة؛ سنتواصل معك لتحديد الموعد.', 'No times are open in the coming days; we will contact you to arrange one.')}</p> : days.map((d) => (
        <div key={d.date} className="space-y-2">
          <p className="text-[13px] font-semibold">{dayName(d.date, lang)}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {d.windows.map((w) => (
              <label key={w.key} className={cn('flex cursor-pointer flex-col rounded-xl border border-border bg-surface px-3 py-2 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-500/[.04] has-[:checked]:ring-1 has-[:checked]:ring-brand-600', w.full && 'cursor-not-allowed opacity-55')}>
                <span className="flex items-center gap-2"><input type="radio" name="sf-slot" className="size-4 accent-brand-600" disabled={w.full} checked={pick.slot === w.key} onChange={() => setPick(co.sessionId, { slot: w.key })} />
                  <bdi dir="ltr" className="font-semibold tabular-nums">{w.from}–{w.to}</bdi></span>
                <span className={cn('ps-6 text-xs', w.full ? 'font-medium text-red-700 dark:text-red-400' : 'text-muted')}>{w.full ? tx('ممتلئة', 'Full') : w.left <= 3 ? tx(`بقي ${w.left}`, `${w.left} left`) : tx('متاحة', 'Available')}</span>
              </label>
            ))}
          </div>
        </div>
      ))}
      {err && <p id="sf-slot-err" role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{err}</p>}
    </fieldset>
  );
}

/** What still blocks checkout from these apps (minimum order, required slot), read live. */
export function checkoutAppsBlock(ctx: { goods: number; qty: number; ships: boolean; shipId?: string; earliest?: number }): 'min' | 'slot' | null {
  const apps = freeAppsStore.get();
  if (isOn(apps, 'minorder') && !minCheck(minOf(apps), ctx.goods, ctx.qty).ok) return 'min';
  if (slotsAsked(ctx.ships, ctx.shipId, apps)) {
    const s = slotsOf(apps);
    const pick = pickFor(checkoutStore.get().sessionId);
    const st = choiceState(s, pick.slot, Date.now(), bookedCounts(Object.values(orderAppsStore.get()), (ref) => isLive(ref)), ctx.earliest);
    if (st !== 'ok' && (s.required || pick.slot)) {
      if (st !== 'none' || openDays(s, Date.now(), {}, ctx.earliest).length) return 'slot';
    }
  }
  return null;
}

/** The minimum-order check for a bag, or null when the app is off or the bag is empty. */
export function useMinOrder(goods: number, qty: number): MinCheck | null {
  const apps = freeAppsStore.use();
  if (!isOn(apps, 'minorder') || qty === 0) return null;
  return minCheck(minOf(apps), goods, qty);
}

/** «Add X more to order»: in the bag and at the top of checkout. */
export function MinOrderNote({ goods, qty, place }: { goods: number; qty: number; place: 'bag' | 'checkout' }) {
  const tx = useTx();
  const { m } = useS();
  const c = useMinOrder(goods, qty);
  const apps = freeAppsStore.use();
  useEffect(() => { if (c && !c.ok) countShown('minorder', `min:${place}:${goods}:${qty}`); });
  if (!c || c.ok) return null;
  const s = minOf(apps);
  const need = [c.amountLeft > 0 ? tx(`أضف ${m(c.amountLeft)}`, `add ${m(c.amountLeft)}`) : '', c.qtyLeft > 0 ? tx(`${c.qtyLeft} ${c.qtyLeft === 1 ? 'قطعة' : 'قطع'}`, `${c.qtyLeft} more ${c.qtyLeft === 1 ? 'item' : 'items'}`) : ''].filter(Boolean).join(tx(' و', ' and '));
  const rule = [s.amount ? tx(`${m(s.amount)} للمنتجات`, `${m(s.amount)} of products`) : '', s.qty ? tx(`${s.qty} قطع`, `${s.qty} items`) : ''].filter(Boolean).join(tx(' و', ' and '));
  return (
    <div id={place === 'checkout' ? 'sf-min' : undefined} tabIndex={-1} className="focus:outline-none" data-free-app="minorder">
      <Alert tone="warn" title={tx(`الحد الأدنى للطلب ${rule}`, `The minimum order is ${rule}`)}>
        {tx(`${need} لإتمام الطلب.`, `${need.charAt(0).toUpperCase()}${need.slice(1)} to check out.`)}{place === 'checkout' && <> <a href={to('/c/all')} className="font-semibold underline underline-offset-2">{tx('تابع التسوق', 'Keep shopping')}</a></>}
      </Alert>
    </div>
  );
}

/** After the order: the delivery slot, the donation, and the COD confirmation (with the simulated link). */
export function OrderAppsNote({ reference }: { reference: string }) {
  const tx = useTx();
  const { lang, m } = useS();
  const rec = orderAppsStore.use()[reference];
  const apps = freeAppsStore.use();
  ordersStore.use();
  if (!rec) return null;
  const items: ReactNode[] = [];
  if (rec.slot) items.push(<p key="slot" className="flex items-start gap-2"><CalendarClock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><span>{tx('موعد التوصيل: ', 'Delivery time: ')}<b>{dayName(rec.slot.key.split('|')[0], lang)}</b> · <bdi dir="ltr" className="tabular-nums">{rec.slot.from}–{rec.slot.to}</bdi></span></p>);
  if (rec.wrap) items.push(<p key="wrap" className="flex items-start gap-2"><Gift className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><span>{tx('سنغلّف طلبك كهدية', 'We will gift wrap your order')}</span></p>);
  if (rec.donation) items.push(<p key="don" className="flex items-start gap-2"><HandHeart className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><span>{tx(`شكرًا لتبرعك بـ ${m(rec.donation.amount)} لصالح «${rec.donation.charity}»`, `Thank you for giving ${m(rec.donation.amount)} to “${rec.donation.charity}”`)}</span></p>);
  const cod = rec.cod;
  return (
    <>
      {cod && cod.state === 'pending' && isOn(apps, 'codconfirm') && (
        <div data-free-app="codconfirm"><Alert tone="info" title={tx('أكّد طلبك ليبدأ تجهيزه', 'Confirm your order so we can prepare it')}>
          <p>{tx(`أرسلنا لك رابط تأكيد. لن نجهّز الطلب قبل تأكيدك${cod.autoCancel ? `، ويُلغى إن لم تؤكده خلال ${leftOf(cod, Date.now()).h} ساعة` : ''}.`, `We sent you a confirmation link. We won’t prepare the order before you confirm${cod.autoCancel ? `; it is cancelled if not confirmed within ${leftOf(cod, Date.now()).h} h` : ''}.`)}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2"><LinkButton size="sm" href={to(`/confirm/${reference}`, { k: cod.token })}><MessageSquare className="size-4" aria-hidden="true" />{tx('افتح رابط التأكيد', 'Open the confirmation link')}</LinkButton><SimNote>{tx('الرسالة محاكاة: الرابط يظهر هنا بدل وصوله برسالة نصية.', 'Simulated message: the link shows here instead of arriving by text.')}</SimNote></div>
        </Alert></div>
      )}
      {cod && cod.state === 'confirmed' && <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-4" aria-hidden="true" />{tx('أكّدت طلبك. نجهّزه الآن.', 'You confirmed your order. We are preparing it.')}</p>}
      {items.length > 0 && <div className={cn(PANEL, 'space-y-2 p-4 text-sm')}>{items}</div>}
    </>
  );
}

/** `#/store/confirm/<ref>?k=<token>`: the page the COD confirmation message links to. */
export function CodConfirmPage({ reference, token }: { reference: string; token: string }) {
  const tx = useTx();
  const { m } = useS();
  const rec = orderAppsStore.use()[reference];
  const o = ordersStore.use().find((x) => x.ref === reference);
  const apps = freeAppsStore.use();
  useEffect(() => { sweepCod(); }, []);
  const cod = rec?.cod;
  const ok = !!o && !!cod && cod.token === token;
  const body = (() => {
    if (!ok) return <Alert tone="bad" title={tx('رابط غير صالح', 'This link is not valid')}>{tx('تأكد من فتح الرابط كما وصلك، أو تواصل مع المتجر.', 'Open the link exactly as you received it, or contact the store.')}</Alert>;
    if (cod.state === 'confirmed') return <Alert tone="ok" title={tx('طلبك مؤكد', 'Your order is confirmed')}>{tx('نجهّزه الآن وسنرسل لك رقم التتبع عند الشحن.', 'We are preparing it and will send tracking once it ships.')}</Alert>;
    if (cod.state === 'declined' || o.cancelled) return <Alert tone="info" title={tx('أُلغي الطلب', 'The order was cancelled')}>{cod.state === 'expired' ? tx('لم يصلنا تأكيدك في المهلة المحددة.', 'We did not receive your confirmation in time.') : tx('لن نرسله ولن يُطلب منك أي مبلغ.', 'We won’t send it and you won’t be charged.')}</Alert>;
    if (!isOn(apps, 'codconfirm')) return <Alert tone="info" title={tx('لا يحتاج طلبك تأكيدًا الآن', 'Your order needs no confirmation now')}>{tx('سيجهّزه المتجر كالمعتاد.', 'The store will prepare it as usual.')}</Alert>;
    return (
      <div className="space-y-4">
        <p className="text-[15px]">{tx(`هل تريد استلام الطلب #${reference} والدفع ${m(total(o))} نقدًا عند الاستلام؟`, `Do you want to receive order #${reference} and pay ${m(total(o))} in cash on delivery?`)}</p>
        <ul className="space-y-1 text-sm text-muted">{o.items.filter((it) => it.unit > 0).map((it, i) => <li key={i}>{it.name.ar === it.name.en ? it.name.ar : tx(it.name.ar, it.name.en)} × {it.qty}</li>)}</ul>
        {cod.autoCancel && <p className="text-xs text-muted">{tx(`يُلغى تلقائيًا إن لم تؤكده خلال ${leftOf(cod, Date.now()).h} ساعة و${leftOf(cod, Date.now()).m} دقيقة.`, `Cancelled automatically if not confirmed within ${leftOf(cod, Date.now()).h} h ${leftOf(cod, Date.now()).m} min.`)}</p>}
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={() => codAnswer(reference, token, true)}><ShieldCheck className="size-4" aria-hidden="true" />{tx('نعم، أكّد طلبي', 'Yes, confirm my order')}</Button>
          <Button size="lg" variant="secondary" onClick={() => codAnswer(reference, token, false)}><PackageX className="size-4" aria-hidden="true" />{tx('لا، ألغِ الطلب', 'No, cancel the order')}</Button>
        </div>
      </div>
    );
  })();
  return (
    <div className={cn(WRAP, 'max-w-xl py-10')} data-free-app="codconfirm">
      <h1 className={cn(H1, 'mb-5')}>{tx('تأكيد الطلب', 'Confirm your order')}</h1>
      <div className={cn(PANEL, 'space-y-4 p-5 sm:p-6')}>
        {body}
        {ok && <p className="text-xs text-muted"><a className="underline underline-offset-2" href={to(`/order/${reference}`)}>{tx('صفحة الطلب', 'Order page')}</a></p>}
        <SimNote>{tx('صفحة محاكاة لرابط التأكيد؛ لم تُرسل رسالة فعلية.', 'A simulated confirmation-link page; no real message was sent.')}</SimNote>
      </div>
    </div>
  );
}
