import { Fragment, useRef, useState, type ReactNode } from 'react';
import { Bell, Check, ChevronDown, Heart, RotateCcw, ShoppingBag, Truck } from 'lucide-react';
import { replace, type Route } from '../../../core/router';
import { Alert, Select } from '../../../ds/kit';
import { Button, EmptyState, InfoHint, LinkButton, cn, useTx } from '../../../ds/ui';
import { settingsStore } from '../../merchant/stores';
import { shopperView } from '../../dashboard/storefront/model';
import {
  addToCart, colorInfo, deliveryEstimate, findByOpts, findVariant, inStock, missingOptions, missingOpts, pickedOpts, productById, valueSoldOut,
  stockLevel, type CityId, type ColorId,
} from '../domain';
import { Crumbs, H2, PANEL, Price, Stepper, Swatch, WRAP, sizeLabel, to, useS, variantLabel } from '../kit';
import { cartStore, toggleWish } from '../state';
import { useCatalog, useCategories, useConfig } from '../data';
import { deliverableCities, shipOptions } from '../bridge';
import { locationsStore, notifyStore } from '../../merchant/stores';
import { addNotify } from '../../merchant/demand';
import { riyadhDate } from '../bridge';
import { ProductGrid } from './Listing';
import { ProductReviews } from '../../dashboard/marketing/storefront-reviews';
import { AskQuestion } from './Help';
import { ProductDetails, ProductFacts, SlotPicker } from '../../dashboard/products/storefront-parts';
import { StoreProof } from '../../dashboard/apps/free/proof-store';
import { StoreBarProduct } from '../../dashboard/apps/free/bar-store';
import { useHolidayPause } from '../../dashboard/apps/free/hours-store';
import { StoreOftenBought } from '../../dashboard/apps/free/upsell-store';
import { StoreVolumeTable } from '../../dashboard/apps/free/volume-store';
import { StoreGiftProduct } from '../../dashboard/apps/free/freegift-store';
import { CompareToggle } from '../../dashboard/apps/free/compare-store';
import { StoreRecentRow, StoreRecentTrack } from '../../dashboard/apps/free/recent-store';
import { StoreStickyBuy } from '../../dashboard/apps/free/stickybuy-store';
import { StoreFitFinder } from '../../dashboard/apps/free/fitfinder-store';
import { StoreBadgeInline } from '../../dashboard/apps/free/badges-store';
import { StoreShipToday } from '../../dashboard/apps/free/shiptoday-store';
import { StoreGallery } from '../../dashboard/apps/free/gallery-store';
import { StoreZoom } from '../../dashboard/apps/free/zoom-store';
import { StoreProductVideos } from '../../dashboard/apps/free/videoshop-store';
import { useWishIds } from '../../dashboard/apps/free/wishlist-hooks';
import { StoreProductFaq } from '../../dashboard/apps/free/marketing-store';
import { StoreLinkedSwatches } from '../../dashboard/apps/free/swatches-store';
import { StoreSubscribeChoice } from '../../dashboard/apps/free/subscribe-store';
import { StoreGoldFacts } from '../../dashboard/apps/free/goldprice-store';
import { StoreTryOnButton } from '../../dashboard/apps/free/tryon-store';
import { useSfTheme, useThemeKit } from '../themes/kit';
import { productLayoutOf, type AfterPart, type ProductPart } from '../themes/contract';

