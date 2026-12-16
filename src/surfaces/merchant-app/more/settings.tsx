// Settings (`#/m/settings`): language, light/dark (the `lak.theme` preference the dashboard uses), which alerts reach
// the phone (`notifPrefs`) and the system permission, install to the home screen (Android prompt / iPhone steps),
// links to the store, the dashboard, themes and virtual try-on, and an honest «about» for this preview.
import { useEffect, useState, type ReactNode } from 'react';
import { BellRing, Camera, Download, ExternalLink, LayoutDashboard, Palette, Share, Smartphone, SquarePlus, Store } from 'lucide-react';
import { useLang } from '../../../core/lang';
import type { Route } from '../../../core/router';
import { Badge, cn, useTx } from '../../../ds/ui';
import { Switch, useToast } from '../../../ds/kit';
import { askNotifications, installStore, isIOS, isStandalone, notifPermission, notifPrefs, type MNotice } from '../pwa';
import { List, Page, Row, Section, TopBar } from '../kit';
import { setThemePref, themePref, type ThemePref } from './theme';
import { backToMore } from './ui';
import { isNative, nativeCheckPermission } from '../native';

function Choice<T extends string>({ value, onChange, options, label, name }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; name: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('grid gap-1 rounded-2xl bg-surface-2 p-1', options.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} data-m-choice={`${name}:${o.value}`}
          className={cn('min-h-11 rounded-xl text-[15px] font-semibold', value === o.value ? 'bg-surface text-fg shadow-sm' : 'text-muted')}>{o.label}</button>
      ))}
    </div>
  );
}

const ic = (n: ReactNode) => <span className="grid size-10 place-items-center rounded-xl bg-brand-500/10 text-brand-700 dark:text-brand-300">{n}</span>;

