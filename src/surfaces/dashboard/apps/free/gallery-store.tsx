// The product page's photo area when the «360° view» or «Images by colour» free app is on (installed and not paused).
// With neither, it is exactly the store's single product photo. «Images by colour»: the gallery shows the merchant's
// product images and, once a colour is picked, only that colour's images (plus shared ones if the merchant chose so),
// jumping back to the first. «360°»: a «360°» tile next to the photos opens the turnable view in place.
import { useEffect, useState } from 'react';
import { ImageOff, Rotate3d } from 'lucide-react';
import { cn } from '../../../../ds/ui';
import { productsStore } from '../../../merchant/stores';
import { colorText } from '../../../merchant/catalog';
import { mediaOf, mediaSrc } from '../../products/model';
import { ProductPhoto, useS } from '../../../storefront/kit';
import { colorInfo, type ColorId, type Product } from '../../../storefront/domain';
import { freeAppsStore, isOn } from './registry';
import { settingsOf, countShown } from './store-runtime';
import { COLORIMG_DEFAULTS, filterGallery, imageColors } from './colorimages-model';
import { SpinViewer, useSpin } from './spin360-store';

interface Img { id: string; src?: string; alt: string; colors: string[] }

/** The merchant's images of a product with the colours each shows (only while «Images by colour» is on). */
export function useColorImages(productId: string): { images: Img[]; shared: boolean } | null {
  const apps = freeAppsStore.use();
  const products = productsStore.use();
  if (!isOn(apps, 'colorimages')) return null;
  const mp = products.find((x) => x.id === productId);
  if (!mp) return null;
  const s = settingsOf(apps, 'colorimages', COLORIMG_DEFAULTS);
  const images = mediaOf(mp).map((m) => ({ id: m.id, src: mediaSrc(m, 'large'), alt: m.alt || m.label.en, colors: imageColors(s.map ?? {}, productId, m) }));
  return images.length ? { images, shared: s.shared } : null;
}

const HERO = '-mx-4 rounded-none sm:mx-0 sm:rounded-3xl';

export function StoreGallery({ p, color }: { p: Product; color?: ColorId }) {
  const { l, lang } = useS();
  const tx = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const spin = useSpin(p.id);
  const ci = useColorImages(p.id);
  const [idx, setIdx] = useState(0);
  const [view, setView] = useState<'photo' | '360'>('photo');
  // A newly picked colour starts its photos from the first one.
  useEffect(() => { setIdx(0); setView('photo'); }, [color]);
  useEffect(() => { if (spin && view === '360') countShown('spin360', `spin:${p.id}`); }, [spin, view, p.id]);
  const own = !!ci && !!color && filterGallery(ci.images, color, ci.shared).matched;
  useEffect(() => { if (own) countShown('colorimages', `ci:${p.id}:${color}`); }, [own, p.id, color]);

  // Neither app applies to this product: the store's photo exactly as before.
  if (!spin && !ci) return <ProductPhoto p={p} color={color} variant="hero" eager className={HERO} />;

  const filtered = ci ? filterGallery(ci.images, color, ci.shared) : null;
  const list = filtered?.list ?? [];
  const cur = list[Math.min(idx, Math.max(0, list.length - 1))];
  const colorName = color ? l(colorInfo(color).name) || colorText(color, lang) : '';
  const tiles = list.length + (spin ? 1 : 0);

  return (
    <div className="space-y-3" data-free-app={ci ? 'colorimages' : 'spin360'}>
      <div className={cn('relative', HERO, 'overflow-hidden')}>
        {view === '360' && spin ? (
          <SpinViewer frames={spin.frames} start={spin.set.start} auto={spin.set.auto} reverse={spin.s.reverse} sensitivity={spin.s.sensitivity} name={l(p.name)} track className="aspect-[4/5]" />
        ) : ci && cur ? (
          <span className="relative block aspect-[4/5] overflow-hidden bg-surface-2">
            {cur.src ? <img key={cur.id} src={cur.src} alt={cur.alt} className="absolute inset-0 size-full object-cover" />
              : <span role="img" aria-label={cur.alt} className="absolute inset-0 grid place-items-center text-muted"><ImageOff className="size-8" strokeWidth={1.25} aria-hidden="true" /></span>}
            {color && filtered && !filtered.matched && (
              <span className="absolute bottom-3 start-3 rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white backdrop-blur">{tx(`لا صور خاصة باللون ${colorName} بعد`, `No photos of ${colorName} yet`)}</span>
            )}
          </span>
        ) : (
          <ProductPhoto p={p} color={color} variant="hero" eager />
        )}
      </div>
      {tiles > 1 || spin ? (
        <div className="flex gap-2 overflow-x-auto px-0.5 pb-1" role="group" aria-label={tx('صور المنتج', 'Product photos')}>
          {ci ? list.map((im, i) => (
            <button key={im.id} type="button" onClick={() => { setIdx(i); setView('photo'); }} aria-pressed={view === 'photo' && cur?.id === im.id}
              aria-label={tx(`الصورة ${i + 1} من ${list.length}`, `Photo ${i + 1} of ${list.length}`)}
              className={cn('relative size-16 shrink-0 overflow-hidden rounded-xl bg-surface-2 ring-1 ring-border sm:size-20', view === 'photo' && cur?.id === im.id && 'ring-2 ring-fg')}>
              {im.src ? <img src={im.src} alt="" className="absolute inset-0 size-full object-cover" /> : <ImageOff className="absolute inset-0 m-auto size-5 text-muted" aria-hidden="true" />}
            </button>
          )) : (
            <button type="button" onClick={() => setView('photo')} aria-pressed={view === 'photo'} aria-label={tx('الصورة', 'Photo')}
              className={cn('relative size-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-border sm:size-20', view === 'photo' && 'ring-2 ring-fg')}>
              <ProductPhoto p={p} color={color} variant="thumb" className="!rounded-none" />
            </button>
          )}
          {spin && (
            <button type="button" onClick={() => setView('360')} aria-pressed={view === '360'} aria-label={tx('عرض 360°: دوّر المنتج', '360° view: turn the product')}
              className={cn('grid size-16 shrink-0 place-items-center rounded-xl bg-surface-2 text-fg ring-1 ring-border sm:size-20', view === '360' && 'ring-2 ring-fg')}>
              <span className="flex flex-col items-center gap-0.5 text-[12px] font-semibold"><Rotate3d className="size-5" aria-hidden="true" /><bdi>360°</bdi></span>
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
