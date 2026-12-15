import { defineMeta } from '../contract';

export default defineMeta({
  id: 'jawhara',
  name: { ar: 'جوهرة', en: 'Jawhara' },
  tagline: { ar: 'القطعة أولًا، عن قرب', en: 'The piece first, up close' },
  sectors: ['jewelry', 'gifts'],
  features: [
    { ar: 'إطارات مقوّسة كواجهة العرض لصورة الغلاف ولأقسام الفئات', en: 'Arched showcase frames for the cover picture and the categories' },
    { ar: 'بطاقات كالواجهة الزجاجية: القطعة كاملة على خلفية هادئة والاسم بخط رفيع', en: 'Showcase cards: the whole piece on a quiet ground, the name in a fine display face' },
    { ar: 'صورة منتج كبيرة مع زر تكبير بملء الشاشة، يفسح المكان لتطبيق «تكبير الصور» حين يعمل', en: 'A large product picture with a full-screen enlarge button that steps aside for the «Image zoom» app when it is on' },
    { ar: 'بطاقة «تفاصيل القطعة»: العيار والوزن وسعر الغرام من تطبيق أسعار الذهب، والمعدن والحجر من حقول منتجك', en: 'A «piece details» card: karat, weight and gram price from the gold price app, metal and stone from your product fields' },
    { ar: 'قسم «دليل المقاسات» يعرض نصك أنت خطوةً خطوة', en: 'A «size guide» section that sets out your own text step by step' },
    { ar: 'ألوان لؤلؤية في الوضع الفاتح وخلفية مخملية داكنة في الوضع الليلي', en: 'Pearl tones in light mode, a velvet-dark ground in dark mode' },
  ],
  tokens: {
    accent: '#7a5b1c',
    light: { bg: '#f7f6f3', surface: '#ffffff', surface2: '#f0ede7', border: '#e2ddd3', fg: '#191714', muted: '#5d574d', subtle: '#6f685c' },
    dark: { bg: '#0f0e0d', surface: '#171614', surface2: '#1f1d1a', border: '#34302a', fg: '#f3efe8', muted: '#bdb5a8', subtle: '#948b7e' },
    radius: { button: 2, card: 2, image: 2, input: 2 },
    shadow: 'none',
    fonts: { heading: 'el-messiri', body: 'tajawal' },
    type: { base: 16, ratio: 1.22, headingWeight: 400, headingTracking: 'normal' },
    density: 'airy',
    spacing: { section: 112 },
  },
  identity: { font: 'plex', button: 'square', header: 'centered' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'top' },
  product: {
    gallery: 'start', sticky: 'gallery', galleryWidth: 'wide',
    order: ['header', 'facts', 'options', 'stock', 'buy', 'details', 'delivery'],
    after: ['reviews', 'related', 'often', 'faq', 'ask', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'featured', 'categories', 'theme:sizes', 'banner', 'grid', 'testimonials', 'offers', 'richtext', 'video', 'newsletter'],
  sections: {
    sizes: {
      name: { ar: 'دليل المقاسات', en: 'Size guide' },
      description: { ar: 'نصك لقياس الخاتم أو السوار، كل سطر خطوة مرقّمة', en: 'Your own text for measuring a ring or bracelet, each line a numbered step' },
      fields: ['body', 'link'],
      defaults: { heading: { ar: 'دليل المقاسات', en: 'Size guide' } },
    },
  },
});
