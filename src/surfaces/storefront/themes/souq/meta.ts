import { defineMeta } from '../contract';

export default defineMeta({
  id: 'souq',
  name: { ar: 'سوق', en: 'Souq' },
  tagline: { ar: 'كثيف بالمنتجات، للتشكيلات الكبيرة', en: 'Product-dense, for large ranges' },
  sectors: ['general', 'electronics', 'home', 'kids', 'food'],
  features: [
    { ar: 'رأس بشريط بحث عريض وقائمة فئات تحته', en: 'Header with a wide search bar and a category row below it' },
    { ar: 'بطاقات مدمجة بنسبة الخصم وزر «أضف» مباشر', en: 'Compact cards with the discount percentage and a direct «Add» button' },
    { ar: 'حتى خمسة منتجات في الصف على الشاشات الكبيرة', en: 'Up to five products per row on large screens' },
    { ar: 'الفئات أولًا كشريط سريع ثم الأكثر مبيعًا', en: 'Categories first as a quick strip, then best sellers' },
    { ar: 'التقييم بالنجوم يظهر فقط حين توجد تقييمات حقيقية', en: 'Star ratings show only when real reviews exist' },
  ],
  tokens: {
    accent: '#1f5f4a',
    light: { bg: '#f4f5f3', surface: '#ffffff', surface2: '#eef0ec', border: '#dfe3dc', fg: '#161a17', muted: '#4f5a52', subtle: '#76807a' },
    dark: { bg: '#0f1311', surface: '#171c19', surface2: '#1f2622', border: '#2e3732', fg: '#eef2ee', muted: '#b3beb6', subtle: '#87928b' },
    radius: { button: 6, card: 8, image: 6, input: 6 },
    shadow: 'crisp',
    fonts: { heading: 'cairo', body: 'cairo' },
    type: { base: 15, ratio: 1.16, headingWeight: 700, headingTracking: 'normal' },
    density: 'compact',
    spacing: { section: 48 },
  },
  identity: { font: 'system', button: 'square', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, sm: 3, md: 3, lg: 4, xl: 5 }, filters: 'sidebar-start' },
  product: { gallery: 'start', sticky: 'gallery', galleryWidth: 'balanced', order: ['header', 'options', 'stock', 'buy', 'delivery', 'facts', 'details'] },
  homeOrder: ['announcement', 'categories', 'featured', 'offers', 'hero', 'grid', 'banner', 'testimonials', 'richtext', 'video', 'newsletter'],
});
