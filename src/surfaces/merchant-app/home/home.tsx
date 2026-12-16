// «يحتاجك الآن» — the app's first screen answers "what needs me right now?". The list is the dashboard's work centre
// queue (dashboard/work: same items, same role filter, same snooze/done state and log), grouped by urgency, with one
// action each that opens the matching app screen (or the dashboard when the app has none, said so).
import { useMemo, useState, type ReactNode } from 'react';
import {
  AlarmClock, ArrowLeft, Boxes, CheckCircle2, Check, Clock, CreditCard, ExternalLink, Landmark, MessageCircle, PackageCheck,
  PlugZap, Radio, RotateCcw, ShieldAlert, Workflow, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { useLang } from '../../../core/lang';
import { cn, Money, useTx } from '../../../ds/ui';
import { useToast } from '../../../ds/kit';
import { ordersStore } from '../../merchant/stores';
import { markDone, reopen, snooze, snoozeUntil, split, SNOOZES, type SnoozeFor, type WorkItem } from '../../dashboard/work/model';
import { queueStore, useWho, useWork } from '../../dashboard/work/state';
import { useImpact, useWorkText } from '../../dashboard/work/parts';
import { sectionHref } from '../../dashboard/pages';
import { BigButton, Page, Section, Sheet } from '../kit';
import { mhref } from '../nav';
import { appTarget, byUrgency, canSeeMoney, change, todayCard, URGENCIES, type Urgency } from './model';
import { DemoOrderButton, HomeBar, InstallCard, NoticeBanner } from './parts';

export default function Home() {
  const tx = useTx();
  const { lang } = useLang();
  const { all, mine, role } = useWork();
  const qs = queueStore.use();
  const [now, setNow] = useState(() => Date.now());
  const [allLater, setAllLater] = useState(false);
  const parts = useMemo(() => split(qs, mine, now), [qs, mine, now]);
  const groups = byUrgency(parts.open);
  const hidden = all.length - mine.length;
  const money = canSeeMoney(role);
  const date = new Date().toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const head: Record<Urgency, { title: string; hint: string; dot: string }> = {
    now: { title: tx('الآن', 'Right now'), hint: tx('مال معلّق أو تأخير', 'Money held up or delays'), dot: 'bg-red-500' },
    today: { title: tx('خلال اليوم', 'Today'), hint: tx('تجهيز ومخزون قد يفوّت مبيعات', 'Fulfilment and stock that may cost sales'), dot: 'bg-amber-500' },
    later: { title: tx('حين تفرغ', 'When you can'), hint: tx('لا يوقف البيع', 'Not blocking sales'), dot: 'bg-sky-500' },
  };

  return (
    <>
      <HomeBar sub={date} />
      <Page>
        <NoticeBanner />
        <TodayCard money={money} />

        <Section title={<span className="text-base">{tx('يحتاجك الآن', 'Needs you now')}</span>}
          action={<a href={sectionHref('work')} className="inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold text-brand-700 no-underline dark:text-brand-300">{tx('مركز العمل في اللوحة', 'Work centre (dashboard)')}<ExternalLink className="size-3.5" aria-hidden="true" /></a>}>
          {parts.open.length === 0 ? (
            <div data-m-calm className="rounded-2xl border border-border bg-surface px-5 py-8 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="size-7" aria-hidden="true" /></span>
              <p className="mt-3 text-lg font-bold text-fg">{tx('ما فيه شيء ينتظرك', 'Nothing is waiting on you')}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{tx('الطلبات والمخزون والمدفوعات بخير لدورك، أو أجّلتها. أي جديد يظهر هنا ويصلك إشعار.', 'Orders, stock and payments are fine for your role, or you snoozed them. Anything new shows here and you get a notice.')}</p>
            </div>
          ) : (
            <div className="space-y-5">
              {URGENCIES.filter((u) => groups[u].length).map((u) => (
                <div key={u} data-m-urgency={u}>
                  <p className="mb-2 flex items-center gap-2 text-[13px] font-bold text-fg"><span className={cn('size-2 rounded-full', head[u].dot)} aria-hidden="true" />{head[u].title}<span className="font-normal text-muted">· {head[u].hint}</span></p>
                  <ul className="space-y-3">{(u === 'later' && !allLater ? groups[u].slice(0, 2) : groups[u]).map((x) => <WorkCard key={x.id} x={x} money={money} onChange={() => setNow(Date.now())} />)}</ul>
                  {u === 'later' && !allLater && groups[u].length > 2 && (
                    <button type="button" onClick={() => setAllLater(true)} data-m-more-later className="mt-2 min-h-11 w-full rounded-xl border border-dashed border-border text-sm font-semibold text-brand-700 dark:text-brand-300">{tx(`اعرض ${groups[u].length - 2} أخرى`, `Show ${groups[u].length - 2} more`)}</button>
                  )}
                </div>
              ))}
            </div>
          )}
          {hidden > 0 && <p className="mt-3 text-xs leading-relaxed text-muted">{tx(`${hidden} بنود أخرى تخص أدوارًا غير دورك فلا تظهر لك.`, `${hidden} more items belong to other roles and are not shown to you.`)}</p>}
        </Section>

        {(parts.snoozed.length > 0 || parts.done.length > 0) && <Later snoozed={parts.snoozed} done={parts.done} until={qs.snoozed} onChange={() => setNow(Date.now())} />}

        <Section>
          <a href={mhref('live')} data-m-live-link className="flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 no-underline active:bg-surface-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400" aria-hidden="true"><Radio className="size-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold text-fg">{tx('يوم الحملة: البث المباشر', 'Campaign day: live view')}</span><span className="block text-xs text-muted">{tx('مبيعات وطلبات اليوم لحظة بلحظة', 'Today’s sales and orders as they happen')}</span></span>
            {lang === 'ar' ? <ChevronLeft className="size-5 text-muted" aria-hidden="true" /> : <ChevronRight className="size-5 text-muted" aria-hidden="true" />}
          </a>
        </Section>

        <Section><DemoOrderButton /></Section>
        <InstallCard />
      </Page>
    </>
  );
}

/* ───────────── Today ───────────── */

function TodayCard({ money }: { money: boolean }) {
  const tx = useTx();
  const orders = ordersStore.use();
  const c = useMemo(() => todayCard(orders), [orders]);
  const toConfirm = useMemo(() => orders.filter((o) => o.hoursAgo < 12 && !o.confirmed && !o.cancelled && o.pay !== 'failed').length, [orders]);
  const delta = (a: number | null, b: number | null) => {
    const d = change(a, b);
    if (d === null) return <span className="text-[11px] text-subtle">{tx('لا مقارنة', 'no comparison')}</span>;
    return <span className={cn('text-[11px] font-semibold tabular-nums', d > 0 ? 'text-emerald-600 dark:text-emerald-400' : d < 0 ? 'text-red-600 dark:text-red-400' : 'text-muted')}><bdi dir="ltr">{d > 0 ? '+' : ''}{d}%</bdi> {tx('عن أمس', 'vs yesterday')}</span>;
  };
  const tile = (label: string, value: ReactNode, sub: ReactNode, key: string) => (
    <div className="min-w-0 rounded-xl bg-surface-2 p-3" data-m-today={key}>
      <p className="truncate text-xs text-muted">{label}</p>
      <p className="mt-0.5 truncate text-lg font-bold tabular-nums text-fg">{value}</p>
      <p className="mt-0.5 truncate">{sub}</p>
    </div>
  );
  return (
    <Section>
      <div className="rounded-2xl border border-border bg-surface p-4" aria-labelledby="h-today">
        <h2 id="h-today" className="text-sm font-bold text-fg">{tx('اليوم', 'Today')}</h2>
        {money ? (
          <>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-x-3">
              <div className="min-w-0"><p className="text-xs text-muted">{tx('مبيعات مدفوعة', 'Paid sales')}</p>
                <p className="text-3xl font-bold tracking-tight tabular-nums text-fg" data-m-today="sales"><Money v={c.today.sales} /></p></div>
              <p className="pb-1">{delta(c.today.sales, c.yesterday.sales)}</p>
            </div>
            {c.today.codDue > 0 && <p className="mt-1 text-xs text-muted" data-m-today="cod-due">{tx('+ عند الاستلام بانتظار التحصيل ', '+ cash on delivery not collected yet ')}<Money v={c.today.codDue} className="font-semibold text-fg" /></p>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {tile(tx('الطلبات', 'Orders'), c.today.orders, delta(c.today.orders, c.yesterday.orders), 'orders')}
              {tile(tx('متوسط الطلب', 'Average order'), c.today.aov === null ? '—' : <Money v={c.today.aov} />, delta(c.today.aov, c.yesterday.aov), 'aov')}
            </div>
          </>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {tile(tx('طلبات اليوم', 'Orders today'), c.today.orders, delta(c.today.orders, c.yesterday.orders), 'orders')}
              {tile(tx('تنتظر التأكيد', 'Awaiting confirmation'), toConfirm, <span className="text-[11px] text-subtle">{tx('طلبات اليوم', 'today’s orders')}</span>, 'confirm')}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted" data-m-nomoney>{tx('المبالغ تظهر للمالك والمالية والتسويق فقط حسب صلاحيات الفريق.', 'Amounts are shown to the owner, finance and marketing only, per team permissions.')}</p>
          </>
        )}
        <p className="mt-2 text-[11px] leading-snug text-subtle">{tx('بنفس حساب «اليوم» في لوحة التحكم، ومقارنةً بالـ24 ساعة التي قبله.', 'Same “today” as the dashboard, compared with the 24 hours before it.')}</p>
      </div>
    </Section>
  );
}

/* ───────────── One work item ───────────── */

function iconOf(x: WorkItem): ReactNode {
  const s = x.action.section;
  if (x.facts?.problem === 'external') {
    if (s === 'inbox') return <MessageCircle className="size-5" />;
    if (s === 'apps') return <ShieldAlert className="size-5" />;
    return <Landmark className="size-5" />;
  }
  return ({ late: <AlarmClock className="size-5" />, payfail: <CreditCard className="size-5" />, fulfil: <PackageCheck className="size-5" />, refunds: <RotateCcw className="size-5" />, stock: <Boxes className="size-5" />, settlement: <Landmark className="size-5" />, integration: <PlugZap className="size-5" />, automation: <Workflow className="size-5" /> } as Record<string, ReactNode>)[x.kind] ?? <Clock className="size-5" />;
}
const TINT = { 3: 'bg-red-500/10 text-red-600 dark:text-red-400', 2: 'bg-amber-500/12 text-amber-700 dark:text-amber-300', 1: 'bg-sky-500/10 text-sky-700 dark:text-sky-300' } as const;

function WorkCard({ x, money, onChange }: { x: WorkItem; money: boolean; onChange: () => void }) {
  const tx = useTx();
  const toast = useToast();
  const who = useWho();
  const text = useWorkText()(x);
  const impact = useImpact()(x);
  const target = appTarget(x);
  const [sheet, setSheet] = useState(false);
  const act = (fn: () => void, msg: string) => {
    const before = queueStore.get();
    fn(); onChange();
    toast({ tone: 'ok', text: msg, action: { label: tx('تراجع', 'Undo'), run: () => { queueStore.set(before); onChange(); } } });
  };
  const label: Record<SnoozeFor, string> = { '1h': tx('ساعة', '1 hour'), '4h': tx('4 ساعات', '4 hours'), tomorrow: tx('غدًا 8 صباحًا', 'Tomorrow 8:00') };
  const fulfilFlow = x.kind === 'fulfil' || x.kind === 'late';
  return (
    <li data-m-work={x.id} className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl', TINT[x.severity])} aria-hidden="true">{iconOf(x)}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold leading-snug text-fg">{text.title}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-muted">{[impact, text.why].filter(Boolean).join(' · ')}</p>
          {money && x.money > 0 && <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 text-sm"><Money v={x.money} className="font-bold text-fg" /><span className="text-xs text-subtle">{text.money}</span></p>}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <a href={target.href} data-m-work-go className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 text-sm font-bold text-white no-underline hover:bg-brand-700">
          <span className="truncate">{target.inApp && (fulfilFlow || x.kind === 'stock') ? (fulfilFlow ? tx('افتح الطلبات', 'Orders') : tx('افتح المخزون', 'Stock')) : text.cta}</span>
          {target.inApp ? <ArrowLeft className="size-4 shrink-0 ltr:rotate-180" aria-hidden="true" /> : <ExternalLink className="size-4 shrink-0" aria-hidden="true" />}
        </a>
        <button type="button" data-m-done onClick={() => act(() => queueStore.set((s) => markDone(s, x, who, Date.now())), tx(`«${text.title}» تم. يرجع إن تغيّر شيء.`, `“${text.title}” done. It comes back if anything changes.`))}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-xl border border-border px-3 text-sm font-semibold text-fg hover:bg-surface-2"><Check className="size-4" aria-hidden="true" />{tx('تم', 'Done')}</button>
        <button type="button" data-m-snooze onClick={() => setSheet(true)} aria-haspopup="dialog"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-xl border border-border px-3 text-sm font-semibold text-fg hover:bg-surface-2"><Clock className="size-4" aria-hidden="true" />{tx('لاحقًا', 'Later')}</button>
      </div>
      {!target.inApp && <p className="mt-1.5 text-[11px] text-subtle">{tx('يفتح في لوحة التحكم؛ لا توجد له شاشة في التطبيق بعد.', 'Opens in the dashboard; the app has no screen for it yet.')}</p>}
      {sheet && (
        <Sheet title={tx('ذكّرني بعد', 'Remind me in')} onClose={() => setSheet(false)}>
          <p className="mb-3 text-sm text-muted">{text.title}</p>
          <div className="space-y-2">
            {SNOOZES.map((c) => (
              <BigButton key={c} tone="secondary" className="w-full" data-m-snooze-for={c}
                onClick={() => { setSheet(false); act(() => queueStore.set((s) => snooze(s, x, snoozeUntil(c, new Date()), who, Date.now())), tx(`أُجّل «${text.title}» (${label[c]})`, `Snoozed “${text.title}” (${label[c]})`)); }}>{label[c]}</BigButton>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">{tx('يختفي من هنا ومن مركز العمل في اللوحة حتى الموعد، ويرجع بعده.', 'Hidden here and in the dashboard work centre until then; it comes back after.')}</p>
        </Sheet>
      )}
    </li>
  );
}

/* ───────────── Snoozed and done ───────────── */

function Later({ snoozed, done, until, onChange }: { snoozed: WorkItem[]; done: WorkItem[]; until: Record<string, number>; onChange: () => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const who = useWho();
  const text = useWorkText();
  const [open, setOpen] = useState(false);
  const fmt = (t: number) => new Date(t).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const rows = [...snoozed.map((x) => ({ x, s: 'snoozed' as const })), ...done.map((x) => ({ x, s: 'done' as const }))];
  return (
    <Section>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-m-later
        className="flex min-h-11 w-full items-center justify-between rounded-xl px-1 text-sm font-semibold text-muted">
        <span>{tx(`مؤجلة ${snoozed.length} · تمت ${done.length}`, `Snoozed ${snoozed.length} · Done ${done.length}`)}</span>
        <span className="text-brand-700 dark:text-brand-300">{open ? tx('إخفاء', 'Hide') : tx('عرض', 'Show')}</span>
      </button>
      {open && (
        <ul className="mt-1 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {rows.map(({ x, s }) => (
            <li key={x.id} className="flex items-center gap-3 px-4 py-2.5" data-m-later-row={x.id}>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-fg">{text(x).title}</span>
                <span className="block text-xs text-muted">{s === 'done' ? tx('تمت', 'Done') : tx(`حتى ${fmt(until[x.id] ?? 0)}`, `until ${fmt(until[x.id] ?? 0)}`)}</span></span>
              <button type="button" onClick={() => { queueStore.set((st) => reopen(st, x, who, Date.now())); onChange(); }}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-surface-2 dark:text-brand-300"><RotateCcw className="size-4" aria-hidden="true" />{tx('أعِده', 'Reopen')}</button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
