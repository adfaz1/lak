// 360° product view (free app «spin360»): rules only. The merchant uploads 8–72 photos of a product taken all the way
// round (turntable, phone on a stand, one photo every 5–45°); the store shows them as one image the shopper turns by
// dragging, swiping or with the arrow keys. 3D model files (.glb/.gltf) are not supported yet.

export const SPIN_MIN = 8;
export const SPIN_MAX = 72;
/** Per frame, before it is resized for the store. */
export const SPIN_MAX_BYTES = 8 * 1024 * 1024;
export const SPIN_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** Frames whose width/height ratio differs from the first frame's by more than this share get a warning. */
export const ASPECT_TOLERANCE = 0.03;

export type Sensitivity = 'slow' | 'normal' | 'fast';
/** Full turns per drag across the whole viewer width. */
export const TURNS: Record<Sensitivity, number> = { slow: 0.5, normal: 1, fast: 2 };

/** One product's spin: frame ids in shooting order, the frame shown first, and whether it turns on its own. */
export interface SpinSet { frames: string[]; start: number; auto: boolean }
export interface SpinSettings {
  /** By merchant product id. */
  sets: Record<string, SpinSet>;
  /** Dragging right turns backwards (for photos shot counter-clockwise). */
  reverse: boolean;
  sensitivity: Sensitivity;
}
export const SPIN_DEFAULTS: SpinSettings = { sets: {}, reverse: false, sensitivity: 'normal' };
export const emptySet = (): SpinSet => ({ frames: [], start: 0, auto: true });

/** Index on a circle of n: wrap(-1, 36) = 35, wrap(36, 36) = 0. */
export const wrap = (i: number, n: number) => (n <= 0 ? 0 : ((Math.trunc(i) % n) + n) % n);

/**
 * The frame after dragging `dx` pixels from `from` across a viewer `width` pixels wide with `n` frames. One drag across
 * the full width turns the product TURNS[sensitivity] times; a drag shorter than one frame's share does nothing.
 */
export function frameFromDrag(from: number, dx: number, width: number, n: number, o: { reverse?: boolean; sensitivity?: Sensitivity } = {}): number {
  if (n <= 0 || width <= 0) return 0;
  const perFrame = width / (n * TURNS[o.sensitivity ?? 'normal']);
  const steps = Math.trunc(dx / perFrame);
  return wrap(from + (o.reverse ? -steps : steps), n);
}

/** Arrow keys turn one frame; Home goes back to the start frame; PageUp/PageDown turn a quarter. Else null. */
export function frameFromKey(key: string, cur: number, n: number, start: number): number | null {
  const q = Math.max(1, Math.round(n / 4));
  if (key === 'ArrowRight' || key === 'ArrowUp') return wrap(cur + 1, n);
  if (key === 'ArrowLeft' || key === 'ArrowDown') return wrap(cur - 1, n);
  if (key === 'PageUp') return wrap(cur + q, n);
  if (key === 'PageDown') return wrap(cur - q, n);
  if (key === 'Home') return wrap(start, n);
  return null;
}

/** Degrees between frames (360 / n), rounded to one decimal. */
export const stepDegrees = (n: number) => (n > 0 ? Math.round((3600 / n)) / 10 : 0);

/** Milliseconds per frame when turning on its own: one full turn in about 6 seconds, never faster than 25 fps. */
export const autoInterval = (n: number) => Math.max(40, Math.round(6000 / Math.max(1, n)));

export type FileProblem = 'type' | 'size' | 'empty' | 'model3d';
/** Why a picked file can't be a frame, or null. 3D model files get their own message. */
export function fileProblem(f: { name: string; type: string; size: number }): FileProblem | null {
  if (/\.(glb|gltf|usdz|obj|fbx)$/i.test(f.name)) return 'model3d';
  if (!SPIN_TYPES.includes(f.type)) return 'type';
  if (f.size <= 0) return 'empty';
  if (f.size > SPIN_MAX_BYTES) return 'size';
  return null;
}

export interface FrameMeta { w: number; h: number }
/** Indexes of frames whose shape differs from the first frame's (a different crop or orientation breaks the turn). */
export function aspectOutliers(frames: (FrameMeta | undefined)[], tol = ASPECT_TOLERANCE): number[] {
  const first = frames.find((f) => f && f.w > 0 && f.h > 0);
  if (!first) return [];
  const r0 = first.w / first.h;
  return frames.flatMap((f, i) => (f && f.w > 0 && f.h > 0 && Math.abs(f.w / f.h - r0) / r0 > tol ? [i] : []));
}

export type SetProblem = 'few' | 'many' | 'start' | 'missing';
/** A set with no frames is fine (the product has no 360° view); otherwise 8–72 frames that all exist. */
export function setProblems(s: SpinSet, exists: (id: string) => boolean = () => true): SetProblem[] {
  const out: SetProblem[] = [];
  const n = s.frames.length;
  if (!n) return out;
  if (n < SPIN_MIN) out.push('few');
  if (n > SPIN_MAX) out.push('many');
  if (!Number.isInteger(s.start) || s.start < 0 || s.start >= n) out.push('start');
  if (s.frames.some((id) => !exists(id))) out.push('missing');
  return out;
}

/** Product ids with a problem (blocks the save). */
export function spinProblems(s: SpinSettings, exists?: (id: string) => boolean): string[] {
  return Object.entries(s.sets).filter(([, set]) => setProblems(set, exists).length).map(([pid]) => pid);
}

/** A set the store can show: enough frames, all present. */
export const showable = (s: SpinSet | undefined, exists: (id: string) => boolean = () => true): s is SpinSet =>
  !!s && s.frames.length >= SPIN_MIN && s.frames.length <= SPIN_MAX && s.frames.every(exists);

/** Move a frame and keep the start frame pointing at the same photo. */
export function moveFrame(s: SpinSet, from: number, to: number): SpinSet {
  const n = s.frames.length;
  if (from < 0 || from >= n || to < 0 || to >= n || from === to) return s;
  const frames = [...s.frames];
  const [x] = frames.splice(from, 1);
  frames.splice(to, 0, x);
  const startId = s.frames[s.start];
  return { ...s, frames, start: Math.max(0, frames.indexOf(startId)) };
}
/** Remove a frame; the start frame stays on the same photo, or the first when it was removed. */
export function removeFrame(s: SpinSet, i: number): SpinSet {
  if (i < 0 || i >= s.frames.length) return s;
  const startId = s.frames[s.start];
  const frames = s.frames.filter((_, j) => j !== i);
  return { ...s, frames, start: Math.max(0, frames.indexOf(startId)) };
}
/** Reverse the shooting order (start frame kept). */
export function reverseFrames(s: SpinSet): SpinSet {
  const startId = s.frames[s.start];
  const frames = [...s.frames].reverse();
  return { ...s, frames, start: Math.max(0, frames.indexOf(startId)) };
}
/** Append frames, ordered by file name when they look numbered (IMG_001, IMG_002 …), up to the maximum. */
export function addFrames(s: SpinSet, added: { id: string; name: string }[]): { set: SpinSet; dropped: number } {
  const sorted = [...added].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const room = Math.max(0, SPIN_MAX - s.frames.length);
  return { set: { ...s, frames: [...s.frames, ...sorted.slice(0, room).map((x) => x.id)] }, dropped: Math.max(0, sorted.length - room) };
}
