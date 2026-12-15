import { defineMeta } from '../contract';

export default defineMeta({
  id: 'afia',
  name: { ar: 'عافية', en: 'Afia' },
  tagline: { ar: 'هادئ وواضح للصيدليات ومتاجر الصحة والمكمّلات', en: 'Calm and clear for pharmacies, health and supplement stores' },
  sectors: ['health', 'beauty', 'kids', 'general'],
  features: [
    { ar: 'البحث أولًا: خانة بحث كاملة العرض في الرأس على كل الشاشات، مع اقتراحات «البحث الذكي» إن كان مفعّلًا', en: 'Search first: a full-width search box in the header on every screen, with «Smart search» suggestions when that app is on' },
    { ar: 'تسوّق حسب الحاجة: تصنيفاتك الحقيقية كبطاقات واضحة بأيقونة وعدد المنتجات', en: 'Shop by need: your real categories as clear tiles with an icon and the product count' },
    { ar: 'المنتجات كقائمة صفوف مقروءة: الصورة والعلامة والاسم والسعر وزر الإضافة في سطر واحد', en: 'Products as readable rows: picture, brand, name, price and add button on one line' },
    { ar: 'بطاقة «النشرة» في صفحة المنتج: طريقة الاستخدام والتحذيرات وطريقة الحفظ، تظهر فقط إن عبّأتها في حقول المنتج', en: 'A «Leaflet» panel on the product page: usage, warnings and storage, shown only when you fill those product fields' },
    { ar: 'ألوان سريرية هادئة بفاتح وداكن وتباين عالٍ للقراءة', en: 'Calm clinical colours in light and dark with high reading contrast' },
    { ar: 'لا عبارات صحية من القالب: كل النصوص من متجرك', en: 'No health claims from the theme: every word comes from your store' },
  ],
  tokens: {
    accent: '#0f766e',
    light: { bg: '#f4f7f7', surface: '#ffffff', surface2: '#e9f0f0', border: '#d4e0df', fg: '#0e1b1b', muted: '#455857', subtle: '#677a79' },
    dark: { bg: '#0a1313', surface: '#101c1c', surface2: '#172525', border: '#26393a', fg: '#ebf4f3', muted: '#a8bcbb', subtle: '#7f9493' },
    radius: { button: 10, card: 14, image: 10, input: 12 },
    shadow: 'crisp',
    fonts: { heading: 'readex', body: 'plex' },
    type: { base: 16, ratio: 1.17, headingWeight: 600, headingTracking: 'normal' },
    density: 'comfortable',
    spacing: { section: 56 },
  },
  identity: { font: 'plex', button: 'soft', header: 'classic' },
  listing: { layout: 'list', columns: { base: 1, lg: 2 }, filters: 'sidebar-start' },
  product: { gallery: 'start', sticky: 'gallery', galleryWidth: 'narrow', order: ['header', 'facts', 'stock', 'options', 'buy', 'details', 'delivery'], after: ['faq', 'reviews', 'ask', 'often', 'related', 'recent'] },
  homeOrder: ['announcement', 'hero', 'categories', 'featured', 'offers', 'grid', 'banner', 'testimonials', 'richtext', 'newsletter', 'video'],
});
