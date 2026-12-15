// The driver's route page (`#/store/driver/<signed token>`), made for a phone: today's orders with address, call,
// WhatsApp and map links, cash to collect, and one button per step. Every step goes through drivers-store.ts, which
// checks the link and updates the real order. The customer's code arrives by a simulated message.
import { useState, type ReactNode } from 'react';
import {
  AlertTriangle, Banknote, Camera, CheckCircle2, Clock, Languages, MapPin, MessageCircle, Moon, Navigation, Package, Phone, RotateCcw, Sun, Truck, Undo2, XCircle,
} from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { Badge, Button, Money, Ref, cn, useTx } from '../../../../ds/ui';
import { Field, Input, Select, Simulated, Textarea } from '../../../../ds/kit';
import { ordersStore, settingsStore, customersStore } from '../../../merchant/stores';
import type { Order } from '../../../merchant/domain';
import { freeAppsStore } from './registry';
import { orderAppsStore } from './checkout-apps';
import { FAIL_REASONS, FAIL_TEXT, MAX_WRONG, canMove, mapHref, readToken, riyadhDayStart, telHref, waHref, type DState, type Delivery, type FailReason } from './drivers-model';
import { driverMove, driverSettingsOf, driversOn, driversStore, factsOf, type DriverActError } from './drivers-store';
import { mobileKey } from './livechat-model';
import { photoThumb } from './photo-thumb';

export const STATE_TEXT: Record<DState, { ar: string; en: string; tone: 'sky' | 'brand' | 'amber' | 'green' | 'red' | 'gray' }> = {
  assigned: { ar: 'بانتظار الاستلام', en: 'To pick up', tone: 'sky' },
  picked: { ar: 'استلمه المندوب', en: 'Picked up', tone: 'brand' },
  onway: { ar: 'في الطريق', en: 'On the way', tone: 'amber' },
  delivered: { ar: 'تم التسليم', en: 'Delivered', tone: 'green' },
  failed: { ar: 'تعذر التسليم', en: 'Not delivered', tone: 'red' },
  returned: { ar: 'أُعيد للمتجر', en: 'Back at the store', tone: 'gray' },
};

type RouteProps = { token: string; dark: boolean; setDark: (f: (d: boolean) => boolean) => void };
/** Each link is its own page: switching links starts on «Current» again. */
export const DriverRoute = (p: RouteProps) => <DriverRouteView key={p.token} {...p} />;

