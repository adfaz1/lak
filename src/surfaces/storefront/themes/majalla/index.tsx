// «مجلّة»: an editorial store. A centred masthead, a full-width cover, the brand's story before the products,
// magazine columns of products and a quiet centred footer.
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type SectionProps } from '../contract';
import meta from './meta';

function Masthead({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur" data-theme-header="majalla">
      <div className={cn(wrap, 'grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-2 sm:h-20')}>
        <div className="flex items-center gap-0.5">
          <span className="-ms-2">{parts.menuButton}</span>
          <span className="hidden md:block">{parts.searchLink}</span>
        </div>
        <a href={kit.href.home()} className="sf-heading max-w-[48vw] truncate text-center font-[family-name:var(--sf-font-heading)] text-2xl font-semibold text-fg sm:text-[34px]">{parts.logo}</a>
        <div className="flex items-center justify-end gap-0.5">
          <span className="md:hidden">{parts.searchLink}</span>
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}</span>
          {parts.bag}
        </div>
      </div>
      <nav aria-label={kit.t.cats} className="hidden border-t border-border lg:block">
        <ul className={cn(wrap, 'flex h-11 items-center justify-center gap-8')}>
          {parts.nav.map((n) => (
            <li key={n.id}><a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
              className={cn('text-[13px] font-medium tracking-wide underline-offset-[6px] hover:underline', n.current ? 'text-fg underline' : 'text-muted')}>{n.label}</a></li>
          ))}
        </ul>
      </nav>
      {parts.drawer}
    </header>
  );
}

/** Cover: the picture across the page, the headline over its lower edge. */
function Cover({ kit, section, title, headingId, home, products }: SectionProps) {
  const pic = home.image(section.image);
  const product = pic.product ?? products.find((p) => kit.hasPhoto(p.id)) ?? products[0];
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className="relative" data-theme-section="majalla-cover">
      {pic.src ? <img src={pic.src} alt="" className="h-[min(56svh,460px)] w-full object-cover sm:h-[min(78vh,720px)]" />
        : product && <kit.ui.Photo p={product} eager variant="hero" className="!aspect-auto h-[min(56svh,460px)] w-full !rounded-none sm:h-[min(78vh,720px)]" />}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent pt-24 pb-8 sm:pb-14">
        <div className={kit.ui.wrap}>
          <p className="text-[12px] font-semibold tracking-[0.2em] text-white/85">{kit.t.heroEyebrow}</p>
          <h1 id={headingId} className="mt-2 max-w-3xl text-[32px] leading-[1.25] text-white sm:text-[56px]" dir="auto">{title}</h1>
          {section.body && <p className="mt-3 max-w-xl text-white/85 max-sm:line-clamp-2" dir="auto">{section.body}</p>}
          <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#1d1714] hover:bg-white/90">
            {kit.t.heroCta}<Arrow className="size-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

/** «Our story»: a picture and the merchant's own words (their story text, or the store's about line). */
function Story({ kit, section, title, headingId, home }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const pic = home.image(section.image);
  const words = section.body?.trim() || home.about;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="majalla-story">
      <div className="grid items-center gap-8 md:grid-cols-2 md:gap-16">
        {pic.src ? <img src={pic.src} alt="" loading="lazy" className="aspect-[4/5] w-full rounded-[var(--sf-radius-image)] object-cover" />
          : pic.product ? <kit.ui.Photo p={pic.product} /> : null}
        <div>
          <h2 id={headingId} className="text-[length:var(--sf-h2-sm)] text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
          <blockquote className="mt-5 border-s-2 border-brand-600 ps-5 font-[family-name:var(--sf-font-heading)] text-xl leading-relaxed text-fg sm:text-2xl" dir="auto">{words}</blockquote>
          {section.link && <a href={kit.href.resolve(section.link)} className="mt-6 inline-block text-sm font-semibold text-brand-700 underline underline-offset-4 dark:text-brand-300">{kit.t.viewAll}</a>}
        </div>
      </div>
    </section>
  );
}

/** Editorial card: tall picture, category caption, the name in the heading face; taller every third card. */
function EditorialCard({ kit, product: p, layout, index, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, cn } = kit.ui;
  const tall = layout === 'masonry' && index % 3 === 1;
  return (
    <article className="group relative" data-card="majalla">
      <a href={kit.href.product(p.id)} className="block focus-visible:outline-none">
        <span className="relative block">
          <Photo p={p} eager={eager} className={cn(tall ? 'aspect-[3/5]' : 'aspect-[3/4]', kit.soldOut(p) && 'opacity-70')} />
          <Badge p={p} className="absolute top-3 start-3" />
        </span>
        <span className="mt-4 block text-center">
          <span className="block text-[11px] font-semibold tracking-[0.18em] text-muted">{kit.l(p.catName)}</span>
          <span className="mt-1 line-clamp-2 block font-[family-name:var(--sf-font-heading)] text-lg leading-snug text-fg group-hover:underline group-hover:underline-offset-4">{kit.l(p.name)}</span>
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="mt-1 justify-center text-[14px] text-muted" />
        </span>
      </a>
      <WishButton p={p} className="absolute top-2 end-2" />
      <CardApps p={p} />
    </article>
  );
}

function Colophon({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = 'text-muted hover:text-fg';
  return (
    <footer className="mt-24 border-t border-border" data-theme-footer="majalla">
      <div className={cn(wrap, 'py-14 text-center')}>
        <p className="font-[family-name:var(--sf-font-heading)] text-3xl text-fg">{parts.storeName}</p>
        <p className="mx-auto mt-3 max-w-md text-sm text-muted">{parts.about}</p>
        <div className="mt-4 flex justify-center">{parts.follow}</div>
        {parts.social.length > 0 && <ul className="mt-3 flex flex-wrap justify-center gap-4 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        <nav aria-label={parts.headings.shop} className="mt-8"><ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">{parts.shop.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>)}</ul></nav>
        <nav aria-label={parts.headings.care} className="mt-3"><ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
          {parts.care.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}
          {parts.careExtras(a)}
        </ul></nav>
        <nav aria-label={parts.headings.policies} className="mt-3"><ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs">{parts.policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>)}</ul></nav>
        <p className="mt-6 text-xs text-muted">{parts.careHours} · {parts.vatNote}</p>
      </div>
      {parts.legal}
    </footer>
  );
}

export default defineTheme(meta, {
  Header: Masthead,
  Footer: Colophon,
  Hero: Cover,
  ProductCard: EditorialCard,
  sections: { story: Story },
});
