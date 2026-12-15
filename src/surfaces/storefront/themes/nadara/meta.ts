import { defineMeta } from '../contract';

export default defineMeta({
  id: 'nadara',
  name: { ar: 'نضارة', en: 'Nadara' },
  tagline: { ar: 'عناية ومكياج بألوان هادئة وتفاصيل واضحة', en: 'Skincare and make-up in calm colours, with every detail clear' },
  sectors: ['beauty', 'health'],
  features: [
    { ar: 'رأس على شكل كبسولة عائمة بحث فيه ظاهر على الشاشات الواسعة', en: 'A floating capsule header with search in view on wide screens' },
    { ar: 'قسم «حسب نوع البشرة» بأزرار تصفية من حقل نوع البشرة في منتجاتك، أو من تصنيفاتك حين لا يوجد', en: 'A «By skin type» section with filter chips from your products’ skin-type field, or from your categories when there is none' },
    { ar: 'قسم «روتينك خطوة بخطوة» تكتب خطواته بنفسك ويربط كل خطوة بمنتج يطابقها', en: 'A «Your routine, step by step» section: you write the steps and each one links to a matching product' },
    { ar: 'درجات الألوان كدوائر على البطاقة من ألوان المنتج وخياراته', en: 'Shade dots on every card from the product’s colours and swatch options' },
    { ar: 'المكونات وطريقة الاستخدام ونوع البشرة في صفحة المنتج حين تكتبها في حقوله أو وصفه', en: 'Ingredients, how to use and skin type on the product page when you write them in its fields or description' },
    { ar: 'بطاقات بخلفية باستيل ولوحة معلومات تعلو الصورة', en: 'Cards on a pastel tile with an info panel that overlaps the photo' },
  ],
  tokens: {
    accent: '#a3476b',
    light: { bg: '#fdf9f8', surface: '#ffffff', surface2: '#f7eeee', border: '#eedfe0', fg: '#2b1f24', muted: '#66565c', subtle: '#77676d' },
    dark: { bg: '#161218', surface: '#1f1a22', surface2: '#29222d', border: '#3a3140', fg: '#f8eff3', muted: '#cbbcc4', subtle: '#a597a0' },
    radius: { button: 'pill', card: 24, image: 20, input: 999 },
    shadow: 'soft',
    fonts: { heading: 'readex', body: 'almarai' },
    type: { base: 15, ratio: 1.2, headingWeight: 500, headingTracking: 'tight' },
    density: 'comfortable',
    spacing: { section: 88 },
  },
  identity: { button: 'pill', header: 'classic' },
  listing: { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'top' },
  product: {
    gallery: 'start', sticky: 'gallery', galleryWidth: 'balanced',
    order: ['header', 'options', 'stock', 'buy', 'facts', 'delivery', 'details'],
    after: ['reviews', 'often', 'related', 'faq', 'ask', 'recent'],
  },
  homeOrder: ['announcement', 'hero', 'theme:skin', 'featured', 'theme:routine', 'categories', 'offers', 'testimonials', 'banner', 'grid', 'richtext', 'video', 'newsletter'],
  sections: {
    skin: {
      name: { ar: 'حسب نوع البشرة', en: 'By skin type' },
      description: { ar: 'أزرار تصفية من حقل «نوع البشرة» في منتجاتك (أو تصنيفاتك) مع المنتجات المطابقة.', en: 'Filter chips from your products’ «Skin type» field (or your categories) with the matching products.' },
      fields: ['body', 'source'],
      defaults: { heading: { ar: 'ما يناسب بشرتك', en: 'What suits your skin' } },
    },
    routine: {
      name: { ar: 'روتينك خطوة بخطوة', en: 'Your routine, step by step' },
      description: { ar: 'اكتب كل خطوة في سطر؛ نربطها بأول منتج يذكرها في اسمه أو وصفه، وإلا ببحث المتجر.', en: 'Write one step per line; each links to the first product naming it, or to a store search.' },
      fields: ['body', 'link'],
      defaults: {
        heading: { ar: 'روتينك خطوة بخطوة', en: 'Your routine, step by step' },
        body: { ar: 'تنظيف\nترطيب\nحماية من الشمس', en: 'Cleanse\nMoisturise\nSun protection' },
      },
    },
  },
});
