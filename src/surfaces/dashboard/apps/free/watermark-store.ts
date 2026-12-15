// Image watermark runtime (free app «watermark»): draws the mark on product photos in the browser (canvas), keeps the
// processed copies (IndexedDB, so they survive a reload in this browser; memory only when the browser refuses), and
// tells the store which photo to show. Originals are never touched: the store shows a processed copy only while the
// app is installed and on and a copy exists; otherwise it shows the original file, exactly as before.
import { useSyncExternalStore } from 'react';
import { createStore } from '../../../../core/store';
import { productPhoto } from '../../model/media';
import { freeAppsStore, isOn } from './registry';
import { SMALL_IMAGE, markParts, markRects, markAspect, thumbSize, usesLogo, usesText, wmSignature, type WmFail, type WmRunResult, type WmSettings } from './watermark-model';

export interface WmItem { sig: string; at: number; bytes: number; w: number; h: number; small?: boolean }
export interface WmMeta {
  items: Record<string, WmItem>;
  failed: Record<string, { reason: WmFail; at: number }>;
  /** Processed photos this browser could not keep across a reload (storage refused); they show the original again. */
  lost: number;
  last?: { done: number; failed: number; skipped: number; cancelled: boolean; at: number };
}
export const wmMetaStore = createStore.key('dashboard.freeApps.watermark')<WmMeta>(() => ({ items: {}, failed: {}, lost: 0 }));

/** Product id → object URLs of the processed large photo and thumbnail (this page's memory). */
const cache = new Map<string, { large: string; thumb: string }>();
let version = 0;
const listeners = new Set<() => void>();
const bump = () => { version++; listeners.forEach((l) => l()); };
/** 'idb' = kept in this browser; 'memory' = this page only (storage refused); 'pending' = still loading. */
export let persistMode: 'pending' | 'idb' | 'memory' = 'pending';

/* ───────────── Storage (IndexedDB) ───────────── */

const DB = 'lak-watermark';
const OS = 'images';
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbp) dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(OS)) r.result.createObjectStore(OS); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  });
  return dbp;
}
function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then((d) => new Promise<T | undefined>((res, rej) => {
    const t = d.transaction(OS, mode);
    const req = run(t.objectStore(OS));
    t.oncomplete = () => res(req ? req.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}
const putBlobs = (id: string, v: { large: Blob; thumb: Blob }) => tx('readwrite', (s) => { s.put(v, id); });
const delBlobs = (ids: string[]) => tx('readwrite', (s) => { ids.forEach((id) => s.delete(id)); });

function setCache(id: string, large: Blob, thumb: Blob) {
  const old = cache.get(id);
  if (old) { URL.revokeObjectURL(old.large); URL.revokeObjectURL(old.thumb); }
  cache.set(id, { large: URL.createObjectURL(large), thumb: URL.createObjectURL(thumb) });
}
function dropCache(ids: string[]) {
  for (const id of ids) { const c = cache.get(id); if (c) { URL.revokeObjectURL(c.large); URL.revokeObjectURL(c.thumb); cache.delete(id); } }
}

/** Load kept copies into this page; forget entries whose copy is gone, and stored copies nothing points to (reset). */
async function hydrate() {
  try {
    const keys = ((await tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys())) ?? []).map(String);
    const meta = wmMetaStore.get();
    const orphans = keys.filter((k) => !meta.items[k]);
    if (orphans.length) await delBlobs(orphans);
    for (const k of keys.filter((x) => meta.items[x])) {
      const v = await tx<{ large: Blob; thumb: Blob }>('readonly', (s) => s.get(k));
      if (v) setCache(k, v.large, v.thumb);
    }
    persistMode = 'idb';
  } catch { persistMode = 'memory'; }
  const missing = Object.keys(wmMetaStore.get().items).filter((k) => !cache.has(k));
  if (missing.length) wmMetaStore.set((m) => { const items = { ...m.items }; missing.forEach((k) => delete items[k]); return { ...m, items, lost: m.lost + missing.length }; });
  bump();
}
if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') void hydrate();
else persistMode = 'memory';

/* ───────────── What the store shows ───────────── */

let cleaning = false;
function cleanupSoon() {
  const ids = Object.keys(wmMetaStore.get().items);
  if (cleaning || !ids.length) return;
  cleaning = true;
  queueMicrotask(() => { void removeMarks(ids).finally(() => { cleaning = false; }); });
}

/** The processed photo for a product when the app is on and a copy exists; undefined = show the original. */
export function watermarkedPhoto(id: string, size: 'thumb' | 'large'): string | undefined {
  // Removing the app removes its copies: the store is back to the original files.
  const inst = freeAppsStore.get().watermark;
  if (!inst) { cleanupSoon(); return undefined; }
  const item = wmMetaStore.get().items[id];
  // A copy made before the app was (re)installed belongs to the removed install: never shown.
  if (!inst.on || !item || item.at < Date.parse(inst.installedAt)) return undefined;
  return cache.get(id)?.[size];
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Re-render a photo when copies load, change, or the app is paused, resumed or removed. */
export function useWatermarkTick(): string {
  const v = useSyncExternalStore(subscribe, () => version);
  const on = isOn(freeAppsStore.use(), 'watermark');
  const n = Object.keys(wmMetaStore.use().items).length;
  return `${v}:${on}:${n}`;
}

/* ───────────── Drawing ───────────── */

export const WM_FONT = '"IBM Plex Sans Arabic", system-ui, sans-serif';

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    // Asked with CORS so a photo from another site that allows it can be drawn and saved; one that does not fails
    // honestly instead of producing an unusable (tainted) canvas.
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('load'));
    img.src = src;
  });
}

