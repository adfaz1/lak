// Storefront home: the merchant's published homepage sections, in the merchant's order, with the merchant's headings.
import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BadgeCheck, Check, CreditCard, Quote, Receipt, RotateCcw, Star, Tag, Truck } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { Button, EmptyState, InfoHint, LinkButton, cn } from '../../../ds/ui';
import { Field, Input } from '../../../ds/kit';
import { collectionsStore, levelsStore, productsStore, reviewSettingsStore, reviewsStore } from '../../merchant/stores';
import { mediaStore } from '../../dashboard/storefront/state';
import type { Section } from '../../merchant/workspace';
import { EMAIL_RE, inStock, productById, type Product } from '../domain';
import type { Coupon as MCoupon } from '../../merchant/growth';
import { liveOffer } from '../bridge';
import { H2, PANEL, ProductPhoto, WRAP, to, useS } from '../kit';
import { hasPhoto } from '../photos';
import { showcase } from '../showcase';
import { newsletterStore } from '../state';
import { useCatalog, useCategories, useConfig, useCoupons } from '../data';
import { gridProducts, headingText, liveSections, mediaSrc, productRef, testimonials } from '../theme';
import { ProductCard, ProductGrid } from './Listing';
import { useSfTheme, useThemeKit } from '../themes/kit';
import { sectionShowsIn, themeSectionText } from '../themes/apply';
import { splitThemeKind, type HomeData, type SectionProps } from '../themes/contract';
import type { ComponentType } from 'react';

/** Space above each homepage section: the theme's rhythm (themes/tokens.ts), today's 64/80px without one. */
export const SEC = 'pt-[var(--sf-section,4rem)] sm:pt-[var(--sf-section-sm,5rem)]';
import { StoreRecentRow } from '../../dashboard/apps/free/recent-store';
import { StoreStories } from '../../dashboard/apps/free/videoshop-store';

/** Featured = products on sale first, then the catalogue order the merchant set; sold-out products are skipped. */
const featured = (products: Product[]) => [...products].filter(inStock).sort((a, b) => Number(!!b.compareAt) - Number(!!a.compareAt) || a.rank - b.rank);
/** The product whose photo stands for a category tile: the first one with a licensed photo, else the first. */
const coverOf = (products: Product[], cat: string) => products.find((p) => p.cat === cat && hasPhoto(p.id)) ?? products.find((p) => p.cat === cat);

/** Offer line for the homepage, from the merchant's coupon. */
function OfferText({ c }: { c: MCoupon }) {
  const { t, m } = useS();
  const what = c.type === 'percent' ? t.offerPct(String(c.value)) : c.type === 'fixed' ? t.offerFixed(m(c.value)) : t.offerShip;
  return <>{t.offerBody(what, c.minSpend ? m(c.minSpend) : '')} <bdi dir="ltr" className="rounded-md border border-dashed border-border px-1.5 py-0.5 font-semibold text-fg">{c.code}</bdi></>;
}
function offerTerms(c: MCoupon, s: ReturnType<typeof useS>) {
  return s.t.offerTerms(c.limitPerCustomer === 1 ? '1' : '', c.ends ? s.d(Date.parse(`${c.ends}T12:00:00Z`)) : '');
}

export default function Home() {
  const { t, l } = useS();
  const cfg = useConfig();
  const { state: theme, design } = useSfTheme();
  const products = useCatalog();
  // Theme sections show only under their own theme (others stay in the merchant's list, dormant).
  const sections = liveSections(theme).filter((s) => s.kind !== 'announcement' && sectionShowsIn(s, design.id));

  if (!products.length) {
    return (
      <div className={cn(WRAP, 'py-16')}>
        <EmptyState as="h1" title={t.noProductsT} action={<LinkButton href={to('/track')} variant="secondary">{t.trackTitle}</LinkButton>}>{t.noProductsB}</EmptyState>
      </div>
    );
  }

  return (
    <>
      {!sections.some((s) => s.kind === 'hero') && <h1 className="sr-only">{l(cfg.name)}</h1>}
      <StoreStories where="home" />
      {sections.map((s) => <ThemedSection key={s.id} s={s} products={products} />)}
      <StoreRecentRow where="home" />
      <Promises />
    </>
  );
}

