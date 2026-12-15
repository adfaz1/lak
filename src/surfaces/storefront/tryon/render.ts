// Draws a look on a face with the 2D canvas. Each region is a soft mask (feathered with a shadow blur, which every
// browser supports, unlike `ctx.filter`), tinted per layer and laid on the photo with a blend mode, so the skin's own
// light and texture stay visible. Glasses are drawn in millimetres on the face's pose, with a soft cast shadow.
import type { ResolvedLook } from './config';
import { layersFor, lighten, darken, rgba, type Layer } from './color';
import {
  browPolygon, centroid, cheekSpot, dist, eyeOpening, eyeWidth, eyeshadowPolygon, faceOval, faceWidth, glassesPose, iris, linerOutline, lipRings,
  type Pt, type Side,
} from './geometry';
import { frameGeometry } from './frames';

type Ctx = CanvasRenderingContext2D;
const SIDES: Side[] = ['right', 'left'];

/* ───────────── Scratch canvases (reused between frames) ───────────── */

function scratch(): { c: HTMLCanvasElement; x: Ctx } {
  const c = document.createElement('canvas');
  return { c, x: c.getContext('2d')! };
}
let A: ReturnType<typeof scratch> | null = null;
let B: ReturnType<typeof scratch> | null = null;
const pads = () => { A ??= scratch(); B ??= scratch(); return [A, B] as const; };

/** A smooth closed (or open) curve through points (midpoint quadratic curves). */
export function curve(x: Ctx | Path2D, pts: Pt[], closed = true) {
  if (pts.length < 3) { pts.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); return; }
  const n = pts.length;
  const m = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  if (closed) {
    const s = m(pts[n - 1], pts[0]);
    x.moveTo(s.x, s.y);
    for (let i = 0; i < n; i++) { const e = m(pts[i], pts[(i + 1) % n]); x.quadraticCurveTo(pts[i].x, pts[i].y, e.x, e.y); }
    x.closePath();
  } else {
    x.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n - 1; i++) { const e = m(pts[i], pts[i + 1]); x.quadraticCurveTo(pts[i].x, pts[i].y, e.x, e.y); }
    x.lineTo(pts[n - 1].x, pts[n - 1].y);
  }
}
/** Move points toward their centroid by `k` of the way (negative grows). */
export const shrink = (pts: Pt[], k: number) => { const c = centroid(pts); return pts.map((p) => ({ x: p.x + (c.x - p.x) * k, y: p.y + (c.y - p.y) * k })); };

interface Box { x: number; y: number; w: number; h: number }
const boxOf = (pts: Pt[], pad: number, W: number, H: number): Box | null => {
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.x)) - pad)), y0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y)) - pad));
  const x1 = Math.min(W, Math.ceil(Math.max(...pts.map((p) => p.x)) + pad)), y1 = Math.min(H, Math.ceil(Math.max(...pts.map((p) => p.y)) + pad));
  return x1 - x0 < 2 || y1 - y0 < 2 ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

/**
 * Paint one region: `shape` draws the mask (opaque where the product goes) into a box-sized scratch canvas already
 * translated to page coordinates; `blur` feathers it; each layer tints the mask and is composited with its blend mode.
 */
