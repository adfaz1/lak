import { defineMeta } from '../contract';

export default defineMeta({
  id: 'itar',
  name: { ar: 'إطار', en: 'Frame' },
  tagline: { ar: 'متجر نظارات وعدسات يجرّب فيه العميل الإطار على وجهه قبل ما يختار', en: 'An eyewear and lens store where shoppers see the frame on their face before they choose' },
  apps: ['tryon'],
  sectors: ['fashion', 'health', 'beauty'],
  features: [
    { ar: 'زر «جرّب النظارة على وجهك» في الواجهة وعلى كل بطاقة وبجانب اختيار اللون في صفحة المنتج، يفتح كاميرا الجوال أو الكمبيوتر، ويأتي معه تطبيق التجربة الافتراضية المجاني', en: 'A «Try the frame on your face» button in the hero, on every card and beside the colour choice on the product page, opening the phone or computer camera; the free Virtual try-on app comes with it' },
    { ar: '«قارن على وجهك»: يختار العميل حتى 4 إطارات ويتنقّل بينها داخل نافذة التجربة بضغطة', en: '«Compare on your face»: shoppers pick up to 4 frames and step through them inside the try-on window with one tap' },
    { ar: 'باحث الإطار: تصفية حسب النوع والشكل والعرض (ضيّق/متوسط/عريض بالمليمتر) واللون من بيانات منتجاتك', en: 'Frame finder: filter by type, shape, width (narrow/medium/wide in mm) and colour from your product data' },
    { ar: 'مقاسات الإطار في صفحة المنتج (العرض، العدسة، الجسر، الذراع) بمسطرة توضح العرض، من حقولك أو وصفك فقط', en: 'Frame measurements on the product page (width, lens, bridge, temple) with a width ruler, only from your fields or description' },
    { ar: 'دليل «شكل الوجه والإطار» كنصائح أسلوب عامة: تكتب نصّه في الواجهة، وفي صفحة النظارة من حقل «دليل شكل الوجه» إن أضفته', en: 'A «Face shape and frame» guide as general style tips: you write it on the homepage, and on a frame’s page through a «Face shape guide» field if you add one' },
    { ar: 'للعدسات الملونة: ألوانها كدوائر كبيرة تُجرَّب كل واحدة على العين، وملاحظة «تحتاج وصفة؟» من كلامك', en: 'For colour lenses: big colour chips you can each try on the eye, and a «Need a prescription?» note in your own words' },
    { ar: 'مظهر محل بصريات دقيق: خطوط رفيعة ومسطرة قياس وأشكال إطارات مرسومة', en: 'A precise optician look: hairlines, a measuring ruler and drawn frame shapes' },
  ],
  tokens: {
    accent: '#0e5a78',
    light: { bg: '#f4f6f7', surface: '#ffffff', surface2: '#e9eef1', border: '#d3dbe0', fg: '#0d1419', muted: '#4a5862', subtle: '#58666f' },
    dark: { bg: '#0a0f13', surface: '#11191f', surface2: '#18232a', border: '#2a3842', fg: '#eef3f6', muted: '#aab7bf', subtle: '#94a2ab' },
    radius: { button: 6, card: 10, image: 8, input: 6 },
    shadow: 'crisp',
    fonts: { heading: 'noto-kufi', body: 'vazirmatn' },
    type: { base: 15, ratio: 1.22, headingWeight: 600, headingTracking: 'tight' },
    density: 'comfortable',
    spacing: { section: 80 },
  },
  identity: { button: 'square', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'sidebar-start' },
  product: {
    gallery: 'start', sticky: 'gallery', galleryWidth: 'balanced',
    order: ['header', 'options', 'stock', 'buy', 'details', 'facts', 'delivery'],
    after: ['related', 'often', 'reviews', 'faq', 'ask', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'theme:finder', 'featured', 'theme:compare', 'theme:faces', 'categories', 'offers', 'testimonials', 'banner', 'grid', 'richtext', 'video', 'newsletter'],
  sections: {
    finder: {
      name: { ar: 'باحث الإطار', en: 'Frame finder' },
      description: { ar: 'تصفية فورية حسب النوع والشكل والعرض واللون من بيانات منتجاتك (الشكل والعرض من حقولك أو الاسم والوصف).', en: 'Instant filters by type, shape, width and colour from your products (shape and width from your fields, or the name and description).' },
      fields: ['body', 'source'],
      defaults: { heading: { ar: 'اعثر على إطارك', en: 'Find your frame' } },
    },
    compare: {
      name: { ar: 'قارن على وجهك', en: 'Compare on your face' },
      description: { ar: 'يختار العميل إطارات من المنتجات المجهّزة للتجربة ويجرّبها واحدًا بعد الآخر. يظهر فقط حين يكون تطبيق التجربة مفعّلًا.', en: 'Shoppers pick frames set up for try-on and try them one after another. Shows only while the try-on app is on.' },
      fields: ['body', 'source'],
      defaults: {
        heading: { ar: 'قارن على وجهك', en: 'Compare on your face' },
        body: { ar: 'اختر حتى 4 إطارات، ثم تنقّل بينها داخل نافذة التجربة.', en: 'Pick up to 4 frames, then step through them inside the try-on window.' },
      },
    },
    faces: {
      name: { ar: 'شكل الوجه والإطار', en: 'Face shape and frame' },
      description: { ar: 'اكتب كل شكل وجه في سطر ثم نقطتين ثم الأشكال المقترحة مفصولة بفواصل. نصائح أسلوب عامة. صفحة النظارة تعرض حقل المنتج «دليل شكل الوجه» إن وُجد، وإلا النص الافتراضي للقالب.', en: 'One face shape per line, a colon, then the suggested frame shapes separated by commas. General style tips. A frame’s page shows its «Face shape guide» field when set, else the theme’s default text.' },
      fields: ['body'],
      defaults: {
        heading: { ar: 'أي إطار يناسب وجهك؟', en: 'Which frame suits your face?' },
        body: {
          ar: 'وجه دائري: مستطيل، مربع\nوجه مربع: دائري، بيضاوي\nوجه بيضاوي: مستطيل، طيار، عين القطة\nوجه على شكل قلب: بيضاوي، دائري، براولاين\nوجه طويل: مربع، طيار\nهذه اقتراحات أسلوب عامة، والأهم أن يريحك المقاس ويعجبك شكله.',
          en: 'Round face: rectangle, square\nSquare face: round, oval\nOval face: rectangle, aviator, cat-eye\nHeart-shaped face: oval, round, browline\nLong face: square, aviator\nThese are general style ideas; what matters most is a fit that feels right and a look you like.',
        },
      },
    },
  },
});
