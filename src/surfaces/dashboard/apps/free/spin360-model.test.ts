import { describe, expect, it } from 'vitest';
import { addFrames, aspectOutliers, autoInterval, fileProblem, frameFromDrag, frameFromKey, moveFrame, removeFrame, reverseFrames, setProblems, showable, spinProblems, stepDegrees, wrap, SPIN_DEFAULTS, type SpinSet } from './spin360-model';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `f${i}`);
const set = (n: number, start = 0): SpinSet => ({ frames: ids(n), start, auto: true });

describe('360° frame maths', () => {
  it('wraps around both ways', () => {
    expect(wrap(-1, 36)).toBe(35);
    expect(wrap(36, 36)).toBe(0);
    expect(wrap(73, 36)).toBe(1);
    expect(wrap(-37, 36)).toBe(35);
    expect(wrap(5, 0)).toBe(0);
  });
  it('turns one frame per width/n pixels at normal sensitivity', () => {
    // 360px wide, 36 frames: 10px per frame.
    expect(frameFromDrag(0, 9, 360, 36)).toBe(0);
    expect(frameFromDrag(0, 10, 360, 36)).toBe(1);
    expect(frameFromDrag(0, 35, 360, 36)).toBe(3);
    expect(frameFromDrag(0, -10, 360, 36)).toBe(35);
    // A full-width drag is a full turn: back to the same frame.
    expect(frameFromDrag(7, 360, 360, 36)).toBe(7);
  });
  it('wraps past the last frame while dragging', () => {
    expect(frameFromDrag(34, 30, 360, 36)).toBe(1);
    expect(frameFromDrag(1, -30, 360, 36)).toBe(34);
  });
  it('reverses direction and scales with sensitivity', () => {
    expect(frameFromDrag(0, 10, 360, 36, { reverse: true })).toBe(35);
    expect(frameFromDrag(0, 10, 360, 36, { sensitivity: 'fast' })).toBe(2);
    expect(frameFromDrag(0, 10, 360, 36, { sensitivity: 'slow' })).toBe(0);
    expect(frameFromDrag(0, 20, 360, 36, { sensitivity: 'slow' })).toBe(1);
  });
  it('is safe with no frames or no width', () => {
    expect(frameFromDrag(3, 50, 0, 36)).toBe(0);
    expect(frameFromDrag(3, 50, 360, 0)).toBe(0);
  });
  it('maps keys to frames', () => {
    expect(frameFromKey('ArrowRight', 35, 36, 0)).toBe(0);
    expect(frameFromKey('ArrowLeft', 0, 36, 0)).toBe(35);
    expect(frameFromKey('Home', 20, 36, 4)).toBe(4);
    expect(frameFromKey('PageUp', 30, 36, 0)).toBe(3);
    expect(frameFromKey('a', 3, 36, 0)).toBeNull();
  });
  it('reports the angle and auto speed', () => {
    expect(stepDegrees(36)).toBe(10);
    expect(stepDegrees(24)).toBe(15);
    expect(autoInterval(36)).toBe(167);
    expect(autoInterval(72)).toBe(83);
    expect(autoInterval(400)).toBe(40);
  });
});

describe('360° validation', () => {
  it('accepts photos and refuses other files and 3D models', () => {
    expect(fileProblem({ name: 'a.jpg', type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(fileProblem({ name: 'a.gif', type: 'image/gif', size: 1000 })).toBe('type');
    expect(fileProblem({ name: 'a.pdf', type: 'application/pdf', size: 1000 })).toBe('type');
    expect(fileProblem({ name: 'chair.glb', type: 'model/gltf-binary', size: 1000 })).toBe('model3d');
    expect(fileProblem({ name: 'a.png', type: 'image/png', size: 0 })).toBe('empty');
    expect(fileProblem({ name: 'a.png', type: 'image/png', size: 9 * 1024 * 1024 })).toBe('size');
  });
  it('flags frames with a different shape than the first', () => {
    expect(aspectOutliers([{ w: 1000, h: 1000 }, { w: 1010, h: 1000 }, { w: 1600, h: 1000 }, undefined, { w: 1000, h: 1500 }])).toEqual([2, 4]);
    expect(aspectOutliers([])).toEqual([]);
  });
  it('needs 8–72 frames, a valid start and every frame present', () => {
    expect(setProblems({ frames: [], start: 0, auto: true })).toEqual([]);
    expect(setProblems(set(7))).toEqual(['few']);
    expect(setProblems(set(8))).toEqual([]);
    expect(setProblems(set(72))).toEqual([]);
    expect(setProblems(set(73))).toEqual(['many']);
    expect(setProblems(set(10, 10))).toEqual(['start']);
    expect(setProblems(set(10), (id) => id !== 'f3')).toEqual(['missing']);
    expect(spinProblems({ ...SPIN_DEFAULTS, sets: { p1: set(5), p2: set(12) } })).toEqual(['p1']);
    expect(showable(set(8))).toBe(true);
    expect(showable(set(7))).toBe(false);
    expect(showable(undefined)).toBe(false);
  });
});

describe('360° editing', () => {
  it('moves, removes and reverses while keeping the start photo', () => {
    const s = set(10, 2); // start = f2
    const m = moveFrame(s, 2, 0);
    expect(m.frames.slice(0, 3)).toEqual(['f2', 'f0', 'f1']);
    expect(m.frames[m.start]).toBe('f2');
    const r = removeFrame(s, 0);
    expect(r.frames[r.start]).toBe('f2');
    expect(removeFrame(s, 2).start).toBe(0);
    const v = reverseFrames(s);
    expect(v.frames[0]).toBe('f9');
    expect(v.frames[v.start]).toBe('f2');
  });
  it('adds frames in numbered file order up to the maximum', () => {
    const r = addFrames({ frames: [], start: 0, auto: true }, [{ id: 'b', name: 'IMG_10.jpg' }, { id: 'a', name: 'IMG_2.jpg' }]);
    expect(r.set.frames).toEqual(['a', 'b']);
    const full = addFrames(set(70), [{ id: 'x', name: '1' }, { id: 'y', name: '2' }, { id: 'z', name: '3' }]);
    expect(full.set.frames).toHaveLength(72);
    expect(full.dropped).toBe(1);
  });
});
