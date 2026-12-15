// Which wishlist the store shows right now (free app «wishlist»): the guest's own list while the app is on and nobody is
// signed in, otherwise the account wishlist exactly as before the app.
import { accountStore } from '../../../storefront/state';
import { freeAppsStore, isOn } from './registry';
import { guestWishStore } from './wishlist-state';
import { guestMode } from './wishlist-model';
import { link } from '../../../../core/router';

export function useWishIds(): string[] {
  const acc = accountStore.use();
  const guest = guestWishStore.use();
  const apps = freeAppsStore.use();
  return guestMode(isOn(apps, 'wishlist'), acc.signedIn) ? guest : acc.wishlist;
}

/** Where the header's heart goes: «My wishlist» page with the app on, the account's wishlist tab otherwise. */
export function useWishHref(): string {
  const on = isOn(freeAppsStore.use(), 'wishlist');
  return on ? link('/store/wishlist') : link('/store/account', { tab: 'wishlist' });
}
