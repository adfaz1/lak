// Arabic-capable typefaces a storefront theme may use. Each one is an npm `@fontsource/*` package bundled with LAK
// (no third-party font host at runtime). Only the fonts of the theme being shown are loaded: `loadFonts` imports
// their CSS on demand, so every font is its own small chunk and the browser downloads only the glyph subsets
// (arabic / latin) the page actually uses (unicode-range).
//
// To offer a new font: `npm view @fontsource/<name> version` must exist, then add one entry below. Themes refer to
// fonts by id only (contract.ts → ThemeTokens.fonts).

export type FontId =
  | 'plex' | 'system' | 'noto-naskh' | 'tajawal' | 'cairo' | 'almarai' | 'amiri' | 'readex' | 'el-messiri'
  | 'noto-kufi' | 'changa' | 'lalezar' | 'reem-kufi' | 'markazi' | 'rubik' | 'vazirmatn';

export type FontKind = 'sans' | 'serif' | 'display';
export interface FontDef {
  id: FontId;
  /** CSS family name as the @fontsource CSS declares it. */
  family: string;
  /** Full stack with Arabic-capable fallbacks. */
  stack: string;
  kind: FontKind;
  name: { ar: string; en: string };
  /** Weights bundled (each is one CSS file). Display faces often have one weight: use it for headings only. */
  weights: number[];
  /** Imports the CSS for the bundled weights. Absent = nothing to load (bundled globally or the device's font). */
  load?: () => Promise<unknown>;
}

const SANS = 'ui-sans-serif,system-ui,"Segoe UI",Tahoma,sans-serif';
const SERIF = '"Geeza Pro","Traditional Arabic","Times New Roman",serif';

