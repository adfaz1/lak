import { defineMeta } from '../contract';

export default defineMeta({
  id: 'hamla',
  name: { ar: 'حملة', en: 'Hamla' },
  tagline: { ar: 'لمواسم التخفيضات: أكبر خصم حقيقي أولًا، وموعد انتهاء صادق', en: 'For sale seasons: the biggest real discount first, and an honest end date' },
  sectors: ['campaign', 'general', 'fashion', 'electronics', 'beauty'],
  features: [
    { ar: 'لوحة افتتاحية تعرض أعلى نسبة خصم فعلية في متجرك', en: 'An opening billboard with the highest real discount in your store' },
    { ar: 'شبكة عروض مرتبة حسب نسبة الخصم، مع أزرار شرائح الخصم', en: 'A deal grid sorted by discount percentage, with discount-band chips' },
    { ar: 'عدّاد تنازلي يظهر فقط حين تحدد تاريخ انتهاء الحملة', en: 'A countdown that appears only when you set the campaign’s end date' },
    { ar: '«ينتهي قريبًا» في آخر 48 ساعة قبل الموعد الحقيقي فقط', en: '«Ends soon» only in the real last 48 hours' },
    { ar: 'كود الخصم الفعّال في تذكرة بارزة مع زر نسخ', en: 'Your live coupon in a prominent ticket with a copy button' },
    { ar: 'بطاقات تعرض نسبة الخصم ومقدار التوفير وزر إضافة مباشر', en: 'Cards with the discount, the amount saved and a direct add button' },
    { ar: '«يُشترى معًا» أول ما يظهر بعد معلومات المنتج', en: '«Bought together» comes first under the product' },
  ],
  tokens: {
    accent: '#c0142f',
    light: { bg: '#f7f4ef', surface: '#ffffff', surface2: '#efe9e1', border: '#ddd4c8', fg: '#17120e', muted: '#5a5047', subtle: '#73685d' },
    dark: { bg: '#110c0b', surface: '#1a1413', surface2: '#241c1a', border: '#3a2f2c', fg: '#f7f0ea', muted: '#c4b6ac', subtle: '#968a82' },
    radius: { button: 10, card: 14, image: 10, input: 10 },
    shadow: 'crisp',
    fonts: { heading: 'lalezar', body: 'tajawal' },
    type: { base: 15, ratio: 1.24, headingWeight: 400, headingTracking: 'normal' },
    density: 'compact',
    spacing: { section: 64 },
  },
  identity: { font: 'system', button: 'soft', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, lg: 4, xl: 5 }, filters: 'top' },
  product: { gallery: 'start', sticky: 'gallery', galleryWidth: 'balanced', order: ['header', 'facts', 'options', 'stock', 'buy', 'delivery', 'details'], after: ['often', 'reviews', 'related', 'faq', 'ask', 'recent'] },
  homeOrder: ['announcement', 'hero', 'theme:season', 'theme:deals', 'offers', 'featured', 'categories', 'grid', 'banner', 'testimonials', 'richtext', 'video', 'newsletter'],
  sections: {
    season: {
      name: { ar: 'موعد الحملة', en: 'Campaign dates' },
      description: { ar: 'عدّاد حتى تاريخ الانتهاء الذي تحدده، مع كود الخصم الفعّال. بلا تاريخ لا يظهر عدّاد', en: 'A countdown to the end date you set, with the live coupon. No date, no countdown' },
      fields: ['body', 'link', 'start', 'end'],
      defaults: { heading: { ar: 'عروض الموسم', en: 'Season deals' } },
    },
    deals: {
      name: { ar: 'العروض حسب الخصم', en: 'Deals by discount' },
      description: { ar: 'كل المنتجات المخفّضة، الأكبر خصمًا أولًا، مع شرائح الخصم', en: 'Every discounted product, biggest discount first, with discount bands' },
      fields: ['source'],
      defaults: { heading: { ar: 'الأكبر خصمًا أولًا', en: 'Biggest discounts first' } },
    },
  },
});
