// The phone's back button (and the browser's) closes a full-screen overlay of the «videoshop» and «zoom» free apps
// instead of leaving the page: one history entry is added while the overlay is open and removed when it closes.
// Safe under React's development double-mount (the entry is only dropped once the overlay is really gone).
import { useEffect, useRef } from 'react';

export function useBackClose(onClose: () => void): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const id = useRef(Math.random().toString(36).slice(2));
  const pushed = useRef(false);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    if (!pushed.current) { history.pushState({ ...(history.state ?? {}), lakOverlay: id.current }, '', location.href); pushed.current = true; }
    const onPop = () => { if (history.state?.lakOverlay === id.current) return; pushed.current = false; closeRef.current(); };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      alive.current = false;
      window.setTimeout(() => {
        if (alive.current || !pushed.current) return;
        pushed.current = false;
        if (history.state?.lakOverlay === id.current) history.back();
      }, 0);
    };
  }, []);
}

/** Where a full-screen overlay is drawn: inside the store's root (keeps its fonts, colours and dark mode), else body. */
export const overlayRoot = (): HTMLElement => (document.querySelector<HTMLElement>('.lak[data-store]') ?? document.body);