function paint(ctx: Ctx, box: Box, blur: number, shape: (x: Ctx) => void, layers: Layer[], after?: (x: Ctx) => void) {
  const [a, b] = pads();
  for (const s of [a, b]) { if (s.c.width !== box.w || s.c.height !== box.h) { s.c.width = box.w; s.c.height = box.h; } else s.x.clearRect(0, 0, box.w, box.h); }
  const m = a.x;
  m.save();
  // Shadow-blur feathering: draw the shape far off-canvas and keep only its blurred shadow on the canvas.
  const off = box.w + blur * 4 + 10;
  m.shadowColor = '#000'; m.shadowBlur = Math.max(0, blur); m.shadowOffsetX = off;
  m.translate(-box.x - off, -box.y);
  m.fillStyle = '#000';
  shape(m);
  m.restore();
  if (after) { m.save(); m.translate(-box.x, -box.y); after(m); m.restore(); }
  for (const l of layers) {
    if (l.alpha <= 0.002) continue;
    const t = b.x;
    t.globalCompositeOperation = 'copy';
    t.drawImage(a.c, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = l.color;
    t.fillRect(0, 0, box.w, box.h);
    t.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalCompositeOperation = l.mode as GlobalCompositeOperation;
    ctx.globalAlpha = Math.min(1, l.alpha);
    ctx.drawImage(b.c, box.x, box.y);
    ctx.restore();
  }
}

/** Cut regions out of a mask (eyes from eyeshadow, features from foundation), softly. */
const cutOut = (polys: Pt[][], soft: number) => (x: Ctx) => {
  x.globalCompositeOperation = 'destination-out';
  x.shadowColor = '#000'; x.shadowBlur = soft; x.fillStyle = '#000';
  for (const p of polys) { x.beginPath(); curve(x, p); x.fill(); }
  x.shadowBlur = 0; x.globalCompositeOperation = 'source-over';
};

/* ───────────── Make-up ───────────── */

function lips(ctx: Ctx, lm: Pt[], look: ResolvedLook, W: number, H: number) {
  const { outer, inner } = lipRings(lm);
  const lw = dist(outer[0], outer[10]);
  const o = shrink(outer, 0.025), i = shrink(inner, -0.06);
  const box = boxOf(outer, lw * 0.15, W, H); if (!box) return;
  const blur = Math.max(1.5, lw * 0.03);
  paint(ctx, box, blur, (x) => { x.beginPath(); curve(x, o); curve(x, i); x.fill('evenodd'); }, layersFor('lips', look.color, look.finish, look.opacity));
  // Shine on the lower lip: gloss a bright soft streak, satin a faint one, matte none.
  const shine = look.finish === 'gloss' ? 0.42 : look.finish === 'satin' ? 0.16 : 0;
  if (shine) {
    const low = lerpPts(outer[15], inner[15], 0.45); // between the lower-lip edge and the mouth line, at the middle
    const rx = lw * 0.16, ry = lw * 0.045;
    const hb = boxOf([{ x: low.x - rx * 1.6, y: low.y - ry * 2 }, { x: low.x + rx * 1.6, y: low.y + ry * 2 }], 4, W, H);
    if (hb) paint(ctx, hb, ry * 0.9, (x) => { x.beginPath(); x.ellipse(low.x, low.y, rx, ry, Math.atan2(outer[10].y - outer[0].y, outer[10].x - outer[0].x), 0, Math.PI * 2); x.fill(); },
      [{ mode: 'screen', color: '#ffffff', alpha: shine * (look.opacity / 100) }],
      (x) => { x.globalCompositeOperation = 'destination-in'; x.beginPath(); curve(x, o); curve(x, i); x.fill('evenodd'); x.globalCompositeOperation = 'source-over'; });
  }
}
const lerpPts = (a: Pt, b: Pt, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function eyeshadow(ctx: Ctx, lm: Pt[], look: ResolvedLook, W: number, H: number) {
  for (const s of SIDES) {
    const poly = eyeshadowPolygon(lm, s);
    const ew = eyeWidth(lm, s);
    const box = boxOf(poly, ew * 0.4, W, H); if (!box) continue;
    paint(ctx, box, ew * 0.12, (x) => { x.beginPath(); curve(x, shrink(poly, 0.03)); x.fill(); }, layersFor('eyeshadow', look.color, look.finish, look.opacity),
      cutOut([shrink(eyeOpening(lm, s), -0.04)], ew * 0.03));
  }
}

function eyeliner(ctx: Ctx, lm: Pt[], look: ResolvedLook, W: number, H: number) {
  for (const s of SIDES) {
    const poly = linerOutline(lm, s);
    const ew = eyeWidth(lm, s);
    const box = boxOf(poly, ew * 0.2, W, H); if (!box) continue;
    paint(ctx, box, Math.max(0.8, ew * 0.018), (x) => { x.beginPath(); curve(x, poly); x.fill(); }, layersFor('eyeliner', look.color, look.finish, look.opacity));
  }
}

function blush(ctx: Ctx, lm: Pt[], look: ResolvedLook, W: number, H: number) {
  for (const s of SIDES) {
    const c = cheekSpot(lm, s);
    const box = boxOf([{ x: c.x - c.rx * 1.6, y: c.y - c.rx * 1.6 }, { x: c.x + c.rx * 1.6, y: c.y + c.rx * 1.6 }], 2, W, H); if (!box) continue;
    paint(ctx, box, 0, (x) => {
      x.save(); x.translate(c.x, c.y); x.rotate(c.angle); x.scale(1, c.ry / c.rx);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, c.rx * 1.3);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, c.rx * 1.3, 0, Math.PI * 2); x.fill(); x.restore();
    }, layersFor('blush', look.color, look.finish, look.opacity));
  }
}

