// LAK's own free apps (built in, no third-party developer). One registry for the catalogue, install/uninstall,
// permissions and what each app changes in the store. Each app's settings screen lives in its own file and is
// wired in `screens.tsx`. Install state is session data (simulated); nothing reaches an external service.
import { createStore } from '../../../../core/store';
import type { L } from '../../../merchant/domain';

export type FreeAppId =
  | 'whatsapp' | 'livechat' | 'popup' | 'bar' | 'upsell'
  | 'proof' | 'google' | 'accounting' | 'currency' | 'qr'
  // Product page
  | 'volume' | 'freegift' | 'compare' | 'recent' | 'stickybuy' | 'fitfinder' | 'badges' | 'shiptoday'
  // Checkout & orders
  | 'giftwrap' | 'roundup' | 'slots' | 'minorder' | 'codconfirm' | 'fraud' | 'customorder'
  // Marketing & messages
  | 'sms' | 'newsletter' | 'faq' | 'reviewask' | 'referral' | 'linkbio' | 'nps'
  // Operations & insight
  | 'seocheck' | 'health' | 'barcodes' | 'purchase' | 'reports' | 'backup' | 'hours' | 'webhooks'
  // From the top-100 Salla apps review (services we did not cover yet)
  | 'heatmap' | 'tags' | 'aibot' | 'follow' | 'dropship' | 'businessmail' | 'locator' | 'wheel' | 'push' | 'spin360' | 'colorimages' | 'wishlist'
  // From apps ranked 101–200
  | 'smartsearch' | 'swatches' | 'videoshop' | 'zoom' | 'subscribe' | 'goldprice' | 'drivers' | 'contactform' | 'sidecart' | 'watermark'
  // Camera try-on (make-up, lenses, eyewear)
  | 'tryon';

export type FreeCat = 'messages' | 'conversion' | 'insight' | 'ops';

export interface FreeApp {
  id: FreeAppId;
  cat: FreeCat;
  name: L;
  /** One line: the merchant outcome. */
  pitch: L;
  /** What the app reads or does; shown before install. */
  permissions: L[];
  /** What changes for shoppers once on; empty when nothing shows in the store. */
  storeEffects: L[];
  /** Needs an outside account to work for real (e.g. WhatsApp Business, Google). */
  external?: L;
}

const l = (ar: string, en: string): L => ({ ar, en });

export const FREE_CATS: { id: FreeCat; label: L }[] = [
  { id: 'messages', label: l('التواصل مع العملاء', 'Talk to customers') },
  { id: 'conversion', label: l('رفع المبيعات', 'Sell more') },
  { id: 'insight', label: l('القياس والتسويق', 'Measure & market') },
  { id: 'ops', label: l('التشغيل', 'Operations') },
];

