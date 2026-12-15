// Product subscriptions in the online store (free app «subscribe», only when installed and on): «buy once / subscribe
// & save» on product pages, the subscribe saving in the bag and at checkout, and «My subscriptions» in My account
// (skip, change period, pause, resume, cancel within the minimum the shopper accepted).
import { useState } from 'react';
import { CalendarClock, Pause, Play, Repeat, SkipForward, X } from 'lucide-react';
import { Alert, Modal, Select, useToast } from '../../../../ds/kit';
import { Badge, Button, Money, Ref, cn, useTx } from '../../../../ds/ui';
import { productsStore } from '../../../merchant/stores';
import { accountStore, CUSTOMER } from '../../../storefront/state';
import { useCart, useCatalog } from '../../../storefront/data';
import { pricedLines } from '../../../storefront/domain';
import { PANEL, to, useS } from '../../../storefront/kit';
import { freeAppsStore } from './registry';
import { INTERVALS, cyclePrice, cyclesLeft, intervalOf, subUnit, subscribedLines, type IntervalId, type SubscribeSettings, type Subscription } from './subscribe-model';
import { offered, setChoice, subCancel, subChoiceStore, subInterval, subPause, subResume, subSettings, subSkip, subsStore } from './subscribe-run';

export function useSubscribe() {
  const apps = freeAppsStore.use();
  productsStore.use();
  return subSettings(apps);
}

/** YYYY-MM-DD → a readable date in the shopper's language. */
export function useDay() {
  const { d } = useS();
  return (day: string) => d(Date.parse(`${day}T12:00:00Z`));
}

/** Product page: buy once, or subscribe at a period with the real discounted price. */
export function StoreSubscribeChoice({ productId, unit }: { productId: string; unit: number }) {
  const s = useSubscribe();
  const choice = subChoiceStore.use()[productId];
  const signed = accountStore.use().signedIn;
  if (!s || !offered(s, productId)) return null;
  return <SubscribeChoiceView s={s} unit={unit} choice={choice} onPick={(iv) => setChoice(productId, iv)} signed={signed} name={`sub-${productId}`} />;
}

/** The choice itself (also the dashboard preview). */
export function SubscribeChoiceView({ s, unit, choice, onPick, signed, name }: { s: SubscribeSettings; unit: number; choice?: IntervalId; onPick: (iv: IntervalId | null) => void; signed: boolean; name: string }) {
  const tx = useTx();
  const { l, m } = useS();
  const ivs = INTERVALS.filter((i) => s.intervals.includes(i.id));
  const on = !!choice && s.intervals.includes(choice);
  const opt = 'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors has-[:checked]:border-fg has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-500';
  return (
    <fieldset className={cn(PANEL, 'space-y-2 p-3')} data-free-app="subscribe">
      <legend className="sr-only">{tx('طريقة الشراء', 'How to buy')}</legend>
      <label className={cn(opt, 'border-border')}>
        <input type="radio" name={name} className="mt-1 accent-current" checked={!on} onChange={() => onPick(null)} />
        <span className="flex-1 text-sm font-semibold">{tx('شراء مرة واحدة', 'Buy once')}</span>
        <Money v={unit} className="text-sm font-semibold" />
      </label>
      <label className={cn(opt, 'border-border')}>
        <input type="radio" name={name} className="mt-1 accent-current" checked={on} onChange={() => onPick((ivs.find((i) => i.id === 'm1') ?? ivs[0]).id)} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 text-sm font-semibold"><Repeat className="size-4 text-muted" aria-hidden="true" />{s.pct ? tx(`اشترك ووفّر ${s.pct}٪`, `Subscribe & save ${s.pct}%`) : tx('اشترك', 'Subscribe')}</span>
          <span className="mt-0.5 block text-xs text-muted">{tx('يصلك تلقائيًا كل فترة تختارها', 'Delivered again every period you choose')}</span>
        </span>
        <span className="text-end text-sm font-semibold">
          <Money v={subUnit(unit, s.pct)} />
          {s.pct > 0 && <span className="block text-xs font-normal text-muted line-through"><Money v={unit} /></span>}
        </span>
      </label>
      {on && (
        <div className="space-y-2 px-1 pt-1">
          <label className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted">{tx('يتكرر', 'Repeats')}</span>
            <Select className="h-10 w-auto" value={choice} onChange={(e) => onPick(e.target.value as IntervalId)} aria-label={tx('مدة التكرار', 'How often')}>
              {ivs.map((i) => <option key={i.id} value={i.id}>{l(i.label)}</option>)}
            </Select>
          </label>
          <ul className="space-y-1 text-xs text-muted">
            <li>{tx(`السعر ${m(subUnit(unit, s.pct))} للقطعة في كل توصيلة، والطلب الأول الآن.`, `${m(subUnit(unit, s.pct))} each on every delivery; the first order is now.`)}</li>
            <li>{tx('تتخطّى توصيلة أو تغيّر المدة أو توقف الاشتراك من «حسابي».', 'Skip a delivery, change the period or pause from My account.')}</li>
            {s.minCycles > 1 && <li className="font-medium text-fg">{tx(`الإلغاء متاح بعد ${s.minCycles} توصيلات (الأولى منها).`, `You can cancel after ${s.minCycles} deliveries (this one counts).`)}</li>}
            {s.remindDays > 0 && <li>{tx(`نذكّرك قبل موعد كل تجديد (${s.remindDays === 1 ? 'بيوم' : `${s.remindDays} أيام`})، ويصلك رابط دفع للتجديد.`, `We remind you ${s.remindDays} day${s.remindDays === 1 ? '' : 's'} before each renewal and send a payment link.`)}</li>}
          </ul>
          {!signed && <p className="text-xs font-medium text-amber-800 dark:text-amber-300">{tx('سجّل الدخول قبل إتمام الطلب لتدير اشتراكك من «حسابي».', 'Sign in before checkout to manage it from My account.')}</p>}
        </div>
      )}
    </fieldset>
  );
}

