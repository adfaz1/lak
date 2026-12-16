// «المزيد» (`#/m/more`) and the screens it opens: money (`#/m/money`), reports (`#/m/reports`), reviews
// (`#/m/reviews`), team (`#/m/team`) and settings (`#/m/settings`). Any other top-level path that reaches this section
// gets a «not found» with the way back. Every screen reads the same stores and models as the dashboard.
import { Suspense, lazy } from 'react';
import { SearchX } from 'lucide-react';
import type { Route } from '../../../core/router';
import { EmptyState, Skeleton, useTx } from '../../../ds/ui';
import { TopBar, Page } from '../kit';
import { mhref } from '../nav';
import { useAppTheme } from './theme';
import Menu from './menu';

const SCREENS = {
  money: lazy(() => import('./money')),
  reports: lazy(() => import('./reports')),
  reviews: lazy(() => import('./reviews')),
  team: lazy(() => import('./team')),
  settings: lazy(() => import('./settings')),
};
type Key = keyof typeof SCREENS;
const isKey = (k: string): k is Key => k in SCREENS;

/** The DS base styles (`.lak`: font, resets) scoped to these screens; the app shell root does not carry them yet. */
export default function More({ route }: { route: Route }) {
  useAppTheme();
  return <div className="lak" style={{ minHeight: 0, background: 'transparent' }}><Body route={route} /></div>;
}

function Body({ route }: { route: Route }) {
  const tx = useTx();
  const k = route.path[0] ?? 'more';
  if (k === 'more' || k === '') return <Menu />;
  if (!isKey(k)) return (
    <><TopBar title={tx('صفحة غير موجودة', 'Page not found')} back={{ href: mhref('more'), label: tx('المزيد', 'More') }} />
      <Page><div className="px-4"><EmptyState as="h2" icon={<SearchX className="size-6" aria-hidden="true" />} title={tx('لا توجد صفحة بهذا الرابط في التطبيق', 'There is no page at this link in the app')}
        action={<a className="font-semibold text-brand-700 dark:text-brand-300" href={mhref('more')}>{tx('كل الأقسام', 'All sections')}</a>}><bdi dir="ltr">#/m/{route.path.join('/')}</bdi></EmptyState></div></Page></>
  );
  const S = SCREENS[k];
  return <Suspense fallback={<div className="space-y-4 p-4" aria-busy="true"><Skeleton className="h-10 w-40" /><Skeleton className="h-28 w-full rounded-2xl" /></div>}><S route={route} /></Suspense>;
}
