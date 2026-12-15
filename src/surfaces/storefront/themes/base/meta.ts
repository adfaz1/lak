import { defineMeta } from '../contract';

/** Today's storefront, unchanged: every slot falls back to the built-in components. */
export default defineMeta({
  id: 'base',
  name: { ar: 'لك الأساسي', en: 'LAK Base' },
  tagline: { ar: 'التصميم الحالي لمتجرك، متوازن لكل القطاعات', en: 'Your store’s current design, balanced for every sector' },
  sectors: ['general', 'fashion', 'beauty', 'gifts'],
  features: [
    { ar: 'بانر رئيسي بصورة كبيرة ونص', en: 'Large picture hero with text' },
    { ar: 'شبكة منتجات بعمودين على الجوال وأربعة على الكمبيوتر', en: 'Product grid: two columns on phones, four on desktop' },
    { ar: 'فلاتر في عمود جانبي وقائمة جانبية على الجوال', en: 'Filters in a side column, a drawer on phones' },
    { ar: 'صفحة منتج بالصور بجانب التفاصيل', en: 'Product page with photos beside the details' },
  ],
  tokens: { accent: '#84603d' },
  identity: { font: 'plex', button: 'soft', header: 'classic' },
  homeOrder: ['announcement', 'hero', 'featured', 'categories', 'offers', 'video', 'grid', 'banner', 'testimonials', 'richtext', 'newsletter'],
});
