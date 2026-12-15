// Product subscriptions (`#/dashboard/apps/free/subscribe`): which products can be subscribed to, the periods, the
// subscribe discount, the minimum deliveries and the reminder; the subscriptions themselves (search and filters in the
// URL), upcoming renewals and «create due renewal orders» into the order book at the stored price (stock re-checked).
// Payment collection and reminder messages are simulated: renewal orders wait for a payment link, nothing is charged.
import { useState } from 'react';
import { BellRing, CalendarClock, PackagePlus, Pause, Play, Repeat, SkipForward, X } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link, replace, useRoute } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, LinkButton, Money, Ref, cn, useTx } from '../../../../ds/ui';
import { Alert, Checkbox, DataTable, Field, FilterChip, Modal, SearchInput, Simulated, Tabs, useToast, type Column } from '../../../../ds/kit';
import { productsStore } from '../../../merchant/stores';
import { riyadhToday, traits } from '../../../merchant/catalog-extras';
import { freeAppsStore, isOn, type FreeAppId } from './registry';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import {
  INTERVALS, MAX_MIN_CYCLES, MAX_PCT, MAX_REMIND, SUBSCRIBE_DEFAULTS, cyclePrice, cyclesLeft, daysBetween, intervalOf, remindersDue, subMetrics, subscribeProblems,
  type IntervalId, type SubscribeError, type SubscribeSettings, type Subscription,
} from './subscribe-model';
import { createDueRenewals, renewalPreview, sendDueReminders, subCancel, subPause, subRemindersStore, subResume, subSkip, subsStore } from './subscribe-run';
import { SubscribeChoiceView, statusLabel } from './subscribe-store';

const BASE = '/dashboard/apps/free/subscribe';
type View = 'subs' | 'settings';

export default function SubscribeScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const route = useRoute();
  const subs = subsStore.use();
  const q = route.query;
  const view: View = (q.get('view') as View | null) ?? (subs.length ? 'subs' : 'settings');
  const go = (patch: Record<string, string | undefined>) => replace(link(BASE, { view: q.get('view') ?? undefined, status: q.get('status') ?? undefined, iv: q.get('iv') ?? undefined, q: q.get('q') ?? undefined, ...patch }));
  return (
    <div className="space-y-4">
      <ResultsCard subs={subs} />
      <div className="pb-1"><Tabs label={tx('أقسام التطبيق', 'App sections')} items={[
        { href: link(BASE, { view: 'subs' }), label: tx('الاشتراكات والتجديدات', 'Subscriptions & renewals'), current: view === 'subs', count: subs.length },
        { href: link(BASE, { view: 'settings' }), label: tx('الإعدادات', 'Settings'), current: view === 'settings' },
      ]} /></div>
      {view === 'settings' ? <Settings id={id} /> : <Manage go={go} />}
    </div>
  );
}

function ResultsCard({ subs }: { subs: Subscription[] }) {
  const tx = useTx();
  const { lang } = useLang();
  const m = subMetrics(subs);
  return (
    <Results items={[
      { label: tx('مشتركون فعّالون', 'Active subscribers'), value: m.subscribers, hint: tx('عملاء لهم اشتراك فعّال واحد على الأقل', 'Customers with at least one active subscription') },
      { label: tx('القيمة الشهرية المتكررة', 'Monthly recurring value'), value: <Money v={m.monthly} />, hint: tx('سعر كل اشتراك فعّال المحفوظ لكل توصيلة × عدد توصيلاته في الشهر (دون التوصيل)', 'Each active subscription’s stored price per delivery × deliveries per month (excluding delivery)') },
      { label: tx('موقوفة مؤقتًا', 'Paused'), value: m.paused },
      { label: tx('ألغيت', 'Cancelled'), value: m.total ? `${m.cancelled} · ${m.churn}${lang === 'ar' ? '٪' : '%'}` : '0', hint: tx('عدد الاشتراكات الملغاة ونسبتها من كل الاشتراكات', 'Cancelled subscriptions and their share of all subscriptions') },
    ]} />
  );
}

/* ───────────── Subscriptions, renewals, reminders ───────────── */

