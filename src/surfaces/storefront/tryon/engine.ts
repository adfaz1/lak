// The face tracker: MediaPipe Face Landmarker (Apache-2.0) with iris points, running in the shopper's browser from
// files this store serves itself (`/tryon/`: the WebAssembly runtime and the model). Nothing about the face leaves the
// device: frames go from the camera to the tracker to the canvas, and are never stored or sent anywhere.
//
// Loaded only when a shopper opens try-on (this module is imported by the panel, which is itself lazy).
import type { FaceLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { largestFace } from './geometry';

const BASE = `${(import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/')}tryon`;
export const MODEL_URL = `${BASE}/face_landmarker.task`;

export interface Detection { faces: NormalizedLandmark[][]; /** Index of the face to use (largest). */ main: number }
export interface Tracker {
  video: (v: HTMLVideoElement, tMs: number) => Detection;
  image: (img: HTMLImageElement | HTMLCanvasElement | ImageBitmap) => Promise<Detection>;
  close: () => void;
}

/**
 * The MediaPipe runtime prints routine start-up notes ("INFO: Created TensorFlow Lite XNNPACK delegate",
 * glog lines like "W0000 00:00 ...") through console.error. They are not errors; drop only those lines
 * so real errors still show. Installed once, the first time the engine loads.
 */
let quieted = false;
const RUNTIME_NOTE = /^(INFO:|[IW]\d{4} \d\d:\d\d)/;
function quietRuntimeLogs() {
  if (quieted || typeof console === 'undefined') return;
  quieted = true;
  for (const k of ['error', 'warn', 'info', 'log'] as const) {
    const orig = console[k].bind(console);
    console[k] = (...args: unknown[]) => { if (typeof args[0] === 'string' && RUNTIME_NOTE.test(args[0])) return; orig(...args); };
  }
}

let shared: Promise<{ lm: FaceLandmarker; mode: 'VIDEO' | 'IMAGE' }> | null = null;

/** Download the model with progress (bytes so far, total when known). */
async function fetchModel(onProgress?: (done: number, total: number) => void): Promise<Uint8Array> {
  const res = await fetch(MODEL_URL);
  if (!res.ok || !res.body) throw new Error(`model ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 3_758_596;
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let done = 0;
  for (;;) {
    const r = await reader.read();
    if (r.done) break;
    parts.push(r.value); done += r.value.length;
    onProgress?.(done, total);
  }
  const out = new Uint8Array(done);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

async function create(onProgress?: (share: number) => void) {
  const [{ FaceLandmarker, FilesetResolver }, model] = await Promise.all([
    import('@mediapipe/tasks-vision'),
    fetchModel((d, t) => onProgress?.(Math.min(0.95, d / t))),
  ]);
  quietRuntimeLogs();
  const files = await FilesetResolver.forVisionTasks(BASE);
  const opts = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetBuffer: model, delegate }, runningMode: 'VIDEO' as const, numFaces: 2,
    minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    outputFaceBlendshapes: false, outputFacialTransformationMatrixes: false,
  });
  let lm: FaceLandmarker;
  try { lm = await FaceLandmarker.createFromOptions(files, opts('GPU')); } catch { lm = await FaceLandmarker.createFromOptions(files, opts('CPU')); }
  onProgress?.(1);
  return { lm, mode: 'VIDEO' as 'VIDEO' | 'IMAGE' };
}

/** The tracker, created once per page and reused (the model stays in memory until the page is left). */
export async function loadTracker(onProgress?: (share: number) => void): Promise<Tracker> {
  shared ??= create(onProgress).catch((e) => { shared = null; throw e; });
  const s = await shared;
  onProgress?.(1);
  const pack = (faces: NormalizedLandmark[][]): Detection => ({ faces, main: faces.length ? largestFace(faces) : -1 });
  let lastT = 0;
  return {
    video: (v, tMs) => {
      if (s.mode !== 'VIDEO') throw new Error('mode');
      const t = Math.max(tMs, lastT + 1); lastT = t; // timestamps must increase
      return pack(s.lm.detectForVideo(v, t).faceLandmarks);
    },
    image: async (img) => {
      if (s.mode !== 'IMAGE') { await s.lm.setOptions({ runningMode: 'IMAGE' }); s.mode = 'IMAGE'; }
      const r = s.lm.detect(img);
      return pack(r.faceLandmarks);
    },
    close: () => { /* kept for the next opening in this page */ },
  };
}
/** Switch the shared tracker back to video before a camera session. */
export async function videoMode(): Promise<void> {
  const s = await shared;
  if (s && s.mode !== 'VIDEO') { await s.lm.setOptions({ runningMode: 'VIDEO' }); s.mode = 'VIDEO'; }
}

/* ───────────── Camera ───────────── */

export type CameraError = 'denied' | 'none' | 'busy' | 'insecure' | 'other';
export function cameraErrorOf(e: unknown): CameraError {
  const n = (e as { name?: string })?.name ?? '';
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return 'denied';
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return 'none';
  if (n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError') return 'busy';
  return 'other';
}
/** Whether this browser can open a camera at all (secure page with mediaDevices). */
export const canUseCamera = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && (typeof window === 'undefined' || window.isSecureContext !== false);

/** Open the front camera. Ask only after the shopper agreed on the consent screen. */
export async function openCamera(): Promise<MediaStream> {
  if (!canUseCamera()) throw Object.assign(new Error('insecure'), { name: 'NotFoundError' });
  return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } });
}
/** Stop every track: the camera light goes off. */
export function stopCamera(s: MediaStream | null | undefined) { s?.getTracks().forEach((t) => t.stop()); }
