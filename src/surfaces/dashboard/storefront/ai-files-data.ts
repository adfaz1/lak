// The real store data behind llms.txt and robots.txt, read the same way by the SEO screen and by the storefront
// routes that serve the files (`#/store/llms.txt`, `#/store/robots.txt`), so the preview and the editor never differ.
import { useMemo } from 'react';
import { catalogXStore, levelsStore, ordersStore, productsStore, settingsStore } from '../../merchant/stores';
import { categoriesOf, toStoreProducts } from '../../storefront/bridge';
import { normPolicy } from '../../merchant/workspace';
import { legalStore } from '../settings/stores';
import { llmsTxt, unitsSold } from './ai-files';
import { robotsTxt, storeBase, type ContentState } from './content';
import { contentStore } from './state';

const POLICY_NAME = { shipping: { ar: 'سياسة الشحن', en: 'Shipping policy' }, returns: { ar: 'سياسة الاسترجاع', en: 'Returns policy' }, privacy: { ar: 'سياسة الخصوصية', en: 'Privacy policy' }, terms: { ar: 'الشروط والأحكام', en: 'Terms and conditions' } } as const;

/** llms.txt as generated now from the store's data (ignores any merchant edit). */
export function useGeneratedLlms(): string {
  const products = productsStore.use();
  const levels = levelsStore.use();
  const x = catalogXStore.use();
  const orders = ordersStore.use();
  const settings = settingsStore.use();
  const content = contentStore.use();
  const legal = legalStore.use();
  return useMemo(() => {
    const store = toStoreProducts(products, levels, x);
    const sold = unitsSold(orders, products);
    const lang = settings.storeLangs.ar ? 'ar' : 'en';
    const policies = [
      ...settings.policies.map((p) => ({ id: p.id, name: POLICY_NAME[p.id], live: !!normPolicy(p).live })),
      { id: 'complaints', name: { ar: 'الشكاوى والاقتراحات', en: 'Complaints and suggestions' }, live: legal.complaints.on },
      { id: 'licences', name: { ar: 'الرخص والسجل التجاري', en: 'Licences and registration' }, live: legal.licences.on },
    ];
    return llmsTxt({
      name: settings.store.name, base: storeBase(settings.domain), lang,
      summary: content.seo.desc[lang] || content.seo.desc.ar || content.seo.desc.en,
      pages: content.pages, categories: categoriesOf(store).map((c) => ({ id: c.id, name: c.name })), policies,
      products: products.filter((p) => store.some((s) => s.id === p.id)).map((p) => ({ slug: p.seo.slug || p.id, name: p.name, price: p.price, sold: sold[p.id] ?? 0 })),
      contact: { email: settings.store.email, phone: settings.store.phone },
    });
  }, [products, levels, x, orders, settings, content.pages, content.seo, legal]);
}

/** The llms.txt the store serves: the merchant's edit when there is one, else the generated file. */
export const servedLlms = (content: Pick<ContentState, 'llms'>, generated: string) => content.llms ?? generated;
/** The robots.txt the store serves: indexing off always blocks everything; otherwise the merchant's edit or the default. */
export const servedRobots = (content: Pick<ContentState, 'robots' | 'seo'>, base: string) => (content.seo.indexing ? content.robots ?? robotsTxt(base, true) : robotsTxt(base, false));
