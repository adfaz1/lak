import { defineMeta } from '../contract';

export default defineMeta({
  id: 'marah',
  name: { ar: 'مرح', en: 'Marah' },
  tagline: { ar: 'ألوان مرحة وأزرار كبيرة لمتاجر الأطفال والألعاب', en: 'Playful colour and big buttons for kids and toy stores' },
  sectors: ['kids', 'gifts', 'books', 'general'],
  features: [
    { ar: 'بطاقات بنوافذ ملوّنة مستديرة تتبدّل ألوانها وزر «+» كبير للإضافة', en: 'Cards with rounded colour windows that take turns in four tones and a big «+» add button' },
    { ar: 'التصنيفات كمكعّبات ألعاب ملوّنة بصورة من منتجاتك وعددها الحقيقي', en: 'Categories as coloured toy blocks with a picture from your products and their real count' },
    { ar: 'قسم «تسوّق حسب العمر» يظهر من حقل العمر الذي تكتبه لمنتجاتك', en: 'A «Shop by age» section built from the age field you fill in on your products' },
    { ar: 'شارة العمر وتنبيه السلامة على البطاقة فقط حين تكتبهما في المنتج', en: 'Age and safety badges on cards only when you write them on the product' },
    { ar: 'واجهة رئيسية بشكل فقاعة حول صورة منتجك وحواف متموّجة', en: 'A bubble-shaped hero around your product photo, with wavy edges' },
    { ar: 'أزرار إضافة دائرية كبيرة ومربعات تصنيف وعمر سهلة اللمس، وخط عناوين عريض ودود', en: 'Big round add buttons, easy-to-tap category and age tiles, and a bold, friendly heading face' },
  ],
  tokens: {
    accent: '#2557c7',
    light: { bg: '#fffaf1', surface: '#ffffff', surface2: '#fff0d6', border: '#f1e0c0', fg: '#1d1940', muted: '#554f72', subtle: '#635e80' },
    dark: { bg: '#141229', surface: '#1d1a37', surface2: '#272347', border: '#39345f', fg: '#f7f4ff', muted: '#c6c1de', subtle: '#9a95b9' },
    radius: { button: 'pill', card: 28, image: 22, input: 999 },
    shadow: 'crisp',
    fonts: { heading: 'lalezar', body: 'rubik' },
    type: { base: 16, ratio: 1.24, headingWeight: 400, headingTracking: 'normal' },
    density: 'comfortable',
    spacing: { section: 72 },
  },
  identity: { font: 'plex', button: 'pill', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'top' },
  product: { gallery: 'start', sticky: 'gallery', galleryWidth: 'balanced', order: ['header', 'facts', 'options', 'stock', 'buy', 'delivery', 'details'] },
  homeOrder: ['announcement', 'hero', 'categories', 'theme:ages', 'featured', 'offers', 'grid', 'banner', 'testimonials', 'newsletter', 'richtext', 'video'],
  sections: {
    ages: {
      name: { ar: 'تسوّق حسب العمر', en: 'Shop by age' },
      description: { ar: 'مربعات أعمار من حقل «العمر» في منتجاتك؛ لا تظهر حتى تكتب العمر لمنتج واحد على الأقل', en: 'Age tiles from the «Age» field on your products; hidden until at least one product has an age' },
      fields: ['body'],
      defaults: { heading: { ar: 'تسوّق حسب العمر', en: 'Shop by age' } },
    },
  },
});
