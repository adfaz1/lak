import { defineMeta } from '../contract';

export default defineMeta({
  id: 'khazaf',
  name: { ar: 'خزف', en: 'Khazaf' },
  tagline: { ar: 'للحِرف والمصنوعات اليدوية: الصانع وحكايته على ورق دافئ', en: 'For crafts and handmade goods: the maker and their story on warm paper' },
  sectors: ['home', 'gifts', 'jewelry', 'books'],
  features: [
    { ar: 'خلفية بملمس ورق دافئ مرسومة بالكود دون صور', en: 'A warm paper texture drawn in code, with no images' },
    { ar: 'قسم «الصانع» بصورة مقوّسة وكلمات متجرك', en: 'A «maker» section with an arched picture and your own words' },
    { ar: 'قسم «من الدفتر» يقدّم مقالًا من مدونتك بصورة ومقتطف ورابط', en: 'A «journal» section presenting an article from your blog with a picture, excerpt and link' },
    { ar: 'بطاقات بصور مقوّسة كالمحراب داخل إطار ورقي', en: 'Cards with niche-arched pictures in a paper mount' },
    { ar: 'تنبيه صادق بالكمية حين يبقى ثلاث قطع أو أقل، من المخزون الحقيقي', en: 'An honest note when three pieces or fewer are left, from real stock' },
    { ar: 'صفحة منتج يظهر فيها المخزون تحت الاسم مباشرة وتبقى صورها ظاهرة', en: 'Product page with stock right under the name and photos that stay in view' },
  ],
  tokens: {
    accent: '#9a4a2c',
    light: { bg: '#f4ede1', surface: '#fbf7ef', surface2: '#ede3d2', border: '#dccdb5', fg: '#2a1d14', muted: '#5e4a3a', subtle: '#6f5b4a' },
    dark: { bg: '#18130e', surface: '#211a13', surface2: '#2b231a', border: '#3f3426', fg: '#f3eadc', muted: '#c6b6a0', subtle: '#a39279' },
    radius: { button: 'pill', card: 10, image: 8, input: 10 },
    shadow: 'soft',
    fonts: { heading: 'amiri', body: 'tajawal' },
    type: { base: 16, ratio: 1.24, headingWeight: 700, headingTracking: 'normal' },
    density: 'comfortable',
    spacing: { section: 88 },
  },
  identity: { font: 'naskh', button: 'pill', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'sidebar-end' },
  product: {
    gallery: 'start', sticky: 'gallery', galleryWidth: 'balanced',
    order: ['header', 'stock', 'options', 'buy', 'details', 'facts', 'delivery'],
    after: ['reviews', 'related', 'often', 'faq', 'ask', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'featured', 'theme:maker', 'categories', 'grid', 'theme:journal', 'testimonials', 'offers', 'banner', 'richtext', 'video', 'newsletter'],
  sections: {
    maker: {
      name: { ar: 'الصانع', en: 'The maker' },
      description: { ar: 'صورة مقوّسة من صورك بجانب حكاية الصانع بكلماتك (أو نبذة متجرك إن تركته فارغًا)', en: 'An arched picture of yours beside the maker’s story in your words (or your store’s about line when empty)' },
      fields: ['body', 'image', 'link'],
      defaults: { heading: { ar: 'من يد الصانع', en: 'From the maker’s hand' }, image: 'p:p4', link: '/c/all' },
    },
    journal: {
      name: { ar: 'من الدفتر', en: 'From the journal' },
      description: { ar: 'قدّم مقالًا من مدونتك: اكتب عنوانه ومقتطفًا منه، واختر صورته، واجعل الرابط ‎/blog/اسم-المقال', en: 'Present an article from your blog: write its title and an excerpt, pick its picture, and link to /blog/article-slug' },
      fields: ['body', 'image', 'link'],
      defaults: { heading: { ar: 'من الدفتر', en: 'From the journal' }, image: 'p:p6', link: '/blog' },
    },
  },
});
