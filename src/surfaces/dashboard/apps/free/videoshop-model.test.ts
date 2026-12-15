import { describe, expect, it } from 'vitest';
import {
  EMPTY_LOG, MAX_BYTES, VIDEO_DEFAULTS, clipProblem, clock, completed, coverTime, fileProblem, keyAction, logEvent, moveVideo, progressPct, shapeOf, socialLink, step, swipeAction, tapAction,
  toggleProduct, videoIssues, videoProblems, videoStats, videosFor, type ShopVideo, type VideoSettings,
} from './videoshop-model';

const vid = (id: string, products: string[] = ['p1'], extra: Partial<ShopVideo> = {}): ShopVideo => ({ id, title: '', file: { name: `${id}.mp4`, type: 'video/mp4', bytes: 1000, w: 720, h: 1280, duration: 12 }, cover: '', products, link: '', on: true, added: 0, ...extra });
const none = { bytes: 0, count: 0 };

describe('upload checks', () => {
  it('accepts mp4, webm and mov by type, or by extension when the browser gives no type', () => {
    expect(fileProblem({ name: 'a.mp4', type: 'video/mp4', size: 10 }, none)).toBeNull();
    expect(fileProblem({ name: 'a.webm', type: 'video/webm', size: 10 }, none)).toBeNull();
    expect(fileProblem({ name: 'a.mov', type: 'video/quicktime', size: 10 }, none)).toBeNull();
    expect(fileProblem({ name: 'a.MOV', type: '', size: 10 }, none)).toBeNull();
    expect(fileProblem({ name: 'a.gif', type: 'image/gif', size: 10 }, none)).toBe('type');
    expect(fileProblem({ name: 'a.avi', type: '', size: 10 }, none)).toBe('type');
  });
  it('refuses files over the size limit, over the total space and past the count', () => {
    expect(fileProblem({ name: 'a.mp4', type: 'video/mp4', size: MAX_BYTES + 1 }, none)).toBe('size');
    expect(fileProblem({ name: 'a.mp4', type: 'video/mp4', size: MAX_BYTES }, none)).toBeNull();
    expect(fileProblem({ name: 'a.mp4', type: 'video/mp4', size: 20e6 }, { bytes: 240 * 1024 * 1024, count: 3 })).toBe('total');
    expect(fileProblem({ name: 'a.mp4', type: 'video/mp4', size: 10 }, { bytes: 0, count: 30 })).toBe('count');
  });
  it('checks the length read from the video', () => {
    expect(clipProblem(30, 720, 1280)).toBeNull();
    expect(clipProblem(90, 720, 1280)).toBeNull();
    expect(clipProblem(90.4, 720, 1280)).toBeNull();
    expect(clipProblem(91, 720, 1280)).toBe('long');
    expect(clipProblem(Number.NaN, 720, 1280)).toBe('unreadable');
    expect(clipProblem(Infinity, 720, 1280)).toBe('unreadable');
    expect(clipProblem(0, 720, 1280)).toBe('unreadable');
    expect(clipProblem(5, 0, 0)).toBe('unreadable');
  });
  it('tells vertical from horizontal', () => {
    expect(shapeOf(1080, 1920)).toBe('vertical');
    expect(shapeOf(1080, 1350)).toBe('vertical');
    expect(shapeOf(1000, 1000)).toBe('square');
    expect(shapeOf(1920, 1080)).toBe('horizontal');
  });
  it('grabs the cover a tenth in, at least half a second, never past the end', () => {
    expect(coverTime(30)).toBe(3);
    expect(coverTime(2)).toBe(0.5);
    expect(coverTime(0.3)).toBeCloseTo(0.2);
    expect(coverTime(Number.NaN)).toBe(0);
  });
});

describe('outbound links', () => {
  it('keeps TikTok and Instagram video links only, normalised', () => {
    expect(socialLink('https://www.tiktok.com/@lak.store/video/7312345678901234567?is_from_webapp=1')).toEqual({ kind: 'tiktok', url: 'https://www.tiktok.com/@lak.store/video/7312345678901234567' });
    expect(socialLink('vm.tiktok.com/ZSabc123/')?.kind).toBe('tiktok');
    expect(socialLink('https://instagram.com/reel/C1a2B3c4D5e')).toEqual({ kind: 'instagram', url: 'https://www.instagram.com/reel/C1a2B3c4D5e/' });
    expect(socialLink('https://www.instagram.com/p/Cx_9-a/')?.kind).toBe('instagram');
    expect(socialLink('https://www.tiktok.com/@lak.store')).toBeNull();
    expect(socialLink('https://evil.com/tiktok.com/@a/video/1')).toBeNull();
    expect(socialLink('javascript:alert(1)')).toBeNull();
    expect(socialLink('')).toBeNull();
  });
});

