import { defineMeta } from '../contract';

export default defineMeta({
  id: 'shahin',
  name: { ar: 'شاحن', en: 'Shahin' },
  tagline: { ar: 'إكسسوارات الجوال والأجهزة الصغيرة بشراء سريع', en: 'Phone accessories and gadgets, bought fast' },
  sectors: ['electronics', 'gifts', 'general'],
  features: [
    { ar: 'بطاقات أفقية مدمجة بزر «أضف» مباشر تحت الصورة', en: 'Compact horizontal tiles with a direct «Add» button under the photo' },
    { ar: 'منتقي «لجهاز…» من خيارات منتجاتك وحقل التوافق، يصفّي القوائم ويعلّم ما يناسب', en: 'A «For device…» picker built from your product options and compatibility field; it filters listings and marks what fits' },
    { ar: 'قسم «جهّز طقمك»: اختر عدة منتجات وأضفها للسلة بضغطة مع مجموعها الحقيقي', en: '«Build your kit»: pick several products and add them in one tap, with their real total' },
    { ar: 'جهازك المختار يظهر في الرأس ويمكن مسحه في أي وقت', en: 'Your chosen device shows in the header and can be cleared any time' },
    { ar: 'حتى أربعة منتجات في الصف وعمود واحد مريح على الجوال', en: 'Up to four tiles per row, one easy column on phones' },
  ],
  tokens: {
    accent: '#c2410c',
    light: { bg: '#f7f7f4', surface: '#ffffff', surface2: '#efefea', border: '#deded6', fg: '#141412', muted: '#53534d', subtle: '#77776f' },
    dark: { bg: '#111110', surface: '#1b1b19', surface2: '#252522', border: '#363632', fg: '#f3f3ef', muted: '#b6b6ad', subtle: '#8a8a82' },
    radius: { button: 10, card: 14, image: 10, input: 10 },
    shadow: 'crisp',
    fonts: { heading: 'changa', body: 'tajawal' },
    type: { base: 15, ratio: 1.18, headingWeight: 700, headingTracking: 'normal' },
    density: 'compact',
    spacing: { section: 48 },
  },
  identity: { font: 'system', button: 'soft', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 1, sm: 2, lg: 3, xl: 4 }, filters: 'top' },
  product: { gallery: 'start', sticky: 'info', galleryWidth: 'narrow', order: ['header', 'options', 'buy', 'stock', 'delivery', 'facts', 'details'], after: ['often', 'related', 'reviews', 'faq', 'ask', 'recent'] },
  homeOrder: ['announcement', 'hero', 'theme:compat', 'featured', 'theme:bundle', 'offers', 'categories', 'grid', 'banner', 'testimonials', 'video', 'richtext', 'newsletter'],
  sections: {
    compat: {
      name: { ar: 'لجهاز…', en: 'For device…' },
      description: { ar: 'أزرار الأجهزة من خيارات منتجاتك وحقل التوافق، وتحتها ما يناسب الجهاز المختار؛ لا يظهر بلا بيانات توافق', en: 'Device buttons from your product options and compatibility field, with what fits the chosen one; hidden without compatibility data' },
      fields: [],
      defaults: { heading: { ar: 'تسوّق حسب جهازك', en: 'Shop by your device' } },
    },
    bundle: {
      name: { ar: 'جهّز طقمك', en: 'Build your kit' },
      description: { ar: 'اختيار عدة منتجات من فئة أو مجموعة وإضافتها للسلة معًا بمجموعها الفعلي', en: 'Pick several products from a category or collection and add them together at their real total' },
      fields: ['source'],
      defaults: { heading: { ar: 'جهّز طقمك', en: 'Build your kit' } },
    },
  },
});
