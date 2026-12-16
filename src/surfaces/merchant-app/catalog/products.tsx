// Products (`#/m/products`, `#/m/products/<id>`): search by name, SKU or barcode, quick filters, and a detail screen
// for the edits a merchant makes on the go (price, compare-at price, status, stock per location). Price and status are
// saved with the dashboard's own bulk-edit rule (applyBulkEdit: version bump, variants at the base price follow it).
import { useMemo, useState } from 'react';
import { ExternalLink, PackageSearch, Plus, ScanLine, SearchX } from 'lucide-react';
import { navigate, replace, type Route } from '../../../core/router';
import { useLang } from '../../../core/lang';
import { applyBulkEdit, margin, moneyInput, skusOf, validateBulkRow, type Product, type ProductStatus } from '../../merchant/catalog';
import { totalAvailable } from '../../merchant/inventory';
import { levelsStore, logAction, productsStore } from '../../merchant/stores';
import { variantName } from '../../merchant/variant-options';
import { mediaOf, mediaSrc } from '../../dashboard/products/model';
import { EmptyState, Money, ProductImage, Ref, cn, useTx } from '../../../ds/ui';
import { Alert, useToast } from '../../../ds/kit';
import { BarButton, BigButton, List, Page, Row, Section, TopBar } from '../kit';
import { mhref } from '../nav';
import { arCount, PRODUCT_FILTERS, filterCounts, filterList, keepsStock, readFilter, type ProductFilter } from './model';
import { LocRows, NoAccessCard, Price, ProductThumb, StockBadge, StockSheet, skuLabel, useAccess } from './parts';

const PAGE = 30;

