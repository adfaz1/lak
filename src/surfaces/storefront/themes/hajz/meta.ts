import { defineMeta } from '../contract';

export default defineMeta({
  id: 'hajz',
  name: { ar: 'حجز', en: 'Hajz' },
  tagline: { ar: 'للخدمات والمواعيد: صالونات ودروس واستشارات', en: 'For services and appointments: salons, classes, consultations' },
  sectors: ['services', 'beauty', 'health', 'sports'],
  features: [
    { ar: 'قائمة خدمات بالمدة والسعر مجمّعة حسب التصنيف', en: 'A service menu with length and price, grouped by category' },
    { ar: 'تقويم شهري في صفحة الحجز: الأيام المتاحة أولًا ثم الأوقات والأماكن المتبقية', en: 'A monthly calendar on booking pages: open days first, then times and places left' },
    { ar: 'أقرب المواعيد المتاحة في الواجهة، من مواعيدك الحقيقية', en: 'The nearest open times on the homepage, from your real slots' },
    { ar: 'المنتجات كسطور قائمة بخط منقّط حتى السعر', en: 'Products as menu lines with a dotted leader to the price' },
    { ar: 'مكان الخدمة (في المتجر، أونلاين، في موقعك) ومدتها على كل خدمة', en: 'Where the service happens (store, online, your place) and its length on every service' },
    { ar: 'تذييل يبرز أوقات خدمة العملاء وروابط الفروع إن وُجدت', en: 'A footer that features customer-care hours and branch links when you have them' },
  ],
  tokens: {
    accent: '#1d6863',
    light: { bg: '#f7f4ef', surface: '#fffdf9', surface2: '#efe9e0', border: '#e0d7ca', fg: '#1c1915', muted: '#5a5148', subtle: '#81776c' },
    dark: { bg: '#121110', surface: '#1b1917', surface2: '#25221f', border: '#38332d', fg: '#f3eee7', muted: '#bfb5a8', subtle: '#91877b' },
    radius: { button: 'pill', card: 22, image: 16, input: 14 },
    shadow: 'none',
    fonts: { heading: 'el-messiri', body: 'tajawal' },
    type: { base: 16, ratio: 1.22, headingWeight: 600, headingTracking: 'normal' },
    density: 'airy',
    spacing: { section: 88 },
  },
  identity: { font: 'plex', button: 'pill', header: 'classic' },
  listing: { layout: 'list', columns: { base: 1, lg: 2 }, filters: 'drawer' },
  product: {
    gallery: 'end', sticky: 'info', galleryWidth: 'narrow',
    order: ['header', 'facts', 'options', 'stock', 'buy', 'delivery', 'details'],
    after: ['faq', 'reviews', 'ask', 'related', 'often', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'theme:menu', 'featured', 'categories', 'testimonials', 'richtext', 'offers', 'grid', 'banner', 'video', 'newsletter'],
  sections: {
    menu: {
      name: { ar: 'قائمة الخدمات', en: 'Service menu' },
      description: { ar: 'خدماتك وحجوزاتك بالمدة والسعر وأقرب موعد، مجمّعة حسب التصنيف', en: 'Your services and bookings with length, price and next opening, grouped by category' },
      fields: ['body', 'link'],
      defaults: { heading: { ar: 'قائمة الخدمات', en: 'Service menu' } },
    },
  },
});
