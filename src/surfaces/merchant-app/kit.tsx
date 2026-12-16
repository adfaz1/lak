// Mobile building blocks for the merchant app. Built on the LAK design system (src/ds) so colours, type, dark mode
// and RTL match the dashboard; sized for thumbs (44px+ targets) and safe areas.
import { useEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLang } from '../../core/lang';
import { cn } from '../../ds/ui';

/** Sticky top bar: back link (optional), title, up to two actions. */
export function TopBar({ title, sub, back, actions }: { title: ReactNode; sub?: ReactNode; back?: { href: string; label: string }; actions?: ReactNode }) {
  const { lang } = useLang();
  const Back = lang === 'ar' ? ChevronRight : ChevronLeft;
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-surface/90 backdrop-blur supports-[backdrop-filter]:bg-surface/75" style={{ paddingTop: 'var(--safe-area-inset-top, env(safe-area-inset-top))' }}>
      <div className="flex min-h-14 items-center gap-2 px-3">
        {back && <a href={back.href} className="-ms-1 grid size-11 shrink-0 place-items-center rounded-full text-fg hover:bg-surface-2" aria-label={back.label}><Back className="size-6" aria-hidden="true" /></a>}
        <div className={cn('min-w-0 flex-1', !back && 'ps-1')}>
          <h1 className="truncate text-lg font-bold leading-tight text-fg">{title}</h1>
          {sub && <p className="truncate text-xs text-muted">{sub}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
    </header>
  );
}

/** Round 44px icon button for the top bar. */
export function BarButton({ label, className, children, ...p }: ComponentPropsWithoutRef<'button'> & { label: string }) {
  return <button type="button" aria-label={label} title={label} className={cn('relative grid size-11 place-items-center rounded-full text-fg hover:bg-surface-2', className)} {...p}>{children}</button>;
}

/** A titled group of rows/cards. */
export function Section({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('px-4', className)}>
      {(title || action) && <div className="mb-2 flex items-end justify-between gap-2"><h2 className="text-sm font-bold text-fg">{title}</h2>{action}</div>}
      {children}
    </section>
  );
}

/** A tappable row (link or button) at least 56px tall. */
export function Row({ href, onClick, lead, title, sub, trail, className, ...rest }: { href?: string; onClick?: () => void; lead?: ReactNode; title: ReactNode; sub?: ReactNode; trail?: ReactNode; className?: string } & Record<`data-${string}`, string>) {
  const body = (
    <>
      {lead && <span className="shrink-0">{lead}</span>}
      <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-fg">{title}</span>{sub && <span className="mt-0.5 block truncate text-xs text-muted">{sub}</span>}</span>
      {trail && <span className="shrink-0 text-end">{trail}</span>}
    </>
  );
  const cls = cn('flex min-h-14 w-full items-center gap-3 no-underline px-4 py-2.5 text-start active:bg-surface-2', className);
  if (href) return <a href={href} className={cls} {...rest}>{body}</a>;
  if (onClick) return <button type="button" onClick={onClick} className={cls} {...rest}>{body}</button>;
  return <div className={cls} {...rest}>{body}</div>;
}

/** Card-like list container with dividers. */
export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface', className)}>{children}</div>;
}

/** Bottom sheet (modal). Closes on Escape and on the backdrop; focus moves into it. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = o; prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="presentation">
      <button type="button" aria-label="×" tabIndex={-1} className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} data-m-sheet
        className="relative flex max-h-[88dvh] w-full max-w-[480px] flex-col rounded-t-3xl bg-surface shadow-2xl outline-none"
        style={{ paddingBottom: 'var(--safe-area-inset-bottom, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-border" aria-hidden="true" />
        <h2 className="px-5 pb-2 pt-3 text-lg font-bold text-fg">{title}</h2>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="flex gap-2 border-t border-border px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/** Big full-width action button (thumb zone). */
export function BigButton({ tone = 'primary', className, children, ...p }: ComponentPropsWithoutRef<'button'> & { tone?: 'primary' | 'secondary' | 'danger' }) {
  const t = tone === 'primary' ? 'bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-600/50'
    : tone === 'danger' ? 'bg-red-600 text-white hover:bg-red-700' : 'border border-border bg-surface text-fg hover:bg-surface-2';
  return <button type="button" className={cn('inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-bold transition-colors disabled:cursor-not-allowed', t, className)} {...p}>{children}</button>;
}

/** Small pill counter. */
export const Count = ({ n, className }: { n: number; className?: string }) => (n > 0 ? <span className={cn('inline-grid min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-5 text-white', className)}><bdi dir="ltr">{n > 99 ? '99+' : n}</bdi></span> : null);

/** Page body with room for the tab bar. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('space-y-5 pb-6 pt-4', className)}>{children}</div>;
}
