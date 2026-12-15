// Smart search in the online store (free app «smartsearch», only when installed and on). With the app off every hook
// here returns the store's own search unchanged: `useSmartQuery` hands back the full catalogue and the raw term, the
// suggestion hook adds no props and no box, and the note renders nothing.
// On: results ranked by smartsearch-model over the live catalogue (+ the merchant's tags, barcodes and brands),
// suggestions while typing (products + categories, arrow keys / Enter / Escape), «did you mean» and a «closest
// results» note. Searches go to the shared search log the reports read; product opens from search are recorded here.
import { useEffect, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { navigate } from '../../../../core/router';
import { createStore } from '../../../../core/store';
import { cn } from '../../../../ds/ui';
import { productsStore, searchLogStore } from '../../../merchant/stores';
import { addSearch, normTerm } from '../../../merchant/demand';
import { colorInfo, inStock, fromPrice, type Product, type Sort } from '../../../storefront/domain';
import { useCatalog, useCategories } from '../../../storefront/data';
import { Price, ProductPhoto, to, useS } from '../../../storefront/kit';
import { riyadhDate } from '../../../storefront/bridge';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import {
  SMARTSEARCH_DEFAULTS, buildDoc, didYouMean, search, suggestCategories, vocabulary,
  type Doc, type SearchClick, type SmartSearchSettings,
} from './smartsearch-model';

/** Product opens from search results or suggestions in this session (no shopper details). */
export const searchClicksStore = createStore.key('dashboard.freeApps.smartsearch.clicks')<SearchClick[]>(() => []);

export function useSmartSettings(): SmartSearchSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'smartsearch') ? settingsOf(apps, 'smartsearch', SMARTSEARCH_DEFAULTS) : null;
}

/** Search documents for the store's products: names, category, the merchant's tags/barcode/brand, option values, SKUs. */
export function docsFor(products: Product[], merchant: { id: string; tags?: string[]; barcode?: string }[]): Doc[] {
  const byId = new Map(merchant.map((m) => [m.id, m]));
  return products.map((p) => {
    const m = byId.get(p.id);
    return buildDoc({
      id: p.id, name: p.name, cat: p.catName, catId: p.cat, rank: p.rank, inStock: inStock(p), blurb: p.blurb,
      tags: m?.tags ?? [],
      skus: [...new Set([...p.variants.map((v) => v.sku ?? ''), m?.barcode ?? ''].filter(Boolean))],
      brand: p.x?.brand ? `${p.x.brand.name.ar} ${p.x.brand.name.en}` : undefined,
      values: [...p.colors.flatMap((c) => [colorInfo(c).name.ar, colorInfo(c).name.en]), ...p.sizes],
    });
  });
}

function useDocs(products: Product[], on: boolean): Doc[] {
  const merchant = productsStore.use();
  return useMemo(() => (on ? docsFor(products, merchant) : []), [on, products, merchant]);
}

export interface SmartQuery {
  /** Products to filter (all when off). */
  pool: Product[];
  /** Term for the built-in filter (undefined when the app already matched). */
  q?: string;
  /** Keeps the app's ranking for the «featured» sort. */
  order: (list: Product[], sort: Sort) => Product[];
  partial: boolean;
}
const same = (l: Product[]) => l;

/** What the search page lists. Off → exactly the store's own search. */
export function useSmartQuery(products: Product[], q: string | undefined): SmartQuery {
  const s = useSmartSettings();
  const docs = useDocs(products, !!s);
  return useMemo(() => {
    if (!s || !q || !q.trim()) return { pool: products, q, order: same, partial: false };
    const r = search(docs, q, s);
    const pos = new Map(r.hits.map((h, i) => [h.id, i]));
    return {
      pool: products.filter((p) => pos.has(p.id)),
      q: undefined,
      partial: r.partial,
      order: (list, sort) => (sort === 'featured' ? [...list].sort((a, b) => pos.get(a.id)! - pos.get(b.id)!) : list),
    };
  }, [s, q, docs, products]);
}

/** The latest search event of this session for a term, recording it first when the shopper acted before it settled. */
function searchIdFor(raw: string, results: number, lang: 'ar' | 'en'): string | undefined {
  const term = normTerm(raw);
  if (!term) return undefined;
  const find = () => [...searchLogStore.get()].reverse().find((e) => !e.seed && e.term === term)?.id;
  if (!find()) searchLogStore.set((l) => addSearch(l, raw, results, riyadhDate(Date.now()), lang));
  return find();
}

export function recordSearchClick(raw: string, productId: string, via: SearchClick['via'], results: number, lang: 'ar' | 'en') {
  const searchId = searchIdFor(raw, results, lang);
  searchClicksStore.set((l) => [...l, { id: `SC-${l.length + 1}`, searchId, term: normTerm(raw), productId, via, at: Date.now() }].slice(-1000));
}

interface Item { key: string; kind: 'product' | 'cat' | 'all'; href: string; p?: Product; label: string; sub?: string }

/**
 * Suggestions while typing for a search input. Spread `inputProps` on the input and render `box` inside its
 * positioned form. Off (or the merchant turned suggestions off) → no props, no box.
 */
