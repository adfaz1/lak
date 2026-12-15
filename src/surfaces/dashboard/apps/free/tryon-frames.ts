// Frame pictures the merchant uploads for glasses try-on (free app «tryon»), by id: a front view on a transparent
// background. Each is checked (PNG, transparent, wider than tall, at least 400 px), cropped to the frame itself and
// resized (longest side 1000 px), then kept as a data URL in this demo's browser storage. Nothing goes to a server in
// this preview. These are product pictures only: shoppers' faces are never stored anywhere.
import { createStore } from '../../../../core/store';
import { FRAME_MIN_WIDTH, frameImageProblems, opaqueBox, type FrameImageFacts, type FrameImageProblem } from '../../../storefront/tryon/config';

export interface TryOnFrame { id: string; name: string; src: string; w: number; h: number }
export const tryOnFramesStore = createStore.key('dashboard.freeApps.tryonFrames')<Record<string, TryOnFrame>>(() => ({}));

const MAX_SIDE = 1000;

/** Read a picked file: its facts (for the checks) and, when it passes, the cropped copy to keep. */
export function readFramePng(file: File, id: string): Promise<{ facts: FrameImageFacts; problems: FrameImageProblem[]; frame?: TryOnFrame }> {
  const base = { type: file.type, size: file.size, w: 0, h: 0, clear: 0, cornersClear: false };
  const early = frameImageProblems(base).filter((p) => p === 'type' || p === 'size' || p === 'empty');
  if (early.length) return Promise.resolve({ facts: base, problems: early });
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      URL.revokeObjectURL(url);
      if (!x) { resolve({ facts: { ...base, w, h }, problems: ['type'] }); return; }
      x.drawImage(img, 0, 0);
      const data = x.getImageData(0, 0, w, h).data;
      let clear = 0;
      for (let i = 3; i < data.length; i += 4 * 7) if (data[i] < 8) clear++;
      const a = (px: number, py: number) => data[(py * w + px) * 4 + 3];
      const cornersClear = [a(0, 0), a(w - 1, 0), a(0, h - 1), a(w - 1, h - 1)].every((v) => v < 8);
      const box = opaqueBox(data, w, h);
      // Checks run on the frame itself (transparent margins cropped away), so a padded export still passes.
      const facts: FrameImageFacts = { ...base, w: box?.w ?? w, h: box?.h ?? h, clear: clear / Math.ceil(data.length / 28), cornersClear };
      const problems = box ? frameImageProblems(facts) : (['opaque'] as FrameImageProblem[]);
      if (problems.length || !box) { resolve({ facts, problems }); return; }
      const k = Math.min(1, MAX_SIDE / Math.max(box.w, box.h));
      const o = document.createElement('canvas'); o.width = Math.round(box.w * k); o.height = Math.round(box.h * k);
      o.getContext('2d')!.drawImage(c, box.x, box.y, box.w, box.h, 0, 0, o.width, o.height);
      resolve({ facts, problems, frame: { id, name: file.name, src: o.toDataURL('image/png'), w: o.width, h: o.height } });
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve({ facts: base, problems: ['type'] }); };
    img.src = url;
  });
}
export const FRAME_MIN = FRAME_MIN_WIDTH;

export const addTryOnFrame = (f: TryOnFrame) => tryOnFramesStore.set((m) => ({ ...m, [f.id]: f }));
/** Drop pictures no setup uses any more. */
export function pruneTryOnFrames(keep: Set<string>): void {
  const m = tryOnFramesStore.get();
  if (Object.keys(m).every((id) => keep.has(id))) return;
  tryOnFramesStore.set(Object.fromEntries(Object.entries(m).filter(([id]) => keep.has(id))));
}
