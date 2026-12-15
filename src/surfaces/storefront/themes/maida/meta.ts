import { defineMeta } from '../contract';

export default defineMeta({
  id: 'maida',
  name: { ar: 'مائدة', en: 'Maida' },
  tagline: { ar: 'للحلويات والتمور والمطابخ المنزلية', en: 'For sweets, dates and home kitchens' },
  sectors: ['food', 'gifts'],
  features: [
    { ar: 'المنتجات كقائمة طعام: الاسم والسعر على سطر واحد وزرّا − و+ للكمية ثم «أضف» مباشرة', en: 'Products as a menu: name and price on one line, − and + for the quantity, then «Add» right in the list' },
    { ar: 'صفحة «كل المنتجات» مقسّمة بعناوين التصنيفات مثل أبواب المنيو', en: '«All products» split under category headings, like the sections of a menu' },
    { ar: 'رابط «مواعيد التوصيل» ظاهر في الرأس يفتح سياسة الشحن', en: 'A «Delivery times» link in the header that opens your shipping policy' },
    { ar: 'موعد التوصيل التقديري وطرق الشحن أعلى صفحة المنتج، تحت الاسم والسعر مباشرة', en: 'The estimated delivery date and shipping methods at the top of the product page, right under the name and price' },
    { ar: 'قسم «بوكسات المناسبات» من تصنيف أو مجموعة تختارها، بإضافة سريعة', en: '«Occasion boxes» section from a category or collection you choose, with quick add' },
    { ar: 'قسم «التوصيل» بنصك أنت ورابط لسياسة الشحن', en: '«Delivery» section with your own words and a link to your shipping policy' },
    { ar: 'التصنيفات أزرار منيو بصورة صغيرة وعدد المنتجات الحقيقي', en: 'Categories as menu tabs with a small photo and the real product count' },
    { ar: 'واجهة رئيسية بأطباق دائرية من صور منتجاتك', en: 'A homepage cover with round plates made from your product photos' },
  ],
  tokens: {
    accent: '#3f6a2f',
    light: { bg: '#fcf7f0', surface: '#ffffff', surface2: '#f5ebdd', border: '#eadac5', fg: '#2a1a12', muted: '#664e40', subtle: '#7d6556' },
    dark: { bg: '#18110e', surface: '#211814', surface2: '#2c211c', border: '#45362e', fg: '#f8eee5', muted: '#ccb8a9', subtle: '#a5907f' },
    radius: { button: 'pill', card: 22, image: 18, input: 14 },
    shadow: 'soft',
    fonts: { heading: 'el-messiri', body: 'almarai' },
    type: { base: 15, ratio: 1.2, headingWeight: 700, headingTracking: 'normal' },
    density: 'comfortable',
    spacing: { section: 80 },
  },
  identity: { font: 'plex', button: 'pill', header: 'classic' },
  listing: { layout: 'list', columns: { base: 1, lg: 2 }, filters: 'drawer' },
  product: { gallery: 'start', sticky: 'info', galleryWidth: 'narrow', order: ['header', 'delivery', 'options', 'stock', 'buy', 'facts', 'details'] },
  homeOrder: ['announcement', 'hero', 'theme:boxes', 'featured', 'theme:delivery', 'categories', 'offers', 'grid', 'banner', 'testimonials', 'richtext', 'video', 'newsletter'],
  sections: {
    boxes: {
      name: { ar: 'بوكسات المناسبات', en: 'Occasion boxes' },
      description: { ar: 'منتجات تصنيف أو مجموعة تختارها (مثل بوكسات العيد أو الضيافة) كعلب هدايا بإضافة سريعة.', en: 'Products of a category or collection you choose (Eid boxes, hospitality trays…) as gift boxes with quick add.' },
      fields: ['source', 'body', 'link'],
      defaults: { heading: { ar: 'بوكسات المناسبات', en: 'Occasion boxes' } },
    },
    delivery: {
      name: { ar: 'التوصيل', en: 'Delivery' },
      description: { ar: 'اكتب مواعيد التوصيل ومناطقه كما هي عندك، ويظهر بجانبها رابط سياسة الشحن.', en: 'Write your delivery times and areas as they are; a link to your shipping policy shows beside them.' },
      fields: ['body', 'link'],
      defaults: { heading: { ar: 'مواعيد التوصيل', en: 'Delivery times' }, link: '/page/shipping' },
    },
  },
});
