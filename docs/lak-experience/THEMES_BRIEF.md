# Storefront themes: authoring brief

Read this before you add a theme. You work in **your own folder only**:
`src/surfaces/storefront/themes/<id>/`. Do not edit shared files (contract, kit, registry, storefront pages,
dashboard). If you need something the contract does not offer, write it down in your report instead.

Reference themes:
- `base`: today's look, no slots.
- `souq`: header, card and a re-drawn built-in section.
- `majalla`: header, footer, hero, card and its own section kind.
- `asas`: header and card only.

## 1. Folder layout

```
themes/<id>/
  meta.ts     data only, loaded eagerly for the theme store: export default defineMeta({...})
  index.tsx   components, loaded lazily (its own chunk): export default defineTheme(meta, { ...slots })
```

- `id` = folder name: lowercase letters, digits and dashes.
- The registry finds both files by glob. No registration step is needed.
- `meta.ts` must import only `../contract`, so it stays tiny.
- `index.tsx` may import:
  - `../contract` (types and helpers);
  - `./meta` and other files in your own folder;
  - `lucide-react` icons;
  - `react`.
- Nothing else: get every store capability from the `kit` prop.

## 2. The contract (`themes/contract.ts`)

### ThemeMeta (meta.ts)

| field | notes |
|---|---|
| `name`, `tagline` | `{ar, en}`, both required |
| `sectors` | one or more of `SECTORS` (fashion, beauty, food, electronics, home, kids, gifts, jewelry, books, digital, services, single-product, campaign, sports, health, general) |
| `features` | 3 to 8 `{ar, en}` lines. Each must be **visibly true** in your theme. Reviewers check every line. |
| `tokens.accent` | `#rrggbb`. It is written to the draft on "try". **The merchant can change it later**, so never hard-code your accent in components: use `brand-*` classes. |
| `tokens.light` / `tokens.dark` | Optional `SurfacePalette`: bg, surface, surface2, border, fg, muted, subtle. Missing keys fall back to base. |
| `tokens.radius` | button (px or `'pill'`), card, image, input |
| `tokens.shadow` | `none`, `soft`, `lifted` or `crisp` |
| `tokens.fonts` | `{heading, body}` from the font list (section 5). Missing = the merchant's identity font. |
| `tokens.type` | base 14–17, ratio, headingWeight, headingTracking, headingCase |
| `tokens.density` | compact, comfortable or airy |
| `tokens.spacing.section` | px between homepage sections |
| `listing` | `layout`: grid, list or masonry. `columns {base, sm, md, lg, xl}` (1–6). `filters`: sidebar-start, sidebar-end, top or drawer. |
| `product` | `gallery`: start, end or stacked. `sticky`: gallery, info or none. `galleryWidth`: narrow, balanced or wide. `order`: every one of `PRODUCT_PARTS` once. `after`: every one of `AFTER_PARTS` once. |
| `homeOrder` | Built-in kinds and `theme:<kind>`. Applied to the draft on "try". Kinds you do not list keep their order after the ones you list. |
| `sections` | Your own section kinds (section 4) |
| `identity` | `{font, button, header}` hints written to the draft so the identity editor agrees with the theme |

### ThemeSlots (index.tsx)

Every slot is optional. A missing slot renders today's base component.

| slot | props | must |
|---|---|---|
| `Header` | `{kit, parts, layout, route}` | Render `parts.bag`, `parts.menuButton` (on phones) and `parts.drawer`. Use `parts.nav` for the menu and `parts.search` or `parts.searchLink` for search. |
| `Footer` | `{kit, parts}` | Render `parts.legal` unchanged. Render shop, care (plus `parts.careExtras(cls)`) and policies, and `parts.follow` or `parts.social`. |
| `Hero` / `sections.hero` | `SectionProps` | Exactly one `<h1 id={headingId}>` with `title`. |
| `ProductCard` | `{kit, product, layout, index, eager}` | Use a `relative` root. Render `kit.ui.CardApps`, `ui.Badge` and `ui.Price`. Link to `kit.href.product(id)`. Handle `layout === 'list'` and `'masonry'`. |
| `ProductGrid` | `{kit, products, listing, Card, context}` | Rarely needed. The default grid already honours `listing`. |
| `ProductPage` | `{kit, product, layout, crumbs, gallery, parts, after, sticky}` | Render **every** part, after-part and `sticky`. Usually `meta.product` is enough. |
| `sections[kind]` | `SectionProps` = `{kit, section, title, headingId, products, categories, home, Base}` | Built-in kinds you re-draw, or your own kinds. `<Base/>` is the base rendering, for wrapping or fallback. |
| `css(scope)` | returns a string | Every rule must start with `scope`. Never style `html`/`body`. |

Section headings: use `<h2 id={headingId}>{title}</h2>`. The `title` is already translated. The merchant's text is shown as written.

