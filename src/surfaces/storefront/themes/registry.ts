// Theme registry. Folders register themselves: every `./<id>/meta.ts` is collected eagerly (small data: names,
// sectors, tokens, layouts) and every `./<id>/index.ts(x)` lazily (the React slots), one chunk per theme.
// Adding a theme = adding a folder. Unknown or missing ids fall back to "base", today's look.
import { useEffect, useState } from 'react';
import type { StoreIdentity } from '../../merchant/workspace';
import { defineTheme, designProblems, metaProblems, type ThemeDesign, type ThemeMeta } from './contract';
import { loadFonts } from './fonts';
import { fontsFor } from './tokens';

export const BASE_ID = 'base';

const metaModules = import.meta.glob<{ default: ThemeMeta }>('./*/meta.ts', { eager: true });
const designLoaders = import.meta.glob<{ default: ThemeDesign }>('./*/index.ts{,x}', { eager: false });

const folderOf = (path: string) => path.split('/')[1];

/** Every theme's meta by id (folder name), in a stable order: base first, then by English name. */
const METAS: ThemeMeta[] = Object.entries(metaModules)
  .map(([path, m]) => ({ path, meta: m.default }))
  .filter(({ path, meta }) => {
    const bad = metaProblems(meta, folderOf(path));
    if (bad.length && import.meta.env?.DEV) console.warn(`[themes] ${path} skipped:`, bad);
    return bad.length === 0 && Object.keys(designLoaders).some((p) => folderOf(p) === meta.id);
  })
  .map(({ meta }) => meta)
  .sort((a, b) => (a.id === BASE_ID ? -1 : b.id === BASE_ID ? 1 : a.name.en.localeCompare(b.name.en)));

export const themeMetas = (): ThemeMeta[] => METAS;
export const metaById = (id: string | undefined | null): ThemeMeta | undefined => METAS.find((m) => m.id === id);
/** The theme id a store wears: absent, unknown or removed ids are "base" (migration for sessions saved earlier). */
export const themeIdOf = (identity: Pick<StoreIdentity, 'theme'> | undefined | null): string => (identity?.theme && metaById(identity.theme) ? identity.theme : BASE_ID);

const BASE_META = metaById(BASE_ID)!;
/** The base design is always available synchronously: no slots, today's components. */
export const BASE_DESIGN: ThemeDesign = defineTheme(BASE_META, {});

const cache = new Map<string, ThemeDesign>([[BASE_ID, BASE_DESIGN]]);
const pending = new Map<string, Promise<ThemeDesign>>();

/** Load a theme's components (and its fonts when `withFonts`). Never rejects: a broken theme resolves to base. */
export function loadTheme(id: string, identity?: Pick<StoreIdentity, 'font'>): Promise<ThemeDesign> {
  const meta = metaById(id);
  if (!meta) return Promise.resolve(BASE_DESIGN);
  const fonts = identity ? loadFonts(fontsFor(meta, identity)) : Promise.resolve();
  const hit = cache.get(id);
  if (hit) return fonts.then(() => hit, () => hit);
  if (!pending.has(id)) {
    const loader = Object.entries(designLoaders).find(([p]) => folderOf(p) === id)?.[1];
    pending.set(id, (loader ? loader() : Promise.reject(new Error('no index')))
      .then((m) => {
        const d = m.default;
        const bad = designProblems(d);
        if (bad.length) throw new Error(bad.join('; '));
        cache.set(id, d);
        return d;
      })
      .catch((e) => { if (import.meta.env?.DEV) console.warn(`[themes] ${id} failed, showing base:`, e); return BASE_DESIGN; }));
  }
  return Promise.all([pending.get(id)!, fonts]).then(([d]) => d);
}
/** A loaded design right now, or undefined while it loads. */
export const loadedTheme = (id: string): ThemeDesign | undefined => cache.get(metaById(id) ? id : BASE_ID);

/**
 * The design to render for a theme id. Returns null only while a non-base theme loads the first time, so the caller
 * can show a skeleton instead of flashing the base look. Fonts load alongside and swap in (font-display: swap).
 */
export function useThemeDesign(id: string, identity: Pick<StoreIdentity, 'font'>): ThemeDesign | null {
  const key = metaById(id) ? id : BASE_ID;
  const [, force] = useState(0);
  useEffect(() => {
    let live = true;
    void loadFonts(fontsFor(metaById(key), identity));
    if (!cache.has(key)) loadTheme(key).then(() => { if (live) force((n) => n + 1); });
    return () => { live = false; };
  }, [key, identity.font]); // eslint-disable-line react-hooks/exhaustive-deps
  return cache.get(key) ?? null;
}

/** A theme's name for the merchant ("base" when absent). */
export const themeName = (id: string | null | undefined, lang: 'ar' | 'en'): string => (metaById(id ?? BASE_ID) ?? BASE_META).name[lang];
