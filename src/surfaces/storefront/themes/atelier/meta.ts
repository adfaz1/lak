import { defineMeta } from '../contract';

export default defineMeta({
  id: 'atelier',
  name: { ar: 'أتيليه', en: 'Atelier' },
  tagline: { ar: 'عبايات وأزياء محتشمة بروح كتالوج الموسم', en: 'Abayas and modest fashion, shown like a season lookbook' },
  sectors: ['fashion', 'jewelry'],
  features: [
    { ar: 'واجهة رئيسية بثلاث لوحات صور من منتجاتك بعرض الشاشة', en: 'A full-bleed homepage cover of three panels from your own product photos' },
    { ar: 'لمرور الماوس أو زر «عن قرب» نظرة ثانية مقرّبة على تفاصيل القطعة', en: 'Hover, or tap «Close-up», for a second, closer look at the piece' },
    { ar: 'نقاط الألوان المتوفرة تحت كل منتج', en: 'The available colours as dots under every product' },
    { ar: 'جدول المقاسات ظاهر بجانب اختيار المقاس، ويظلّل مقاسك المختار', en: 'The size chart shown right by the size picker, highlighting the size you chose' },
    { ar: 'قسم «أكمل الإطلالة»: صورة كبيرة وقطع حقيقية من فئات أخرى في متجرك', en: '«Complete the look» section: a large picture and real pieces from your other categories' },
    { ar: '«أكمل الإطلالة» في صفحة المنتج من منتجاتك المرتبطة', en: '«Complete the look» on the product page from your related products' },
    { ar: 'المنتجات المختارة في شريط كتالوج يُمرَّر، والفئات كفهرس بأسمائها', en: 'Featured products in a scrolling lookbook rail, and categories as a named index' },
    { ar: 'زوايا حادة وخط مركزي للعناوين ومسافات واسعة', en: 'Square corners, a Markazi heading face and generous spacing' },
  ],
  tokens: {
    accent: '#6d4c3d',
    light: { bg: '#f7f4ef', surface: '#fffdf9', surface2: '#efe9e1', border: '#e2d9cd', fg: '#1c1713', muted: '#5b5047', subtle: '#73685d' },
    dark: { bg: '#14110f', surface: '#1b1714', surface2: '#241f1b', border: '#3a322b', fg: '#f3ede6', muted: '#c2b6a9', subtle: '#968a7d' },
    radius: { button: 0, card: 0, image: 0, input: 0 },
    shadow: 'none',
    fonts: { heading: 'markazi', body: 'tajawal' },
    type: { base: 16, ratio: 1.24, headingWeight: 600, headingTracking: 'normal' },
    density: 'airy',
    spacing: { section: 96 },
  },
  identity: { font: 'naskh', button: 'square', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 3 }, filters: 'drawer' },
  product: {
    gallery: 'start', sticky: 'gallery', galleryWidth: 'wide',
    order: ['header', 'options', 'stock', 'buy', 'facts', 'delivery', 'details'],
    after: ['related', 'often', 'reviews', 'faq', 'ask', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'theme:look', 'featured', 'categories', 'grid', 'banner', 'richtext', 'testimonials', 'offers', 'video', 'newsletter'],
  sections: {
    look: {
      name: { ar: 'أكمل الإطلالة', en: 'Complete the look' },
      description: { ar: 'صورة كبيرة بجانب قطع من فئات أخرى تكمل الإطلالة', en: 'A large picture beside pieces from other categories that complete it' },
      fields: ['image', 'source', 'body', 'link'],
      defaults: { heading: { ar: 'أكمل الإطلالة', en: 'Complete the look' }, image: 'p:p1', link: '/c/all' },
    },
  },
});
