import { defineMeta } from '../contract';

export default defineMeta({
  id: 'oud',
  name: { ar: 'عود', en: 'Oud' },
  tagline: { ar: 'العطر على مسرح من ليل وذهب', en: 'Fragrance on a stage of night and gold' },
  sectors: ['beauty', 'gifts', 'jewelry'],
  features: [
    { ar: 'واجهة رئيسية كالمسرح: منتج واحد تحت ضوء ذهبي داخل قوس', en: 'A stage-like hero: one product under a golden light inside an arch' },
    { ar: 'هرم النفحات (المقدمة والقلب والقاعدة) يظهر فقط حين تكتبها في حقول المنتج أو وصفه', en: 'A scent pyramid (top, heart, base) shown only when you write the notes in the product’s fields or description' },
    { ar: 'قسم «أطقم وهدايا» يعرض محتوى الطقم والتوفير الحقيقي مقارنة بشراء القطع منفصلة', en: 'A «Sets & gifts» section showing what each set holds and the real saving against buying the pieces apart' },
    { ar: 'بطاقات بإطار قوسي تُظهر التركيز والأحجام من بيانات المنتج', en: 'Arch-framed cards showing concentration and sizes from the product data' },
    { ar: 'رأس وتذييل داكنان بلمسة ذهبية حتى في الوضع الفاتح', en: 'A dark header and footer with a gold touch, even in light mode' },
    { ar: 'صفحة منتج بصورة على مسرح داكن تبقى ظاهرة أثناء القراءة', en: 'Product page with the photo on a dark stage that stays in view while you read' },
  ],
  tokens: {
    accent: '#93661a',
    light: { bg: '#f7f3ec', surface: '#fffcf6', surface2: '#efe8dc', border: '#e0d5c3', fg: '#1a1510', muted: '#5c5045', subtle: '#75695c' },
    dark: { bg: '#0e0b09', surface: '#17120e', surface2: '#211a14', border: '#3a2e22', fg: '#f4ece0', muted: '#c4b49e', subtle: '#9a8a75' },
    radius: { button: 2, card: 4, image: 4, input: 2 },
    shadow: 'none',
    fonts: { heading: 'el-messiri', body: 'tajawal' },
    type: { base: 16, ratio: 1.22, headingWeight: 500, headingTracking: 'normal' },
    density: 'airy',
    spacing: { section: 112 },
  },
  identity: { button: 'square', header: 'centered' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, lg: 3, xl: 3 }, filters: 'drawer' },
  product: {
    gallery: 'start', sticky: 'gallery', galleryWidth: 'wide',
    order: ['header', 'facts', 'options', 'stock', 'buy', 'details', 'delivery'],
    after: ['often', 'reviews', 'related', 'faq', 'ask', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'featured', 'theme:gifts', 'categories', 'offers', 'testimonials', 'banner', 'grid', 'richtext', 'video', 'newsletter'],
  sections: {
    gifts: {
      name: { ar: 'أطقم وهدايا', en: 'Sets & gifts' },
      description: { ar: 'الأطقم ومنتجات الهدايا مع محتوى كل طقم. اختر تصنيفًا أو مجموعة، أو اتركه لتُختار من الأطقم وتصنيف الهدايا.', en: 'Sets and gift products with what each set holds. Pick a category or collection, or leave it to use your bundles and gift category.' },
      fields: ['body', 'source', 'link'],
      defaults: { heading: { ar: 'أطقم وهدايا', en: 'Sets & gifts' } },
    },
  },
});
