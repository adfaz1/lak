import { defineMeta } from '../contract';

export default defineMeta({
  id: 'kitab',
  name: { ar: 'كتاب', en: 'Kitab' },
  tagline: { ar: 'رفوف مكتبة: الغلاف والمؤلف أولًا', en: 'Library shelves: cover and author first' },
  sectors: ['books', 'gifts', 'kids'],
  features: [
    { ar: 'صفحة الفئة قائمة كفهرس المكتبة: الغلاف ثم المؤلف والناشر وعدد الصفحات من حقول منتجك', en: 'Category pages as a library index: the cover, then author, publisher and page count from your product fields' },
    { ar: 'أغلفة مدمجة في الرئيسية: ثلاثة في الصف على الجوال وستة على الشاشات الكبيرة', en: 'Compact covers on the homepage: three per row on phones, six on large screens' },
    { ar: 'الفئات كعناوين كعوب الكتب على رف', en: 'Categories as book spines on a shelf' },
    { ar: 'قسم «مقتطف للقراءة» بنص تكتبه أنت بجانب غلاف الكتاب', en: 'A «reading sample» section with your own excerpt beside the book’s cover' },
    { ar: 'قسم «سلسلة» يجمع كتب مجموعة أو فئة تختارها، مرتبة برقم الجزء حين تضيفه في حقولك', en: 'A «series» section that gathers a collection or category you choose, in volume order when your fields give it' },
    { ar: 'بطاقة «عن الكتاب» في صفحة المنتج من حقولك: المؤلف والمترجم والناشر والطبعة', en: 'An «about this book» card on the product page from your fields: author, translator, publisher, edition' },
  ],
  tokens: {
    accent: '#1d5c63',
    light: { bg: '#f5f3ee', surface: '#fffdf9', surface2: '#ece8de', border: '#ddd7c9', fg: '#1a1916', muted: '#57534a', subtle: '#6e685d' },
    dark: { bg: '#121413', surface: '#1a1d1c', surface2: '#232726', border: '#343a38', fg: '#eceee9', muted: '#b4bab4', subtle: '#89928d' },
    radius: { button: 8, card: 6, image: 3, input: 8 },
    shadow: 'none',
    fonts: { heading: 'amiri', body: 'noto-naskh' },
    type: { base: 16, ratio: 1.2, headingWeight: 700, headingTracking: 'normal' },
    density: 'comfortable',
    spacing: { section: 72 },
  },
  identity: { font: 'naskh', button: 'soft', header: 'classic' },
  listing: { layout: 'list', columns: { base: 1, lg: 2 }, filters: 'sidebar-start' },
  product: {
    gallery: 'start', sticky: 'gallery', galleryWidth: 'narrow',
    order: ['header', 'facts', 'buy', 'options', 'stock', 'details', 'delivery'],
    after: ['related', 'often', 'reviews', 'ask', 'faq', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'featured', 'categories', 'theme:series', 'theme:sample', 'grid', 'offers', 'testimonials', 'banner', 'richtext', 'video', 'newsletter'],
  sections: {
    sample: {
      name: { ar: 'مقتطف للقراءة', en: 'Reading sample' },
      description: { ar: 'فقرة من كتاب تكتبها أنت، بجانب غلافه ورابط له', en: 'A passage from a book in your own words, beside its cover and a link to it' },
      fields: ['body', 'image', 'link'],
      defaults: { heading: { ar: 'مقتطف للقراءة', en: 'Reading sample' } },
    },
    series: {
      name: { ar: 'سلسلة', en: 'Series' },
      description: { ar: 'كتب مجموعة أو فئة تختارها على رف واحد', en: 'The books of a collection or category you choose, on one shelf' },
      fields: ['source', 'body'],
      defaults: { heading: { ar: 'اقرأ السلسلة كاملة', en: 'Read the whole series' } },
    },
  },
});