describe('tagging, order and validation', () => {
  it('tags up to four products and refuses a fifth', () => {
    let t: string[] = [];
    for (const p of ['a', 'b', 'c', 'd', 'e']) t = toggleProduct(t, p);
    expect(t).toEqual(['a', 'b', 'c', 'd']);
    expect(toggleProduct(t, 'b')).toEqual(['a', 'c', 'd']);
  });
  it('moves videos up and down within bounds', () => {
    expect(moveVideo(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveVideo(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveVideo(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveVideo(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });
  it('reports issues per video; too many products and a bad link block saving', () => {
    const sells = (id: string) => id !== 'gone';
    const has = (id: string) => id !== 'nofile';
    expect(videoIssues(vid('a'), sells, has)).toEqual([]);
    expect(videoIssues(vid('a', []), sells, has)).toEqual(['no-products']);
    expect(videoIssues(vid('a', ['p1', 'gone']), sells, has)).toEqual(['gone']);
    expect(videoIssues(vid('a', ['1', '2', '3', '4', '5']), sells, has)).toContain('too-many');
    expect(videoIssues(vid('a', ['p1'], { link: 'https://x.com/a' }), sells, has)).toEqual(['bad-link']);
    expect(videoIssues(vid('nofile'), sells, has)).toEqual(['missing-file']);
    const s: VideoSettings = { ...VIDEO_DEFAULTS, videos: [vid('a', [])] };
    expect(videoProblems(s, sells, has)).toEqual([]);
    expect(videoProblems({ ...s, videos: [vid('a', ['p1'], { link: 'nope' })] }, sells, has)).toEqual(['video']);
    expect(videoProblems({ ...s, home: false, product: false, listing: false }, sells, has)).toEqual(['where']);
  });
  it('shows the right videos per placement, without hidden, fileless or deleted products', () => {
    const s: VideoSettings = { ...VIDEO_DEFAULTS, listing: false, videos: [vid('a', ['p1', 'p2']), vid('b', ['p2'], { on: false }), vid('c', ['p3']), vid('nofile'), vid('d', [])] };
    const opts = { sells: (id: string) => id !== 'p2', hasFile: (id: string) => id !== 'nofile' };
    const home = videosFor(s, 'home', opts);
    expect(home.map((v) => v.id)).toEqual(['a', 'c', 'd']);
    expect(home[0].products).toEqual(['p1']);
    expect(videosFor(s, 'product', { ...opts, productId: 'p3' }).map((v) => v.id)).toEqual(['c']);
    expect(videosFor(s, 'product', { ...opts, productId: 'p2' })).toEqual([]);
    expect(videosFor(s, 'listing', opts)).toEqual([]);
  });
});

describe('story navigation', () => {
  it('steps forward and back; past the last closes, before the first stays', () => {
    expect(step(0, 3, 1)).toBe(1);
    expect(step(2, 3, 1)).toBeNull();
    expect(step(0, 3, -1)).toBe(0);
    expect(step(2, 3, -1)).toBe(1);
    expect(step(0, 0, 1)).toBeNull();
  });
  it('reads swipes in the reading direction; down closes; small moves do nothing', () => {
    expect(swipeAction(-80, 5, false)).toBe('next');
    expect(swipeAction(80, 5, false)).toBe('prev');
    expect(swipeAction(80, 5, true)).toBe('next');
    expect(swipeAction(-80, 5, true)).toBe('prev');
    expect(swipeAction(10, 120, false)).toBe('close');
    expect(swipeAction(10, -120, false)).toBeNull();
    expect(swipeAction(30, 0, false)).toBeNull();
    expect(swipeAction(60, 70, false)).toBeNull();
  });
  it('maps taps to back / pause / forward by side and direction', () => {
    expect(tapAction(10, 300, false)).toBe('prev');
    expect(tapAction(290, 300, false)).toBe('next');
    expect(tapAction(150, 300, false)).toBe('toggle');
    expect(tapAction(10, 300, true)).toBe('next');
    expect(tapAction(290, 300, true)).toBe('prev');
  });
  it('maps keys, flipping arrows in Arabic', () => {
    expect(keyAction('Escape', true)).toBe('close');
    expect(keyAction('ArrowRight', false)).toBe('next');
    expect(keyAction('ArrowLeft', true)).toBe('next');
    expect(keyAction('ArrowRight', true)).toBe('prev');
    expect(keyAction(' ', false)).toBe('toggle');
    expect(keyAction('m', false)).toBe('mute');
    expect(keyAction('x', false)).toBeNull();
  });
  it('computes progress and completion at 95%', () => {
    expect(progressPct(5, 10)).toBe(50);
    expect(progressPct(12, 10)).toBe(100);
    expect(progressPct(1, 0)).toBe(0);
    expect(completed(9.4, 10)).toBe(false);
    expect(completed(9.5, 10)).toBe(true);
  });
});

describe('results', () => {
  it('tallies plays, completions and adds per video and in total', () => {
    let l = EMPTY_LOG;
    l = logEvent(l, 'plays', 'a'); l = logEvent(l, 'plays', 'a'); l = logEvent(l, 'completes', 'a'); l = logEvent(l, 'adds', 'b'); l = logEvent(l, 'plays', 'b');
    const r = videoStats(l, [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    expect(r.plays).toBe(3); expect(r.completes).toBe(1); expect(r.adds).toBe(1);
    expect(r.completion).toBeCloseTo(1 / 3);
    expect(r.rows.find((x) => x.id === 'a')?.completion).toBe(0.5);
    expect(r.rows.find((x) => x.id === 'c')?.completion).toBeNull();
    expect(videoStats(EMPTY_LOG, []).completion).toBeNull();
    expect(EMPTY_LOG.plays).toEqual({});
  });
  it('formats clock times', () => {
    expect(clock(42.4)).toBe('0:42');
    expect(clock(65)).toBe('1:05');
  });
});
