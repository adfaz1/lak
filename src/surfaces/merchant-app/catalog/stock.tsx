// Stock (`#/m/stock`): what is low or out (the dashboard's alert rule: available ≤ reorder point) and a count by
// scanning (`#/m/stock/count` → `/review`): pick a location, scan items (each scan +1, with − / + and an exact number),
// review the differences against the system, choose a reason, apply. Each changed line is written as one adjustment,
// exactly like the dashboard's count import, so it shows in `#/dashboard/inventory` (stock log).
import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, ClipboardList, Minus, Plus, ScanLine, Trash2, Warehouse } from 'lucide-react';
import { navigate, replace, type Route } from '../../../core/router';
import { useLang } from '../../../core/lang';
import { LOCATIONS, LOC_IDS, type LocId } from '../../merchant/domain';
import { ADJ_REASONS, type AdjReason } from '../../merchant/inventory';
import { levelsStore, ordersStore, productsStore, stockLogStore } from '../../merchant/stores';
import { useInvNames } from '../../dashboard/inventory/parts';
import { parseDelta } from '../../dashboard/inventory/model';
import { Badge, EmptyState, Ref, cn, useTx } from '../../../ds/ui';
import { Alert, useToast } from '../../../ds/kit';
import { BigButton, List, Page, Row, Section, Sheet, TopBar } from '../kit';
import { Scanner } from '../scanner';
import { mhref } from '../nav';
import { arAdjustments, arItems, arUnits, applyCount, driftSince, bumpCount, countDiffs, emptyCount, keepsStock, lowRows, removeCount, resolveCode, setCount } from './model';
import { countStore } from './store';
import { Chip, NoAccessCard, ProductThumb, commitStock, skuLabel, useAccess } from './parts';
import type { Product } from '../../merchant/catalog';

