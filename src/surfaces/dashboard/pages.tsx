// Route registry for the new dashboard. Each section lives in its own folder and exports
// `default function ({ route })`, where route.path is below `#/dashboard/<section>`.
// A section appears in navigation as "new" only when listed in BUILT; otherwise the nav opens
// the previous workspace and labels it.
import { lazy, type ComponentType } from 'react';
import { link, type Route } from '../../core/router';

type Page = ComponentType<{ route: Route }>;
export const SECTIONS: Record<string, Page> = {
  orders: lazy(() => import('./orders')),
  products: lazy(() => import('./products')),
  inventory: lazy(() => import('./inventory')),
  customers: lazy(() => import('./customers')),
  analytics: lazy(() => import('./analytics')),
  finance: lazy(() => import('./finance')),
  marketing: lazy(() => import('./marketing')),
  automations: lazy(() => import('./automations')),
  storefront: lazy(() => import('./storefront')),
  apps: lazy(() => import('./apps')),
  settings: lazy(() => import('./settings')),
  help: lazy(() => import('./help')),
  appmaker: lazy(() => import('./appmaker')),
  channel: lazy(() => import('./channel')),
  tools: lazy(() => import('./tools')),
  work: lazy(() => import('./work')),
  assistant: lazy(() => import('./assistant')),
  inbox: lazy(() => import('./inbox')),
  calendar: lazy(() => import('./calendar')),
  pos: lazy(() => import('./pos')),
  wholesale: lazy(() => import('./wholesale')),
  ads: lazy(() => import('./ads')),
};
/** Sections rebuilt on the LAK design system and linked from navigation. */
export const BUILT = new Set<string>(['orders', 'products', 'inventory', 'customers', 'finance', 'analytics', 'marketing', 'automations', 'storefront', 'apps', 'settings', 'help', 'appmaker', 'channel', 'tools', 'work', 'assistant', 'inbox', 'calendar', 'pos', 'wholesale', 'ads']);

/**
 * Prefetch of a section's code before it is opened: on hover, focus or touch of its link, and for the busiest sections
 * once the browser is idle. Same modules as SECTIONS, so the later lazy() load is instant. Failures are forgotten so
 * the real open can retry.
 */
const PRELOAD: Record<string, () => Promise<unknown>> = {
  orders: () => import('./orders'), products: () => import('./products'), inventory: () => import('./inventory'),
  customers: () => import('./customers'), analytics: () => import('./analytics'), finance: () => import('./finance'),
  marketing: () => import('./marketing'), settings: () => import('./settings'), help: () => import('./help'),
  apps: () => import('./apps'), tools: () => import('./tools'), work: () => import('./work'), assistant: () => import('./assistant'),
  inbox: () => import('./inbox'), pos: () => import('./pos'),
};
const preloaded = new Set<string>();
export function preloadSection(key: string): void {
  const load = PRELOAD[key];
  if (!load || preloaded.has(key) || !BUILT.has(key)) return;
  preloaded.add(key);
  load().catch(() => preloaded.delete(key));
}
/** Prefetch when the browser has nothing else to do, unless the viewer asked to save data. */
export function preloadWhenIdle(keys: string[], extra: (() => void)[] = []): () => void {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { connection?: { saveData?: boolean } }) : undefined;
  if (nav?.connection?.saveData) return () => {};
  // Wait for the page's own load and a quiet moment, so the prefetch never competes with what is on screen.
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  let idle = 0, timer = 0;
  const run = () => { keys.forEach(preloadSection); extra.forEach((f) => f()); };
  const start = () => { timer = window.setTimeout(() => { idle = w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 3000 }) : window.setTimeout(run, 300); }, 300); };
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
  return () => { window.removeEventListener('load', start); window.clearTimeout(timer); if (idle) (w.cancelIdleCallback ?? window.clearTimeout)(idle); };
}

/** Link to a merchant section: the rebuilt page when it exists, otherwise the previous workspace (labelled there). */
export function sectionHref(key: string, path = '', query?: Record<string, string | undefined>): string {
  return BUILT.has(key)
    ? link(`/dashboard/${key}${path ? `/${path}` : ''}`, query)
    : link(`/merchant/${key}${path ? `/${path}` : ''}`, { ...query, from: 'v2' });
}
