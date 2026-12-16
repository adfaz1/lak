import { defineMeta } from '../contract';

export default defineMeta({
  id: 'mirat',
  name: { ar: 'مرآة', en: 'Mirror' },
  tagline: { ar: 'مكياج تختارينه بالدرجة وتجرّبينه على وجهك', en: 'Make-up chosen by shade and tried on your own face' },
  apps: ['tryon'],
  sectors: ['beauty', 'health'],
  features: [
    { ar: 'واجهة «مرآة التسريحة» بأضوائها وزر «جرّبي على وجهك» ودرجات المنتج تحتها تفتح كاميرا الجوال أو الكمبيوتر، ويأتي معه تطبيق التجربة الافتراضية المجاني', en: 'A «vanity mirror» hero with its lights, a «Try it on» button and the product’s shades beneath that opens the phone or computer camera; the free Virtual try-on app comes with it' },
    { ar: 'شريط درجات كبير على كل بطاقة من ألوان الخيارات الحقيقية، يظهر اسم الدرجة عند المرور أو اللمس', en: 'A big shade strip on every card from the real option colours, naming the shade on hover or tap' },
    { ar: 'قسم «اختاري درجتك» يجمع كل درجات متجرك في عائلات (أحمر، نود، وردي، توتي…) محسوبة من لون كل درجة', en: 'A «Find your shade» section grouping every shade in your store into families (reds, nudes, pinks, berries…) worked out from each shade’s colour' },
    { ar: 'قسم «إطلالة كاملة» يجمع منتجات الشفاه والعيون والخدود بمجموعها الحقيقي وزر «أضيفي الإطلالة»', en: 'A «Complete look» section bundling lips, eyes and cheeks with their real total and an «Add the look» button' },
    { ar: 'زر التجربة بجانب اختيار الدرجة في صفحة المنتج، ويبدأ على الدرجة التي اخترتها', en: 'The try-on button sits next to the shade picker on the product page and starts on the shade you picked' },
    { ar: 'تنبيه صادق: الألوان على الشاشة تقريبية والكاميرا تعمل على جهاز العميلة فقط', en: 'Honest notes: colours on screen are approximate and the camera works only on the shopper’s device' },
  ],
  tokens: {
    accent: '#a3173f',
    light: { bg: '#f7f5f3', surface: '#ffffff', surface2: '#efebe8', border: '#e0d9d5', fg: '#1d1619', muted: '#5d5357', subtle: '#71666b' },
    dark: { bg: '#121013', surface: '#1b181c', surface2: '#252127', border: '#3a343c', fg: '#f6f0f2', muted: '#c5b9be', subtle: '#9d9297' },
    radius: { button: 12, card: 18, image: 14, input: 12 },
    shadow: 'crisp',
    fonts: { heading: 'noto-kufi', body: 'vazirmatn' },
    type: { base: 15, ratio: 1.24, headingWeight: 700, headingTracking: 'normal' },
    density: 'comfortable',
    spacing: { section: 96 },
  },
  identity: { button: 'soft', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'top' },
  product: {
    gallery: 'start', sticky: 'gallery', galleryWidth: 'balanced',
    order: ['header', 'options', 'stock', 'buy', 'facts', 'delivery', 'details'],
    after: ['often', 'reviews', 'related', 'faq', 'ask', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'theme:shades', 'featured', 'theme:look', 'categories', 'offers', 'testimonials', 'banner', 'grid', 'richtext', 'video', 'newsletter'],
  sections: {
    shades: {
      name: { ar: 'اختاري درجتك', en: 'Find your shade' },
      description: { ar: 'كل درجات منتجاتك مجمّعة في عائلات لونية تُحسب من لون كل درجة. اختر تصنيفًا أو مجموعة لحصرها، أو اتركه لكل المتجر.', en: 'Every shade of your products grouped into colour families worked out from each shade’s colour. Pick a category or collection to narrow it, or leave it for the whole store.' },
      fields: ['body', 'source'],
      defaults: { heading: { ar: 'اختاري درجتك', en: 'Find your shade' } },
    },
    look: {
      name: { ar: 'إطلالة كاملة', en: 'Complete look' },
      description: { ar: 'اختر مجموعة أو تصنيفًا بمنتجات الإطلالة (حتى 4) بالترتيب. إن تركته نختار منتجًا متوفرًا للشفاه وآخر للعيون وآخر للخدود.', en: 'Pick a collection or category with the look’s products (up to 4), in order. Left empty, we pick one in-stock product for lips, one for eyes and one for cheeks.' },
      fields: ['body', 'source', 'image'],
      defaults: { heading: { ar: 'إطلالة كاملة', en: 'The complete look' } },
    },
  },
});
