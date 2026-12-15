import { defineMeta } from '../contract';

export default defineMeta({
  id: 'nashat',
  name: { ar: 'نشاط', en: 'Nashat' },
  tagline: { ar: 'طاقة داكنة لمتاجر الرياضة والهواء الطلق', en: 'Dark, high-energy look for sports and outdoor stores' },
  sectors: ['sports', 'fashion', 'general'],
  features: [
    { ar: 'واجهة حركة بعرض الصفحة: فيديو إن وضعت رابط ملف فيديو في زر الواجهة، وصورة غير ذلك، ويتوقف الفيديو لمن يفضّل تقليل الحركة', en: 'Full-width action hero: a video when the hero link is a video file, a picture otherwise, and no autoplay for shoppers who reduce motion' },
    { ar: 'تسوّق حسب النشاط: بلاطات كبيرة من تصنيفاتك الحقيقية مع عدد منتجات كل تصنيف', en: 'Shop by activity: large tiles from your real categories with each one’s product count' },
    { ar: 'دليل المقاس حسب النشاط: جداول مقاساتك مجمّعة لكل تصنيف مع نصك أنت', en: 'Size-by-activity guide: your own size charts grouped by category, with your own text' },
    { ar: 'بطاقات تعرض المقاسات المتوفرة والنافدة مباشرة تحت الصورة', en: 'Cards that show which sizes are in stock and which are sold out, right under the picture' },
    { ar: 'رأس وتذييل داكنان دائمًا وشريط تصنيفات سريع على الجوال', en: 'An always-dark header and footer with a quick category strip on phones' },
    { ar: 'صفحة منتج بصورة عريضة والمخزون والخيارات قبل الوصف', en: 'Product page with a wide picture and stock and options before the description' },
  ],
  tokens: {
    accent: '#c2410c',
    light: { bg: '#f1f2f4', surface: '#ffffff', surface2: '#e6e8ec', border: '#d3d7de', fg: '#0d1015', muted: '#4a515d', subtle: '#6b7380' },
    dark: { bg: '#090b0f', surface: '#12151b', surface2: '#1a1e26', border: '#2b313c', fg: '#f2f4f7', muted: '#aeb5c2', subtle: '#868e9c' },
    radius: { button: 4, card: 6, image: 4, input: 4 },
    shadow: 'none',
    fonts: { heading: 'changa', body: 'rubik' },
    type: { base: 15, ratio: 1.24, headingWeight: 800, headingTracking: 'tight', headingCase: 'upper' },
    density: 'compact',
    spacing: { section: 56 },
  },
  identity: { font: 'system', button: 'square', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'top' },
  product: { gallery: 'start', sticky: 'info', galleryWidth: 'wide', order: ['header', 'stock', 'options', 'buy', 'facts', 'delivery', 'details'] },
  homeOrder: ['announcement', 'hero', 'categories', 'featured', 'theme:sizing', 'offers', 'grid', 'banner', 'video', 'testimonials', 'richtext', 'newsletter'],
  sections: {
    sizing: {
      name: { ar: 'المقاس حسب النشاط', en: 'Size by activity' },
      description: { ar: 'جداول مقاساتك مجمّعة حسب التصنيف، ونص تكتبه أنت لكل نشاط', en: 'Your size charts grouped by category, plus a text you write per activity' },
      fields: ['body', 'link'],
      defaults: { heading: { ar: 'اختر مقاسك حسب النشاط', en: 'Find your size by activity' } },
    },
  },
});
