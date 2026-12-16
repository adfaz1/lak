// The storefront THEME CONTRACT. A theme is a folder `src/surfaces/storefront/themes/<id>/` with two files:
//   meta.ts   → `export default defineMeta({...})`   data only (name, sectors, features, tokens, layouts, sections)
//   index.tsx → `export default defineTheme(meta, {...slots})`   React components, loaded lazily per theme
// registry.ts finds folders by itself; nobody edits a shared file to add a theme. Authoring guide:
// docs/lak-experience/THEMES_BRIEF.md.
//
// A theme changes how the store LOOKS and PRESENTS products: tokens (palette, type, radius, density), the header and
// footer, the homepage hero and sections (plus its own extra sections), product cards, the listing layout and the
// product page layout. It never owns data or behaviour: products, prices, stock, the bag, the wishlist, reviews,
// links and every free app come from the store through `ThemeKit` and the `parts` each slot receives.
import type { ComponentType, ReactNode } from 'react';
import type { L, Lang } from '../../../core/lang';
import type { Route } from '../../../core/router';
import type { ButtonStyle, HeaderLayout, Section, SectionKind, StoreFont } from '../../merchant/workspace';
import type { Category } from '../bridge';
import type { ColorId, Product } from '../domain';
import type { Strings } from '../i18n';
import type { Testimonial } from '../theme';
import type { TryOnKind } from '../tryon/config';
import { FONT_IDS, isFontId, type FontId } from './fonts';

export type { FontId } from './fonts';
export type { TryOnKind } from '../tryon/config';

/* ───────────────────────────── Catalogue facts about a theme ───────────────────────────── */

export const SECTORS = ['fashion', 'beauty', 'food', 'electronics', 'home', 'kids', 'gifts', 'jewelry', 'books', 'digital', 'services', 'single-product', 'campaign', 'sports', 'health', 'general'] as const;
export type Sector = (typeof SECTORS)[number];
export const SECTOR_NAMES: Record<Sector, L> = {
  fashion: { ar: 'أزياء', en: 'Fashion' }, beauty: { ar: 'تجميل وعطور', en: 'Beauty & fragrance' }, food: { ar: 'أغذية وقهوة', en: 'Food & coffee' },
  electronics: { ar: 'إلكترونيات', en: 'Electronics' }, home: { ar: 'منزل وديكور', en: 'Home & decor' }, kids: { ar: 'أطفال', en: 'Kids' },
  gifts: { ar: 'هدايا', en: 'Gifts' }, jewelry: { ar: 'مجوهرات وساعات', en: 'Jewellery & watches' }, books: { ar: 'كتب وقرطاسية', en: 'Books & stationery' },
  digital: { ar: 'منتجات رقمية', en: 'Digital products' }, services: { ar: 'خدمات وحجوزات', en: 'Services & bookings' }, 'single-product': { ar: 'منتج واحد', en: 'Single product' },
  campaign: { ar: 'حملات موسمية', en: 'Seasonal campaigns' }, sports: { ar: 'رياضة', en: 'Sports' }, health: { ar: 'صحة وعناية', en: 'Health & care' }, general: { ar: 'متجر عام', en: 'General store' },
};

/* ───────────────────────────── Tokens ───────────────────────────── */