function DriverRouteView({ token, dark, setDark }: RouteProps) {
  const tx = useTx();
  const { lang, setLang } = useLang();
  const apps = freeAppsStore.use();
  const data = driversStore.use();
  const orders = ordersStore.use();
  orderAppsStore.use();
  const store = settingsStore.use().store.name;
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const r = readToken(token, data.drivers, data.secret);
  const on = driversOn(apps);

  const shell = (body: ReactNode, name?: string) => (
    <div className={cn('lak', dark && 'dark')} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <div className="min-h-screen bg-bg text-fg">
        <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white"><Truck className="size-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-muted">{store} · {tx('مسار المندوب', 'Driver route')}</p>
              <h1 className="truncate text-base font-semibold">{name ?? tx('مسار التوصيل', 'Delivery route')}</h1>
            </div>
            <button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} className="grid size-10 place-items-center rounded-xl hover:bg-surface-2" aria-label={lang === 'ar' ? 'English' : 'العربية'}><Languages className="size-5" aria-hidden="true" /></button>
            <button type="button" onClick={() => setDark((d) => !d)} className="grid size-10 place-items-center rounded-xl hover:bg-surface-2" aria-label={dark ? tx('الوضع الفاتح', 'Light mode') : tx('الوضع الداكن', 'Dark mode')}>{dark ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}</button>
          </div>
        </header>
        <main id="sf-main" className="mx-auto max-w-2xl space-y-4 px-4 py-4">{body}</main>
      </div>
    </div>
  );
  const stop = (title: string, text: string) => shell(
    <div className="mt-10 rounded-2xl border border-border bg-surface p-6 text-center" role="alert">
      <AlertTriangle className="mx-auto size-8 text-amber-600" aria-hidden="true" />
      <h2 className="mt-3 text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted">{text}</p>
    </div>,
  );
  if (!on) return stop(tx('خدمة التوصيل موقوفة', 'Delivery is paused'), tx('أوقف المتجر خدمة التوصيل بمناديبه مؤقتًا. تواصل مع المتجر.', 'The store has paused its own delivery for now. Contact the store.'));
  if ('error' in r) return r.error === 'inactive'
    ? stop(tx('حسابك موقوف', 'Your account is paused'), tx('أوقف المتجر حسابك مؤقتًا، فلا تظهر لك طلبات. تواصل مع المتجر.', 'The store paused your account, so no orders show. Contact the store.'))
    : stop(tx('الرابط غير صالح', 'This link does not work'), tx('الرابط قديم أو ناقص. اطلب من المتجر رابطك الجديد.', 'The link is old or incomplete. Ask the store for your new link.'));

  const driver = r.driver;
  const mine = data.deliveries.filter((d) => d.driverId === driver.id && data.deliveries.filter((x) => x.ref === d.ref).at(-1)?.id === d.id);
  const since = riyadhDayStart(Date.now());
  const open = mine.filter((d) => ['assigned', 'picked', 'onway', 'failed'].includes(d.state));
  const done = mine.filter((d) => !open.includes(d) && (d.events.at(-1)?.at ?? 0) >= since);
  const toCollect = open.reduce((s, d) => s + d.cod, 0);
  const inHand = mine.filter((d) => d.state === 'delivered' && !d.settledIn).reduce((s, d) => s + (d.collected ?? 0), 0);
  const order = (ref: string) => orders.find((o) => o.ref === ref);
  const rank: Record<DState, number> = { onway: 0, picked: 1, failed: 2, assigned: 3, delivered: 4, returned: 5 };
  const list = (tab === 'open' ? open : done).sort((a, b) => rank[a.state] - rank[b.state] || a.at - b.at);

  return shell(
    <>
      <dl className="grid grid-cols-3 gap-2">
        <Tile label={tx('طلبات مفتوحة', 'Open orders')} value={<span className="tabular-nums">{open.length}</span>} />
        <Tile label={tx('نقد للتحصيل', 'Cash to collect')} value={<Money v={toCollect} />} />
        <Tile label={tx('نقد معك', 'Cash with you')} value={<Money v={inHand} />} />
      </dl>
      <div role="tablist" aria-label={tx('الطلبات', 'Orders')} className="grid grid-cols-2 rounded-xl bg-surface-2 p-1">
        {(['open', 'done'] as const).map((k) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn('h-10 rounded-lg text-sm font-semibold', tab === k ? 'bg-surface text-fg shadow-sm' : 'text-muted')}>
            {k === 'open' ? tx(`الحالية (${open.length})`, `Current (${open.length})`) : tx(`المنجزة اليوم (${done.length})`, `Done today (${done.length})`)}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">
          <Package className="mx-auto mb-2 size-7" aria-hidden="true" />
          {tab === 'open' ? tx('لا طلبات مسندة إليك الآن.', 'No orders assigned to you right now.') : tx('لم تُنجز طلبات اليوم بعد.', 'Nothing finished today yet.')}
        </div>
      ) : <ul className="space-y-3">{list.map((d) => <li key={d.id}><DeliveryCard d={d} o={order(d.ref)} token={token} /></li>)}</ul>}
    </>,
    driver.name,
  );
}

function Tile({ label, value }: { label: string; value: ReactNode }) {
  return <div className="min-w-0 rounded-xl border border-border bg-surface p-3"><dt className="truncate text-[11px] text-muted">{label}</dt><dd className="mt-1 truncate text-[15px] font-semibold">{value}</dd></div>;
}

