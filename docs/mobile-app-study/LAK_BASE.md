# تطبيق التاجر للجوال — وش عندنا داخل «لك» وكيف نبنيه

> دراسة قراءة فقط (2026-12-16). ما تغيّر أي ملف مصدر. المسارات بالإنجليزي، والمسار يعني `#/dashboard/<…>` إلا إذا ذُكر غيره.
> اللقطات: `/tmp/claude-0/-home-user/7536aa9b-f02c-5949-a16d-47d1ee073bf7/scratchpad/mobile-study/` (مجلد مؤقت، ينمسح مع تنظيف الجلسة).

## الخلاصة في سطور
- المعاينة الحالية **واجهة أمامية فقط**. كل البيانات تجريبية في `createStore.key` (`src/core/store.ts`)، ونسختها في sessionStorage/localStorage لكل نسخة بناء. **ما فيه خادم ولا API ولا دخول حقيقي.** أي تطبيق جوال حقيقي يحتاج Backend أولًا.
- منطق التاجر مفصول بشكل ممتاز: `src/surfaces/merchant/*.ts` (≈11 ألف سطر، منها 30 ملف منطق بدون React) و`src/surfaces/dashboard/*/model.ts`. كلها دوال نقية ومعها اختبارات. شغّلت اختبارات الطلبات والمخزون والصندوق ومركز العمل والتاجر: **31 ملف، 340 اختبار، كلها ناجحة**.
- اللوحة الجديدة `#/dashboard` **متجاوبة أصلًا مع الجوال**: فيها شريط سفلي (`shell-tools.tsx:62`، `md:hidden` + `safe-area-inset-bottom`)، ونوافذ تطلع من تحت (bottom sheet)، و**ما فيه تمرير أفقي** في أي شاشة فحصتها بمقاس 390.
- «صانع التطبيقات» (App Maker) الموجود هو تطبيق **للمتسوّق** باسم متجر التاجر. **مو** تطبيق التاجر. لا تخلط بينهم.
- الحاوية هنا ما تقدر تبني iOS (ما فيه macOS ولا Xcode). وما تقدر تبني APK لأندرويد، لأن `dl.google.com` محجوب (403)، وهذا الموقع اللي تنزل منه أدوات Android SDK.

---

## 1) جرد قدرات التاجر المهمة على الجوال

العمود «قابل لإعادة الاستخدام» يعني: هل المنطق دوال نقية مع اختبارات (✅)، أو جزئيًا (◐)، أو مربوط بشاشات اللوحة (✖).
عمود «الحالة» يعني: حقيقي (يشتغل فعلًا في المتصفح)، أو محاكاة (بيانات تجريبية بدون اتصال خارجي).

