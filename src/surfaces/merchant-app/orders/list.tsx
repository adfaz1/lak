// Orders list (`#/m/orders?view=…&q=…`): views as chips with counts, search by any detail, compact cards, more on scroll.
// «تحديد» turns on selection: tap cards to pick, «حدد الكل» takes every order in the view, then one action for all (bulk.tsx).
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlarmClock, CheckSquare, ScanLine, Search, SearchX, ShoppingBag, Square, X } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { replace, type Route } from '../../../core/router';
import { total, units, type Order } from '../../merchant/domain';
import { FulBadge, PayBadge, ShipBadge, useAge } from '../../dashboard/orders/ui';
import { skuPhoto } from '../../dashboard/model/media';
import { Badge, EmptyState, Money, ProductImage, Ref, cn, useTx } from '../../../ds/ui';
import { BigButton, TopBar } from '../kit';
import { useToast } from '../../../ds/kit';
import { BulkPicker, BulkRun, type MBulk } from './bulk';
import { mhref } from '../nav';
import { M_VIEWS, byNewest, inMView, readView, searchOrders, type MatchField, type MView } from './model';
import { CodBadge, ohrefM, useCod, useCustomers, useOrderAccess, useOrders } from './ui';

const STEP = 30;

export default function OrdersList({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const age = useAge();
  const all = useOrders();
  const customers = useCustomers();
  const access = useOrderAccess();
  const cod = useCod();
  const view = readView(route.query.get('view'));
  const qUrl = route.query.get('q') ?? '';
  const [q, setQ] = useState(qUrl);
  const [shown, setShown] = useState(STEP);
  useEffect(() => { setQ(qUrl); }, [qUrl]);
  // Typing updates the URL in place (no history entry per letter), so Back and reload keep the search.
  useEffect(() => {
    if (q === qUrl) return;
    const t = window.setTimeout(() => replace(ohrefM('', { view: view === 'needs' ? undefined : view, q: q.trim() ? q : undefined })), 200);
    return () => window.clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setShown(STEP); }, [view, qUrl]);
  // Selection (null = off). Changing the view or the search clears it, so an action never reaches orders you cannot see.
  const [sel, setSel] = useState<Set<string> | null>(null);
  const [pick, setPick] = useState(false);
  const [act, setAct] = useState<MBulk | null>(null);
  const toast = useToast();
  useEffect(() => { setSel((x) => (x ? new Set() : x)); }, [view, qUrl]);
  const toggle = (ref: string) => setSel((x) => { if (!x) return x; const n = new Set(x); if (n.has(ref)) n.delete(ref); else n.add(ref); return n; });

  const { base, why } = useMemo(() => { const r = searchOrders(all, qUrl, customers); return { base: r.orders, why: r.why }; }, [all, qUrl, customers]);
  const counts = useMemo(() => Object.fromEntries(M_VIEWS.map((v) => [v, base.filter((o) => inMView(v, o, cod)).length])) as Record<MView, number>, [base, cod]);
  const rows = useMemo(() => base.filter((o) => inMView(view, o, cod)).sort(byNewest), [base, view, cod]);
  const page = rows.slice(0, shown);
  const chosen = useMemo(() => (sel ? rows.filter((o) => sel.has(o.ref)) : []), [rows, sel]);
  const allOn = !!sel && rows.length > 0 && chosen.length === rows.length;

  // Load the next batch when the end of the list comes into view.
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current; if (!el || shown >= rows.length || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setShown((n) => n + STEP); }, { rootMargin: '400px' });
    io.observe(el); return () => io.disconnect();
  }, [shown, rows.length]);

  const name: Record<MView, string> = {
    needs: tx('يحتاج تجهيزًا', 'To fulfil'), ontime: tx('ضمن مهلة 24 ساعة', 'Within 24 hours'), carrier: tx('بانتظار الناقل', 'Awaiting carrier'), cod: tx('تأكيد الدفع عند الاستلام', 'COD to confirm'), late: tx('متأخر', 'Late'),
    payfail: tx('دفع لم يكتمل', 'Payment failed'), shipped: tx('شُحن', 'Shipped'), returns: tx('مرتجعات واستردادات', 'Returns & refunds'), all: tx('الكل', 'All'),
  };
  const fieldName: Record<MatchField, string> = { ref: tx('رقم الطلب', 'order no.'), customer: tx('الاسم', 'name'), phone: tx('الجوال', 'mobile'), city: tx('المدينة/العنوان', 'city/address'), product: tx('المنتج', 'product'), sku: 'SKU', email: tx('البريد', 'email'), tag: tx('الوسم', 'tag') };
  const empty: Record<MView, string> = {
    needs: tx('لا طلبات تنتظر التجهيز. أحسنت!', 'Nothing waiting to be fulfilled. Well done!'),
    cod: tx('لا طلبات دفع عند الاستلام تنتظر التأكيد. تظهر هنا حين يطلب عميل الدفع عند الاستلام.', 'No cash-on-delivery orders to confirm. They appear here when a customer chooses cash on delivery.'),
    ontime: tx('لا طلبات مدفوعة ضمن مهلة الـ24 ساعة تنتظر التجهيز.', 'No paid orders inside the 24-hour window waiting to be fulfilled.'),
    carrier: tx('لا طرود تنتظر استلام الناقل.', 'No parcels waiting for the carrier.'),
    late: tx('لا طلبات متأخرة.', 'No late orders.'), payfail: tx('لا طلبات فشل دفعها.', 'No failed payments.'),
    shipped: tx('لا شحنات بعد.', 'No shipments yet.'), returns: tx('لا مرتجعات ولا استردادات.', 'No returns or refunds.'), all: tx('لا طلبات بعد.', 'No orders yet.'),
  };

  if (!access.see) return null;
  return (
    <>
      <TopBar title={tx('الطلبات', 'Orders')} sub={tx(`${rows.length} ${name[view]}`, `${rows.length} · ${name[view]}`)}
        actions={<>
          {access.bulk && rows.length > 0 && <button type="button" onClick={() => setSel((x) => (x ? null : new Set()))} aria-pressed={!!sel} data-m-select
            className={cn('min-h-11 rounded-full px-3 text-sm font-semibold', sel ? 'bg-brand-600 text-white' : 'text-brand-700 hover:bg-surface-2 dark:text-brand-300')}>{sel ? tx('إنهاء التحديد', 'Done selecting') : tx('تحديد', 'Select')}</button>}
          <a href={mhref('scan')} className="grid size-11 place-items-center rounded-full text-fg hover:bg-surface-2" aria-label={tx('امسح رمز طلب', 'Scan an order code')}><ScanLine className="size-5" aria-hidden="true" /></a>
        </>} />
      <div className="sticky top-14 z-10 space-y-2 border-b border-border bg-bg/95 px-4 pb-2 pt-3 backdrop-blur" style={{ top: 'calc(56px + var(--safe-area-inset-top, env(safe-area-inset-top)))' }}>
        <form role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement)?.blur(); }} className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden="true" />
          <label htmlFor="m-orders-q" className="sr-only">{tx('ابحث في الطلبات', 'Search orders')}</label>
          <input id="m-orders-q" data-m-orders-search type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
            placeholder={tx('رقم، اسم، جوال، مدينة، منتج أو SKU', 'No., name, mobile, city, product or SKU')}
            className="h-12 w-full rounded-2xl border border-border bg-surface pe-11 ps-10 text-[15px] text-fg placeholder:text-subtle [&::-webkit-search-cancel-button]:appearance-none" />
          {q && <button type="button" onClick={() => { setQ(''); replace(ohrefM('', { view: view === 'needs' ? undefined : view })); }} aria-label={tx('امسح البحث', 'Clear search')} className="absolute end-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted"><X className="size-4" aria-hidden="true" /></button>}
        </form>
        <nav aria-label={tx('عروض الطلبات', 'Order views')} className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <ul className="flex w-max gap-2">
            {M_VIEWS.map((v) => (
              <li key={v}>
                <a href={ohrefM('', { view: v === 'needs' ? undefined : v, q: qUrl || undefined })} aria-current={v === view ? 'page' : undefined} data-m-view={v}
                  className={cn('inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold no-underline',
                    v === view ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg')}>
                  {name[v]}
                  <span className={cn('rounded-full px-1.5 text-xs tabular-nums', v === view ? 'bg-white/20' : v === 'cod' && counts.cod ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200' : 'bg-surface-2 text-muted')}><bdi dir="ltr">{counts[v]}</bdi></span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="space-y-2 px-4 pb-6 pt-3">
        {qUrl.trim() && <p className="text-xs text-muted" role="status">{tx(`${base.length} طلب يطابق «${qUrl}»`, `${base.length} orders match “${qUrl}”`)}{view !== 'all' && base.length !== rows.length && <> · <a className="font-semibold text-brand-700 dark:text-brand-300" href={ohrefM('', { view: 'all', q: qUrl })}>{tx('اعرضها كلها', 'Show all')}</a></>}</p>}
        {!rows.length ? (
          <div className="rounded-2xl border border-border bg-surface">
            <EmptyState as="h2" icon={qUrl ? <SearchX className="size-6" aria-hidden="true" /> : <ShoppingBag className="size-6" aria-hidden="true" />}
              title={qUrl ? tx(`لا نتائج لـ«${qUrl}» هنا`, `No results for “${qUrl}” here`) : empty[view]}>
              {qUrl ? tx('جرّب رقم الطلب، أو الجوال بأي صيغة (05… أو ‎+966…)، أو اسم المنتج.', 'Try the order number, the mobile in any format (05… or +966…), or a product name.') : null}
            </EmptyState>
          </div>
        ) : (
          <ul className="space-y-2" data-m-orders-list>
            {page.map((o) => <li key={o.ref}><OrderCard o={o} money={access.money} codS={cod(o)} age={age(o.hoursAgo)} lang={lang} why={why.get(o.ref)?.map((f) => fieldName[f])} picked={sel ? sel.has(o.ref) : undefined} onPick={() => toggle(o.ref)} /></li>)}
          </ul>
        )}
        {shown < rows.length && (
          <div ref={end} className="pt-2">
            <button type="button" onClick={() => setShown((n) => n + STEP)} className="min-h-12 w-full rounded-2xl border border-border bg-surface text-sm font-semibold text-fg">{tx(`اعرض المزيد (بقي ${rows.length - shown})`, `Show more (${rows.length - shown} left)`)}</button>
          </div>
        )}
      </div>
      {sel && (
        <div className="sticky z-20 px-4 pb-2" style={{ bottom: 'calc(80px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom)))' }} data-m-bulkbar>
          <div className="flex items-center gap-2 rounded-2xl border border-border bg-surface p-2 shadow-lg">
            <button type="button" onClick={() => setSel(allOn ? new Set() : new Set(rows.map((o) => o.ref)))} data-m-select-all
              className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-brand-700 dark:text-brand-300">{allOn ? tx('ألغِ الكل', 'Clear all') : tx(`حدد الكل (${rows.length})`, `Select all (${rows.length})`)}</button>
            <BigButton disabled={!chosen.length} onClick={() => setPick(true)} data-m-bulk-open>{chosen.length ? tx(`إجراء على ${chosen.length}`, `Act on ${chosen.length}`) : tx('اختر طلبات', 'Pick orders')}</BigButton>
          </div>
        </div>
      )}
      {pick && <BulkPicker orders={chosen} onClose={() => setPick(false)} onPick={(a) => { setPick(false); setAct(a); }} />}
      {act && <BulkRun action={act} orders={chosen} onClose={(ok) => {
        setAct(null);
        if (ok.length) { setSel((x) => { if (!x) return x; const n = new Set(x); ok.forEach((r) => n.delete(r)); return n; }); toast({ tone: 'ok', text: tx(`تم على ${ok.length} طلب`, `Done on ${ok.length} orders`) }); }
      }} />}
    </>
  );
}

function OrderCard({ o, money, codS, age, lang, why, picked, onPick }: { o: Order; money: boolean; codS: ReturnType<ReturnType<typeof useCod>>; age: string; lang: 'ar' | 'en'; why?: string[]; picked?: boolean; onPick: () => void }) {
  const tx = useTx();
  const selecting = picked !== undefined;
  const Box = picked ? CheckSquare : Square;
  const n = units(o);
  const late = o.pay === 'paid' && o.ful !== 'done' && o.hoursAgo > 24 && !o.cancelled;
  return (
    <a href={ohrefM(o.ref)} data-m-order={o.ref} data-m-picked={selecting ? String(picked) : undefined}
      role={selecting ? 'checkbox' : undefined} aria-checked={selecting ? picked : undefined}
      onClick={selecting ? (e) => { e.preventDefault(); onPick(); } : undefined}
      className={cn('block rounded-2xl border bg-surface p-3.5 no-underline active:bg-surface-2', picked ? 'border-brand-600 ring-1 ring-brand-600' : 'border-border')}>
      <div className="flex items-start gap-3">
        {selecting && <Box className={cn('mt-3 size-6 shrink-0', picked ? 'text-brand-600 dark:text-brand-300' : 'text-subtle')} aria-hidden="true" />}
        <ProductImage src={skuPhoto(o.items[0]?.sku ?? '')} alt="" size={48} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-[15px] font-bold text-fg"><Ref>#{o.ref}</Ref> <span className="font-semibold">· {o.customer[lang]}</span></p>
            {money ? <Money v={total(o)} className="shrink-0 text-sm font-bold text-fg" /> : null}
          </div>
          <p className="mt-0.5 truncate text-xs text-muted">{(o.address?.city ?? o.city)[lang]} · {tx(`${n} ${n === 1 ? 'قطعة' : 'قطع'}`, `${n} ${n === 1 ? 'item' : 'items'}`)} · {age}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {o.cancelled ? <Badge tone="gray">{tx('ملغى', 'Cancelled')}</Badge> : <><PayBadge o={o} /><FulBadge o={o} />{o.ship !== 'none' && <ShipBadge o={o} />}</>}
            <CodBadge s={codS} />
            {late && <Badge tone="red" icon={<AlarmClock className="size-3" aria-hidden="true" />}>{tx('متأخر', 'Late')}</Badge>}
          </div>
          {why && why.length > 0 && <p className="mt-1.5 text-[11px] text-muted">{tx('طابق: ', 'Matched: ')}{why.join(tx('، ', ', '))}</p>}
        </div>
      </div>
    </a>
  );
}