export const FONTS: Record<FontId, FontDef> = {
  plex: { id: 'plex', family: 'IBM Plex Sans Arabic', stack: `"IBM Plex Sans Arabic",${SANS}`, kind: 'sans', name: { ar: 'بلكس العربي', en: 'IBM Plex Sans Arabic' }, weights: [400, 500, 600, 700] /* bundled in ds/lak.css */ },
  system: { id: 'system', family: 'system-ui', stack: 'system-ui,-apple-system,"Segoe UI",Tahoma,"Noto Sans Arabic",sans-serif', kind: 'sans', name: { ar: 'خط الجهاز', en: 'Device font' }, weights: [400, 700] },
  'noto-naskh': {
    id: 'noto-naskh', family: 'Noto Naskh Arabic', stack: `"Noto Naskh Arabic",${SERIF}`, kind: 'serif', name: { ar: 'نوتو نسخ', en: 'Noto Naskh Arabic' }, weights: [400, 500, 600, 700],
    load: () => Promise.all([import('@fontsource/noto-naskh-arabic/400.css'), import('@fontsource/noto-naskh-arabic/600.css'), import('@fontsource/noto-naskh-arabic/700.css')]),
  },
  tajawal: {
    id: 'tajawal', family: 'Tajawal', stack: `"Tajawal",${SANS}`, kind: 'sans', name: { ar: 'تجوّل', en: 'Tajawal' }, weights: [400, 500, 700],
    load: () => Promise.all([import('@fontsource/tajawal/400.css'), import('@fontsource/tajawal/500.css'), import('@fontsource/tajawal/700.css')]),
  },
  cairo: {
    id: 'cairo', family: 'Cairo', stack: `"Cairo",${SANS}`, kind: 'sans', name: { ar: 'القاهرة', en: 'Cairo' }, weights: [400, 600, 700],
    load: () => Promise.all([import('@fontsource/cairo/400.css'), import('@fontsource/cairo/600.css'), import('@fontsource/cairo/700.css')]),
  },
  almarai: {
    id: 'almarai', family: 'Almarai', stack: `"Almarai",${SANS}`, kind: 'sans', name: { ar: 'المراعي', en: 'Almarai' }, weights: [400, 700, 800],
    load: () => Promise.all([import('@fontsource/almarai/400.css'), import('@fontsource/almarai/700.css'), import('@fontsource/almarai/800.css')]),
  },
  amiri: {
    id: 'amiri', family: 'Amiri', stack: `"Amiri",${SERIF}`, kind: 'serif', name: { ar: 'أميري', en: 'Amiri' }, weights: [400, 700],
    load: () => Promise.all([import('@fontsource/amiri/400.css'), import('@fontsource/amiri/700.css')]),
  },
  readex: {
    id: 'readex', family: 'Readex Pro', stack: `"Readex Pro",${SANS}`, kind: 'sans', name: { ar: 'ريدكس برو', en: 'Readex Pro' }, weights: [400, 500, 600, 700],
    load: () => Promise.all([import('@fontsource/readex-pro/400.css'), import('@fontsource/readex-pro/500.css'), import('@fontsource/readex-pro/600.css'), import('@fontsource/readex-pro/700.css')]),
  },
  'el-messiri': {
    id: 'el-messiri', family: 'El Messiri', stack: `"El Messiri",${SANS}`, kind: 'display', name: { ar: 'المسيري', en: 'El Messiri' }, weights: [400, 600, 700],
    load: () => Promise.all([import('@fontsource/el-messiri/400.css'), import('@fontsource/el-messiri/600.css'), import('@fontsource/el-messiri/700.css')]),
  },
  'noto-kufi': {
    id: 'noto-kufi', family: 'Noto Kufi Arabic', stack: `"Noto Kufi Arabic",${SANS}`, kind: 'sans', name: { ar: 'نوتو كوفي', en: 'Noto Kufi Arabic' }, weights: [400, 500, 700],
    load: () => Promise.all([import('@fontsource/noto-kufi-arabic/400.css'), import('@fontsource/noto-kufi-arabic/500.css'), import('@fontsource/noto-kufi-arabic/700.css')]),
  },
  changa: {
    id: 'changa', family: 'Changa', stack: `"Changa",${SANS}`, kind: 'display', name: { ar: 'شانجا', en: 'Changa' }, weights: [400, 600, 700],
    load: () => Promise.all([import('@fontsource/changa/400.css'), import('@fontsource/changa/600.css'), import('@fontsource/changa/700.css')]),
  },
  lalezar: {
    id: 'lalezar', family: 'Lalezar', stack: `"Lalezar",${SANS}`, kind: 'display', name: { ar: 'لاله زار', en: 'Lalezar' }, weights: [400],
    load: () => import('@fontsource/lalezar/400.css'),
  },
  'reem-kufi': {
    id: 'reem-kufi', family: 'Reem Kufi', stack: `"Reem Kufi",${SANS}`, kind: 'display', name: { ar: 'ريم كوفي', en: 'Reem Kufi' }, weights: [400, 600, 700],
    load: () => Promise.all([import('@fontsource/reem-kufi/400.css'), import('@fontsource/reem-kufi/600.css'), import('@fontsource/reem-kufi/700.css')]),
  },
  markazi: {
    id: 'markazi', family: 'Markazi Text', stack: `"Markazi Text",${SERIF}`, kind: 'serif', name: { ar: 'مركزي', en: 'Markazi Text' }, weights: [400, 600, 700],
    load: () => Promise.all([import('@fontsource/markazi-text/400.css'), import('@fontsource/markazi-text/600.css'), import('@fontsource/markazi-text/700.css')]),
  },
  rubik: {
    id: 'rubik', family: 'Rubik', stack: `"Rubik",${SANS}`, kind: 'sans', name: { ar: 'روبيك', en: 'Rubik' }, weights: [400, 500, 700],
    load: () => Promise.all([import('@fontsource/rubik/400.css'), import('@fontsource/rubik/500.css'), import('@fontsource/rubik/700.css')]),
  },
  vazirmatn: {
    id: 'vazirmatn', family: 'Vazirmatn', stack: `"Vazirmatn",${SANS}`, kind: 'sans', name: { ar: 'وزير متن', en: 'Vazirmatn' }, weights: [400, 500, 700],
    load: () => Promise.all([import('@fontsource/vazirmatn/400.css'), import('@fontsource/vazirmatn/500.css'), import('@fontsource/vazirmatn/700.css')]),
  },
};

export const FONT_IDS = Object.keys(FONTS) as FontId[];
export const isFontId = (v: unknown): v is FontId => typeof v === 'string' && v in FONTS;

const loaded = new Map<FontId, Promise<unknown>>();
/** Load the CSS of the given fonts once each. Never throws: a font that fails to load falls back to its stack. */
export function loadFonts(ids: (FontId | undefined)[]): Promise<void> {
  const jobs = [...new Set(ids.filter(isFontId))].map((id) => {
    const def = FONTS[id];
    if (!def.load) return Promise.resolve();
    if (!loaded.has(id)) loaded.set(id, def.load().catch(() => undefined));
    return loaded.get(id)!;
  });
  return Promise.all(jobs).then(() => undefined);
}
