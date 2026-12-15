// Marketing (`#/dashboard/marketing`): a home that starts from the next season and three goals (home.tsx), then four
// groups instead of eleven tabs — Offers (`/marketing/offers`), Messages (abandoned carts `?tab=carts`, reminders,
// campaigns `?tab=campaigns`, reviews), Loyalty & wallet (loyalty, wallet, cashback, gift cards) and Partners
// (affiliates, influencers). Every old address still opens its page; the old coupon-list addresses redirect to
// `/marketing/offers` (home-model.ts legacyRedirect). An offer opens at `#/dashboard/marketing/coupons/<code|new>`
// (`?auto=1` for a new automatic offer).
import { useEffect } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { link, replace, type Route } from '../../../core/router';
import { canSee, can } from '../../merchant/perms';
import { cartsStore, couponsStore, giftCardsStore, reviewsStore } from '../../merchant/stores';
import { audience, giftState } from '../../merchant/growth';
import { Card, ErrorState, LinkButton, Skeleton, useTx } from '../../../ds/ui';
import { PageHeader, Tabs } from '../../../ds/kit';
import { useDashState, setDashState } from '../review';
import { NoAccess, ReviewRole, useRole } from './access';
import { campaignsStore } from './model';
import { useSendRunner } from './send';
import Coupons from './coupons';
import CouponEditor from './coupon-editor';
import Carts from './carts';
import Campaigns from './campaigns';
import Loyalty from './loyalty';
import GiftCards from './gift-cards';
import Reviews from './reviews';
import Reminders from './reminders';
import WalletTab from './wallet';
import Cashback from './cashback';
import Affiliates from './affiliates';
import Influencers from './influencers';
import MarketingHome from './home';
import { GROUPS, groupOf, legacyRedirect, type MGroup } from './home-model';

export type Tab = 'coupons' | 'carts' | 'reminders' | 'campaigns' | 'loyalty' | 'gift-cards' | 'reviews' | 'wallet' | 'cashback' | 'affiliates' | 'influencers';
export const mhref = (q?: Record<string, string | undefined>) => link('/dashboard/marketing', q);
const SUB: Tab[] = ['reminders', 'loyalty', 'gift-cards', 'reviews', 'wallet', 'cashback', 'affiliates', 'influencers'];
const HOME = link('/dashboard/marketing');

