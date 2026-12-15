import { defineMeta } from '../contract';

export default defineMeta({
  id: 'asas',
  name: { ar: 'أساس', en: 'Asas' },
  tagline: { ar: 'هادئ وسريع على الجوال', en: 'Quiet and fast on phones' },
  sectors: ['general', 'food', 'health', 'single-product', 'digital', 'services'],
  features: [
    { ar: 'رأس مختصر: القائمة والشعار والسلة فقط', en: 'A compact header: menu, logo and bag only' },
    { ar: 'بطاقات مستديرة بزر «+» يضيف للسلة مباشرة حين لا خيارات', en: 'Rounded cards with a «+» button that adds straight to the bag when there is nothing to choose' },
    { ar: 'الفلاتر في لوحة جانبية على كل الشاشات', en: 'Filters in a side panel on every screen' },
    { ar: 'بلا خطوط إضافية: أسرع تحميل', en: 'No extra fonts: the fastest load' },
    { ar: 'صفحة منتج تبقى فيها التفاصيل وزر الشراء ظاهرين', en: 'Product page where the details and the buy button stay in view' },
  ],
  tokens: {
    accent: '#2b4c7e',
    light: { bg: '#f6f7f9', surface: '#ffffff', surface2: '#eef1f5', border: '#dde2ea', fg: '#141a24', muted: '#4d5868', subtle: '#737e8e' },
    dark: { bg: '#0d1118', surface: '#151b25', surface2: '#1c2431', border: '#2a3444', fg: '#eef2f8', muted: '#b2bccb', subtle: '#8592a5' },
    radius: { button: 14, card: 20, image: 14, input: 14 },
    shadow: 'soft',
    fonts: { heading: 'plex', body: 'plex' },
    type: { base: 16, ratio: 1.18, headingWeight: 700, headingTracking: 'tight' },
    density: 'comfortable',
    spacing: { section: 64 },
  },
  identity: { font: 'plex', button: 'soft', header: 'minimal' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'drawer' },
  product: { gallery: 'start', sticky: 'info', galleryWidth: 'narrow' },
  homeOrder: ['announcement', 'hero', 'featured', 'grid', 'newsletter', 'categories', 'offers', 'banner', 'richtext', 'testimonials', 'video'],
});