| المجال | المسار | الملفات الأساسية | المنطق / المخزن | قابل لإعادة الاستخدام | الحالة |
|---|---|---|---|---|---|
| **الطلبات والتجهيز** | `orders` · `orders/<ref>` · `orders/new` · `orders/pick` · `orders/print` · `orders/import` · `orders/<ref>/edit` | `dashboard/orders/{list,detail,fulfil,bulk,pick,print,edit}.tsx` | `merchant/domain.ts` (`Order`، `VIEWS`، `canFulfil`، `bulkReasons`)، `merchant/ops.ts` 1031 سطر (`fulfilEffects`، `markShipped`، `markDelivered`، `cancelPlan`، `cancelOrder`)، `dashboard/orders/model.ts` 688 سطر + `pick-model`/`edit-model`/`substatus-model`/`bulk-more-model`، المخزن `ordersStore` (`merchant/stores.ts:20`) | ✅ (6 ملفات اختبار في orders + `ops.test.ts`) | محاكاة: الناقل والملصق والتتبع تجريبية («ناقل تجريبي أ/ب»، شارة «محاكاة») |
| **المرتجعات والاسترجاع** | `orders/returns` · `orders/returns/<id>` | `orders/returns.tsx`، `refund.tsx` | `ops.ts` (`RETURN_STAGES`، `openReturn`، `validateReturnLines`، `returnableQty`، `refundableNow`)، `wallet.ts` (`refundToWallet`)، `finance.ts` (`refundTx`) | ✅ | محاكاة: ما فيه بوابة دفع فعلية، الاسترجاع قيد في الذاكرة فقط |
| **المنتجات** | `products` · `products/<id>` + التصنيفات والمجموعات والعلامات والخيارات | `dashboard/products/*.tsx` (≈4.8 ألف سطر) | `merchant/catalog.ts` 725، `catalog-extras.ts` 789، `variant-options.ts`، `dashboard/products/model.ts` 993، `productsStore` | ✅ (6 اختبارات + catalog/variant) | محاكاة. الصور من `public/products` |
| **المخزون** | `inventory` (`levels`، `low`، `transfers`، `log`، `types`) | `dashboard/inventory/{count,transfer,threshold,locations}.tsx` | `merchant/inventory.ts` 424 (`adjust`، `sendTransfer`، `receiveTransfer`، `lowStock`، `syncStockAlerts`)، `levelsStore`، `transfersStore` | ✅ | محاكاة. الجرد يدوي، **ما فيه مسح باركود بالكاميرا** |
| **العملاء** | `customers` · `customers/<id>` | `dashboard/customers/{activity,segments,wallet-card}.tsx` | `dashboard/customers/model.ts` 333، `merchant/workspace.ts` (`Customer`)، `customersStore` | ✅ | محاكاة |
| **صندوق الخدمة والمحادثات** | `inbox` · `inbox/<id>` | `dashboard/inbox/{list,case,modals}.tsx` | `merchant/inbox.ts` 328 (`sla`، `replyCase`، `assignCase`، `escalate`، `fillCanned`)، `dashboard/inbox/model.ts` | ✅ | محاكاة: الرد ما يوصل لأي قناة. التعليق في الكود يقول: «Desktop side by side; phone list → case» |
| **التنبيهات (الجرس)** | زر الجرس في أعلى اللوحة | `dashboard/work/{bell,bell-panel}.tsx` | `dashboard/work/notify.ts` (`feed`، `isUnread`، `markSeen`) | ✅ | داخل الصفحة فقط، **ما فيه Push**. تطبيق «إشعارات المتصفح» (`apps/free/push-store.tsx`) يستخدم `Notification` الحقيقي في نفس التبويب فقط، بدون Service Worker |
| **مركز العمل «يحتاجك الآن»** | `work` (`?cat=&show=`) | `dashboard/work/{index,parts,customise}.tsx` | `dashboard/work/model.ts` (`workQueue`، `rank`، `forRole`، `snooze`، `markDone`، `reopen`)، `work/state.ts` | ✅ (اختباران). **أنسب نواة لشاشة التطبيق الأولى** | محاكاة على بيانات حقيقية من المخازن |
| **التقارير** | `analytics` (`overview`، `products`، `inventory`، `demand`، `search`، `custom`) | `analytics/{report-view,builder-view,period}.tsx` | `analytics/model.ts`، `reports.ts`، `range.ts`، `builder.ts`، `ds/chart-math.ts` | ✅ (6 اختبارات) | محسوبة من بيانات تجريبية |
| **المالية والتحويلات والمحفظة** | `finance` (`transactions`، `payouts`، `invoices`، `billing`) · `marketing/wallet` | `finance/{index,fees,issues,credit,invoices}.tsx` | `merchant/finance.ts` (`reconcile`، `moneyCards`، `checkIban`)، `dashboard/finance/model.ts` 418، `merchant/wallet.ts` 411، `financeStore` | ✅ | محاكاة: ما فيه بنك ولا تحويلات فعلية |
| **الشحن** | `settings/shipping` + محاكي «ماذا يرى العميل» | `settings/shipping*.tsx` | `settings/shipping-model.ts` (`quote`، `zoneForCity`، `warehouseFor`)، يستخدمه المتجر عبر `storefront/bridge.ts` | ✅ | محاكاة: ما فيه ربط مع شركات شحن |
| **نقطة البيع POS** | `pos` (`held`، `shift`، `sales`، `settings`) | `dashboard/pos/{register,pay,shift,sales}.tsx`، `pos/state.ts` | `merchant/pos.ts` 308 + `pos.test.ts` | ✅ للمنطق، لكن ما فيه اختبارات في مجلد اللوحة | محاكاة: جهاز الدفع والطباعة ورموز PIN («PINs stored as typed»). **ما فيه Bluetooth ولا طابعة** |
| **التسويق والكوبونات** | `marketing/{coupons,campaigns,carts,loyalty,gift-cards,reviews,affiliates,…}` | `dashboard/marketing/*.tsx` (≈5.2 ألف سطر) | `merchant/growth.ts` 1527، `marketing/model.ts` (يستخدم `createStore`)، `couponsStore`، `cartsStore` | ✅ | محاكاة: الإرسال (SMS/واتساب/إيميل) ما يطلع لأي مكان |
| **الموظفون والصلاحيات** | `settings/team` · `settings/roles` | `settings/{team,roles}.tsx` | `merchant/perms.ts` (4 أدوار: owner/fulfilment/finance/marketing، دوال `canSee`/`can`/`canSeeSettings`)، `merchant/audit.ts`، `teamStore` | ✅ (دوال صغيرة ونقية) | **الصلاحيات تُفحص في المتصفح فقط**. التعليق في `perms.ts:2-3` ينص أن الخادم لازم يطبّق نفس القواعد |
| **إعدادات المتجر** | `settings/*` (store، payments، checkout، domains، policies، notifications، verification، …) | `dashboard/settings/*.tsx` (≈5.1 ألف سطر) | `settings/model.ts` 439، `account-model`، `legal-model`، `merchant/verification.ts` | ◐ (المنطق نقي، والشاشات كثيرة وطويلة) | محاكاة |
| **ثيمات المتجر** | `storefront` (`theme`، `logo`، `font`، …) | `dashboard/storefront/{themes,sections,preview}.tsx` + 24 ثيم في `src/surfaces/storefront/themes/` | `storefront/theme.ts`، `themes/registry.ts`، `dashboard/storefront/model.ts` | ◐ (تحرير الثيمات يناسب الكمبيوتر أكثر. على الجوال يكفي النشر والمعاينة) | حقيقي داخل المعاينة: النشر يتغيّر في المتجر عبر localStorage |
| **التطبيقات المجانية (73) ومنها التجربة الافتراضية** | `apps` · `apps/free/<id>` | `dashboard/apps/free/*` (69 ملف اختبار) | سجل التطبيقات في `apps/free/registry.ts`. التجربة الافتراضية: `apps/free/tryon-model.ts` + `storefront/tryon/{engine,render,config}.ts` (MediaPipe Face Landmarker يشتغل على الجهاز، `getUserMedia`)، وثيمات `itar` (نظارات) و`mirat` (روج) | ✅ | **التجربة الافتراضية حقيقية**: الكاميرا وتتبّع الوجه شغّالة فعلًا. وكذلك باركود Code-128 حقيقي (`barcodes-model.ts`). الباقي محاكاة |
| بحث شامل / إنشاء سريع / المساعد | زر البحث وزر «أنشئ» و`assistant` | `dashboard/search.tsx`، `model/{search,create}.ts`، `assistant/model.ts` | ✅ | المساعد قواعد محلية، ما فيه ذكاء اصطناعي |

