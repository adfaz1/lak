// Theme tokens → CSS for the storefront, and the colour checks every theme must pass. Pure functions.
// The base theme (no tokens beyond the accent) produces exactly storeCss(identity): today's look, unchanged.
import type { StoreFont, StoreIdentity } from '../../merchant/workspace';
import { STORE_PALETTE } from '../../dashboard/storefront/model';
import { BUTTON_RADIUS, FONT_STACK, SCALE_STEPS, brandScale, contrast, darkPalette, isHex, lightPalette, storeCss, type Palette } from '../theme';
import { FONTS, type FontId } from './fonts';
import type { Columns, Density, Shadow, SurfacePalette, ThemeMeta, ThemeTokens } from './contract';

/** The storefront scope every theme rule lives under (dialogs portalled to <body> included). */
export const SCOPE = 'body[data-sf] .lak';

/** The identity's typeface as a font id, so the base theme can load Noto Naskh for real. */
const IDENTITY_FONT: Record<StoreFont, FontId> = { plex: 'plex', system: 'system', naskh: 'noto-naskh' };

/** Fonts to load for a theme on this store (heading + body; the identity font when the theme has none). */
export function fontsFor(t: Pick<ThemeMeta, 'tokens'> | undefined, id: Pick<StoreIdentity, 'font'>): FontId[] {
  const f = t?.tokens.fonts;
  return f ? [...new Set([f.heading, f.body])] : [IDENTITY_FONT[id.font] ?? 'plex'];
}

/** Light and dark palettes of a theme for a given accent (the merchant's brand colour). */
export function palettesOf(tokens: Pick<ThemeTokens, 'light' | 'dark'> | undefined, accent: string): { light: Palette; dark: Palette } {
  return {
    light: { ...lightPalette(STORE_PALETTE, accent), ...(tokens?.light as Partial<SurfacePalette>) },
    dark: { ...darkPalette(STORE_PALETTE, accent), ...(tokens?.dark as Partial<SurfacePalette>) },
  };
}

const r1 = (n: number) => Math.round(n * 100) / 100;
/**
 * Readability checks for a theme with an accent (WCAG AA 4.5 for text, 3 for borders against the page are not
 * required). Empty = passes. Used by the theme tests, the dashboard and the QA script's expectations.
 */
export function contrastProblems(tokens: ThemeTokens, accent = tokens.accent): string[] {
  const out: string[] = [];
  const { light, dark } = palettesOf(tokens, accent);
  const s = brandScale(accent);
  for (const [mode, p] of [['light', light], ['dark', dark]] as const) {
    for (const bg of ['bg', 'surface', 'surface2'] as const) {
      const c = contrast(p.fg, p[bg]);
      if (c < 7) out.push(`${mode}: fg on ${bg} ${r1(c)} < 7`);
      const m = contrast(p.muted, p[bg]);
      if (m < 4.5) out.push(`${mode}: muted on ${bg} ${r1(m)} < 4.5`);
    }
  }
  if (contrast(s[600], '#ffffff') < 4.5) out.push(`accent: white on brand-600 ${r1(contrast(s[600], '#ffffff'))} < 4.5`);
  if (contrast(s[700], light.surface) < 4.5) out.push(`accent: brand-700 on light surface ${r1(contrast(s[700], light.surface))} < 4.5`);
  if (contrast(s[300], dark.surface) < 4.5) out.push(`accent: brand-300 on dark surface ${r1(contrast(s[300], dark.surface))} < 4.5`);
  return out;
}

const SHADOW: Record<Shadow, string> = {
  none: 'none',
  soft: '0 1px 2px rgb(0 0 0 / .04), 0 10px 28px -16px rgb(0 0 0 / .18)',
  lifted: '0 24px 48px -24px rgb(0 0 0 / .38)',
  crisp: '0 0 0 1px var(--border)',
};
const GAP: Record<Density, { x: number; y: number; pad: number }> = {
  compact: { x: 10, y: 22, pad: 10 }, comfortable: { x: 20, y: 36, pad: 14 }, airy: { x: 32, y: 52, pad: 20 },
};
const TRACK = { tight: '-0.02em', normal: '0', wide: '0.04em' } as const;

function vars(p: Palette): string {
  const s = brandScale(p.accent);
  return `${SCALE_STEPS.map((k) => `--color-brand-${k}:${s[k]}`).join(';')};--bg:${p.bg};--surface:${p.surface};--surface-2:${p.surface2};--border:${p.border};--fg:${p.fg};--muted:${p.muted};--subtle:${p.subtle}`;
}
const px = (n: number) => `${Math.round(n)}px`;

/** Grid column variables for a listing (`--c0` phones … `--c4` ≥1280px), each step inheriting the narrower one. */
export function columnVars(c: Columns): Record<string, number> {
  const c0 = c.base, c1 = c.sm ?? c0, c2 = c.md ?? c1, c3 = c.lg ?? c2, c4 = c.xl ?? c3;
  return { '--c0': c0, '--c1': c1, '--c2': c2, '--c3': c3, '--c4': c4 };
}

