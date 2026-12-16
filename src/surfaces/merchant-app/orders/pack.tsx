// Pack by scanning (`#/m/orders/<ref>/pack`): scan each item (or tap to count) → weight and carrier → issue the label
// through the dashboard's own fulfil() path (same reference on a carrier failure, partial parcels from one location) →
// print on a paired (simulated) Bluetooth printer or open the printable label.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Minus, PackageCheck, Plus, Printer, ScanLine, Truck } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { navigate, type Route } from '../../../core/router';
import { levelsStore, productsStore } from '../../merchant/stores';
import { CARRIERS, LOCATIONS, LOC_IDS, canFulfilPartial, isMultiLocation, parseWeight, remainingQty, type CarrierId, type LocId } from '../../merchant/domain';
import { fulfilEffects, payView, stamp, takeHeld } from '../../merchant/ops';
import { canShipFrom, estimatedCost, fulfil, initialPlan, labelRef, maxPicks, withLiveStock, withoutLiveStock, type FulfilPlan } from '../../dashboard/orders/model';
import { ReviewOnly, applyEffects, saveOrder } from '../../dashboard/orders/ui';
import { printHref } from '../../dashboard/orders/print-link';
import { useHold } from '../../dashboard/apps/free/checkout-order';
import { skuPhoto } from '../../dashboard/model/media';
import { Alert, Input, Simulated, Switch, useToast } from '../../../ds/kit';
import { EmptyState, Money, ProductImage, Ref, cn, useTx } from '../../../ds/ui';
import { BigButton, TopBar } from '../kit';
import { Scanner } from '../scanner';
import { codOpen, codesFor, neededUnits, packedUnits, scanInto, tapLine, type PackLine } from './model';
import { ActionBar, Chips, KV, ohrefM, useCod, useOrderAccess, useOrders } from './ui';
import { PrinterSheet, printToPaired, printerStore } from './sheets';

type Feedback = { tone: 'ok' | 'warn' | 'bad'; text: string; at: number } | null;
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* optional */ } };