**ملاحظات على إعادة الاستخدام:**
- ملفات `merchant/*.ts` ما تستورد React أبدًا. وملفات `dashboard/*/model.ts` تستورد من `core/lang` و`ds/ui` **أنواعًا فقط** (`import type`). الاستثناء الوحيد: `marketing/model.ts` يستورد `createStore`.
- يعني هذا الكود ينتقل كما هو إلى Capacitor أو React Native، أو إلى الخادم لاحقًا.
- الربط بالحالة كله في `merchant/stores.ts`. وهذي هي الطبقة الوحيدة اللي لازم تتبدّل بعميل API.
- **مشكلة مهمة:** المعاينة فيها ست واجهات وكل وحدة لها بياناتها التجريبية المستقلة (`traceability.md:28`). مثلًا الطلب اللي ينعمل في `#/store` يوصل للوحة الجديدة عبر `storefront/bridge.ts`، لكن ما يوصل للوحة القديمة `#/merchant`. التطبيق لازم يبني على `#/dashboard` و`merchant/stores.ts` فقط.
- `src/surfaces/merchant/*.tsx` (اللوحة القديمة) والمسار `#/v2` واجهات أقدم. **لا نبني عليها.**

## 2) «صانع التطبيقات» الحالي — مو تطبيق التاجر

