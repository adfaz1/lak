// Sticky buy bar in the online store (free app «stickybuy», only when installed and on). Phones only: once the product
// page's own add-to-bag row scrolls out of view, a bar with the price and the same button stays at the bottom; it
// hides when the real button is back. It uses the page's own add action, so options, stock and limits behave the same.
import { useEffect, useState, type RefObject } from 'react';
import { ShoppingBag } from 'lucide-react';
import { navigate } from '../../../../core/router';
import { Button, Money, useTx } from '../../../../ds/ui';
import { to } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { PHONE_MAX, STICKY_DEFAULTS, stickyVisible, type StickySettings } from './stickybuy-model';
import { countShown, settingsOf } from './store-runtime';
import { bump } from './product-runtime';

export function useSticky(): StickySettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'stickybuy') ? settingsOf(apps, 'stickybuy', STICKY_DEFAULTS) : null;
}

function useInView(ref: RefObject<HTMLElement>, on: boolean): boolean {
  const [inView, setInView] = useState(true);
  // The page can mount the button after a first render (loading state), so the element is re-checked each render.
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => { if (ref.current !== el) setEl(ref.current); });
  useEffect(() => {
    if (!on || !el) return;
    // «Out of view» = scrolled past (above the screen); below the screen it hasn't been reached yet.
    let raf = 0;
    const check = () => { raf = 0; setInView(el.getBoundingClientRect().bottom > 0); };
    const onScroll = () => { if (!raf) raf = window.requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) window.cancelAnimationFrame(raf); };
  }, [el, on]);
  return inView;
}
function useWidth(): number {
  const [w, setW] = useState(() => (typeof window === 'undefined' ? 1440 : window.innerWidth));
  useEffect(() => { const f = () => setW(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return w;
}

/** The bar itself (also used by the dashboard preview). */
export function StickyBar({ s, name, price, label, onClick, fixed = true, disabled }: { s: StickySettings; name: string; price: number; label: string; onClick: () => void; fixed?: boolean; disabled?: boolean }) {
  const tx = useTx();
  return (
    <div className={fixed ? 'fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur sm:hidden' : 'rounded-xl border border-border bg-surface px-3 py-3'} data-free-app="stickybuy">
      <div className="flex items-center gap-3">
        {(s.showName || s.showPrice) && (
          <div className="min-w-0 flex-1">
            {s.showName && <p className="truncate text-[13px] font-medium">{name}</p>}
            {s.showPrice && <Money v={price} className="text-[15px] font-semibold" />}
          </div>
        )}
        <Button className={s.showName || s.showPrice ? 'h-11 shrink-0 px-5' : 'h-11 w-full'} onClick={onClick} disabled={disabled}>
          <ShoppingBag className="size-4" aria-hidden="true" />{s.action === 'buy' ? tx('اشترِ الآن', 'Buy now') : label}
        </Button>
      </div>
    </div>
  );
}

/** Product page. `onAdd` is the page's own add action and returns true when something was added. */
export function StoreStickyBuy({ target, name, price, label, buyable, onAdd }: { target: RefObject<HTMLElement>; name: string; price: number; label: string; buyable: boolean; onAdd: () => boolean }) {
  const s = useSticky();
  const width = useWidth();
  const inView = useInView(target, !!s && width < PHONE_MAX);
  const show = !!s && stickyVisible({ on: true, width, buttonInView: inView, buyable });
  useEffect(() => { if (show) countShown('stickybuy', `sticky:${location.hash.split('?')[0]}`); }, [show]);
  if (!show) return null;
  const click = () => {
    const ok = onAdd();
    if (!ok) { target.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    bump('stickybuy', 'add');
    if (s!.action === 'buy') navigate(to('/checkout'));
  };
  return <StickyBar s={s!} name={name} price={price} label={label} onClick={click} />;
}
