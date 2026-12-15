// Face geometry for the try-on, from MediaPipe Face Landmarker's 478 points (468 face mesh + 10 iris). Pure functions:
// they take landmarks in pixels (x, y; z in the same pixel scale) and return polygons, circles and poses the renderer
// draws. «Right» and «left» are the person's own (MediaPipe's convention): in an unmirrored image their right eye is
// on the image's left.

export interface Pt { x: number; y: number; z?: number }
export type Side = 'right' | 'left';

/* ───────────── Landmark indices (canonical face mesh) ───────────── */

export const LIPS_OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
export const LIPS_INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
/** Upper lid from the inner corner to the outer corner; lower lid from the outer corner back to the inner one. */
export const EYE: Record<Side, { upper: number[]; lower: number[]; inner: number; outer: number }> = {
  right: { upper: [133, 173, 157, 158, 159, 160, 161, 246, 33], lower: [33, 7, 163, 144, 145, 153, 154, 155, 133], inner: 133, outer: 33 },
  left: { upper: [362, 398, 384, 385, 386, 387, 388, 466, 263], lower: [263, 249, 390, 373, 374, 380, 381, 382, 362], inner: 362, outer: 263 },
};
/** Brow upper and lower edges, inner end to outer end. */
export const BROW: Record<Side, { upper: number[]; lower: number[] }> = {
  right: { upper: [107, 66, 105, 63, 70], lower: [55, 65, 52, 53, 46] },
  left: { upper: [336, 296, 334, 293, 300], lower: [285, 295, 282, 283, 276] },
};
export const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
export const IRIS_A = [468, 469, 470, 471, 472];
export const IRIS_B = [473, 474, 475, 476, 477];
/** Cheek apple and cheekbone, per side. */
export const CHEEK: Record<Side, { apple: number; bone: number }> = { right: { apple: 50, bone: 116 }, left: { apple: 280, bone: 345 } };
export const FACE_EDGE: Record<Side, number> = { right: 234, left: 454 };
export const NOSE_BRIDGE = 168;
export const NOSE_TIP = 1;
export const CHIN = 152;
export const FOREHEAD = 10;

/* ───────────── Helpers ───────────── */

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const dist3 = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
export const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * t });
export const mid = (a: Pt, b: Pt) => lerp(a, b, 0.5);
export const centroid = (ps: Pt[]): Pt => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });
const pick = (lm: Pt[], idx: number[]) => idx.map((i) => lm[i]);

/** Normalised landmarks (0–1, z relative to width) to pixels. */
export const toPx = (lm: { x: number; y: number; z?: number }[], w: number, h: number): Pt[] => lm.map((p) => ({ x: p.x * w, y: p.y * h, z: (p.z ?? 0) * w }));

/** Point on a polyline at parameter t (0 = first point, 1 = last), by arc length. */
export function along(ps: Pt[], t: number): Pt {
  if (ps.length === 1) return ps[0];
  const seg = ps.slice(1).map((p, i) => dist(ps[i], p));
  const total = seg.reduce((a, b) => a + b, 0);
  let want = Math.min(1, Math.max(0, t)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) return lerp(ps[i], ps[i + 1], seg[i] ? Math.min(1, want / seg[i]) : 0);
    want -= seg[i];
  }
  return ps[ps.length - 1];
}

