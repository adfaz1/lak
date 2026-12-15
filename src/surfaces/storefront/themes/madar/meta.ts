import { defineMeta } from '../contract';

export default defineMeta({
  id: 'madar',
  name: { ar: 'مدار', en: 'Madar' },
  tagline: { ar: 'ستريت وير وإصدارات محدودة بخط عريض', en: 'Streetwear and limited drops in loud type' },
  sectors: ['fashion', 'sports', 'campaign'],
  features: [
    { ar: 'رأس أسود ثابت وعنوان رئيسي بخط ضخم', en: 'A fixed black header and a huge headline on the cover' },
    { ar: 'شريط متحرك بنصك أو بأسماء فئاتك (يتوقف لمن يفضّل تقليل الحركة)', en: 'A moving strip with your words or your category names (still for reduced motion)' },
    { ar: 'قسم «الإصدار»: عدّاد تنازلي وعنوان «الإصدار القادم» فقط عند تاريخ إطلاق أو انتهاء تحدده، وبدونهما يظهر كـ«الأحدث»', en: '«Drop» section: a countdown and the «Next drop» title only with a launch or end date you set; without one it shows as «Latest»' },
    { ar: 'بطاقات بإطار حاد وزر إضافة سريع للسلة عند عدم وجود خيارات', en: 'Hard-edged cards with a quick add-to-bag button when there is nothing to choose' },
    { ar: 'شريط «أضف للسلة» يبقى ظاهرًا أعلى صفحة المنتج بعد التمرير', en: 'An «Add to bag» bar that stays at the top of the product page as you scroll' },
    { ar: 'الأكثر مبيعًا والفئات بعناوين ضخمة وبلاطات بإطار', en: 'Best sellers and categories under huge headings, as framed tiles' },
    { ar: 'تذييل باسم متجرك بخط ضخم', en: 'A footer with your store name in giant type' },
  ],
  tokens: {
    accent: '#d0201a',
    light: { bg: '#eeede8', surface: '#ffffff', surface2: '#e3e2dc', border: '#cbc9c1', fg: '#0c0c0d', muted: '#48484d', subtle: '#626268' },
    dark: { bg: '#09090a', surface: '#121214', surface2: '#1b1b1e', border: '#2e2e33', fg: '#f4f4f0', muted: '#b6b6ba', subtle: '#88888e' },
    radius: { button: 0, card: 0, image: 0, input: 0 },
    shadow: 'crisp',
    fonts: { heading: 'lalezar', body: 'rubik' },
    type: { base: 15, ratio: 1.3, headingWeight: 400, headingTracking: 'normal', headingCase: 'upper' },
    density: 'compact',
    spacing: { section: 64 },
  },
  identity: { font: 'system', button: 'square', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, lg: 4 }, filters: 'top' },
  product: {
    gallery: 'end', sticky: 'gallery', galleryWidth: 'balanced',
    order: ['header', 'options', 'buy', 'stock', 'delivery', 'facts', 'details'],
    after: ['related', 'reviews', 'often', 'faq', 'ask', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'theme:strip', 'theme:drop', 'featured', 'grid', 'categories', 'offers', 'banner', 'video', 'testimonials', 'richtext', 'newsletter'],
  sections: {
    strip: {
      name: { ar: 'الشريط المتحرك', en: 'Moving strip' },
      description: { ar: 'نصك القصير يتكرر في شريط عريض؛ بدونه تظهر أسماء فئاتك', en: 'Your short line repeated in a bold strip; without it, your category names' },
      fields: ['body', 'link'],
      defaults: { heading: { ar: 'الشريط المتحرك', en: 'Moving strip' } },
    },
    drop: {
      name: { ar: 'الإصدار', en: 'Drop' },
      description: { ar: 'أحدث منتجاتك أو منتجات فئة أو مجموعة، مع عدّاد يظهر فقط إذا حددت تاريخ البدء أو الانتهاء', en: 'Your newest products, or a category or collection, with a countdown only when you set a start or end date' },
      fields: ['source', 'start', 'end', 'body', 'link', 'image'],
      defaults: { heading: { ar: 'الأحدث', en: 'Latest' }, link: '/c/all' },
    },
  },
});
