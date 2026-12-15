import { defineMeta } from '../contract';

export default defineMeta({
  id: 'hadaya',
  name: { ar: 'هدايا', en: 'Hadaya' },
  tagline: { ar: 'يساعد المتسوق يلقى الهدية المناسبة بسرعة', en: 'Helps shoppers find the right gift, fast' },
  sectors: ['gifts', 'kids', 'jewelry', 'beauty', 'general'],
  features: [
    { ar: 'مكتشف الهدايا: اختر المناسبة ولمن والنوع والميزانية فتظهر منتجاتك المطابقة فورًا', en: 'Gift finder: pick the occasion, who it is for, the type and a budget, and your matching products appear at once' },
    { ar: 'المناسبة و«لمن» تُقرأ من حقول منتجاتك، فلا يظهر خيار بلا منتج', en: 'Occasion and «for whom» are read from your product fields, so no choice ever comes up empty' },
    { ar: 'تسوّق حسب الميزانية: أقل من 100، و100–300، وأكثر من 300 بعدد منتجاتك الحقيقي', en: 'Shop by budget: under 100, 100–300 and over 300, with your real product counts' },
    { ar: 'قسم بارز لبطاقات الهدايا الرقمية في متجرك، مع نصّك عن التغليف والإهداء', en: 'A prominent spot for your digital gift cards, with your own words about wrapping and gift notes' },
    { ar: 'واجهة رئيسية بصورة منتجك داخل علبة هدية بشريط وفيونكة مرسومة', en: 'A hero that frames your product photo as a gift box with a drawn ribbon and bow' },
    { ar: 'بطاقات منتجات بسعر على شكل بطاقة إهداء معلّقة', en: 'Product cards with the price on a hanging gift tag' },
  ],
  tokens: {
    accent: '#a3173f',
    light: { bg: '#fdf8f5', surface: '#ffffff', surface2: '#f8ebe6', border: '#ecd8d1', fg: '#2a1519', muted: '#664b51', subtle: '#7d6166' },
    dark: { bg: '#1a1013', surface: '#24161b', surface2: '#2f1f25', border: '#4a323b', fg: '#fbf0f2', muted: '#d6bfc5', subtle: '#ad939a' },
    radius: { button: 12, card: 18, image: 14, input: 12 },
    shadow: 'soft',
    fonts: { heading: 'el-messiri', body: 'tajawal' },
    type: { base: 16, ratio: 1.22, headingWeight: 700, headingTracking: 'normal' },
    density: 'comfortable',
    spacing: { section: 80 },
  },
  identity: { font: 'plex', button: 'soft', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'sidebar-end' },
  product: { gallery: 'end', sticky: 'info', galleryWidth: 'balanced', order: ['header', 'options', 'stock', 'buy', 'delivery', 'facts', 'details'] },
  homeOrder: ['announcement', 'hero', 'theme:finder', 'theme:bands', 'featured', 'theme:giftcards', 'categories', 'offers', 'grid', 'banner', 'testimonials', 'newsletter', 'richtext', 'video'],
  sections: {
    finder: {
      name: { ar: 'مكتشف الهدايا', en: 'Gift finder' },
      description: { ar: 'اختيارات المناسبة ولمن والنوع والميزانية من بيانات منتجاتك', en: 'Occasion, for-whom, type and budget choices from your product data' },
      fields: ['body'],
      defaults: { heading: { ar: 'ابحث عن هدية', en: 'Find a gift' } },
    },
    bands: {
      name: { ar: 'تسوّق حسب الميزانية', en: 'Shop by budget' },
      description: { ar: 'ثلاث فئات أسعار من أسعار منتجاتك الحقيقية', en: 'Three price bands from your real product prices' },
      fields: ['body'],
      defaults: { heading: { ar: 'هدايا حسب ميزانيتك', en: 'Gifts by budget' } },
    },
    giftcards: {
      name: { ar: 'بطاقات الهدايا والتغليف', en: 'Gift cards and wrapping' },
      description: { ar: 'بطاقات الهدايا الرقمية في متجرك، ونصّك عن التغليف (اكتبه في الوصف)', en: 'Your digital gift cards, plus your own note about wrapping (write it in the text)' },
      fields: ['body', 'link'],
      defaults: { heading: { ar: 'بطاقات الهدايا', en: 'Gift cards' } },
    },
  },
});
