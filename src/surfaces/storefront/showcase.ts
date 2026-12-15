// Homepage product rows (best sellers, offers, product grids) never show a product without a photo: a grey tile
// in the first screen reads as a broken store. Pure rule, no React. Products without a photo stay in the catalogue,
// listings and search; they only leave the showcase rows. A row with fewer than SHOWCASE_MIN photographed products
// is hidden rather than shown half-empty.

export const SHOWCASE_MIN = 2;

export function showcase<T extends { id: string }>(list: T[], n: number, hasPhoto: (id: string) => boolean): { shown: T[]; withoutPhoto: T[]; skipped: T[] } {
  const withPhoto = list.filter((p) => hasPhoto(p.id));
  const withoutPhoto = list.filter((p) => !hasPhoto(p.id));
  const shown = withPhoto.slice(0, n);
  /** Products left out for having no photo that would otherwise have been in the row (positions up to the last shown). */
  const last = shown.length < n ? list.length : list.indexOf(shown[shown.length - 1]);
  const skipped = withoutPhoto.filter((p) => list.indexOf(p) < last);
  return { shown: shown.length >= SHOWCASE_MIN ? shown : [], withoutPhoto, skipped };
}