/** Surface colours (#rrggbb). The brand scale (`--color-brand-50…900`) always comes from the store's accent. */
export interface SurfacePalette { bg: string; surface: string; surface2: string; border: string; fg: string; muted: string; subtle: string }
export type Density = 'compact' | 'comfortable' | 'airy';
export type Shadow = 'none' | 'soft' | 'lifted' | 'crisp';
export interface ThemeTokens {
  /** Brand colour written into the draft when the merchant tries the theme. The merchant may change it afterwards. */
  accent: string;
  /** Surfaces in light and dark mode; missing keys fall back to the base store palette. */
  light?: Partial<SurfacePalette>;
  dark?: Partial<SurfacePalette>;
  /** Corner radii in px; button may be 'pill'. Missing = the merchant's identity setting / design-system default. */
  radius?: { button?: number | 'pill'; card?: number; image?: number; input?: number };
  shadow?: Shadow;
  /** Typefaces from fonts.ts. Missing = the merchant's identity font. Only these fonts are loaded for the theme. */
  fonts?: { heading: FontId; body: FontId };
  /** Type scale: body size (px), ratio between heading steps, heading weight and letter spacing. */
  type?: { base?: 14 | 15 | 16 | 17; ratio?: number; headingWeight?: 400 | 500 | 600 | 700 | 800; headingTracking?: 'tight' | 'normal' | 'wide'; headingCase?: 'none' | 'upper' };
  /** Product grid gaps and paddings. */
  density?: Density;
  /** Space between homepage sections (px, desktop; phones get ~80%). */
  spacing?: { section?: number };
}

/* ───────────────────────────── Layouts ───────────────────────────── */

export type CardLayout = 'grid' | 'list' | 'masonry' | 'rail';
export type GridLayout = 'grid' | 'list' | 'masonry';
export type FilterPlacement = 'sidebar-start' | 'sidebar-end' | 'top' | 'drawer';
/** Products per row at each width (Tailwind breakpoints: sm 640, md 768, lg 1024, xl 1280). */
export interface Columns { base: 1 | 2 | 3; sm?: number; md?: number; lg?: number; xl?: number }
export interface ListingLayout { layout: GridLayout; columns: Columns; filters: FilterPlacement }

export const PRODUCT_PARTS = ['header', 'facts', 'options', 'stock', 'buy', 'delivery', 'details'] as const;
export type ProductPart = (typeof PRODUCT_PARTS)[number];
export const AFTER_PARTS = ['often', 'faq', 'reviews', 'ask', 'recent', 'related'] as const;
export type AfterPart = (typeof AFTER_PARTS)[number];
export interface ProductLayout {
  /** Where the photos sit on wide screens: the reading-start side, the end side, or full width above the info. */
  gallery: 'start' | 'end' | 'stacked';
  /** Which column stays in view while the other scrolls (wide screens). */
  sticky: 'gallery' | 'info' | 'none';
  /** Relative width of the gallery column (wide screens, side-by-side layouts). */
  galleryWidth?: 'narrow' | 'balanced' | 'wide';
  /** Order of the info column. Every part must appear exactly once. */
  order: ProductPart[];
  /** Order of what follows the main block. Every part must appear exactly once. */
  after: AfterPart[];
}

export const BASE_LISTING: ListingLayout = { layout: 'grid', columns: { base: 2, md: 3, xl: 4 }, filters: 'sidebar-start' };
export const BASE_PRODUCT: ProductLayout = { gallery: 'start', sticky: 'gallery', galleryWidth: 'balanced', order: [...PRODUCT_PARTS], after: [...AFTER_PARTS] };

/* ───────────────────────────── Theme sections ───────────────────────────── */

/** Fields of the merchant's Section a theme section uses (edited in the dashboard sections editor). */
export type SectionField = 'body' | 'link' | 'image' | 'source' | 'start' | 'end';
export interface ThemeSectionMeta {
  name: L;
  description: L;
  /** What the merchant can edit besides the heading. `source` = a category/collection; `start`/`end` = Riyadh dates. */
  fields: SectionField[];
  /** Starting content added to the draft when the merchant tries the theme. Never invented facts or numbers. */
  defaults: { heading: L; body?: L; link?: string; image?: string; source?: string };
  /** Add to the draft automatically when the theme is tried (default true). */
  addOnApply?: boolean;
}
/** Homepage order on "try": built-in kinds, or `theme:<kind>` for this theme's own sections. */
export type HomeOrderEntry = SectionKind | `theme:${string}`;

/* ───────────────────────────── Meta (data) ───────────────────────────── */

