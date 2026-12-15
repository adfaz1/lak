import { describe, expect, it } from 'vitest';
import { identityFixture, publishTheme, rollbackTheme, themeFixture, type ThemeState } from '../../merchant/workspace';
import { storeCss } from '../theme';
import {
  AFTER_PARTS, PRODUCT_PARTS, designProblems, listingOf, metaProblems, productLayoutOf, splitThemeKind, themeKindOf, type ThemeMeta,
} from './contract';
import { FONTS, FONT_IDS, isFontId } from './fonts';
import { BASE_ID, loadTheme, metaById, themeIdOf, themeMetas, themeName } from './registry';
import { applyTheme, orderByTheme, planApply, sectionShowsIn, themeIdentity, themeSectionText } from './apply';
import { previewHref, previewKey, previewState, readPreview } from './preview';
import { GRID_CSS, SCOPE, columnVars, contrastProblems, fontsFor, themeCss } from './tokens';

const m = (id: string) => metaById(id)!;
const good: ThemeMeta = {
  id: 'demo', name: { ar: 'تجربة', en: 'Demo' }, tagline: { ar: 'سطر', en: 'Line' }, sectors: ['general'],
  features: [{ ar: 'أ', en: 'a' }, { ar: 'ب', en: 'b' }, { ar: 'ج', en: 'c' }], tokens: { accent: '#1f5f4a' },
};

describe('theme contract', () => {
  it('accepts a minimal valid meta', () => expect(metaProblems(good, 'demo')).toEqual([]));
  it('catches bad ids, folders, sectors, fonts, features and orders', () => {
    const bad = (p: Partial<ThemeMeta>) => metaProblems({ ...good, ...p } as ThemeMeta, 'demo');
    expect(bad({ id: 'Demo' }).join()).toMatch(/id/);
    expect(metaProblems(good, 'other').join()).toMatch(/folder/);
    expect(bad({ sectors: ['cars' as never] }).join()).toMatch(/sectors/);
    expect(bad({ features: good.features.slice(0, 2) }).join()).toMatch(/features/);
    expect(bad({ tokens: { accent: 'red' } }).join()).toMatch(/accent/);
    expect(bad({ tokens: { accent: '#1f5f4a', fonts: { heading: 'comic' as never, body: 'plex' } } }).join()).toMatch(/fonts/);
    expect(bad({ tokens: { accent: '#1f5f4a', fonts: { heading: 'plex', body: 'lalezar' } } }).join()).toMatch(/headings only/);
    expect(bad({ product: { order: ['header'] as never } }).join()).toMatch(/product.order/);
    expect(bad({ homeOrder: ['hero', 'theme:nope'] }).join()).toMatch(/unknown theme section/);
    expect(bad({ homeOrder: ['carousel' as never] }).join()).toMatch(/unknown kind/);
  });
  it('fills listing and product layouts from the base', () => {
    expect(listingOf({ listing: { filters: 'drawer' } as never }).columns.base).toBe(2);
    expect(productLayoutOf({}).order).toEqual([...PRODUCT_PARTS]);
    expect(productLayoutOf({}).after).toEqual([...AFTER_PARTS]);
  });
  it('round-trips theme section kinds', () => {
    expect(splitThemeKind(themeKindOf('majalla', 'story'))).toEqual({ theme: 'majalla', kind: 'story' });
    expect(splitThemeKind(undefined)).toBeNull();
  });
  it('every curated font is a known id with a loader', () => {
    for (const id of FONT_IDS) expect(isFontId(id) && typeof FONTS[id].stack).toBe('string');
  });
});

describe('theme registry', () => {
  it('finds base and the three ported presets, base first', () => {
    const ids = themeMetas().map((t) => t.id);
    expect(ids[0]).toBe(BASE_ID);
    expect(ids).toEqual(expect.arrayContaining(['souq', 'majalla', 'asas']));
  });
  it('every meta is valid and readable in both modes', () => {
    for (const t of themeMetas()) {
      expect(metaProblems(t, t.id), t.id).toEqual([]);
      expect(contrastProblems(t.tokens), t.id).toEqual([]);
    }
  });
  it('every design loads and matches its meta', async () => {
    for (const t of themeMetas()) {
      const d = await loadTheme(t.id);
      expect(d.id).toBe(t.id);
      expect(designProblems(d), t.id).toEqual([]);
    }
  }, 60_000);
  it('identity migration: absent or unknown theme is the base design', () => {
    expect(themeIdOf(undefined)).toBe(BASE_ID);
    expect(themeIdOf(identityFixture())).toBe(BASE_ID);
    expect(themeIdOf({ theme: 'removed-theme' })).toBe(BASE_ID);
    expect(themeIdOf({ theme: 'souq' })).toBe('souq');
    expect(themeName(undefined, 'en')).toBe(m(BASE_ID).name.en);
  });
  it('an unknown theme loads as base', async () => expect((await loadTheme('nope')).id).toBe(BASE_ID));
});