/** What a theme's section components get besides the section itself (contract.ts → HomeData). Real data only. */
function useHomeData(products: Product[]): HomeData {
  const s2 = useS();
  const cfg = useConfig();
  const offer = liveOffer(useCoupons(), Date.now());
  const media = mediaStore.use();
  const mProducts = productsStore.use();
  const levels = levelsStore.use();
  const collections = collectionsStore.use();
  const reviews = reviewsStore.use();
  const reviewSettings = reviewSettingsStore.use();
  const { t, m } = s2;
  return {
    storeName: s2.l(cfg.name), about: t.aboutBody(s2.l(cfg.name)),
    featured: (n) => showcase(featured(products), n, hasPhoto).shown,
    sale: (n) => showcase(products.filter((p) => p.compareAt && inStock(p)), n, hasPhoto).shown,
    productsFor: (source) => gridProducts(source, products, mProducts, levels, collections),
    image: (ref) => ({ src: mediaSrc(ref, media), product: productById(products, productRef(ref) ?? '') }),
    offer: offer ? {
      code: offer.code,
      text: t.offerBody(offer.type === 'percent' ? t.offerPct(String(offer.value)) : offer.type === 'fixed' ? t.offerFixed(m(offer.value)) : t.offerShip, offer.minSpend ? m(offer.minSpend) : ''),
      terms: offerTerms(offer, s2),
    } : null,
    reviews: testimonials(reviews, reviewSettings),
  };
}

/** A section drawn by the active theme when it has a component for it; the built-in rendering otherwise. */
function ThemedSection({ s, products }: { s: Section; products: Product[] }) {
  const { lang } = useLang();
  const { design } = useSfTheme();
  const kit = useThemeKit();
  const home = useHomeData(products);
  const cats = useCategories();
  const own = s.kind === 'theme' ? splitThemeKind(s.themeKind) : null;
  const Slot: ComponentType<SectionProps> | undefined = own ? design.slots.sections?.[own.kind]
    : (s.kind === 'hero' ? design.slots.Hero : undefined) ?? design.slots.sections?.[s.kind];
  // Stable per section, so wrapping the base rendering never remounts it (the newsletter form keeps what was typed).
  const Base = useMemo(() => function BaseSection() { return s.kind === 'theme' ? null : <HomeSection s={s} products={products} />; }, [s, products]);
  if (!Slot) return s.kind === 'theme' ? null : <HomeSection s={s} products={products} />;
  const text = own ? themeSectionText(s, design, lang) : { heading: headingText(s.heading, lang), body: s.body };
  return <Slot kit={kit} section={{ ...s, body: text.body }} title={text.heading} headingId={`sf-h-${s.id}`} products={products} categories={cats} home={home} Base={Base} />;
}

