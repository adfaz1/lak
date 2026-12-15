// Product imagery: one mapping from SKU to the licensed photo that shows exactly that product.
// Credits: public/products/credits.json (rendered at /products/credits.html).

const SKU_TO_PRODUCT: [prefix: string, id: string][] = [
  ['ABY', 'p1'], ['SHL', 'p2'], ['OUD', 'p3'], ['BAG', 'p4'], ['WLT', 'p5'], ['COF', 'p6'],
  ['THB', 'p7'], ['MAT', 'p8'], ['INC', 'p9'], ['GFT', 'p10'], ['DAT', 'p11'], ['SCF', 'p12'],
  // Beauty and eyewear (merchant/catalog.ts → beautyFixtures).
  ['LIP-VLV', 'p24'], ['LIP-GLS', 'p25'], ['EYE-SHD', 'p26'], ['BLS-PWD', 'p27'], ['LNS-MON', 'p28'],
  ['OPT-REC', 'p29'], ['OPT-RND', 'p30'], ['OPT-CAT', 'p31'], ['SUN-AVI', 'p32'],
];
/** p7 (thobe) and p31 (cat-eye optical frame) have no suitable licensed photo; p10 is a digital gift card. They render a
 *  neutral placeholder. */
const HAS_PHOTO = new Set(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p8', 'p9', 'p11', 'p12', 'p24', 'p25', 'p26', 'p27', 'p28', 'p29', 'p30', 'p32']);

export const productIdForSku = (sku: string): string | undefined => SKU_TO_PRODUCT.find(([p]) => sku.startsWith(p))?.[1];

export function productPhoto(id: string | undefined, size: 'thumb' | 'large' = 'thumb'): string | undefined {
  return id && HAS_PHOTO.has(id) ? `/products/${size === 'thumb' ? 'thumb/' : ''}${id}.jpg` : undefined;
}
export const skuPhoto = (sku: string, size: 'thumb' | 'large' = 'thumb') => productPhoto(productIdForSku(sku), size);
