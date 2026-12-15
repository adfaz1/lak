// Offers on a merchant order (order detail): each applied offer with what it took off, whether the shopper typed it,
// the batch it came from, and the internal staff note kept on the order. Rendered nothing when the order has none.
import { Layers, StickyNote, TicketPercent } from 'lucide-react';
import { link } from '../../../core/router';
import type { Order } from '../../merchant/domain';
import type { AppliedOffer } from '../../merchant/growth';
import { Badge, Card, CardHeader, Money, Ref, useTx } from '../../../ds/ui';

export function OrderOffersCard({ o }: { o: Pick<Order, 'offers'> }) {
  const tx = useTx();
  if (!o.offers?.length) return null;
  const kind = (k: AppliedOffer['kind']) => ({ items: tx('خصم المنتجات', 'Items discount'), shipping: tx('شحن مجاني', 'Free shipping'), cod: tx('إعفاء رسوم الدفع عند الاستلام', 'COD fee waived') })[k];
  return (
    <Card aria-labelledby="h-offers">
      <CardHeader id="h-offers" title={tx('العروض المطبّقة', 'Offers applied')} hint={tx('ما خصمه كل عرض في هذا الطلب. الملاحظة داخلية ولا يراها العميل.', 'What each offer took off this order. The note is internal; the customer never sees it.')} />
      <ul className="divide-y divide-border !border-t !border-border">
        {o.offers.map((f, i) => (
          <li key={`${f.code}-${i}`} className="space-y-1.5 px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm">
                <TicketPercent className="size-4 text-muted" aria-hidden="true" />
                <a className="font-semibold text-fg hover:underline" href={link(`/dashboard/marketing/coupons/${f.batch ?? f.code}`)}><Ref>{f.code}</Ref></a>
                <span className="text-muted">{kind(f.kind)}</span>
                <Badge tone={f.typed ? 'gray' : 'brand'}>{f.typed ? tx('كتبه العميل', 'Typed') : tx('تلقائي', 'Automatic')}</Badge>
                {f.batch && <Badge tone="sky" icon={<Layers className="size-3" aria-hidden="true" />}>{tx(`من ${f.batch}`, `From ${f.batch}`)}</Badge>}
              </span>
              <span className="inline-flex items-baseline text-sm text-emerald-700 dark:text-emerald-400">−<Money v={f.amount} /></span>
            </div>
            {f.note && (
              <p className="flex items-start gap-1.5 rounded-lg bg-amber-500/8 px-2.5 py-1.5 text-xs text-amber-900 dark:text-amber-200">
                <StickyNote className="mt-px size-3.5 shrink-0" aria-hidden="true" /><span><span className="font-semibold">{tx('ملاحظة للموظفين: ', 'Staff note: ')}</span><bdi>{f.note}</bdi></span>
              </p>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