`home` (HomeData) provides:
- `featured(n)` and `sale(n)`;
- `productsFor(section.source)`;
- `image(section.image)` → `{src?, product?}`;
- `offer`, `reviews` (real ones only), `about` and `storeName`.

## 3. ThemeKit: the only door to the store

| member | use |
|---|---|
| `lang`, `dir`, `t` (storefront strings), `l({ar,en})`, `tx(ar,en)` | All text. Prefer `t.*` over your own words. |
| `money(halalas)` | Prices in running text |
| `href.home/all/category/product/search/cart/checkout/account/wishlist/track/page/resolve` | Every link. These keep dashboard preview params. Never build `#/store...` by hand. |
| `bagCount`, `canOrder` | When `canOrder` is false, hide or disable buying. |
| `addToBag(p, qty?)` | Returns `added`, `choose`, `sold-out`, `closed` or `max`. Shows its own toast. On `choose`, link to the product. |
| `quickAdd(p)` | True when a card may add directly (one variant, not a booking) |
| `isWished`, `toggleWish`, `soldOut`, `onSale`, `discountPct`, `fromPrice`, `hasRange`, `colors`, `hasPhoto`, `rating` | Product facts. `rating` is null without real reviews. |
| `ui.Price`, `ui.Photo`, `ui.Badge`, `ui.WishButton`, `ui.CardApps`, `ui.Stars`, `ui.Swatch` | Ready pieces. These already handle the free apps: currency, badges, swatches, compare, watermark, image fallback. |
| `ui.cn`, `ui.wrap` | Class join and the page width/gutter (16px on phones) |
| `tryOn.kinds`, `tryOn.available(p)`, `tryOn.label(p)`, `tryOn.open(p, variantId?)`, `tryOn.Button` | Virtual try-on (free app «التجربة الافتراضية»). See below. |

**Free apps must keep working under your theme.** Free apps live in `dashboard/apps/free/*-store.tsx`, and that includes the gallery app and the overlays.
- Keep the parts and `ui.*` pieces in place and they will.
- Overlays (chat, popups, cookie bar) are mounted outside your slots, so do not cover the bottom 72px with fixed elements of your own.

### Virtual try-on (`kit.tryOn`)

The free app «التجربة الافتراضية» / "Virtual try-on" lets a shopper see make-up, colour lenses and glasses on their own face with the camera or a photo, entirely on their device.

- `tryOn.available(p)` returns the product's kind (`'lips' | 'eyeshadow' | 'eyeliner' | 'blush' | 'brows' | 'foundation' | 'lenses' | 'glasses' | 'sunglasses'`) or `null`. It is `null` when the app is off, paused, or the product isn't set up, so you can branch on it freely.
- `tryOn.kinds` lists every kind. `tryOn.label(p)` gives the gendered Arabic/English call to action («جرّبيه على وجهك» for make-up, «جرّبها على وجهك» for eyewear).
- `<tryOn.Button p={p} variantId={variant?.id} look="solid|soft|outline|icon" label? className? />` renders nothing when unavailable. It opens the shared panel with that variant's shade selected. Use `look="icon"` on cards (it stops the card link click).
- `tryOn.open(p, variantId?)` opens the panel from your own control.
- The panel, camera consent, engine and privacy rules are shared. Do not build your own camera UI. The panel is a portal inside `.lak`, so your `body[data-sf] .lak` CSS variables apply to it.
- Already wired: the base product page shows the button under the gallery, and `ui.CardApps` shows the card icon (merchant toggle «زر التجربة على بطاقات المنتجات»). If you keep `ui.CardApps` you get the card icon for free; on your product page place `tryOn.Button` near the gallery or the shade picker.
- Demo data: install the app from Dashboard → Apps → Free. Products p24–p32 (two lipsticks, eyeshadow, blush, lenses, three glasses, one pair of sunglasses) are set up by default. The colours come from each variant's swatch hex.
- Glasses without a merchant PNG are drawn from measurements and show the «تقريب للشكل» badge. Keep that honest.

## 4. Your own homepage sections

```ts
// meta.ts
sections: { lookbook: { name, description, fields: ['body', 'image', 'link'],
  defaults: { heading: {ar, en}, body?: {ar, en}, image?: 'p:<productId>', link?: '/c/all' } } },
homeOrder: ['hero', 'theme:lookbook', 'featured', ...],
// index.tsx
defineTheme(meta, { sections: { lookbook: Lookbook } })
```

- On "try", missing theme sections are added to the draft once. They get `kind: 'theme'` and `themeKind: '<id>:<kind>'` with the Arabic defaults.
- The merchant edits the heading and your `fields` in Homepage → sections. The fields are body, link, image, source, start and end.
- A theme section **shows only under its own theme**. Under any other theme it stays dormant in the draft.
- Default text must never contain invented facts, numbers or claims. If the merchant left it empty, fall back to `home.about`, or render nothing.

## 5. Fonts