describe('applying a theme (draft only)', () => {
  it('sets the theme in the draft identity and keeps the logo; base removes it', () => {
    const cur = { ...identityFixture(), logo: 'logo.png' };
    const s = themeIdentity(m('souq'), cur);
    expect(s).toMatchObject({ theme: 'souq', accent: m('souq').tokens.accent, logo: 'logo.png' });
    expect('theme' in themeIdentity(m(BASE_ID), s)).toBe(false);
  });
  it('never changes the published version', () => {
    const t = themeFixture();
    const next = applyTheme(t, m('majalla'));
    expect(next.published).toBe(t.published);
    expect(next.draftIdentity?.theme).toBe('majalla');
  });
  it('adds the theme sections once, in its home order, and reports dormant ones', () => {
    const t = themeFixture();
    const p = planApply(t, m('majalla'));
    expect(p.added.map((s) => s.themeKind)).toEqual(['majalla:story']);
    expect(p.next.draft.filter((s) => s.kind === 'theme')).toHaveLength(1);
    expect(planApply(p.next, m('majalla')).added).toEqual([]);
    const ids = new Set(t.draft.map((s) => s.id));
    expect(ids.has(p.added[0].id)).toBe(false);
    const back = planApply(p.next, m('souq'));
    expect(back.dormant.map((s) => s.themeKind)).toEqual(['majalla:story']);
    expect(sectionShowsIn(back.dormant[0], 'souq')).toBe(false);
    expect(sectionShowsIn(back.dormant[0], 'majalla')).toBe(true);
    expect(sectionShowsIn(t.draft[0], 'souq')).toBe(true);
  });
  it('orders by homeOrder and keeps unlisted kinds stable', () => {
    const t = themeFixture();
    const kinds = orderByTheme(t.draft, { id: 'x', homeOrder: ['categories', 'hero'] }).map((s) => s.kind);
    expect(kinds.slice(0, 2)).toEqual(['categories', 'hero']);
    expect(kinds.slice(2)).toEqual(['announcement', 'featured', 'offers', 'video', 'newsletter']);
  });
  it('publish and rollback carry the theme id', () => {
    let t: ThemeState = applyTheme(themeFixture(), m('souq'));
    t = publishTheme(t, 'souq');
    expect(t.published.identity?.theme).toBe('souq');
    const souqV = t.published.version;
    t = publishTheme(applyTheme(t, m('asas')), 'asas');
    expect(themeIdOf(t.published.identity)).toBe('asas');
    t = rollbackTheme(t, souqV);
    expect(themeIdOf(t.published.identity)).toBe('souq');
    expect(t.draftIdentity?.theme).toBe('souq');
    t = rollbackTheme(t, 7); // a version saved before themes existed
    expect(themeIdOf(t.published.identity)).toBe(BASE_ID);
  });
  it('translates only the theme default text', () => {
    const meta = m('majalla');
    const sm = meta.sections!.story;
    expect(themeSectionText({ heading: sm.defaults.heading.ar, themeKind: 'majalla:story' }, meta, 'en').heading).toBe(sm.defaults.heading.en);
    expect(themeSectionText({ heading: 'نص التاجر', themeKind: 'majalla:story' }, meta, 'en').heading).toBe('نص التاجر');
  });
});

describe('tokens and preview', () => {
  it('base CSS is exactly today\'s store CSS plus the grid rules', () => {
    const id = identityFixture();
    expect(themeCss(id, m(BASE_ID))).toBe(storeCss(id) + GRID_CSS(SCOPE));
    expect(themeCss(id, m('souq'))).toContain('--sf-h1');
  });
  it('fonts: theme fonts, else the identity font', () => {
    expect(fontsFor(m('souq'), identityFixture())).toContain('cairo');
    expect(fontsFor(undefined, { font: 'naskh' })).toEqual(['noto-naskh']);
  });
  it('column vars fill missing breakpoints upward', () => {
    expect(columnVars({ base: 2, md: 4 })).toEqual({ '--c0': 2, '--c1': 2, '--c2': 4, '--c3': 4, '--c4': 4 });
  });
  it('preview links only work in this tab and render the draft with the theme applied', () => {
    const href = previewHref({ theme: 'souq', source: 'theme', dark: true, page: 'product', productId: 'p2' });
    expect(href.startsWith('#/store/p/p2?')).toBe(true);
    const q = new URLSearchParams(href.split('?')[1]);
    expect(readPreview(q)).toEqual({ source: 'theme', theme: 'souq', dark: true });
    q.set('pv', previewKey() + 'x');
    expect(readPreview(q)).toBeNull();
    const st = previewState(themeFixture(), m('souq'));
    expect(st.published.identity?.theme).toBe('souq');
    expect(st.published.sections.map((x) => x.id)).toEqual(orderByTheme(themeFixture().draft, m('souq')).map((x) => x.id));
    expect(previewState(themeFixture(), undefined).published.sections).toEqual(themeFixture().draft);
  });
});
