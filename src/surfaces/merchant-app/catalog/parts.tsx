// Shared pieces of the catalog section: role checks, product row, the stock-adjust sheet and the store writes.
// Writes go through the same functions as the dashboard and are logged the same way (logAction + stock log).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Lock, Minus, Plus } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { LOCATIONS, LOC_IDS, type LocId } from '../../merchant/domain';
import { skusOf, type Product } from '../../merchant/catalog';
import { ADJ_REASONS, available, levelOf, syncStockAlerts, type AdjReason, type Level, type StockLog } from '../../merchant/inventory';
import { can, canSee } from '../../merchant/perms';
import { variantName } from '../../merchant/variant-options';
import { levelsStore, logAction, stockAlertsStore, stockLogStore, testStore } from '../../merchant/stores';
import { listPhoto, stockOf } from '../../dashboard/products/model';
import { parseDelta } from '../../dashboard/inventory/model';
import { useInvNames } from '../../dashboard/inventory/parts';
import { Badge, Money, ProductImage, Ref, cn, useTx } from '../../../ds/ui';
import { Alert, useToast } from '../../../ds/kit';
import { BigButton, Sheet } from '../kit';
import { keepsStock, quickAdjust } from './model';
import { quickPrefs } from './store';

export function useAccess() {
  const role = testStore.use().role;
  return {
    role,
    products: canSee(role, 'products'),
    inventory: canSee(role, 'inventory'),
    edit: can(role, 'product.edit'),
    adjust: can(role, 'inventory.adjust'),
    /** Cost and margin: only for roles that see the store's money. */
    cost: canSee(role, 'finance'),
  };
}

export function roleLabel(r: string, tx: (a: string, e: string) => string) {
  return ({ owner: tx('المالك', 'Owner'), fulfilment: tx('التجهيز', 'Fulfilment'), finance: tx('المالية', 'Finance'), marketing: tx('التسويق', 'Marketing') } as Record<string, string>)[r] ?? r;
}

/** A whole screen or action the role does not include: says why, never shows the data. */
export function NoAccessCard({ title, children }: { title: string; children?: ReactNode }) {
  const tx = useTx();
  const { role } = useAccess();
  return (
    <div className="mx-4 rounded-2xl border border-border bg-surface p-5 text-center" data-m-noaccess>
      <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-surface-2 text-muted"><Lock className="size-5" aria-hidden="true" /></span>
      <h2 className="text-base font-bold text-fg">{title}</h2>
      <p className="mt-1 text-sm text-muted">{children ?? tx(`دورك (${roleLabel(role, tx)}) لا يشمل هذا. اطلب من مالك المتجر تعديل صلاحياتك.`, `Your role (${roleLabel(role, tx)}) doesn’t include this. Ask the store owner to change your access.`)}</p>
    </div>
  );
}

/** Stock badge from the same figure as the dashboard list (sellable units). */
export function StockBadge({ p, levels }: { p: Product; levels: Level[] }) {
  const tx = useTx();
  const s = stockOf(p, levels);
  if (s === null) return <Badge tone="gray">{tx('بلا حد', 'No limit')}</Badge>;
  const low = keepsStock(p) && levels.some((l) => skusOf(p).includes(l.sku) && available(l) <= l.threshold);
  return <Badge tone={s <= 0 ? 'red' : low ? 'amber' : 'green'}><bdi dir="ltr" className="tabular-nums">{s}</bdi>&nbsp;{s <= 0 ? tx('نفد', 'out') : tx('متاح', 'available')}</Badge>;
}

export function ProductThumb({ p, size = 48 }: { p: Product; size?: number }) {
  const { lang } = useLang();
  return <ProductImage src={listPhoto(p)} alt={p.name[lang]} size={size} />;
}

export function Price({ p }: { p: Product }) {
  const tx = useTx();
  const prices = p.variants.length ? p.variants.map((v) => v.price) : [p.price];
  const min = Math.min(...prices);
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      {Math.max(...prices) !== min && <span className="text-xs text-muted">{tx('من', 'from')}</span>}
      <Money v={min} className="font-semibold text-fg" />
      {p.compareAt !== null && <s className="text-xs text-subtle"><Money v={p.compareAt} /></s>}
    </span>
  );
}

