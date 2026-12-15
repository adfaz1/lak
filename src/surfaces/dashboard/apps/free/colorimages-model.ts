// Images by colour (free app «colorimages»): rules only. For a product sold in several colours the merchant ticks which
// colours each of the product's existing images shows (one image can show several). When the shopper picks a colour on
// the product page the gallery keeps only that colour's images (plus images tied to no colour, if the merchant wants)
// and jumps to the first. No colour picked = every image. A colour with no image of its own shows them all, honestly
// marked. The product editor's «Shown when the colour is» choice is the starting point until the app assigns more.

export interface ColorImgSettings {
  /** product id → media id → colours it shows. An entry (even empty) overrides the editor's single colour. */
  map: Record<string, Record<string, string[]>>;
  /** Images tied to no colour also show next to the picked colour's images. */
  shared: boolean;
}
export const COLORIMG_DEFAULTS: ColorImgSettings = { map: {}, shared: true };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The colours an image shows: the app's assignment, else the editor's single colour, else none. */
export function imageColors(map: ColorImgSettings['map'], productId: string, m: { id: string; variant?: string }): string[] {
  const own = map[productId]?.[m.id];
  if (own) return own;
  return m.variant ? [m.variant] : [];
}

export interface GalleryImage { id: string; colors: string[] }
/**
 * Which images the gallery shows for a picked colour, in the merchant's order. `matched` is false when the colour has
 * no image of its own and every image is shown instead.
 */
export function filterGallery<T extends GalleryImage>(images: T[], color: string | undefined, shared: boolean): { list: T[]; matched: boolean } {
  if (!color) return { list: images, matched: true };
  const own = images.filter((i) => i.colors.some((c) => same(c, color)));
  if (!own.length) return { list: images, matched: false };
  return { list: images.filter((i) => i.colors.some((c) => same(c, color)) || (shared && !i.colors.length)), matched: true };
}

/** Colour words in Arabic and English (with common spellings), by the merchant's colour key in lower case. */
export const COLOR_WORDS: Record<string, string[]> = {
  black: ['black', 'blk', 'أسود', 'اسود', 'سوداء', 'سودا', 'سود'],
  white: ['white', 'wht', 'أبيض', 'ابيض', 'بيضاء', 'بيضا', 'بيض'],
  navy: ['navy', 'navy blue', 'كحلي', 'كحلية', 'نيلي'],
  blue: ['blue', 'أزرق', 'ازرق', 'زرقاء', 'زرقا'],
  red: ['red', 'أحمر', 'احمر', 'حمراء', 'حمرا'],
  green: ['green', 'أخضر', 'اخضر', 'خضراء', 'خضرا'],
  olive: ['olive', 'زيتي', 'زيتية'],
  beige: ['beige', 'بيج'],
  sand: ['sand', 'رملي', 'رملية'],
  brown: ['brown', 'بني', 'بنية'],
  tan: ['tan', 'بني فاتح', 'كراميل'],
  camel: ['camel', 'جملي'],
  grey: ['grey', 'gray', 'رمادي', 'رمادية', 'رصاصي'],
  gray: ['gray', 'grey', 'رمادي', 'رمادية', 'رصاصي'],
  gold: ['gold', 'golden', 'ذهبي', 'ذهبية'],
  silver: ['silver', 'فضي', 'فضية'],
  pink: ['pink', 'وردي', 'وردية', 'زهري'],
  rose: ['rose', 'dusty rose', 'وردي هادئ'],
  ivory: ['ivory', 'عاجي'],
  cream: ['cream', 'كريمي'],
  burgundy: ['burgundy', 'maroon', 'عنابي', 'خمري'],
  orange: ['orange', 'برتقالي'],
  yellow: ['yellow', 'أصفر', 'اصفر', 'صفراء'],
  purple: ['purple', 'violet', 'بنفسجي', 'موف'],
  amber: ['amber', 'كهرماني'],
};

/** Lower case, Arabic letter forms unified (أإآ→ا، ة→ه، ى→ي), diacritics and tatweel dropped. */
export function norm(s: string): string {
  return s.toLowerCase().normalize('NFKC')
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
}
const words = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** The words of `phrase` appear in order, as whole words, in `text`. A leading «ال» on a word in the text is ignored. */
function hasPhrase(textWords: string[], phrase: string): boolean {
  const p = words(phrase);
  if (!p.length) return false;
  const t = textWords.map((w) => (w.startsWith('ال') && w.length > 3 ? w.slice(2) : w));
  for (let i = 0; i + p.length <= textWords.length; i++) {
    if (p.every((w, j) => textWords[i + j] === w || t[i + j] === w)) return true;
  }
  return false;
}

/** Words that name a colour: its list above, plus the merchant's own spelling and its Arabic label. */
export function colorWords(color: string, arabic?: string): string[] {
  const k = color.trim().toLowerCase();
  return [...new Set([k, ...(COLOR_WORDS[k] ?? []), ...(arabic ? [arabic] : [])])];
}

/**
 * Colours of this product named in an image's text (file name, alt text, label). The merchant confirms each one.
 * `arabic` gives the Arabic label of a colour the list doesn't know.
 */
export function suggestColors(text: string, productColors: string[], arabic: (c: string) => string | undefined = () => undefined): string[] {
  const tw = words(text.replace(/[_\-.]+/g, ' '));
  return productColors.filter((c) => colorWords(c, arabic(c)).some((w) => hasPhrase(tw, w)));
}

export interface Suggestion { mediaId: string; colors: string[] }
/** For each image without a colour yet, the colours its text names (images with nothing found are left out). */
export function suggestAll(images: { id: string; text: string; colors: string[] }[], productColors: string[], arabic?: (c: string) => string | undefined): Suggestion[] {
  return images.flatMap((i) => {
    const found = suggestColors(i.text, productColors, arabic).filter((c) => !i.colors.some((x) => same(x, c)));
    return found.length ? [{ mediaId: i.id, colors: found }] : [];
  });
}

/** Tick or untick a colour on one image of a product (the result is the app's entry for the product). */
export function toggleColor(entry: Record<string, string[]>, mediaId: string, current: string[], color: string, on: boolean): Record<string, string[]> {
  const has = current.some((c) => same(c, color));
  const next = on ? (has ? current : [...current, color]) : current.filter((c) => !same(c, color));
  return { ...entry, [mediaId]: next };
}

/** Counts for the results card: images with a colour, images with none, colours with no image. */
export function coverage(images: GalleryImage[], productColors: string[]): { assigned: number; unassigned: number; bare: string[] } {
  const assigned = images.filter((i) => i.colors.length).length;
  return { assigned, unassigned: images.length - assigned, bare: productColors.filter((c) => !images.some((i) => i.colors.some((x) => same(x, c)))) };
}