function brows(ctx: Ctx, lm: Pt[], look: ResolvedLook, W: number, H: number) {
  for (const s of SIDES) {
    const poly = browPolygon(lm, s);
    const len = dist(poly[0], poly[4]);
    const box = boxOf(poly, len * 0.2, W, H); if (!box) continue;
    paint(ctx, box, len * 0.05, (x) => { x.beginPath(); curve(x, shrink(poly, 0.04)); x.fill(); }, layersFor('brows', look.color, look.finish, look.opacity));
  }
}

function foundation(ctx: Ctx, lm: Pt[], look: ResolvedLook, W: number, H: number) {
  const oval = faceOval(lm);
  const fw = faceWidth(lm);
  const box = boxOf(oval, fw * 0.05, W, H); if (!box) return;
  const holes = [shrink(eyeOpening(lm, 'right'), -0.35), shrink(eyeOpening(lm, 'left'), -0.35), shrink(browPolygon(lm, 'right'), -0.15), shrink(browPolygon(lm, 'left'), -0.15), shrink(lipRings(lm).outer, -0.05)];
  paint(ctx, box, fw * 0.04, (x) => { x.beginPath(); curve(x, shrink(oval, 0.05)); x.fill(); }, layersFor('foundation', look.color, look.finish, look.opacity), cutOut(holes, fw * 0.02));
}

/* ───────────── Coloured lenses ───────────── */

function lenses(ctx: Ctx, lm: Pt[], look: ResolvedLook, W: number, H: number) {
  for (const s of SIDES) {
    const ir = iris(lm, s); if (!ir || ir.r < 2) continue;
    const opening = eyeOpening(lm, s);
    const box = boxOf([{ x: ir.x - ir.r * 1.4, y: ir.y - ir.r * 1.4 }, { x: ir.x + ir.r * 1.4, y: ir.y + ir.r * 1.4 }], 2, W, H); if (!box) continue;
    const ring = (x: Ctx) => {
      const g = x.createRadialGradient(ir.x, ir.y, ir.r * 0.3, ir.x, ir.y, ir.r * 1.02);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.16, 'rgba(0,0,0,0.85)'); g.addColorStop(0.86, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(ir.x, ir.y, ir.r * 1.02, 0, Math.PI * 2); x.fill();
    };
    // Clip by the lids: only the visible part of the iris is tinted.
    const lids = (x: Ctx) => { x.globalCompositeOperation = 'destination-in'; x.shadowColor = '#000'; x.shadowBlur = Math.max(0.6, ir.r * 0.08); x.fillStyle = '#000'; x.beginPath(); curve(x, opening); x.fill(); x.shadowBlur = 0; x.globalCompositeOperation = 'source-over'; };
    paint(ctx, box, 0, ring, layersFor('lenses', look.color, look.finish, look.opacity), lids);
    // A soft darker limbal ring, as coloured lenses have.
    paint(ctx, box, ir.r * 0.12, (x) => { x.lineWidth = ir.r * 0.14; x.strokeStyle = '#000'; x.beginPath(); x.arc(ir.x, ir.y, ir.r * 0.93, 0, Math.PI * 2); x.stroke(); },
      [{ mode: 'multiply', color: darken(look.color, 0.55), alpha: 0.35 * (look.opacity / 100) }], lids);
  }
}

/* ───────────── Glasses ───────────── */

export interface FrameImage { img: CanvasImageSource; w: number; h: number }