export function StockHome({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const acc = useAccess();
  const levels = levelsStore.use();
  const products = productsStore.use();
  const count = countStore.use();
  const view = route.query.get('v') === 'out' ? 'out' : route.query.get('v') === 'low' ? 'low' : 'all';
  const loc = (route.query.get('loc') ?? '') as LocId | '';
  const all = useMemo(() => lowRows(levels, products), [levels, products]);
  const rows = all.filter((r) => (!loc || r.loc === loc) && (view === 'all' || (view === 'out' ? r.available <= 0 : r.available > 0)));
  const go = (patch: Record<string, string | undefined>) => replace(mhref('stock', { v: view === 'all' ? undefined : view, loc: loc || undefined, ...patch }));
  const top = <TopBar title={tx('المخزون', 'Stock')} back={{ href: mhref('more'), label: tx('المزيد', 'More') }} />;
  if (!acc.inventory) return <>{top}<Page><NoAccessCard title={tx('لا تملك صلاحية المخزون', 'You don’t have access to Inventory')} /></Page></>;
  const outN = all.filter((r) => (!loc || r.loc === loc) && r.available <= 0).length;
  const lowN = all.filter((r) => (!loc || r.loc === loc) && r.available > 0).length;

  return (
    <>
      {top}
      <Page>
        <Section>
          {acc.adjust ? (
            <a href={mhref('stock/count')} data-m-count-start className="flex min-h-16 items-center gap-3 rounded-2xl bg-brand-600 px-4 py-3 text-white no-underline">
              <ScanLine className="size-7 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{count.counts.length ? tx('أكمل الجرد', 'Continue the count') : tx('جرد بالمسح', 'Count by scanning')}</span>
                <span className="block text-xs text-white/85">{count.counts.length && count.loc ? tx(`${LOCATIONS[count.loc].ar} · المعدود ${arItems(count.counts.length)}`, `${LOCATIONS[count.loc].en} · ${count.counts.length} items counted`) : tx('امسح القطع على الرف وراجع الفروق قبل الكتابة', 'Scan what’s on the shelf, review differences before writing')}</span></span>
            </a>
          ) : <p className="rounded-2xl border border-border bg-surface p-4 text-sm text-muted">{tx('الجرد وتعديل الكميات ليسا ضمن دورك؛ يمكنك المتابعة فقط.', 'Counting and adjusting aren’t part of your role; you can view only.')}</p>}
        </Section>
        <Section title={tx('يحتاج إعادة طلب', 'Needs reordering')} action={<a href="#/dashboard/inventory?tab=low" className="inline-flex min-h-11 items-center text-[13px] font-semibold text-brand-700 dark:text-brand-300">{tx('في لوحة التحكم', 'In the dashboard')}</a>}>
          <p className="mb-2 text-xs text-muted">{tx('القاعدة نفسها في تنبيهات اللوحة: المتاح وصل حد إعادة الطلب أو أقل.', 'Same rule as the dashboard alerts: available is at or below the reorder point.')}</p>
          <div className="-mx-4 mb-3 overflow-x-auto px-4 pb-1"><div className="flex w-max gap-2">
            {([['all', tx('الكل', 'All'), outN + lowN], ['out', tx('نفد', 'Out'), outN], ['low', tx('منخفض', 'Low'), lowN]] as const).map(([k, l, n]) => (
              <Chip key={k} on={view === k} onClick={() => go({ v: k === 'all' ? undefined : k })} data-m-stockview={k}>{l} <bdi dir="ltr" className="tabular-nums opacity-80">{n}</bdi></Chip>
            ))}
            <span className="h-6 w-px self-center bg-border" aria-hidden="true" />
            <Chip on={!loc} onClick={() => go({ loc: undefined })}>{tx('كل المواقع', 'All locations')}</Chip>
            {LOC_IDS.map((l) => <Chip key={l} on={loc === l} onClick={() => go({ loc: l })}>{LOCATIONS[l][lang]}</Chip>)}
          </div></div>
          {rows.length ? (
            <List>
              {rows.slice(0, 60).map((r) => (
                <Row key={`${r.sku}@${r.loc}`} href={r.product ? mhref(`products/${r.product.id}`, { from: 'stock' }) : undefined} data-m-low={`${r.sku}@${r.loc}`}
                  lead={r.product ? <ProductThumb p={r.product} size={44} /> : undefined}
                  title={r.product ? `${r.product.name[lang]}${r.variant[lang] ? ` · ${r.variant[lang]}` : ''}` : r.sku}
                  sub={<><Ref>{r.sku}</Ref> · {LOCATIONS[r.loc][lang]} · {tx('الحد', 'Reorder at')} <bdi dir="ltr" className="tabular-nums">{r.threshold}</bdi></>}
                  trail={<Badge tone={r.available <= 0 ? 'red' : 'amber'}><bdi dir="ltr" className="tabular-nums">{r.available}</bdi>&nbsp;{r.available <= 0 ? tx('نفد', 'out') : tx('متاح', 'left')}</Badge>} />
              ))}
            </List>
          ) : <div className="rounded-2xl border border-border bg-surface"><EmptyState icon={<CheckCircle2 className="size-6" aria-hidden="true" />} title={tx('لا شيء تحت حد إعادة الطلب', 'Nothing at the reorder point')}>{tx('كل الأصناف هنا فوق حدها.', 'Everything here is above its reorder point.')}</EmptyState></div>}
          {rows.length > 60 && <p className="mt-2 text-center text-xs text-muted">{tx(`و${rows.length - 60} أخرى في لوحة التحكم`, `and ${rows.length - 60} more in the dashboard`)}</p>}
        </Section>
      </Page>
    </>
  );
}

/** Count mode. `stage`: '' = pick location / scan, 'review' = differences and apply. */
export function CountMode({ stage }: { stage: string }) {
  const tx = useTx();
  const acc = useAccess();
  const top = (t: string, back: string) => <TopBar title={t} back={{ href: back, label: tx('رجوع', 'Back') }} />;
  if (!acc.inventory || !acc.adjust) return <>{top(tx('جرد بالمسح', 'Count by scanning'), mhref('stock'))}<Page><NoAccessCard title={tx('لا تملك صلاحية تعديل المخزون', 'You can’t adjust stock')} /></Page></>;
  return stage === 'review' ? <Review /> : <Counting />;
}

function Counting() {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const s = countStore.use();
  const levels = levelsStore.use();
  const products = productsStore.use();
  const [pick, setPick] = useState<Product | null>(null);
  const [exact, setExact] = useState<{ sku: string; v: string } | null>(null);
  const [leave, setLeave] = useState(false);
  const lastHit = useRef<{ code: string; at: number } | null>(null);
  const bySku = useMemo(() => new Map(products.flatMap((p) => p.variants.length ? p.variants.map((v) => [v.sku, p] as const) : [[p.sku, p] as const])), [products]);

  if (!s.loc) return (
    <>
      <TopBar title={tx('جرد بالمسح', 'Count by scanning')} sub={tx('الخطوة 1 من 3: الموقع', 'Step 1 of 3: location')} back={{ href: mhref('stock'), label: tx('المخزون', 'Stock') }} />
      <Page>
        <Section title={tx('أين تجرد؟', 'Where are you counting?')}>
          <List>
            {LOC_IDS.map((l) => (
              <Row key={l} onClick={() => countStore.set({ ...emptyCount(), loc: l })} data-m-countloc={l}
                lead={<span className="grid size-10 place-items-center rounded-full bg-surface-2 text-muted"><Warehouse className="size-5" aria-hidden="true" /></span>}
                title={LOCATIONS[l][lang]} sub={tx(`في النظام: ${arItems(levels.filter((x) => x.loc === l && x.onHand > 0).length)}`, `${levels.filter((x) => x.loc === l && x.onHand > 0).length} items on hand in the system`)} />
            ))}
          </List>
          <p className="mt-3 text-xs text-muted">{tx('لا يُكتب شيء قبل مراجعة الفروق. تُقارن الأصناف التي تمسحها فقط.', 'Nothing is written before you review the differences. Only the items you scan are compared.')}</p>
        </Section>
      </Page>
    </>
  );

  const add = (sku: string) => { countStore.set((c) => bumpCount(c, sku, 1)); };
  const onCode = (raw: string) => {
    // A label held in front of the camera is read again every ~2 s; the same code within 2.5 s counts once.
    const now = Date.now();
    if (lastHit.current && lastHit.current.code === raw && now - lastHit.current.at < 2500) return;
    lastHit.current = { code: raw, at: now };
    const r = resolveCode(raw, productsStore.get(), ordersStore.get());
    if (r.kind !== 'product') { toast({ tone: 'bad', text: r.kind === 'order' ? tx('هذا رمز طلب، لا منتج.', 'That’s an order code, not a product.') : tx(`رمز غير معروف: ${raw}`, `Unknown code: ${raw}`) }); return; }
    if (!keepsStock(r.product)) { toast({ tone: 'info', text: tx('هذا المنتج لا يُخزَّن في المستودع.', 'This product isn’t kept in a warehouse.') }); return; }
    if (r.sku) { add(r.sku); toast({ tone: 'ok', text: `+1 · ${r.product.name[lang]}${r.variant ? ` · ${skuLabel(r.product, r.sku, lang)}` : ''}` }); return; }
    setPick(r.product);
  };
  const total = s.counts.reduce((n, c) => n + c.n, 0);
  const diffs = countDiffs(s, levels).filter((d) => d.delta !== 0).length;

  return (
    <>
      <TopBar title={tx('جرد بالمسح', 'Count by scanning')} sub={`${LOCATIONS[s.loc][lang]} · ${tx('الخطوة 2 من 3', 'Step 2 of 3')}`} back={{ href: mhref('stock'), label: tx('المخزون', 'Stock') }}
        actions={<button type="button" onClick={() => setLeave(true)} className="min-h-11 rounded-full px-3 text-sm font-semibold text-red-600 dark:text-red-400">{tx('ألغِ', 'Cancel')}</button>} />
      <Page>
        <Section><Scanner autoStart onCode={onCode} hint={tx('كل مسح يضيف قطعة واحدة', 'Each scan adds one unit')} />
          <p className="mt-2 text-xs text-muted">{tx('للقطعة التالية من الصنف نفسه أبعد الكاميرا ثم أعدها، أو اضغط +. لعدد كبير اضغط الرقم واكتبه.', 'For the next unit of the same item, move the camera away and back, or tap +. For many units, tap the number and type it.')}</p></Section>
        <Section title={tx(`المعدود: ${arItems(s.counts.length)} · ${arUnits(total)}`, `Counted: ${s.counts.length} items · ${total} units`)}>
          {s.counts.length ? (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface" data-m-counts>
              {[...s.counts].reverse().map((c) => {
                const p = bySku.get(c.sku);
                return (
                  <li key={c.sku} className="flex items-center gap-2 px-3 py-2" data-m-count={c.sku}>
                    {p && <ProductThumb p={p} size={40} />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-fg">{p ? p.name[lang] : c.sku}</span>
                      <span className="block truncate text-xs text-muted">{p && skuLabel(p, c.sku, lang) ? `${skuLabel(p, c.sku, lang)} · ` : ''}<Ref>{c.sku}</Ref></span>
                    </span>
                    <button type="button" onClick={() => countStore.set((x) => bumpCount(x, c.sku, -1))} aria-label={tx('أنقص واحدًا', 'One less')} className="grid size-11 shrink-0 place-items-center rounded-xl border border-border text-fg"><Minus className="size-4" aria-hidden="true" /></button>
                    <button type="button" onClick={() => setExact({ sku: c.sku, v: String(c.n) })} aria-label={tx('اكتب العدد بالضبط', 'Type the exact number')} data-m-count-n className="min-h-11 min-w-14 rounded-xl bg-surface-2 px-2 text-base font-bold tabular-nums text-fg"><bdi dir="ltr">{c.n}</bdi></button>
                    <button type="button" onClick={() => countStore.set((x) => bumpCount(x, c.sku, 1))} aria-label={tx('زد واحدًا', 'One more')} className="grid size-11 shrink-0 place-items-center rounded-xl border border-border text-fg"><Plus className="size-4" aria-hidden="true" /></button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="rounded-2xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted">{tx('امسح أول قطعة. يمكنك أيضًا كتابة SKU أو الباركود تحت الكاميرا.', 'Scan the first unit. You can also type a SKU or barcode under the camera.')}</p>}
        </Section>
        <div className="sticky z-10 px-4" style={{ bottom: 'calc(80px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom)))' }}>
          <BigButton className={cn('w-full shadow-lg', !s.counts.length && 'opacity-50')} disabled={!s.counts.length} onClick={() => navigate(mhref('stock/count/review'))} data-m-review>
            <ClipboardList className="size-5" aria-hidden="true" />{tx(`راجع الفروق (${diffs})`, `Review differences (${diffs})`)}
          </BigButton>
        </div>
      </Page>
      {pick && (
        <Sheet title={tx('أي متغير؟', 'Which variant?')} onClose={() => setPick(null)}>
          <p className="mb-2 text-sm text-muted">{pick.name[lang]}</p>
          <div className="flex flex-wrap gap-2">{pick.variants.map((v) => <Chip key={v.sku} on={false} onClick={() => { add(v.sku); setPick(null); }}>{skuLabel(pick, v.sku, lang) || v.sku}</Chip>)}</div>
        </Sheet>
      )}
      {exact && (
        <Sheet title={tx('العدد بالضبط', 'Exact number')} onClose={() => setExact(null)}
          footer={<>
            <BigButton tone="secondary" onClick={() => { countStore.set((x) => removeCount(x, exact.sku)); setExact(null); }}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف من الجرد', 'Remove')}</BigButton>
            <BigButton data-m-exact-save onClick={() => { const n = parseDelta(exact.v); if (n === null || n < 0) return; countStore.set((x) => setCount(x, exact.sku, n)); setExact(null); }}>{tx('اعتمد', 'Set')}</BigButton>
          </>}>
          <label htmlFor="m-exact" className="mb-1.5 block text-sm text-muted"><Ref>{exact.sku}</Ref></label>
          <input id="m-exact" data-m-exact autoFocus value={exact.v} onChange={(e) => setExact({ ...exact, v: e.target.value })} inputMode="numeric" dir="ltr"
            className="h-14 w-full rounded-2xl border border-border bg-surface text-center text-2xl font-bold tabular-nums text-fg" />
          {(() => { const n = parseDelta(exact.v); return n === null || n < 0 ? <p className="mt-1.5 text-sm font-medium text-red-600 dark:text-red-400">{tx('اكتب عددًا صحيحًا، صفر أو أكثر', 'A whole number, zero or more')}</p> : null; })()}
        </Sheet>
      )}
      {leave && (
        <Sheet title={tx('إلغاء الجرد؟', 'Cancel the count?')} onClose={() => setLeave(false)}
          footer={<><BigButton tone="secondary" onClick={() => setLeave(false)}>{tx('تابع الجرد', 'Keep counting')}</BigButton><BigButton tone="danger" onClick={() => { countStore.set(emptyCount()); setLeave(false); navigate(mhref('stock')); }}>{tx('ألغِ ولا تكتب', 'Cancel, write nothing')}</BigButton></>}>
          <p className="text-sm text-muted">{tx('يُحذف ما عددته ولا يتغير شيء في المخزون.', 'What you counted is dropped and stock doesn’t change.')}</p>
        </Sheet>
      )}
    </>
  );
}

function Review() {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const names = useInvNames();
  const s = countStore.use();
  const levels = levelsStore.use();
  const products = productsStore.use();
  const [reason, setReason] = useState<AdjReason>('count');
  const [note, setNote] = useState('');
  const [done, setDone] = useState<{ lines: number; units: number; conflicts: string[]; loc: LocId } | null>(null);
  // What the merchant reviewed: if stock moves while this screen is open, the change is shown, not silently absorbed.
  const [seen, setSeen] = useState(() => countDiffs(countStore.get(), levelsStore.get()));
  const bySku = useMemo(() => new Map(products.flatMap((p) => skuPairs(p))), [products]);
  const back = mhref('stock/count');

  if (done) return (
    <>
      <TopBar title={tx('اكتمل الجرد', 'Count finished')} sub={tx('الخطوة 3 من 3', 'Step 3 of 3')} />
      <Page>
        <Section>
          <Alert tone={done.conflicts.length ? 'warn' : 'ok'} title={tx(`${arAdjustments(done.lines)} · ${arUnits(done.units)} · ${LOCATIONS[done.loc].ar}`, `${done.lines} adjustments · ${done.units} units · ${LOCATIONS[done.loc].en}`)}>
            {done.conflicts.length ? tx(`${arItems(done.conflicts.length)} تغيّرت بعد المراجعة فلم نكتب فوقها: ${done.conflicts.join('، ')}`, `${done.conflicts.length} items changed after the review, so we didn’t overwrite them: ${done.conflicts.join(', ')}`) : tx('كل سطر في سجل الحركة بالسبب الذي اخترته.', 'Every line is in the stock log with the reason you chose.')}
          </Alert>
          <div className="mt-3 space-y-2">
            <a href="#/dashboard/inventory?tab=log" data-m-dashlog className="flex min-h-12 items-center justify-center rounded-2xl border border-border bg-surface text-[15px] font-semibold text-fg no-underline">{tx('افتح سجل الحركة في لوحة التحكم', 'Open the stock log in the dashboard')}</a>
            <a href={mhref('stock')} className="flex min-h-12 items-center justify-center rounded-2xl bg-brand-600 text-[15px] font-bold text-white no-underline">{tx('رجوع للمخزون', 'Back to stock')}</a>
          </div>
        </Section>
      </Page>
    </>
  );
  if (!s.loc || !s.counts.length) return (
    <><TopBar title={tx('مراجعة الفروق', 'Review differences')} back={{ href: back, label: tx('رجوع', 'Back') }} />
      <Page><div className="mx-4 rounded-2xl border border-border bg-surface"><EmptyState title={tx('لا جرد مفتوح', 'No count open')} action={<a href={mhref('stock/count')} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 dark:text-brand-300">{tx('ابدأ جردًا', 'Start a count')}</a>}>{tx('ابدأ بالمسح أولًا.', 'Start by scanning.')}</EmptyState></div></Page></>
  );
  const loc = s.loc;
  const diffs = countDiffs(s, levels);
  const changes = diffs.filter((d) => d.delta !== 0);
  const up = changes.filter((d) => d.delta > 0).reduce((n, d) => n + d.delta, 0);
  const down = -changes.filter((d) => d.delta < 0).reduce((n, d) => n + d.delta, 0);
  const drift = driftSince(seen, diffs);

  const apply = () => {
    if (!changes.length || drift.length) return;
    // The reviewed quantities: anything that moved after this point is reported as a conflict, never overwritten.
    const reviewed = diffs.map((d) => ({ ...d, before: seen.find((x) => x.sku === d.sku)?.before ?? d.before, delta: d.counted - (seen.find((x) => x.sku === d.sku)?.before ?? d.before) }));
    const r = applyCount(levelsStore.get(), stockLogStore.get(), loc, reviewed, reason, 'You', note.trim() || tx('جرد بالجوال', 'Phone count'));
    if (r.lines) commitStock(r.levels, r.log, { ar: `جرد بالمسح في ${LOCATIONS[loc].ar}: ${arAdjustments(r.lines)} (${names.reason(reason)})`, en: `Scan count at ${LOCATIONS[loc].en}: ${r.lines} adjustments (${names.reason(reason)})` }, { target: LOCATIONS[loc].en, after: `${r.units} units` });
    setDone({ lines: r.lines, units: r.units, conflicts: r.conflicts, loc });
    countStore.set(emptyCount());
    toast({ tone: r.conflicts.length ? 'info' : 'ok', text: tx(`سُجّل في الجرد ${arAdjustments(r.lines)}`, `${r.lines} count adjustments logged`) });
  };

  return (
    <>
      <TopBar title={tx('مراجعة الفروق', 'Review differences')} sub={`${LOCATIONS[loc][lang]} · ${tx('الخطوة 3 من 3', 'Step 3 of 3')}`} back={{ href: back, label: tx('رجوع للعد', 'Back to counting') }} />
      <Page>
        <Section>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {([[tx('سيتغير', 'Will change'), changes.length], [tx('زيادة', 'Up'), up], [tx('نقص', 'Down'), down]] as const).map(([l, n]) => (
              <div key={l} className="rounded-2xl border border-border bg-surface p-3"><dt className="text-xs text-muted">{l}</dt><dd className="text-xl font-bold tabular-nums text-fg"><bdi dir="ltr">{n}</bdi></dd></div>
            ))}
          </dl>
        </Section>
        <Section title={tx('المعدود مقابل النظام', 'Counted vs system')}>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface" data-m-diffs>
            {diffs.map((d) => {
              const p = bySku.get(d.sku);
              return (
                <li key={d.sku} className="flex items-center gap-3 px-4 py-2.5" data-m-diff={d.sku}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-fg">{p ? p.name[lang] : d.sku}</span>
                    <span className="block truncate text-xs text-muted">{p && skuLabel(p, d.sku, lang) ? `${skuLabel(p, d.sku, lang)} · ` : ''}<Ref>{d.sku}</Ref></span>
                  </span>
                  <span className="text-end text-xs text-muted">
                    <bdi dir="ltr" className="tabular-nums">{d.before} → {d.counted}</bdi><br />
                    {d.delta === 0 ? <Badge tone="gray">{tx('مطابق', 'Matches')}</Badge> : <Badge tone={d.delta > 0 ? 'green' : 'red'}><bdi dir="ltr">{d.delta > 0 ? '+' : ''}{d.delta}</bdi></Badge>}
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>
        <Section title={tx('السبب', 'Reason')}>
          <div className="flex flex-wrap gap-2">{ADJ_REASONS.map((r) => <Chip key={r} on={reason === r} onClick={() => setReason(r)} data-m-reason={r}>{names.reason(r)}</Chip>)}</div>
          <label htmlFor="m-count-note" className="mb-1.5 mt-4 block text-[13px] font-semibold text-fg">{tx('ملاحظة للسجل', 'Note for the log')} <span className="font-normal text-muted">{tx('(اختياري)', '(optional)')}</span></label>
          <input id="m-count-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tx('مثل: جرد رف العطور', 'e.g. Fragrance shelf count')} className="h-12 w-full rounded-2xl border border-border bg-surface px-3 text-[15px] text-fg placeholder:text-subtle" />
        </Section>
        <Section>
          {drift.length > 0 && (
            <div className="mb-3" data-m-drift>
              <Alert tone="warn" title={tx('تغيّر رصيد النظام أثناء المراجعة', 'System stock changed during the review')}>
                <ul className="list-disc ps-5">{drift.map((x) => { const p = bySku.get(x.sku); const d = diffs.find((y) => y.sku === x.sku)!; return <li key={x.sku}>{p ? p.name[lang] : x.sku}: {tx(`كان ${x.was} وصار ${x.now}`, `was ${x.was}, now ${x.now}`)}{tx('، والفرق صار ', '; the difference is now ')}<bdi dir="ltr">{d.delta > 0 ? '+' : ''}{d.delta}</bdi></li>; })}</ul>
                <p className="mt-1">{tx('بيع أو نقل أو جهاز آخر غيّر الكمية. راجع الأرقام أعلاه قبل التسجيل.', 'A sale, transfer or another device changed the quantity. Check the figures above before recording.')}</p>
                <button type="button" onClick={() => setSeen(diffs)} data-m-drift-ok className="mt-3 min-h-11 w-full rounded-xl border border-current px-3 text-sm font-bold">{tx('راجعت الفروق الجديدة', 'I checked the new differences')}</button>
              </Alert>
            </div>
          )}
          <p className="mb-2 text-xs text-muted">{tx('يُعاد حساب كل فرق لحظة الكتابة؛ إن تغيّرت الكمية منذ المراجعة لا نكتب فوقها.', 'Each difference is re-checked when written; if a quantity changed since the review, we don’t overwrite it.')}</p>
          <BigButton className={cn('w-full', (!changes.length || drift.length > 0) && 'opacity-50')} disabled={!changes.length || drift.length > 0} onClick={apply} data-m-apply>{changes.length ? tx(`سجّل ${arAdjustments(changes.length)}`, `Record ${changes.length} adjustments`) : tx('لا فروق لتسجيلها', 'No differences to record')}</BigButton>
          <a href={back} className={cn('mt-2 flex min-h-12 items-center justify-center text-sm font-semibold text-brand-700 no-underline dark:text-brand-300')}>{tx('رجوع للعد', 'Back to counting')}</a>
        </Section>
      </Page>
    </>
  );
}

const skuPairs = (p: Product) => (p.variants.length ? p.variants.map((v) => [v.sku, p] as const) : [[p.sku, p] as const]);