export function useSmartSuggest(value: string, opts: { className?: string } = {}) {
  const s = useSmartSettings();
  const { l, lang } = useS();
  const products = useCatalog();
  const cats = useCategories();
  const docs = useDocs(products, !!s?.suggest);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const id = useId();
  const term = value.trim().slice(0, 120);
  const result = useMemo(() => (s?.suggest && term ? search(docs, term, s) : null), [s, docs, term]);
  const items: Item[] = useMemo(() => {
    if (!s?.suggest || !term || !result) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    const ps = result.hits.slice(0, 5).map((h) => byId.get(h.id)!).filter(Boolean);
    const cs = suggestCategories(cats, term, s).map((cid) => cats.find((c) => c.id === cid)!);
    return [
      ...cs.map((c): Item => ({ key: `c-${c.id}`, kind: 'cat', href: to(`/c/${c.id}`), label: l(c.name), sub: lang === 'ar' ? `${c.count} منتج` : `${c.count} products` })),
      ...ps.map((p): Item => ({ key: `p-${p.id}`, kind: 'product', href: to(`/p/${p.id}`), p, label: l(p.name), sub: l(p.catName) })),
      { key: 'all', kind: 'all', href: to('/search', { q: term }), label: lang === 'ar' ? `كل النتائج لـ«${term}»` : `All results for “${term}”`, sub: result.hits.length ? (lang === 'ar' ? `${result.hits.length} نتيجة` : `${result.hits.length} results`) : undefined },
    ];
  }, [s, term, result, products, cats, l, lang]);
  useEffect(() => { setActive(-1); }, [term]);
  const shown = open && items.length > 0;
  const nResults = result?.hits.length ?? 0;
  const pick = (it: Item) => {
    setOpen(false);
    if (it.kind === 'product' && it.p) recordSearchClick(term, it.p.id, 'suggest', nResults, lang);
    else if (it.kind === 'cat') searchIdFor(term, nResults, lang);
    navigate(it.href);
  };
  if (!s?.suggest) return { inputProps: {}, box: null as ReactNode, close: () => {} };
  const optId = (i: number) => `${id}-o${i}`;
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % items.length); }
    else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); setOpen(true); setActive((a) => (a <= 0 ? items.length - 1 : a - 1)); }
    else if (e.key === 'Escape') { if (shown) e.preventDefault(); setOpen(false); setActive(-1); }
    else if (e.key === 'Enter') { if (shown && active >= 0 && items[active]) { e.preventDefault(); pick(items[active]); } else setOpen(false); }
  };
  const inputProps = {
    role: 'combobox' as const,
    'aria-autocomplete': 'list' as const,
    'aria-expanded': shown,
    'aria-controls': `${id}-lb`,
    'aria-activedescendant': shown && active >= 0 ? optId(active) : undefined,
    onKeyDown,
    onFocus: () => setOpen(true),
    onBlur: () => setOpen(false),
    onInput: () => setOpen(true),
  };
  const box = shown ? (
    <ul id={`${id}-lb`} role="listbox" aria-label={lang === 'ar' ? 'اقتراحات البحث' : 'Search suggestions'} data-free-app="smartsearch"
      className={cn('absolute top-full z-40 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-border bg-surface p-1.5 text-start shadow-xl', opts.className ?? 'inset-x-0')}>
      {items.map((it, i) => (
        <li key={it.key} id={optId(i)} role="option" aria-selected={i === active}
          onMouseDown={(e) => e.preventDefault()} onClick={() => pick(it)} onMouseEnter={() => setActive(i)}
          className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-1.5 text-sm', i === active ? 'bg-surface-2' : '', it.kind === 'all' && 'border-t border-border font-medium')}>
          {it.kind === 'product' && it.p ? <ProductPhoto p={it.p} variant="thumb" className="size-10 shrink-0" />
            : <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted"><Search className="size-4" aria-hidden="true" /></span>}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-fg">{it.label}</span>
            {it.sub && <span className="block truncate text-xs text-muted">{it.kind === 'cat' ? (lang === 'ar' ? 'قسم · ' : 'Category · ') : ''}{it.sub}</span>}
          </span>
          {it.kind === 'product' && it.p && <Price v={fromPrice(it.p)} className="shrink-0 text-[13px]" />}
        </li>
      ))}
    </ul>
  ) : null;
  return { inputProps, box, close: () => setOpen(false) };
}

/**
 * Above the search results: «did you mean» when nothing was found, «closest results» when not every word was, and
 * the record of which result the shopper opened. Nothing when the app is off or there is no term.
 */
export function SmartSearchNote({ q, count, partial }: { q?: string; count: number; partial: boolean }) {
  const s = useSmartSettings();
  const { lang } = useS();
  const products = useCatalog();
  const docs = useDocs(products, !!s);
  const term = q?.trim() ?? '';
  useEffect(() => {
    if (!s || !term) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.closest('header, footer, [role="listbox"]')) return;
      const m = a.getAttribute('href')?.match(/\/store\/p\/([^/?#]+)/);
      if (m) recordSearchClick(term, decodeURIComponent(m[1]), 'results', count, lang);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [s, term, count, lang]);
  const suggestion = useMemo(() => {
    if (!s?.didYouMean || !term || count > 0) return undefined;
    const v = vocabulary(products.map((p) => ({ name: p.name, cat: p.catName })), s.synonyms);
    return didYouMean(term, v, (t) => search(docs, t, s).hits.length > 0);
  }, [s, term, count, products, docs]);
  if (!s || !term) return null;
  if (suggestion) {
    return (
      <p role="status" className="mb-4 text-[15px]" data-free-app="smartsearch">
        {lang === 'ar' ? 'هل تقصد ' : 'Did you mean '}
        <a href={to('/search', { q: suggestion })} className="font-semibold text-brand-700 underline underline-offset-4 dark:text-brand-300">«<bdi>{suggestion}</bdi>»</a>{lang === 'ar' ? '؟' : '?'}
      </p>
    );
  }
  if (partial && count > 0) {
    return <p role="status" className="mb-4 text-sm text-muted" data-free-app="smartsearch">{lang === 'ar' ? 'لم نجد منتجًا يطابق كل الكلمات، وهذه أقرب النتائج.' : 'No product matches every word; these are the closest.'}</p>;
  }
  return null;
}