/** Free apps a theme can be built around. */
export type ThemeApp = 'tryon';
export const THEME_APPS: readonly ThemeApp[] = ['tryon'];

export interface ThemeMeta {
  /** Folder name: lowercase letters, digits and dashes. */
  id: string;
  name: L;
  tagline: L;
  sectors: Sector[];
  /** What the theme really does, each one visible in the theme (checked in review). 3–8 items. */
  features: L[];
  tokens: ThemeTokens;
  listing?: Partial<ListingLayout>;
  product?: Partial<ProductLayout>;
  /** Homepage order applied to the draft on "try" (kinds not listed keep their place after these). */
  homeOrder?: HomeOrderEntry[];
  /** The theme's own homepage sections, by local kind name (e.g. "lookbook"). Components live in index.tsx. */
  sections?: Record<string, ThemeSectionMeta>;
  /** Identity settings written into the draft on "try", so the identity editor shows what the theme uses. */
  identity?: { font?: StoreFont; button?: ButtonStyle; header?: HeaderLayout };
  /** Free apps the theme is built around: installed with «Apply and publish», and on in previews and on the store
   *  while the merchant has never installed them (an app the merchant paused stays off). */
  apps?: ThemeApp[];
}

/* ───────────────────────────── ThemeKit: the only door to the store ───────────────────────────── */

export interface ThemeLinks {
  home: () => string; all: () => string; category: (id: string) => string; product: (id: string, query?: Record<string, string | undefined>) => string;
  search: (q?: string) => string; cart: () => string; checkout: () => string; account: () => string; wishlist: () => string; track: () => string;
  page: (slug: string) => string;
  /** Any store path ("/c/abayas") or a merchant link: store paths stay in the store, https:// is returned as written. */
  resolve: (pathOrUrl: string) => string;
}
export type AddResult = 'added' | 'choose' | 'sold-out' | 'closed' | 'max';
export interface PriceProps { v: number; compareAt?: number; from?: boolean; className?: string }
export interface PhotoProps { p: Product; color?: ColorId; variant?: 'card' | 'hero' | 'thumb'; className?: string; eager?: boolean }
/** Props of `kit.tryOn.Button`. */
export interface TryOnButtonProps {
  p: Product;
  /** Start on this variant (e.g. the shade picked on the product page). */
  variantId?: string;
  /** solid = brand button, soft = tinted (default), outline = bordered, icon = round 40px icon button (cards). */
  look?: 'solid' | 'soft' | 'outline' | 'icon';
  /** Your own short words instead of the default «جرّبيه على وجهك» / «جرّبها على وجهك». */
  label?: string;
  className?: string;
}
/** Camera try-on (free app «التجربة الافتراضية»). Everything here is inert while the app is off. */
export interface ThemeTryOn {
  /** Every kind the engine supports. */
  kinds: readonly TryOnKind[];
  /** The product's try-on kind, or null when the app is off or the merchant hasn't set the product up. */
  available: (p: Product) => TryOnKind | null;
  /** The default call to action for this product in the shopper's language, or null (same rule as `available`). */
  label: (p: Product) => string | null;
  /** Open the try-on panel yourself (for your own trigger). Does nothing when `available(p)` is null. */
  open: (p: Product, variantId?: string) => void;
  /** Ready button; renders nothing when `available(p)` is null. Stop the click from following a card link: it does. */
  Button: ComponentType<TryOnButtonProps>;
}
export interface ThemeKit {
  lang: Lang; dir: 'rtl' | 'ltr';
  /** Every storefront string in the shopper's language (i18n.ts). Prefer these over your own words. */
  t: Strings;
  l: (x: L) => string;
  tx: (ar: string, en: string) => string;
  /** Money in running text: "⁨120.00⁩ ر.س". For prices next to products use `ui.Price`. */
  money: (halalas: number) => string;
  href: ThemeLinks;
  bagCount: number;
  /** False while the store is browse-only, closed or on a holiday pause: hide or disable buying. */
  canOrder: boolean;
  /** Adds one unit when nothing needs choosing (one variant, or one option left); else 'choose' → link to the product. */
  addToBag: (p: Product, qty?: number) => AddResult;
  quickAdd: (p: Product) => boolean;
  isWished: (id: string) => boolean;
  toggleWish: (id: string) => void;
  soldOut: (p: Product) => boolean;
  onSale: (p: Product) => boolean;
  /** Whole percent off the compare-at price, or null. */
  discountPct: (p: Product) => number | null;
  fromPrice: (p: Product) => number;
  hasRange: (p: Product) => boolean;
  colors: (p: Product) => { id: ColorId; name: string; hex: string }[];
  /** The store has a real photo for this product (never use stock or invented imagery). */
  hasPhoto: (id: string) => boolean;
  /** Real published reviews only; null when there are none. Never show a rating otherwise. */
  rating: (productId: string) => { avg: number; count: number } | null;
  /** Camera try-on for make-up, lenses and eyewear (null-safe: check `tryOn.available(p)`). */
  tryOn: ThemeTryOn;
  /** Ready-made pieces that already respect the free apps (currency, badges, swatches, compare, watermark). */
  ui: {
    Price: ComponentType<PriceProps>;
    Photo: ComponentType<PhotoProps>;
    /** Sold-out / sale label, or the «badges» free app's badge when it is on. */
    Badge: ComponentType<{ p: Product; className?: string }>;
    /** Heart toggle with accessible labels. */
    WishButton: ComponentType<{ p: Product; className?: string }>;
    /** Free-app extras every card must render (linked swatches, compare toggle, try-on icon). */
    CardApps: ComponentType<{ p: Product }>;
    /** Real-review stars, nothing when the product has none. */
    Stars: ComponentType<{ productId: string; className?: string }>;
    Swatch: ComponentType<{ c: ColorId; size?: number; className?: string }>;
    cn: (...v: (string | false | null | undefined)[]) => string;
    /** The store's page width and side gutters (16px on phones), as classes. Use it for every full-width row. */
    wrap: string;
  };
}