export function ProductList({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const acc = useAccess();
  const products = productsStore.use();
  const levels = levelsStore.use();
  const q = route.query.get('q') ?? '';
  const f = readFilter(route.query.get('f'));
  const [shown, setShown] = useState(PAGE);
  const rows = useMemo(() => filterList(products, levels, q, f), [products, levels, q, f]);
  const counts = useMemo(() => filterCounts(products, levels, q), [products, levels, q]);
  const go = (patch: Record<string, string | undefined>) => { setShown(PAGE); replace(mhref('products', { q: q || undefined, f: f === 'all' ? undefined : f, ...patch })); };
  const label: Record<ProductFilter, string> = { all: tx('الكل', 'All'), active: tx('نشط', 'Active'), draft: tx('مسودة', 'Draft'), out: tx('نفد', 'Out of stock'), low: tx('منخفض', 'Low stock') };

  const top = <TopBar title={tx('المنتجات', 'Products')} back={{ href: mhref('more'), label: tx('المزيد', 'More') }}
    actions={acc.products && <>
      <BarButton label={tx('امسح', 'Scan')} onClick={() => navigate(mhref('scan'))}><ScanLine className="size-5" aria-hidden="true" /></BarButton>
      {acc.edit && <BarButton label={tx('منتج جديد', 'New product')} onClick={() => navigate(mhref('products/new'))} data-m-new><Plus className="size-5" aria-hidden="true" /></BarButton>}
    </>} />;
  if (!acc.products) return <>{top}<Page><NoAccessCard title={tx('لا تملك صلاحية المنتجات', 'You don’t have access to Products')} /></Page></>;

  return (
    <>
      {top}
      <Page className="space-y-4">
        <div className="space-y-3 px-4">
          <label className="sr-only" htmlFor="m-prod-q">{tx('ابحث', 'Search')}</label>
          <input id="m-prod-q" type="search" data-m-search value={q} onChange={(e) => go({ q: e.target.value || undefined })} placeholder={tx('ابحث بالاسم أو SKU أو الباركود', 'Search name, SKU or barcode')}
            className="h-12 w-full rounded-2xl border border-border bg-surface px-4 text-[15px] text-fg placeholder:text-subtle" />
          <div className="-mx-4 overflow-x-auto px-4 pb-1" role="group" aria-label={tx('تصفية', 'Filter')}>
            <div className="flex w-max gap-2">
              {PRODUCT_FILTERS.map((k) => (
                <button key={k} type="button" aria-pressed={f === k} data-m-filter={k} onClick={() => go({ f: k === 'all' ? undefined : k })}
                  className={cn('inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold', f === k ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg')}>
                  {label[k]}<bdi dir="ltr" className={cn('tabular-nums text-xs', f === k ? 'text-white/80' : 'text-muted')}>{counts[k]}</bdi>
                </button>
              ))}
            </div>
          </div>
        </div>
        <Section>
          {rows.length ? (
            <List>
              {rows.slice(0, shown).map((p) => (
                <Row key={p.id} href={mhref(`products/${p.id}`)} data-m-row={p.id}
                  lead={<ProductThumb p={p} />}
                  title={p.name[lang]}
                  sub={<><Ref>{p.sku}</Ref>{p.variants.length > 0 && ` · ${tx(arCount(p.variants.length, 'متغير واحد', 'متغيران', 'متغيرات', 'متغيرًا'), `${p.variants.length} variants`)}`}{p.status !== 'active' && ` · ${p.status === 'draft' ? tx('مسودة', 'Draft') : tx('مؤرشف', 'Archived')}`}</>}
                  trail={<span className="flex flex-col items-end gap-1"><Price p={p} /><StockBadge p={p} levels={levels} /></span>} />
              ))}
            </List>
          ) : (
            <div className="rounded-2xl border border-border bg-surface">
              <EmptyState icon={<SearchX className="size-6" aria-hidden="true" />} title={q ? tx('لا نتائج', 'No results') : tx('لا منتجات هنا', 'Nothing here')}
                action={q || f !== 'all' ? <a href={mhref('products')} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 dark:text-brand-300">{tx('امسح التصفية', 'Clear filters')}</a> : undefined}>
                {q ? tx('جرّب كلمة أخرى أو امسح الباركود.', 'Try another word or scan the barcode.') : tx('لا منتجات تطابق هذه التصفية.', 'No products match this filter.')}
              </EmptyState>
            </div>
          )}
          {rows.length > shown && <button type="button" onClick={() => setShown((n) => n + PAGE)} className="mt-3 min-h-12 w-full rounded-2xl border border-border bg-surface text-sm font-semibold text-fg">{tx(`اعرض المزيد (${rows.length - shown})`, `Show more (${rows.length - shown})`)}</button>}
          <p className="mt-3 text-center text-xs text-muted">{tx(`المعروض ${rows.length} من ${products.length} · المؤرشف يظهر في لوحة التحكم`, `${rows.length} of ${products.length} products · archived ones are in the dashboard`)}</p>
        </Section>
      </Page>
    </>
  );
}

export function ProductDetail({ id, route }: { id: string; route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const acc = useAccess();
  const products = productsStore.use();
  const levels = levelsStore.use();
  const p = products.find((x) => x.id === id);
  const from = route.query.get('from');
  const back = from === 'scan' ? { href: mhref('scan'), label: tx('امسح', 'Scan') } : from === 'stock' ? { href: mhref('stock'), label: tx('المخزون', 'Stock') } : { href: mhref('products'), label: tx('المنتجات', 'Products') };
  const [sheet, setSheet] = useState<{ sku: string; loc?: string } | null>(null);
  const [vsku, setVsku] = useState<string | null>(null);

  if (!acc.products) return <><TopBar title={tx('منتج', 'Product')} back={back} /><Page><NoAccessCard title={tx('لا تملك صلاحية المنتجات', 'You don’t have access to Products')} /></Page></>;
  if (!p) return (
    <><TopBar title={tx('المنتج غير موجود', 'Product not found')} back={back} />
      <Page><div className="mx-4 rounded-2xl border border-border bg-surface"><EmptyState icon={<PackageSearch className="size-6" aria-hidden="true" />} title={tx('لا يوجد منتج بهذا المعرف', 'No product with this id')}
        action={<a href={mhref('products')} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 dark:text-brand-300">{tx('كل المنتجات', 'All products')}</a>}>{tx('ربما حُذف أو أن الرابط غير صحيح.', 'It may have been removed, or the link is wrong.')}</EmptyState></div></Page></>
  );
  const skus = skusOf(p);
  const sku = vsku && skus.includes(vsku) ? vsku : skus[0];
  const media = mediaOf(p);
  const img = media.length ? mediaSrc(media[0], 'large') : undefined;
  const localOnly = media.some((m) => m.src);
  const mg = acc.cost ? margin(p.price, p.cost) : null;

  return (
    <>
      <TopBar title={p.name[lang]} sub={<Ref>{p.sku}</Ref>} back={back}
        actions={<a href={`#/dashboard/products/${p.id}`} className="grid size-11 place-items-center rounded-full text-fg" aria-label={tx('افتح في لوحة التحكم', 'Open in the dashboard')} title={tx('افتح في لوحة التحكم', 'Open in the dashboard')}><ExternalLink className="size-5" aria-hidden="true" /></a>} />
      <Page>
        <Section>
          <div className="flex gap-4 rounded-2xl border border-border bg-surface p-4" data-m-detail={p.id}>
            <ProductImage src={img} alt={media[0]?.alt || p.name[lang]} size={96} className="rounded-2xl" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-base font-bold leading-snug text-fg">{p.name[lang]}</p>
              <p className="text-xs text-muted">{p.category[lang]}{p.barcode && <> · {tx('باركود', 'Barcode')} <Ref>{p.barcode}</Ref></>}</p>
              <div className="flex flex-wrap items-center gap-2"><Price p={p} /><StockBadge p={p} levels={levels} /></div>
              {mg && <p className="text-xs text-muted">{tx('الهامش', 'Margin')} <Money v={mg.amount} /> · <bdi dir="ltr">{mg.pct}%</bdi></p>}
            </div>
          </div>
          {localOnly && !img && <p className="mt-2 text-xs text-muted">{tx('الصورة التي أُضيفت من هذا الجهاز تظهر في الجلسة التي رُفعت فيها فقط؛ الحفظ الدائم للصور يحتاج خادمًا (في المعاينة كما في لوحة التحكم).', 'A photo added from this device shows only in the session it was added in; permanent image storage needs a server (in the preview, as in the dashboard).')}</p>}
        </Section>

        <QuickEdit key={p.id} p={p} />

        {keepsStock(p) && (
          <Section title={tx('المخزون حسب الموقع', 'Stock by location')} action={<a href={`#/dashboard/inventory?q=${encodeURIComponent(p.sku)}`} className="inline-flex min-h-11 items-center text-[13px] font-semibold text-brand-700 dark:text-brand-300">{tx('السجل في اللوحة', 'Log in dashboard')}</a>}>
            {skus.length > 1 && (
              <div className="-mx-4 mb-2 overflow-x-auto px-4 pb-1"><div className="flex w-max gap-2">
                {skus.map((s) => <button key={s} type="button" aria-pressed={s === sku} onClick={() => setVsku(s)} className={cn('min-h-11 whitespace-nowrap rounded-full border px-4 text-sm font-semibold', s === sku ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg')}>{skuLabel(p, s, lang)}</button>)}
              </div></div>
            )}
            <div className="overflow-hidden rounded-2xl border border-border bg-surface">
              <LocRows sku={sku} levels={levels} onAdjust={acc.adjust ? (loc) => setSheet({ sku, loc }) : undefined} />
            </div>
            {!acc.adjust && <p className="mt-2 text-xs text-muted">{tx('تعديل المخزون ليس ضمن دورك.', 'Changing stock isn’t part of your role.')}</p>}
          </Section>
        )}

        {p.variants.length > 0 && (
          <Section title={tx(`المتغيرات (${p.variants.length})`, `Variants (${p.variants.length})`)}>
            <List>
              {p.variants.map((v) => (
                <Row key={v.sku} onClick={keepsStock(p) ? () => { setVsku(v.sku); } : undefined} data-m-variant={v.sku}
                  title={variantName(p, v)[lang] || v.sku} sub={<><Ref>{v.sku}</Ref>{v.barcode && <> · <Ref>{v.barcode}</Ref></>}</>}
                  trail={<span className="flex flex-col items-end gap-0.5"><Money v={v.price} className="text-sm font-semibold text-fg" />{keepsStock(p) && <span className="text-xs text-muted">{tx('متاح', 'avail.')} <bdi dir="ltr" className="tabular-nums">{totalAvailable(levels, [v.sku])}</bdi></span>}</span>} />
              ))}
            </List>
          </Section>
        )}
        {p.desc[lang] && <Section title={tx('الوصف', 'Description')}><p className="rounded-2xl border border-border bg-surface p-4 text-sm leading-relaxed text-fg">{p.desc[lang]}</p></Section>}
      </Page>
      {sheet && <StockSheet product={p} sku={sheet.sku} loc={sheet.loc} delta={1} onClose={() => setSheet(null)} />}
    </>
  );
}

function QuickEdit({ p }: { p: Product }) {
  const tx = useTx();
  const toast = useToast();
  const acc = useAccess();
  const [price, setPrice] = useState(moneyInput(p.price));
  const [cmp, setCmp] = useState(moneyInput(p.compareAt));
  const [status, setStatus] = useState<ProductStatus>(p.status);
  const [tried, setTried] = useState(false);
  // The version this form was filled from; a save from elsewhere moves the product on and is never overwritten.
  const [seen, setSeen] = useState(p.version);
  const stale = p.version !== seen;
  const reload = () => { setPrice(moneyInput(p.price)); setCmp(moneyInput(p.compareAt)); setStatus(p.status); setSeen(p.version); setTried(false); };
  const row = { id: p.id, price, compareAt: cmp, status };
  const errs = validateBulkRow(row);
  const dirty = price !== moneyInput(p.price) || cmp !== moneyInput(p.compareAt) || status !== p.status;
  const errText = (e?: string) => (e === 'money' ? tx('مبلغ غير صالح، مثل 129 أو 129.50', 'Invalid amount, e.g. 129 or 129.50') : e === 'compareAt' ? tx('السعر قبل الخصم يجب أن يكون أعلى من السعر', 'The compare-at price must be above the price') : null);
  const statusName: Record<ProductStatus, string> = { active: tx('نشط', 'Active'), draft: tx('مسودة', 'Draft'), archived: tx('مؤرشف', 'Archived') };

  const save = () => {
    setTried(true);
    if (Object.keys(errs).length || !dirty) return;
    const all = productsStore.get();
    const now = all.find((x) => x.id === p.id);
    // Someone saved this product since the screen opened: don't overwrite their work.
    if (!now || now.version !== seen) return;
    const next = applyBulkEdit(all, [row]);
    if (!next) return;
    productsStore.set(next);
    setSeen(seen + 1);
    const changed = [price !== moneyInput(p.price) && 'price', cmp !== moneyInput(p.compareAt) && 'compare-at', status !== p.status && 'status'].filter(Boolean).join(', ');
    logAction('products', { ar: 'عدّل منتجًا من التطبيق', en: 'Edited a product from the app' }, { target: `${p.name.en} · ${p.sku}`, before: `v${p.version}`, after: `v${p.version + 1} (${changed})` });
    toast({ tone: 'ok', text: tx(`حُفظ · الإصدار ${p.version + 1}`, `Saved · version ${p.version + 1}`) });
  };

  if (!acc.edit) return (
    <Section title={tx('السعر والحالة', 'Price and status')}>
      <div className="rounded-2xl border border-border bg-surface p-4 text-sm">
        <p className="text-fg">{statusName[p.status]} · <Money v={p.price} />{p.compareAt !== null && <> · <s className="text-subtle"><Money v={p.compareAt} /></s></>}</p>
        <p className="mt-1 text-xs text-muted" data-m-readonly>{tx('للقراءة فقط: تعديل المنتجات ليس ضمن دورك.', 'Read-only: editing products isn’t part of your role.')}</p>
      </div>
    </Section>
  );
  const input = 'h-12 w-full rounded-2xl border border-border bg-surface px-3 text-[15px] tabular-nums text-fg aria-[invalid=true]:border-red-500';
  return (
    <Section title={tx('السعر والحالة', 'Price and status')}>
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-4" data-m-quickedit>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="m-pe-price" className="mb-1.5 block text-[13px] font-semibold text-fg">{tx('السعر', 'Price')}</label>
            <input id="m-pe-price" data-m-price value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" dir="ltr" aria-invalid={tried && errs.price ? true : undefined} className={input} />
          </div>
          <div>
            <label htmlFor="m-pe-cmp" className="mb-1.5 block text-[13px] font-semibold text-fg">{tx('قبل الخصم', 'Compare-at')}</label>
            <input id="m-pe-cmp" data-m-compare value={cmp} onChange={(e) => setCmp(e.target.value)} inputMode="decimal" dir="ltr" placeholder="—" aria-invalid={tried && errs.compareAt ? true : undefined} className={input} />
          </div>
        </div>
        {tried && (errs.price || errs.compareAt) && <p className="text-sm font-medium text-red-600 dark:text-red-400">{errText(errs.price) ?? errText(errs.compareAt)}</p>}
        {p.variants.length > 0 && <p className="text-xs text-muted">{tx('أسعار المتغيرات المساوية للسعر الأساسي تتبعه، كما في لوحة التحكم.', 'Variant prices equal to the base price follow it, as in the dashboard.')}</p>}
        <div role="group" aria-label={tx('الحالة', 'Status')} className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1">
          {(['active', 'draft', 'archived'] as const).map((s) => (
            <button key={s} type="button" aria-pressed={status === s} data-m-status={s} onClick={() => setStatus(s)}
              className={cn('min-h-11 rounded-xl text-sm font-semibold', status === s ? 'bg-surface text-fg shadow-sm' : 'text-muted')}>{statusName[s]}</button>
          ))}
        </div>
        {stale && <Alert tone="warn" title={tx('حُفظ المنتج من مكان آخر', 'The product was saved elsewhere')} action={<button type="button" onClick={reload} className="min-h-11 text-sm font-semibold text-brand-700 dark:text-brand-300">{tx('اعرض الحالي', 'Show current')}</button>}>{tx('لن نكتب فوق التعديل الأحدث.', 'We won’t overwrite the newer edit.')}</Alert>}
        <div className="flex gap-2">
          {dirty && <BigButton tone="secondary" onClick={() => { setPrice(moneyInput(p.price)); setCmp(moneyInput(p.compareAt)); setStatus(p.status); setTried(false); }}>{tx('تراجع', 'Discard')}</BigButton>}
          <BigButton onClick={save} disabled={!dirty || stale} className={cn((!dirty || stale) && 'opacity-50')} data-m-save>{tx('احفظ', 'Save')}</BigButton>
        </div>
      </div>
    </Section>
  );
}