/** Bag and checkout: which lines are subscriptions and what they save. */
export function StoreSubscribeNote() {
  const tx = useTx();
  const { l, m } = useS();
  const s = useSubscribe();
  const cart = useCart();
  const products = useCatalog();
  const choices = subChoiceStore.use();
  if (!s) return null;
  const subs = subscribedLines(pricedLines(cart, products).filter((x) => offered(s, x.productId)), choices, s);
  if (!subs.lines.length) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl bg-brand-500/10 px-3 py-2 text-[13px] text-fg" data-free-app="subscribe">
      <Repeat className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        {subs.lines.map((x) => <p key={x.vid}>{tx('اشتراك', 'Subscription')} · {l(products.find((p) => p.id === x.productId)?.name ?? { ar: '', en: '' })} · {l(intervalOf(x.interval).label)}</p>)}
        {subs.off > 0 && <p className="font-semibold text-emerald-800 dark:text-emerald-300">{tx(`خصم الاشتراك ${m(subs.off)} مشمول في الخصم`, `Subscribe saving of ${m(subs.off)} is included in the discount`)}</p>}
      </div>
    </div>
  );
}

const TONE: Record<Subscription['status'], 'green' | 'amber' | 'gray'> = { active: 'green', paused: 'amber', cancelled: 'gray' };
export const statusLabel = (st: Subscription['status']) => ({ active: { ar: 'فعّال', en: 'Active' }, paused: { ar: 'موقوف مؤقتًا', en: 'Paused' }, cancelled: { ar: 'ملغى', en: 'Cancelled' } })[st];

/** My account: the signed-in shopper's subscriptions and what they can change. */
export function StoreMySubscriptions() {
  const tx = useTx();
  const s = useSubscribe();
  const installed = !!freeAppsStore.use().subscribe;
  const mine = subsStore.use().filter((x) => x.customerId === CUSTOMER.id);
  if (!installed || !mine.length) return null;
  return (
    <section aria-labelledby="sf-subs-h" className="space-y-3 pt-2" data-free-app="subscribe">
      <h2 id="sf-subs-h" className="flex items-center gap-2 text-[15px] font-semibold"><Repeat className="size-4 text-muted" aria-hidden="true" />{tx('اشتراكاتي', 'My subscriptions')}</h2>
      {!s && <Alert tone="info" title={tx('الاشتراكات متوقفة مؤقتًا من المتجر', 'The store has paused subscriptions')}>{tx('لن تُنشأ تجديدات حتى يعيد المتجر تشغيلها.', 'No renewals are created until the store resumes them.')}</Alert>}
      <ul className="grid gap-3 lg:grid-cols-2">{mine.map((x) => <li key={x.id}><SubCard sub={x} live={!!s} offeredIvs={s?.intervals ?? []} /></li>)}</ul>
    </section>
  );
}

