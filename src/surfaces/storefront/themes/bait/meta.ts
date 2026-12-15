import { defineMeta } from '../contract';

export default defineMeta({
  id: 'bait',
  name: { ar: 'بيت', en: 'Bait' },
  tagline: { ar: 'للأثاث والمنزل: الغرفة أولًا ثم القطعة', en: 'For furniture and home: the room first, then the piece' },
  sectors: ['home', 'gifts', 'general'],
  features: [
    { ar: 'قسم «غرفة» بنقاط على صورتك تفتح بطاقة كل قطعة فيها', en: 'A «room» section with points on your picture that open each piece in it' },
    { ar: 'واجهة رئيسية بصورة عريضة ولوحة نص جانبية تذكر القطعة المصوّرة', en: 'A wide-picture hero with a side panel naming the pictured piece' },
    { ar: 'بطاقات أفقية كبيرة بسطر المقاس حين يكون مسجّلًا للمنتج', en: 'Large landscape cards with a size line when the product has one' },
    { ar: 'صفحة منتج بلوحة «المقاس والخامة» من حقول المنتج ووزنه', en: 'Product page with a «size and material» panel from the product fields and weight' },
    { ar: 'التصنيفات كمربعات واسعة بصورها', en: 'Categories as wide picture tiles' },
    { ar: 'منتج واحد في الصف على الجوال لصور أكبر', en: 'One product per row on phones for bigger pictures' },
  ],
  tokens: {
    accent: '#4f5d43',
    light: { bg: '#f6f4ef', surface: '#ffffff', surface2: '#ece8e0', border: '#ddd6ca', fg: '#1c1a17', muted: '#57514a', subtle: '#6b655c' },
    dark: { bg: '#131211', surface: '#1b1a18', surface2: '#25231f', border: '#36332d', fg: '#f2eee7', muted: '#bfb8ad', subtle: '#8f887d' },
    radius: { button: 4, card: 6, image: 4, input: 4 },
    shadow: 'none',
    fonts: { heading: 'readex', body: 'readex' },
    type: { base: 16, ratio: 1.22, headingWeight: 500, headingTracking: 'tight' },
    density: 'airy',
    spacing: { section: 96 },
  },
  identity: { font: 'plex', button: 'square', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 1, sm: 2, lg: 3 }, filters: 'top' },
  product: {
    gallery: 'start', sticky: 'gallery', galleryWidth: 'wide',
    order: ['header', 'facts', 'options', 'stock', 'buy', 'details', 'delivery'],
    after: ['often', 'related', 'reviews', 'faq', 'ask', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'categories', 'theme:room', 'featured', 'banner', 'grid', 'offers', 'testimonials', 'richtext', 'video', 'newsletter'],
  sections: {
    room: {
      name: { ar: 'غرفة بنقاط تسوّق', en: 'Shoppable room' },
      description: {
        ar: 'صورة غرفة من صورك، وعليها نقاط لكل قطعة. في النص اكتب سطرًا لكل نقطة: ‎@رقم-المنتج ثم البعد من يسار الصورة ومن أعلاها بالنسبة المئوية، مثل ‎@p6 40,62. باقي الأسطر وصف للغرفة.',
        en: 'A room picture of yours with a point per piece. In the text, write one line per point: @product-id then the distance from the picture’s left and top in percent, e.g. @p6 40,62. Other lines describe the room.',
      },
      fields: ['body', 'image', 'link'],
      defaults: { heading: { ar: 'تسوّق من الغرفة', en: 'Shop the room' }, body: { ar: '@p6 50,55', en: '@p6 50,55' }, image: 'p:p6', link: '/c/all' },
    },
  },
});