/* ───────────────────────────── Slot props ───────────────────────────── */

export interface NavItem { id: string; label: string; href: string; external: boolean; current: boolean }
export interface HeaderParts {
  storeName: string;
  /** The merchant's logo picture, when uploaded. `logo` = that picture or the store name (unstyled text). */
  logoSrc?: string;
  logo: ReactNode;
  /** The merchant's header menu (Online store → Menus), or the categories when it is empty. */
  nav: NavItem[];
  /** Inline search form with the «smart search» suggestions (best on wide screens). */
  search: ReactNode;
  /** Icon link to the search page (phones). */
  searchLink: ReactNode;
  currency: ReactNode; langToggle: ReactNode; darkToggle: ReactNode;
  wish: ReactNode; account: ReactNode;
  /** Bag icon link with the live count. Required. */
  bag: ReactNode;
  /** Opens the menu drawer. Required on phones. */
  menuButton: ReactNode;
  openMenu: () => void;
  /** The menu drawer (null while closed). Render it. */
  drawer: ReactNode;
  bagCount: number; wishCount: number; isDark: boolean;
}
export interface HeaderSlotProps { kit: ThemeKit; parts: HeaderParts; layout: HeaderLayout; route: Route }

export interface FooterLink { id: string; label: string; href: string; external?: boolean }
export interface FooterParts {
  storeName: string; about: string; vatNote: string; careHours: string;
  /** «Follow us» free app row (empty when off). */
  follow: ReactNode;
  /** Plain social links (shown only when the «follow» app is off). */
  social: FooterLink[];
  shop: FooterLink[]; care: FooterLink[]; policies: FooterLink[];
  /** Links free apps add to the care column (blog, branches, custom order…), as <li> elements with your link class. */
  careExtras: (linkClass: string) => ReactNode;
  /** Demo-data note, photo credits and «Powered by LAK». Required, unchanged. */
  legal: ReactNode;
  headings: { shop: string; care: string; policies: string; follow: string };
}
export interface FooterSlotProps { kit: ThemeKit; parts: FooterParts }

