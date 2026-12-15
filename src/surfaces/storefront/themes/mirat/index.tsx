// «مرآة» (Mirror): a make-up store built around the virtual try-on. A vanity mirror with its lights is the theme's
// signature (hero and product gallery), cards lead with a big strip of the product's real shades, the home page sorts
// every real shade into colour families («اختاري درجتك») and bundles lips + eyes + cheeks into one look with its real
// total («إطلالة كاملة»). Every try-on entry comes from `kit.tryOn` and disappears when the app is off.
import { ArrowLeft, ArrowRight, Check, Plus, ScanFace, ShoppingBag } from 'lucide-react';
import { Fragment, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps, type ThemeKit } from '../contract';
import meta from './meta';
import { FAMILY_NAMES, ZONE_NAMES, exactShades, familyOf, hashQuery, lookProducts, lookTotal, onlyVariant, pickedShade, shadeFamilies, shadesOf, zoneOf, type Family, type Shade, type Zone } from './shades';

type P = ProductCardProps['product'];
const H2 = 'font-[family-name:var(--sf-font-heading)] text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]';
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500';
const SEC = 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]';
const LINK = 'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300';

const shadesFor = (kit: ThemeKit, p: P) => shadesOf(p, kit.lang, kit.colors);
const firstLive = (s: Shade[]) => s.find((x) => !x.soldOut) ?? s[0];
/** «6 درجات» for make-up shades, «2 ألوان» when the strip shows the product's colours. */
const nShades = (kit: ThemeKit, s: Shade[]) => (s[0]?.query.color !== undefined ? kit.tx(`${s.length} ألوان`, `${s.length} colours`) : kit.tx(`${s.length} درجات`, `${s.length} shades`));
const chooseWord = (kit: ThemeKit, s: Shade[]) => (!s.length ? kit.tx('اختاري', 'Choose') : s[0].query.color !== undefined ? kit.tx('اختاري اللون', 'Choose colour') : kit.tx('اختاري الدرجة', 'Choose shade'));
const honest = (kit: ThemeKit, camera: boolean) => camera
  ? kit.tx('الكاميرا تعمل على جهازك فقط ولا تُرفع صورتك. الألوان على الشاشة تقريبية.', 'The camera runs only on your device; your picture is never uploaded. Colours on screen are approximate.')
  : kit.tx('الألوان على الشاشة تقريبية وتختلف حسب الشاشة والإضاءة.', 'Colours on screen are approximate and vary with the screen and light.');
const Arrow = ({ kit, className }: { kit: ThemeKit; className?: string }) => {
  const A = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return <A className={className ?? 'size-4'} aria-hidden="true" />;
};

/** The signature: a vanity mirror with a row of lights on each edge. */
function Vanity({ children, small, className, style, kit }: { children: ReactNode; small?: boolean; className?: string; style?: CSSProperties; kit: ThemeKit }) {
  const bulbs = (n: number, at: string, col?: boolean) => (
    <span aria-hidden="true" className={kit.ui.cn('pointer-events-none absolute flex justify-between', col && 'flex-col', at)}>
      {Array.from({ length: n }, (_, i) => <span key={i} className="mirat-bulb" style={{ '--i': i } as CSSProperties} />)}
    </span>
  );
  return (
    <div className={kit.ui.cn('mirat-frame relative rounded-[30px] ring-1 ring-border', small ? 'p-4 sm:p-5' : 'p-5 sm:p-7', className)} style={style}>
      {bulbs(small ? 5 : 7, 'inset-x-10 top-1.5 sm:top-2.5')}
      {bulbs(small ? 5 : 7, 'inset-x-10 bottom-1.5 sm:bottom-2.5')}
      {bulbs(small ? 4 : 5, 'inset-y-10 start-1.5 sm:start-2.5', true)}
      {bulbs(small ? 4 : 5, 'inset-y-10 end-1.5 sm:end-2.5', true)}
      <div className="relative overflow-hidden rounded-[20px] bg-surface">{children}</div>
    </div>
  );
}

function MirrorMark() {
  return <span aria-hidden="true" className="mirat-mark relative block h-[26px] w-[19px] shrink-0 rounded-[50%] border-2 border-brand-600 dark:border-brand-300" />;
}

function MirrorHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur" data-theme-header="mirat">
      <div className={cn(wrap, 'flex h-16 items-center gap-1 sm:h-[72px] sm:gap-2')}>
        <span className="lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className={cn('flex min-w-0 items-center gap-2.5 rounded-lg py-1', focus)}>
          {!parts.logoSrc && <MirrorMark />}
          <span dir="auto" className="min-w-0 max-w-[44vw] truncate font-[family-name:var(--sf-font-heading)] text-xl font-semibold text-fg ltr:tracking-tight sm:max-w-[28vw] sm:text-2xl">{parts.logo}</span>
        </a>
        {parts.nav.length > 0 && (
          <nav aria-label={kit.t.cats} className="ms-6 hidden min-w-0 lg:block">
            <ul className="flex items-center gap-1">
              {parts.nav.slice(0, 7).map((n) => (
                <li key={n.id}><a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('relative inline-flex h-10 items-center whitespace-nowrap rounded-lg px-3 text-[14px] font-medium transition-colors after:absolute after:inset-x-3 after:bottom-1 after:h-[2px] after:rounded-full', n.current ? 'text-fg after:bg-brand-600 dark:after:bg-brand-300' : 'text-muted hover:text-fg hover:after:bg-border', focus)}>{n.label}</a></li>
              ))}
            </ul>
          </nav>
        )}
        <div className="ms-auto flex items-center gap-0.5">
          <div className="hidden w-60 xl:block [&_form]:w-full [&_input]:h-10 [&_input]:w-full">{parts.search}</div>
          <span className="xl:hidden">{parts.searchLink}</span>
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          {parts.bag}
        </div>
      </div>
      {parts.drawer}
    </header>
  );
}

