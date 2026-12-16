// Universal scan (`#/m/scan`, the middle tab): one camera for everything. A code is resolved against the real data:
// a product (barcode, SKU or a variant's SKU/barcode) → card with quick stock actions; an order (its reference, a link
// or QR payload, or a shipment label) → open the order; anything else → offer to create a product with that barcode.
// Also reads a code from a photo, and keeps this session's scans.
import { useRef, useState } from 'react';
import { ImageUp, PackagePlus, ScanSearch, ShoppingBag, Trash2 } from 'lucide-react';
import type { Route } from '../../../core/router';
import { useLang } from '../../../core/lang';
import { skusOf, type Product } from '../../merchant/catalog';
import { ordersStore, levelsStore, productsStore } from '../../merchant/stores';
import { totalAvailable } from '../../merchant/inventory';
import { Badge, Ref, useTx } from '../../../ds/ui';
import { useToast } from '../../../ds/kit';
import { TopBar, Page, Section, List, Row } from '../kit';
import { Scanner, decodeImage } from '../scanner';
import { mhref } from '../nav';
import { pushScan, resolveCode, keepsStock, type Resolved } from './model';
import { scanHistory } from './store';
import { NoAccessCard, Price, ProductThumb, StockBadge, StockSheet, skuLabel, useAccess } from './parts';

