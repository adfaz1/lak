import { defineMeta } from '../contract';

export default defineMeta({
  id: 'raqmi',
  name: { ar: 'رقمي', en: 'Raqmi' },
  tagline: { ar: 'للبطاقات والرموز والاشتراكات الرقمية', en: 'For digital cards, codes and subscriptions' },
  sectors: ['digital', 'gifts', 'electronics', 'general'],
  features: [
    { ar: 'شارة «فوري» على الرموز والملفات الرقمية فقط، لأنها تُرسل بالبريد بعد الدفع', en: 'An «Instant» badge only on codes and downloads, because they are emailed after payment' },
    { ar: 'بطاقات بشكل القسيمة تعرض القيم والأسعار من خيارات المنتج الحقيقية', en: 'Voucher-shaped cards that show values and prices from the product’s real options' },
    { ar: 'عدد الرموز المتبقية يظهر كما هو حين يقترب المخزون من النفاد', en: 'The actual number of codes left shows when a code pool runs low' },
    { ar: 'شرائح العلامة والمنطقة والمنصة من حقول منتجاتك', en: 'Brand, region and platform chips from your product fields' },
    { ar: 'قسم «تصلك بعد الدفع مباشرة» للمنتجات الرقمية وحدها، ويختفي إن لم توجد', en: 'A «Sent right after payment» row of digital products only, hidden when there are none' },
    { ar: 'صفحة منتج تنقلك بين قيم البطاقة نفسها (مثل 100 و250) وتشرح طريقة التسليم', en: 'Product page that moves between values of the same card (like 100 and 250) and explains delivery' },
    { ar: 'رأس عائم بشريط بحث بارز', en: 'A floating header with a prominent search bar' },
  ],
  tokens: {
    accent: '#4b3fd6',
    light: { bg: '#f2f4f9', surface: '#ffffff', surface2: '#e8ecf4', border: '#d5dbe7', fg: '#0e1322', muted: '#48526a', subtle: '#6c768e' },
    dark: { bg: '#090c15', surface: '#111624', surface2: '#192031', border: '#283149', fg: '#eef1f9', muted: '#aab3c8', subtle: '#7f89a0' },
    radius: { button: 12, card: 18, image: 12, input: 12 },
    shadow: 'soft',
    fonts: { heading: 'readex', body: 'readex' },
    type: { base: 15, ratio: 1.2, headingWeight: 600, headingTracking: 'tight' },
    density: 'comfortable',
    spacing: { section: 64 },
  },
  identity: { font: 'plex', button: 'soft', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'top' },
  product: {
    gallery: 'start', sticky: 'info', galleryWidth: 'narrow',
    order: ['header', 'options', 'buy', 'stock', 'facts', 'delivery', 'details'],
    after: ['faq', 'often', 'reviews', 'ask', 'related', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'theme:instant', 'categories', 'featured', 'offers', 'grid', 'banner', 'testimonials', 'richtext', 'video', 'newsletter'],
  sections: {
    instant: {
      name: { ar: 'تصلك بعد الدفع مباشرة', en: 'Sent right after payment' },
      description: { ar: 'صف للرموز والملفات الرقمية التي تُرسل بالبريد بعد الدفع؛ يختفي إن لم توجد', en: 'A row of codes and downloads emailed after payment; hidden when there are none' },
      fields: ['body', 'link'],
      defaults: { heading: { ar: 'تصلك بعد الدفع مباشرة', en: 'Sent right after payment' } },
    },
  },
});