/** Shoelace area (positive for either winding). */
export const area = (ps: Pt[]) => Math.abs(ps.reduce((s, p, i) => { const q = ps[(i + 1) % ps.length]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
/** Ray-casting point-in-polygon. */
export function inside(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/* ───────────── Regions ───────────── */

/** The lips as a ring: the outer edge and the mouth opening (left unpainted, so teeth stay white when smiling). */
export function lipRings(lm: Pt[]): { outer: Pt[]; inner: Pt[] } {
  return { outer: pick(lm, LIPS_OUTER), inner: pick(lm, LIPS_INNER) };
}
/** Whether the mouth is open (inner lip area against the outer area). */
export const mouthOpen = (lm: Pt[]) => { const r = lipRings(lm); return area(r.inner) / Math.max(1, area(r.outer)) > 0.12; };

/** The eye opening (lids), closed polygon. */
export const eyeOpening = (lm: Pt[], s: Side): Pt[] => [...pick(lm, EYE[s].upper), ...pick(lm, EYE[s].lower).slice(1, -1)];
export const eyeWidth = (lm: Pt[], s: Side) => dist(lm[EYE[s].inner], lm[EYE[s].outer]);

/**
 * Eyeshadow: from the upper lid up toward the brow (`lift` of the way), widening past the outer corner a little,
 * as a closed polygon inner → outer along the lid, then back along the top edge.
 */
export function eyeshadowPolygon(lm: Pt[], s: Side, lift = 0.68): Pt[] {
  const lid = pick(lm, EYE[s].upper);
  const brow = pick(lm, BROW[s].lower);
  const w = eyeWidth(lm, s);
  const top = lid.map((p, i) => {
    const t = i / (lid.length - 1);
    const b = along(brow, 0.05 + t * 0.85);
    // Less lift at the inner corner, the most just past the iris: the natural crease shape.
    const k = lift * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.1)));
    return lerp(p, b, k);
  });
  const outer = lm[EYE[s].outer];
  const dir = { x: outer.x - lm[EYE[s].inner].x, y: outer.y - lm[EYE[s].inner].y };
  const n = Math.hypot(dir.x, dir.y) || 1;
  const tip = { x: outer.x + (dir.x / n) * w * 0.18, y: outer.y + (dir.y / n) * w * 0.18 - w * 0.08 };
  return [...lid, tip, ...top.reverse()];
}

/**
 * Eyeliner along the upper lash line, inner → outer, with a thickness per point (growing toward the outer corner)
 * and a short wing lifted outward. Returned as a closed outline ready to fill.
 */
export function linerOutline(lm: Pt[], s: Side, wing = 0.22, thick = 0.07): Pt[] {
  const lid = pick(lm, EYE[s].upper);
  const w = eyeWidth(lm, s);
  const out: Pt[] = [], back: Pt[] = [];
  lid.forEach((p, i) => {
    const prev = lid[Math.max(0, i - 1)], next = lid[Math.min(lid.length - 1, i + 1)];
    const tx = next.x - prev.x, ty = next.y - prev.y; const n = Math.hypot(tx, ty) || 1;
    // Normal pointing up (toward the brow): y decreases upward on screen.
    let nx = ty / n, ny = -tx / n; if (ny > 0) { nx = -nx; ny = -ny; }
    const t = i / (lid.length - 1);
    const th = w * thick * (0.25 + 0.95 * t);
    out.push({ x: p.x + nx * th * 0.25, y: p.y + ny * th * 0.25 });
    back.push({ x: p.x + nx * th, y: p.y + ny * th });
  });
  const outer = lm[EYE[s].outer], inner = lm[EYE[s].inner];
  const n = Math.hypot(outer.x - inner.x, outer.y - inner.y) || 1;
  const u = { x: (outer.x - inner.x) / n, y: (outer.y - inner.y) / n };
  // Up, perpendicular to the eye line (screen y grows downward): the wing rises about 25° above the line.
  const up = u.x * 1 >= 0 ? { x: u.y, y: -u.x } : { x: -u.y, y: u.x };
  const tip = { x: outer.x + (u.x + up.x * 0.45) * w * wing, y: outer.y + (u.y + up.y * 0.45) * w * wing };
  return [...out, tip, ...back.reverse()];
}

/** Brow shape: upper edge inner → outer, then lower edge back. */
export const browPolygon = (lm: Pt[], s: Side): Pt[] => [...pick(lm, BROW[s].upper), ...pick(lm, BROW[s].lower).reverse()];

/** Where blush goes: between the cheek apple and the cheekbone, sized by the face. */
export function cheekSpot(lm: Pt[], s: Side): { x: number; y: number; rx: number; ry: number; angle: number } {
  const c = lerp(lm[CHEEK[s].apple], lm[CHEEK[s].bone], 0.4);
  const fw = faceWidth(lm);
  const toward = lm[CHEEK[s].bone];
  return { x: c.x, y: c.y, rx: fw * 0.14, ry: fw * 0.09, angle: Math.atan2(toward.y - c.y, toward.x - c.x) };
}

export const faceOval = (lm: Pt[]) => pick(lm, FACE_OVAL);
export const faceWidth = (lm: Pt[]) => dist(lm[FACE_EDGE.right], lm[FACE_EDGE.left]);

/** The iris circle on one side: centre and radius, from the 5 iris points nearest that eye. */
export function iris(lm: Pt[], s: Side): { x: number; y: number; r: number } | null {
  if (lm.length < 478) return null;
  const eye = centroid(eyeOpening(lm, s));
  const a = lm[IRIS_A[0]], b = lm[IRIS_B[0]];
  const set = dist(a, eye) <= dist(b, eye) ? IRIS_A : IRIS_B;
  const c = lm[set[0]];
  const ring = set.slice(1).map((i) => lm[i]);
  const r = ring.reduce((t, p) => t + dist(p, c), 0) / ring.length;
  return { x: c.x, y: c.y, r };
}

/* ───────────── Glasses pose ───────────── */

/** Average adult interpupillary distance (mm) and face width between the landmarks 234 and 454 (mm). */
export const IPD_MM = 63;
export const FACE_MM = 140;

export interface GlassesPose {
  /** Between the pupils, in pixels. */
  cx: number; cy: number;
  /** Head tilt in the image plane (radians, along the eye line). */
  roll: number;
  /** Head turn left/right (radians, from the face's depth), clamped to ±0.6. */
  yaw: number;
  /** Pixels per millimetre at the face. */
  pxPerMm: number;
  ipd: number;
}
/** Pupils: iris centres when tracked, else the middle of each eye's corners. */
export function pupils(lm: Pt[]): { right: Pt; left: Pt } {
  const ir = iris(lm, 'right'), il = iris(lm, 'left');
  return {
    right: ir ? { x: ir.x, y: ir.y, z: lm[468]?.z } : mid(lm[EYE.right.inner], lm[EYE.right.outer]),
    left: il ? { x: il.x, y: il.y, z: lm[473]?.z } : mid(lm[EYE.left.inner], lm[EYE.left.outer]),
  };
}
/**
 * Where a pair of glasses sits: centred between the pupils, rolled with the eye line and scaled from two real-world
 * averages (pupil distance and face width, measured in 3D so turning the head doesn't shrink the frame).
 */
export function glassesPose(lm: Pt[]): GlassesPose {
  const p = pupils(lm);
  const c = mid(p.right, p.left);
  const roll = Math.atan2(p.left.y - p.right.y, p.left.x - p.right.x);
  const er = lm[FACE_EDGE.right], el = lm[FACE_EDGE.left];
  const yaw = Math.max(-0.6, Math.min(0.6, Math.atan2((el.z ?? 0) - (er.z ?? 0), Math.hypot(el.x - er.x, el.y - er.y))));
  // Corner distances are steadier than iris centres when the eyes look sideways; both are measured in 3D.
  const ipd3 = dist3(p.right, p.left);
  const corners3 = (dist3(lm[EYE.right.outer], lm[EYE.left.outer]) + dist3(lm[EYE.right.inner], lm[EYE.left.inner])) / 2;
  const ipdPx = 0.5 * ipd3 + 0.5 * corners3;
  const pxPerMm = 0.6 * (ipdPx / IPD_MM) + 0.4 * (dist3(er, el) / FACE_MM);
  return { cx: c.x, cy: c.y, roll, yaw, pxPerMm, ipd: dist(p.right, p.left) };
}

/* ───────────── Is the face usable? ───────────── */

export type FaceIssue = 'far' | 'close' | 'edge' | 'turned';
/** What would make the result poor: too far, too close, cut by the frame edge, or turned too far. */
export function faceIssues(lm: Pt[], w: number, h: number): FaceIssue[] {
  const out: FaceIssue[] = [];
  const fw = faceWidth(lm) / w;
  if (fw < 0.2) out.push('far');
  if (fw > 0.92) out.push('close');
  const oval = faceOval(lm);
  if (oval.some((p) => p.x < -0.02 * w || p.x > 1.02 * w || p.y < -0.02 * h || p.y > 1.02 * h)) out.push('edge');
  if (Math.abs(glassesPose(lm).yaw) >= 0.55) out.push('turned');
  return out;
}

/** The face to use when several are found: the largest (nearest). */
export function largestFace<T extends { x: number; y: number }[]>(faces: T[]): number {
  let best = 0, bw = -1;
  faces.forEach((f, i) => { const xs = f.map((p) => p.x); const wv = Math.max(...xs) - Math.min(...xs); if (wv > bw) { bw = wv; best = i; } });
  return best;
}