/** Rules the theme-aware product grid uses ([data-sf-grid] = grid | list | masonry). */
export const GRID_CSS = (S: string) => {
  const bp: [string, string][] = [['640px', '--c1'], ['768px', '--c2'], ['1024px', '--c3'], ['1280px', '--c4']];
  const cols = (v: string) => `grid-template-columns:repeat(var(${v}),minmax(0,1fr))`;
  return `${S} [data-sf-grid]{display:grid;column-gap:var(--sf-gap-x,12px);row-gap:var(--sf-gap-y,36px);${cols('--c0')}}`
    + `${S} [data-sf-grid=masonry]{display:block;column-gap:var(--sf-gap-x,12px);columns:var(--c0)}`
    + `${S} [data-sf-grid=masonry]>*{break-inside:avoid;margin-bottom:var(--sf-gap-y,36px)}`
    + bp.map(([w, v]) => `@media (min-width:${w}){${S} [data-sf-grid]{${cols(v)}}${S} [data-sf-grid=masonry]{columns:var(${v})}}`).join('');
};

/**
 * All CSS for the storefront wearing `theme` with the merchant's identity. Base (no theme or no tokens beyond the
 * accent) = storeCss(identity) + the grid rules, so today's store looks exactly as before.
 */
export function themeCss(identity: StoreIdentity, theme?: Pick<ThemeMeta, 'id' | 'tokens'> | null, extra?: (scope: string) => string): string {
  const base = storeCss(identity) + GRID_CSS(SCOPE);
  if (!theme || theme.id === 'base') return base + (extra?.(SCOPE) ?? '');
  const tk = theme.tokens;
  const accent = isHex(identity.accent) ? identity.accent : tk.accent;
  const { light, dark } = palettesOf(tk, accent);
  const body = tk.fonts ? FONTS[tk.fonts.body].stack : FONT_STACK[identity.font] ?? FONT_STACK.plex;
  const heading = tk.fonts ? FONTS[tk.fonts.heading].stack : body;
  const type = tk.type ?? {};
  const b = type.base ?? 16, ratio = type.ratio ?? 1.2;
  const gap = GAP[tk.density ?? 'comfortable'];
  const sec = tk.spacing?.section ?? 80;
  const rad = tk.radius ?? {};
  const btn = rad.button === 'pill' ? '9999px' : typeof rad.button === 'number' ? px(rad.button) : BUTTON_RADIUS[identity.button];
  const v = [
    `--font-sans:${body}`, `font-family:${body}`, `--sf-font-heading:${heading}`,
    `--sf-h1:${px(b * ratio ** 3.8)}`, `--sf-h1-sm:${px(b * ratio ** 3.8 * 0.82)}`, `--sf-h2:${px(b * ratio ** 2.4)}`, `--sf-h2-sm:${px(b * ratio ** 2.4 * 0.86)}`,
    `--sf-h3:${px(b * ratio)}`, `--sf-text:${px(b)}`,
    `--sf-gap-x:${px(gap.x * 0.6)}`, `--sf-gap-y:${px(gap.y * 0.75)}`, `--sf-pad:${px(gap.pad)}`,
    `--sf-section:${px(sec * 0.8)}`, `--sf-section-sm:${px(sec)}`,
    `--sf-shadow-card:${SHADOW[tk.shadow ?? 'none']}`,
    `--sf-radius-card:${px(rad.card ?? 16)}`, `--sf-radius-image:${px(rad.image ?? rad.card ?? 16)}`, `--sf-radius-btn:${btn ?? '12px'}`, `--sf-radius-input:${px(rad.input ?? 12)}`,
  ].join(';');
  const S = SCOPE;
  let css = `${S}{${vars(light)};${v}}${S}.dark{${vars(dark)}}`
    + `@media (min-width:640px){${S}{--sf-gap-x:${px(gap.x)};--sf-gap-y:${px(gap.y)}}}`
    + `${S} :is(h1,h2,h3){font-family:var(--sf-font-heading)${type.headingWeight ? `;font-weight:${type.headingWeight}` : ''}${type.headingTracking ? `;letter-spacing:${TRACK[type.headingTracking]}` : ''}${type.headingCase === 'upper' ? ';text-transform:uppercase' : ''}}`;
  if (btn) css += `${S} :is(a,button).select-none.inline-flex{border-radius:${btn}}`;
  if (rad.input !== undefined) css += `${S} :is(input:not([type=checkbox]):not([type=radio]),select,textarea){border-radius:${px(rad.input)}}`;
  if (rad.image !== undefined) css += `${S} [data-sf-photo]{border-radius:${px(rad.image)}}`;
  return css + GRID_CSS(S) + (extra?.(S) ?? '');
}