export const FREE_APPS: FreeApp[] = [
  { id: 'whatsapp', cat: 'messages', name: l('واتساب للأعمال', 'WhatsApp Business'), pitch: l('رسائل حالة الطلب واسترجاع السلات وزر واتساب في المتجر', 'Order updates, cart recovery and a WhatsApp button in your store'),
    permissions: [l('قراءة الطلبات وحالاتها', 'Read orders and their status'), l('إرسال رسائل للعملاء الموافقين باسم متجرك', 'Message consenting customers as your store')],
    storeEffects: [l('زر واتساب عائم في المتجر', 'A floating WhatsApp button in the store')], external: l('حساب واتساب للأعمال (واجهة Meta الرسمية)', 'A WhatsApp Business account (Meta’s official API)') },
  { id: 'livechat', cat: 'messages', name: l('الدردشة المباشرة', 'Live chat'), pitch: l('محادثة في المتجر تصل إلى صندوق خدمة العملاء', 'Chat in your store that lands in your customer-service inbox'),
    permissions: [l('إنشاء محادثات في صندوق خدمة العملاء', 'Create conversations in the customer-service inbox')],
    storeEffects: [l('نافذة دردشة في المتجر بساعات العمل التي تحددها', 'A chat window in the store during your hours')] },
  { id: 'popup', cat: 'conversion', name: l('النوافذ المنبثقة وجمع المشتركين', 'Pop-ups & sign-ups'), pitch: l('حملات نوافذ: اشتراك بخصم، إعلان، كشف كوبون، وعرض عند المغادرة — باستهداف وجدولة وأولوية', 'Pop-up campaigns: sign-up discount, announcement, coupon reveal and exit offer — with targeting, schedule and priority'),
    permissions: [l('إنشاء كوبون لكل مشترك', 'Create a coupon per sign-up'), l('عرض كوبوناتك الفعّالة', 'Show your active coupons'), l('إضافة المشتركين للعملاء مع الموافقة', 'Add sign-ups to customers with their consent')],
    storeEffects: [l('نافذة واحدة في كل مرة وفق قواعد كل حملة', 'One pop-up at a time, by each campaign’s rules')] },
  { id: 'bar', cat: 'conversion', name: l('شريط الشحن المجاني والعدّاد', 'Free-shipping bar & countdown'), pitch: l('يُظهر للعميل كم بقي للشحن المجاني ووقت انتهاء العرض الحقيقي', 'Shows how far the shopper is from free shipping and when a real offer ends'),
    permissions: [l('قراءة إعدادات الشحن والعروض', 'Read shipping settings and offers')],
    storeEffects: [l('شريط تقدّم في الحقيبة وصفحة المنتج', 'A progress bar in the bag and on product pages'), l('عدّاد لعرض فعلي فقط', 'A countdown for a real offer only')] },
  { id: 'upsell', cat: 'conversion', name: l('منتجات مقترحة وتُشترى معًا', 'Recommendations & bought together'), pitch: l('اقتراحات من طلباتك الفعلية لرفع متوسط الطلب', 'Suggestions from your real orders to raise order value'),
    permissions: [l('قراءة الطلبات والمنتجات', 'Read orders and products')],
    storeEffects: [l('«يُشترى معه عادة» في صفحة المنتج', '“Often bought with” on product pages'), l('اقتراح في الحقيبة', 'A suggestion in the bag')] },
  { id: 'proof', cat: 'conversion', name: l('إثبات اجتماعي صادق', 'Honest social proof'), pitch: l('مشتريات حديثة وكميات حقيقية دون أرقام مختلقة', 'Recent purchases and real stock, never made-up numbers'),
    permissions: [l('قراءة الطلبات والمخزون (دون أسماء كاملة)', 'Read orders and stock (no full names)')],
    storeEffects: [l('تنبيه «اشترى أحدهم من الرياض قبل ساعتين»', '“Someone in Riyadh bought this 2 hours ago”'), l('«بقي ٣ قطع» عند انخفاض المخزون فعلًا', '“3 left” only when stock is really low')] },
  { id: 'google', cat: 'insight', name: l('Google Analytics و Merchant Center', 'Google Analytics & Merchant Center'), pitch: l('قياس الزيارات والمبيعات وعرض منتجاتك في Google', 'Measure visits and sales, and list products on Google'),
    permissions: [l('إرسال أحداث الزيارة والشراء عند موافقة الزائر', 'Send visit and purchase events when the visitor consents'), l('قراءة المنتجات لملف المنتجات', 'Read products for the product feed')],
    storeEffects: [l('وسم القياس بعد موافقة الزائر على ملفات الارتباط', 'Measurement tag after cookie consent')], external: l('حساب Google Analytics و Merchant Center', 'Google Analytics and Merchant Center accounts') },
  { id: 'accounting', cat: 'ops', name: l('الربط المحاسبي', 'Accounting export'), pitch: l('قيود المبيعات والضريبة والرسوم والمستردات جاهزة لمحاسبك', 'Sales, VAT, fees and refunds ready for your accountant'),
    permissions: [l('قراءة الطلبات والمستردات والتحويلات', 'Read orders, refunds and payouts')], storeEffects: [] },
  { id: 'currency', cat: 'ops', name: l('محوّل العملات الخليجية', 'Gulf currency switcher'), pitch: l('أسعار تقريبية بعملة الزائر، والدفع بالريال', 'Approximate prices in the visitor’s currency, payment in riyals'),
    permissions: [l('عرض أسعار المنتجات بعملات أخرى', 'Show product prices in other currencies')],
    storeEffects: [l('اختيار العملة في رأس المتجر مع تنبيه أن الدفع بالريال', 'A currency picker in the header, noting payment is in SAR')] },
  { id: 'qr', cat: 'insight', name: l('رموز QR وروابط مختصرة', 'QR codes & short links'), pitch: l('لكل لوحة محل أو منشور أو مؤثر رابط يُقاس أثره', 'A measurable link for every shop sign, flyer or influencer'),
    permissions: [l('إنشاء روابط تؤدي لمتجرك وقراءة الطلبات المنسوبة إليها', 'Create links to your store and read orders attributed to them')], storeEffects: [] },

  // ---- Product page ----
  { id: 'volume', cat: 'conversion', name: l('اشترِ أكثر وفّر أكثر', 'Buy more, save more'), pitch: l('خصومات بالكمية تظهر في صفحة المنتج وتُطبَّق في الحقيبة', 'Quantity discounts shown on the product page and applied in the bag'),
    permissions: [l('قراءة المنتجات والأسعار', 'Read products and prices'), l('تطبيق خصم في الحقيبة', 'Apply a discount in the bag')], storeEffects: [l('جدول «كلما زادت الكمية قلّ السعر» في صفحة المنتج', 'A “more for less” table on product pages')] },
  { id: 'freegift', cat: 'conversion', name: l('هدية مع الطلب', 'Free gift with order'), pitch: l('هدية تلقائية عند تجاوز مبلغ أو شراء منتج معين', 'An automatic gift above an amount or with a product'),
    permissions: [l('إضافة منتج مجاني للحقيبة وحجز مخزونه', 'Add a free product to the bag and reserve its stock')], storeEffects: [l('تنبيه «باقي X وتحصل على هدية» وإضافة الهدية للحقيبة', '“X more for a gift” and the gift added to the bag')] },
  { id: 'compare', cat: 'conversion', name: l('مقارنة المنتجات', 'Compare products'), pitch: l('يقارن العميل حتى ٤ منتجات جنبًا إلى جنب', 'Shoppers compare up to 4 products side by side'),
    permissions: [l('قراءة المنتجات ومواصفاتها', 'Read products and their details')], storeEffects: [l('زر «قارن» وصفحة مقارنة', 'A “Compare” button and a compare page')] },
  { id: 'recent', cat: 'conversion', name: l('شوهد مؤخرًا', 'Recently viewed'), pitch: l('يعيد للعميل ما تصفّحه ليكمل الشراء', 'Brings back what the shopper browsed so they can finish buying'),
    permissions: [l('حفظ المنتجات التي شاهدها الزائر في جهازه فقط', 'Remember viewed products on the visitor’s device only')], storeEffects: [l('قسم «شاهدته مؤخرًا» في الرئيسية وصفحة المنتج', 'A “Recently viewed” row on home and product pages')] },
  { id: 'stickybuy', cat: 'conversion', name: l('زر شراء ثابت', 'Sticky buy button'), pitch: l('زر الإضافة للحقيبة يبقى ظاهرًا أثناء التمرير على الجوال', 'Add to bag stays visible while scrolling on phones'),
    permissions: [l('تعديل عرض صفحة المنتج', 'Change the product page layout')], storeEffects: [l('شريط سفلي بالسعر وزر الإضافة على الجوال', 'A bottom bar with price and add-to-bag on phones')] },
  { id: 'fitfinder', cat: 'conversion', name: l('مساعد المقاس', 'Size advisor'), pitch: l('يقترح مقاسًا تقديريًا من قياسات العميل وجدول مقاساتك', 'Suggests an estimated size from the shopper’s measurements and your size chart'),
    permissions: [l('قراءة جداول المقاسات', 'Read size charts')], storeEffects: [l('«اعرف مقاسك» بجانب اختيار المقاس', '“Find my size” next to the size picker')] },
  { id: 'badges', cat: 'conversion', name: l('شارات المنتجات', 'Product badges'), pitch: l('شارات تلقائية صادقة: جديد، الأكثر مبيعًا، خصم، قارب على النفاد', 'Honest automatic badges: new, best seller, on sale, almost gone'),
    permissions: [l('قراءة المنتجات والطلبات والمخزون', 'Read products, orders and stock')], storeEffects: [l('شارة على صورة المنتج في القوائم والصفحة', 'A badge on product images in lists and pages')] },
  { id: 'shiptoday', cat: 'conversion', name: l('اطلب الآن يُشحن اليوم', 'Order now, ships today'), pitch: l('عدّاد حتى آخر موعد للتجهيز اليوم من إعدادات الشحن', 'A countdown to today’s dispatch cut-off from your shipping settings'),
    permissions: [l('قراءة وعود التوصيل وساعات العمل', 'Read delivery promises and working hours')], storeEffects: [l('«اطلب خلال ساعتين ويُشحن اليوم» في صفحة المنتج', '“Order within 2 h, ships today” on product pages')] },
  // ---- Checkout & orders ----
  { id: 'giftwrap', cat: 'ops', name: l('تغليف الهدايا ورسالة الإهداء', 'Gift wrap & message'), pitch: l('تغليف برسوم تحددها ورسالة تُطبع في قائمة التجهيز', 'Wrapping at a fee you set and a message printed on the packing slip'),
    permissions: [l('إضافة خيار في إتمام الطلب', 'Add an option at checkout'), l('إضافة سطر في الطلب وقائمة التجهيز', 'Add a line to the order and packing slip')], storeEffects: [l('«غلّفه كهدية» في إتمام الطلب', '“Gift wrap it” at checkout')] },
  { id: 'roundup', cat: 'ops', name: l('التقريب للخير', 'Round up for charity'), pitch: l('يقرّب العميل مبلغ طلبه تبرعًا لجهة تختارها أنت', 'Shoppers round up their order as a donation to a charity you choose'),
    permissions: [l('إضافة مبلغ اختياري في إتمام الطلب', 'Add an optional amount at checkout')], storeEffects: [l('خيار «قرّب المبلغ للتبرع» في إتمام الطلب', 'A “round up to donate” option at checkout')] },
  { id: 'slots', cat: 'ops', name: l('موعد التوصيل', 'Delivery slots'), pitch: l('يختار العميل يوم وفترة التوصيل حسب سعتك', 'Shoppers pick a delivery day and window within your capacity'),
    permissions: [l('إضافة اختيار في إتمام الطلب', 'Add a choice at checkout'), l('قراءة الطلبات لحساب السعة', 'Read orders to count capacity')], storeEffects: [l('اختيار الموعد في إتمام الطلب', 'A slot picker at checkout')] },
  { id: 'minorder', cat: 'ops', name: l('الحد الأدنى للطلب', 'Minimum order'), pitch: l('حد أدنى للمبلغ أو الكمية برسالة واضحة', 'A minimum amount or quantity with a clear message'),
    permissions: [l('منع إتمام الطلب تحت الحد', 'Block checkout below the minimum')], storeEffects: [l('رسالة في الحقيبة توضح كم بقي', 'A message in the bag showing what is left')] },
  { id: 'codconfirm', cat: 'ops', name: l('تأكيد الدفع عند الاستلام', 'Cash-on-delivery confirmation'), pitch: l('يطلب من العميل تأكيد طلبه قبل الشحن لتقليل الطلبات الملغاة', 'Asks the shopper to confirm before shipping to cut cancelled orders'),
    permissions: [l('إرسال رسالة تأكيد للعميل', 'Send the shopper a confirmation message'), l('تعليق تجهيز الطلب حتى التأكيد', 'Hold fulfilment until confirmed')], storeEffects: [l('صفحة تأكيد يصلها العميل برابط', 'A confirmation page reached by a link')] },
  { id: 'fraud', cat: 'ops', name: l('فلتر الطلبات المشبوهة', 'Suspicious order filter'), pitch: l('قواعد تكشف الطلبات المكررة والمخاطرة قبل تجهيزها', 'Rules that flag duplicate and risky orders before fulfilment'),
    permissions: [l('قراءة الطلبات والعملاء', 'Read orders and customers'), l('وسم الطلبات وتعليقها', 'Tag and hold orders')], storeEffects: [] },
  { id: 'customorder', cat: 'ops', name: l('طلبات خاصة وعروض أسعار', 'Custom requests & quotes'), pitch: l('نموذج يطلب فيه العميل منتجًا خاصًا وترد بعرض سعر', 'A form for special requests that you answer with a quote'),
    permissions: [l('استقبال طلبات في صندوق خدمة العملاء', 'Receive requests in the service inbox'), l('إنشاء طلب يدوي من العرض المقبول', 'Create a manual order from an accepted quote')], storeEffects: [l('صفحة «اطلب منتجًا خاصًا»', 'A “Request something special” page')] },
  // ---- Marketing & messages ----
  { id: 'sms', cat: 'messages', name: l('رسائل نصية SMS', 'SMS messages'), pitch: l('رسائل الطلب والتذكيرات عبر SMS بقوالبك واسم مرسل معتمد', 'Order and reminder texts with your templates and an approved sender name'),
    permissions: [l('إرسال رسائل للعملاء الموافقين', 'Text consenting customers')], storeEffects: [], external: l('اسم مرسل معتمد من مزوّد رسائل', 'An approved sender name from an SMS provider') },
  { id: 'newsletter', cat: 'messages', name: l('النشرة البريدية', 'Email newsletter'), pitch: l('رسائل بريدية للمشتركين بمحرر بسيط ومعاينة ونتائج', 'Emails to subscribers with a simple editor, preview and results'),
    permissions: [l('إرسال بريد للعملاء الموافقين', 'Email consenting customers')], storeEffects: [l('رابط إلغاء الاشتراك في كل رسالة', 'An unsubscribe link in every email')] },
  { id: 'faq', cat: 'messages', name: l('الأسئلة الشائعة', 'FAQ'), pitch: l('أسئلة شائعة للمتجر ولكل منتج تقلّل الاستفسارات', 'Store and product FAQs that cut repeat questions'),
    permissions: [l('إضافة محتوى لصفحات المتجر', 'Add content to store pages')], storeEffects: [l('صفحة أسئلة شائعة وقسم في صفحة المنتج', 'An FAQ page and a section on product pages')] },
  { id: 'reviewask', cat: 'messages', name: l('طلب التقييم بعد التسليم', 'Review requests'), pitch: l('رسالة بعد التسليم تطلب التقييم مع حافز اختياري', 'A message after delivery asking for a review, with an optional reward'),
    permissions: [l('قراءة الطلبات المسلّمة', 'Read delivered orders'), l('إرسال رسالة للعميل', 'Message the customer')], storeEffects: [l('صفحة تقييم سريعة من رابط الرسالة', 'A quick review page from the message link')] },
  { id: 'referral', cat: 'messages', name: l('ادعُ صديقًا', 'Refer a friend'), pitch: l('العميل يدعو صديقه، يأخذ الصديق خصمًا ويأخذ الداعي مكافأة بعد الشراء', 'Customers invite friends: the friend gets a discount, the referrer a reward after purchase'),
    permissions: [l('إنشاء كوبونات ومكافآت في المحفظة', 'Create coupons and wallet rewards')], storeEffects: [l('صفحة «ادعُ صديقًا» برابط لكل عميل', 'A “Refer a friend” page with a link per customer')] },
  { id: 'linkbio', cat: 'insight', name: l('صفحة الروابط', 'Link-in-bio page'), pitch: l('صفحة روابط بهوية متجرك لإنستغرام وتيك توك وسناب', 'A branded links page for Instagram, TikTok and Snapchat'),
    permissions: [l('إنشاء صفحة في متجرك', 'Create a page in your store')], storeEffects: [l('صفحة /links بهوية المتجر', 'A /links page in your brand')] },
  { id: 'nps', cat: 'insight', name: l('استبيان رضا العملاء', 'Customer satisfaction survey'), pitch: l('سؤال واحد بعد التسليم يقيس الرضا ويُظهر أسباب عدم الرضا', 'One question after delivery to measure satisfaction and surface why'),
    permissions: [l('قراءة الطلبات المسلّمة', 'Read delivered orders'), l('إنشاء حالة في صندوق الخدمة عند تقييم منخفض', 'Open an inbox case on a low score')], storeEffects: [l('صفحة استبيان قصيرة من رابط', 'A short survey page from a link')] },
  // ---- Operations & insight ----
  { id: 'seocheck', cat: 'insight', name: l('مدقق محركات البحث', 'SEO checker'), pitch: l('يجد العناوين والأوصاف والصور الناقصة ويصلحها دفعة واحدة', 'Finds missing titles, descriptions and alt text and fixes them in bulk'),
    permissions: [l('قراءة وتعديل بيانات SEO للمنتجات والصفحات', 'Read and edit SEO data for products and pages')], storeEffects: [] },
  { id: 'health', cat: 'insight', name: l('فحص المتجر', 'Store check-up'), pitch: l('تقرير جاهزية المتجر بخطوات إصلاح مرتبة بالأثر', 'A store readiness report with fixes ranked by impact'),
    permissions: [l('قراءة إعدادات المتجر ومنتجاته', 'Read store settings and products')], storeEffects: [] },
  { id: 'barcodes', cat: 'ops', name: l('ملصقات الباركود والأسعار', 'Barcode & price labels'), pitch: l('طباعة ملصقات باركود وأسعار للمنتجات والمتغيرات', 'Print barcode and price labels for products and variants'),
    permissions: [l('قراءة المنتجات والمخزون', 'Read products and stock')], storeEffects: [] },
  { id: 'purchase', cat: 'ops', name: l('طلبات الشراء من الموردين', 'Supplier purchase orders'), pitch: l('اقتراح كميات إعادة الطلب وإرسال طلب شراء ثم استلامه للمخزون', 'Suggested reorder quantities, a purchase order, and receiving into stock'),
    permissions: [l('قراءة المبيعات والمخزون', 'Read sales and stock'), l('إضافة الكميات الواردة للمخزون', 'Add incoming stock')], storeEffects: [] },
  { id: 'reports', cat: 'insight', name: l('تقارير مجدولة', 'Scheduled reports'), pitch: l('ملخص يومي أو أسبوعي بالبريد بالأرقام التي تهمك', 'A daily or weekly email with the numbers you care about'),
    permissions: [l('قراءة الطلبات والمال والمخزون', 'Read orders, money and stock')], storeEffects: [] },
  { id: 'backup', cat: 'ops', name: l('نسخة احتياطية للمتجر', 'Store backup'), pitch: l('تنزيل نسخة كاملة من منتجاتك وعملائك وطلباتك متى شئت', 'Download a full copy of products, customers and orders any time'),
    permissions: [l('قراءة كل بيانات المتجر', 'Read all store data')], storeEffects: [] },
  { id: 'hours', cat: 'ops', name: l('ساعات العمل والإجازات', 'Hours & holidays'), pitch: l('رسالة للعملاء وقبول أو إيقاف الطلبات في الإجازات', 'A shopper message and order acceptance during holidays'),
    permissions: [l('عرض رسالة في المتجر وتعديل قبول الطلبات', 'Show a store message and change order acceptance')], storeEffects: [l('شريط «نحن في إجازة حتى…» وتوقيت التجهيز', 'A “We’re away until…” bar and dispatch timing')] },
  { id: 'webhooks', cat: 'insight', name: l('الويب هوك للمطورين', 'Webhooks for developers'), pitch: l('أرسل أحداث المتجر لأنظمتك مع سجل وإعادة محاولة', 'Send store events to your systems with a log and retries'),
    permissions: [l('إرسال بيانات الأحداث للعناوين التي تحددها', 'Send event data to addresses you set')], storeEffects: [] },
  // ---- From the top-100 review: services merchants install most that LAK did not cover yet ----
  { id: 'heatmap', cat: 'insight', name: l('سلوك الزوار', 'Visitor behaviour'), pitch: l('خرائط النقر وعمق التمرير وتسلسل الجلسات لتعرف أين يتعثر الزائر', 'Click maps, scroll depth and session trails to see where visitors get stuck'),
    permissions: [l('تسجيل النقرات والتمرير في صفحات المتجر دون بيانات شخصية', 'Record clicks and scrolling on store pages, without personal data')], storeEffects: [l('لا يظهر شيء للزائر؛ تُخفى الحقول المكتوبة', 'Nothing shows to visitors; typed fields are masked')] },
  { id: 'tags', cat: 'insight', name: l('الوسوم وإثبات الملكية', 'Tags & site verification'), pitch: l('أثبت ملكية متجرك لـ Google وBing وغيرها وأضف وسوم التحويل بلا برمجة', 'Verify your store with Google, Bing and others and add conversion tags without code'),
    permissions: [l('إضافة وسوم إلى رأس صفحات المتجر', 'Add tags to the head of store pages')], storeEffects: [l('وسوم meta للتحقق ووسوم تحويل في صفحات المتجر', 'Verification meta tags and conversion tags on store pages')] },
  { id: 'aibot', cat: 'messages', name: l('مساعد الرد الآلي', 'Auto-reply assistant'), pitch: l('يرد على «وين طلبي» وسياسات الشحن والاسترجاع ويحوّل لموظف عند الحاجة', 'Answers “where is my order”, shipping and returns, and hands over to a person when needed'),
    permissions: [l('قراءة الطلبات وحالة الشحن', 'Read orders and shipping status'), l('الرد في الدردشة وتحويل المحادثة لصندوق الخدمة', 'Reply in chat and hand conversations to the inbox')], storeEffects: [l('ردود فورية في دردشة المتجر', 'Instant replies in the store chat')] },
  { id: 'follow', cat: 'messages', name: l('أزرار التواصل والمتابعة', 'Contact & follow buttons'), pitch: l('زر عائم بقنواتك (واتساب، اتصال، إنستغرام، تيك توك…) وقسم «تابعنا»', 'A floating button with your channels (WhatsApp, call, Instagram, TikTok…) and a “Follow us” section'),
    permissions: [l('إضافة زر وقسم في المتجر', 'Add a button and a section to the store')], storeEffects: [l('زر تواصل عائم وقسم «تابعنا» في التذييل', 'A floating contact button and a “Follow us” footer section')] },
  { id: 'dropship', cat: 'ops', name: l('استيراد المنتجات من الموردين', 'Supplier product import'), pitch: l('استورد منتجات المورد بقاعدة تسعير، وحوّل الطلبات المدفوعة له تلقائيًا', 'Import supplier products with a pricing rule and forward paid orders to the supplier'),
    permissions: [l('إنشاء منتجات ومسودات', 'Create products and drafts'), l('إنشاء طلبات شراء للمورد من الطلبات المدفوعة', 'Create supplier purchase orders from paid orders')], storeEffects: [] },
  { id: 'businessmail', cat: 'ops', name: l('بريد باسم متجرك', 'Email on your domain'), pitch: l('سجلات DNS الصحيحة لمزوّد بريدك وفحص مباشر أنها تعمل', 'The right DNS records for your mail provider and a live check that they work'),
    permissions: [l('قراءة نطاق المتجر', 'Read the store domain'), l('سؤال خادم DNS العام (dns.google) من متصفحك عند الفحص', 'Ask public DNS (dns.google) from your browser when you check'), l('تحتاج حسابًا لدى مزوّد البريد (Google أو Microsoft أو Zoho)', 'You need an account with the mail provider (Google, Microsoft or Zoho)')], storeEffects: [] },
  { id: 'locator', cat: 'ops', name: l('فروعنا ونقاط الاستلام', 'Branches & pickup points'), pitch: l('صفحة فروع بالخريطة والأوقات وأقرب فرع للعميل', 'A branches page with maps, hours and the nearest branch to the shopper'),
    permissions: [l('إنشاء صفحة في متجرك', 'Create a page in your store')], storeEffects: [l('صفحة «فروعنا» وأقرب فرع حسب موقع العميل بإذنه', 'A “Our branches” page and the nearest branch with the shopper’s permission')] },
  { id: 'wheel', cat: 'conversion', name: l('عجلة الجوائز', 'Prize wheel'), pitch: l('عجلة بجوائز حقيقية ونِسب معلنة، وكوبون فريد لكل فائز', 'A wheel with real prizes and stated odds, and a unique coupon per winner'),
    permissions: [l('إنشاء كوبونات', 'Create coupons'), l('جمع البريد أو الجوال بموافقة', 'Collect email or mobile with consent')], storeEffects: [l('نافذة العجلة حسب الشروط التي تحددها', 'The wheel pop-up under the conditions you set')] },
  { id: 'push', cat: 'messages', name: l('إشعارات المتصفح', 'Browser notifications'), pitch: l('اشتراك الزائر بإشعارات المتصفح وحملات للمشتركين', 'Visitors subscribe to browser notifications; you send campaigns to subscribers'),
    permissions: [l('طلب إذن الإشعارات من الزائر', 'Ask visitors for notification permission'), l('إرسال إشعارات للمشتركين', 'Send notifications to subscribers')], storeEffects: [l('طلب اشتراك لطيف بعد تفاعل الزائر', 'A gentle subscribe prompt after the visitor engages')] },
  { id: 'spin360', cat: 'conversion', name: l('عرض المنتج 360°', '360° product view'), pitch: l('اسحب لتدوير المنتج من كل الزوايا بصور تصوّرها بجوالك', 'Drag to turn the product all the way round, from photos taken on your phone'),
    permissions: [l('إضافة صور للمنتجات', 'Add product images')], storeEffects: [l('عارض 360° في صفحة المنتج', 'A 360° viewer on the product page')] },
  { id: 'colorimages', cat: 'conversion', name: l('صور حسب اللون', 'Images by colour'), pitch: l('عند اختيار اللون تظهر صوره فقط', 'Choosing a colour shows only its photos'),
    permissions: [l('ربط صور المنتج بألوانه', 'Link product photos to colours')], storeEffects: [l('معرض الصور يتبع اللون المختار', 'The gallery follows the chosen colour')] },
  { id: 'wishlist', cat: 'conversion', name: l('قائمة الأمنيات للزوار', 'Guest wishlist'), pitch: l('حفظ المنتجات بلا تسجيل، وتنبيه أصحابها عند نزول السعر أو التوفر', 'Save products without an account, and alert wishers on a price drop or restock'),
    permissions: [l('حفظ قائمة في متصفح الزائر', 'Keep a list in the visitor’s browser'), l('إرسال تنبيه لمن وافق', 'Alert those who opted in')], storeEffects: [l('زر القلب للزوار وصفحة «أمنياتي»', 'A heart button for guests and a “My wishlist” page')] },
  // ---- From apps ranked 101–200 ----
  { id: 'smartsearch', cat: 'conversion', name: l('البحث الذكي', 'Smart search'), pitch: l('بحث يفهم الأخطاء الإملائية والمرادفات واللهجة، مع اقتراحات فورية', 'Search that handles typos, synonyms and dialect, with instant suggestions'),
    permissions: [l('قراءة المنتجات', 'Read products'), l('تسجيل كلمات البحث دون بيانات شخصية', 'Log search terms without personal data')], storeEffects: [l('اقتراحات فورية ونتائج أدق في بحث المتجر', 'Instant suggestions and better results in store search')] },
  { id: 'swatches', cat: 'conversion', name: l('ربط المنتجات كألوان', 'Linked colour swatches'), pitch: l('اربط منتجات منفصلة لتظهر كخيارات ألوان في صفحة كل منها', 'Link separate products so each shows the others as colour swatches'),
    permissions: [l('قراءة المنتجات وتجميعها', 'Read and group products')], storeEffects: [l('دوائر ألوان تنقل بين المنتجات المرتبطة', 'Colour dots that move between linked products')] },
  { id: 'videoshop', cat: 'conversion', name: l('فيديوهات وقصص للتسوق', 'Shoppable videos & stories'), pitch: l('فيديوهات قصيرة مرتبطة بالمنتجات في الرئيسية وصفحة المنتج', 'Short videos linked to products on the home and product pages'),
    permissions: [l('رفع فيديوهات وربطها بالمنتجات', 'Upload videos and link them to products')], storeEffects: [l('شريط قصص وفيديو بزر «أضف للسلة»', 'A stories strip and videos with “Add to bag”')] },
  { id: 'zoom', cat: 'conversion', name: l('تكبير صور المنتج', 'Product image zoom'), pitch: l('عدسة تكبير على الكمبيوتر وتكبير بالإصبعين على الجوال', 'A zoom lens on desktop and pinch-to-zoom on mobile'),
    permissions: [l('تعديل معرض صور المنتج', 'Change the product gallery')], storeEffects: [l('تكبير صور المنتج', 'Zoom on product images')] },
  { id: 'subscribe', cat: 'conversion', name: l('الاشتراك في المنتجات', 'Product subscriptions'), pitch: l('اشترِ واشترك: طلب يتكرر كل فترة بخصم، والعميل يتحكم فيه', 'Subscribe & save: a repeat order every period at a discount, under the shopper’s control'),
    permissions: [l('إنشاء طلبات متكررة', 'Create repeat orders'), l('تذكير العميل قبل كل تجديد', 'Remind the shopper before each renewal')], storeEffects: [l('خيار «اشترك ووفّر» في صفحة المنتج وإدارة الاشتراك في حسابي', 'A “Subscribe & save” option and subscription management in My account')] },
  { id: 'goldprice', cat: 'ops', name: l('تسعير الذهب اليومي', 'Daily gold pricing'), pitch: l('أدخل سعر الغرام مرة، وتتحدث أسعار كل القطع حسب الوزن والعيار والمصنعية', 'Enter the gram price once and every piece reprices by weight, karat and making charge'),
    permissions: [l('تعديل أسعار المنتجات', 'Change product prices')], storeEffects: [l('أسعار القطع محدّثة بسعر اليوم', 'Piece prices at today’s rate')] },
  { id: 'drivers', cat: 'ops', name: l('مناديب التوصيل', 'Delivery drivers'), pitch: l('وزّع الطلبات على مناديبك وتابع التسليم والمبالغ المحصّلة', 'Assign orders to your own drivers and track delivery and cash collected'),
    permissions: [l('قراءة الطلبات وتحديث حالة الشحن', 'Read orders and update shipping status')], storeEffects: [] },
  { id: 'contactform', cat: 'messages', name: l('نماذج التواصل', 'Contact forms'), pitch: l('نموذج تواصل بحقولك يصل لصندوق خدمة العملاء', 'A contact form with your fields that lands in the service inbox'),
    permissions: [l('إنشاء صفحة في متجرك', 'Create a page in your store'), l('فتح حالات في صندوق الخدمة', 'Open inbox cases')], storeEffects: [l('صفحة «تواصل معنا» بنموذجك', 'A “Contact us” page with your form')] },
  { id: 'sidecart', cat: 'conversion', name: l('السلة الجانبية', 'Side cart'), pitch: l('سلة تنزلق من الجانب بعد الإضافة مع تقدّم الشحن المجاني واقتراحات', 'A cart that slides in after adding, with free-shipping progress and suggestions'),
    permissions: [l('تعديل تجربة الإضافة للسلة', 'Change the add-to-bag experience')], storeEffects: [l('درج سلة جانبي', 'A side cart drawer')] },
  { id: 'watermark', cat: 'ops', name: l('العلامة المائية للصور', 'Image watermark'), pitch: l('ضع شعارك أو اسم متجرك على صور المنتجات دفعة واحدة مع حفظ الأصل', 'Put your logo or store name on product photos in bulk, keeping the originals'),
    permissions: [l('تعديل صور المنتجات', 'Edit product images')], storeEffects: [l('صور المنتجات بعلامتك المائية', 'Product photos with your watermark')] },
  { id: 'tryon', cat: 'conversion', name: l('التجربة الافتراضية', 'Virtual try-on'), pitch: l('عملاؤك يجرّبون المكياج والعدسات الملونة والنظارات على وجوههم بالكاميرا قبل الشراء، وكل شيء على أجهزتهم', 'Shoppers try make-up, coloured lenses and glasses on their own face with the camera before buying, all on their device'),
    permissions: [l('قراءة المنتجات وخياراتها وألوان درجاتها', 'Read products, their options and shade colours'), l('تشغيل كاميرا العميل بعد موافقته فقط، على جهازه، دون رفع أو حفظ أي صورة', 'Use the shopper’s camera only after they agree, on their device, without uploading or saving any picture')],
    storeEffects: [l('زر «جرّبيه على وجهك» في صفحة المنتج وعلى البطاقات', 'A «Try it on» button on product pages and cards'), l('نافذة تجربة بالكاميرا أو بصورة، مع مقارنة قبل وبعد', 'A try-on window with the camera or a photo, with before/after')] },
];

export const freeAppById = (id: string) => FREE_APPS.find((a) => a.id === id);

export interface Installed { on: boolean; installedAt: string; settings: Record<string, unknown> }
/** Installed free apps and their settings (session, simulated). Each app reads/writes its own `settings` object. */
export const freeAppsStore = createStore.key('dashboard.freeApps')<Partial<Record<FreeAppId, Installed>>>(() => ({}));

export const isOn = (s: Partial<Record<FreeAppId, Installed>>, id: FreeAppId) => !!s[id]?.on;
export function appSettings<T extends Record<string, unknown>>(s: Partial<Record<FreeAppId, Installed>>, id: FreeAppId, defaults: T): T {
  return { ...defaults, ...((s[id]?.settings as Partial<T>) ?? {}) };
}
export function saveAppSettings(id: FreeAppId, patch: Record<string, unknown>) {
  freeAppsStore.set((s) => (s[id] ? { ...s, [id]: { ...s[id]!, settings: { ...s[id]!.settings, ...patch } } } : s));
}
