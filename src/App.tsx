import { Suspense, lazy, useEffect, type ComponentType } from 'react';
import { useLang, type L } from './core/lang';
import { link, sub, useRoute, type Route } from './core/router';
import { resetAll } from './core/store';
import { syncReviewMode, useReviewMode } from './core/review';
import { isNative } from './surfaces/merchant-app/native';

// Each surface is its own chunk so opening one does not download the other five.
const Site = lazy(() => import('./surfaces/site'));
const Admin = lazy(() => import('./surfaces/admin'));
const Storefront = lazy(() => import('./surfaces/storefront'));
const AppMaker = lazy(() => import('./surfaces/appmaker'));
const Market = lazy(() => import('./surfaces/market'));
const Dashboard = lazy(() => import('./surfaces/dashboard'));
const MerchantApp = lazy(() => import('./surfaces/merchant-app'));

/** The platform surfaces, in dependency order. One merchant dashboard (#/dashboard). */
const SURFACES: { id: string; name: L; who: L; C: ComponentType<{ route: Route }> }[] = [
  { id: 'site', name: { ar: 'موقع لك', en: 'LAK website' }, who: { ar: 'زائر يفكر في فتح متجر', en: 'A visitor considering a store' }, C: Site },
  { id: 'admin', name: { ar: 'إدارة المنصة', en: 'Platform admin' }, who: { ar: 'فريق تشغيل لك', en: 'LAK operations team' }, C: Admin },
  { id: 'store', name: { ar: 'متجر التاجر', en: 'Storefront' }, who: { ar: 'عميل يتسوق من متجر', en: 'A shopper in one store' }, C: Storefront },
  { id: 'appmaker', name: { ar: 'صانع التطبيقات', en: 'App Maker' }, who: { ar: 'تاجر يبني تطبيق متجره', en: 'A merchant building their app' }, C: AppMaker },
  { id: 'market', name: { ar: 'سوق لك', en: 'LAK marketplace' }, who: { ar: 'عميل يتسوق عبر المتاجر', en: 'A shopper across stores' }, C: Market },
  { id: 'dashboard', name: { ar: 'لوحة التاجر', en: 'Merchant dashboard' }, who: { ar: 'التاجر وفريقه', en: 'The merchant and their team' }, C: Dashboard },
  { id: 'm', name: { ar: 'تطبيق التاجر (جوال)', en: 'Merchant mobile app' }, who: { ar: 'التاجر وفريقه من الجوال', en: 'The merchant and team on the phone' }, C: MerchantApp },
];

const S = {
  ar: { skip: 'تخطَّ إلى المحتوى', surfaces: 'واجهات المنصة', demo: 'بيانات تجريبية', reset: 'إعادة ضبط البيانات', other: 'English',
    loading: 'جارٍ تحميل الواجهة…', hubTitle: 'معاينة تجربة «لك»', hubSub: 'واجهات المنصة على منظومة واحدة، ولوحة تاجر واحدة. كل الأرقام والأسماء أمثلة اختبار، والعمليات الخارجية محاكاة ولا تتصل بمنصة لك الحية.', open: 'افتح' },
  en: { skip: 'Skip to content', surfaces: 'Platform surfaces', demo: 'Demo data', reset: 'Reset data', other: 'العربية',
    loading: 'Loading this surface…', hubTitle: 'LAK experience preview', hubSub: 'The platform surfaces on one system, with one merchant dashboard. All numbers and names are test examples; external operations are simulated and never reach the live LAK platform.', open: 'Open' },
};

export function App() {
  const { lang, setLang } = useLang();
  const t = S[lang];
  const route = useRoute();
  // One merchant dashboard (#/dashboard). The previous workspace (#/merchant/…) and the design prototype (#/v2/…)
  // were removed on 17 Dec 2026; old links open the same section of the dashboard (same section names and ids).
  useEffect(() => {
    if (route.path[0] === 'v2') { window.location.replace('#/dashboard'); return; }
    if (route.path[0] !== 'merchant') return;
    const q = route.query.toString();
    window.location.replace(`#/dashboard${route.path.length > 1 ? `/${route.path.slice(1).join('/')}` : ''}${q ? `?${q}` : ''}`);
  }, [route]);
  const current = SURFACES.find((s) => s.id === route.path[0]);
  useEffect(() => { document.documentElement.dataset.surface = current?.id ?? 'hub'; }, [current?.id]);
  useEffect(() => syncReviewMode(route.query), [route]);
  const review = useReviewMode();
  // The redesign is shown as the product: no prototype chrome unless review mode is on.
  // Rebuilt surfaces are shown as the product: no prototype chrome unless review mode is on.
  const bare = ['dashboard', 'site', 'admin', 'store', 'market', 'appmaker', 'm'].includes(current?.id ?? '') && !review;

  return (
    <>
      <a className="skip" href="#main">{t.skip}</a>
      {!bare && <header className="topbar">
        <a className="logo" href={link('/')} aria-label="LAK | لك">
          <img src="/lak-mark.png" alt="" width="28" height="40" />
          <bdi dir="ltr" className="wordmark">LAK | لك</bdi>
        </a>
        <nav className="surfaces" aria-label={t.surfaces}>
          {SURFACES.map((s) => (
            <a key={s.id} href={link(`/${s.id}`)} aria-current={current?.id === s.id ? 'page' : undefined}>{s.name[lang]}</a>
          ))}
        </nav>
        <div className="topbar-tools">
          <span className="tag">{t.demo}</span>
          <button type="button" className="btn small" onClick={resetAll}>{t.reset}</button>
          <button type="button" className="btn small" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{t.other}</button>
        </div>
      </header>}
      {isNative() && current?.id !== 'm' && (
        // Inside the iPhone/Android app, pages opened from it (dashboard, print) keep a way back to the app.
        <a href="#/m" data-native-back style={{ position: 'fixed', zIndex: 60, insetInlineStart: 12, bottom: 'calc(76px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom)))', padding: '10px 16px', borderRadius: 999, background: '#5c45d8', color: '#fff', fontWeight: 700, fontSize: 14, textDecoration: 'none', boxShadow: '0 6px 20px rgba(0,0,0,.25)' }}>
          {lang === 'ar' ? 'رجوع للتطبيق' : 'Back to app'}
        </a>
      )}
      <main id="main" tabIndex={-1}>
        {current ? <Suspense fallback={<div className="main" aria-busy="true"><p className="muted" role="status">{t.loading}</p></div>}><current.C route={sub(route, 1)} /></Suspense> : (
          <div className="main hub">
            <header><h1>{t.hubTitle}</h1><p className="muted">{t.hubSub}</p></header>
            <ul className="hub-grid">
              {SURFACES.map((s, n) => (
                <li key={s.id} className="card">
                  <span className="muted small">0{n + 1}</span>
                  <h2>{s.name[lang]}</h2>
                  <p className="muted">{s.who[lang]}</p>
                  <a className="btn" href={link(`/${s.id}`)} aria-label={`${t.open}: ${s.name[lang]}`}>{t.open}</a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </>
  );
}