function glasses(ctx: Ctx, lm: Pt[], look: ResolvedLook, img: FrameImage | null | undefined, mirrored: boolean) {
  const f = look.frame; if (!f) return;
  const pose = glassesPose(lm);
  const k = pose.pxPerMm;
  ctx.save();
  // Glasses sit ~12 mm in front of the eyes: turning the head slides them toward the turn and narrows them.
  ctx.translate(pose.cx + Math.sin(pose.yaw) * 12 * k * Math.cos(pose.roll), pose.cy + Math.sin(pose.yaw) * 12 * k * Math.sin(pose.roll));
  ctx.rotate(pose.roll);
  ctx.scale(k * Math.cos(pose.yaw), k);
  const shadow = (on: boolean) => { ctx.shadowColor = on ? 'rgba(0,0,0,0.32)' : 'transparent'; ctx.shadowBlur = on ? 2.2 * k : 0; ctx.shadowOffsetY = on ? 1.6 * k : 0; ctx.shadowOffsetX = 0; };

  if (img) {
    // The merchant's own frame: tight-cropped front view; its width is the frame width, the pupils at `eyeLine`.
    const wmm = f.widthMm, hmm = (img.h / img.w) * wmm;
    if (mirrored) ctx.scale(-1, 1); // the display is mirrored: flip the picture back so any logo reads correctly
    shadow(true);
    ctx.drawImage(img.img, -wmm / 2, -(f.eyeLine / 100) * hmm, wmm, hmm);
    ctx.restore();
    return;
  }

  const g = frameGeometry(f.shape, f.widthMm);
  const color = look.color;
  const lensPath = (s: Side) => { const p = new Path2D(); curve(p, g.outline[s]); return p; };
  // Lenses: tint (sunglasses darker at the top), then a faint reflection.
  for (const s of SIDES) {
    const p = lensPath(s);
    const top = g.centers[s].y - g.lensH / 2, bot = g.centers[s].y + g.lensH / 2;
    const a = f.lensOpacity / 100;
    if (a > 0.001) {
      const gr = ctx.createLinearGradient(0, top, 0, bot);
      gr.addColorStop(0, rgba(f.lensTint, Math.min(1, a * (a > 0.3 ? 1.05 : 1))));
      gr.addColorStop(1, rgba(f.lensTint, a * (a > 0.3 ? 0.72 : 1)));
      ctx.save(); ctx.globalCompositeOperation = a > 0.3 ? 'multiply' : 'source-over'; ctx.fillStyle = gr; ctx.fill(p); ctx.restore();
      if (a > 0.3) { ctx.save(); ctx.globalAlpha = a * 0.35; ctx.fillStyle = gr; ctx.fill(p); ctx.restore(); }
    }
    ctx.save(); ctx.clip(p);
    const c = g.centers[s];
    const rg = ctx.createLinearGradient(c.x - g.lensW / 2, top, c.x + g.lensW * 0.1, bot);
    rg.addColorStop(0, 'rgba(255,255,255,0)'); rg.addColorStop(0.42, 'rgba(255,255,255,0)'); rg.addColorStop(0.5, `rgba(255,255,255,${a > 0.3 ? 0.16 : 0.09})`); rg.addColorStop(0.62, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = rg; ctx.fillRect(c.x - g.lensW, top - 2, g.lensW * 2, g.lensH + 4);
    ctx.restore();
  }

  // Rims, bridge and end pieces, with a soft shadow on the face.
  const rimColor = g.metal ? mixMetal(color) : color;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  shadow(true);
  ctx.strokeStyle = rimColor;
  for (const s of SIDES) {
    if (g.shape === 'browline') {
      // Thin metal lower rim, heavy top bar.
      ctx.lineWidth = g.rim; ctx.strokeStyle = mixMetal('#b9b4aa'); ctx.stroke(lensPath(s));
      ctx.strokeStyle = color; ctx.lineWidth = g.topRim;
      const top = g.outline[s].filter((p) => p.y < g.centers[s].y - g.lensH * 0.08).sort((a, b) => a.x - b.x);
      ctx.beginPath(); curve(ctx, top, false); ctx.stroke();
    } else { ctx.lineWidth = g.rim; ctx.stroke(lensPath(s)); }
  }
  const innerTop = (s: Side) => { const c = g.centers[s]; return g.outline[s].reduce((b, p) => (Math.abs(p.x) < Math.abs(b.x) && p.y < c.y ? p : b), g.outline[s][0]); };
  const outerTop = (s: Side) => { const c = g.centers[s]; return g.outline[s].reduce((b, p) => (Math.abs(p.x) > Math.abs(b.x) && p.y < c.y ? p : b), g.outline[s][0]); };
  const r = innerTop('right'), l = innerTop('left');
  const bridgeY = Math.min(r.y, l.y) + g.lensH * 0.12;
  ctx.lineWidth = g.metal ? g.rim * 1.2 : Math.max(g.rim, g.topRim) * 1.05;
  ctx.strokeStyle = g.shape === 'browline' ? color : rimColor;
  ctx.beginPath(); ctx.moveTo(r.x, bridgeY); ctx.quadraticCurveTo(0, bridgeY - g.lensH * 0.16, l.x, bridgeY); ctx.stroke();
  if (g.shape === 'aviator') {
    // The straight top bar meets each lens on its upper edge, a third of the way in from the nose.
    const meet = (s: Side) => { const c = g.centers[s]; const tx = c.x - Math.sign(c.x) * g.lensW * 0.22; return g.outline[s].filter((p) => p.y < c.y).reduce((b, p) => (Math.abs(p.x - tx) < Math.abs(b.x - tx) ? p : b)); };
    const mr = meet('right'), ml = meet('left'); const ty = Math.min(mr.y, ml.y) + 0.6;
    ctx.lineWidth = g.rim; ctx.beginPath(); ctx.moveTo(mr.x, mr.y + 0.6); ctx.lineTo(0, ty - 0.4); ctx.lineTo(ml.x, ml.y + 0.6); ctx.stroke();
  }
  for (const s of SIDES) {
    const o = outerTop(s); const dir = s === 'left' ? 1 : -1;
    ctx.lineWidth = g.metal ? 1.4 : Math.max(g.rim, g.topRim) * 1.1;
    ctx.strokeStyle = g.shape === 'browline' ? color : rimColor;
    ctx.beginPath(); ctx.moveTo(o.x - dir * 1, o.y + 1.5); ctx.lineTo(o.x + dir * 4.5, o.y + 1); ctx.stroke();
  }
  shadow(false);
  // A light edge on top of acetate rims: reads as polished material instead of a flat line.
  if (!g.metal) {
    ctx.save(); ctx.globalAlpha = 0.45; ctx.strokeStyle = lighten(color, 0.42); ctx.lineWidth = Math.max(0.35, g.rim * 0.22);
    for (const s of SIDES) { const top = g.outline[s].filter((p) => p.y < g.centers[s].y - g.lensH * 0.15).sort((a, b) => a.x - b.x); ctx.beginPath(); curve(ctx, top.map((p) => ({ x: p.x, y: p.y - (s === 'left' || s === 'right' ? g.topRim * 0.15 : 0) })), false); ctx.stroke(); }
    ctx.restore();
  }
  if (g.metal) {
    // Nose pads.
    ctx.fillStyle = 'rgba(235,235,230,0.28)';
    for (const s of SIDES) { const c = g.centers[s]; const dir = s === 'left' ? -1 : 1; ctx.beginPath(); ctx.ellipse(c.x + dir * g.lensW * 0.47, c.y + g.lensH * 0.12, 1.1, 2.2, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}
/** Metal frames: the chosen colour with a little shine. */
const mixMetal = (hex: string) => lighten(hex, 0.12);

/* ───────────── Entry ───────────── */

export interface RenderOptions { frameImage?: FrameImage | null; mirrored?: boolean }
/** Draw the look over the frame already painted in `ctx` (canvas size W×H, landmarks in the same pixels). */
export function renderLook(ctx: Ctx, lm: Pt[], look: ResolvedLook, W: number, H: number, o: RenderOptions = {}) {
  switch (look.kind) {
    case 'lips': return lips(ctx, lm, look, W, H);
    case 'eyeshadow': return eyeshadow(ctx, lm, look, W, H);
    case 'eyeliner': return eyeliner(ctx, lm, look, W, H);
    case 'blush': return blush(ctx, lm, look, W, H);
    case 'brows': return brows(ctx, lm, look, W, H);
    case 'foundation': return foundation(ctx, lm, look, W, H);
    case 'lenses': return lenses(ctx, lm, look, W, H);
    case 'glasses': case 'sunglasses': return glasses(ctx, lm, look, o.frameImage, !!o.mirrored);
  }
}