/** Record a stock change exactly as the dashboard does (stock log, activity log, low-stock alerts). */
export function commitStock(levels: Level[], log: StockLog[] | StockLog, what: { ar: string; en: string }, extra: { target?: string; before?: string; after?: string }) {
  levelsStore.set(levels);
  stockLogStore.set((lg) => (Array.isArray(log) ? log : [log, ...lg]));
  logAction('inventory', what, extra);
  const r = syncStockAlerts(levels, stockAlertsStore.get(), 'now', Date.now());
  if (r.raised.length || r.resolved) stockAlertsStore.set(r.alerts);
}

export const skuLabel = (p: Product, sku: string, lang: 'ar' | 'en') => {
  const v = p.variants.find((x) => x.sku === sku);
  return v ? variantName(p, v)[lang] : '';
};

/**
 * Adjust one SKU at one location: add/remove units or set the exact count. A reason is required (same list as the
 * dashboard); the version seen when the sheet opened is checked so a colleague's change is never overwritten.
 */
export function StockSheet({ product, sku: initialSku, delta: initialDelta, loc: initialLoc, onClose }: { product: Product; sku?: string | null; delta?: number; loc?: LocId; onClose: () => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const names = useInvNames();
  const toast = useToast();
  const prefs = quickPrefs.use();
  const levels = levelsStore.use();
  const skus = skusOf(product);
  const [sku, setSku] = useState<string>(initialSku && skus.includes(initialSku) ? initialSku : skus[0]);
  const startLoc: LocId = initialLoc && LOC_IDS.includes(initialLoc) ? initialLoc : prefs.loc && LOC_IDS.includes(prefs.loc) ? prefs.loc : LOC_IDS[0];
  const [loc, setLoc] = useState<LocId>(startLoc);
  const [mode, setMode] = useState<'delta' | 'exact'>('delta');
  const [input, setInput] = useState(String(initialDelta ?? 1));
  const remembered = (initialDelta ?? 1) < 0 ? prefs.reasonDown : prefs.reasonUp;
  const [reason, setReason] = useState<AdjReason | ''>(remembered);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const cur = levelOf(levels, sku, loc);
  const [seen, setSeen] = useState<Level | undefined>(cur);
  // A different SKU or location: what the merchant now sees is the new level.
  useEffect(() => { setSeen(levelOf(levelsStore.get(), sku, loc)); }, [sku, loc]);
  const [conflict, setConflict] = useState<Level | null>(null);
  const before = seen?.onHand ?? 0;
  const n = parseDelta(input);
  const delta = n === null ? null : mode === 'exact' ? n - before : n;
  const after = delta === null ? null : before + delta;
  const err = !tried ? null
    : n === null || (mode === 'exact' && n < 0) ? tx('اكتب عددًا صحيحًا', 'Type a whole number')
      : delta === 0 ? tx('لا تغيير: الكمية كما هي', 'No change: the quantity is the same')
        : after !== null && after < 0 ? tx('الموجود لا يصبح أقل من صفر', 'On hand can’t go below zero') : null;
  const step = (by: number) => { const v = (parseDelta(input) ?? 0) + by; setInput(String(mode === 'exact' ? Math.max(0, v) : v)); };

  const submit = () => {
    setTried(true);
    if (delta === null || delta === 0 || after === null || after < 0 || !reason) return;
    const r = quickAdjust(levelsStore.get(), stockLogStore.get(), sku, loc, delta, reason, seen?.version ?? 0, 'You', note.trim());
    if ('error' in r) { if (r.error === 'conflict') setConflict(r.current ?? null); return; }
    commitStock(r.levels, r.log, { ar: `عدّل الكمية في ${LOCATIONS[loc].ar}: ${names.reason(reason)}`, en: `Adjusted stock at ${LOCATIONS[loc].en}: ${names.reason(reason)}` }, { target: `${sku} · ${r.log.id}`, before: String(r.log.before), after: String(r.log.after) });
    quickPrefs.set((p) => ({ ...p, loc, ...(delta > 0 ? { reasonUp: reason } : { reasonDown: reason }) }));
    toast(r.oversold
      ? { tone: 'bad', text: tx(`سُجل ${r.log.id}. الموجود أقل من المحجوز للطلبات المدفوعة.`, `Logged ${r.log.id}. On hand is below what paid orders reserve.`) }
      : { tone: 'ok', text: tx(`سُجل ${r.log.id}: ${r.log.before} ← ${r.log.after}`, `Logged ${r.log.id}: ${r.log.before} → ${r.log.after}`) });
    onClose();
  };

  return (
    <Sheet title={tx('تعديل المخزون', 'Adjust stock')} onClose={onClose}
      footer={<><BigButton tone="secondary" onClick={onClose}>{tx('إلغاء', 'Cancel')}</BigButton><BigButton onClick={submit} disabled={!!conflict} data-m-adjust-save>{tx('سجّل', 'Record')}</BigButton></>}>
      <div className="space-y-4" data-m-adjust>
        <p className="text-sm text-muted">{product.name[lang]}{skus.length > 1 && ` · ${skuLabel(product, sku, lang)}`} · <Ref>{sku}</Ref></p>
        {skus.length > 1 && (
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-semibold text-fg">{tx('المتغير', 'Variant')}</legend>
            <div className="flex flex-wrap gap-2">{skus.map((s) => <Chip key={s} on={s === sku} onClick={() => setSku(s)}>{skuLabel(product, s, lang) || s}</Chip>)}</div>
          </fieldset>
        )}
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold text-fg">{tx('الموقع', 'Location')}</legend>
          <div className="flex flex-wrap gap-2">{LOC_IDS.map((l) => <Chip key={l} on={l === loc} onClick={() => setLoc(l)} data-m-loc={l}>{LOCATIONS[l][lang]} · <bdi dir="ltr" className="tabular-nums">{levelOf(levels, sku, l)?.onHand ?? 0}</bdi></Chip>)}</div>
        </fieldset>
        <div className="flex items-center justify-between gap-2">
          <div role="group" aria-label={tx('طريقة التعديل', 'How to change')} className="inline-flex rounded-xl bg-surface-2 p-1">
            {(['delta', 'exact'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setInput(m === 'exact' ? String(before) : '1'); }}
                className={cn('min-h-10 rounded-lg px-3 text-[13px] font-semibold', mode === m ? 'bg-surface text-fg shadow-sm' : 'text-muted')}>{m === 'delta' ? tx('أضف أو اخصم', 'Add or remove') : tx('العدد الفعلي', 'Exact count')}</button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => step(-1)} aria-label={tx('أنقص واحدًا', 'One less')} className="grid size-12 shrink-0 place-items-center rounded-2xl border border-border bg-surface text-fg hover:bg-surface-2"><Minus className="size-5" aria-hidden="true" /></button>
          <label className="sr-only" htmlFor="m-adj-qty">{mode === 'exact' ? tx('العدد الفعلي', 'Exact count') : tx('الكمية', 'Quantity')}</label>
          <input id="m-adj-qty" data-m-adjust-qty value={input} onChange={(e) => setInput(e.target.value)} inputMode="numeric" dir="ltr" aria-invalid={err ? true : undefined}
            className="h-12 min-w-0 flex-1 rounded-2xl border border-border bg-surface text-center text-xl font-bold tabular-nums text-fg" />
          <button type="button" onClick={() => step(1)} aria-label={tx('زد واحدًا', 'One more')} className="grid size-12 shrink-0 place-items-center rounded-2xl border border-border bg-surface text-fg hover:bg-surface-2"><Plus className="size-5" aria-hidden="true" /></button>
        </div>
        <p className="text-sm text-muted" aria-live="polite">
          {tx('الموجود', 'On hand')}: <bdi dir="ltr" className="font-bold tabular-nums text-fg">{before} → {after ?? '—'}</bdi>
          {delta !== null && delta !== 0 && <> · <bdi dir="ltr" className={cn('font-bold tabular-nums', delta > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>{delta > 0 ? '+' : ''}{delta}</bdi></>}
        </p>
        {err && <p className="text-sm font-medium text-red-600 dark:text-red-400">{err}</p>}
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold text-fg">{tx('السبب', 'Reason')} <span className="font-normal text-muted">{tx('(مطلوب، يظهر في سجل الحركة)', '(required, shown in the stock log)')}</span></legend>
          <div className="flex flex-wrap gap-2">{ADJ_REASONS.map((r) => <Chip key={r} on={reason === r} onClick={() => setReason(r)} data-m-reason={r}>{names.reason(r)}</Chip>)}</div>
          {tried && !reason && <p className="mt-1.5 text-sm font-medium text-red-600 dark:text-red-400">{tx('اختر سببًا', 'Choose a reason')}</p>}
          {!tried && reason && reason === remembered && <p className="mt-1.5 text-xs text-muted">{(initialDelta ?? 1) >= 0 ? tx('اخترناه لأنه سببك الأخير للإضافة. غيّره إن لزم.', 'Picked because it’s your last reason for adding. Change it if needed.') : tx('اخترناه لأنه سببك الأخير للخصم. غيّره إن لزم.', 'Picked because it’s your last reason for removing. Change it if needed.')}</p>}
        </fieldset>
        <div>
          <label htmlFor="m-adj-note" className="mb-1.5 block text-[13px] font-semibold text-fg">{tx('ملاحظة', 'Note')} <span className="font-normal text-muted">{tx('(اختياري)', '(optional)')}</span></label>
          <input id="m-adj-note" value={note} onChange={(e) => setNote(e.target.value)} className="h-12 w-full rounded-2xl border border-border bg-surface px-3 text-[15px] text-fg" />
        </div>
        {conflict && (
          <Alert tone="warn" title={tx('تغيّرت الكمية بعد فتحك للنافذة', 'The quantity changed since you opened this')}
            action={<button type="button" className="text-sm font-semibold text-brand-700 dark:text-brand-300" onClick={() => { setSeen(conflict); setConflict(null); if (mode === 'exact') setTried(false); }}>{tx('اعتمد الحالي', 'Use current')}</button>}>
            {tx(`الموجود الآن ${conflict.onHand}. لم يُكتب شيء.`, `On hand is now ${conflict.onHand}. Nothing was written.`)}
          </Alert>
        )}
      </div>
    </Sheet>
  );
}

export function Chip({ on, onClick, children, ...rest }: { on: boolean; onClick: () => void; children: ReactNode } & Record<`data-${string}`, string>) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} {...rest}
      className={cn('inline-flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm font-semibold transition-colors', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg hover:bg-surface-2')}>
      {children}
    </button>
  );
}

/** Per-location rows (on hand / available) for one SKU. */
export function LocRows({ sku, levels, onAdjust }: { sku: string; levels: Level[]; onAdjust?: (loc: LocId) => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const rows = useMemo(() => LOC_IDS.map((loc) => ({ loc, l: levelOf(levels, sku, loc) })), [levels, sku]);
  return (
    <ul className="divide-y divide-border">
      {rows.map(({ loc, l }) => {
        const av = l ? available(l) : 0;
        const low = l ? av <= l.threshold : false;
        return (
          <li key={loc} className="flex min-h-14 items-center gap-3 px-4 py-2" data-m-locrow={`${sku}@${loc}`}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-fg">{LOCATIONS[loc][lang]}</span>
              <span className="block text-xs text-muted">{tx('الموجود', 'On hand')} <bdi dir="ltr" className="tabular-nums" data-m-onhand>{l?.onHand ?? 0}</bdi> · {tx('المتاح', 'Available')} <bdi dir="ltr" className={cn('tabular-nums', low && 'font-bold text-amber-700 dark:text-amber-400')}>{av}</bdi>{l && l.reserved > 0 && <> · {tx('محجوز', 'Reserved')} <bdi dir="ltr" className="tabular-nums">{l.reserved}</bdi></>}</span>
            </span>
            {onAdjust && <button type="button" onClick={() => onAdjust(loc)} className="min-h-11 shrink-0 rounded-full border border-border px-4 text-sm font-semibold text-fg hover:bg-surface-2" data-m-adjust-open={loc}>{tx('عدّل', 'Adjust')}</button>}
          </li>
        );
      })}
    </ul>
  );
}