- `src/surfaces/appmaker/index.tsx` صار مجرد تحويل: المسار القديم `#/appmaker/...` يتحوّل إلى `#/dashboard/appmaker`.
- `src/surfaces/dashboard/appmaker/index.tsx:1-3` يقول بالنص: *«the merchant designs, previews and publishes a branded shopping app for their customers (iOS and Android). **Not an app for running the store.** Builds, signing, uploads and store reviews are simulated»*.
- يعني هو منشئ **تطبيق للمتسوّقين** باسم المتجر، وتصميمه بـ`design.tsx` وتجربته على شكل جوال `phone.tsx`. ومعه بطاقة المتجر `listing.tsx`، والنشر `publish.tsx`، والإصدارات `releases.tsx`.
- قواعده موجودة في `surfaces/appmaker/domain.ts` ومعها اختبارات: الأهلية (باقة Plus أو أعلى + إضافة مدفوعة)، ومراجعة «لك»، ومراحل البناء والتوقيع والرفع. **كلها محاكاة.**

**P05 في `docs/lak-experience/traceability.md:802-870`:**
- اسمه «Merchant Mobile App (App Maker)». المخطط يعلن 36 ميزة، وتسجيل مجموعاته يجمع 32، والمسجّل فعليًا 26.
- كل الميزات المسجّلة **للمتسوّق**: تصميم الواجهة، النشر في المتجرين، مزامنة المنتجات، Push، السلة، الولاء، قائمة الأمنيات.
- الحالة باختصار:
  - المزامنة (SYN-001/003/004) غير مبنية.
  - البناء (BLD-001..003) يحتاج Backend.
  - INA-001: *«Web preview only; no native app exists»*.
- `BP-P03-CHN-002` (السطر 669) يربط «App Maker (iOS & Android)» من قنوات البيع.
- **ما فيه في المخطط ولا في الكود أي سطر عن تطبيق جوال يستخدمه التاجر لإدارة متجره.** يعني هذا مشروع جديد، ولازم نسمّيه باسم مختلف عن «صانع التطبيقات»، مثلًا «لك للتاجر».
- وجدت ذكرًا وحيدًا قريبًا في `NEXT100_APPS.md:67`: تطبيق «طيار» للمناديب، وعندنا مقابله «مناديب التوصيل» (`apps/free/drivers*`). هذا ممكن يصير لاحقًا دورًا داخل تطبيق التاجر.

## 3) جاهزية اللوحة الحالية للجوال (فحص فعلي)

**طريقة الفحص:**
- بناء إنتاج `npx vite build` (نجح خلال 16.6 ثانية) ثم `vite preview --port 5310`.
- Playwright Chromium بمقاس 390×844، مع `isMobile` و`hasTouch`.
- وقفت السيرفر بعد الفحص.

| الشاشة | عرض الصفحة | عناصر التحكم | أصغر من 32px | خارج الشاشة | أخطاء JS |
|---|---|---|---|---|---|
| الرئيسية `#/dashboard` | **390** ✅ | 48 | 11 (أزرار «ما هذا؟» 24×24، وروابط نصية بارتفاع 18–21px) | 0 | 0 |
| الطلبات `orders` | **390** ✅ | 81 | 27 (مربعات تحديد 18×18) | 4 (داخل شريط تبويبات يتمرّر أفقيًا، وهذا مقصود) | 0 |
| تفاصيل الطلب `orders/10480` | **390** ✅ | 27 | 10 | 0 | 0 |
| المنتجات `products` | **390** ✅ | 107 | 21 (مربعات 18×18) | 16 (تبويبات تتمرّر) | 0 |
| المخزون `inventory` | **390** ✅ | 85 | 16 (مربعات 18×18) | 2 (تبويبات) | 0 |
| صندوق الخدمة `inbox` | **390** ✅ | 51 | 14 (مربعات 18×18) | 4 (تبويبات) | 0 |
| مركز العمل `work` | **390** ✅ | 66 | 8 | 2 | 0 |

**الإيجابيات:**
- شريط سفلي فيه: الرئيسية، الطلبات (مع عدّاد 18)، المنتجات، بحث، المزيد.
- الطلبات تظهر كبطاقات وليس كجدول.
- نافذة التجهيز تطلع من تحت (bottom sheet)، ومقسّمة 3 خطوات، وأزرارها 44px تقريبًا.
- يدعم الوضع الداكن وتبديل اللغة.

