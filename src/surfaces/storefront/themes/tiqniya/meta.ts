import { defineMeta } from '../contract';

export default defineMeta({
  id: 'tiqniya',
  name: { ar: 'تقنية', en: 'Tiqniya' },
  tagline: { ar: 'متجر أجهزة يعرض المواصفات قبل الصورة', en: 'A devices store that leads with the specs' },
  sectors: ['electronics', 'digital', 'general'],
  features: [
    { ar: 'شريط علوي داكن بأسلوب لوحة التحكم مع بحث عريض', en: 'A dark console-style top bar with a wide search' },
    { ar: 'بطاقات تعرض العلامة التجارية وأهم المواصفات وحالة التوفر', en: 'Cards that show the brand, key specs and availability' },
    { ar: 'جدول مواصفات كامل في صفحة المنتج من حقول منتجك', en: 'A full spec table on the product page from your product fields' },
    { ar: 'مقارنة سريعة حتى 4 منتجات من شريط أعلى الصفحة (أو تطبيق «المقارنة» إن كان مفعّلًا)', en: 'Quick compare of up to 4 products from a bar under the header (or the «Compare» app when it is on)' },
    { ar: 'الفلاتر في عمود جانبي على الكمبيوتر وفي لوحة منبثقة على الجوال', en: 'Filters in a side column on desktop and in a sheet on phones' },
    { ar: 'قسم «تسوّق حسب العلامة» من علاماتك التجارية الحقيقية', en: 'A «Shop by brand» section from your real brands' },
  ],
  tokens: {
    accent: '#0b63ce',
    light: { bg: '#f2f4f8', surface: '#ffffff', surface2: '#e9edf3', border: '#d5dce7', fg: '#0c1220', muted: '#475467', subtle: '#5d6879' },
    dark: { bg: '#070b14', surface: '#0e1524', surface2: '#152036', border: '#25324d', fg: '#e8eef8', muted: '#a6b3c9', subtle: '#7c8aa4' },
    radius: { button: 8, card: 12, image: 8, input: 8 },
    shadow: 'crisp',
    fonts: { heading: 'readex', body: 'plex' },
    type: { base: 15, ratio: 1.2, headingWeight: 700, headingTracking: 'tight' },
    density: 'comfortable',
    spacing: { section: 64 },
  },
  identity: { font: 'plex', button: 'square', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'sidebar-start' },
  product: { gallery: 'start', sticky: 'gallery', galleryWidth: 'balanced', order: ['header', 'options', 'stock', 'buy', 'delivery', 'facts', 'details'], after: ['often', 'related', 'reviews', 'faq', 'ask', 'recent'] },
  homeOrder: ['announcement', 'hero', 'featured', 'theme:brands', 'categories', 'offers', 'grid', 'banner', 'testimonials', 'video', 'richtext', 'newsletter'],
  sections: {
    brands: {
      name: { ar: 'تسوّق حسب العلامة', en: 'Shop by brand' },
      description: { ar: 'بلاطات علاماتك التجارية مع عدد منتجات كل علامة؛ لا يظهر بلا علامات', en: 'Tiles of your brands with each one’s product count; hidden when you have no brands' },
      fields: [],
      defaults: { heading: { ar: 'تسوّق حسب العلامة', en: 'Shop by brand' } },
    },
  },
});