function DeliveryCard({ d, o, token }: { d: Delivery; o?: Order; token: string }) {
  const tx = useTx();
  const { lang } = useLang();
  const apps = freeAppsStore.use();
  const customers = customersStore.use();
  const slot = orderAppsStore.use()[d.ref]?.slot;
  const s = driverSettingsOf(apps);
  const [panel, setPanel] = useState<'deliver' | 'fail' | null>(null);
  const [otp, setOtp] = useState('');
  const [reason, setReason] = useState<FailReason | ''>('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<{ name: string; thumb?: string } | null>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  if (!o) return <div className="rounded-2xl border border-border bg-surface p-4 text-sm">#{d.ref} · {tx('الطلب غير موجود', 'Order not found')}</div>;
  const f = factsOf(o, apps);
  const st = STATE_TEXT[d.state];
  const cust = customers.find((c) => c.id === o.customerId) ?? customers.find((c) => c.name.en === o.customer.en);
  const phone = mobileKey(o.contact?.phone ?? '') ?? mobileKey(cust?.phone ?? '');
  const cityName = (o.address?.city ?? o.city)[lang];
  const mapQ = [o.address?.line, (o.address?.city ?? o.city).ar].filter(Boolean).join('، ');
  const errText = (e: DriverActError, left?: number) => ({
    notAllowed: tx('هذه الخطوة غير متاحة الآن', 'This step is not available now'), notReady: tx('الطلب لم يُجهّز بعد في المتجر', 'The store has not packed this order yet'),
    orderClosed: tx('تغيّرت حالة الطلب في المتجر (أُلغي أو سُلّم). تواصل مع المتجر.', 'The order changed at the store (cancelled or delivered). Contact the store.'),
    held: tx('الطلب معلّق للمراجعة في المتجر', 'The order is on hold at the store'), reason: tx('اختر سبب تعذر التسليم', 'Choose why it was not delivered'),
    proof: s.proof === 'otp' ? tx('أدخل رمز العميل لإثبات التسليم', 'Enter the customer’s code to prove delivery') : tx('أدخل رمز العميل أو أرفق صورة', 'Enter the customer’s code or add a photo'),
    link: tx('الرابط لم يعد صالحًا', 'This link no longer works'), inactive: tx('حسابك موقوف', 'Your account is paused'), paused: tx('خدمة التوصيل موقوفة', 'Delivery is paused'),
    notYours: tx('هذا الطلب لم يعد مسندًا إليك', 'This order is no longer assigned to you'),
    otpWrong: tx(`الرمز غير صحيح. بقيت ${left ?? 0} محاولات.`, `Wrong code. ${left ?? 0} tries left.`),
    otpLocked: s.proof === 'otpOrPhoto' ? tx('أُقفل الرمز بعد 5 محاولات خاطئة. سلّم بصورة أو تواصل مع المتجر.', 'Code locked after 5 wrong tries. Deliver with a photo or contact the store.') : tx('أُقفل الرمز بعد 5 محاولات خاطئة. تواصل مع المتجر.', 'Code locked after 5 wrong tries. Contact the store.'),
    otpFormat: tx('الرمز 4 أرقام', 'The code is 4 digits'),
  })[e];
  const run = (to: DState, extra: { otp?: string; photo?: { name: string; thumb?: string }; reason?: FailReason; note?: string } = {}) => {
    const res = driverMove(token, d.id, { to, ...extra });
    if (res.ok) {
      setMsg({ tone: 'ok', text: { picked: tx('سُجّل استلامك للطلب', 'Pickup recorded'), onway: tx('أنت في الطريق', 'You are on the way'), delivered: tx('تم التسليم وسُجّل في الطلب', 'Delivered and recorded on the order'), failed: tx('سُجّل تعذر التسليم', 'Recorded as not delivered'), returned: tx('سُجّلت إعادة الطلب للمتجر', 'Recorded as returned to the store'), assigned: '' }[to] });
      setPanel(null); setOtp(''); setReason(''); setNote(''); setPhoto(null);
    } else setMsg({ tone: 'bad', text: errText(res.error, res.left) });
  };
  const linkBtn = 'inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-2 text-[13px] font-semibold hover:border-brand-300';
  const locked = d.wrong >= MAX_WRONG;
  const closed = f.cancelled;

  return (
    <article className="rounded-2xl border border-border bg-surface p-4" aria-labelledby={`dl-${d.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={`dl-${d.id}`} className="text-[15px] font-semibold"><Ref>#{d.ref}</Ref> · {o.customer[lang]}</h2>
        <Badge tone={st.tone} className="ms-auto">{st[lang]}</Badge>
      </div>
      <p className="mt-2 flex items-start gap-2 text-sm"><MapPin className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><span className="min-w-0 break-words"><span className="block font-medium">{cityName}</span>{o.address?.line ? <span className="block" dir="auto">{o.address.line}</span> : <span className="block text-muted">{tx('لا عنوان تفصيلي مسجّل', 'No street address on file')}</span>}</span></p>
      {o.address?.notes && <p className="mt-1 ps-6 text-[13px] text-muted">{o.address.notes}</p>}
      {slot && <p className="mt-1 flex items-center gap-2 text-[13px]"><Clock className="size-4 text-muted" aria-hidden="true" />{tx('موعد التوصيل: ', 'Delivery slot: ')}<bdi dir="ltr">{slot.key.split('|')[0]} {slot.from}–{slot.to}</bdi></p>}
      <p className="mt-1 ps-6 text-[13px] text-muted">{o.items.filter((i) => !i.noShip).map((i) => `${i.qty}× ${i.name[lang]}`).join('، ')}</p>
      {d.state === 'returned' ? <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">{d.cod ? tx('لم يُحصّل: أُعيد الطلب للمتجر', 'Not collected: returned to the store') : tx('أُعيد الطلب للمتجر', 'Returned to the store')}</p> :
      <p className={cn('mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold', d.cod ? 'bg-amber-500/12 text-amber-900 dark:text-amber-200' : 'bg-surface-2 text-muted')}>
        <Banknote className="size-4" aria-hidden="true" />
        {d.cod ? <>{tx('حصّل نقدًا: ', 'Collect in cash: ')}<Money v={d.cod} /></> : tx('مدفوع مسبقًا: لا تحصيل', 'Paid in advance: nothing to collect')}
        {d.state === 'delivered' && d.collected ? <span className="ms-auto text-xs font-medium">{tx('حُصّل', 'Collected')}</span> : null}
      </p>}
      {d.state !== 'delivered' && d.state !== 'returned' && (
        <div className="mt-3 flex gap-2">
          {phone ? <a className={linkBtn} href={telHref(phone)}><Phone className="size-4" aria-hidden="true" />{tx('اتصال', 'Call')}</a> : <span className={cn(linkBtn, 'opacity-50')}>{tx('لا جوال', 'No mobile')}</span>}
          {phone && <a className={linkBtn} href={waHref(phone, tx(`مرحبًا، أنا مندوب التوصيل لطلبك رقم ${d.ref}.`, `Hello, I am the driver for your order ${d.ref}.`))} target="_blank" rel="noopener"><MessageCircle className="size-4" aria-hidden="true" />{tx('واتساب', 'WhatsApp')}</a>}
          <a className={linkBtn} href={mapHref(mapQ)} target="_blank" rel="noopener"><Navigation className="size-4" aria-hidden="true" />{tx('الخريطة', 'Map')}</a>
        </div>
      )}
      {d.state === 'failed' && d.reason && <p className="mt-3 text-[13px] text-red-700 dark:text-red-400">{tx('السبب: ', 'Reason: ')}{FAIL_TEXT[d.reason][lang]}{d.reasonNote ? ` — ${d.reasonNote}` : ''}</p>}
      {d.state === 'delivered' && d.proof && <p className="mt-3 flex items-center gap-2 text-[13px] text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-4" aria-hidden="true" />{d.proof.kind === 'otp' ? tx('سُلّم برمز العميل', 'Delivered with the customer’s code') : tx('سُلّم بصورة إثبات', 'Delivered with a photo')}{d.proof.thumb && <img src={d.proof.thumb} alt={tx('صورة الإثبات', 'Proof photo')} className="size-10 rounded-lg object-cover" />}</p>}
      {closed && <p className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-[13px] font-medium text-red-700 dark:text-red-400" role="status">{tx('أُلغي هذا الطلب في المتجر. لا تسلّمه، وتواصل مع المتجر.', 'This order was cancelled at the store. Do not deliver it; contact the store.')}</p>}
      {msg && <p role="status" className={cn('mt-3 rounded-xl px-3 py-2 text-[13px] font-medium', msg.tone === 'ok' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-red-500/10 text-red-700 dark:text-red-400')}>{msg.text}</p>}

      {!closed && d.state === 'assigned' && (f.main === 'ready' && !f.held
        ? <Button className="mt-3 w-full" onClick={() => run('picked')}><Package className="size-4" aria-hidden="true" />{tx('استلمت الطلب', 'Picked up')}</Button>
        : <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-[13px] text-muted">{f.held ? tx('معلّق للمراجعة في المتجر، لا تستلمه الآن.', 'On hold at the store; do not pick it up now.') : tx('قيد التجهيز في المتجر، يظهر زر الاستلام حين يجهز.', 'Being packed at the store; pickup appears once it is ready.')}</p>)}
      {!closed && panel === null && ['picked', 'onway', 'failed'].includes(d.state) && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {canMove(d, 'onway') && <Button className="col-span-2" variant={d.state === 'failed' ? 'primary' : 'secondary'} onClick={() => run('onway')}>{d.state === 'failed' ? <RotateCcw className="size-4" aria-hidden="true" /> : <Truck className="size-4" aria-hidden="true" />}{d.state === 'failed' ? tx('محاولة جديدة: في الطريق', 'Try again: on the way') : tx('في الطريق', 'On the way')}</Button>}
          {canMove(d, 'delivered') && <Button onClick={() => { setPanel('deliver'); setMsg(null); }}><CheckCircle2 className="size-4" aria-hidden="true" />{tx('تم التسليم', 'Delivered')}</Button>}
          {canMove(d, 'failed') && <Button variant="secondary" onClick={() => { setPanel('fail'); setMsg(null); }}><XCircle className="size-4" aria-hidden="true" />{tx('تعذر التسليم', 'Not delivered')}</Button>}
          {canMove(d, 'returned') && <Button className="col-span-2" variant="secondary" onClick={() => run('returned')}><Undo2 className="size-4" aria-hidden="true" />{tx('أعدته إلى المتجر', 'Returned to the store')}</Button>}
        </div>
      )}
      {!closed && panel === 'deliver' && (
        <form className="mt-3 space-y-3 rounded-xl bg-surface-2 p-3" onSubmit={(e) => { e.preventDefault(); run('delivered', { otp }); }}>
          <Field label={tx('رمز التسليم من العميل', 'Delivery code from the customer')} hint={<>{tx('وصل العميلَ برسالة عند الإسناد.', 'The customer got it by message when assigned.')} <Simulated /></>}>
            {(p) => <Input {...p} value={otp} onChange={(e) => setOtp(e.target.value)} inputMode="numeric" maxLength={4} dir="ltr" autoComplete="one-time-code" disabled={locked} className="text-center text-lg tracking-[.5em]" placeholder="••••" />}
          </Field>
          <Button type="submit" className="w-full" disabled={locked}><CheckCircle2 className="size-4" aria-hidden="true" />{tx('تحقق وسلّم', 'Verify and deliver')}</Button>
          {s.proof === 'otpOrPhoto' && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-[13px] text-muted">{tx('لا يوجد رمز؟ أرفق صورة للطلب عند الباب.', 'No code? Add a photo of the order at the door.')}</p>
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-semibold">
                <Camera className="size-4" aria-hidden="true" />{tx('التقط صورة', 'Take a photo')}
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => { const fl = e.target.files?.[0]; e.target.value = ''; if (!fl) return; if (!fl.type.startsWith('image/')) { setMsg({ tone: 'bad', text: tx('اختر صورة', 'Choose an image') }); return; } setPhoto({ name: fl.name, thumb: await photoThumb(fl) }); }} />
              </label>
              {photo && <div className="flex items-center gap-2">{photo.thumb && <img src={photo.thumb} alt="" className="size-12 rounded-lg object-cover" />}<span className="min-w-0 truncate text-[13px]" dir="ltr">{photo.name}</span>
                <Button type="button" variant="secondary" size="sm" className="ms-auto" onClick={() => run('delivered', { photo })}>{tx('سلّم بالصورة', 'Deliver with photo')}</Button></div>}
            </div>
          )}
          <Button type="button" variant="ghost" className="w-full" onClick={() => { setPanel(null); setMsg(null); }}>{tx('رجوع', 'Back')}</Button>
        </form>
      )}
      {!closed && panel === 'fail' && (
        <form className="mt-3 space-y-3 rounded-xl bg-surface-2 p-3" onSubmit={(e) => { e.preventDefault(); run('failed', { reason: reason || undefined, note }); }}>
          <Field label={tx('السبب', 'Reason')}>
            {(p) => <Select {...p} value={reason} onChange={(e) => setReason(e.target.value as FailReason)}><option value="">{tx('اختر…', 'Choose…')}</option>{FAIL_REASONS.map((x) => <option key={x} value={x}>{FAIL_TEXT[x][lang]}</option>)}</Select>}
          </Field>
          <Field label={tx('ملاحظة', 'Note')} optional>{(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className="min-h-16" />}</Field>
          <div className="grid grid-cols-2 gap-2"><Button type="submit" variant="danger">{tx('سجّل التعذر', 'Record it')}</Button><Button type="button" variant="ghost" onClick={() => { setPanel(null); setMsg(null); }}>{tx('رجوع', 'Back')}</Button></div>
        </form>
      )}
    </article>
  );
}
