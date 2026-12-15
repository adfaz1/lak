// The clips the merchant uploaded (free app «videoshop»). A video is far too big for the tab's session storage, so the
// file itself is kept in this browser's IndexedDB and played from an object URL; only its details and a small cover
// image live in the app's settings. Nothing is uploaded to a server in this preview. When IndexedDB is unavailable
// (private mode, quota) the clip stays in memory for this page only and the screen says so.
import { useSyncExternalStore } from 'react';
import { coverTime } from './videoshop-model';

export interface ClipState { urls: Record<string, string>; kept: Record<string, boolean>; bytes: Record<string, number>; loaded: boolean }
let state: ClipState = { urls: {}, kept: {}, bytes: {}, loaded: false };
const subs = new Set<() => void>();
const emit = (next: ClipState) => { state = next; subs.forEach((f) => f()); };
export const clipsNow = () => state;
export function useClips(): ClipState {
  return useSyncExternalStore((f) => { subs.add(f); ensureLoaded(); return () => { subs.delete(f); }; }, () => state, () => state);
}

const DB = 'lak-videoshop';
const OS = 'clips';
function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    if (typeof indexedDB === 'undefined') return fail(new Error('no-idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(OS); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error ?? new Error('idb'));
  });
}
async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await db();
  return new Promise((ok, fail) => {
    const t = d.transaction(OS, mode);
    const req = run(t.objectStore(OS));
    t.oncomplete = () => { d.close(); ok(req ? req.result : undefined); };
    t.onerror = () => { d.close(); fail(t.error ?? new Error('tx')); };
    t.onabort = () => { d.close(); fail(t.error ?? new Error('abort')); };
  });
}

let loading: Promise<void> | null = null;
/** Read every kept clip once per page load into object URLs. */
export function ensureLoaded(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    const urls: Record<string, string> = {}, kept: Record<string, boolean> = {}, bytes: Record<string, number> = {};
    try {
      const d = await db();
      await new Promise<void>((ok, fail) => {
        const t = d.transaction(OS, 'readonly');
        const cur = t.objectStore(OS).openCursor();
        cur.onsuccess = () => {
          const c = cur.result;
          if (!c) return;
          const b = c.value as Blob;
          const id = String(c.key);
          urls[id] = URL.createObjectURL(b); kept[id] = true; bytes[id] = b.size;
          c.continue();
        };
        t.oncomplete = () => { d.close(); ok(); };
        t.onerror = () => { d.close(); fail(t.error); };
      });
    } catch { /* nothing kept or no IndexedDB: start empty */ }
    emit({ urls: { ...urls, ...state.urls }, kept: { ...kept, ...state.kept }, bytes: { ...bytes, ...state.bytes }, loaded: true });
  })();
  return loading;
}

/** Keep a clip: in IndexedDB when possible (survives reloads), always as an object URL for this page. */
export async function putClip(id: string, file: Blob): Promise<{ kept: boolean }> {
  const url = URL.createObjectURL(file);
  let kept = false;
  try { await tx('readwrite', (s) => s.put(file, id)); kept = true; } catch { kept = false; }
  emit({ ...state, urls: { ...state.urls, [id]: url }, kept: { ...state.kept, [id]: kept }, bytes: { ...state.bytes, [id]: file.size } });
  return { kept };
}

/** Forget clips no saved or draft video uses any more (frees the browser's storage). */
export async function pruneClips(keep: Set<string>): Promise<void> {
  await ensureLoaded();
  const drop = Object.keys(state.urls).filter((id) => !keep.has(id));
  if (!drop.length) return;
  const urls = { ...state.urls }, kept = { ...state.kept }, bytes = { ...state.bytes };
  for (const id of drop) { URL.revokeObjectURL(urls[id]); delete urls[id]; delete kept[id]; delete bytes[id]; }
  emit({ ...state, urls, kept, bytes });
  try { await tx('readwrite', (s) => { drop.forEach((id) => s.delete(id)); }); } catch { /* nothing kept */ }
}

/** Read a picked clip in a hidden video element: length, size and a cover frame (small JPEG). */
export function readClip(file: Blob): Promise<{ duration: number; w: number; h: number; cover: string }> {
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    let done = false;
    const end = (fn: () => void) => { if (done) return; done = true; window.clearTimeout(timer); fn(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); };
    const timer = window.setTimeout(() => end(() => fail(new Error('timeout'))), 15000);
    v.onerror = () => end(() => fail(new Error('unreadable')));
    v.onloadedmetadata = () => {
      let d = v.duration;
      // Some recorders (MediaRecorder webm) report Infinity until the end is sought once.
      if (!Number.isFinite(d)) {
        v.currentTime = 1e7;
        v.ondurationchange = () => { if (Number.isFinite(v.duration)) { v.ondurationchange = null; d = v.duration; seekCover(); } };
        return;
      }
      seekCover();
      function seekCover() {
        const at = coverTime(d);
        v.onseeked = () => { if (Math.abs(v.currentTime - at) < 1) end(() => ok({ duration: d, w: v.videoWidth, h: v.videoHeight, cover: grab(v) })); };
        v.currentTime = at;
      }
    };
    v.src = url;
  });
}

/** The current frame of a video as a small JPEG data URL (longest side 360px); '' when it cannot be drawn. */
export function grab(v: HTMLVideoElement): string {
  try {
    const w = v.videoWidth, h = v.videoHeight;
    if (!w || !h) return '';
    const k = Math.min(1, 360 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72);
  } catch { return ''; }
}
