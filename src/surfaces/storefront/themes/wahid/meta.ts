import { defineMeta } from '../contract';

export default defineMeta({
  id: 'wahid',
  name: { ar: 'واحد', en: 'Wahid' },
  tagline: { ar: 'صفحة طويلة لمنتجك الأول، ومتجر كامل لبقية منتجاتك', en: 'A long page for your lead product, and a full store for the rest' },
  sectors: ['single-product', 'beauty', 'health', 'electronics', 'home'],
  features: [
    { ar: 'واجهة لمنتجك الأول بسعره الحقيقي وألوانه، وصورته على منصة عرض', en: 'An opening stage for your lead product with its real price and colours' },
    { ar: 'شريط شراء يظهر تحت الرأس بعد الواجهة، تختار منه اللون والمقاس', en: 'A buy bar that appears under the header after the opening, with colour and size choice' },
    { ar: 'المزايا مرقّمة من تفاصيل المنتج نفسها أو من نصك', en: 'Numbered benefits from the product’s own details, or from your text' },
    { ar: 'أقسام «لماذا صنعناه» و«كيف يصلك» و«أسئلة شائعة» بكلماتك', en: '«Why we made it», «How it reaches you» and FAQ sections in your words' },
    { ar: 'آراء العملاء الحقيقية فقط، ويختفي القسم إن لم توجد', en: 'Real customer reviews only; the section hides when there are none' },
    { ar: 'قسم «اشترِ وأنت مطمئن» يقود إلى سياساتك المنشورة', en: 'A «Buy with confidence» section that leads to your published policies' },
    { ar: 'بطاقات عريضة على الجوال فيها الوصف المختصر لكل منتج', en: 'Wide cards on phones with each product’s short description' },
  ],
  tokens: {
    accent: '#2f45c6',
    light: { bg: '#f6f6f2', surface: '#ffffff', surface2: '#ecece5', border: '#d9d9d0', fg: '#13141a', muted: '#4f515a', subtle: '#696b74' },
    dark: { bg: '#0d0e12', surface: '#16171d', surface2: '#1e2028', border: '#2d3039', fg: '#f1f2f5', muted: '#b3b6c0', subtle: '#8a8d97' },
    radius: { button: 'pill', card: 24, image: 18, input: 14 },
    shadow: 'soft',
    fonts: { heading: 'readex', body: 'plex' },
    type: { base: 16, ratio: 1.25, headingWeight: 700, headingTracking: 'tight' },
    density: 'airy',
    spacing: { section: 112 },
  },
  identity: { font: 'plex', button: 'pill', header: 'minimal' },
  listing: { layout: 'grid', columns: { base: 1, sm: 2, lg: 3, xl: 4 }, filters: 'drawer' },
  product: { gallery: 'start', sticky: 'info', galleryWidth: 'wide', order: ['header', 'facts', 'options', 'buy', 'stock', 'delivery', 'details'], after: ['faq', 'reviews', 'often', 'ask', 'related', 'recent'] },
  homeOrder: ['announcement', 'hero', 'theme:why', 'theme:benefits', 'theme:steps', 'testimonials', 'theme:faq', 'theme:promise', 'featured', 'grid', 'categories', 'offers', 'banner', 'video', 'richtext', 'newsletter'],
  sections: {
    why: {
      name: { ar: 'لماذا صنعناه', en: 'Why we made it' },
      description: { ar: 'المشكلة التي يحلها منتجك بكلماتك، بجانب صورته', en: 'The problem your product solves, in your words, beside its picture' },
      fields: ['body', 'image'],
      defaults: { heading: { ar: 'لماذا صنعناه', en: 'Why we made it' }, image: 'p:p1' },
    },
    benefits: {
      name: { ar: 'المزايا', en: 'Benefits' },
      description: { ar: 'مزايا مرقّمة: سطر لكل ميزة، أو تفاصيل المنتج نفسها', en: 'Numbered benefits: one line each, or the product’s own details' },
      fields: ['body', 'image'],
      defaults: { heading: { ar: 'ما الذي يميّزه', en: 'What sets it apart' }, image: 'p:p1' },
    },
    steps: {
      name: { ar: 'كيف يصلك', en: 'How it reaches you' },
      description: { ar: 'خطوات قصيرة، سطر لكل خطوة', en: 'Short steps, one line each' },
      fields: ['body'],
      defaults: {
        heading: { ar: 'كيف يصلك', en: 'How it reaches you' },
        body: { ar: 'اختر الخيار الذي يناسبك\nأضفه إلى الحقيبة وادفع بالطريقة التي تناسبك\nتابع طلبك برقمه حتى يصلك', en: 'Pick the option that suits you\nAdd it to your bag and pay the way you like\nFollow your order by its number until it arrives' },
      },
    },
    faq: {
      name: { ar: 'أسئلة شائعة', en: 'FAQ' },
      description: { ar: 'سؤال في سطر وجوابه تحته، وسطر فارغ بين كل سؤالين', en: 'A question on one line, its answer below, a blank line between pairs' },
      fields: ['body'],
      defaults: {
        heading: { ar: 'أسئلة شائعة', en: 'Questions' },
        body: { ar: 'كيف أتابع طلبي؟\nمن صفحة «تتبع طلبًا» برقم الطلب والجوال المستخدم فيه.\n\nأين أقرأ سياسة الاسترجاع؟\nفي صفحة «سياسة الاسترجاع» من أسفل المتجر.', en: 'How do I follow my order?\nFrom the «Track an order» page, with the order number and the phone used.\n\nWhere can I read the returns policy?\nOn the «Returns policy» page, linked at the bottom of the store.' },
      },
    },
    promise: {
      name: { ar: 'اشترِ وأنت مطمئن', en: 'Buy with confidence' },
      description: { ar: 'نص ضمانك إن وجد، وروابط سياسات الاسترجاع والشحن والشروط', en: 'Your guarantee text if any, and links to your returns, shipping and terms policies' },
      fields: ['body'],
      defaults: { heading: { ar: 'اشترِ وأنت مطمئن', en: 'Buy with confidence' } },
    },
  },
});
