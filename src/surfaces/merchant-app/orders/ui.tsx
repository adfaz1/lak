// Shared hooks and small pieces for the orders screens of the merchant app.
import { type ReactNode } from 'react';
import { Ban, CheckCircle2, Hourglass, PhoneCall } from 'lucide-react';
import { replace } from '../../../core/router';
import { customersStore, ordersStore, testStore } from '../../merchant/stores';
import { can, canSee } from '../../merchant/perms';
import type { Order } from '../../merchant/domain';
import { orderPerms } from '../../dashboard/orders/model';
import { useActor } from '../../dashboard/orders/ui';
import { holdOf, orderAppsStore, type OrderAppRec } from '../../dashboard/apps/free/checkout-apps';
import { freeAppsStore } from '../../dashboard/apps/free/registry';
import { Badge, cn, useTx } from '../../../ds/ui';
import { mhref } from '../nav';
import { codState, seesMoney, type CodInfo, type CodState } from './model';

export const ohrefM = (path = '', q?: Record<string, string | undefined>) => mhref(path ? `orders/${path}` : 'orders', q);

/** Who is acting and what they may do here. Same checks as the dashboard's orders screens. */
export function useOrderAccess() {
  const role = testStore.use().role;
  const p = orderPerms(role);
  return {
    role, who: useActor(), ...p,
    note: p.fulfil || can(role, 'customer.note'),
    money: seesMoney(canSee(role, 'finance'), p.refund),
    customers: canSee(role, 'customers') || p.contact,
  };
}

const infoOf = (rec: OrderAppRec | undefined, apps: ReturnType<typeof freeAppsStore.get>): CodInfo => ({ state: rec?.cod?.state, held: holdOf(rec, apps) === 'cod' });
/** COD confirmation state of every order, read live from the COD app's records. */
export function useCod(): (o: Order) => CodState | null {
  const recs = orderAppsStore.use();
  const apps = freeAppsStore.use();
  return (o) => codState(o, infoOf(recs[o.ref], apps));
}
export function useCodInfo(): (o: Order) => CodInfo {
  const recs = orderAppsStore.use();
  const apps = freeAppsStore.use();
  return (o) => infoOf(recs[o.ref], apps);
}
export const useOrders = () => ordersStore.use();
export const useCustomers = () => customersStore.use();

export function CodBadge({ s }: { s: CodState | null }) {
  const tx = useTx();
  if (s === 'held' || s === 'pending') return <Badge tone="amber" icon={<Hourglass className="size-3" aria-hidden="true" />}>{tx('بانتظار التأكيد', 'To confirm')}</Badge>;
  if (s === 'confirmed') return <Badge tone="green" icon={<CheckCircle2 className="size-3" aria-hidden="true" />}>{tx('مؤكَّد', 'Confirmed')}</Badge>;
  return null;
}
export const CodIcon = PhoneCall;
export const CancelIcon = Ban;

/** Closes a sheet opened by `?act=` and leaves the URL clean, without a new history entry. */
export const clearAct = (ref: string) => replace(ohrefM(ref));

export function Card({ title, action, children, className, id }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section aria-labelledby={id} className={cn('mx-4 rounded-2xl border border-border bg-surface', className)}>
      {(title || action) && <div className="flex items-center justify-between gap-2 px-4 pt-3.5"><h2 id={id} className="text-sm font-bold text-fg">{title}</h2>{action}</div>}
      <div className="px-4 pb-4 pt-2.5">{children}</div>
    </section>
  );
}

/** A label/value line. */
export function KV({ k, children, strong, tone }: { k: ReactNode; children: ReactNode; strong?: boolean; tone?: 'amber' | 'red' | 'green' }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 py-1.5 text-sm', strong && 'font-bold text-fg')}>
      <dt className={cn(!strong && 'text-muted')}>{k}</dt>
      <dd className={cn('min-w-0 text-end', tone === 'amber' && 'text-amber-700 dark:text-amber-300', tone === 'red' && 'text-red-700 dark:text-red-400', tone === 'green' && 'text-emerald-700 dark:text-emerald-400', !tone && 'text-fg')}>{children}</dd>
    </div>
  );
}

/** Choice chips used for reasons. */
export function Chips<T extends string>({ value, options, onChange, label }: { value: T | ''; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn('min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors', value === o.value ? 'border-brand-500 bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'border-border text-muted')}>{o.label}</button>
      ))}
    </div>
  );
}

/** Fixed action bar above the tab bar (thumb zone). The page reserves room for it with `pb-28`. */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div data-m-actionbar className="fixed inset-x-0 z-20 mx-auto max-w-[480px] border-t border-border bg-surface/95 px-4 py-3 backdrop-blur" style={{ bottom: 'calc(64px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom)))' }}>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}