**الملاحظات:**
- مربعات التحديد البصرية 18px، وهذا أقل من الحد اللي توصي به Apple (44pt) وGoogle (48dp). يحتاج تكبير منطقة اللمس.
- أزرار المساعدة «ما هذا؟» 24px.
- الشريط العلوي فيه 7 أيقونات، وهذا مزدحم على شاشة الجوال.
- الصفحات طويلة: الرئيسية 3895px والمخزون 4043px. التطبيق يحتاج شاشات مختصرة أكثر.

**عدد الضغطات لتجهيز طلب جديد** (ما فيه حالة «قبول الطلب». الطلب المدفوع يدخل مباشرة في «يحتاج تجهيزًا»):
1. من الرئيسية: الطلبات (من الشريط السفلي).
2. تبويب «يحتاج تجهيزًا».
3. الطلب #10480.
4. «جهّز الطلب».
5. «راجع» (القيم الافتراضية: المستودع والكمية والناقل).
6. «أصدر الملصق». الحالة تصير «مجهّز · صدر الملصق».

**المجموع 6 ضغطات** (أو 5 لو بدأت من شاشة الطلبات).
- في التطبيق نقدر ننزّلها إلى ضغطتين أو ثلاث: الإشعار يفتح الطلب مباشرة، وزر «جهّز بالافتراضي» يوصل للمراجعة.
- اللقطات `flow-1…5.png` في مجلد اللقطات.

## 4) الخيارات التقنية لتطبيق أصلي

### ما تقدر هذي الحاوية تبنيه أو تتحقق منه (فحص `curl -I` اليوم)

| المصدر | النتيجة | الأثر |
|---|---|---|
| `registry.npmjs.org` (`@capacitor/core`، `expo`) | 200 | تثبيت حزم Capacitor وExpo ممكن |
| `maven.google.com` | 200 | مكتبات AndroidX وAndroid Gradle Plugin متوفرة |
| `services.gradle.org` | 200 | Gradle متوفر. وموجود محليًا: Gradle 8.14.3 + OpenJDK 21 |
| `repo.maven.apache.org` | 200 | — |
| **`dl.google.com`** | **403 محجوب** | ما نقدر ننزّل Android SDK (platforms وbuild-tools وplatform-tools)، و`sdkmanager` غير موجود. **النتيجة: ما نقدر نبني APK/AAB ولا نشغّل محاكي أندرويد هنا** |
| `expo.dev` | 403 محجوب | ما نقدر نشغّل بناء EAS السحابي من هنا (والأغلب أن `api.expo.dev` محجوب أيضًا، ما جربته) |
| `api.adoptium.net` | 403 | ما يأثر، JDK 21 موجود |

- **iOS:** يحتاج macOS + Xcode، وهذي الحاوية Linux. ما نقدر نبني ولا نوقّع ولا نشغّل المحاكي.
- **الممكن هنا:** نبني ونختبر **الويب** نفسه (واجهة الجوال + PWA) بـ Playwright بمقاسي 390 و1280، ونشغّل vitest، ونجهّز مشروع Capacitor أو Expo **كملفات**. أما بناء التطبيق الفعلي فيكون في CI خارجي:
  - GitHub Actions على `macos-latest` و`ubuntu`، أو
  - EAS Build، أو
  - Codemagic أو Bitrise.

### (أ) Capacitor يغلّف واجهة جوال خاصة من نفس الكود
- **إعادة الاستخدام:** الأعلى. نفس React وTailwind و`ds/` ومنطق `merchant/*`. نضيف مدخلًا جديدًا مثل `src/surfaces/merchant-app/` (بدون أي من الواجهات الست) بشاشات مختصرة، ونستخدم نفس `model.ts`.
- **المزايا الأصلية:**
  - إشعارات Push عبر `@capacitor/push-notifications` (APNs وFCM).
  - الكاميرا والباركود عبر ML Kit (إضافة مجتمعية مثل `@capacitor-mlkit/barcode-scanning`).
  - Face ID عبر إضافة Biometric.
  - الطباعة بالبلوتوث عبر إضافات BLE مجتمعية (جودتها متفاوتة).
  - الودجتس وLive Activities ما تجي جاهزة. لازم كود Swift/WidgetKit وKotlin/Glance مكتوب يدويًا داخل المشروع الأصلي، والبيانات تنتقل عبر App Groups.