function SectionHead({ id, title, href }: { id: string; title: string; href?: string }) {
  const { t, lang } = useS();
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;
  return (
    <div className="mb-4 flex items-end justify-between gap-4 sm:mb-6">
      <h2 id={id} className={H2}>{title}</h2>
      {href && <a href={href} className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-fg underline-offset-4 hover:underline">{t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>}
    </div>
  );
}

function HomeSection({ s, products }: { s: Section; products: Product[] }) {
  const { lang } = useLang();
  const s2 = useS();
  const { t, l } = s2;
  const cats = useCategories();
  const cfg = useConfig();
  const offer = liveOffer(useCoupons(), Date.now());
  const title = headingText(s.heading, lang);
  const hid = `sf-h-${s.id}`;
  const media = mediaStore.use();
  const mProducts = productsStore.use();
  const levels = levelsStore.use();
  const collections = collectionsStore.use();
  const reviews = reviewsStore.use();
  const reviewSettings = reviewSettingsStore.use();
  /** Merchant links: a store path ("/c/abayas") stays inside the store; https:// opens as written. */
  const href = (x: string) => (x.startsWith('/') ? to(x) : x);
  switch (s.kind) {
    case 'hero': {
      const cover = productById(products, productRef(s.image) ?? 'p1') ?? productById(products, 'p1') ?? products.find((p) => hasPhoto(p.id)) ?? products[0];
      const upload = mediaSrc(s.image, media);
      const second = cats.find((c) => c.id === 'fragrance') ?? cats[1];
      return (
        <section aria-labelledby={hid} className="bg-surface-2/60" data-hero="">
          {/* Phones: a full-bleed picture capped at ~46% of the screen height with the text on it, so the first product
              row shows without scrolling. Wider screens: text beside the picture. */}
          <div className={cn(WRAP, 'relative grid items-center gap-8 max-sm:px-0 sm:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16 lg:py-10')}>
            <div className="order-2 max-w-xl max-sm:absolute max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-10 max-sm:max-w-none max-sm:bg-gradient-to-t max-sm:from-black/75 max-sm:via-black/45 max-sm:to-transparent max-sm:px-4 max-sm:pb-5 max-sm:pt-16 lg:order-1">
              <p className="text-[13px] font-semibold tracking-wide text-brand-700 max-sm:text-white/85 dark:text-brand-300">{t.heroEyebrow}</p>
              <h1 id={hid} className="mt-3 text-[34px] font-semibold leading-[1.15] tracking-tight text-fg max-sm:mt-1 max-sm:line-clamp-2 max-sm:text-[26px] max-sm:text-white sm:text-5xl lg:text-[56px]">{title}</h1>
              <p className="mt-4 text-[15px] leading-relaxed text-muted max-sm:hidden sm:text-lg" dir={s.body ? 'auto' : undefined}>{s.body || t.heroSub}</p>
              <div className="mt-7 flex flex-wrap gap-3 max-sm:mt-3 max-sm:gap-2">
                <LinkButton href={s.link ? href(s.link) : to(`/c/${cover.cat}`)} size="lg" className="h-12 px-7 max-sm:h-11 max-sm:px-5">{t.heroCta}</LinkButton>
                {second && second.id !== cover.cat && <LinkButton href={to(`/c/${second.id}`)} size="lg" variant="secondary" className="h-12 px-6 max-sm:h-11 max-sm:px-4">{second.id === 'fragrance' ? t.heroCta2 : l(second.name)}</LinkButton>}
              </div>
              {offer && (
                <p className="mt-6 flex items-center gap-2 text-[13px] text-muted max-sm:hidden">
                  <Tag className="size-4 shrink-0" aria-hidden="true" />
                  <span><OfferText c={offer} /></span>
                  <InfoHint label={t.offerTitle}>{offerTerms(offer, s2)}</InfoHint>
                </p>
              )}
            </div>
            {upload ? (
              <img src={upload} alt="" className="order-1 aspect-[4/5] w-full rounded-3xl object-cover shadow-[0_30px_60px_-30px_rgb(0_0_0/0.35)] max-sm:aspect-auto max-sm:h-[min(46svh,420px)] max-sm:rounded-none max-sm:shadow-none sm:aspect-[5/4] lg:order-2 lg:aspect-auto lg:h-[min(62vh,580px)]" />
            ) : (
              <a href={to(`/p/${cover.id}`)} className="group order-1 block lg:order-2" aria-label={l(cover.name)}>
                <ProductPhoto p={cover} variant="card" eager className="rounded-3xl shadow-[0_30px_60px_-30px_rgb(0_0_0/0.35)] max-sm:aspect-auto max-sm:h-[min(46svh,420px)] max-sm:rounded-none max-sm:shadow-none sm:aspect-[5/4] lg:aspect-auto lg:h-[min(62vh,580px)]" />
              </a>
            )}
          </div>
        </section>
      );
    }
    case 'featured': {
      const list = showcase(featured(products), 4, hasPhoto).shown;
      if (!list.length) return null;
      return (
        <section aria-labelledby={hid} className={cn(WRAP, 'pt-6 sm:pt-14')} data-row="featured">
          <SectionHead id={hid} title={title} href={to('/c/all')} />
          <ProductGrid products={list} className="xl:grid-cols-4" context="home" />
        </section>
      );
    }
    case 'categories':
      return (
        <section aria-labelledby={hid} className={cn(WRAP, SEC)}>
          <SectionHead id={hid} title={title} href={to('/c/all')} />
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-5">
            {cats.map((c, i) => {
              const p = coverOf(products, c.id);
              const n = c.count;
              return (
                <li key={c.id} className={cn(i === 0 && 'col-span-2 md:col-span-1')}>
                  <a href={to(`/c/${c.id}`)} className="group relative block overflow-hidden rounded-2xl">
                    {p ? <ProductPhoto p={p} className={cn('rounded-2xl', i === 0 && 'max-md:aspect-[16/10]')} /> : <span className="block aspect-[4/5] rounded-2xl bg-surface-2" />}
                    <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-black/65 to-transparent p-4 pt-14 text-white">
                      <span className="text-[15px] font-semibold leading-tight sm:text-base">{l(c.name)}</span>
                      <span className="text-xs opacity-85 tabular-nums">{t.resultN(String(n))}</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      );
    case 'offers': {
      const sale = showcase(products.filter((p) => p.compareAt && inStock(p)), 4, hasPhoto).shown;
      return (
        <section aria-labelledby={hid} className={cn(WRAP, SEC)}>
          <SectionHead id={hid} title={title} />
          <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
            <div className={cn(PANEL, 'flex flex-col justify-between gap-4 p-6')}>
              {offer ? <><div><p className="text-[13px] font-semibold text-brand-700 dark:text-brand-300">{t.offerTitle}</p><p className="mt-2 text-lg font-semibold"><OfferText c={offer} /></p></div>
              <p className="text-xs text-muted">{offerTerms(offer, s2)}</p></> : <p className="text-muted">{t.noOffers}</p>}
            </div>
            {sale.length ? <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3">{sale.map((p) => <li key={p.id}><ProductCard p={p} /></li>)}</ul> : <p className="text-muted">{t.noOffers}</p>}
          </div>
        </section>
      );
    }
    case 'video':
      // No video has been uploaded for this store; the section tells the same story in words, never a fake player.
      return (
        <section aria-labelledby={hid} className={cn(WRAP, SEC)}>
          <div className={cn(PANEL, 'grid gap-6 p-6 sm:p-10 lg:grid-cols-2')}>
            <div><h2 id={hid} className={H2}>{title}</h2><p className="mt-3 leading-relaxed text-muted">{t.aboutBody(l(cfg.name))}</p></div>
            <ul className="space-y-3 text-sm">{t.craft.map((c) => <li key={c} className="flex gap-3"><Check className="mt-0.5 size-4 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" />{c}</li>)}</ul>
          </div>
        </section>
      );
    case 'newsletter':
      return <Newsletter id={hid} title={title} />;
    case 'grid': {
      const list = showcase(gridProducts(s.source, products, mProducts, levels, collections), 8, hasPhoto).shown;
      if (!list.length) return null;
      const more = s.source?.startsWith('cat:') ? to(`/c/${s.source.slice(4)}`) : undefined;
      return (
        <section aria-labelledby={hid} className={cn(WRAP, SEC)}>
          <SectionHead id={hid} title={title} href={more} />
          <ProductGrid products={list} className="xl:grid-cols-4" context="home" />
        </section>
      );
    }
    case 'banner': {
      const pic = mediaSrc(s.image, media);
      const prod = productById(products, productRef(s.image) ?? '');
      if (!pic && !prod) return null;
      return (
        <section aria-labelledby={hid} className={cn(WRAP, SEC)}>
          <div className="grid items-center overflow-hidden rounded-3xl bg-surface-2 md:grid-cols-2">
            {pic ? <img src={pic} alt="" className="aspect-[16/10] w-full object-cover md:aspect-auto md:h-full" loading="lazy" /> : <ProductPhoto p={prod!} className="rounded-none md:aspect-[5/4]" />}
            <div className="p-6 sm:p-10">
              <h2 id={hid} className={H2} dir="auto">{title}</h2>
              {s.body && <p className="mt-3 leading-relaxed text-muted" dir="auto">{s.body}</p>}
              {s.link && <LinkButton href={href(s.link)} size="lg" className="mt-6 h-12 px-7" {...(s.link.startsWith('/') ? {} : { target: '_blank', rel: 'noopener' })}>{t.viewAll}</LinkButton>}
            </div>
          </div>
        </section>
      );
    }
    case 'testimonials': {
      // Only real, published reviews; with none, the section stays off the page rather than showing invented quotes.
      const list = testimonials(reviews, reviewSettings);
      if (!list.length) return null;
      return (
        <section aria-labelledby={hid} className={cn(WRAP, SEC)}>
          <SectionHead id={hid} title={title} />
          <ul className="grid gap-4 md:grid-cols-3">
            {list.map((r) => {
              const p = productById(products, r.productId);
              return (
                <li key={r.id}>
                  <figure className={cn(PANEL, 'flex h-full flex-col gap-3 p-6')}>
                    <Quote className="size-5 text-brand-700 dark:text-brand-300" aria-hidden="true" />
                    <span className="flex gap-0.5" aria-label={`${r.rating}/5`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} className={cn('size-4', i < r.rating ? 'fill-current text-brand-600 dark:text-brand-300' : 'text-border')} aria-hidden="true" />)}</span>
                    <blockquote className="flex-1 leading-relaxed text-fg" dir="auto">{r.text}</blockquote>
                    <figcaption className="text-sm text-muted">
                      <span className="font-semibold text-fg">{l(r.author)}</span>
                      {r.verified && <span className="ms-2 inline-flex items-center gap-1 text-xs"><BadgeCheck className="size-3.5" aria-hidden="true" />{lang === 'ar' ? 'مشترٍ موثّق' : 'Verified buyer'}</span>}
                      {p && <a href={to(`/p/${p.id}`)} className="mt-1 block truncate text-xs underline-offset-2 hover:underline">{l(p.name)}</a>}
                    </figcaption>
                  </figure>
                </li>
              );
            })}
          </ul>
        </section>
      );
    }
    case 'richtext':
      if (!s.body?.trim()) return null;
      return (
        <section aria-labelledby={hid} className={cn(WRAP, SEC)}>
          <div className="mx-auto max-w-3xl text-center">
            <h2 id={hid} className={H2} dir="auto">{title}</h2>
            <div className="mt-4 space-y-3 text-[15px] leading-relaxed text-muted" dir="auto">{s.body.split(/\n{2,}/).map((para, i) => <p key={i} className="whitespace-pre-line">{para}</p>)}</div>
          </div>
        </section>
      );
    default:
      return null;
  }
}

function Newsletter({ id, title }: { id: string; title: string }) {
  const { t } = useS();
  const list = newsletterStore.use();
  const [email, setEmail] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submit = () => {
    const e = email.trim();
    if (!EMAIL_RE.test(e)) { setErr(t.eEmail); return; }
    if (!list.includes(e.toLowerCase())) newsletterStore.set((x) => [...x, e.toLowerCase()]);
    setErr(null); setDone(e); setEmail('');
  };
  return (
    <section aria-labelledby={id} className={cn(WRAP, SEC)}>
      <div className="rounded-3xl border border-border bg-surface-2 px-6 py-10 sm:px-12 sm:py-14">
        <div className="mx-auto max-w-xl text-center">
          <h2 id={id} className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
          <p className="mt-2 text-sm text-muted">{t.newsSub}</p>
          {done ? (
            <p role="status" className="mt-6 inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-4 py-2 text-sm text-emerald-800 dark:text-emerald-300"><Check className="size-4" aria-hidden="true" />{t.newsDone}</p>
          ) : (
            <form className="mt-6 flex flex-col gap-2 text-start sm:flex-row sm:items-start" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
              <div className="min-w-0 flex-1">
                <Field label={<span className="sr-only">{t.newsEmail}</span>} error={err}>
                  {(p) => <Input {...p} type="email" dir="ltr" autoComplete="email" value={email} placeholder={t.newsEmail} onChange={(e) => { setEmail(e.target.value); setErr(null); }} className="h-12" />}
                </Field>
              </div>
              <Button type="submit" size="lg" className="h-12 px-6">{t.newsCta}</Button>
            </form>
          )}
          <p className="mt-4 text-xs text-muted">{t.newsNote}</p>
        </div>
      </div>
    </section>
  );
}

function Promises() {
  const { t } = useS();
  const cfg = useConfig();
  const items = [
    { icon: Truck, h: t.vDelivery, d: t.vDeliveryD, href: to('/page/shipping') },
    { icon: RotateCcw, h: t.vReturns(String(cfg.returnDays)), d: t.vReturnsD, href: to('/page/returns') },
    { icon: CreditCard, h: t.vPay, d: t.vPayD(cfg.methods.map((x) => t.methods[x]).join(t.listSep)), href: to('/page/terms') },
    { icon: Receipt, h: t.vVat, d: t.vVatD, href: to('/page/terms') },
  ];
  return (
    <section aria-label={t.beforeBuy} className={cn(WRAP, SEC)}>
      <ul className="grid grid-cols-1 divide-y divide-border rounded-2xl border border-border bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
        {items.map((x) => (
          <li key={x.h}>
            <a href={x.href} className="flex h-full gap-3 p-5 hover:bg-surface-2/60">
              <x.icon className="mt-0.5 size-5 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" />
              <span><span className="block text-sm font-semibold">{x.h}</span><span className="mt-0.5 block text-[13px] text-muted">{x.d}</span></span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