export default function PackScreen({ refId }: { refId: string; route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const access = useOrderAccess();
  const all = useOrders();
  const levels = levelsStore.use();
  const products = productsStore.use();
  const cod = useCod();
  const hold = useHold(refId);
  const printer = printerStore.use();
  const base = all.find((x) => x.ref === refId);
  const o = useMemo(() => (base ? withLiveStock(base, levels, LOC_IDS) : undefined), [base, levels]);
  const multi = !!o && isMultiLocation(o);
  const [plan, setPlan] = useState<FulfilPlan | null>(() => (o ? initialPlan(o) : null));
  const build = (p: FulfilPlan): PackLine[] => (o ? o.items.map((it, idx) => ({ idx, need: it.noShip ? 0 : (multi ? p.picks[idx] ?? 0 : remainingQty(o, idx)), packed: 0, codes: codesFor(it, products) })) : []);
  const [lines, setLines] = useState<PackLine[]>(() => (plan ? build(plan) : []));
  const [fb, setFb] = useState<Feedback>(null);
  const [stage, setStage] = useState<'pick' | 'ship' | 'done'>('pick');
  const [weightErr, setWeightErr] = useState(false);
  const [outage, setOutage] = useState(false);
  const [failures, setFailures] = useState(0);
  const [partial, setPartial] = useState(false);
  const [done, setDone] = useState<{ ref: string; units: number; carrier: CarrierId; loc: LocId } | null>(null);
  const [printerOpen, setPrinterOpen] = useState(false);
  const fbRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (o && !plan) { const p = initialPlan(o); setPlan(p); setLines(build(p)); } }, [o]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = { href: ohrefM(refId), label: tx(`الطلب #${refId}`, `Order #${refId}`) };
  const title = tx(`تجهيز #${refId}`, `Pack #${refId}`);
  if (!base || !o || !plan) return <><TopBar title={title} back={{ href: ohrefM(), label: tx('الطلبات', 'Orders') }} /><div className="m-4 rounded-2xl border border-border bg-surface"><EmptyState as="h2" title={tx('طلب غير موجود', 'Order not found')} /></div></>;
  if (!access.fulfil) return <><TopBar title={title} back={back} /><div className="m-4"><Alert tone="info">{tx('التجهيز يحتاج دور المالك أو التجهيز.', 'Fulfilment needs the owner or fulfilment role.')}</Alert></div></>;

  const pv = payView(base);
  const unpaid = pv !== 'paid' && pv !== 'cod_due' && pv !== 'partially_refunded';
  if (stage !== 'done' && (!canFulfilPartial(base) || unpaid)) return (
    <><TopBar title={title} back={back} />
      <div className="m-4 space-y-3">
        <Alert tone="info" title={base.cancelled ? tx('الطلب ملغى', 'The order is cancelled') : base.ful === 'done' ? tx('الطلب مجهّز بالكامل', 'The order is fully fulfilled') : tx('لا يُجهّز قبل اكتمال الدفع', 'Not fulfilled before payment completes')}>{tx('لا شيء للتجهيز هنا.', 'Nothing to pack here.')}</Alert>
        <a href={back.href} className="flex min-h-12 items-center justify-center rounded-2xl border border-border bg-surface text-sm font-bold text-fg no-underline">{tx('ارجع للطلب', 'Back to the order')}</a>
      </div></>
  );

  const need = neededUnits(lines);
  const packed = packedUnits(lines);
  const complete = need > 0 && packed >= need;
  const left = o.items.reduce((s, _, i) => s + remainingQty(o, i), 0);
  const ref = labelRef(o);
  const codPending = codOpen(cod(base));
  const nameOf = (idx: number) => `${o.items[idx].name[lang]}${o.items[idx].variant ? ` (${o.items[idx].variant![lang]})` : ''}`;

  const show = (f: NonNullable<Feedback>) => { setFb(f); window.setTimeout(() => fbRef.current?.focus(), 0); };
  const onCode = (code: string) => {
    if (stage !== 'pick') return;
    const r = scanInto(lines, code);
    const now = Date.now();
    if (r.out.kind === 'ok') {
      setLines(r.lines); buzz(40);
      show({ tone: 'ok', at: now, text: r.out.complete ? tx('اكتملت كل القطع ✓', 'All items packed ✓') : tx(`✓ ${nameOf(r.out.idx)} (${r.out.packed} من ${r.out.need})`, `✓ ${nameOf(r.out.idx)} (${r.out.packed} of ${r.out.need})`) });
    } else if (r.out.kind === 'over') {
      buzz([120, 60, 120]);
      show({ tone: 'warn', at: now, text: tx(`اكتمل «${nameOf(r.out.idx)}» (${r.out.need}). لا تضع قطعة زائدة في الطرد.`, `“${nameOf(r.out.idx)}” is complete (${r.out.need}). Don’t put an extra one in the parcel.`) });
    } else if (r.out.kind === 'wrong') {
      buzz([200, 80, 200]);
      show({ tone: 'bad', at: now, text: tx(`ليس في هذا الطلب: ${r.out.code}. أعده للرف.`, `Not in this order: ${r.out.code}. Put it back.`) });
    }
  };
  const setLoc = (loc: LocId) => { const p = { ...plan, loc, picks: maxPicks(o, loc) }; setPlan(p); setLines(build(p)); setFb(null); };

  const picks = multi ? lines.map((l) => (partial || !complete ? l.packed : l.need)) : plan.picks;
  const shipUnits = multi ? picks.reduce((a, b) => a + b, 0) : left;
  const issue = () => {
    if (parseWeight(plan.weight) === null) { setWeightErr(true); return; }
    const now = Date.now();
    const p = { ...plan, picks };
    const r = fulfil(o, p, outage);
    if (r.ok) {
      const fs = r.order.fulfilments.map((f, i) => (i === r.order.fulfilments.length - 1 ? { ...f, carrier: plan.carrier } : f));
      saveOrder(stamp(base, withoutLiveStock(base, takeHeld({ ...r.order, fulfilments: fs }, plan.loc, p.picks)), access.who, now));
      applyEffects(fulfilEffects(base, plan.loc, p.picks), access.who, base.ref, 'FL');
      setDone({ ref: r.ref, units: shipUnits, carrier: plan.carrier, loc: plan.loc }); setStage('done'); setFailures(0); setOutage(false);
      toast({ tone: 'ok', text: tx(`صدرت البوليصة ${r.ref}`, `Label ${r.ref} issued`) });
    } else {
      saveOrder(stamp(base, withoutLiveStock(base, r.order), access.who, now));
      setFailures((n) => n + 1); setOutage(false);
    }
  };
  const again = () => { const p = initialPlan(o); setPlan(p); setLines(build(p)); setDone(null); setStage('pick'); setPartial(false); setFb(null); };

  /* ---------- Done: print and hand over ---------- */
  if (stage === 'done' && done) {
    const after = all.find((x) => x.ref === refId) ?? base;
    const restLeft = after.items.reduce((s, _, i) => s + remainingQty(after, i), 0);
    return (
      <>
        <TopBar title={tx('صدرت البوليصة', 'Label issued')} back={back} />
        <div className="space-y-4 px-4 pb-28 pt-4" data-m-pack-done={done.ref}>
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <CheckCircle2 className="size-8 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-fg"><Ref>{done.ref}</Ref></p>
              <p className="text-sm text-muted">{CARRIERS[done.carrier].name[lang]} · {tx(`${done.units} قطع من ${LOCATIONS[done.loc].ar}`, `${done.units} items from ${LOCATIONS[done.loc].en}`)}</p>
              <p className="mt-1 flex items-center gap-2 text-xs text-muted">{tx('بوليصة تجريبية؛ صدورها لا يعني استلام الناقل للطرد.', 'A test label; issuing it does not mean the carrier collected the parcel.')}<Simulated /></p>
            </div>
          </div>
          <section aria-label={tx('الطباعة', 'Printing')} className="space-y-2">
            <p className="text-sm font-bold text-fg">{tx('اطبع البوليصة', 'Print the label')}</p>
            <BigButton className="w-full flex-none" onClick={() => setPrinterOpen(true)} data-m-print-open><Printer className="size-5" aria-hidden="true" />{printer.paired ? tx(`اطبع على ${printer.paired.name}`, `Print on ${printer.paired.name}`) : tx('اطبع على طابعة بلوتوث', 'Print on a Bluetooth printer')}</BigButton>
            <a href={printHref('label', [refId])} target="_blank" rel="noopener" data-m-print-label className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-border bg-surface px-4 text-[15px] font-bold text-fg no-underline"><ExternalLink className="size-5" aria-hidden="true" />{tx('افتح الملصق للطباعة', 'Open the label to print')}</a>
            <a href={printHref('slip', [refId])} target="_blank" rel="noopener" className="flex min-h-11 items-center justify-center text-sm font-semibold text-brand-700 no-underline dark:text-brand-300">{tx('قائمة التعبئة', 'Packing slip')}</a>
          </section>
          {restLeft > 0 && canFulfilPartial(after) && <Alert tone="warn" title={tx(`بقي ${restLeft} قطع في هذا الطلب`, `${restLeft} items still to ship`)} action={<button type="button" onClick={again} className="min-h-11 shrink-0 rounded-xl border border-current px-3 text-sm font-bold">{tx('جهّز المتبقي', 'Pack the rest')}</button>}>{tx('كل عملية لها بوليصة.', 'Each operation has its own label.')}</Alert>}
        </div>
        <ActionBar><BigButton onClick={() => navigate(ohrefM(refId, { act: 'ship' }))} data-m-to-ship><Truck className="size-5" aria-hidden="true" />{tx('سُلّم للناقل', 'Handed to carrier')}</BigButton></ActionBar>
        {printerOpen && <PrinterSheet onClose={() => setPrinterOpen(false)} onPrint={() => { printToPaired(after, done.ref, access.who); setPrinterOpen(false); toast({ tone: 'ok', text: tx(`أُرسلت البوليصة ${done.ref} إلى الطابعة (محاكاة)`, `Label ${done.ref} sent to the printer (simulated)`) }); }} />}
      </>
    );
  }

  /* ---------- Pick, then ship ---------- */
  return (
    <>
      <TopBar title={title} back={back} sub={`${base.customer[lang]} · ${tx(`${packed} من ${need} قطع`, `${packed} of ${need} items`)}`} />
      <div className="space-y-4 px-4 pb-28 pt-4" data-m-pack={refId}>
        {hold && <Alert tone="warn" title={hold === 'fraud' ? tx('الطلب معلّق للمراجعة', 'Held for review') : tx('بانتظار تأكيد العميل', 'Awaiting customer confirmation')}>
          {hold === 'fraud' ? tx('راجعه وأفرج عنه من لوحة التحكم قبل التجهيز.', 'Review and release it in the dashboard before packing.') : <>{tx('تطبيق التأكيد يعلّق التجهيز. ', 'The confirmation app holds fulfilment. ')}<a className="font-bold underline" href={ohrefM(refId, { act: 'confirm' })}>{tx('أكّده الآن', 'Confirm it now')}</a></>}
        </Alert>}
        {!hold && codPending && <Alert tone="warn" title={tx('لم يُؤكَّد مع العميل بعد', 'Not confirmed with the customer yet')}>{tx('دفع عند الاستلام. يُفضّل التأكيد قبل الشحن. ', 'Cash on delivery. Best confirm before shipping. ')}<a className="font-bold underline" href={ohrefM(refId, { act: 'confirm' })}>{tx('أكّده', 'Confirm')}</a></Alert>}

        <ol className="flex gap-2 text-xs font-semibold" aria-label={tx('الخطوات', 'Steps')}>
          {[tx('اجمع القطع', 'Pick items'), tx('الوزن والناقل', 'Weight & carrier'), tx('اطبع', 'Print')].map((s, i) => {
            const cur = (stage === 'pick' ? 0 : 1) === i;
            return <li key={s} aria-current={cur ? 'step' : undefined} className={cn('flex flex-1 items-center gap-1.5 rounded-full px-2.5 py-1.5', cur ? 'bg-brand-600 text-white' : i < (stage === 'pick' ? 0 : 1) ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200' : 'bg-surface-2 text-muted')}><span className="tabular-nums">{i + 1}</span>{s}</li>;
          })}
        </ol>

        {stage === 'pick' && (
          <>
            {multi && (
              <div className="space-y-2">
                <p className="text-sm font-bold text-fg">{tx('يُشحن من', 'Ship from')}</p>
                <Chips label={tx('الموقع', 'Location')} value={plan.loc} onChange={setLoc} options={LOC_IDS.filter((l) => canShipFrom(o, l) > 0 || l === plan.loc).map((l) => ({ value: l, label: `${LOCATIONS[l][lang]} · ${canShipFrom(o, l)}` }))} />
                {neededUnits(lines) < left && <p className="text-xs text-muted">{tx(`هذا الموقع يغطي ${neededUnits(lines)} من ${left}؛ الباقي بعملية لاحقة.`, `This location covers ${neededUnits(lines)} of ${left}; the rest in a later operation.`)}</p>}
              </div>
            )}
            <Scanner onCode={onCode} hint={tx('امسح باركود القطعة أو رمز SKU', 'Scan the item’s barcode or SKU')} />
            <div ref={fbRef} tabIndex={-1} aria-live="assertive" data-m-pack-feedback={fb?.tone ?? ''} className="outline-none">
              {fb && <div className={cn('flex items-start gap-2 rounded-2xl border px-4 py-3 text-[15px] font-semibold', fb.tone === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100' : fb.tone === 'warn' ? 'border-amber-500/50 bg-amber-500/10 text-amber-900 dark:text-amber-100' : 'border-red-500/50 bg-red-500/10 text-red-900 dark:text-red-100')}>
                {fb.tone === 'ok' ? <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />}<span>{fb.text}</span></div>}
            </div>
            <section aria-label={tx('القطع المطلوبة', 'Items to pick')}>
              <div className="mb-2 flex items-center justify-between"><p className="text-sm font-bold text-fg">{tx('القطع', 'Items')}</p><p className="text-sm tabular-nums text-muted" data-m-pack-count={`${packed}/${need}`}><bdi dir="ltr">{packed} / {need}</bdi></p></div>
              <div className="mb-2 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${need ? (packed / need) * 100 : 0}%` }} /></div>
              <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
                {lines.map((l) => {
                  const it = o.items[l.idx];
                  const full = l.need > 0 && l.packed >= l.need;
                  return (
                    <li key={l.idx} data-m-pack-line={it.sku} data-m-packed={l.packed} className={cn('flex items-center gap-3 px-3 py-2.5', l.need === 0 && 'opacity-50')}>
                      <ProductImage src={skuPhoto(it.sku)} alt="" size={48} className="shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-fg">{it.name[lang]}</p>
                        <p className="truncate text-xs text-muted">{it.variant && <>{it.variant[lang]} · </>}<Ref>{it.sku}</Ref></p>
                        <p className={cn('text-xs font-semibold', full ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted')}>{l.need === 0 ? (it.noShip ? tx('لا يُشحن', 'Not shipped') : remainingQty(o, l.idx) === 0 ? tx('مجهّز سابقًا', 'Already fulfilled') : tx('ليس في هذا الموقع', 'Not at this location')) : full ? tx('✓ اكتمل', '✓ Done') : tx(`${l.packed} من ${l.need}`, `${l.packed} of ${l.need}`)}</p>
                      </div>
                      {l.need > 0 && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button type="button" className="grid size-11 place-items-center rounded-xl border border-border text-fg disabled:opacity-40" disabled={l.packed === 0} onClick={() => setLines(tapLine(lines, l.idx, -1))} aria-label={tx(`أنقص ${it.name.ar}`, `One less ${it.name.en}`)}><Minus className="size-4" aria-hidden="true" /></button>
                          <button type="button" className={cn('grid size-11 place-items-center rounded-xl border text-fg disabled:opacity-40', full ? 'border-emerald-500 bg-emerald-500/10' : 'border-border')} disabled={full} onClick={() => { setLines(tapLine(lines, l.idx, 1)); buzz(30); }} aria-label={tx(`عُدّ ${it.name.ar} يدويًا`, `Count ${it.name.en} by hand`)} data-m-tap={it.sku}>{full ? <CheckCircle2 className="size-5 text-emerald-600" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}</button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
            {multi && packed > 0 && !complete && (
              <label className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 text-sm text-fg">
                <span>{tx(`اشحن ما جُهّز فقط (${packed}) والباقي لاحقًا`, `Ship what’s packed (${packed}), the rest later`)}</span>
                <Switch checked={partial} onChange={setPartial} label={tx('شحن جزئي', 'Partial shipment')} />
              </label>
            )}
            {!multi && packed > 0 && !complete && <p className="text-xs text-muted">{tx('هذا الطلب يُشحن كاملًا من موقع واحد: اجمع كل القطع.', 'This order ships whole from one location: pick every item.')}</p>}
          </>
        )}

        {stage === 'ship' && (
          <>
            {failures > 0 && <Alert tone="bad" title={tx('الناقل لم يستجب، ولم تصدر بوليصة', 'The carrier did not respond; no label was issued')}>{tx('لم يُحتسب شيء واختياراتك محفوظة. إعادة المحاولة بالمرجع نفسه ', 'Nothing was charged and your choices are kept. Retrying uses the same reference ')}<Ref>{ref}</Ref>.</Alert>}
            <dl className="divide-y divide-border rounded-2xl border border-border bg-surface px-4">
              <KV k={tx('القطع', 'Items')}>{tx(`${shipUnits} من ${left}`, `${shipUnits} of ${left}`)}</KV>
              <KV k={tx('من', 'From')}>{LOCATIONS[plan.loc][lang]}</KV>
              <KV k={tx('مرجع البوليصة', 'Label reference')}><Ref>{ref}</Ref></KV>
            </dl>
            <fieldset className="space-y-2">
              <legend className="mb-2 flex items-center gap-2 text-sm font-bold text-fg">{tx('الناقل', 'Carrier')}<Simulated /></legend>
              {(Object.keys(CARRIERS) as CarrierId[]).map((c) => (
                <label key={c} className={cn('flex min-h-16 items-center gap-3 rounded-2xl border px-4 py-2', plan.carrier === c ? 'border-brand-500 bg-brand-500/5' : 'border-border bg-surface')}>
                  <input type="radio" name="m-carrier" className="size-5 accent-brand-600" checked={plan.carrier === c} onChange={() => setPlan({ ...plan, carrier: c })} data-m-carrier={c} />
                  <span className="min-w-0 flex-1 text-sm font-semibold text-fg">{CARRIERS[c].name[lang]}</span>
                  <span className="text-end text-sm"><Money v={estimatedCost(c)} className="font-bold text-fg" /><span className="block text-[11px] text-muted">{tx('تقديري', 'estimate')}</span></span>
                </label>
              ))}
            </fieldset>
            <label className="block space-y-1.5">
              <span className="text-sm font-bold text-fg">{tx('وزن الطرد (كجم)', 'Parcel weight (kg)')}</span>
              <Input dir="ltr" inputMode="decimal" value={plan.weight} onChange={(e) => { setPlan({ ...plan, weight: e.target.value }); setWeightErr(false); }} aria-invalid={weightErr || undefined} className="h-12 text-base" data-m-weight />
              <span className={cn('block text-xs', weightErr ? 'font-semibold text-red-600 dark:text-red-400' : 'text-muted')} role={weightErr ? 'alert' : undefined}>{weightErr ? tx('أدخل وزنًا بين 0.1 و30 كجم', 'Enter 0.1 to 30 kg') : tx('بين 0.1 و30', 'Between 0.1 and 30')}</span>
            </label>
            <ReviewOnly>
              <label className="flex items-center justify-between gap-3 text-sm text-fg"><span>{tx('حاكِ انقطاع الناقل في المحاولة التالية', 'Simulate a carrier outage on the next attempt')}</span><Switch checked={outage} onChange={setOutage} label={tx('انقطاع الناقل', 'Carrier outage')} /></label>
            </ReviewOnly>
          </>
        )}
      </div>
      <ActionBar>
        {stage === 'pick' ? (
          <BigButton disabled={!!hold || !(complete || (partial && packed > 0))} onClick={() => setStage('ship')} data-m-pack-next>
            <PackageCheck className="size-5" aria-hidden="true" />{complete ? tx('التالي: الوزن والناقل', 'Next: weight & carrier') : partial && packed ? tx(`التالي (${packed} قطع)`, `Next (${packed} items)`) : tx(`اجمع ${need - packed} قطع أخرى`, `${need - packed} more to pick`)}
          </BigButton>
        ) : (
          <>
            <BigButton tone="secondary" className="flex-none px-4" onClick={() => setStage('pick')}>{tx('رجوع', 'Back')}</BigButton>
            <BigButton onClick={issue} disabled={!!hold} data-m-issue><ScanLine className="size-5" aria-hidden="true" />{failures ? tx('أعد المحاولة', 'Try again') : tx('أصدر البوليصة', 'Issue the label')}</BigButton>
          </>
        )}
      </ActionBar>
    </>
  );
}
