// Dashboard previews of the storefront run the real store in an iframe (true phone/tablet/desktop widths, the
// merchant's own products). The iframe URL carries `pv=<key>`: a key kept in this tab's sessionStorage only, so a
// preview link copied elsewhere shows the normal published store. Preview pages never write shopper data
// (recently viewed, heatmap, overlays) and are marked as previews.
import type { Section, ThemeState } from '../../merchant/workspace';
import { draftIdentity } from '../../dashboard/storefront/identity';
import { applyTheme } from './apply';
import type { ThemeMeta } from './contract';

const KEY = 'lak.sf.previewKey';
let memo: string | null = null;
/** This tab's preview key (created on first use). */
export function previewKey(): string {
  if (memo) return memo;
  try {
    memo = sessionStorage.getItem(KEY);
    if (!memo) { memo = Math.random().toString(36).slice(2, 10); sessionStorage.setItem(KEY, memo); }
  } catch { memo = 'nostore'; }
  return memo;
}

export type PreviewPage = 'home' | 'listing' | 'product' | 'cart';
export interface PreviewRequest { theme?: string; source: 'draft' | 'theme'; dark: boolean; page: PreviewPage; productId?: string; categoryId?: string }

/** The iframe address for a preview: the store page plus the preview parameters. */
export function previewHref(r: PreviewRequest): string {
  const path = r.page === 'listing' ? `/c/${r.categoryId ?? 'all'}` : r.page === 'product' ? `/p/${r.productId ?? 'p1'}` : r.page === 'cart' ? '/cart' : '';
  const q = new URLSearchParams({ pv: previewKey(), pvs: r.source, pvd: r.dark ? '1' : '0' });
  if (r.theme) q.set('pvt', r.theme);
  return `#/store${path}?${q.toString()}`;
}

/** The preview this storefront page was opened as, or null for shoppers. */
export function readPreview(query: URLSearchParams): { source: 'draft' | 'theme'; theme?: string; dark: boolean } | null {
  const pv = query.get('pv');
  if (!pv || pv !== previewKey()) return null;
  return { source: query.get('pvs') === 'theme' ? 'theme' : 'draft', theme: query.get('pvt') ?? undefined, dark: query.get('pvd') === '1' };
}

/**
 * The theme state a preview renders as if it were live: the merchant's draft (sections + identity), with the
 * requested theme tried on it when there is one. Nothing is stored.
 */
export function previewState(t: ThemeState, meta: ThemeMeta | undefined): ThemeState {
  const base: ThemeState = meta ? applyTheme(t, meta) : t;
  const sections: Section[] = base.draft;
  return { ...base, published: { ...base.published, sections, identity: draftIdentity(base) } };
}