export interface ProductCardProps { kit: ThemeKit; product: Product; layout: CardLayout; index: number; eager?: boolean }
export interface ProductGridProps { kit: ThemeKit; products: Product[]; listing: ListingLayout; Card: ComponentType<ProductCardProps>; context: 'listing' | 'home' | 'related' }

export interface ProductPageProps {
  kit: ThemeKit; product: Product; layout: ProductLayout;
  crumbs: ReactNode;
  /** Photos (and the gallery/zoom/360 free apps). */
  gallery: ReactNode;
  /** The info column pieces; render every one (empty ones are null). */
  parts: Record<ProductPart, ReactNode>;
  after: Record<AfterPart, ReactNode>;
  /** Sticky buy bar free app; render it anywhere. */
  sticky: ReactNode;
}

export interface HomeData {
  storeName: string; about: string;
  /** In-stock products, sale first then the merchant's ranking, photos first. */
  featured: (n: number) => Product[];
  sale: (n: number) => Product[];
  /** Products of a section source ("cat:<slug>" or "col:<id>"). */
  productsFor: (source?: string) => Product[];
  /** A section picture: an upload (src) or a product photo (product). */
  image: (ref?: string) => { src?: string; product?: Product };
  /** The live coupon offer, in words, or null. */
  offer: { code: string; text: string; terms: string } | null;
  /** Real published 4★+ reviews (names masked when the merchant masks them). */
  reviews: Testimonial[];
}
export interface SectionProps {
  kit: ThemeKit; section: Section; title: string; headingId: string;
  products: Product[]; categories: Category[]; home: HomeData;
  /** The base rendering of this section (built-in kinds), to wrap or fall back to. */
  Base: ComponentType;
}

export interface ThemeSlots {
  Header?: ComponentType<HeaderSlotProps>;
  Footer?: ComponentType<FooterSlotProps>;
  /** Same as `sections.hero`. */
  Hero?: ComponentType<SectionProps>;
  ProductCard?: ComponentType<ProductCardProps>;
  ProductGrid?: ComponentType<ProductGridProps>;
  ProductPage?: ComponentType<ProductPageProps>;
  /** Built-in kinds to re-draw ("featured", "categories"…) and this theme's own kinds (keys of meta.sections). */
  sections?: Record<string, ComponentType<SectionProps>>;
  /** Extra CSS, given the storefront scope selector. Keep it scoped: every rule must start with `scope`. */
  css?: (scope: string) => string;
}

export interface ThemeDesign extends ThemeMeta { slots: ThemeSlots }

export const defineMeta = (m: ThemeMeta): ThemeMeta => m;
export const defineTheme = (meta: ThemeMeta, slots: ThemeSlots = {}): ThemeDesign => ({ ...meta, slots });

/* ───────────────────────────── Resolved layouts ───────────────────────────── */

export const listingOf = (m: Pick<ThemeMeta, 'listing'>): ListingLayout => ({ ...BASE_LISTING, ...m.listing, columns: { ...BASE_LISTING.columns, ...m.listing?.columns } });
export const productLayoutOf = (m: Pick<ThemeMeta, 'product'>): ProductLayout => ({ ...BASE_PRODUCT, ...m.product });
/** "<themeId>:<kind>" for a theme section. */
export const themeKindOf = (themeId: string, kind: string) => `${themeId}:${kind}`;
export const splitThemeKind = (tk: string | undefined): { theme: string; kind: string } | null => {
  const i = tk?.indexOf(':') ?? -1;
  return tk && i > 0 ? { theme: tk.slice(0, i), kind: tk.slice(i + 1) } : null;
};

/* ───────────────────────────── Validation (tests and the registry) ───────────────────────────── */

