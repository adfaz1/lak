// Free gift settings (`#/dashboard/apps/free/freegift`): the gift product and option, when it is earned (an amount or
// chosen products), the nudge. The gift is added as a 0-priced order line and its stock is held when the order is
// paid (storefront/bridge.ts). Results: gifts on real paid orders, the gift's sellable stock, nudge views (simulated).
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Card, CardHeader, InfoHint, Money, Segmented, useTx } from '../../../../ds/ui';
import { Alert, Field, Select } from '../../../../ds/kit';
import { levelsStore, ordersStore, productsStore } from '../../../merchant/stores';
import { traits } from '../../../merchant/catalog-extras';
import { sellable } from '../../../storefront/bridge';
import { GIFT_DEFAULTS, giftProblems, giftSkus, giftsGiven, type GiftError, type GiftSettings } from './freegift-model';
import { GiftView } from './freegift-store';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ProductPicker, ToggleRow } from './product-kit';
import { storeAppsLog } from './store-runtime';
import type { FreeAppId } from './registry';

export default function FreeGiftScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<GiftSettings>(id, GIFT_DEFAULTS, giftProblems);
  const s = d.draft;
  const errs = d.errs as GiftError[];
  const products = productsStore.use().filter((p) => p.status === 'active' && traits(p.type).warehouse);
  const levels = levelsStore.use();
  const log = storeAppsLog.use();
  const gp = products.find((p) => p.id === s.productId);
  const skus = gp ? giftSkus(gp) : [];
  const stock = s.sku ? sellable(levels, s.sku) : 0;
  const orders = ordersStore.use();
  const given = s.sku ? giftsGiven(orders, s.sku) : { orders: 0, pieces: 0 };
  const errText: Record<GiftError, string> = { gift: tx('اختر منتج الهدية وخياره', 'Choose the gift product and option'), min: tx('اكتب مبلغًا صحيحًا (ريال واحد على الأقل)', 'Enter a valid amount (at least SAR 1)'), trigger: tx('اختر منتجًا واحدًا على الأقل', 'Choose at least one product'), self: tx('اختر منتجًا غير منتج الهدية', 'Choose a product other than the gift') };

  const results = (
    <Results empty={!s.sku ? tx('اختر منتج الهدية لتظهر النتائج.', 'Choose the gift product to see results.') : undefined} items={[
      { label: tx('طلبات فيها الهدية', 'Orders with the gift'), value: given.orders, hint: tx('طلبات مدفوعة فيها سطر الهدية بسعر صفر', 'Paid orders with the 0-priced gift line') },
      { label: tx('قطع أُهديت', 'Pieces given'), value: given.pieces },
      { label: tx('المخزون المتاح للهدية', 'Gift stock available'), value: stock, hint: tx('عند نفاده يتوقف التطبيق عن إضافة الهدية ووعد العملاء بها', 'When it runs out the app stops adding or promising the gift') },
      { label: tx('ظهور التنبيه والهدية', 'Nudge and gift views'), value: log.shown.freegift ?? 0, sim: true },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="fg-gift">
        <CardHeader id="fg-gift" title={tx('الهدية', 'The gift')} hint={<InfoHint>{tx('منتج من مخزونك؛ يُضاف بسعر صفر ويُحجز مخزونه عند الدفع.', 'A product from your stock; added at no price, its stock is held at payment.')}</InfoHint>} />
        <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
          <Field label={tx('المنتج', 'Product')} error={errs.includes('gift') && !s.productId && d.dirty ? errText.gift : null}>{(p) => (
            <Select {...p} value={s.productId} onChange={(e) => { const np = products.find((x) => x.id === e.target.value); d.set({ productId: e.target.value, sku: np ? giftSkus(np)[0]?.sku ?? '' : '' }); }}>
              <option value="">{tx('اختر منتجًا', 'Choose a product')}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name[lang]}</option>)}
            </Select>
          )}</Field>
          {skus.length > 1 && (
            <Field label={tx('الخيار', 'Option')}>{(p) => (
              <Select {...p} value={s.sku} onChange={(e) => d.set({ sku: e.target.value })}>
                {skus.map((x) => <option key={x.sku} value={x.sku}>{x.label[lang]} · {sellable(levels, x.sku)} {tx('متاح', 'available')}</option>)}
              </Select>
            )}</Field>
          )}
          {gp && stock <= 0 && <div className="sm:col-span-2"><Alert tone="warn" title={tx('لا مخزون متاح لهذا الخيار', 'No stock available for this option')}>{tx('لن تُضاف الهدية ولن يظهر التنبيه حتى يتوفر مخزون.', 'The gift won’t be added or promised until stock is available.')} <a className="font-semibold underline" href={link('/dashboard/inventory')}>{tx('المخزون', 'Inventory')}</a></Alert></div>}
        </div>
      </Card>
      <Card aria-labelledby="fg-when">
        <CardHeader id="fg-when" title={tx('متى تُضاف', 'When it is added')} />
        <div className="space-y-4 px-5 pb-5">
          <Segmented label={tx('متى تُضاف', 'When it is added')} value={s.trigger} onChange={(v) => d.set({ trigger: v })} options={[{ value: 'amount', label: tx('عند تجاوز مبلغ', 'Above an amount') }, { value: 'product', label: tx('مع منتجات محددة', 'With chosen products') }]} />
          {s.trigger === 'amount'
            ? <Field label={tx('قيمة المنتجات بعد الخصم من (ر.س)', 'Goods after discount from (SAR)')} error={errs.includes('min') ? errText.min : null} className="sm:max-w-xs">{(p) => <NumInput {...p} value={Number.isFinite(s.minGoods) ? s.minGoods / 100 : Number.NaN} onChange={(n) => d.set({ minGoods: Number.isFinite(n) ? n * 100 : Number.NaN })} />}</Field>
            : <ProductPicker label={tx('المنتجات التي تجلب الهدية', 'Products that bring the gift')} value={s.triggerIds} onChange={(v) => d.set({ triggerIds: v })} error={errs.includes('trigger') ? errText.trigger : errs.includes('self') ? errText.self : null} />}
          <ToggleRow label={tx('تنبيه «باقي X وتحصل على هدية»', '“X more for a gift” nudge')} hint={tx('في الحقيبة وصفحة المنتج، عند الشرط بالمبلغ', 'In the bag and on product pages, for the amount rule')} checked={s.nudge} onChange={(v) => d.set({ nudge: v })} />
        </div>
      </Card>
    </>
  );

  const name = gp ? gp.name[lang] : tx('منتج الهدية', 'the gift product');
  const preview = (
    <PreviewFrame page={tx('الحقيبة', 'Bag')} note={tx('سطر الهدية يظهر بسعر صفر في الحقيبة وإتمام الطلب والطلب نفسه.', 'The gift line shows at zero in the bag, checkout and the order itself.')}>
      <div className="space-y-3">
        {s.trigger === 'amount' && s.nudge && Number.isFinite(s.minGoods) && <GiftView name={name} state={{ kind: 'progress', left: Math.round(s.minGoods / 3) }} />}
        <GiftView name={name} state={{ kind: 'earned' }} />
        <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm"><span>{name} · {tx('هدية مجانية', 'Free gift')}</span><Money v={0} /></div>
      </div>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