function Manage({ go }: { go: (p: Record<string, string | undefined>) => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const route = useRoute();
  const apps = freeAppsStore.use();
  const on = isOn(apps, 'subscribe');
  const s = { ...SUBSCRIBE_DEFAULTS, ...(apps.subscribe?.settings as Partial<SubscribeSettings> | undefined) };
  const subs = subsStore.use();
  productsStore.use();
  const reminders = subRemindersStore.use();
  const today = riyadhToday();
  const plan = renewalPreview(today);
  const remindNow = remindersDue(subs, today, s.remindDays);
  const upcoming = subs.filter((x) => x.status === 'active' && daysBetween(today, x.next) <= 14).sort((a, b) => a.next.localeCompare(b.next));
  const [ask, setAsk] = useState(false);
  const [done, setDone] = useState<ReturnType<typeof createDueRenewals> | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const day = (d: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(Date.parse(`${d}T12:00:00Z`));
  const reason = (r: 'stock' | 'inactive') => (r === 'stock' ? tx('المخزون لا يكفي', 'Not enough stock') : tx('المنتج غير معروض للبيع', 'Product not on sale'));

  const status = route.query.get('status') ?? 'all';
  const iv = route.query.get('iv') ?? 'all';
  const q = route.query.get('q') ?? '';
  const rows = subs.filter((x) => (status === 'all' || x.status === status) && (iv === 'all' || x.interval === iv)
    && (!q.trim() || `${x.id} ${x.customer.ar} ${x.customer.en} ${x.phone ?? ''} ${x.items.map((i) => `${i.name.ar} ${i.name.en}`).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())));
  const due = plan.filter((p) => p.ok);
  const names = (x: Subscription) => x.items.map((i) => `${i.name[lang]} × ${i.qty}`).join('، ');

  const cols: Column<Subscription>[] = [
    { key: 'id', header: tx('الاشتراك', 'Subscription'), cell: (x) => <Ref>{x.id}</Ref> },
    { key: 'c', header: tx('العميل', 'Customer'), cell: (x) => <span className="font-medium">{x.customer[lang]}</span> },
    { key: 'i', header: tx('المنتجات', 'Products'), cell: (x) => <span className="block max-w-56 truncate text-muted">{names(x)}</span>, hideBelow: 'lg' },
    { key: 'p', header: tx('المدة', 'Period'), cell: (x) => intervalOf(x.interval).label[lang] },
    { key: 'n', header: tx('التجديد القادم', 'Next renewal'), cell: (x) => (x.status === 'cancelled' ? '—' : <span className="whitespace-nowrap">{day(x.next)}{x.blocked?.date === x.next && <Badge tone="red" className="ms-1">{reason(x.blocked.reason)}</Badge>}</span>) },
    { key: 'v', header: tx('لكل توصيلة', 'Per delivery'), cell: (x) => <Money v={cyclePrice(x)} />, align: 'end' },
    { key: 'd', header: tx('توصيلات', 'Deliveries'), cell: (x) => <span className="tabular-nums">{x.cycles}{x.minCycles ? ` / ${x.minCycles}` : ''}</span>, hideBelow: 'md' },
    { key: 's', header: tx('الحالة', 'Status'), cell: (x) => <Badge tone={x.status === 'active' ? 'green' : x.status === 'paused' ? 'amber' : 'gray'}>{statusLabel(x.status)[lang]}</Badge> },
    { key: 'a', header: <span className="sr-only">{tx('إجراءات', 'Actions')}</span>, cell: (x) => <RowActions x={x} on={on} onCancel={() => setCancelId(x.id)} />, align: 'end' },
  ];

  const cancelSub = subs.find((x) => x.id === cancelId);
  return (
    <div className="space-y-4">
      {!on && <Alert tone="warn" title={tx('التطبيق موقوف', 'The app is paused')}>{tx('لا يظهر خيار الاشتراك في المتجر، ولا تُنشأ تجديدات أو تذكيرات حتى تشغّله.', 'No subscribe option in the store, and no renewals or reminders until you resume it.')}</Alert>}
      <Card aria-labelledby="sb-up">
        <CardHeader id="sb-up" title={tx('التجديدات', 'Renewals')} hint={<InfoHint>{tx('يُنشأ طلب التجديد في «الطلبات» بالسعر المحفوظ عند الاشتراك، بعد التحقق من المخزون. يبقى بانتظار الدفع برابط دفع.', 'A renewal order is created in Orders at the price stored when subscribing, after checking stock. It waits for payment by payment link.')}</InfoHint>} />
        <div className="space-y-4 px-5 pb-5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 basis-full text-sm text-muted sm:basis-0">{plan.length ? tx(`${plan.length} مستحق اليوم أو قبله · ${due.length} جاهز للإنشاء`, `${plan.length} due today or earlier · ${due.length} ready to create`) : tx('لا تجديد مستحق اليوم.', 'No renewal is due today.')}</p>
            <Button onClick={() => { setDone(null); setAsk(true); }} disabled={!on || !plan.length}><PackagePlus className="size-4" aria-hidden="true" />{tx('أنشئ طلبات التجديد المستحقة', 'Create due renewal orders')}</Button>
          </div>
          {done && (
            <Alert tone={done.created.length ? 'ok' : 'warn'} title={tx(`أُنشئ ${done.created.length} طلب تجديد`, `${done.created.length} renewal orders created`)}>
              {done.created.length > 0 && <p>{tx('الطلبات: ', 'Orders: ')}{done.created.map((r, i) => <span key={r}>{i ? '، ' : ''}<a className="font-semibold underline-offset-4 hover:underline" href={link(`/dashboard/orders/${r}`)}>#<Ref>{r}</Ref></a></span>)} · {tx('بانتظار الدفع برابط', 'awaiting payment by link')} <Simulated /></p>}
              {done.skipped.length > 0 && <p>{tx('تُخطّي: ', 'Skipped: ')}{done.skipped.map((x) => `${x.id} (${reason(x.reason)})`).join('، ')}</p>}
            </Alert>
          )}
          {upcoming.length ? (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {upcoming.map((x) => {
                const p = plan.find((r) => r.sub.id === x.id);
                return (
                  <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                    <CalendarClock className="size-4 text-muted" aria-hidden="true" />
                    <span className="font-medium">{day(x.next)}</span>
                    <Ref>{x.id}</Ref>
                    <span className="min-w-0 flex-1 truncate text-muted">{x.customer[lang]} · {names(x)}</span>
                    <Money v={cyclePrice(x) + x.ship} />
                    {p ? <Badge tone={p.ok ? 'brand' : 'red'}>{p.ok ? tx('مستحق', 'Due') : reason(p.reason!)}</Badge> : <Badge tone="gray">{tx(`بعد ${daysBetween(today, x.next)} يوم`, `in ${daysBetween(today, x.next)} d`)}</Badge>}
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-muted">{tx('لا تجديدات خلال ١٤ يومًا.', 'No renewals in the next 14 days.')}</p>}
        </div>
      </Card>

      <Card aria-labelledby="sb-rm">
        <CardHeader id="sb-rm" title={tx('تذكيرات التجديد', 'Renewal reminders')} hint={<InfoHint>{tx('تُسجَّل هنا فقط في هذه المعاينة؛ الإرسال الفعلي يحتاج ربط واتساب أو الرسائل.', 'Recorded here only in this preview; real sending needs WhatsApp or SMS connected.')}</InfoHint>} />
        <div className="space-y-3 px-5 pb-5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 basis-full text-sm text-muted sm:basis-0">{s.remindDays ? tx(`التذكير قبل التجديد: ${s.remindDays === 1 ? 'يوم' : `${s.remindDays} أيام`} · ${remindNow.length} مستحق الآن`, `${s.remindDays} day(s) before renewal · ${remindNow.length} due now`) : tx('التذكير مطفأ في الإعدادات.', 'Reminders are off in settings.')}</p>
            <Button variant="secondary" disabled={!on || !remindNow.length} onClick={() => { const n = sendDueReminders(s.remindDays); toast({ tone: 'ok', text: tx(`سُجّل ${n} تذكير (محاكاة).`, `${n} reminders logged (simulated).`) }); }}><BellRing className="size-4" aria-hidden="true" />{tx('أرسل التذكيرات المستحقة', 'Send due reminders')}</Button>
            <Simulated />
          </div>
          {reminders.length > 0 && <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-xl border border-border text-sm">{reminders.slice(0, 20).map((r, i) => <li key={i} className="flex flex-wrap gap-x-3 px-3 py-2"><Ref>{r.subId}</Ref><span className="min-w-0 flex-1 truncate">{r.customer[lang]}{r.phone ? <> · <bdi dir="ltr">{r.phone}</bdi></> : null}</span><span className="text-muted">{tx(`عن تجديد ${day(r.date)}`, `for ${day(r.date)}`)}</span></li>)}</ul>}
        </div>
      </Card>

      <Card aria-labelledby="sb-list">
        <CardHeader id="sb-list" title={tx('كل الاشتراكات', 'All subscriptions')} />
        <div className="flex flex-wrap items-center gap-2 px-5 pb-3">
          <div className="min-w-0 basis-56 flex-1"><SearchInput value={q} onChange={(v) => go({ q: v || undefined })} placeholder={tx('ابحث برقم الاشتراك أو العميل أو المنتج', 'Search by ID, customer or product')} /></div>
          <FilterChip label={tx('الحالة', 'Status')} value={status} onChange={(v) => go({ status: v === 'all' ? undefined : v })} options={[{ value: 'all', label: tx('الكل', 'All') }, ...(['active', 'paused', 'cancelled'] as const).map((x) => ({ value: x, label: statusLabel(x)[lang] }))]} />
          <FilterChip label={tx('المدة', 'Period')} value={iv} onChange={(v) => go({ iv: v === 'all' ? undefined : v })} options={[{ value: 'all', label: tx('الكل', 'All') }, ...INTERVALS.map((x) => ({ value: x.id, label: x.label[lang] }))]} />
        </div>
        {!subs.length ? <EmptyState icon={<Repeat className="size-6" aria-hidden="true" />} title={tx('لا اشتراكات بعد', 'No subscriptions yet')} action={<LinkButton variant="secondary" href={link(BASE, { view: 'settings' })}>{tx('اختر منتجات الاشتراك', 'Choose subscription products')}</LinkButton>}>{tx('تظهر هنا عندما يشترك عميل من صفحة منتج.', 'They appear here when a shopper subscribes on a product page.')}</EmptyState>
          : !rows.length ? <EmptyState title={tx('لا نتائج بهذا البحث', 'No results')} action={<Button variant="secondary" onClick={() => replace(link(BASE, { view: 'subs' }))}>{tx('امسح التصفية', 'Clear filters')}</Button>} />
          : <DataTable label={tx('الاشتراكات', 'Subscriptions')} rows={rows} rowKey={(x) => x.id} columns={cols} card={(x) => (
            <div className="space-y-1.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold"><Ref>{x.id}</Ref> · {x.customer[lang]}</span><Badge tone={x.status === 'active' ? 'green' : x.status === 'paused' ? 'amber' : 'gray'}>{statusLabel(x.status)[lang]}</Badge></div>
              <p className="truncate text-muted">{names(x)}</p>
              <p className="text-xs text-muted">{intervalOf(x.interval).label[lang]} · {x.status === 'cancelled' ? '—' : day(x.next)} · <Money v={cyclePrice(x)} /></p>
              <RowActions x={x} on={on} onCancel={() => setCancelId(x.id)} />
            </div>
          )} />}
      </Card>

      {ask && (
        <Modal size="lg" title={tx('إنشاء طلبات التجديد المستحقة', 'Create due renewal orders')} description={tx('راجع قبل الإنشاء: ما يُنشأ وما يُتخطّى ولماذا.', 'Review first: what is created, what is skipped and why.')} onClose={() => setAsk(false)}
          footer={<><Button variant="secondary" onClick={() => setAsk(false)}>{tx('إلغاء', 'Cancel')}</Button><Button disabled={!due.length} onClick={() => { const r = createDueRenewals(); setDone(r); setAsk(false); toast({ tone: 'ok', text: tx(`أُنشئ ${r.created.length} طلب تجديد.`, `${r.created.length} renewal orders created.`) }); }}>{tx(`أنشئ ${due.length} ${due.length === 1 ? 'طلبًا' : 'طلبات'}`, `Create ${due.length}`)}</Button></>}>
          <ul className="divide-y divide-border rounded-xl border border-border text-sm">
            {plan.map((p) => (
              <li key={p.sub.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                <Ref>{p.sub.id}</Ref><span className="min-w-0 flex-1 truncate">{p.sub.customer[lang]} · {names(p.sub)}</span>
                <Money v={p.amount} />
                <Badge tone={p.ok ? 'green' : 'red'}>{p.ok ? tx('يُنشأ', 'Created') : `${tx('يُتخطّى', 'Skipped')}: ${reason(p.reason!)}`}</Badge>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">{tx('كل طلب يُنشأ بانتظار الدفع برابط دفع يُرسل للعميل؛ لا يُخصم شيء من بطاقة. المخزون يُحجز عند الدفع.', 'Each order waits for payment by a payment link sent to the customer; no card is charged. Stock is held once paid.')}<Simulated /></p>
        </Modal>
      )}
      {cancelSub && (
        <Modal title={tx(`إلغاء ${cancelSub.id}؟`, `Cancel ${cancelSub.id}?`)} onClose={() => setCancelId(null)}
          footer={<><Button variant="secondary" onClick={() => setCancelId(null)}>{tx('تراجع', 'Keep')}</Button><Button variant="danger" onClick={() => { subCancel(cancelSub.id, 'merchant'); setCancelId(null); toast({ tone: 'info', text: tx('أُلغي الاشتراك.', 'Subscription cancelled.') }); }}>{tx('ألغِ الاشتراك', 'Cancel subscription')}</Button></>}>
          <p className="text-sm">{cyclesLeft(cancelSub) > 0 ? tx(`وافق العميل على ${cancelSub.minCycles} توصيلات وبقي ${cyclesLeft(cancelSub)}. الإلغاء من جهتك مسموح، وسيُسجّل باسمك.`, `The customer agreed to ${cancelSub.minCycles} deliveries; ${cyclesLeft(cancelSub)} left. You may still cancel; it is logged under your name.`) : tx('لن تُنشأ تجديدات بعد الإلغاء. الطلبات السابقة لا تتأثر.', 'No renewals after cancelling. Past orders are not affected.')}</p>
        </Modal>
      )}
    </div>
  );
}

function RowActions({ x, on, onCancel }: { x: Subscription; on: boolean; onCancel: () => void }) {
  const tx = useTx();
  if (x.status === 'cancelled') return null;
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {x.status === 'active' && <Button size="sm" variant="ghost" disabled={!on} onClick={() => subSkip(x.id, 'merchant')} aria-label={tx(`تخطَّ التوصيلة القادمة في ${x.id}`, `Skip next delivery of ${x.id}`)}><SkipForward className="size-4" aria-hidden="true" /></Button>}
      {x.status === 'active'
        ? <Button size="sm" variant="ghost" disabled={!on} onClick={() => subPause(x.id, 'merchant')} aria-label={tx(`أوقف ${x.id} مؤقتًا`, `Pause ${x.id}`)}><Pause className="size-4" aria-hidden="true" /></Button>
        : <Button size="sm" variant="ghost" disabled={!on} onClick={() => subResume(x.id, 'merchant')} aria-label={tx(`استأنف ${x.id}`, `Resume ${x.id}`)}><Play className="size-4" aria-hidden="true" /></Button>}
      <Button size="sm" variant="ghost" onClick={onCancel} aria-label={tx(`ألغِ ${x.id}`, `Cancel ${x.id}`)}><X className="size-4" aria-hidden="true" /></Button>
    </div>
  );
}

/* ───────────── Settings ───────────── */

function Settings({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<SubscribeSettings>(id, SUBSCRIBE_DEFAULTS, subscribeProblems);
  const s = d.draft;
  const errs = d.errs as SubscribeError[];
  const all = productsStore.use().filter((p) => p.status === 'active');
  const shippable = all.filter((p) => traits(p.type).warehouse);
  const [pq, setPq] = useState('');
  const [prev, setPrev] = useState<IntervalId | undefined>('m1');
  const list = shippable.filter((p) => !pq.trim() || `${p.name.ar} ${p.name.en} ${p.sku}`.toLowerCase().includes(pq.trim().toLowerCase()));
  const sample = shippable.find((p) => s.productIds.includes(p.id)) ?? shippable[0];
  const errText: Record<SubscribeError, string> = {
    products: tx('اختر منتجًا واحدًا على الأقل', 'Choose at least one product'), intervals: tx('اختر مدة واحدة على الأقل', 'Choose at least one period'),
    pct: tx(`الخصم من ٠ إلى ${MAX_PCT}٪`, `Discount 0–${MAX_PCT}%`), min: tx(`الحد الأدنى من ٠ إلى ${MAX_MIN_CYCLES}`, `Minimum 0–${MAX_MIN_CYCLES}`), remind: tx(`التذكير من ٠ إلى ${MAX_REMIND} يومًا`, `Reminder 0–${MAX_REMIND} days`),
  };
  const err = (k: SubscribeError) => (errs.includes(k) ? errText[k] : null);

  const settings = (
    <>
      <Card aria-labelledby="sb-prod">
        <CardHeader id="sb-prod" title={tx('منتجات الاشتراك', 'Subscription products')} hint={<InfoHint>{tx('تظهر المنتجات التي تُشحن فقط (لا الرقمية ولا الحجوزات).', 'Only products that ship are listed (not digital or bookings).')}</InfoHint>} />
        <fieldset className="space-y-2 px-5 pb-5">
          <legend className="sr-only">{tx('منتجات الاشتراك', 'Subscription products')}</legend>
          <p className="text-[13px] text-muted">{tx(`${s.productIds.length} مختار`, `${s.productIds.length} chosen`)}</p>
          <SearchInput value={pq} onChange={setPq} placeholder={tx('ابحث باسم المنتج أو رمزه', 'Search by name or SKU')} />
          <ul className={cn('max-h-60 divide-y divide-border overflow-y-auto rounded-xl border', err('products') ? 'border-red-500' : 'border-border')}>
            {list.map((p) => (
              <li key={p.id}><label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-surface-2">
                <Checkbox checked={s.productIds.includes(p.id)} onChange={(v) => d.set({ productIds: v ? [...s.productIds, p.id] : s.productIds.filter((x) => x !== p.id) })} label={p.name[lang]} />
                <span className="min-w-0 flex-1 truncate">{p.name[lang]}</span><Money v={p.price} className="text-xs text-muted" />
              </label></li>
            ))}
            {!list.length && <li className="px-3 py-4 text-center text-sm text-muted">{tx('لا منتج بهذا البحث', 'No product matches')}</li>}
          </ul>
          {err('products') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{err('products')}</p>}
        </fieldset>
      </Card>
      <Card aria-labelledby="sb-terms">
        <CardHeader id="sb-terms" title={tx('المدد والخصم والشروط', 'Periods, discount and terms')} />
        <div className="space-y-4 px-5 pb-5">
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold text-fg">{tx('المدد المتاحة للعميل', 'Periods offered')}</legend>
            <div className="flex flex-wrap gap-2">
              {INTERVALS.map((i) => (
                <label key={i.id} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                  <Checkbox checked={s.intervals.includes(i.id)} onChange={(v) => d.set({ intervals: INTERVALS.map((x) => x.id).filter((x) => (x === i.id ? v : s.intervals.includes(x))) })} label={i.label[lang]} />{i.label[lang]}
                </label>
              ))}
            </div>
            {err('intervals') && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{err('intervals')}</p>}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={tx('خصم الاشتراك ٪', 'Subscribe discount %')} error={err('pct')} hint={tx('على كل توصيلة', 'On every delivery')}>{(p) => <NumInput {...p} value={s.pct} onChange={(n) => d.set({ pct: n })} />}</Field>
            <Field label={tx('أقل عدد توصيلات', 'Minimum deliveries')} error={err('min')} hint={tx('٠ = إلغاء في أي وقت', '0 = cancel any time')}>{(p) => <NumInput {...p} value={s.minCycles} onChange={(n) => d.set({ minCycles: n })} />}</Field>
            <Field label={tx('التذكير قبل التجديد (أيام)', 'Remind before renewal (days)')} error={err('remind')} hint={tx('٠ = بلا تذكير', '0 = no reminder')}>{(p) => <NumInput {...p} value={s.remindDays} onChange={(n) => d.set({ remindDays: n })} />}</Field>
          </div>
          <p className="text-xs text-muted">{tx('الشروط تُحفظ مع كل اشتراك عند إنشائه؛ تغييرها لاحقًا لا يغيّر اشتراكات قائمة. العميل يستطيع دائمًا التخطّي والإيقاف المؤقت.', 'Terms are stored with each subscription when it starts; changing them later does not change existing ones. Shoppers can always skip and pause.')}</p>
        </div>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('صفحة المنتج', 'Product page')} note={tx('السعر من منتج حقيقي في متجرك.', 'Price from a real product in your store.')}>
      {sample && !errs.length ? <><p className="mb-2 text-sm font-semibold">{sample.name[lang]}</p><SubscribeChoiceView s={s} unit={sample.price} choice={prev} onPick={(v) => setPrev(v ?? undefined)} signed name="sub-preview" /></>
        : <p className="py-10 text-center text-sm text-muted">{tx('أصلح الإعدادات لعرض المعاينة', 'Fix the settings to preview')}</p>}
    </PreviewFrame>
  );
  return (
    <>
      <AppLayout results={null} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