- **المخاطر:**
  - Apple، الإرشاد **4.2 (Minimum Functionality)**: يرفض التطبيق اللي هو «موقع ملفوف». نخفف الخطر بواجهة مصممة للتطبيق، مع Push أصلي، ومسح باركود، وFace ID، وعمل بدون اتصال لقائمة الطلبات. ولا نحمّل الموقع من رابط بعيد، الملفات تكون مضمّنة داخل التطبيق.
  - الأداء مقبول لتطبيق إداري.
  - حجم الكود اليوم كبير (حزمة التسويق 282KB). التطبيق يحتاج حزمة أصغر.
- **الحكم:** أسرع طريق لتطبيق متكامل، والأنسب لفريق يكتب React للويب.

### (ب) Expo / React Native ويشارك المنطق النقي فقط
- **إعادة الاستخدام:**
  - المنطق ينتقل كما هو: `merchant/*.ts` و`dashboard/*/model.ts`، ومعها vitest.
  - **الواجهة لازم تنكتب من جديد**: Tailwind v4 و`ds/` و`lucide-react` كلها للويب. البدائل NativeWind و`lucide-react-native`.
  - تقديري: 30–40% من الجهد تبقى في الواجهة.
- **المزايا الأصلية:** الأفضل بين الخيارات. `expo-notifications`، `expo-camera` (يمسح الباركود)، `expo-local-authentication` (Face ID)، `expo-widgets` و`expo-apple-targets` للودجت، وLive Activities بوحدة أصلية. الإحساس والأداء أصليان.
- **المخاطر:**
  - خطر 4.2 أقل.
  - نصير نصون شيفرتين للواجهة.
  - تحديث الكود عن بعد (OTA) عبر EAS Update مسموح بشروط Apple.
  - الحاوية هنا ما توصل إلى `expo.dev`.
- **الحكم:** الأفضل على المدى الطويل لو الهدف «أعلى جودة» ومزايا مثل الودجت وLive Activities. لكنه أبطأ وأغلى.

### (ج) PWA قابل للتثبيت أولًا
- **المطلوب:** Web App Manifest + Service Worker. **الحاليًا ما فيه أي واحد منهم** (ما فيه manifest في `index.html` و`public/`، ولا `serviceWorker`).
- **إعادة الاستخدام:** شبه كاملة، لأن `#/dashboard` متجاوب أصلًا.
- **المزايا:**
  - Web Push على iOS من نسخة 16.4، لكن **فقط بعد ما المستخدم يضيف التطبيق للشاشة الرئيسية**.
  - Android يدعمها كاملة.
  - ما فيه ودجت ولا Live Activities ولا Face ID أصلي (فيه WebAuthn/Passkeys بديلًا).
  - مسح الباركود عبر `BarcodeDetector`: موجود في Chrome على أندرويد، وغير موجود في Safari.
  - ما فيه بلوتوث على iOS.
- **المخاطر:** ما يظهر في المتاجر. وتجربة التثبيت على iOS ضعيفة.
- **الحكم:** ممتاز كمرحلة صفر للتجربة، ونقدر نختبره كاملًا هنا. لكنه ما يلبّي «تطبيق آيفون وأندرويد» بالمعنى اللي يقصده المالك.

### مقارنة سريعة

| | Capacitor | Expo/RN | PWA |
|---|---|---|---|
| إعادة استخدام الواجهة | عالية | منخفضة | كاملة |
| إعادة استخدام المنطق | كاملة | كاملة | كاملة |
| Push (APNs/FCM) | ✅ | ✅ | ◐ (iOS بعد التثبيت فقط) |
| ودجت / Live Activities | ◐ كود أصلي يدوي | ✅ (أسهل) | ✖ |
| باركود / Face ID / بلوتوث | ✅ عبر إضافات | ✅ | ◐ / ✖ / ✖ على iOS |
| خطر رفض Apple 4.2 | متوسط (ينحل بالتصميم) | منخفض | لا ينطبق |
| يُبنى في هذي الحاوية | ✖ (`dl.google.com`، ما فيه Xcode) | ✖ | ✅ |