export default function Settings(_: { route: Route }) {
  const tx = useTx();
  const { lang, setLang } = useLang();
  const toast = useToast();
  const theme = themePref.use();
  const prefs = notifPrefs.use();
  const install = installStore.use();
  const [perm, setPerm] = useState(notifPermission);
  const native = isNative();
  useEffect(() => { if (native) void nativeCheckPermission().then(setPerm).catch(() => undefined); }, [native]);
  const standalone = isStandalone();
  const ios = isIOS();
  const KINDS: { k: MNotice['kind']; label: string; sub: string }[] = [
    { k: 'order', label: tx('طلب جديد ويحتاج تأكيد', 'New order / needs confirming'), sub: tx('مع زري «أكّد» و«افتح»', 'With “Confirm” and “Open” buttons') },
    { k: 'cod', label: tx('الدفع عند الاستلام', 'Cash on delivery'), sub: tx('تأكيد طلبات الاستلام والتحصيل', 'Confirming and collecting COD orders') },
    { k: 'chat', label: tx('رسائل العملاء', 'Customer messages'), sub: tx('حالة جديدة أو اقتراب مهلة الرد', 'New case or reply time running out') },
    { k: 'stock', label: tx('المخزون المنخفض', 'Low stock'), sub: tx('عند وصول صنف لحد التنبيه', 'When a SKU reaches its alert level') },
    { k: 'money', label: tx('المال والتحويلات', 'Money & payouts'), sub: tx('تحويل وصل أو مشكلة تسوية', 'Payout arrived or a settlement issue') },
    { k: 'shipping', label: tx('الشحن', 'Shipping'), sub: tx('تعثّر شحنة أو رد شركة الشحن', 'A stuck parcel or a carrier answer') },
    { k: 'system', label: tx('النظام', 'System'), sub: tx('تنبيهات الحساب والمتجر', 'Account and store alerts') },
  ];
  const enable = async () => {
    const r = await askNotifications();
    setPerm(r);
    toast({ tone: r === 'granted' ? 'ok' : 'info', text: r === 'granted' ? tx('تم: تصلك الإشعارات على هذا الجهاز', 'Done: alerts reach this device') : r === 'denied' ? (native ? tx('رُفضت الإشعارات؛ فعّلها من إعدادات الجوال ← التطبيقات ← لك التاجر', 'Notifications were blocked; allow them in the phone’s Settings → Apps → LAK Merchant') : tx('رُفضت الإشعارات؛ فعّلها من إعدادات المتصفح للموقع', 'Notifications were blocked; allow them in the browser’s site settings')) : r === 'unsupported' ? tx('هذا المتصفح لا يدعم الإشعارات', 'This browser does not support notifications') : tx('لم يُختر شيء بعد', 'No choice made yet') });
  };
  const doInstall = async () => {
    if (!install) return;
    await install.prompt();
    const r = await install.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
    installStore.set(null);
    toast({ tone: r.outcome === 'accepted' ? 'ok' : 'info', text: r.outcome === 'accepted' ? tx('ثُبّت التطبيق على الشاشة الرئيسية', 'Installed on the home screen') : tx('لم يُثبَّت؛ تقدر تثبّته لاحقًا من هنا', 'Not installed; you can install it later from here') });
  };
  const permText = perm === 'granted' ? tx('مفعّلة على هذا الجهاز', 'On for this device') : perm === 'denied' ? (native ? tx('محظورة من إعدادات الجوال', 'Blocked in the phone’s settings') : tx('محظورة من المتصفح', 'Blocked by the browser')) : perm === 'unsupported' ? tx('غير مدعومة في هذا المتصفح', 'Not supported in this browser') : tx('غير مفعّلة بعد', 'Not on yet');

  return (
    <>
      <TopBar title={tx('الإعدادات', 'Settings')} back={backToMore(tx)} />
      <Page>
        <Section title={tx('اللغة', 'Language')}>
          <Choice name="lang" label={tx('لغة التطبيق', 'App language')} value={lang} onChange={(l) => setLang(l)} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
        </Section>
        <Section title={tx('المظهر', 'Appearance')}>
          <Choice<ThemePref> name="theme" label={tx('المظهر', 'Appearance')} value={theme} onChange={setThemePref} options={[{ value: 'light', label: tx('فاتح', 'Light') }, { value: 'dark', label: tx('داكن', 'Dark') }]} />
          <p className="mt-1.5 text-xs text-muted">{tx('نفس تفضيل لوحة التحكم في هذا المتصفح.', 'Same preference as the dashboard in this browser.')}</p>
        </Section>

        <Section title={tx('الإشعارات', 'Notifications')}>
          <div className="rounded-2xl border border-border bg-surface p-4">
            <p className="flex items-center gap-2 text-sm text-fg"><BellRing className="size-4 text-muted" aria-hidden="true" />{tx('إشعارات الجوال: ', 'Phone notifications: ')}<span className="font-semibold" data-m-perm={perm}>{permText}</span></p>
            {perm !== 'granted' && perm !== 'unsupported' && <button type="button" onClick={enable} className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 text-[15px] font-bold text-white" data-m-enable-notif=""><BellRing className="size-5" aria-hidden="true" />{tx('فعّل إشعارات الجوال', 'Turn on phone notifications')}</button>}
            {ios && !standalone && <p className="mt-2 text-xs text-muted">{tx('على الآيفون تعمل الإشعارات بعد تثبيت التطبيق على الشاشة الرئيسية (iOS 16.4 أو أحدث).', 'On iPhone, notifications work after installing the app on the home screen (iOS 16.4 or later).')}</p>}
            <p className="mt-2 text-xs text-muted">{tx('كل تنبيه يُحفظ أيضًا داخل التطبيق في «يحتاجك» حتى لو لم يظهر إشعار النظام.', 'Every alert is also kept in the app under «Needs you», even when no system notification shows.')}</p>
          </div>
          <List className="mt-3">
            {KINDS.map((x) => (
              <div key={x.k} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-fg">{x.label}</span><span className="block text-xs text-muted">{x.sub}</span></span>
                <Switch checked={prefs[x.k]} label={x.label} onChange={(v) => notifPrefs.set((p) => ({ ...p, [x.k]: v }))} />
              </div>
            ))}
          </List>
        </Section>

        <Section title={tx('ثبّت التطبيق على جوالك', 'Install on your phone')}>
          <div className="rounded-2xl border border-border bg-surface p-4" data-m-install>
            {standalone ? <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400"><Smartphone className="size-4" aria-hidden="true" />{tx('التطبيق مثبّت ويعمل من الشاشة الرئيسية.', 'Installed and running from the home screen.')}</p>
              : install ? <button type="button" onClick={doInstall} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 text-[15px] font-bold text-white"><Download className="size-5" aria-hidden="true" />{tx('ثبّت «لك التاجر»', 'Install «LAK Merchant»')}</button>
              : ios ? (
                <ol className="space-y-2 text-sm text-fg">
                  <li className="flex items-center gap-2"><span className="grid size-6 place-items-center rounded-full bg-surface-2 text-xs font-bold">1</span>{tx('افتح الصفحة في Safari', 'Open this page in Safari')}</li>
                  <li className="flex items-center gap-2"><span className="grid size-6 place-items-center rounded-full bg-surface-2 text-xs font-bold">2</span>{tx('اضغط زر المشاركة', 'Tap the Share button')}<Share className="size-4 text-muted" aria-hidden="true" /></li>
                  <li className="flex items-center gap-2"><span className="grid size-6 place-items-center rounded-full bg-surface-2 text-xs font-bold">3</span>{tx('اختر «إضافة إلى الشاشة الرئيسية»', 'Choose “Add to Home Screen”')}<SquarePlus className="size-4 text-muted" aria-hidden="true" /></li>
                </ol>
              ) : (
                <div className="space-y-2 text-sm text-fg">
                  <p className="font-semibold">{tx('أندرويد (Chrome):', 'Android (Chrome):')}</p>
                  <p className="text-muted">{tx('من قائمة المتصفح ⋮ اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». يظهر زر التثبيت هنا متى ما سمح به المتصفح.', 'From the browser menu ⋮ choose “Install app” or “Add to Home screen”. The install button shows here whenever the browser offers it.')}</p>
                  <p className="font-semibold">{tx('آيفون (Safari):', 'iPhone (Safari):')}</p>
                  <p className="text-muted">{tx('زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».', 'Share, then “Add to Home Screen”.')}</p>
                </div>
              )}
          </div>
        </Section>

        <Section title={tx('روابط', 'Links')}>
          <List>
            <Row href="#/store" lead={ic(<Store className="size-5" aria-hidden="true" />)} title={tx('افتح متجري', 'Open my store')} trail={<ExternalLink className="size-4 text-muted" aria-hidden="true" />} />
            <Row href="#/dashboard" lead={ic(<LayoutDashboard className="size-5" aria-hidden="true" />)} title={tx('لوحة التحكم الكاملة', 'Full dashboard')} trail={<ExternalLink className="size-4 text-muted" aria-hidden="true" />} />
            <Row href="#/dashboard/storefront/themes" lead={ic(<Palette className="size-5" aria-hidden="true" />)} title={tx('الثيمات', 'Themes')} sub={tx('اختر ثيم متجرك وعاينه قبل النشر', 'Pick your store theme and preview it before publishing')} trail={<ExternalLink className="size-4 text-muted" aria-hidden="true" />} data-m-link="themes" />
            <Row href="#/dashboard/apps/free/tryon" lead={ic(<Camera className="size-5" aria-hidden="true" />)} title={tx('التجربة الافتراضية بالكاميرا', 'Virtual try-on with the camera')} sub={tx('عملاؤك يجرّبون النظارات والروج على وجوههم قبل الشراء', 'Shoppers try glasses and lipstick on their own face before buying')} trail={<ExternalLink className="size-4 text-muted" aria-hidden="true" />} data-m-link="tryon" />
          </List>
        </Section>

        <Section title={tx('عن التطبيق', 'About the app')}>
          <div className="space-y-3 rounded-2xl border border-border bg-surface p-4 text-sm" data-m-about>
            <p className="text-fg">{tx('«لك التاجر» — معاينة المرحلة 0: تطبيق ويب قابل للتثبيت يعمل على نفس بيانات لوحة التحكم.', '«LAK Merchant» — phase 0 preview: an installable web app on the same data as the dashboard.')}</p>
            <p className="text-muted">{tx('البيانات تجريبية، والرسائل والمدفوعات والشحن محاكاة لا تصل لأي جهة خارجية.', 'Data is demo; messages, payments and shipping are simulated and reach no outside party.')}</p>
            <div>
              <p className="mb-1.5 font-semibold text-fg">{tx('في التطبيق الأصلي (آيفون وأندرويد):', 'In the native app (iPhone and Android):')}</p>
              <ul className="space-y-1.5">
                {[tx('ودجت على الشاشة الرئيسية', 'Home-screen widgets'), tx('بطاقة الطلبات على شاشة القفل', 'Orders card on the lock screen'), tx('طباعة البوالص بالبلوتوث', 'Bluetooth label printing'), tx('الدخول ببصمة الوجه أو الإصبع', 'Face ID / fingerprint sign-in')].map((t) => (
                  <li key={t} className="flex items-center justify-between gap-2"><span className="text-fg">{t}</span><Badge tone="gray">{tx('قادم', 'Coming')}</Badge></li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">{tx('بدون مواعيد محددة بعد.', 'No dates set yet.')}</p>
            </div>
          </div>
        </Section>
      </Page>
    </>
  );
}
