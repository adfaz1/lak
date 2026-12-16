// «المزيد» menu: grouped rows with live counts. Rows the current role may not open are left out and named once at the
// bottom, so nobody wonders where money went (perms.ts canSee — the same table the dashboard uses).
import type { ReactNode } from 'react';
import { BarChart3, Boxes, Cloud, CloudOff, ExternalLink, LayoutDashboard, Package, Settings, Star, Store, Users, Wallet } from 'lucide-react';
import { formatInt } from '../../../core/format';
import { canSee, type Page as PermPage } from '../../merchant/perms';
import { levelsStore, productsStore, reviewsStore, teamStore } from '../../merchant/stores';
import { lowStock } from '../../merchant/inventory';
import { roleName, useRole } from '../../dashboard/marketing/access';
import { useSettlementIssues } from '../../dashboard/finance/stores';
import { Badge, useTx } from '../../../ds/ui';
import { Count, List, Page, Row, Section, TopBar } from '../kit';
import { mhref } from '../nav';
import { sessionEnded, sessionStore } from '../sync/api';
import { syncStatus } from '../sync/engine';

interface Item { key: string; page?: PermPage; href: string; icon: ReactNode; title: string; sub?: string; count?: number; trail?: ReactNode }

const ic = (I: typeof Package) => <span className="grid size-10 place-items-center rounded-xl bg-brand-500/10 text-brand-700 dark:text-brand-300"><I className="size-5" aria-hidden="true" /></span>;

export default function Menu() {
  const tx = useTx();
  const role = useRole();
  const products = productsStore.use();
  const levels = levelsStore.use();
  const reviews = reviewsStore.use();
  const members = teamStore.use().members;
  const issues = useSettlementIssues();
  const low = lowStock(levels).length;
  const pending = reviews.filter((r) => r.status === 'pending').length;
  const active = members.filter((m) => m.status === 'active').length;
  const invited = members.filter((m) => m.status === 'invited').length;
  const session = sessionStore.use();
  const sync = syncStatus.use();
  const ended = sessionEnded.use();
  const syncSub = !session ? (ended ? tx('انتهت جلستك — سجّل الدخول من جديد', 'Your session ended — sign in again') : tx('سجّل الدخول ليعمل فريقك على نفس الطلبات', 'Sign in so your team works on the same orders'))
    : sync.state === 'live' || sync.state === 'polling' ? tx(`${session.storeName ?? 'متجرك'} · متزامن`, `${session.storeName ?? 'Your store'} · synced`)
    : sync.state === 'offline' ? tx('بلا اتصال — تعديلاتك محفوظة وتُرسل لاحقًا', 'Offline — your changes are kept and sent later') : tx('جارٍ الاتصال بالخادم…', 'Connecting to the server…');

  const groups: { title: string; items: Item[] }[] = [
    { title: tx('المتجر', 'Store'), items: [
      { key: 'products', page: 'products', href: mhref('products'), icon: ic(Package), title: tx('المنتجات', 'Products'), sub: tx(`${formatInt(products.length)} منتج`, `${formatInt(products.length)} products`) },
      { key: 'stock', page: 'inventory', href: mhref('stock'), icon: ic(Boxes), title: tx('المخزون', 'Stock'), sub: low ? tx(`${formatInt(low)} صنف عند حد التنبيه أو أقل`, `${formatInt(low)} SKU(s) at or below alert level`) : tx('لا أصناف منخفضة', 'No low stock'), count: low },
      { key: 'reviews', page: 'marketing', href: mhref('reviews'), icon: ic(Star), title: tx('التقييمات والأسئلة', 'Reviews & questions'), sub: pending ? tx(`${formatInt(pending)} بانتظار المراجعة`, `${formatInt(pending)} awaiting review`) : tx('لا شيء بانتظار المراجعة', 'Nothing awaiting review'), count: pending },
    ] },
    { title: tx('المال والأداء', 'Money & performance'), items: [
      { key: 'money', page: 'finance', href: mhref('money'), icon: ic(Wallet), title: tx('المال والتحويلات', 'Money & payouts'), sub: issues.length ? tx(`${formatInt(issues.length)} مشكلة تسوية تحتاجك`, `${formatInt(issues.length)} settlement issue(s) need you`) : tx('الرصيد والتحويل القادم', 'Balance and next payout'), count: issues.length },
      { key: 'reports', page: 'analytics', href: mhref('reports'), icon: ic(BarChart3), title: tx('التقارير', 'Reports'), sub: tx('اليوم و7 و30 يومًا مع المقارنة', 'Today, 7 and 30 days with comparison') },
    ] },
    { title: tx('الفريق والإعدادات', 'Team & settings'), items: [
      { key: 'account', href: mhref(session || ended ? 'account' : 'login'), icon: ic(session ? Cloud : CloudOff), title: session ? tx('حسابي والمزامنة', 'Account & sync') : tx('تسجيل الدخول والمزامنة', 'Sign in & sync'), sub: syncSub },
      { key: 'team', href: mhref('team'), icon: ic(Users), title: tx('الفريق والأدوار', 'Team & roles'), sub: tx(`${formatInt(active)} نشط${invited ? ` · ${formatInt(invited)} مدعو` : ''} · جرّب التطبيق بدور آخر`, `${formatInt(active)} active${invited ? ` · ${formatInt(invited)} invited` : ''} · try another role`) },
      { key: 'settings', href: mhref('settings'), icon: ic(Settings), title: tx('الإعدادات', 'Settings'), sub: tx('اللغة والمظهر والإشعارات والتثبيت', 'Language, look, notifications, install') },
    ] },
  ];
  const hidden = groups.flatMap((g) => g.items).filter((i) => i.page && !canSee(role, i.page));

  return (
    <>
      <TopBar title={tx('المزيد', 'More')} sub={tx(`تعمل الآن بدور: ${roleName(role, tx)}`, `Working as: ${roleName(role, tx)}`)} />
      <Page>
        {groups.map((g) => {
          const items = g.items.filter((i) => !i.page || canSee(role, i.page));
          if (!items.length) return null;
          return (
            <Section key={g.title} title={g.title}>
              <List>{items.map((i) => <Row key={i.key} href={i.href} lead={i.icon} title={i.title} sub={i.sub} trail={i.count ? <Count n={i.count} /> : undefined} data-m-more={i.key} />)}</List>
            </Section>
          );
        })}
        <Section title={tx('روابط', 'Links')}>
          <List>
            <Row href="#/store" lead={ic(Store)} title={tx('افتح متجري', 'Open my store')} sub={tx('كما يراه عملاؤك', 'As your customers see it')} trail={<ExternalLink className="size-4 text-muted" aria-hidden="true" />} />
            <Row href="#/dashboard" lead={ic(LayoutDashboard)} title={tx('لوحة التحكم الكاملة', 'Full dashboard')} sub={tx('كل الأدوات على شاشة أكبر', 'Every tool on a bigger screen')} trail={<ExternalLink className="size-4 text-muted" aria-hidden="true" />} />
          </List>
        </Section>
        {hidden.length > 0 && (
          <p className="px-4 text-xs text-muted" data-m-hidden={hidden.map((h) => h.key).join(',')}>
            <Badge>{roleName(role, tx)}</Badge> {tx(`مخفية لدورك: ${hidden.map((h) => h.title).join('، ')}.`, `Hidden for your role: ${hidden.map((h) => h.title).join(', ')}.`)}
          </p>
        )}
      </Page>
    </>
  );
}
