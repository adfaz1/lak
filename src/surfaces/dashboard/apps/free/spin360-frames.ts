// The 360° photos the merchant uploaded (free app «spin360»), by frame id. Each photo is resized in the browser (longest
// side 960px, JPEG) and kept as a data URL in this tab's session store, so a reload keeps it while the browser's session
// storage has room. Nothing is uploaded to a server in this preview; `persisted()` says honestly whether they'd survive
// a reload.
import { createStore } from '../../../../core/store';

export interface SpinFrame { id: string; name: string; src: string; w: number; h: number; bytes: number }
const KEY = 'dashboard.freeApps.spin360Frames';
export const spinFramesStore = createStore.key(KEY)<Record<string, SpinFrame>>(() => ({}));

/** Whether the frames now in memory are also in session storage (false when the browser ran out of room). */
export function persisted(): boolean {
  try {
    const raw = sessionStorage.getItem(`lak.fx.${KEY}`);
    return raw !== null && raw.length === JSON.stringify(spinFramesStore.get()).length;
  } catch { return false; }
}

const MAX_SIDE = 960;
/** Read a picked image: its real size, then a resized copy for the store. Rejects when the file isn't a readable image. */
export function readFrame(file: File, id: string): Promise<SpinFrame> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const k = Math.min(1, MAX_SIDE / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(h * k));
      const ctx = c.getContext('2d');
      let src = url;
      if (ctx) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        src = c.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(url);
      }
      resolve({ id, name: file.name, src, w, h, bytes: file.size });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
    img.src = url;
  });
}

export const addFrameData = (fs: SpinFrame[]) => spinFramesStore.set((m) => ({ ...m, ...Object.fromEntries(fs.map((f) => [f.id, f])) }));
/** Drop frames no saved or draft set uses any more (frees session storage). */
export function pruneFrames(keep: Set<string>): void {
  const m = spinFramesStore.get();
  if (Object.keys(m).every((id) => keep.has(id))) return;
  spinFramesStore.set(Object.fromEntries(Object.entries(m).filter(([id]) => keep.has(id))));
}
