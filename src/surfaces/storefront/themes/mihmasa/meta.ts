import { defineMeta } from '../contract';

export default defineMeta({
  id: 'mihmasa',
  name: { ar: 'محمصة', en: 'Mihmasa' },
  tagline: { ar: 'للمحامص والقهوة المختصة', en: 'For roasteries and specialty coffee' },
  sectors: ['food', 'gifts'],
  features: [
    { ar: 'بطاقات كملصق كيس القهوة: الوزن أزرار تفتح المنتج بالخيار جاهزًا، والطحنات تحته', en: 'Cards like a coffee-bag label: weights as buttons that open the product with that choice made, grinds listed below' },
    { ar: 'قسم «المنشأ والتحميص»: أسطر مثل «المنشأ: …» تصير ملصقًا، و«التحميص: متوسط» يرسم مقياس التحميص', en: '«Origin & roast» section: lines like «Origin: …» become a label, and «Roast: medium» draws a roast scale' },
    { ar: 'قسم «طريقة التحضير»: كل سطر تكتبه خطوة مرقّمة', en: '«Brew guide» section: every line you write becomes a numbered step' },
    { ar: 'صفحة منتج تجمع الوزن والطحنة في ملصق واحد فوق زر الشراء', en: 'Product page that groups weight and grind in one label above the buy button' },
    { ar: 'خيار «اشترك ووفّر» بارز حين تفعّل تطبيق الاشتراكات', en: '«Subscribe & save» stands out when the subscriptions app is on' },
    { ar: 'التصنيفات أختام دائرية بصورة وعدد المنتجات الحقيقي', en: 'Categories as round stamps with a picture and the real product count' },
    { ar: 'ألوان ورق الكرافت نهارًا والبن المحمّص ليلًا', en: 'Kraft-paper colours by day, roasted-coffee colours at night' },
  ],
  tokens: {
    accent: '#8a3b1c',
    light: { bg: '#f7f1e8', surface: '#fffbf5', surface2: '#efe4d3', border: '#dfd0bb', fg: '#21170f', muted: '#5f4d3f', subtle: '#7a6653' },
    dark: { bg: '#15100c', surface: '#1e1712', surface2: '#2a2019', border: '#3d3027', fg: '#f4ece2', muted: '#c8b7a5', subtle: '#9d8b79' },
    radius: { button: 10, card: 18, image: 12, input: 10 },
    shadow: 'none',
    fonts: { heading: 'reem-kufi', body: 'readex' },
    type: { base: 15, ratio: 1.22, headingWeight: 600, headingTracking: 'normal' },
    density: 'comfortable',
    spacing: { section: 88 },
  },
  identity: { font: 'plex', button: 'soft', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'top' },
  product: { gallery: 'start', sticky: 'gallery', galleryWidth: 'balanced', order: ['header', 'options', 'stock', 'buy', 'facts', 'delivery', 'details'] },
  homeOrder: ['announcement', 'hero', 'featured', 'theme:origin', 'categories', 'theme:brew', 'offers', 'grid', 'banner', 'testimonials', 'richtext', 'video', 'newsletter'],
  sections: {
    origin: {
      name: { ar: 'المنشأ والتحميص', en: 'Origin & roast' },
      description: {
        ar: 'صورة وقصة المحصول. اكتب أسطرًا مثل «المنشأ: …» و«المعالجة: …» و«التحميص: متوسط» لتظهر كملصق، وأي نص آخر يظهر كقصة.',
        en: 'A picture and the story of the crop. Lines like «Origin: …», «Process: …» and «Roast: medium» show as a label; other text shows as the story.',
      },
      fields: ['body', 'image', 'link'],
      defaults: { heading: { ar: 'من أين تأتي قهوتنا', en: 'Where our coffee comes from' }, link: '/c/all' },
    },
    brew: {
      name: { ar: 'طريقة التحضير', en: 'Brew guide' },
      description: { ar: 'خطوات التحضير كما تكتبها، سطر لكل خطوة. «العنوان: الشرح» يعطي الخطوة عنوانًا.', en: 'Your brewing steps, one per line. «Title: text» gives a step a title.' },
      fields: ['body', 'link'],
      defaults: {
        heading: { ar: 'طريقة التحضير', en: 'How to brew' },
        body: {
          ar: 'الطحن: اطحن البن قبيل التحضير مباشرة\nالماء: سخّن الماء دون أن يصل إلى الغليان\nالصب: اسكب ببطء وعلى دفعات\nالتذوق: اضبط الطحنة والكمية حسب ذوقك',
          en: 'Grind: grind the beans just before brewing\nWater: heat the water without letting it boil\nPour: pour slowly, in stages\nTaste: adjust the grind and dose to your taste',
        },
      },
    },
  },
});