### متطلبات على المالك (بدونها ما فيه تطبيق في المتاجر)
1. **Backend حقيقي و API:** دخول التاجر وموظفيه، وصلاحيات تُطبّق على الخادم (`perms.ts`)، وطلبات ومخزون حقيقية، وWebhooks للطلب الجديد. **المعاينة ما فيها أي شي من هذا.** وهذا أكبر بند وأول بند.
2. **Apple Developer Program:** 99$ سنويًا، والأفضل حساب **منظمة** برقم D-U-N-S باسم الشركة. ومعه App Store Connect، ومفتاح APNs (.p8).
3. **Google Play Console:** 25$ مرة واحدة، حساب منظمة. الحسابات الشخصية الجديدة تحتاج اختبارًا مغلقًا مع مختبرين لمدة 14 يومًا. ومعه مشروع Firebase لـFCM.
4. سياسة خصوصية، وتصنيف المحتوى، و**حساب تجريبي للمراجعين** (Apple تطلبه للتطبيقات اللي فيها دخول)، وزر حذف الحساب من داخل التطبيق (إلزامي في Apple).
5. اسم التطبيق وهويته وأيقونته. نقترح اسمًا مختلفًا عن «صانع التطبيقات».
6. خدمة إرسال الإشعارات من الخادم، مع تحديد الأحداث: طلب جديد، فشل دفع، مخزون منخفض، رسالة عميل، مرتجع.
7. بيئة بناء: Mac أو CI سحابي فيه macOS، وحسابات التوقيع.

## 5) التوصية: مسار على مراحل

**المرحلة 0 — نقدر نبنيها ونختبرها في المعاينة الحين (بدون حسابات):**
- واجهة جديدة `#/merchant-app` (أو `src/surfaces/merchant-app/`) مصممة للجوال فقط، على `merchant/stores.ts` و`*/model.ts` الحالية:
  - شاشة «يحتاجك الآن» من `work/model.ts`.
  - قائمة الطلبات وتفاصيل الطلب وتجهيز بضغطتين.
  - المرتجعات.
  - المخزون مع تعديل سريع وتنبيه النقص.
  - صندوق الخدمة.
  - ملخص المبيعات والتحويلات.
  - الإشعارات من `notify.ts`.
  - الأدوار من `perms.ts` (عامل التجهيز يشوف التجهيز فقط).
- تكبير مناطق اللمس إلى 44px، وتطبيق مبدأ «إجراء واحد في كل شاشة».
- إضافة PWA: Manifest + Service Worker، مع cache للقراءة بدون اتصال، وWeb Push تجريبي على نفس الجهاز.
- طبقة `api/` كواجهة مجردة (interface) تنفّذها المخازن الحالية الحين، وتتبدّل بعميل HTTP لاحقًا بدون ما نلمس الشاشات.
- الاختبار: vitest + Playwright بمقاسي 390 و1280 + لقطات وفيديو للرحلة.

**المرحلة 1 — قرار المالك:**
- نختار Capacitor (نوصي به للسرعة وإعادة استخدام الواجهة) أو Expo (لو الأولوية ودجت وLive Activities وإحساس أصلي كامل).
- نفتح حسابات Apple وGoogle وFirebase.
- نجهّز CI للبناء:
  - GitHub Actions بـ macOS لـiOS، وUbuntu مع Android SDK لأندرويد. **ما يشتغل داخل هذي الحاوية.**
  - أو نطلب إضافة `dl.google.com` لشبكة البيئة عشان نبني APK تجريبي هنا. iOS يبقى خارجها في كل الأحوال.

**المرحلة 2 — Backend (شرط قبل أي نشر):**
- API للتاجر، ودخول، وصلاحيات على الخادم، وأحداث Webhook، وخدمة Push.
- بدونها التطبيق يعرض بيانات تجريبية فقط، **ويُرفض في المراجعة**.

**المرحلة 3 — مزايا أصلية:**
- مسح باركود للجرد والتجهيز.
- Face ID.
- ودجت «طلبات اليوم والمبيعات».
- Live Activity لطلب قيد التوصيل.
- طباعة ملصقات بالبلوتوث.
- بعدها: اختبار TestFlight والاختبار المغلق في Google Play، ثم النشر.

**القيود وما لم يُختبر:**
- ما بنيت ولا شغّلت أي تطبيق أصلي. السبب: ما فيه Xcode، و`dl.google.com` محجوب.
- فحص الجوال كان على Chromium بمقاس 390، وما جربته على Safari أو WebKit.
- منطقة اللمس الفعلية لمربعات التحديد (لو كانت داخل label أكبر منها) ما قستها، قست الحجم البصري فقط.
- ما فحصت شاشات المالية وPOS والإعدادات بمقاس الجوال.