function SubCard({ sub, live, offeredIvs }: { sub: Subscription; live: boolean; offeredIvs: IntervalId[] }) {
  const tx = useTx();
  const { l, m } = useS();
  const day = useDay();
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const left = cyclesLeft(sub);
  const ivs = INTERVALS.filter((i) => offeredIvs.includes(i.id) || i.id === sub.interval);
  const open = sub.status !== 'cancelled' && live;
  return (
    <article className={cn(PANEL, 'space-y-3 p-4')} aria-label={sub.id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm"><Ref><span className="font-semibold">{sub.id}</span></Ref></p>
        <Badge tone={TONE[sub.status]}>{l(statusLabel(sub.status))}</Badge>
      </div>
      <ul className="space-y-1 text-sm">{sub.items.map((i) => <li key={i.sku} className="flex justify-between gap-3"><span className="min-w-0 truncate">{l(i.name)}{i.variant ? ` · ${l(i.variant)}` : ''} × {i.qty}</span><Money v={i.unit * i.qty} /></li>)}</ul>
      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div><dt className="text-muted">{tx('كل توصيلة', 'Per delivery')}</dt><dd className="font-semibold">{m(cyclePrice(sub) + sub.ship)}{sub.ship ? <span className="font-normal text-muted"> {tx('مع التوصيل', 'incl. delivery')}</span> : null}</dd></div>
        <div><dt className="text-muted">{tx('المدة', 'Period')}</dt><dd className="font-semibold">{l(intervalOf(sub.interval).label)}</dd></div>
        <div><dt className="text-muted">{tx('التوصيلة القادمة', 'Next delivery')}</dt><dd className="font-semibold">{sub.status === 'cancelled' ? '—' : day(sub.next)}</dd></div>
        <div><dt className="text-muted">{tx('التوصيلات', 'Deliveries')}</dt><dd className="font-semibold tabular-nums">{sub.cycles}</dd></div>
      </dl>
      {sub.status !== 'cancelled' && left > 0 && <p className="text-xs text-muted">{tx(`بقي ${left} ${left === 1 ? 'توصيلة' : 'توصيلات'} قبل أن يُتاح الإلغاء (الحد الأدنى ${sub.minCycles}). يمكنك التخطّي أو الإيقاف المؤقت.`, `${left} more ${left === 1 ? 'delivery' : 'deliveries'} before you can cancel (minimum ${sub.minCycles}). You can skip or pause.`)}</p>}
      {open && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          {sub.status === 'active' && <Button size="sm" variant="secondary" onClick={() => { subSkip(sub.id, 'customer'); toast({ tone: 'ok', text: tx('تخطّينا التوصيلة القادمة.', 'Next delivery skipped.') }); }}><SkipForward className="size-4" aria-hidden="true" />{tx('تخطَّ القادمة', 'Skip next')}</Button>}
          {sub.status === 'active'
            ? <Button size="sm" variant="secondary" onClick={() => { subPause(sub.id, 'customer'); toast({ tone: 'info', text: tx('أوقفنا الاشتراك مؤقتًا.', 'Subscription paused.') }); }}><Pause className="size-4" aria-hidden="true" />{tx('أوقف مؤقتًا', 'Pause')}</Button>
            : <Button size="sm" variant="secondary" onClick={() => { subResume(sub.id, 'customer'); toast({ tone: 'ok', text: tx('استأنفنا الاشتراك.', 'Subscription resumed.') }); }}><Play className="size-4" aria-hidden="true" />{tx('استأنف', 'Resume')}</Button>}
          <label className="flex items-center gap-2 text-xs">
            <CalendarClock className="size-4 text-muted" aria-hidden="true" />
            <Select className="h-9 w-auto text-xs" value={sub.interval} aria-label={tx(`مدة ${sub.id}`, `Period of ${sub.id}`)} onChange={(e) => { subInterval(sub.id, e.target.value as IntervalId, 'customer'); toast({ tone: 'ok', text: tx('غيّرنا المدة وحدّثنا موعد التوصيلة القادمة.', 'Period changed; next delivery updated.') }); }}>
              {ivs.map((i) => <option key={i.id} value={i.id}>{l(i.label)}</option>)}
            </Select>
          </label>
          <Button size="sm" variant="ghost" className="ms-auto" onClick={() => setAsk(true)}><X className="size-4" aria-hidden="true" />{tx('ألغِ الاشتراك', 'Cancel subscription')}</Button>
        </div>
      )}
      <p className="text-xs text-muted">{tx('الطلبات', 'Orders')}: {sub.orders.map((r, i) => <span key={r}>{i ? '، ' : ''}<a className="font-semibold text-fg underline-offset-4 hover:underline" href={to(`/track/${r}`)}><bdi>{r}</bdi></a></span>)}</p>
      {ask && (
        <Modal title={tx(`إلغاء ${sub.id}؟`, `Cancel ${sub.id}?`)} onClose={() => setAsk(false)}
          footer={left > 0
            ? <Button variant="secondary" onClick={() => setAsk(false)}>{tx('حسنًا', 'OK')}</Button>
            : <><Button variant="secondary" onClick={() => setAsk(false)}>{tx('تراجع', 'Keep it')}</Button><Button variant="danger" onClick={() => { const r = subCancel(sub.id, 'customer'); setAsk(false); if (r.ok) toast({ tone: 'info', text: tx('أُلغي الاشتراك. لن تُنشأ تجديدات بعد الآن.', 'Cancelled. No more renewals.') }); }}>{tx('ألغِ الاشتراك', 'Cancel subscription')}</Button></>}>
          {left > 0
            ? <p className="text-sm">{tx(`وافقت عند الاشتراك على ${sub.minCycles} توصيلات على الأقل، وبقي ${left}. يمكنك إيقافه مؤقتًا أو تخطّي التوصيلة القادمة الآن.`, `You agreed to at least ${sub.minCycles} deliveries; ${left} left. You can pause it or skip the next delivery now.`)}</p>
            : <p className="text-sm">{tx('لن تُنشأ طلبات تجديد بعد الإلغاء. طلباتك السابقة لا تتأثر.', 'No renewal orders after cancelling. Past orders are not affected.')}</p>}
        </Modal>
      )}
    </article>
  );
}
