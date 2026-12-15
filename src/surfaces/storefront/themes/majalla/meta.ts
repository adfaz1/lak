import { defineMeta } from '../contract';

export default defineMeta({
  id: 'majalla',
  name: { ar: 'مجلّة', en: 'Majalla' },
  tagline: { ar: 'قصة العلامة قبل المنتج', en: 'The brand story before the product' },
  sectors: ['fashion', 'beauty', 'jewelry', 'books', 'gifts'],
  features: [
    { ar: 'غلاف رئيسي بصورة كاملة العرض وعنوان بخط نسخ', en: 'Full-width cover hero with a Naskh headline' },
    { ar: 'قسم «حكايتنا» بصورة واقتباس من نص متجرك', en: '«Our story» section with a picture and a quote from your own text' },
    { ar: 'شعار في الوسط والقائمة تحته', en: 'Centred logo with the menu beneath' },
    { ar: 'عرض المنتجات كأعمدة مجلة متفاوتة الارتفاع', en: 'Products in magazine-style columns of varying height' },
    { ar: 'صفحة منتج بصورة عريضة والتفاصيل قبل الخيارات', en: 'Product page with a wide picture and the details before the options' },
    { ar: 'تذييل مركزي بسيط', en: 'A simple centred footer' },
  ],
  tokens: {
    accent: '#8a2f45',
    light: { bg: '#faf6f1', surface: '#fffdfa', surface2: '#f3ece3', border: '#e5dacd', fg: '#1d1714', muted: '#5f544b', subtle: '#857a70' },
    radius: { button: 'pill', card: 0, image: 2, input: 999 },
    shadow: 'none',
    fonts: { heading: 'noto-naskh', body: 'plex' },
    type: { base: 16, ratio: 1.25, headingWeight: 600, headingTracking: 'normal' },
    density: 'airy',
    spacing: { section: 104 },
  },
  identity: { font: 'naskh', button: 'pill', header: 'centered' },
  listing: { layout: 'masonry', columns: { base: 2, md: 3 }, filters: 'top' },
  product: { gallery: 'end', sticky: 'info', galleryWidth: 'wide', order: ['header', 'details', 'facts', 'options', 'stock', 'buy', 'delivery'] },
  homeOrder: ['announcement', 'hero', 'theme:story', 'video', 'richtext', 'testimonials', 'featured', 'banner', 'grid', 'categories', 'offers', 'newsletter'],
  sections: {
    story: {
      name: { ar: 'حكايتنا', en: 'Our story' },
      description: { ar: 'صورة كبيرة بجانب اقتباس من قصة متجرك', en: 'A large picture beside a quote from your store’s story' },
      fields: ['body', 'image', 'link'],
      defaults: { heading: { ar: 'حكايتنا', en: 'Our story' }, image: 'p:p1', link: '/c/all' },
    },
  },
});
