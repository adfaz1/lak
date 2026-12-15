// Visitor behaviour (free app «heatmap») at work in the online store: while installed and on, records this browser's
// real store visits — each page view with its deepest scroll, and each click with its position as a share of the page,
// a short label of the clicked element, and whether it was a rage click (3+ in ~700 ms within ~30 px) or a dead click
// (on something that does not respond). Typed values are never read: form fields are recorded by kind only, and long
// digit runs in labels are masked. Data lives in this tab's session store; other open tabs of the same browser get
// each record over a BroadcastChannel so the dashboard updates while the store is browsed in another tab.
import { useEffect } from 'react';
import { createStore } from '../../../../core/store';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import {
  EMPTY_HM, HEATMAP_DEFAULTS, addClick, addView, cleanLabel, deviceFor, isExcluded, isRage, merge, pageKey, sampled, share, touchView,
  type HeatmapSettings, type HmClick, type HmData, type Tap,
} from './heatmap-model';

export const heatmapStore = createStore.key('dashboard.freeApps.heatmap')<HmData>(() => EMPTY_HM);
/** This tab's visitor session: a new anonymous id after 30 minutes without activity. */
const sessionStore = createStore.key('storefront.heatmap.session')<{ sid: string; last: number }>(() => ({ sid: '', last: 0 }));
const IDLE = 30 * 60_000;

type Msg = { kind: 'add'; data: HmData } | { kind: 'clear' };
const channel: BroadcastChannel | null = (() => { try { return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('lak-heatmap'); } catch { return null; } })();
type G = typeof globalThis & { __lakHeatmap?: boolean };
if (channel && !(globalThis as G).__lakHeatmap) {
  (globalThis as G).__lakHeatmap = true;
  channel.onmessage = (e: MessageEvent<Msg>) => {
    const m = e.data;
    if (m?.kind === 'clear') heatmapStore.set(EMPTY_HM);
    else if (m?.kind === 'add') heatmapStore.set((d) => merge(d, m.data));
  };
}
const post = (m: Msg) => { try { channel?.postMessage(m); } catch { /* another tab simply won't see it until reload */ } };

/** Delete every recorded visit (this tab and other open tabs). */
export function clearHeatmap(): void { heatmapStore.set(EMPTY_HM); post({ kind: 'clear' }); }

let seq = 0;
const uid = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
function sessionId(now: number): string {
  const s = sessionStore.get();
  const sid = s.sid && now - s.last < IDLE ? s.sid : uid('s');
  sessionStore.set({ sid, last: now });
  return sid;
}

const INTERACTIVE = 'a[href],button,input,select,textarea,label,summary,details,[role=button],[role=link],[role=tab],[role=switch],[role=checkbox],[role=radio],[role=menuitem],[role=option],[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';
const FIELD = 'input,textarea,select,[contenteditable="true"]';

/** A short label for the clicked element. Never reads a field's value. */
function labelOf(target: Element, hit: Element | null): string {
  const el = hit ?? target;
  const field = el.closest(FIELD);
  if (field) {
    const kind = field.tagName === 'SELECT' ? 'قائمة · select' : field.tagName === 'TEXTAREA' ? 'حقل نص · textarea' : (field as HTMLInputElement).type === 'checkbox' || (field as HTMLInputElement).type === 'radio' ? `${(field as HTMLInputElement).type}` : 'حقل · input';
    const name = field.getAttribute('aria-label') || (field.id && document.querySelector(`label[for="${CSS.escape(field.id)}"]`)?.textContent) || field.getAttribute('placeholder') || '';
    return cleanLabel(`${kind}${name ? `: ${name}` : ''}`);
  }
  // Text inside a form is the shopper's own details (address, name…): only buttons and links keep their text there.
  if (el.closest('form') && !el.closest('button,a[href],[role=button]')) return el.tagName.toLowerCase();
  const text = el.getAttribute('aria-label') || (el as HTMLImageElement).alt || (el as HTMLElement).innerText || el.getAttribute('title') || '';
  return cleanLabel(text) || el.tagName.toLowerCase();
}

function interactive(target: Element): Element | null {
  const hit = target.closest(INTERACTIVE);
  if (hit) return hit;
  // React handlers leave no attribute; a pointer cursor is how the page says «this responds».
  try { if (getComputedStyle(target).cursor === 'pointer') return target; } catch { /* detached */ }
  return null;
}

/** Records clicks and scroll depth for the current store page while the app is on. Renders nothing. */
export function StoreHeatmap({ path }: { path: string }) {
  const apps = freeAppsStore.use();
  const on = isOn(apps, 'heatmap');
  const s = settingsOf<HeatmapSettings>(apps, 'heatmap', HEATMAP_DEFAULTS);
  const excl = s.exclude.join(',');
  useEffect(() => {
    if (!on || isExcluded(path, s)) return;
    const now = Date.now();
    const sid = sessionId(now);
    if (!sampled(sid, s.sample)) return;
    const page = pageKey(path);
    const view = uid('v');
    const doc = document.documentElement;
    const depthNow = () => share(window.scrollY + window.innerHeight, doc.scrollHeight);
    // The view is written on first activity (or after layout), so a mount that is undone at once records nothing.
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      const v = { id: view, sid, page, device: deviceFor(window.innerWidth), at: now, last: now, depth: 0 };
      heatmapStore.set((d) => addView(d, v)); post({ kind: 'add', data: { clicks: [], views: [v] } });
    };

    let frame = 0;
    const touch = () => {
      frame = 0;
      start();
      const t = Date.now();
      sessionStore.set((x) => ({ ...x, last: t }));
      const before = heatmapStore.get();
      const after = touchView(before, view, depthNow(), t);
      if (after !== before) { heatmapStore.set(after); post({ kind: 'add', data: { clicks: [], views: after.views.filter((x) => x.id === view) } }); }
    };
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(touch); };
    // The first screen counts as seen once the page has laid out (short pages reach 100% without scrolling).
    const first = window.setTimeout(touch, 400);

    const taps: Tap[] = [];
    const onClick = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target || target.closest('[data-hm-ignore]')) return;
      const t = Date.now();
      const tap = { t, x: e.clientX, y: e.clientY };
      const rage = isRage(taps, tap);
      taps.push(tap); while (taps.length > 10) taps.shift();
      const hit = interactive(target);
      const c: HmClick = {
        id: uid('c'), sid, view, page,
        x: share(e.pageX, doc.scrollWidth), y: share(e.pageY, doc.scrollHeight),
        device: deviceFor(window.innerWidth), label: labelOf(target, hit), at: t,
        ...(rage ? { rage: true } : {}), ...(!hit ? { dead: true } : {}),
      };
      start();
      heatmapStore.set((d) => addClick(d, c)); post({ kind: 'add', data: { clicks: [c], views: [] } });
      touch();
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(first);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [on, path, s.sample, excl]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
