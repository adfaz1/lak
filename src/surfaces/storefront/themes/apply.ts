// "Try on my store": what applying a theme does to the merchant's DRAFT (never the live store). Pure functions,
// shared by the dashboard theme store and the live preview iframe so both show exactly the same result.
import type { L, Lang } from '../../../core/lang';
import type { Section, StoreIdentity, ThemeState } from '../../merchant/workspace';
import { draftIdentity, nextSectionId } from '../../dashboard/storefront/identity';
import { splitThemeKind, themeKindOf, type HomeOrderEntry, type ThemeMeta } from './contract';
import { BASE_ID } from './registry';

/** The draft identity a theme produces: its accent, identity hints and id; logo, favicon and share image are kept. */
export function themeIdentity(meta: ThemeMeta, cur: StoreIdentity): StoreIdentity {
  const next: StoreIdentity = { ...cur, accent: meta.tokens.accent, ...meta.identity, theme: meta.id };
  if (meta.id === BASE_ID) delete next.theme; // base = absent, the same as stores saved before themes existed
  return next;
}

const rankOf = (order: HomeOrderEntry[], themeId: string) => (s: Section) => {
  const key: HomeOrderEntry = s.kind === 'theme' ? (splitThemeKind(s.themeKind)?.theme === themeId ? `theme:${splitThemeKind(s.themeKind)!.kind}` : 'theme:\u0000') : s.kind;
  const i = order.indexOf(key);
  return i < 0 ? order.length : i;
};
/** Sections in the theme's home order (stable; kinds it does not list keep their relative order after). */
export function orderByTheme(sections: Section[], meta: Pick<ThemeMeta, 'id' | 'homeOrder'>): Section[] {
  if (!meta.homeOrder?.length) return sections;
  const rank = rankOf(meta.homeOrder, meta.id);
  return sections.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map((x) => x.s);
}

/** Does this section show under the given theme? Built-in kinds always; theme sections only under their own theme. */
export const sectionShowsIn = (s: Section, themeId: string) => s.kind !== 'theme' || splitThemeKind(s.themeKind)?.theme === themeId;

export interface ApplyPlan {
  next: ThemeState;
  /** Theme sections added to the draft. */
  added: Section[];
  /** Sections from another theme that stay in the draft but will not show under this theme. */
  dormant: Section[];
  /** Number of sections whose position changed. */
  moved: number;
}

/** Apply a theme to the draft: identity (accent, hints, theme id), its missing sections, and its home order. */
export function planApply(t: ThemeState, meta: ThemeMeta): ApplyPlan {
  const identity = themeIdentity(meta, draftIdentity(t));
  let draft = t.draft;
  const added: Section[] = [];
  let probe: ThemeState = t;
  for (const [kind, sm] of Object.entries(meta.sections ?? {})) {
    if (sm.addOnApply === false) continue;
    const tk = themeKindOf(meta.id, kind);
    if (draft.some((s) => s.kind === 'theme' && s.themeKind === tk)) continue;
    const sec: Section = {
      id: nextSectionId(probe), kind: 'theme', themeKind: tk, visible: true, heading: sm.defaults.heading.ar,
      ...(sm.defaults.body ? { body: sm.defaults.body.ar } : {}), ...(sm.defaults.link ? { link: sm.defaults.link } : {}),
      ...(sm.defaults.image ? { image: sm.defaults.image } : {}), ...(sm.defaults.source ? { source: sm.defaults.source } : {}),
    };
    draft = [...draft, sec];
    added.push(sec);
    probe = { ...probe, draft };
  }
  const ordered = orderByTheme(draft, meta);
  const moved = ordered.filter((s, i) => t.draft[i]?.id !== s.id && !added.includes(s)).length;
  const dormant = ordered.filter((s) => !sectionShowsIn(s, meta.id));
  return { next: { ...t, draft: ordered, draftIdentity: identity }, added, dormant, moved };
}
export const applyTheme = (t: ThemeState, meta: ThemeMeta): ThemeState => planApply(t, meta).next;

/**
 * The words of a theme section in the shopper's language: the theme's own default text is translated; anything the
 * merchant typed is shown as written.
 */
export function themeSectionText(s: Pick<Section, 'heading' | 'body' | 'themeKind'>, meta: ThemeMeta | undefined, lang: Lang): { heading: string; body?: string } {
  const sm = meta?.sections?.[splitThemeKind(s.themeKind)?.kind ?? ''];
  const tr = (v: string | undefined, d: L | undefined) => (v !== undefined && d && v.trim() === d.ar ? d[lang] : v);
  return { heading: tr(s.heading, sm?.defaults.heading) ?? s.heading, body: tr(s.body, sm?.defaults.body) };
}
