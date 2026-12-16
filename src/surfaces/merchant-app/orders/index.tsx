// Orders section of the merchant app: `#/m/orders` (list), `#/m/orders/<ref>` (detail), `#/m/orders/<ref>/pack`.
import { Lock } from 'lucide-react';
import type { Route } from '../../../core/router';
import { EmptyState, useTx } from '../../../ds/ui';
import { TopBar } from '../kit';
import OrdersList from './list';
import OrderDetail from './detail';
import PackScreen from './pack';
import { useOrderAccess } from './ui';

export default function OrdersSection({ route }: { route: Route }) {
  const tx = useTx();
  const { see } = useOrderAccess();
  const [, ref, sub] = route.path;
  if (!see) return (
    <><TopBar title={tx('الطلبات', 'Orders')} />
      <div className="m-4 rounded-2xl border border-border bg-surface"><EmptyState as="h2" icon={<Lock className="size-6" aria-hidden="true" />} title={tx('لا تملك صلاحية عرض الطلبات', 'You do not have access to orders')}>{tx('اطلب من مالك المتجر إضافة صلاحية الطلبات إلى دورك.', 'Ask the store owner to add orders to your role.')}</EmptyState></div></>
  );
  if (!ref) return <OrdersList route={route} />;
  if (sub === 'pack') return <PackScreen key={ref} refId={ref} route={route} />;
  return <OrderDetail key={ref} refId={ref} route={route} />;
}
