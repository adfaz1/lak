// Small pieces shared by the «المزيد» screens: a withheld-page state, a figure tile and an accessible bar list.
import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { roleName, useRole } from '../../dashboard/marketing/access';
import { EmptyState, cn, useTx } from '../../../ds/ui';
import { TopBar, Page } from '../kit';
import { mhref } from '../nav';

export const backToMore = (tx: (a: string, e: string) => string) => ({ href: mhref('more'), label: tx('المزيد', 'More') });

/** A whole screen the current role may not open: says why and offers the way back, without showing any data. */
export function NoAccessScreen({ title }: { title: string }) {
  const tx = useTx();
  const role = useRole();
  return (
    <>
      <TopBar title={title} back={backToMore(tx)} />
      <Page><div className="px-4" data-m-noaccess="">
        <EmptyState as="h2" icon={<Lock className="size-6" aria-hidden="true" />} title={tx('ليست ضمن صلاحيات دورك', 'Not part of your role')}
          action={<a className="font-semibold text-brand-700 dark:text-brand-300" href={mhref('team')}>{tx('الفريق والأدوار', 'Team & roles')}</a>}>
          {tx(`دورك الحالي (${roleName(role, tx)}) لا يشمل هذا القسم، ولا تظهر أرقامه. اطلب من مالك المتجر تعديل دورك.`, `Your current role (${roleName(role, tx)}) does not include this section, so its figures are hidden. Ask the store owner to change your role.`)}
        </EmptyState>
      </div></Page>
    </>
  );
}

export function Tile({ label, value, sub, strong, className }: { label: ReactNode; value: ReactNode; sub?: ReactNode; strong?: boolean; className?: string }) {
  return (
    <div className={cn('min-w-0 rounded-2xl border bg-surface p-3.5', strong ? 'border-brand-300 dark:border-brand-500/40' : 'border-border', className)}>
      <p className="truncate text-xs font-medium text-muted">{label}</p>
      <p className={cn('mt-1 font-bold tabular-nums text-fg', strong ? 'text-2xl' : 'text-lg')}>{value}</p>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </div>
  );
}

/**
 * Horizontal bars, one per row, labelled in text (the bar is decoration; the value is always written).
 * `max` defaults to the largest value so the longest bar fills the width.
 */
export function BarList({ rows, label, max }: { rows: { key: string; label: ReactNode; value: number; display: ReactNode; sub?: ReactNode }[]; label: string; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul aria-label={label} className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="min-w-0">
          <div className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate font-medium text-fg">{r.label}</span><span className="shrink-0 font-semibold tabular-nums text-fg">{r.display}</span></div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(r.value > 0 ? 2 : 0, Math.round((r.value / top) * 100))}%` }} /></div>
          {r.sub && <p className="mt-1 text-xs text-muted">{r.sub}</p>}
        </li>
      ))}
    </ul>
  );
}