/** Hero: the merchant's words beside the vanity mirror; under the mirror, the shades of the product to try. */
function VanityHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo, Price } = kit.ui;
  const pic = home.image(section.image);
  const can = (p?: P) => !!p && !!kit.tryOn.available(p) && !kit.soldOut(p);
  const tryable = products.filter(can);
  const star = (can(pic.product) ? pic.product : undefined) ?? tryable.find((p) => kit.tryOn.available(p) === 'lips') ?? tryable[0] ?? pic.product ?? home.featured(1)[0] ?? products[0];
  const shades = star ? shadesFor(kit, star) : [];
  const [sel, setSel] = useState<string | null>(null);
  const cur = shades.find((s) => s.key === sel) ?? firstLive(shades);
  const camera = can(star);
  const words = section.body?.trim() || home.about;
  const glow = cur ? { '--mirat-glow': cur.hex } as CSSProperties : undefined;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-6 sm:pt-10')} data-theme-section="mirat-hero">
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)] lg:gap-16">
        <div className="min-w-0">
          {camera && <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-[13px] font-semibold text-brand-700 dark:bg-surface-2 dark:text-brand-300"><ScanFace className="size-4" aria-hidden="true" />{kit.tx('مرآتك على الشاشة', 'Your mirror on screen')}</p>}
          <h1 id={headingId} dir="auto" className="line-clamp-3 font-[family-name:var(--sf-font-heading)] text-[32px] leading-[1.15] text-fg sm:text-[length:var(--sf-h1)]">{title}</h1>
          {words && <p dir="auto" className="mt-4 line-clamp-3 max-w-xl text-[16px] leading-relaxed text-muted">{words}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            {camera && star && (
              <button type="button" onClick={() => kit.tryOn.open(star, cur?.variantId)} aria-haspopup="dialog" data-mirat-hero-try=""
                className={cn('inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700', focus)}>
                <ScanFace className="size-5" aria-hidden="true" />{kit.tx('جرّبي على وجهك', 'Try it on your face')}
                <span className="sr-only"> · {kit.l(star.name)}{cur ? ` · ${cur.name}` : ''}</span>
              </button>
            )}
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className={cn('inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] px-6 text-[15px] font-semibold transition-colors', camera ? 'bg-surface text-fg ring-1 ring-border hover:ring-fg/40' : 'bg-brand-600 text-white hover:bg-brand-700', focus)}>
              {kit.tx('تسوّقي الدرجات', 'Shop the shades')}<Arrow kit={kit} />
            </a>
          </div>
          {(camera || shades.length > 1) && <p className="mt-5 max-w-md text-[13px] leading-relaxed text-muted">{honest(kit, camera)}</p>}
        </div>
        {star && (
          <div className="mx-auto w-full max-w-[340px] sm:max-w-[420px] lg:max-w-none">
            <Vanity kit={kit} style={glow}>
              <a href={kit.href.product(star.id, cur?.query)} aria-label={kit.l(star.name)} className={cn('mirat-glass block', focus)}>
                {pic.src ? <img src={pic.src} alt="" className="aspect-[4/5] w-full object-cover" />
                  : kit.hasPhoto(star.id) ? <Photo p={star} eager variant="hero" className="!rounded-none" />
                    : <MirrorArt hex={cur?.hex ?? '#b4646c'} kind={kit.tryOn.available(star) ?? zoneOf(star) ?? null} name={cur?.name ?? kit.l(star.name)} sub={cur && familyOf(cur.hex) ? kit.l(FAMILY_NAMES[familyOf(cur.hex)!]) : undefined} />}
              </a>
            </Vanity>
            <div className="mx-auto mt-4 max-w-[440px] rounded-2xl bg-surface p-3 ring-1 ring-border sm:p-4">
              <div className="flex items-baseline justify-between gap-3">
                <a href={kit.href.product(star.id, cur?.query)} dir="auto" className={cn('line-clamp-1 rounded text-[14px] font-semibold text-fg hover:underline', focus)}>{kit.l(star.name)}</a>
                <Price v={cur?.price ?? kit.fromPrice(star)} compareAt={star.compareAt} from={!cur && kit.hasRange(star)} className="shrink-0 text-[14px]" />
              </div>
              {shades.length > 1 && (
                <>
                  <p className="mt-1 text-[13px] text-muted" aria-live="polite"><span className="font-medium text-fg">{cur?.name}</span>{cur && familyOf(cur.hex) && ` · ${kit.l(FAMILY_NAMES[familyOf(cur.hex)!])}`}</p>
                  <ul className="mt-2 flex flex-wrap gap-1" aria-label={kit.tx('الدرجات', 'Shades')}>
                    {shades.slice(0, 8).map((s) => (
                      <li key={s.key}>
                        <button type="button" aria-pressed={s.key === cur?.key} onClick={() => setSel(s.key)} title={s.name}
                          className={cn('grid size-10 place-items-center rounded-full ring-2 transition-shadow', s.key === cur?.key ? 'ring-fg' : 'ring-transparent hover:ring-border', focus)}>
                          <span aria-hidden="true" className={cn('mirat-sheen block size-7 rounded-full ring-1 ring-black/10 dark:ring-white/20', s.soldOut && 'mirat-out')} style={{ background: s.hex }} />
                          <span className="sr-only">{s.name}{s.soldOut ? ` – ${kit.t.soldOut}` : ''}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** The hero mirror's picture without a product photo: a drawn lipstick (lips) or a pressed-powder compact (other
 * make-up) in the chosen shade, with its reflection. A drawing of the shade, not of the merchant's product. */
function MirrorArt({ hex, kind, name, sub }: { hex: string; kind: string | null; name: string; sub?: string }) {
  const id = useId().replace(/:/g, '');
  const lips = !kind || kind === 'lips';
  const piece = lips ? (
    <>
      <rect x="62" y="168" width="76" height="112" rx="7" fill={`url(#${id}c)`} />
      <rect x="58" y="156" width="84" height="16" rx="3" fill={`url(#${id}g)`} />
      <rect x="70" y="104" width="60" height="54" rx="3" fill={`url(#${id}g)`} />
      <path d="M75 108V58c0-12 7-19 19-25l29-15c2-1 3 0 3 2v88z" fill={hex} />
      <path d="M75 108V58c0-12 7-19 19-25l29-15c2-1 3 0 3 2v88z" fill={`url(#${id}s)`} />
    </>
  ) : (
    <>
      <circle cx="100" cy="150" r="88" fill={`url(#${id}c)`} />
      <circle cx="100" cy="150" r="78" fill="none" stroke={`url(#${id}g)`} strokeWidth="5" />
      <circle cx="100" cy="150" r="66" fill={hex} />
      <circle cx="100" cy="150" r="66" fill={`url(#${id}p)`} />
      <circle cx="100" cy="150" r="66" fill={`url(#${id}s)`} />
    </>
  );
  return (
    <span role="img" aria-label={`${name}${sub ? ` · ${sub}` : ''}`} className="mirat-art relative flex aspect-[4/5] w-full flex-col items-center justify-center overflow-hidden">
      <svg viewBox={lips ? '0 0 200 400' : '0 0 200 380'} className="h-[78%] w-auto" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}c`} x1="0" x2="1"><stop offset="0" stopColor="#2a2226" /><stop offset=".45" stopColor="#4a3f44" /><stop offset="1" stopColor="#17121a" /></linearGradient>
          <linearGradient id={`${id}g`} x1="0" x2="1"><stop offset="0" stopColor="#a8875a" /><stop offset=".4" stopColor="#ecdcb8" /><stop offset="1" stopColor="#9c7c4e" /></linearGradient>
          <linearGradient id={`${id}s`} x1="0" x2="1" y1="0" y2=".6"><stop offset="0" stopColor="#fff" stopOpacity=".42" /><stop offset=".35" stopColor="#fff" stopOpacity=".06" /><stop offset="1" stopColor="#000" stopOpacity=".22" /></linearGradient>
          <pattern id={`${id}p`} width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".8" fill="#fff" opacity=".12" /><circle cx="4.5" cy="4.5" r=".7" fill="#000" opacity=".08" /></pattern>
          <linearGradient id={`${id}f`} x1="0" x2="0" y1="0" y2="1"><stop offset=".4" stopColor="#fff" stopOpacity="0" /><stop offset=".72" stopColor="#fff" stopOpacity=".38" /></linearGradient>
          <mask id={`${id}m`}><rect x="0" y="0" width="200" height="400" fill={`url(#${id}f)`} /></mask>
        </defs>
        {piece}
        <g transform={lips ? 'translate(0 566) scale(1 -1)' : 'translate(0 482) scale(1 -1)'}>
          <g mask={`url(#${id}m)`}>{piece}</g>
        </g>
      </svg>
      <span className="absolute inset-x-0 bottom-4 flex justify-center px-4">
        <span className="max-w-full truncate rounded-full bg-surface px-4 py-1.5 text-[14px] font-semibold text-fg shadow-sm ring-1 ring-border" dir="auto">{name}{sub && <span className="font-normal text-muted"> · {sub}</span>}</span>
      </span>
    </span>
  );
}

/** A shade as a tile (products without a photo): the real shade colour, never an invented product picture. */
function ShadeTile({ hex, label, big, className }: { hex?: string; label: string; big?: boolean; className?: string }) {
  const bg = hex ?? '#cbbfb8';
  return (
    <span role="img" aria-label={label} className={`mirat-sheen relative grid aspect-[4/5] w-full place-items-center overflow-hidden ${className ?? ''}`} style={{ background: bg }}>
      <span aria-hidden="true" className={`m-3 line-clamp-2 rounded-lg bg-surface px-2.5 py-1 font-medium text-fg shadow-sm ${big ? 'text-[15px]' : 'text-[12px]'}`} dir="auto">{label}</span>
    </span>
  );
}

/** The card's shade strip: one segment per real shade; hover, focus or tap names it. */
function ShadeStrip({ kit, p, shades, cur, onPick, onPeek }: { kit: ThemeKit; p: P; shades: Shade[]; cur?: Shade; onPick: (k: string) => void; onPeek: (k: string | null) => void }) {
  const { cn } = kit.ui;
  const max = 6;
  const shown = shades.slice(0, shades.length > max ? max - 1 : max);
  const more = shades.length - shown.length;
  return (
    <div role="group" aria-label={nShades(kit, shades)} className="flex h-10 items-center gap-[3px]" onMouseLeave={() => onPeek(null)}>
      {shown.map((s) => (
        <button key={s.key} type="button" aria-pressed={s.key === cur?.key} onClick={() => onPick(s.key)} onMouseEnter={() => onPeek(s.key)} onFocus={() => onPeek(s.key)} onBlur={() => onPeek(null)}
          className={cn('group/s flex h-10 min-w-0 flex-1 items-center rounded-md', focus)}>
          <span aria-hidden="true" className={cn('mirat-sheen block w-full rounded-[6px] ring-1 ring-black/10 transition-[height] motion-safe:duration-150 dark:ring-white/15', s.key === cur?.key ? 'h-9 ring-2 ring-fg dark:ring-fg' : 'h-6 group-hover/s:h-8', s.soldOut && 'mirat-out')} style={{ background: s.hex }} />
          <span className="sr-only">{s.name}{s.soldOut ? ` – ${kit.t.soldOut}` : ''}</span>
        </button>
      ))}
      {more > 0 && <a href={kit.href.product(p.id)} className={cn('grid h-10 min-w-9 place-items-center rounded-md bg-surface-2 px-1 text-[12px] font-semibold text-muted tabular-nums hover:text-fg', focus)} aria-label={kit.tx(`${more} درجات أخرى: ${kit.l(p.name)}`, `${more} more shades: ${kit.l(p.name)}`)}>+{more}</a>}
    </div>
  );
}

function MirrorCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const shades = shadesFor(kit, p);
  const [sel, setSel] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const picked = shades.find((s) => s.key === sel);
  const named = shades.find((s) => s.key === peek) ?? picked;
  const out = kit.soldOut(p);
  const list = layout === 'list';
  const href = kit.href.product(p.id, picked?.query);
  const tryLabel = kit.tryOn.label(p);
  const photo = kit.hasPhoto(p.id) || !shades.length
    ? <Photo p={p} eager={eager} className={cn('!rounded-none transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]', out && 'opacity-60')} />
    : <ShadeTile hex={(named ?? firstLive(shades)).hex} label={(named ?? firstLive(shades)).name} className={cn(out && 'opacity-60')} />;
  const exact = !!picked && exactShades(p) && !picked.soldOut;
  const name = kit.l(p.name);
  let buy: ReactNode;
  if (out) buy = <span className="shrink-0 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs font-semibold text-muted">{kit.t.soldOut}</span>;
  else if (kit.canOrder && (kit.quickAdd(p) || exact)) buy = (
    <button type="button" onClick={() => kit.addToBag(exact && picked ? onlyVariant(p, picked.variantId) : p)} aria-label={`${kit.t.add}: ${name}${picked ? ` – ${picked.name}` : ''}`}
      className={cn('grid size-10 shrink-0 place-items-center rounded-[var(--sf-radius-btn)] bg-brand-600 text-white transition-colors hover:bg-brand-700', focus)}><Plus className="size-5" aria-hidden="true" /></button>
  );
  else buy = <a href={href} aria-label={`${chooseWord(kit, shades)}: ${name}`} className={cn('inline-flex h-10 shrink-0 items-center rounded-[var(--sf-radius-btn)] px-3 text-xs font-semibold text-brand-700 ring-1 ring-brand-600/40 hover:bg-brand-50 dark:text-brand-300 dark:ring-brand-300/40 dark:hover:bg-surface-2', focus)}>{chooseWord(kit, shades)}</a>;
  return (
    <article className={cn('group relative flex h-full', list ? 'flex-row items-start gap-4' : 'flex-col')} data-mirat-card="">
      <div className={cn('relative shrink-0', list && 'w-32 sm:w-44')}>
        <a href={href} tabIndex={-1} aria-hidden="true" className="block overflow-hidden rounded-[var(--sf-radius-card)] bg-surface-2 ring-1 ring-border">{photo}</a>
        {tryLabel && (
          <button type="button" onClick={() => kit.tryOn.open(p, picked?.variantId)} aria-haspopup="dialog" data-mirat-card-try=""
            className={cn('absolute inset-x-2 bottom-2 inline-flex h-10 items-center justify-center gap-1.5 rounded-[10px] bg-surface/95 px-2 text-[12.5px] font-semibold text-fg shadow-sm ring-1 ring-black/5 backdrop-blur transition-colors hover:bg-surface dark:ring-white/10', focus)}>
            <ScanFace className="size-4 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" /><span className="truncate">{tryLabel}</span>
            <span className="sr-only"> · {name}{picked ? ` · ${picked.name}` : ''}</span>
          </button>
        )}
      </div>
      <div className={cn('flex min-w-0 flex-1 flex-col', !list && 'pt-2.5')}>
        {shades.length > 1 ? (
          <>
            <ShadeStrip kit={kit} p={p} shades={shades} cur={picked} onPick={(k) => setSel(k === sel ? null : k)} onPeek={setPeek} />
            <p className="line-clamp-1 min-h-[1.5em] text-[12.5px] text-muted" aria-live="polite">
              {named ? <><span className="font-semibold text-fg">{named.name}</span>{named.soldOut ? ` · ${kit.t.soldOut}` : ''}</> : nShades(kit, shades)}
            </p>
          </>
        ) : <p className="line-clamp-1 text-[12.5px] font-medium text-muted">{kit.l(p.catName)}</p>}
        <a href={href} dir="auto" className={cn('mt-1 line-clamp-2 min-h-[2.7em] rounded text-[14.5px] font-medium leading-snug text-fg hover:underline', focus)}>{name}</a>
        <Stars productId={p.id} className="mt-1" />
        <div className="mt-auto flex items-end justify-between gap-2 pt-2.5">
          <Price v={picked?.price ?? kit.fromPrice(p)} compareAt={p.compareAt} from={!picked && kit.hasRange(p)} className="min-w-0 flex-wrap text-[14.5px]" />
          {buy}
        </div>
      </div>
      <Badge p={p} className="absolute start-2.5 top-2.5" />
      <WishButton p={p} className="absolute end-2 top-2 size-10" />
      <CardApps p={p} />
    </article>
  );
}

/** «اختاري درجتك»: every real shade, grouped by family (computed from each shade's colour). */
function ShadesSection({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Price } = kit.ui;
  const pool = section.source ? home.productsFor(section.source) : products;
  const groups = shadeFamilies(pool, kit.lang, kit.colors);
  const [fam, setFam] = useState<Family | null>(null);
  const count = groups.reduce((n, g) => n + g.shades.length, 0);
  if (count < 2) return null;
  const on = groups.find((g) => g.family === fam) ?? groups.find((g) => g.shades.length > 1 && g.family !== 'neutral') ?? groups[0];
  const byId = new Map(pool.map((p) => [p.id, p]));
  const anyTry = on.shades.some((s) => { const p = byId.get(s.productId); return !!p && !!kit.tryOn.available(p); });
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="mirat-shades">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className={H2}>{title}</h2>
          {section.body && <p dir="auto" className="mt-2 max-w-xl text-muted">{section.body}</p>}
        </div>
        <a href={kit.href.all()} className={cn(LINK, focus)}>{kit.t.viewAll}<Arrow kit={kit} /></a>
      </div>
      {groups.length > 1 && (
        <ul className="scrollbar-thin -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label={kit.tx('عائلات الألوان', 'Colour families')}>
          {groups.map((g) => (
            <li key={g.family} className="shrink-0">
              <button type="button" aria-pressed={g.family === on.family} onClick={() => setFam(g.family)}
                className={cn('inline-flex h-11 items-center gap-2.5 rounded-full ps-2 pe-4 text-[14px] font-medium ring-1 transition-colors', g.family === on.family ? 'bg-fg text-bg ring-fg' : 'bg-surface text-fg ring-border hover:ring-fg/40', focus)}>
                <span aria-hidden="true" className="flex">{g.shades.slice(0, 3).map((s, i) => <span key={s.productId + s.key} className={cn('block size-6 rounded-full ring-2', g.family === on.family ? 'ring-fg' : 'ring-surface', i > 0 && '-ms-2.5')} style={{ background: s.hex }} />)}</span>
                {kit.l(FAMILY_NAMES[g.family])}<span className="text-[12px] tabular-nums opacity-75">{g.shades.length}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="sr-only" aria-live="polite">{kit.tx(`${on.shades.length} درجات في ${FAMILY_NAMES[on.family].ar}`, `${on.shades.length} shades in ${FAMILY_NAMES[on.family].en}`)}</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6">
        {on.shades.map((s) => {
          const p = byId.get(s.productId);
          return (
            <li key={s.productId + s.key} className="relative">
              <a href={kit.href.product(s.productId, s.query)} className={cn('group block h-full overflow-hidden rounded-[var(--sf-radius-card)] bg-surface ring-1 ring-border transition-shadow hover:ring-fg/40', focus)}>
                <span aria-hidden="true" className={cn('mirat-sheen block h-24 sm:h-28', s.soldOut && 'mirat-out opacity-70')} style={{ background: s.hex }} />
                <span className="block p-3">
                  <span dir="auto" className="line-clamp-1 text-[14px] font-semibold text-fg">{s.name}</span>
                  <span dir="auto" className="line-clamp-1 text-[12.5px] text-muted">{s.productName}</span>
                  <span className="mt-1 flex items-center justify-between gap-2"><Price v={s.price} className="text-[13px]" />{s.soldOut && <span className="text-[11.5px] font-semibold text-muted">{kit.t.soldOut}</span>}</span>
                </span>
              </a>
              {p && <kit.tryOn.Button p={p} variantId={s.variantId} look="icon" className="absolute end-2 top-2" />}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[13px] text-muted">{honest(kit, anyTry)}</p>
    </section>
  );
}

/** Categories as mirror-shaped tiles, rows of up to four with the last row centred (no lopsided rows). */
function MirrorCategories({ kit, title, headingId, categories, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id));
  const per = categories.length % 3 === 0 && categories.length <= 6 ? 3 : 4;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="mirat-categories">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h2 id={headingId} className={H2}>{title}</h2>
        <a href={kit.href.all()} className={cn(LINK, focus)}>{kit.t.viewAll}<Arrow kit={kit} /></a>
      </div>
      <ul className={cn('flex flex-wrap justify-center gap-3 sm:gap-5', per === 3 ? 'mirat-cats-3' : 'mirat-cats-4')}>
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="mirat-cat">
              <a href={kit.href.category(c.id)} className={cn('group flex items-center gap-3 rounded-[var(--sf-radius-card)] bg-surface p-2 pe-4 ring-1 ring-border transition-shadow hover:ring-fg/40', focus)}>
                <span className="block w-16 shrink-0 overflow-hidden rounded-[999px_999px_14px_14px] bg-surface-2 sm:w-20">
                  {p ? <Photo p={p} variant="thumb" className="!aspect-[4/5] !rounded-none" /> : (() => {
                    const hex = products.filter((x) => x.cat === c.id).map((x) => firstLive(shadesFor(kit, x))?.hex).find(Boolean);
                    return hex ? <span className="mirat-sheen block aspect-[4/5]" style={{ background: hex }} aria-hidden="true" /> : <span className="grid aspect-[4/5] place-items-center" aria-hidden="true"><MirrorMark /></span>;
                  })()}
                </span>
                <span className="min-w-0">
                  <span dir="auto" className="line-clamp-2 text-[15px] font-semibold leading-snug text-fg">{kit.l(c.name)}</span>
                  <span className="text-[12.5px] text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const BLOT: Record<Zone, string> = {
  lips: 'h-14 w-36 rounded-[50%_50%_46%_46%/60%_60%_40%_40%] sm:h-16 sm:w-44',
  eyes: 'h-12 w-32 rounded-[70%_30%_70%_30%/60%_40%_60%_40%] sm:h-14 sm:w-40',
  cheeks: 'size-24 rounded-full blur-[1.5px] sm:size-28',
  face: 'h-20 w-36 rounded-[40%] sm:h-24 sm:w-44',
};

/** «إطلالة كاملة»: lips + eyes + cheeks (or the merchant's own collection) with a shade each, the real total and add-all. */
function LookSection({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo, Price } = kit.ui;
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ added: number; left: P[] } | null>(null);
  const pool = section.source ? home.productsFor(section.source) : products;
  const items = lookProducts(pool, kit.tryOn.available, kit.soldOut, !!section.source);
  if (items.length < 2) return null;
  const rows = items.map((p) => {
    const shades = shadesFor(kit, p);
    const cur = shades.find((s) => s.key === picks[p.id]) ?? firstLive(shades);
    const v = (cur && p.variants.find((x) => x.id === cur.variantId)) ?? p.variants.find((x) => x.stock > 0) ?? p.variants[0];
    const zone = zoneOf(p, kit.tryOn.available(p));
    const ready = kit.quickAdd(p) || (!!cur && exactShades(p));
    return { p, shades, cur, v, zone, ready };
  });
  const total = lookTotal(rows.map((r) => r.v));
  const pic = home.image(section.image);
  const addAll = () => {
    let added = 0;
    const left: P[] = [];
    for (const r of rows) {
      const res = r.ready ? kit.addToBag(kit.quickAdd(r.p) ? r.p : onlyVariant(r.p, r.v.id)) : 'choose';
      if (res === 'added') added++; else left.push(r.p);
    }
    setResult({ added, left });
  };
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="mirat-look">
      <div className="grid gap-6 overflow-hidden rounded-[32px] bg-surface-2 p-4 ring-1 ring-border sm:p-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10 lg:p-10">
        <div className="min-w-0">
          <h2 id={headingId} className={H2}>{title}</h2>
          {section.body && <p dir="auto" className="mt-2 max-w-md text-muted">{section.body}</p>}
          <div className="mt-6">
            {pic.src || (pic.product && kit.hasPhoto(pic.product.id)) ? (
              <Vanity kit={kit} small>{pic.src ? <img src={pic.src} alt="" className="aspect-[4/5] w-full object-cover" loading="lazy" /> : <Photo p={pic.product!} variant="hero" className="!rounded-none" />}</Vanity>
            ) : (
              <div className="mirat-board flex min-h-64 flex-wrap items-center justify-center gap-x-8 gap-y-6 rounded-[24px] bg-surface px-4 py-8 ring-1 ring-border" aria-hidden="true">
                {rows.filter((r) => r.cur).map((r) => (
                  <span key={r.p.id} className="flex flex-col items-center gap-2">
                    <span className={cn('mirat-sheen block shadow-[inset_0_-6px_14px_rgb(0_0_0/0.18)]', BLOT[r.zone ?? 'face'])} style={{ background: r.cur!.hex }} />
                    <span className="text-[12px] font-medium text-muted">{r.zone ? kit.l(ZONE_NAMES[r.zone]) : kit.l(r.p.catName)} · {r.cur!.name}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="min-w-0">
          <ol className="divide-y divide-border rounded-[24px] bg-surface ring-1 ring-border">
            {rows.map((r, i) => (
              <li key={r.p.id} className="flex gap-3 p-3 sm:gap-4 sm:p-4">
                <a href={kit.href.product(r.p.id, r.cur?.query)} tabIndex={-1} aria-hidden="true" className="w-16 shrink-0 self-start overflow-hidden rounded-xl ring-1 ring-border sm:w-20">
                  {kit.hasPhoto(r.p.id) || !r.cur ? <Photo p={r.p} variant="thumb" className="!aspect-[4/5] !rounded-none" /> : <span className="mirat-sheen block aspect-[4/5]" style={{ background: r.cur.hex }} />}
                </a>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold text-brand-700 dark:text-brand-300"><span className="tabular-nums">{i + 1}</span> · {r.zone ? kit.l(ZONE_NAMES[r.zone]) : kit.l(r.p.catName)}</p>
                  <div className="flex items-start justify-between gap-2">
                    <a href={kit.href.product(r.p.id, r.cur?.query)} dir="auto" className={cn('line-clamp-2 rounded text-[14.5px] font-medium leading-snug text-fg hover:underline', focus)}>{kit.l(r.p.name)}</a>
                    <Price v={r.v.price} className="shrink-0 text-[14px]" />
                  </div>
                  {r.shades.length > 1 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2">
                      <ul className="-ms-1.5 flex flex-wrap" aria-label={kit.tx(`درجة ${kit.l(r.p.name)}`, `Shade of ${kit.l(r.p.name)}`)}>
                        {r.shades.slice(0, 6).map((s) => (
                          <li key={s.key}>
                            <button type="button" aria-pressed={s.key === r.cur?.key} disabled={s.soldOut} onClick={() => { setPicks((x) => ({ ...x, [r.p.id]: s.key })); setResult(null); }} title={s.name}
                              className={cn('grid size-10 place-items-center rounded-full disabled:cursor-not-allowed', focus)}>
                              <span aria-hidden="true" className={cn('block size-7 rounded-full ring-1 ring-black/10 dark:ring-white/20', s.key === r.cur?.key && 'ring-2 ring-fg ring-offset-2 ring-offset-surface dark:ring-fg', s.soldOut && 'mirat-out opacity-50')} style={{ background: s.hex }} />
                              <span className="sr-only">{s.name}{s.soldOut ? ` – ${kit.t.soldOut}` : ''}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                      {r.cur && <span className="text-[12.5px] text-muted">{r.cur.name}</span>}
                    </div>
                  )}
                </div>
                <kit.tryOn.Button p={r.p} variantId={r.v.id} look="icon" className="shrink-0 bg-surface-2" />
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-surface p-4 ring-1 ring-border">
            <p className="text-[14px] text-muted">{kit.tx(`مجموع ${rows.length} منتجات`, `${rows.length} products total`)}<span className="ms-2 text-[19px] font-semibold text-fg tabular-nums">{kit.money(total)}</span></p>
            {kit.canOrder
              ? <button type="button" onClick={addAll} data-mirat-add-look="" className={cn('inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700', focus)}><ShoppingBag className="size-5" aria-hidden="true" />{kit.tx('أضيفي الإطلالة', 'Add the look')}</button>
              : <p className="text-[13px] text-muted">{kit.t.browseOnly}</p>}
          </div>
          <div aria-live="polite" className="empty:hidden">
            {result && (
              <div className="mt-3 rounded-2xl bg-surface p-3 text-[13.5px] ring-1 ring-border">
                <p className="flex items-center gap-2 font-medium text-fg"><Check className="size-4 text-brand-700 dark:text-brand-300" aria-hidden="true" />{kit.tx(`أُضيف ${result.added} من ${rows.length} إلى الحقيبة`, `${result.added} of ${rows.length} added to your bag`)}</p>
                {result.left.length > 0 && (
                  <ul className="mt-1.5 space-y-1 text-muted">
                    {result.left.map((p) => <li key={p.id}><a href={kit.href.product(p.id, rows.find((r) => r.p === p)?.cur?.query)} className={cn('underline underline-offset-4 hover:text-fg', focus)}>{kit.tx(`أكملي الاختيار: ${kit.l(p.name)}`, `Finish choosing: ${kit.l(p.name)}`)}</a></li>)}
                  </ul>
                )}
                {result.added > 0 && <a href={kit.href.cart()} className={cn(LINK, focus, 'mt-1')}>{kit.t.viewBag}<Arrow kit={kit} /></a>}
              </div>
            )}
          </div>
          <p className="mt-3 text-[12.5px] text-muted">{honest(kit, rows.some((r) => !!kit.tryOn.available(r.p)))}</p>
        </div>
      </div>
    </section>
  );
}

/** Product page: the gallery in the vanity mirror; the shade picker and the try-on button together in one «studio». */
function MirrorPage({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  const shades = shadesFor(kit, p);
  const cur = pickedShade(shades, hashQuery(typeof window === 'undefined' ? '' : window.location.hash));
  const kind = kit.tryOn.available(p);
  const fam = cur && familyOf(cur.hex);
  const studio = shades.length > 1 || kind ? (
    <section aria-labelledby="mirat-studio-h" data-mirat-studio="" className="rounded-[var(--sf-radius-card)] bg-surface-2 p-4 ring-1 ring-border sm:p-5">
      <div className="mb-4 flex items-center gap-3">
        {shades.length > 1 && (cur
          ? <span aria-hidden="true" className="mirat-sheen block size-12 shrink-0 rounded-full ring-2 ring-surface" style={{ background: cur.hex, boxShadow: `0 0 0 1px var(--border), 0 8px 22px -8px ${cur.hex}` }} />
          : <span aria-hidden="true" className="block size-12 shrink-0 rounded-full border-2 border-dashed border-border" />)}
        {shades.length <= 1 && <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-surface text-brand-700 dark:text-brand-300"><ScanFace className="size-6" /></span>}
        <div className="min-w-0">
          <h2 id="mirat-studio-h" className="line-clamp-1 text-[16px] font-semibold text-fg">{shades.length > 1 ? (cur ? cur.name : shades[0].query.color !== undefined ? kit.tx('اختاري اللون', 'Choose a colour') : kit.tx('اختاري درجتك', 'Choose your shade')) : kit.tx('شوفيه على وجهك قبل الشراء', 'See it on your face first')}</h2>
          <p className="text-[13px] text-muted">{shades.length > 1 ? `${fam ? `${kit.l(FAMILY_NAMES[fam])} · ` : ''}${nShades(kit, shades)}` : kit.tx('تجربة على الكاميرا أو بصورة', 'With your camera or a photo')}</p>
        </div>
      </div>
      {parts.options}
      {kind && <kit.tryOn.Button p={p} variantId={cur?.variantId} look="solid" className="mt-4 w-full" />}
      <p className="mt-3 text-[12.5px] leading-relaxed text-muted">{honest(kit, !!kind)}</p>
    </section>
  ) : parts.options;
  return (
    <div className={cn(wrap, 'py-4 sm:py-8')} data-product-layout="mirat">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
        <div className={cn('min-w-0', layout.sticky === 'gallery' && 'md:sticky md:top-24 md:self-start', layout.gallery === 'end' && 'md:order-2')}>
          <Vanity kit={kit} small><div data-mirat-gallery="" className="p-2 sm:p-3">{gallery}</div></Vanity>
        </div>
        <div className={cn('min-w-0 space-y-6', layout.sticky === 'info' && 'md:sticky md:top-24 md:self-start')}>
          {layout.order.map((k) => <Fragment key={k}>{k === 'options' ? studio : parts[k]}</Fragment>)}
        </div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

function MirrorFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = cn('inline-block rounded py-1 text-muted transition-colors hover:text-fg', focus);
  const col = (label: string, body: ReactNode) => <nav aria-label={label}><h2 className="text-[13px] font-semibold text-fg ltr:uppercase ltr:tracking-wide">{label}</h2><ul className="mt-3 space-y-1 text-sm">{body}</ul></nav>;
  return (
    <footer className="mt-24 border-t border-border bg-surface" data-theme-footer="mirat">
      <div className={cn(wrap, 'grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]')}>
        <div className="min-w-0">
          <p className="flex items-center gap-2.5"><MirrorMark /><span className="line-clamp-2 font-[family-name:var(--sf-font-heading)] text-2xl font-semibold text-fg">{parts.storeName}</span></p>
          {parts.about && <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{parts.about}</p>}
          <div className="mt-4">{parts.follow}</div>
          {parts.social.length > 0 && <ul className="mt-3 flex flex-wrap gap-4 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        </div>
        {col(parts.headings.shop, parts.shop.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
        {col(parts.headings.care, <>{parts.care.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}{parts.careExtras(a)}</>)}
        {col(parts.headings.policies, parts.policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
      </div>
      <p className={cn(wrap, 'pb-8 text-xs leading-relaxed text-muted')}>{parts.careHours} · {parts.vatNote} · {honest(kit, false)}</p>
      {parts.legal}
    </footer>
  );
}

const css = (s: string) => `
${s} .mirat-frame{background:linear-gradient(165deg,var(--color-brand-50),var(--surface-2,#efebe8) 70%)}
${s}.dark .mirat-frame,${s} .dark .mirat-frame{background:linear-gradient(165deg,#2a2229,#19161a 70%)}
${s} .mirat-frame .mirat-glass{position:relative}
${s} .mirat-art{background:radial-gradient(90% 60% at 50% 30%,#fff 0%,var(--surface-2) 75%)}
${s}.dark .mirat-art,${s} .dark .mirat-art{background:radial-gradient(90% 60% at 50% 30%,#3a3138 0%,#1b181c 75%)}
${s} .mirat-frame .mirat-glass::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 70% at 50% 0%,color-mix(in srgb,var(--mirat-glow,transparent) 22%,transparent),transparent 70%)}
${s} .mirat-bulb{display:block;width:8px;height:8px;border-radius:999px;background:#fff8ec;box-shadow:0 0 0 1px rgb(150 110 70/.22),0 0 8px 2px rgb(255 205 150/.55)}
${s}.dark .mirat-bulb,${s} .dark .mirat-bulb{background:#ffe9c7;box-shadow:0 0 10px 3px rgb(255 200 140/.45)}
${s} .mirat-mark::after{content:"";position:absolute;inset-inline-start:3px;top:4px;width:4px;height:8px;border-radius:999px;background:currentColor;opacity:.25}
${s} .mirat-sheen{background-image:linear-gradient(125deg,rgb(255 255 255/.30),rgb(255 255 255/0) 42%,rgb(0 0 0/.08))}
${s} .mirat-out{position:relative;background-image:linear-gradient(135deg,transparent 46%,rgb(255 255 255/.9) 46% 54%,transparent 54%)}
${s} .mirat-cat{flex:0 0 calc(50% - 6px);min-width:0}
@media (min-width:640px){${s} .mirat-cat{flex-basis:calc(33.333% - 14px)}}
@media (min-width:1024px){${s} .mirat-cats-4 .mirat-cat{flex-basis:calc(25% - 15px)}}
${s} [data-mirat-card] > [data-tryon-open]{display:none}
${s} [data-mirat-gallery] [data-tryon-open]{display:none}
@media (prefers-reduced-motion:no-preference){
  ${s} [data-theme-section="mirat-hero"] .mirat-bulb{animation:mirat-on .5s ease-out both;animation-delay:calc(var(--i,0) * 70ms + 150ms)}
  @keyframes mirat-on{from{opacity:.15;box-shadow:none}to{opacity:1}}
}
`;

export default defineTheme(meta, {
  Header: MirrorHeader,
  Footer: MirrorFooter,
  Hero: VanityHero,
  ProductCard: MirrorCard,
  ProductPage: MirrorPage,
  sections: { shades: ShadesSection, look: LookSection, categories: MirrorCategories },
  css,
});