export default function Marketing({ route }: { route: Route }) {
  const tx = useTx();
  const role = useRole();
  const state = useDashState();
  const coupons = couponsStore.use();
  const carts = cartsStore.use();
  const campaigns = campaignsStore.use();
  const cards = giftCardsStore.use();
  const reviews = reviewsStore.use();
  useSendRunner();
  const legacy = legacyRedirect(route.path, route.query);
  useEffect(() => { if (legacy) replace(`#${legacy}`); }, [legacy]);

  if (!canSee(role, 'marketing')) return <div className="space-y-6"><ReviewRole /><NoAccess title={tx('التسويق غير متاح لدورك', 'Marketing is not available for your role')} /></div>;
  if (route.path[0] === 'affiliates' && route.path[1]) return <Affiliates route={route} empty={false} canManage={can(role, 'marketing.manage')} />;
  if (route.path[0] === 'influencers' && route.path[1]) return <Influencers route={route} empty={false} canManage={can(role, 'marketing.manage')} />;
  if (route.path[0] === 'cashback' && route.path[1]) return <Cashback route={route} empty={false} canManage={can(role, 'marketing.manage')} />;
  if (route.path[0] === 'coupons' && route.path[1]) return <CouponEditor key={route.path[1] + (route.query.get('auto') ?? '')} code={route.path[1]} auto={route.query.get('auto') === '1'} />;

  if (legacy) return null;
  const q = route.query.get('tab');
  const sub = SUB.find((x) => x === route.path[0]);
  const isHome = !sub && route.path[0] !== 'offers' && q !== 'carts' && q !== 'campaigns';
  const tab: Tab = sub ?? (q === 'carts' || q === 'campaigns' ? q : 'coupons');
  const manage = can(role, 'marketing.manage');
  const send = can(role, 'marketing.send');
  const empty = state === 'empty';
  const cnt = (n: number) => (state === 'live' ? n : empty ? 0 : undefined);
  const sublink = (t: Tab) => link(`/dashboard/marketing/${t}`);

  const actions = isHome ? undefined : tab === 'coupons' && manage ? (
    <div className="flex flex-wrap gap-2">
      <LinkButton variant="secondary" href={link('/dashboard/marketing/coupons/new', { auto: '1' })}><Sparkles className="size-4" aria-hidden="true" />{tx('عرض تلقائي', 'Automatic offer')}</LinkButton>
      <LinkButton href={link('/dashboard/marketing/coupons/new')}><Plus className="size-4" aria-hidden="true" />{tx('كوبون جديد', 'New coupon')}</LinkButton>
    </div>
  ) : tab === 'campaigns' && send && route.query.get('compose') !== '1' ? <LinkButton href={mhref({ tab: 'campaigns', compose: '1' })}><Plus className="size-4" aria-hidden="true" />{tx('رسالة جماعية', 'New broadcast')}</LinkButton>
    : undefined;

  // Each page keeps its own address; the eleven pages sit under four groups (home-model.ts GROUPS).
  const TAB: Record<Tab, { href: string; label: string; count?: number }> = {
    coupons: { href: link('/dashboard/marketing/offers'), label: tx('الكوبونات والعروض', 'Coupons & offers'), count: cnt(coupons.filter((c) => !c.origin).length) },
    carts: { href: mhref({ tab: 'carts' }), label: tx('السلال المتروكة', 'Abandoned carts'), count: cnt(audience(carts, 'email', 4).eligible.length) },
    reminders: { href: sublink('reminders'), label: tx('التذكيرات', 'Reminders') },
    campaigns: { href: mhref({ tab: 'campaigns' }), label: tx('الحملات', 'Campaigns'), count: cnt(campaigns.length) },
    reviews: { href: sublink('reviews'), label: tx('التقييمات والأسئلة', 'Reviews & questions'), count: cnt(reviews.filter((r) => r.status === 'pending').length) },
    loyalty: { href: sublink('loyalty'), label: tx('الولاء', 'Loyalty') },
    wallet: { href: sublink('wallet'), label: tx('محفظة العميل', 'Customer wallet') },
    cashback: { href: sublink('cashback'), label: tx('الكاش باك', 'Cashback') },
    'gift-cards': { href: sublink('gift-cards'), label: tx('بطاقات الهدايا', 'Gift cards'), count: cnt(cards.filter((g) => giftState(g) === 'active').length) },
    affiliates: { href: sublink('affiliates'), label: tx('التسويق بالعمولة', 'Affiliates') },
    influencers: { href: sublink('influencers'), label: tx('المؤثرون', 'Influencers') },
  };
  const gName = (g: MGroup) => ({ offers: tx('العروض', 'Offers'), messages: tx('الرسائل', 'Messages'), loyalty: tx('الولاء والمحفظة', 'Loyalty & wallet'), partners: tx('الشركاء', 'Partners') })[g];
  const group = isHome ? null : groupOf(tab);
  const groupTabs = GROUPS.find((g) => g.id === group)?.tabs ?? [];
  const header = (
    <>
      <PageHeader back={isHome ? undefined : { href: HOME, label: tx('التسويق', 'Marketing') }} title={isHome ? tx('التسويق', 'Marketing') : gName(group!)}
        description={isHome ? tx('ابدأ من الموسم القادم وهدفك، وكل أثر يُعاين قبل تفعيله', 'Start from the next season and your goal; every effect is previewed before it goes live') : undefined} actions={actions} />
      <ReviewRole />
      <Tabs label={tx('أقسام التسويق', 'Marketing sections')} items={GROUPS.map((g) => ({ href: TAB[g.tabs[0]].href, label: gName(g.id), current: g.id === group }))} />
      {groupTabs.length > 1 && (
        <nav aria-label={tx(`صفحات ${gName(group!)}`, `${gName(group!)} pages`)} className="-mt-3 flex flex-wrap gap-2">
          {groupTabs.map((t) => (
            <a key={t} href={TAB[t].href} aria-current={t === tab ? 'page' : undefined}
              className={t === tab ? 'inline-flex h-8 items-center gap-1.5 rounded-full bg-brand-600 px-3 text-[13px] font-semibold text-white' : 'inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[13px] font-medium text-muted hover:text-fg'}>
              {TAB[t].label}{TAB[t].count !== undefined && <span className="tabular-nums opacity-80">{TAB[t].count}</span>}
            </a>
          ))}
        </nav>
      )}
    </>
  );

  if (state === 'loading') return <div className="space-y-6" aria-busy="true">{header}<MarketingSkeleton /></div>;
  if (state === 'error') return (
    <div className="space-y-6">{header}
      <Card><ErrorState as="h2" title={tx('تعذّر تحميل التسويق', 'Marketing could not load')} onRetry={() => setDashState('live')}>
        {tx('عروضك وحملاتك لم تتغير، والكوبونات النشطة ما زالت تُقبل. المرجع SIM-MKT-503.', 'Your offers and campaigns did not change; active coupons are still accepted. Ref SIM-MKT-503.')}
      </ErrorState></Card>
    </div>
  );

  return (
    <div className="space-y-6">
      {header}
      {isHome && <MarketingHome empty={empty} canManage={manage} />}
      {!isHome && tab === 'coupons' && <Coupons route={route} empty={empty} canManage={manage} />}
      {tab === 'carts' && <Carts route={route} empty={empty} canSend={send} />}
      {tab === 'reminders' && <Reminders route={route} empty={empty} canManage={manage} canSend={send} />}
      {tab === 'campaigns' && <Campaigns route={route} empty={empty} canSend={send} />}
      {tab === 'loyalty' && <Loyalty route={route} empty={empty} canManage={manage} />}
      {tab === 'gift-cards' && <GiftCards route={route} empty={empty} canManage={manage} />}
      {tab === 'reviews' && <Reviews route={route} empty={empty} canManage={manage} />}
      {tab === 'wallet' && <WalletTab route={route} empty={empty} canManage={manage} />}
      {tab === 'cashback' && <Cashback route={route} empty={empty} canManage={manage} />}
      {tab === 'affiliates' && <Affiliates route={route} empty={empty} canManage={manage} />}
      {tab === 'influencers' && <Influencers route={route} empty={empty} canManage={manage} />}
    </div>
  );
}

function MarketingSkeleton() {
  return (
    <div className="rounded-2xl border border-border bg-surface p-5" role="status" aria-label="Loading">
      <div className="flex gap-3"><Skeleton className="h-10 w-64" /><Skeleton className="h-10 w-24" /></div>
      <div className="mt-6 space-y-5">{[0, 1, 2, 3].map((i) => <div key={i} className="flex items-center gap-4"><Skeleton className="h-5 w-28" /><Skeleton className="h-4 flex-1" /><Skeleton className="h-6 w-16 rounded-full" /><Skeleton className="h-9 w-20 rounded-lg" /></div>)}</div>
    </div>
  );
}