export default function Scan(_: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const history = scanHistory.use();
  const [hit, setHit] = useState<Resolved | null>(null);
  const [reading, setReading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const onCode = (raw: string) => {
    const r = resolveCode(raw, productsStore.get(), ordersStore.get());
    if (r.kind === 'unknown' && !r.code) return;
    setHit(r);
    const code = raw.trim();
    const entry = r.kind === 'product'
      ? { label: { ar: r.product.name.ar + (r.sku && r.variant ? ` · ${skuLabel(r.product, r.sku, 'ar')}` : ''), en: r.product.name.en + (r.sku && r.variant ? ` · ${skuLabel(r.product, r.sku, 'en')}` : '') }, href: mhref(`products/${r.product.id}`) }
      : r.kind === 'order' ? { label: { ar: `طلب ${r.ref}`, en: `Order ${r.ref}` }, href: mhref(`orders/${r.ref}`) }
        : { label: { ar: 'رمز غير معروف', en: 'Unknown code' }, href: mhref('products/new', { barcode: r.code }) };
    scanHistory.set((l) => pushScan(l, { code, at: Date.now(), kind: r.kind, ...entry }));
  };
  const fromPhoto = async (f: File | undefined) => {
    if (!f) return;
    setReading(true);
    try {
      const code = await decodeImage(f);
      if (code) onCode(code);
      else toast({ tone: 'bad', text: tx('لم نجد باركود أو رمز QR واضحًا في الصورة. قرّب الصورة أو جرّب الكاميرا.', 'No clear barcode or QR in the photo. Try a closer photo or the camera.') });
    } catch {
      toast({ tone: 'bad', text: tx('تعذّرت قراءة الصورة.', 'The photo could not be read.') });
    } finally { setReading(false); }
  };

  return (
    <>
      <TopBar title={tx('امسح', 'Scan')} sub={tx('منتج، طلب، أو باركود جديد', 'A product, an order or a new barcode')} />
      <Page>
        <Section>
          <Scanner autoStart onCode={onCode} hint={tx('وجّه الكاميرا إلى باركود منتج أو رمز طلب', 'Point the camera at a product barcode or an order code')} />
          <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label={tx('صورة فيها باركود', 'A photo with a barcode')} data-m-scan-photo
            onChange={(e) => { fromPhoto(e.target.files?.[0]); e.target.value = ''; }} />
          <button type="button" onClick={() => file.current?.click()} disabled={reading}
            className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-surface px-4 text-[15px] font-semibold text-fg hover:bg-surface-2 disabled:opacity-60">
            <ImageUp className="size-5" aria-hidden="true" />{reading ? tx('جارٍ قراءة الصورة…', 'Reading the photo…') : tx('امسح من صورة', 'Scan from a photo')}
          </button>
        </Section>
        {hit && <Section title={tx('النتيجة', 'Result')}><ResultCard r={hit} /></Section>}
        <Section title={tx('مسحات هذه الجلسة', 'Scans this session')} action={history.length > 0 && <button type="button" onClick={() => scanHistory.set([])} className="inline-flex min-h-11 items-center gap-1 px-2 text-[13px] font-semibold text-muted"><Trash2 className="size-4" aria-hidden="true" />{tx('امسح السجل', 'Clear')}</button>}>
          {history.length ? (
            <List>
              {history.map((h) => (
                <Row key={h.code} href={h.href} data-m-history={h.kind}
                  lead={<span className="grid size-10 place-items-center rounded-full bg-surface-2 text-muted">{h.kind === 'order' ? <ShoppingBag className="size-5" aria-hidden="true" /> : h.kind === 'product' ? <ScanSearch className="size-5" aria-hidden="true" /> : <PackagePlus className="size-5" aria-hidden="true" />}</span>}
                  title={h.label[lang]} sub={<Ref>{h.code}</Ref>}
                  trail={<span className="text-xs text-muted">{new Date(h.at).toLocaleTimeString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</span>} />
              ))}
            </List>
          ) : <p className="rounded-2xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted">{tx('لا مسحات بعد. ما تمسحه يظهر هنا حتى تغلق التطبيق.', 'No scans yet. What you scan shows here until you close the app.')}</p>}
        </Section>
      </Page>
    </>
  );
}

function ResultCard({ r }: { r: Resolved }) {
  const tx = useTx();
  const { lang } = useLang();
  const acc = useAccess();
  const orders = ordersStore.use();
  if (r.kind === 'order') {
    const o = orders.find((x) => x.ref === r.ref);
    return (
      <div className="rounded-2xl border border-border bg-surface p-4" data-m-result="order">
        <div className="flex items-start gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"><ShoppingBag className="size-6" aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-fg">{tx('طلب', 'Order')} <Ref>#{r.ref}</Ref></p>
            <p className="text-sm text-muted">{o ? `${o.customer[lang]} · ${o.city[lang]}` : tx('غير موجود في طلبات هذا المتجر', 'Not among this store’s orders')}</p>
            {r.via === 'shipment' && <p className="mt-1 text-xs text-muted">{tx('من ملصق الشحنة', 'From the shipping label')}</p>}
          </div>
        </div>
        <a href={mhref(`orders/${r.ref}`)} data-m-open-order className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand-600 px-4 text-[15px] font-bold text-white no-underline">{tx('افتح الطلب', 'Open the order')}</a>
      </div>
    );
  }
  if (r.kind === 'unknown') {
    return (
      <div className="rounded-2xl border border-border bg-surface p-4" data-m-result="unknown">
        <p className="text-[15px] font-bold text-fg">{tx('منتج جديد بهذا الباركود؟', 'A new product with this barcode?')}</p>
        <p className="mt-1 text-sm text-muted">{tx('لا يطابق أي منتج أو طلب في متجرك:', 'It matches no product or order in your store:')} <Ref>{r.code}</Ref></p>
        {acc.edit
          ? <a href={mhref('products/new', { barcode: r.code })} data-m-create className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 text-[15px] font-bold text-white no-underline"><PackagePlus className="size-5" aria-hidden="true" />{tx('أنشئ منتجًا بهذا الباركود', 'Create a product with it')}</a>
          : <p className="mt-3 text-sm text-muted">{tx('إنشاء المنتجات ليس ضمن دورك.', 'Creating products isn’t part of your role.')}</p>}
        <a href={mhref('products', { q: r.code })} className="mt-2 inline-flex min-h-11 w-full items-center justify-center text-sm font-semibold text-brand-700 no-underline dark:text-brand-300">{tx('ابحث في المنتجات', 'Search products')}</a>
      </div>
    );
  }
  if (!acc.products) return <NoAccessCard title={tx('هذا الرمز لمنتج', 'This code is a product')} />;
  return <ProductResult p={r.product} sku={r.sku} />;
}

function ProductResult({ p, sku }: { p: Product; sku: string | null }) {
  const tx = useTx();
  const { lang } = useLang();
  const acc = useAccess();
  const levels = levelsStore.use();
  const products = productsStore.use();
  const live = products.find((x) => x.id === p.id) ?? p;
  const [sheet, setSheet] = useState<{ sku: string | null; delta: number } | null>(null);
  const stocked = keepsStock(live);
  const skus = skusOf(live);
  const one = sku ?? (skus.length === 1 ? skus[0] : null);
  return (
    <div className="rounded-2xl border border-border bg-surface" data-m-result="product" data-m-product={live.id}>
      <div className="flex items-start gap-3 p-4">
        <ProductThumb p={live} size={64} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold leading-snug text-fg">{live.name[lang]}</p>
          {one && skus.length > 1 && <p className="text-sm text-muted">{skuLabel(live, one, lang)}</p>}
          <p className="text-xs text-muted"><Ref>{one ?? live.sku}</Ref>{live.status !== 'active' && <> · <Badge tone={live.status === 'draft' ? 'gray' : 'amber'}>{live.status === 'draft' ? tx('مسودة', 'Draft') : tx('مؤرشف', 'Archived')}</Badge></>}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2"><Price p={live} /><StockBadge p={live} levels={levels} /></div>
        </div>
      </div>
      {stocked && one && (
        <div className="flex items-center gap-2 border-t border-border px-4 py-3">
          <span className="flex-1 text-sm text-muted">{tx('المتاح', 'Available')} <bdi dir="ltr" className="font-bold tabular-nums text-fg" data-m-available>{totalAvailable(levels, [one])}</bdi></span>
          {acc.adjust ? <>
            <button type="button" onClick={() => setSheet({ sku: one, delta: -1 })} data-m-quick="-1" className="min-h-12 min-w-14 rounded-2xl border border-border bg-surface px-3 text-lg font-bold text-fg hover:bg-surface-2" aria-label={tx('خصم واحد', 'Remove one')}><bdi dir="ltr">−1</bdi></button>
            <button type="button" onClick={() => setSheet({ sku: one, delta: 1 })} data-m-quick="+1" className="min-h-12 min-w-14 rounded-2xl bg-brand-600 px-3 text-lg font-bold text-white" aria-label={tx('إضافة واحد', 'Add one')}><bdi dir="ltr">+1</bdi></button>
          </> : <span className="text-xs text-muted">{tx('تعديل المخزون ليس ضمن دورك', 'Stock changes aren’t part of your role')}</span>}
        </div>
      )}
      {stocked && !one && (
        <ul className="divide-y divide-border border-t border-border">
          {skus.map((s) => (
            <li key={s} className="flex min-h-14 items-center gap-2 px-4 py-2">
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-fg">{skuLabel(live, s, lang)}</span><span className="text-xs text-muted"><Ref>{s}</Ref> · {tx('المتاح', 'Available')} <bdi dir="ltr" className="tabular-nums">{totalAvailable(levels, [s])}</bdi></span></span>
              {acc.adjust && <button type="button" onClick={() => setSheet({ sku: s, delta: 1 })} className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold text-fg">{tx('عدّل', 'Adjust')}</button>}
            </li>
          ))}
        </ul>
      )}
      <div className="border-t border-border p-3">
        <a href={mhref(`products/${live.id}`, { from: 'scan' })} data-m-open-product className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-border px-4 text-[15px] font-semibold text-fg no-underline hover:bg-surface-2">{tx('افتح المنتج', 'Open the product')}</a>
      </div>
      {sheet && <StockSheet product={live} sku={sheet.sku} delta={sheet.delta} onClose={() => setSheet(null)} />}
    </div>
  );
}
