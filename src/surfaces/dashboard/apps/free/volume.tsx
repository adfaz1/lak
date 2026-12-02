// Buy more, save more settings (`#/dashboard/apps/free/volume`): quantity tiers, which products, how it combines with
// coupons, the product page table. The discount applies in the bag, checkout and order total (storefront/bridge.ts).
// Results: real paid online orders that reached a tier, and table views this session (simulated).
import { Plus, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { Button, Card, CardHeader, InfoHint, Segmented, useTx } from '../../../../ds/ui';
import { Field } from '../../../../ds/kit';
import { ordersStore, productsStore } from '../../../merchant/stores';
import { MAX_PCT, MAX_TIERS, VOLUME_DEFAULTS, tierReach, volumeProblems, type VolumeError, type VolumeSettings } from './volume-model';
import { VolumeTable } from './volume-store';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ProductPicker, ToggleRow } from './product-kit';
import { storeAppsLog } from './store-runtime';
import type { FreeAppId } from './registry';

export default function VolumeScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<VolumeSettings>(id, VOLUME_DEFAULTS, volumeProblems);
  const s = d.draft;
  const errs = d.errs as VolumeError[];
  const products = productsStore.use();
  const reach = tierReach(ordersStore.use(), products, s);
  const log = storeAppsLog.use();
  const sample = products.find((p) => p.status === 'active' && (s.scope === 'all' || s.productIds.includes(p.id))) ?? products[0];
  const pct = (n: number) => `${n}${lang === 'ar' ? '٪' : '%'}`;
  const errText: Record<VolumeError, string> = {
    tiers: tx(`من مستوى واحد إلى ${MAX_TIERS} مستويات`, `1 to ${MAX_TIERS} tiers`), qty: tx('الكمية من ٢ إلى ١٠', 'Quantity 2–10'),
    pct: tx(`الخصم من ١ إلى ${MAX_PCT}٪`, `Discount 1–${MAX_PCT}%`), order: tx('كل مستوى بكمية أكبر وخصم أكبر من الذي قبله', 'Each tier needs a higher quantity and a bigger discount than the one before'),
    products: tx('اختر منتجًا واحدًا على الأقل', 'Choose at least one product'),
  };
  const setTier = (i: number, patch: Partial<{ qty: number; pct: number }>) => d.set({ tiers: s.tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  const last = s.tiers[s.tiers.length - 1];

  const results = (
    <Results items={[
      { label: tx('طلبات وصلت لمستوى', 'Orders that reached a tier'), value: reach.reached, hint: tx('طلبات المتجر المدفوعة التي فيها كمية تبلغ أحد مستوياتك الحالية', 'Paid online orders with a quantity that reaches one of your current tiers') },
      { label: tx('نسبتها من الطلبات', 'Share of orders'), value: reach.orders ? pct(Math.round((reach.reached / reach.orders) * 100)) : '—' },
      { label: tx('قطع في هذه المستويات', 'Pieces in those tiers'), value: reach.pieces },
      { label: tx('ظهور الجدول', 'Table views'), value: log.shown.volume ?? 0, sim: true },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="vl-tiers">
        <CardHeader id="vl-tiers" title={tx('مستويات الخصم', 'Discount tiers')} hint={<InfoHint>{tx('تُحسب الكمية لكل منتج بكل خياراته معًا. الخصم على قطع ذلك المنتج فقط.', 'Quantity counts per product across all its options. The discount applies to that product’s pieces only.')}</InfoHint>} />
        <div className="space-y-3 px-5 pb-5">
          {s.tiers.map((t, i) => (
            <div key={i} className="flex flex-wrap items-end gap-3 rounded-xl bg-surface-2 p-3">
              <Field label={tx('من كمية', 'From quantity')} className="w-28">{(p) => <NumInput {...p} value={t.qty} onChange={(n) => setTier(i, { qty: n })} />}</Field>
              <Field label={tx('الخصم ٪', 'Discount %')} className="w-28">{(p) => <NumInput {...p} value={t.pct} onChange={(n) => setTier(i, { pct: n })} />}</Field>
              {s.tiers.length > 1 && <Button variant="ghost" size="sm" onClick={() => d.set({ tiers: s.tiers.filter((_, j) => j !== i) })} aria-label={tx(`احذف المستوى ${i + 1}`, `Remove tier ${i + 1}`)}><Trash2 className="size-4" aria-hidden="true" /></Button>}
            </div>
          ))}
          {s.tiers.length < MAX_TIERS && <Button variant="secondary" size="sm" onClick={() => d.set({ tiers: [...s.tiers, { qty: Math.min(10, (last?.qty ?? 1) + 1), pct: Math.min(MAX_PCT, (last?.pct ?? 0) + 5) }] })}><Plus className="size-4" aria-hidden="true" />{tx('أضف مستوى', 'Add a tier')}</Button>}
          {(['tiers', 'qty', 'pct', 'order'] as const).filter((k) => errs.includes(k)).map((k) => <p key={k} className="text-xs font-medium text-red-600 dark:text-red-400">{errText[k]}</p>)}
        </div>
      </Card>
      <Card aria-labelledby="vl-scope">
        <CardHeader id="vl-scope" title={tx('على أي منتجات', 'Which products')} />
        <div className="space-y-4 px-5 pb-5">
          <Segmented label={tx('على أي منتجات', 'Which products')} value={s.scope} onChange={(v) => d.set({ scope: v })} options={[{ value: 'all', label: tx('كل المنتجات', 'All products') }, { value: 'products', label: tx('منتجات محددة', 'Chosen products') }]} />
          {s.scope === 'products' && <ProductPicker label={tx('المنتجات', 'Products')} value={s.productIds} onChange={(v) => d.set({ productIds: v })} error={errs.includes('products') ? errText.products : null} />}
        </div>
      </Card>
      <Card aria-labelledby="vl-more">
        <CardHeader id="vl-more" title={tx('مع الكوبونات والعرض', 'With coupons, and display')} />
        <div className="space-y-3 px-5 pb-5">
          <div className="space-y-2">
            <p className="text-[13px] font-semibold text-fg">{tx('إذا استخدم العميل كوبونًا', 'When the shopper uses a coupon')}</p>
            <Segmented label={tx('إذا استخدم العميل كوبونًا', 'When the shopper uses a coupon')} value={s.combine} onChange={(v) => d.set({ combine: v })} options={[{ value: 'best', label: tx('الأكبر فقط', 'The larger only') }, { value: 'both', label: tx('الاثنان معًا', 'Both together') }]} />
            <p className="text-xs text-muted">{s.combine === 'best' ? tx('يحصل العميل على الخصم الأكبر منهما. كوبون الشحن المجاني يبقى دائمًا.', 'The shopper gets whichever is larger. A free-delivery coupon always stays.') : tx('يُجمع الخصمان، ولا يتجاوزان قيمة المنتجات.', 'Both add up, never beyond the goods value.')}</p>
          </div>
          <ToggleRow label={tx('جدول «كلما زادت الكمية قلّ السعر» في صفحة المنتج', '“More for less” table on product pages')} checked={s.table} onChange={(v) => d.set({ table: v })} />
        </div>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('صفحة المنتج', 'Product page')} note={tx('الأسعار من منتج حقيقي في متجرك.', 'Prices from a real product in your store.')}>
      {sample && s.table && !errs.length ? <><p className="mb-2 text-sm font-semibold">{sample.name[lang]}</p><VolumeTable s={s} unit={sample.price} qty={1} preview /></> : <p className="py-10 text-center text-sm text-muted">{errs.length ? tx('أصلح الإعدادات لعرض المعاينة', 'Fix the settings to preview') : tx('الجدول مخفي؛ الخصم يُطبّق في الحقيبة فقط', 'Table hidden; the discount still applies in the bag')}</p>}
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