const HEX = /^#[0-9a-f]{6}$/i;
const BUILTIN: SectionKind[] = ['announcement', 'hero', 'featured', 'categories', 'offers', 'video', 'newsletter', 'grid', 'banner', 'testimonials', 'richtext'];
const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && new Set(a).size === a.length && b.every((x) => a.includes(x));

/** Everything wrong with a theme's meta (empty = valid). Colour contrast is checked separately (tokens.ts). */
export function metaProblems(m: ThemeMeta, folder?: string): string[] {
  const out: string[] = [];
  const both = (x: L | undefined) => !!x && !!x.ar?.trim() && !!x.en?.trim();
  if (!/^[a-z][a-z0-9-]{1,30}$/.test(m.id)) out.push('id: lowercase letters, digits, dashes');
  if (folder && folder !== m.id) out.push(`id "${m.id}" must equal its folder "${folder}"`);
  if (!both(m.name)) out.push('name: Arabic and English');
  if (!both(m.tagline)) out.push('tagline: Arabic and English');
  if (!m.sectors.length || m.sectors.some((s) => !SECTORS.includes(s))) out.push('sectors: at least one known sector');
  if (m.apps && m.apps.some((a) => !THEME_APPS.includes(a))) out.push('apps: only known free apps');
  if (m.features.length < 3 || m.features.length > 8 || !m.features.every(both)) out.push('features: 3–8, Arabic and English');
  if (!HEX.test(m.tokens.accent)) out.push('tokens.accent: #rrggbb');
  for (const mode of ['light', 'dark'] as const) for (const [k, v] of Object.entries(m.tokens[mode] ?? {})) if (!HEX.test(v as string)) out.push(`tokens.${mode}.${k}: #rrggbb`);
  if (m.tokens.fonts && (!isFontId(m.tokens.fonts.heading) || !isFontId(m.tokens.fonts.body))) out.push(`tokens.fonts: one of ${FONT_IDS.join(', ')}`);
  if (m.tokens.fonts && m.tokens.fonts.body === 'lalezar') out.push('tokens.fonts.body: display faces are for headings only');
  if (m.product?.order && !sameSet(m.product.order, PRODUCT_PARTS)) out.push('product.order: every part once');
  if (m.product?.after && !sameSet(m.product.after, AFTER_PARTS)) out.push('product.after: every part once');
  const cols = m.listing?.columns;
  if (cols && Object.values(cols).some((n) => typeof n === 'number' && (n < 1 || n > 6))) out.push('listing.columns: 1–6');
  for (const e of m.homeOrder ?? []) {
    if (e.startsWith('theme:')) { if (!m.sections?.[e.slice(6)]) out.push(`homeOrder: unknown theme section ${e}`); }
    else if (!BUILTIN.includes(e as SectionKind)) out.push(`homeOrder: unknown kind ${e}`);
  }
  for (const [k, s] of Object.entries(m.sections ?? {})) {
    if (!/^[a-z][a-z0-9-]*$/.test(k)) out.push(`sections.${k}: lowercase kind`);
    if (!both(s.name) || !both(s.description) || !both(s.defaults.heading)) out.push(`sections.${k}: name, description and default heading in both languages`);
    if (s.defaults.heading.ar.length > 60 || s.defaults.heading.en.length > 60) out.push(`sections.${k}: default heading ≤ 60 characters`);
  }
  return out;
}

/** Problems between a meta and its components (index.tsx). */
export function designProblems(d: ThemeDesign): string[] {
  const out = metaProblems(d);
  for (const k of Object.keys(d.sections ?? {})) if (!d.slots.sections?.[k]) out.push(`slots.sections.${k}: missing component`);
  for (const k of Object.keys(d.slots.sections ?? {})) if (!d.sections?.[k] && !BUILTIN.includes(k as SectionKind)) out.push(`slots.sections.${k}: not a built-in kind nor in meta.sections`);
  return out;
}
