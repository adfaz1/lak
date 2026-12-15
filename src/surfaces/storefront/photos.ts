/* Product photos come from the merchant's licensed set (dashboard/model/media.ts), by merchant product id; products
   without a licensed photo show a neutral placeholder. A photo shows one colour, so when the shopper picks another
   colour the page says which colour the photo shows. */
import { productPhoto } from '../dashboard/model/media';
import { watermarkedPhoto } from '../dashboard/apps/free/watermark-store';

/** The colour each licensed photo actually shows, for products sold in several colours. */
const SHOWN: Record<string, string> = {
  p1: 'Black',
  // Beauty and eyewear (merchant/catalog.ts → beautyFixtures): the shade each photo actually shows, when it is not the
  // product's first shade. Shades that are not on sale are named as what the photo shows.
  p24: 'Coral', p25: 'Fuchsia', p26: 'Taupe', p27: 'Coral', p28: 'Green',
};

export function photoFor(productId: string, color?: string, size: 'thumb' | 'large' = 'large'): { src: string; shownColor?: string } | undefined {
  // The free «watermark» app's processed copy while it is on; otherwise the original file.
  const src = productPhoto(productId, size) && (watermarkedPhoto(productId, size) ?? productPhoto(productId, size));
  if (!src) return undefined;
  const shown = SHOWN[productId];
  return { src, shownColor: color && shown && color.toLowerCase() !== shown.toLowerCase() ? shown : undefined };
}

export const hasPhoto = (productId: string) => !!productPhoto(productId);