export default function ProductPage({ route, id }: { route: Route; id: string }) {
  const { t, l, lang, dl, m } = useS();
  const products = useCatalog();
  const cats = useCategories();
  const cfg = useConfig();
  const cart = cartStore.use();
  const wishIds = useWishIds(); // the guest's list when the «wishlist» free app is on; the account list otherwise
  const holidayPaused = useHolidayPause();
  const canOrder = shopperView(settingsStore.use().status) === 'open' && !holidayPaused;
  const p = productById(products, id);
  const tx = useTx();
  // Catalogue extras (type, brand, details, size chart, pre-order, purchase limits) from the merchant's dashboard.
  const x = p?.x;
  const minQ = x?.limits?.min ?? 1;
  const [qty, setQty] = useState(minQ);
  const [err, setErr] = useState<string[]>([]);
  const [added, setAdded] = useState<string | null>(null);
  const [city, setCity] = useState<CityId>('riyadh');
  const locations = locationsStore.use();
  const [notify, setNotify] = useState<string[]>([]);
  const colorRef = useRef<HTMLFieldSetElement>(null);
  const sizeRef = useRef<HTMLFieldSetElement>(null);
  const optsRef = useRef<HTMLDivElement>(null);
  const buyRef = useRef<HTMLDivElement>(null);
  const { design, preview } = useSfTheme();
  const kit = useThemeKit();
  const pl = productLayoutOf(design);

  if (!p) {
    return (
      <div className={cn(WRAP, 'py-16')}>
        <EmptyState as="h1" title={t.gone} action={<LinkButton href={to('/c/all')}>{t.all}</LinkButton>} />
      </div>
    );
  }

  const qColor = route.query.get('color') ?? undefined;
  const qSize = route.query.get('size') ?? undefined;
  // Single-option axes are preselected: there is nothing to choose.
  const color = (p.colors.length === 1 ? p.colors[0] : p.colors.includes(qColor as ColorId) ? qColor : undefined) as ColorId | undefined;
  const size = p.sizes.length === 1 ? p.sizes[0] : p.sizes.includes(qSize ?? '') ? qSize : undefined;
  // Free options (الوزن، الطحن…): one pick per option in the address (?o0=…&o1=…), so a shared link keeps the choice.
  const free = !!p.options?.length;
  const sel = free ? pickedOpts(p, (i) => route.query.get(`o${i}`)) : [];
  const variant = free ? findByOpts(p, sel) : findVariant(p, color, size);
  const inBag = variant ? cart.lines.find((x) => x.vid === variant.id)?.qty ?? 0 : 0;
  const room = variant ? Math.max(0, variant.stock - inBag) : 0;
  const wish = wishIds.includes(p.id);
  const cat = cats.find((c) => c.id === p.cat) ?? { id: p.cat, name: p.catName };
  const isPerfume = p.cat === 'fragrance';
  const cities = deliverableCities(cfg.zones);
  // Delivery methods the merchant's shipping setup offers for one unit to this city; the promise shown is the fastest.
  const shipList = shipOptions(cfg, city, [{ productId: p.id, cat: p.cat, qty: 1, amount: variant?.price ?? Math.min(...p.variants.map((v) => v.price)), weight: variant?.weight ?? p.weight, ships: x?.ships, perishable: x?.perishable }], { now: Date.now(), locations });
  const std = [...shipList].sort((a, b) => (a.handling ?? 1) + (a.transit[a.zones[0]]?.[1] ?? 0) - ((b.handling ?? 1) + (b.transit[b.zones[0]]?.[1] ?? 0)))[0];
  const est = std && deliveryEstimate(std, city, Date.now());
  const price = variant?.price ?? Math.min(...p.variants.map((v) => v.price));
  const sameCat = products.filter((x) => x.cat === p.cat && x.id !== p.id);
  const related = [...sameCat, ...products.filter((x) => x.cat !== p.cat && inStock(x)).sort((a, b) => a.rank - b.rank)].slice(0, 4);
  const soldOutVariant = !!variant && variant.stock <= 0;

  const pickOpt = (i: number, v: string) => {
    setErr((e) => e.filter((x) => x !== `o${i}`));
    setAdded(null);
    setQty(minQ);
    replace(to(`/p/${p.id}`, Object.fromEntries((p.options ?? []).map((_, j) => [`o${j}`, j === i ? v : route.query.get(`o${j}`) ?? undefined]))));
  };
  const pick = (k: 'color' | 'size', v: string) => {
    setErr((e) => e.filter((x) => x !== k));
    setAdded(null);
    setQty(minQ);
    replace(to(`/p/${p.id}`, { color: k === 'color' ? v : qColor, size: k === 'size' ? v : qSize }));
  };

  // Returns whether something was added (the sticky buy bar goes on to checkout only then).
  const add = (): boolean => {
    if (free) {
      const miss = missingOpts(p, sel);
      if (miss.length) {
        setErr(miss.map((i) => `o${i}`));
        optsRef.current?.querySelector<HTMLInputElement>(`[name="sf-o${miss[0]}"]`)?.focus();
        return false;
      }
      if (!variant || room <= 0 || !canOrder) return false;
      cartStore.set((c) => addToCart(c, variant.id, Math.min(qty, room), variant.stock));
      setAdded(variantLabel(p, undefined, variant.size, lang));
      setQty(minQ);
      return true;
    }
    const missing = missingOptions(p, color, size);
    if (missing.length) {
      setErr(missing);
      (missing[0] === 'color' ? colorRef : sizeRef).current?.querySelector('input')?.focus();
      return false;
    }
    if (!variant || room <= 0 || !canOrder) return false;
    cartStore.set((c) => addToCart(c, variant.id, Math.min(qty, room), variant.stock));
    setAdded(variantLabel(p, color, size, lang));
    setQty(minQ);
    return true;
  };

  const sizeVariants = (s: string) => p.variants.filter((v) => v.size === s && (!color || v.color === color));
  const colorVariants = (c: ColorId) => p.variants.filter((v) => v.color === c && (!size || v.size === size));
  const soldAll = (vs: { stock: number }[]) => vs.length > 0 && vs.every((v) => v.stock <= 0);
  const level = variant && stockLevel(variant);
  // Nothing can be bought: every variant is out, or the chosen one is. Offer a back-in-stock alert instead of an inert button.
  const allOut = soldAll(p.variants);
  const unavailable = allOut || soldOutVariant;
  const notifyKey = allOut ? p.id : variant?.id ?? p.id;
  const notified = notify.includes(notifyKey);

  // The page in parts, so a theme can arrange them (contract.ts → ProductPageProps); the base layout follows.
  const crumbs = <Crumbs items={[{ label: t.home, href: to() }, { label: l(cat.name), href: to(`/c/${cat.id}`) }, { label: l(p.name) }]} />;
  const gallery = (
    <>
      {/* The store's photo; a gallery when «Images by colour» or «360° view» (free apps) is on. */}
      <StoreZoom name={l(p.name)}><StoreGallery p={p} color={color} /></StoreZoom>
      {/* «Virtual try-on» free app: opens the camera try-on on the shade picked here. */}
      <StoreTryOnButton p={p} variantId={variant?.id} className="mt-3 w-full" />
      <StoreProductVideos productId={p.id} />
    </>
  );
  const part_header = (
    <>
      <div className="space-y-3">
        <a href={to(`/c/${cat.id}`)} className="text-[13px] font-semibold text-brand-700 hover:underline dark:text-brand-300">{l(cat.name)}</a>
        <h1 className="text-[length:var(--sf-h1-sm,26px)] font-semibold leading-tight tracking-tight sm:text-[length:var(--sf-h1,34px)]">{l(p.name)}</h1>
        <div className="flex flex-wrap items-baseline gap-3">
          <Price v={price} compareAt={variant?.compareAt ?? p.compareAt} from={!variant && new Set(p.variants.map((v) => v.price)).size > 1} className="text-xl" />
          <span className="text-xs text-muted">{t.inclVat}</span>
          {allOut && <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted">{t.soldOut}</span>}
          {!allOut && <StoreBadgeInline p={p} />}
        </div>
        <p className="max-w-prose leading-relaxed text-muted">{l(p.blurb)}</p>
      </div>
    </>
  );
  const part_facts = (
    <>
      {x && <ProductFacts x={x} price={price} brandHref={x.brand ? to('/c/all', { brand: x.brand.id }) : undefined} />}
      <StoreGoldFacts productId={p.id} />
      {x?.type === 'booking' && (
        <div ref={sizeRef as never}>
          <SlotPicker slots={p.variants.map((v) => ({ id: v.id, size: v.size ?? '', left: v.stock }))} value={size} onPick={(s) => pick('size', s)} error={err.includes('size') ? tx('اختر موعدًا', 'Choose a time') : undefined} />
        </div>
      )}
    </>
  );
  const part_options = (
    <>
      <StoreLinkedSwatches p={p} />{/* «Linked colour swatches» free app: sibling products as colours */}
      {free && (
        <div ref={optsRef} className="space-y-5">
          {p.options!.map((o, i) => o.values.length > 1 && (
            <fieldset key={o.id} aria-describedby={err.includes(`o${i}`) ? `sf-err-o${i}` : undefined}>
              <legend className="mb-3 text-sm font-semibold">{l(o.name)}{sel[i] && <span className="font-normal text-muted"> · {l(o.values.find((x) => x.v === sel[i])!.label)}</span>}</legend>
              <div className="flex flex-wrap gap-2.5">
                {o.values.map((x) => {
                  const out = valueSoldOut(p, sel, i, x.v);
                  const name = `${l(x.label)}${out ? ` – ${t.soldOut}` : ''}`;
                  const ring = 'has-[:checked]:ring-2 has-[:checked]:ring-fg has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500';
                  const input = <input type="radio" name={`sf-o${i}`} className="sr-only" checked={sel[i] === x.v} onChange={() => pickOpt(i, x.v)} />;
                  if (o.display === 'swatch') return (
                    <label key={x.v} title={l(x.label)} className={cn('relative grid size-11 cursor-pointer place-items-center rounded-full ring-1 ring-border transition-shadow', ring, err.includes(`o${i}`) && 'ring-red-500')}>
                      {input}<span aria-hidden="true" className="size-8 rounded-full ring-1 ring-black/10 dark:ring-white/20" style={{ background: x.hex ?? '#b8b0a4' }} />
                      {out && <span aria-hidden="true" className="absolute h-px w-9 -rotate-45 bg-fg/70" />}
                      <span className="sr-only">{name}</span>
                    </label>
                  );
                  if (o.display === 'image') return (
                    <label key={x.v} className={cn('relative flex w-20 cursor-pointer flex-col items-center gap-1 rounded-xl p-1 text-xs ring-1 ring-border transition-shadow', ring, err.includes(`o${i}`) && 'ring-red-500', out && 'text-subtle')}>
                      {input}
                      {x.img ? <img src={x.img} alt="" className="aspect-square w-full rounded-lg object-cover" /> : <span aria-hidden="true" className="grid aspect-square w-full place-items-center rounded-lg bg-surface-2 text-[11px] text-muted">{l(x.label).slice(0, 6)}</span>}
                      <bdi className={cn('line-clamp-1', out && 'line-through')}>{l(x.label)}</bdi>
                      {out && <span className="sr-only"> – {t.soldOut}</span>}
                    </label>
                  );
                  return (
                    <label key={x.v} className={cn('inline-flex h-11 min-w-14 cursor-pointer items-center justify-center rounded-xl border bg-surface px-4 text-sm font-medium transition-colors hover:border-fg/50 has-[:checked]:border-fg has-[:checked]:bg-fg has-[:checked]:text-bg has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500',
                      err.includes(`o${i}`) ? 'border-red-500' : 'border-border', out && 'text-subtle line-through')}>
                      {input}<bdi>{l(x.label)}</bdi>{out && <span className="sr-only"> – {t.soldOut}</span>}
                    </label>
                  );
                })}
              </div>
              {err.includes(`o${i}`) && <p id={`sf-err-o${i}`} role="alert" className="mt-2 text-[13px] font-medium text-red-600 dark:text-red-400">{lang === 'ar' ? `اختر ${o.name.ar}` : `Choose ${o.name.en.toLowerCase() || 'an option'}`}</p>}
            </fieldset>
          ))}
          {sel.every((x) => x !== undefined) && !variant && <p className="text-[13px] text-muted">{lang === 'ar' ? 'هذا الاختيار غير متوفر؛ جرّب قيمة أخرى.' : 'This combination is not sold; try another value.'}</p>}
        </div>
      )}

      {!free && p.colors.length > 1 && (
        <fieldset ref={colorRef} aria-describedby={err.includes('color') ? 'sf-err-color' : undefined}>
          <legend className="mb-3 text-sm font-semibold">{t.color}{color && <span className="font-normal text-muted"> · {l(colorInfo(color).name)}</span>}</legend>
          <div className="flex flex-wrap gap-2.5">
            {p.colors.map((c) => {
              const out = soldAll(colorVariants(c));
              return (
                <label key={c} title={l(colorInfo(c).name)} className={cn('relative grid size-11 cursor-pointer place-items-center rounded-full ring-1 ring-border transition-shadow has-[:checked]:ring-2 has-[:checked]:ring-fg has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500', err.includes('color') && 'ring-red-500')}>
                  <input type="radio" name="sf-color" className="sr-only" checked={color === c} onChange={() => pick('color', c)} />
                  <Swatch c={c} size={32} />
                  {out && <span aria-hidden="true" className="absolute h-px w-9 -rotate-45 bg-fg/70" />}
                  <span className="sr-only">{l(colorInfo(c).name)}{out ? ` – ${t.soldOut}` : ''}</span>
                </label>
              );
            })}
          </div>
          {err.includes('color') && <p id="sf-err-color" role="alert" className="mt-2 text-[13px] font-medium text-red-600 dark:text-red-400">{t.chooseColor}</p>}
        </fieldset>
      )}

      {!free && p.sizes.length > 1 && x?.type !== 'booking' && (
        <fieldset ref={sizeRef} aria-describedby={err.includes('size') ? 'sf-err-size' : undefined}>
          <legend className="mb-3 text-sm font-semibold">{isPerfume ? t.volume : t.size}</legend>
          <div className="-mt-1 mb-3 empty:hidden"><StoreFitFinder chart={x?.chart} sizes={p.sizes} onPick={(s) => pick('size', s)} /></div>
          <div className="flex flex-wrap gap-2">
            {p.sizes.map((s) => {
              const out = soldAll(sizeVariants(s));
              return (
                <label key={s} className={cn('inline-flex h-11 min-w-14 cursor-pointer items-center justify-center rounded-xl border bg-surface px-4 text-sm font-medium transition-colors hover:border-fg/50 has-[:checked]:border-fg has-[:checked]:bg-fg has-[:checked]:text-bg has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500',
                  err.includes('size') ? 'border-red-500' : 'border-border', out && 'text-subtle line-through')}>
                  <input type="radio" name="sf-size" className="sr-only" checked={size === s} onChange={() => pick('size', s)} />
                  <bdi>{sizeLabel(s, lang)}</bdi>
                  {out && <span className="sr-only"> – {t.soldOut}</span>}
                </label>
              );
            })}
          </div>
          {err.includes('size') && <p id="sf-err-size" role="alert" className="mt-2 text-[13px] font-medium text-red-600 dark:text-red-400">{isPerfume ? t.chooseVolume : t.chooseSize}</p>}
        </fieldset>
      )}
    </>
  );
  const part_stock = (
    <>
      {variant && level && (
        <p role="status" className="flex items-center gap-2 text-sm">
          <span aria-hidden="true" className={cn('size-2 rounded-full', level === 'in' ? 'bg-emerald-500' : level === 'low' ? 'bg-amber-500' : 'bg-red-500')} />
          <span className="font-medium">{t.stock[level]}</span>
          {(free || p.colors.length + p.sizes.length > 0) && <span className="text-muted">· {free ? variantLabel(p, undefined, variant.size, lang) : variantLabel(p, color, size, lang)}</span>}
          {variant.weight !== undefined && <span className="text-muted" data-testid="sf-variant-weight">· {lang === 'ar' ? `الوزن ${(variant.weight / 1000).toLocaleString('en-US')} كجم` : `Weight ${(variant.weight / 1000).toLocaleString('en-US')} kg`}</span>}
        </p>
      )}
      {allOut ? <p role="status" className="text-sm font-medium">{free || p.colors.length + p.sizes.length > 0 ? t.allOut : t.allOutOne}</p> : soldOutVariant && <p className="text-[13px] text-muted">{t.optSoldOut}</p>}
      {variant && variant.stock > 0 && room <= 0 && <p className="text-[13px] text-muted">{t.maxed}</p>}
      {!allOut && <StoreProof p={p} variant={variant} />}
    </>
  );
  const part_buy = (
    <>
      {!unavailable && <StoreSubscribeChoice productId={p.id} unit={price} />}
      <div ref={buyRef} className="flex items-center gap-2">
        {unavailable ? (
          <Button size="lg" variant="secondary" className="h-12 flex-1" disabled={notified} onClick={() => {
            setNotify((n) => [...n, notifyKey]);
            // The merchant's «notify me» demand report counts this request against the SKU (any option when none was chosen).
            const skuOf = (vid: string) => vid.split('~')[1] ?? '';
            const sku = !allOut && variant ? skuOf(variant.id) : p.variants.length === 1 ? skuOf(p.variants[0].id) : '';
            notifyStore.set((l) => addNotify(l, p.id, sku, riyadhDate(Date.now())));
          }}>
            <Bell className="size-5" aria-hidden="true" />{notified ? t.notifyOn : t.notifyMe}
          </Button>
        ) : (
          <>
            <Stepper value={qty} max={Math.max(minQ, Math.min(room || 10, 10, x?.limits?.max ?? 10))} onChange={(n) => setQty(Math.max(minQ, n))} label={t.qty} decLabel={t.dec} incLabel={t.inc} />
            <Button size="lg" className="h-12 flex-1" data-sf-add="" onClick={add} disabled={!canOrder || (!!variant && room <= 0)}>
              <ShoppingBag className="size-5" aria-hidden="true" />{x?.preorder ? tx('اطلب مسبقًا', 'Pre-order') : t.add}
            </Button>
          </>
        )}
        <button type="button" aria-pressed={wish} aria-label={wish ? t.wishOn : t.wishAdd} title={wish ? t.wishOn : t.wishAdd} onClick={() => toggleWish(p.id)}
          className="grid size-12 shrink-0 place-items-center rounded-xl border border-border bg-surface hover:bg-surface-2">
          <Heart className={cn('size-5', wish && 'fill-current text-brand-700 dark:text-brand-300')} aria-hidden="true" />
        </button>
      </div>
      {!unavailable && <StoreBarProduct price={price * qty} />}
      {!unavailable && <StoreShipToday ships={!p.digital && (!x || (x.ships && !x.preorder))} inStock={!!variant ? variant.stock > 0 : !allOut} />}
      {!unavailable && <StoreGiftProduct />}
      <CompareToggle p={p} />
      {!unavailable && <StoreVolumeTable productId={p.id} unit={price} qty={qty} />}
      {notified && <p role="status" className="text-[13px] text-muted">{t.notifyNote}</p>}
      {!canOrder && <p className="text-[13px] text-amber-800 dark:text-amber-300">{t.browseOnly}</p>}

      {added && (
        <Alert tone="ok" title={t.added}>
          <p>{l(p.name)} · {added}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <LinkButton href={to('/checkout')} size="sm">{t.goCheckout}</LinkButton>
            <LinkButton href={to('/cart')} size="sm" variant="secondary">{t.viewBag}</LinkButton>
          </div>
        </Alert>
      )}
    </>
  );
  const part_delivery = (
    <>
      {!allOut && !p.digital && (!x || x.ships) && cities.length > 0 && <section aria-labelledby="sf-eta-h" className={cn(PANEL, 'space-y-3 p-5')}>
        <h2 id="sf-eta-h" className="flex items-center gap-2 text-sm font-semibold"><Truck className="size-4 text-muted" aria-hidden="true" />{t.delivery}
          {est && <InfoHint>{t.basis(String(est.handling), est.transit[0] === est.transit[1] ? String(est.transit[0]) : `${est.transit[0]}–${est.transit[1]}`)}</InfoHint>}
        </h2>
        <label className="flex items-center gap-3 text-sm">
          <span className="shrink-0 text-muted">{t.deliverTo}</span>
          <Select className="h-10 w-auto" value={city} onChange={(e) => setCity(e.target.value as CityId)}>
            {cities.map((c) => <option key={c.id} value={c.id}>{l(c.name)}</option>)}
          </Select>
        </label>
        {est && <p className="font-semibold">{est.from === est.to ? t.estimateSame(dl(est.from)) : t.estimate(dl(est.from), dl(est.to))}</p>}
        {shipList.length ? <ul className="space-y-0.5">{shipList.map((o) => <li key={o.id} className="text-[13px] text-muted">{l(o.name)} · {o.cost ? m(o.cost) : t.free}{o.freeFrom ? ` · ${t.freeFromT(m(o.freeFrom))}` : ''}</li>)}</ul>
          : <p className="text-[13px] text-muted">{t.noShipZone}</p>}
      </section>}
    </>
  );
  const part_details = (
    <>
      <div className="divide-y divide-border border-y border-border">
        {x && <ProductDetails x={x} size={size} />}
        <details className="group py-1" open>
          <summary className="flex h-12 cursor-pointer list-none items-center justify-between text-sm font-semibold [&::-webkit-details-marker]:hidden">{t.details}<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
          <ul className="space-y-2 pb-4 text-sm text-muted">{p.details.map((d) => <li key={d.en} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{l(d)}</li>)}</ul>
        </details>
        <details className="group py-1">
          <summary className="flex h-12 cursor-pointer list-none items-center justify-between text-sm font-semibold [&::-webkit-details-marker]:hidden">{t.pReturns}<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
          <p className="flex gap-2 pb-4 text-sm text-muted"><RotateCcw className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>{p.digital ? t.noReturnDigital : t.returnsLine(String(cfg.returnDays))} <a className="font-semibold text-fg underline-offset-4 hover:underline" href={to('/page/returns')}>{t.pReturns}</a></span></p>
        </details>
      </div>
    </>
  );
  const parts: Record<ProductPart, ReactNode> = { header: part_header, facts: part_facts, options: part_options, stock: part_stock, buy: part_buy, delivery: part_delivery, details: part_details };
  const after: Record<AfterPart, ReactNode> = {
    often: <StoreOftenBought productId={p.id} className="mt-10 max-w-2xl" />,
    faq: <StoreProductFaq productId={p.id} />,
    reviews: <ProductReviews productId={p.id} />,
    ask: <AskQuestion productId={p.id} />,
    recent: <>{!preview && <StoreRecentTrack id={p.id} />}<StoreRecentRow where="product" exclude={p.id} className="!px-0 sm:!px-0 lg:!px-0" /></>,
    related: (
      related.length > 0 && (
        <section aria-labelledby="sf-rel-h" className="pt-16 sm:pt-20">
          <h2 id="sf-rel-h" className={cn(H2, 'mb-6')}>{t.related}</h2>
          <ProductGrid products={related} context="related" />
        </section>
      )
    ),
  };
  const sticky = <StoreStickyBuy target={buyRef} name={l(p.name)} price={price * qty} label={x?.preorder ? tx('اطلب مسبقًا', 'Pre-order') : t.add} buyable={!unavailable && canOrder && (!variant || room > 0)} onAdd={add} />;
  const Slot = design.slots.ProductPage;
  if (Slot) return <Slot kit={kit} product={p} layout={pl} crumbs={crumbs} gallery={gallery} parts={parts} after={after} sticky={sticky} />;
  const stacked = pl.gallery === 'stacked';
  const cols = pl.galleryWidth === 'narrow' ? 'md:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]' : pl.galleryWidth === 'wide' ? 'md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]' : 'md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]';

  return (
    <div className={cn(WRAP, 'py-6 sm:py-10')} data-product-layout={pl.gallery}>
      {crumbs}
      <div className={cn('grid gap-8 lg:gap-14', !stacked && cols)}>
        <div className={cn(!stacked && pl.sticky === 'gallery' && 'md:sticky md:top-24 md:self-start', !stacked && pl.gallery === 'end' && 'md:order-2', stacked && 'mx-auto w-full max-w-4xl')}>
          {gallery}
        </div>

        <div className={cn('min-w-0 space-y-6', !stacked && pl.sticky === 'info' && 'md:sticky md:top-24 md:self-start', stacked && 'mx-auto w-full max-w-2xl')}>
          {pl.order.map((k) => <Fragment key={k}>{parts[k]}</Fragment>)}
        </div>
      </div>

      {pl.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}