Allowed `FontId`s (from `themes/fonts.ts`, all Arabic-capable, self-hosted via @fontsource):
- sans and other body-safe faces: `plex`, `system`, `noto-naskh`, `tajawal`, `cairo`, `almarai`, `amiri`, `readex`, `el-messiri`, `noto-kufi`, `changa`, `reem-kufi`, `markazi`, `rubik`, `vazirmatn`;
- headings only: `lalezar` (display, a single weight).

Only the active theme's heading and body fonts are loaded, by dynamic import. Use at most 2 families. To request another font, put it in your report.

Heading sizes: use the variables `--sf-h1`, `--sf-h1-sm`, `--sf-h2`, `--sf-h2-sm`, `--sf-h3` and `--sf-text`, and the font variable `--sf-font-heading`.

Other theme variables:
- `--sf-radius-card`, `--sf-radius-image`, `--sf-radius-btn`, `--sf-radius-input`;
- `--sf-shadow-card`;
- `--sf-gap-x`, `--sf-gap-y`, `--sf-pad`;
- `--sf-section`.

## 6. Budgets and rules

- **Performance.**
  - ≤ 60 KB gzipped JS per theme chunk (`index.tsx` and your files).
  - No new npm packages.
  - No images or fonts shipped inside the theme.
  - Above-the-fold images: `eager` on the first 2 to 4 cards only.
- **Accessibility.**
  - Body text contrast ≥ 4.5:1 in light and dark. `contrastProblems(tokens)` runs in the unit tests: fg ≥ 7, muted ≥ 4.5, white on brand-600 and brand-700/300 links ≥ 4.5.
  - Visible focus on every control.
  - Exactly one h1 per page.
  - Icon buttons need labels.
  - Touch targets ≥ 40px.
- **RTL/LTR.**
  - Use logical classes (`ms-`, `pe-`, `start-`, `text-start`).
  - Directional icons flip with `rtl:rotate-180` / `ltr:rotate-180`.
  - Test both languages.
- **Reduced motion.** Wrap animation in `motion-safe:` or `@media (prefers-reduced-motion: no-preference)`.
- **Mandatory states.** Each must look deliberate, with no broken layout:
  - empty category and search with no results;
  - sold out (card and product page);
  - very long product and store names (2 lines plus ellipsis, no overflow);
  - product without a photo (`ui.Photo` draws the fallback);
  - a store with 1 product;
  - sale and range prices;
  - store closed (`canOrder` false);
  - dark mode;
  - phone width 390 with no horizontal scroll.

## 7. Originality and honesty

- Ideas common to Salla, Zid or Shopify themes are fine. **Do not copy their theme names, layouts piece-by-piece, wording, icons or assets.**
- Product images come only from store data (`ui.Photo`, `home.image`). No stock photos, no illustrations of products.
- No invented reviews, ratings, sold counts, stock counts, countdowns, visitor numbers, "best seller" claims, certifications or delivery promises. Show such things only when the kit gives real data.
- Theme name, tagline and features describe what the theme really does. The theme store shows every theme as free: no prices.

## 8. QA and definition of done

Dev server (one is enough for everyone): `npx vite --port 5210 --strictPort`. Then run:

```
node /tmp/claude-0/-home-user/7536aa9b-f02c-5949-a16d-47d1ee073bf7/scratchpad/themes/qa.cjs <id> 5210 [--only=ar|en]
```

What the QA script does:
- **Setup.** It publishes your theme in a fresh browser session (that session only).
- **Runs.** It runs 1440px Arabic light and 390px English dark.
- **Pages.** It visits home, all products, a category, an empty search, a product with variants, a sold-out product, the bag, checkout up to payment, the account page and a content page.
- **Checks.** It verifies:
  - the theme is active;
  - no horizontal scroll;
  - an h1 is present;
  - body and h1 contrast ≥ 4.5;
  - images load;
  - add-to-bag raises the bag count (`[data-sf-add]` and `[data-sf-bag]` must stay);
  - the bag has lines;
  - no console errors.
- **Output.** Screenshots and `report.json` go to `.../scratchpad/themes/<id>/`. The exit code is non-zero on failure. Low-contrast samples are printed as warnings; review them.

Done means all of the following:
1. `npx tsc --noEmit` is clean.
2. `npx vitest run src/surfaces/storefront/themes` is green. The tests validate every meta, its contrast, and that `index.tsx` loads and matches its meta, including section components.
3. `qa.cjs <id>` PASSED, and you have **looked at** every screenshot in both runs.
4. You checked the mandatory states in section 6 by hand: long names, no photo, sold out, closed store, 1 product.
5. The theme chunk is ≤ 60 KB gz (`npx vite build`, see the `<id>-*.js` chunk).
6. Dashboard → Online store → Theme store shows your card. Preview works on phone, tablet and desktop, light and dark. «جرّب على متجري» applies it to the draft.
7. No files outside your folder are changed.