export interface WmAssets { logo?: HTMLImageElement; logoAspect: number; textW: number; textAspect: number }
/** Load the logo and measure the text once per run (text measured at 100px). */
export async function prepareAssets(s: WmSettings): Promise<WmAssets> {
  let logo: HTMLImageElement | undefined;
  let logoAspect = 1;
  if (usesLogo(s.kind) && s.logo) { logo = await loadImage(s.logo); logoAspect = logo.naturalHeight / Math.max(1, logo.naturalWidth); }
  let textW = 1, textAspect = 0.25;
  if (usesText(s.kind) && s.text.trim()) {
    try { await document.fonts?.load(`700 100px ${WM_FONT}`, s.text); } catch { /* system font */ }
    const c = document.createElement('canvas').getContext('2d')!;
    c.font = `700 100px ${WM_FONT}`;
    textW = Math.max(1, c.measureText(s.text.trim()).width);
    textAspect = 125 / textW;
  }
  return { logo, logoAspect, textW, textAspect };
}

/** Draw the mark(s) onto a canvas that already holds the photo. */
export function drawMark(ctx: CanvasRenderingContext2D, W: number, H: number, s: WmSettings, a: WmAssets): void {
  const kind = usesLogo(s.kind) && !a.logo ? 'text' : s.kind;
  const aspect = markAspect(kind, a.logoAspect, a.textAspect);
  const parts = markParts(kind, a.logoAspect, a.textAspect);
  ctx.save();
  ctx.globalAlpha = s.opacity / 100;
  for (const r of markRects(W, H, aspect, s)) {
    if (parts.logo && a.logo) ctx.drawImage(a.logo, r.x, r.y + parts.logo.y * r.w, r.w, parts.logo.h * r.w);
    if (parts.text) {
      const f = (r.w * 100) / a.textW;
      ctx.font = `700 ${f}px ${WM_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = s.tone === 'light' ? '#ffffff' : '#141414';
      ctx.shadowColor = s.tone === 'light' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.4)';
      ctx.shadowBlur = Math.max(1, f * 0.08);
      ctx.fillText(s.text.trim(), r.x + r.w / 2, r.y + (parts.text.y + parts.text.h / 2) * r.w);
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
}

const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => {
  try { c.toBlob((b) => (b ? res(b) : rej(new Error('tainted'))), 'image/jpeg', 0.9); } catch { rej(new Error('tainted')); }
});

class WmError extends Error { constructor(public reason: WmFail) { super(reason); } }

/** Process one product's store photo: the large copy and a thumbnail made from it. */
export async function processOne(id: string, s: WmSettings, a: WmAssets): Promise<{ large: Blob; thumb: Blob; w: number; h: number; small: boolean }> {
  const src = productPhoto(id, 'large');
  if (!src) throw new WmError('nophoto');
  let img: HTMLImageElement;
  try { img = await loadImage(src); } catch { throw new WmError('load'); }
  const W = img.naturalWidth, H = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  drawMark(ctx, W, H, s, a);
  let large: Blob;
  try { large = await toBlob(c); } catch { throw new WmError('tainted'); }
  const t = thumbSize(W, H);
  const tc = document.createElement('canvas');
  tc.width = t.w; tc.height = t.h;
  const tctx = tc.getContext('2d')!;
  tctx.imageSmoothingQuality = 'high';
  tctx.drawImage(c, 0, 0, t.w, t.h);
  const thumb = await toBlob(tc);
  return { large, thumb, w: W, h: H, small: W < SMALL_IMAGE };
}

/**
 * Apply to the chosen products one by one, reporting progress; stops between photos when cancelled (photos already
 * done stay done). A photo that cannot be loaded, drawn or kept is reported with its reason, never shown as done.
 */
export async function applyBulk(ids: string[], s: WmSettings, onProgress: (done: number, total: number, id?: string) => void, cancelled: () => boolean): Promise<WmRunResult> {
  const r: WmRunResult = { done: [], failed: [], small: [], cancelled: false, total: ids.length };
  let a: WmAssets;
  try { a = await prepareAssets(s); } catch { return { ...r, failed: ids.map((id) => ({ id, reason: 'load' as WmFail })) }; }
  const sig = wmSignature(s);
  for (let i = 0; i < ids.length; i++) {
    if (cancelled()) { r.cancelled = true; break; }
    const id = ids[i];
    onProgress(i, ids.length, id);
    try {
      const out = await processOne(id, s, a);
      if (persistMode === 'idb') {
        try { await putBlobs(id, { large: out.large, thumb: out.thumb }); } catch { throw new WmError('storage'); }
      }
      setCache(id, out.large, out.thumb);
      wmMetaStore.set((m) => { const failed = { ...m.failed }; delete failed[id]; return { ...m, failed, items: { ...m.items, [id]: { sig, at: Date.now(), bytes: out.large.size + out.thumb.size, w: out.w, h: out.h, ...(out.small ? { small: true } : {}) } } }; });
      r.done.push(id);
      if (out.small) r.small.push(id);
    } catch (e) {
      const reason: WmFail = e instanceof WmError ? e.reason : 'load';
      r.failed.push({ id, reason });
      wmMetaStore.set((m) => ({ ...m, failed: { ...m.failed, [id]: { reason, at: Date.now() } } }));
      // Storage full: the next ones would fail the same way.
      if (reason === 'storage') { r.cancelled = true; break; }
    }
    bump();
  }
  onProgress(r.done.length + r.failed.length, ids.length);
  wmMetaStore.set((m) => ({ ...m, last: { done: r.done.length, failed: r.failed.length, skipped: ids.length - r.done.length - r.failed.length, cancelled: r.cancelled, at: Date.now() } }));
  return r;
}

/** Remove the mark: forget the processed copies; the store shows the original files again. */
export async function removeMarks(ids: string[]): Promise<void> {
  dropCache(ids);
  wmMetaStore.set((m) => { const items = { ...m.items }; const failed = { ...m.failed }; ids.forEach((id) => { delete items[id]; delete failed[id]; }); return { ...m, items, failed }; });
  bump();
  try { await delBlobs(ids); } catch { /* nothing kept */ }
}

/** The processed large photo for the dashboard list (even while paused), if any. */
export const processedPhoto = (id: string, size: 'thumb' | 'large' = 'thumb') => (wmMetaStore.get().items[id] ? cache.get(id)?.[size] : undefined);
