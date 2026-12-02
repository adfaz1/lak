// SEO checker (`#/dashboard/apps/free/seocheck?kind=&item=`): scans live products, served pages and published
// articles, plus custom URLs, and lists problems by impact. Fixable ones carry a suggested value the merchant can
// edit; selected fixes are previewed (before → after) and then written to the products / pages / blog in one go.
import { useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, ExternalLink, SearchCheck, Wand2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link, replace, useRoute } from '../../../../core/router';
import { createStore } from '../../../../core/store';
import { currentActor, logAction, productsStore, settingsStore } from '../../../merchant/stores';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, Ref, cn, useTx, type Tone } from '../../../../ds/ui';
import { Alert, BulkBar, Checkbox, FilterChip, Input, Modal, Pagination, Textarea, useToast } from '../../../../ds/kit';
import { useUnsaved } from '../../unsaved';
import { blogStore, contentStore, redirectsStore } from '../../storefront/state';
import { useRCtx } from '../../storefront/redirect-ctx';
import { health } from '../../storefront/redirects-model';
import { isServed } from '../../storefront/content';
import { postServed } from '../../storefront/blog-model';
import { freeAppsStore, saveAppSettings, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { AppStates } from './store-kit';
import { Stat, Stats } from './integrations-ui';
import {
  ISSUE_KINDS, SEO_DEFAULTS, applyToProducts, applyToSeoL, fixable, proposalError, scan, score,
  type Issue, type IssueKind, type ItemKind, type SeoInput, type SeoSettings,
} from './seocheck-model';

const editsStore = createStore.key('dashboard.freeApps.seocheck.edits')<{ picked: string[]; values: Record<string, string> }>(() => ({ picked: [], values: {} }));

const PER = 12;
const KIND: Record<IssueKind, { ar: string; en: string; tone: Tone }> = {
  noTitle: { ar: 'عنوان ناقص', en: 'Missing title', tone: 'red' },
  dupTitle: { ar: 'عنوان مكرر', en: 'Duplicate title', tone: 'red' },
  redirect: { ar: 'تحويل معطّل', en: 'Broken redirect', tone: 'red' },
  noDesc: { ar: 'وصف ناقص', en: 'Missing description', tone: 'amber' },
  longTitle: { ar: 'عنوان طويل', en: 'Title too long', tone: 'amber' },
  noAlt: { ar: 'صورة بلا نص بديل', en: 'Image without alt text', tone: 'amber' },
  longDesc: { ar: 'وصف طويل', en: 'Description too long', tone: 'gray' },
};
const ITEM: Record<ItemKind, { ar: string; en: string }> = { product: { ar: 'منتج', en: 'Product' }, page: { ar: 'صفحة', en: 'Page' }, post: { ar: 'مقال', en: 'Article' } };

function useSeoInput(): SeoInput {
  const products = productsStore.use();
  const content = contentStore.use();
  const blog = blogStore.use();
  const redirects = redirectsStore.use();
  const ctx = useRCtx();
  const st = settingsStore.use();
  return useMemo(() => {
    const now = Date.now();
    return {
      products,
      pages: content.pages.map((p) => ({ id: p.id, slug: p.slug, served: isServed(p), title: (p.live ?? p.draft).title, seo: p.seo, body: (p.live ?? p.draft).body })),
      posts: blog.posts.map((p) => { const c = p.live ?? p.draft; return { id: p.id, slug: p.slug, served: blog.settings.on && postServed(p, now), title: c.title, seo: p.seo, excerpt: c.excerpt, body: c.body }; }),
      redirects: redirects.map((r) => ({ id: r.id, from: r.from, health: health(r, redirects, ctx) })),
      storeName: st.store.name,
      langs: st.storeLangs ?? { ar: true, en: true },
    };
  }, [products, content, blog, redirects, ctx, st]);
}

const editHref = (i: Issue) =>
  i.kind === 'redirect' ? link('/dashboard/storefront/redirects', { q: i.current })
    : i.item === 'product' ? link(`/dashboard/products/${i.id}`)
      : i.item === 'page' ? link(`/dashboard/storefront/pages/${i.id}`) : link(`/dashboard/storefront/blog/${i.id}`);

export default function SeoCheck({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const route = useRoute();
  const input = useSeoInput();
  const issues = useMemo(() => scan(input), [input]);
  const sc = score(input, issues);
  const saved = settingsOf<SeoSettings>(freeAppsStore.use(), id, SEO_DEFAULTS);
  const edits = editsStore.use();
  const [confirm, setConfirm] = useState(false);

  const kindF = (route.query.get('kind') ?? '') as IssueKind | '';
  const itemF = (route.query.get('item') ?? '') as ItemKind | '';
  const setQ = (patch: Record<string, string | undefined>) => replace(link('/dashboard/apps/free/seocheck', { kind: kindF || undefined, item: itemF || undefined, page: undefined, ...patch }));
  const filtered = issues.filter((i) => (!kindF || i.kind === kindF) && (!itemF || i.item === itemF));
  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const page = Math.min(pages, Math.max(1, Number(route.query.get('page')) || 1));
  const shown = filtered.slice((page - 1) * PER, page * PER);

  const valueOf = (i: Issue) => edits.values[i.key] ?? i.proposal ?? '';
  const live = new Set(issues.map((i) => i.key));
  const picked = edits.picked.filter((k) => live.has(k));
  const pickedIssues = issues.filter((i) => picked.includes(i.key));
  const bad = pickedIssues.filter((i) => proposalError(i, valueOf(i)));
  const dirty = picked.length > 0 || Object.keys(edits.values).some((k) => live.has(k));
  useUnsaved(dirty, { ar: 'إصلاحات SEO لم تُطبَّق', en: 'SEO fixes not applied' });

  const pick = (k: string, on: boolean) => editsStore.set((e) => ({ ...e, picked: on ? [...new Set([...e.picked, k])] : e.picked.filter((x) => x !== k) }));
  const setVal = (k: string, v: string) => editsStore.set((e) => ({ ...e, values: { ...e.values, [k]: v } }));
  const clear = () => editsStore.set({ picked: [], values: {} });

  const counts = Object.fromEntries(ISSUE_KINDS.map((k) => [k, issues.filter((i) => i.kind === k).length])) as Record<IssueKind, number>;
  const fixedTotal = saved.history.reduce((s, h) => s + h.count, 0);
  const scanned = input.products.filter((p) => p.status === 'active' && p.channels.online).length + input.pages.filter((p) => p.served).length + input.posts.filter((p) => p.served).length;

  const apply = () => {
    const fixes = pickedIssues.map((issue) => ({ issue, value: valueOf(issue) }));
    productsStore.set((ps) => applyToProducts(ps, fixes));
    contentStore.set((c) => ({ ...c, pages: applyToSeoL(c.pages, 'page', fixes) }));
    blogStore.set((b) => ({ ...b, posts: applyToSeoL(b.posts, 'post', fixes) }));
    const kinds: Partial<Record<IssueKind, number>> = {};
    fixes.forEach((f) => { kinds[f.issue.kind] = (kinds[f.issue.kind] ?? 0) + 1; });
    saveAppSettings(id, { history: [{ at: new Date().toISOString(), by: currentActor().name, count: fixes.length, kinds }, ...saved.history].slice(0, 20) });
    logAction('apps', { ar: `طبّق ${fixes.length} إصلاحًا لمحركات البحث`, en: `Applied ${fixes.length} SEO fixes` }, { target: id });
    clear(); setConfirm(false);
    toast({ tone: 'ok', text: tx('طُبّقت الإصلاحات وتظهر في المتجر الآن', 'Fixes applied; they show in the store now') });
  };

  return (
    <div className="space-y-4">
      <Card aria-labelledby="seo-res">
        <CardHeader id="seo-res" title={tx('النتائج', 'Results')} hint={<InfoHint>{tx('من منتجاتك وصفحاتك ومقالاتك الحالية. الدرجة = نسبة العناصر الخالية من المشكلات.', 'From your current products, pages and articles. Score = share of items with no problem.')}</InfoHint>} />
        <div className="px-5 pb-5">
          <Stats>
            <Stat label={tx('درجة SEO', 'SEO score')} value={`${sc}%`} tone={sc >= 80 ? 'ok' : sc < 50 ? 'bad' : undefined} />
            <Stat label={tx('مشكلات', 'Issues')} value={issues.length} tone={issues.length ? 'bad' : 'ok'} />
            <Stat label={tx('عناصر فُحصت', 'Items scanned')} value={scanned} hint={tx('المنتجات المنشورة أونلاين والصفحات والمقالات المنشورة', 'Products live online, published pages and articles')} />
            <Stat label={tx('أُصلح بالتطبيق', 'Fixed by the app')} value={fixedTotal} />
          </Stats>
        </div>
      </Card>

      <Card aria-labelledby="seo-list">
        <CardHeader id="seo-list" title={tx('المشكلات مرتبة بالأثر', 'Issues by impact')} hint={tx('حدّد ما تريد إصلاحه وعدّل الاقتراح إن شئت، ثم عاين قبل التطبيق.', 'Pick what to fix, edit the suggestion if you like, then preview before applying.')} />
        <div className="space-y-3 px-5 pb-5">
          <div className="flex flex-wrap gap-2">
            <FilterChip label={tx('المشكلة', 'Issue')} value={kindF} onChange={(v) => setQ({ kind: v || undefined })} options={ISSUE_KINDS.filter((k) => counts[k]).map((k) => ({ value: k, label: `${KIND[k][lang]} (${counts[k]})` }))} />
            <FilterChip label={tx('النوع', 'Type')} value={itemF} onChange={(v) => setQ({ item: v || undefined })} options={(['product', 'page', 'post'] as ItemKind[]).map((k) => ({ value: k, label: ITEM[k][lang] }))} />
          </div>
          {picked.length > 0 && (
            <BulkBar count={picked.length} scope={tx('إصلاحات ستُكتب في المنتجات والصفحات والمقالات', 'Fixes written to products, pages and articles')} onClear={clear}>
              <Button size="sm" onClick={() => setConfirm(true)} disabled={bad.length > 0}><Wand2 className="size-4" aria-hidden="true" />{tx('عاين وطبّق', 'Preview & apply')}</Button>
            </BulkBar>
          )}
          {bad.length > 0 && <Alert tone="warn" title={tx('صحّح القيم المعلّمة قبل التطبيق', 'Fix the marked values before applying')} />}
          {!issues.length ? (
            <EmptyState icon={<CheckCircle2 className="size-6" aria-hidden="true" />} title={tx('لا مشكلات. متجرك جاهز لمحركات البحث', 'No issues. Your store is search-ready')} />
          ) : !shown.length ? (
            <EmptyState icon={<SearchCheck className="size-6" aria-hidden="true" />} title={tx('لا نتائج بهذا الفلتر', 'Nothing matches this filter')} action={<Button variant="secondary" onClick={() => setQ({ kind: undefined, item: undefined })}>{tx('امسح الفلاتر', 'Clear filters')}</Button>} />
          ) : (
            <div className="overflow-hidden rounded-xl border border-border"><ul className="divide-y divide-border">
              {shown.map((i) => <Row key={i.key} i={i} on={picked.includes(i.key)} value={valueOf(i)} onPick={(v) => pick(i.key, v)} onValue={(v) => { setVal(i.key, v); if (!picked.includes(i.key)) pick(i.key, true); }} />)}
            </ul><Pagination page={page} pages={pages} total={filtered.length} hrefFor={(n) => link('/dashboard/apps/free/seocheck', { kind: kindF || undefined, item: itemF || undefined, page: n > 1 ? String(n) : undefined })} /></div>
          )}
          {issues.some(fixable) && !picked.length && (
            <Button variant="secondary" onClick={() => editsStore.set((e) => ({ ...e, picked: filtered.filter(fixable).map((i) => i.key) }))}><Wand2 className="size-4" aria-hidden="true" />{tx(`حدّد كل القابل للإصلاح (${filtered.filter(fixable).length})`, `Select all fixable (${filtered.filter(fixable).length})`)}</Button>
          )}
        </div>
      </Card>

      <Card aria-labelledby="seo-hist">
        <CardHeader id="seo-hist" title={tx('سجل الإصلاحات', 'Fix history')} />
        <div className="px-5 pb-5">
          {!saved.history.length ? <p className="text-sm text-muted">{tx('لم تطبّق إصلاحات بعد.', 'No fixes applied yet.')}</p> : (
            <ul className="divide-y divide-border rounded-xl border border-border text-sm">
              {saved.history.map((h, n) => (
                <li key={n} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                  <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
                  <span className="text-fg">{tx(`${h.count} إصلاحًا`, `${h.count} fixes`)}</span>
                  <span className="text-xs text-muted">{Object.entries(h.kinds).map(([k, v]) => `${KIND[k as IssueKind][lang]} ${v}`).join(' · ')}</span>
                  <span className="ms-auto text-xs text-muted">{h.by} · <Ref>{h.at.slice(0, 16).replace('T', ' ')}</Ref></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {confirm && (
        <Modal size="lg" title={tx(`تطبيق ${pickedIssues.length} إصلاحًا`, `Apply ${pickedIssues.length} fixes`)} description={tx('تُكتب القيم الجديدة فورًا في المتجر. يمكنك تعديلها لاحقًا من صفحة كل عنصر.', 'New values go live in the store at once. You can edit them later from each item’s page.')} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={apply}><Wand2 className="size-4" aria-hidden="true" />{tx('طبّق الإصلاحات', 'Apply fixes')}</Button></>}>
          <ul className="max-h-[50vh] space-y-3 overflow-y-auto text-sm">
            {pickedIssues.map((i) => (
              <li key={i.key} className="rounded-xl border border-border p-3">
                <p className="flex flex-wrap items-center gap-2 font-medium text-fg"><Badge tone={KIND[i.kind].tone}>{KIND[i.kind][lang]}</Badge><span className="min-w-0 break-words">{i.name[lang] || i.name.ar || i.name.en}</span>{fieldLabel(i, tx)}</p>
                <p className="mt-2 break-words text-xs text-muted"><span className="font-semibold">{tx('قبل: ', 'Before: ')}</span>{beforeOf(i) || tx('(فارغ)', '(empty)')}</p>
                <p className="mt-1 break-words text-xs text-fg"><ArrowLeftRight className="me-1 inline size-3 text-muted" aria-hidden="true" /><span className="font-semibold">{tx('بعد: ', 'After: ')}</span>{valueOf(i)}</p>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}

const beforeOf = (i: Issue) => (i.kind === 'noTitle' || i.kind === 'noDesc' ? '' : i.kind === 'noAlt' ? '' : i.current);
function fieldLabel(i: Issue, tx: (a: string, e: string) => string) {
  const f = i.field;
  if (!f) return null;
  const name = f.f === 'title' ? tx('عنوان SEO', 'SEO title') : f.f === 'desc' ? tx('وصف SEO', 'SEO description') : tx('نص بديل للصورة', 'Image alt text');
  const lng = 'lang' in f && f.lang ? (f.lang === 'ar' ? tx(' · عربي', ' · Arabic') : tx(' · إنجليزي', ' · English')) : '';
  return <span className="text-xs font-normal text-muted">{name}{lng}</span>;
}

function Row({ i, on, value, onPick, onValue }: { i: Issue; on: boolean; value: string; onPick: (v: boolean) => void; onValue: (v: string) => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const can = fixable(i);
  const err = on ? proposalError(i, value) : null;
  const long = i.field?.f === 'desc';
  const why: Record<IssueKind, string> = {
    noTitle: tx('يعرض Google اسمًا عشوائيًا بدل عنوان مقصود.', 'Google shows a random name instead of a chosen title.'),
    dupTitle: tx(`العنوان «${i.current}» مستخدم في أكثر من مكان؛ اجعله مميزًا من صفحة العنصر.`, `“${i.current}” is used more than once; make it unique on the item’s page.`),
    redirect: i.redirect?.health === 'loop' ? tx('التحويل يدور في حلقة ولا يصل لصفحة.', 'The redirect loops and never reaches a page.') : i.redirect?.health === 'chain' ? tx('سلسلة تحويلات تبطئ الوصول؛ وجّهه للوجهة النهائية.', 'A chain of redirects slows visitors; point it at the final page.') : tx('الوجهة لم تعد موجودة أو منشورة.', 'The destination no longer exists or isn’t published.'),
    noDesc: tx('بدون وصف يقتطع Google نصًا من الصفحة.', 'Without one, Google takes text from the page.'),
    longTitle: tx(`${i.current.length} حرفًا؛ يُقص بعد ٦٠.`, `${i.current.length} characters; cut after 60.`),
    noAlt: tx(`الصورة «${i.current}» بلا وصف لقارئات الشاشة وبحث الصور.`, `Image “${i.current}” has no text for screen readers and image search.`),
    longDesc: tx(`${i.current.length} حرفًا؛ يُقص بعد ١٦٠.`, `${i.current.length} characters; cut after 160.`),
  };
  return (
    <li className={cn('flex gap-3 px-4 py-3', on && 'bg-brand-500/[.04]')}>
      <span className="pt-0.5">{can ? <Checkbox label={tx(`إصلاح ${KIND[i.kind][lang]}: ${i.name[lang]}`, `Fix ${KIND[i.kind][lang]}: ${i.name[lang]}`)} checked={on} onChange={onPick} /> : <span className="block size-[18px]" aria-hidden="true" />}</span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={KIND[i.kind].tone}>{KIND[i.kind][lang]}</Badge>
          <span className="text-xs text-muted">{i.kind === 'redirect' ? tx('رابط مخصص', 'Custom URL') : ITEM[i.item][lang]}</span>
          <span className="min-w-0 break-words font-medium text-fg">{i.kind === 'redirect' ? <Ref>{i.current}</Ref> : i.name[lang] || i.name.ar || i.name.en}</span>
          {fieldLabel(i, tx)}
          <a href={editHref(i)} className="ms-auto inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">{i.kind === 'redirect' ? tx('افتح الروابط المخصصة', 'Open custom URLs') : tx('افتح', 'Open')}<ExternalLink className="size-3" aria-hidden="true" /></a>
        </div>
        <p className="text-xs text-muted">{why[i.kind]}</p>
        {can && !on && <p className="break-words text-xs text-fg"><span className="font-semibold text-muted">{tx('الاقتراح: ', 'Suggestion: ')}</span>{value}</p>}
        {can && on && (
          <div>
            <label className="sr-only" htmlFor={`fx-${i.key}`}>{tx('القيمة المقترحة', 'Suggested value')}</label>
            {long
              ? <Textarea id={`fx-${i.key}`} dir="auto" rows={2} className="min-h-16 text-sm" value={value} aria-invalid={!!err || undefined} onChange={(e) => onValue(e.target.value)} />
              : <Input id={`fx-${i.key}`} dir="auto" value={value} aria-invalid={!!err || undefined} onChange={(e) => onValue(e.target.value)} />}
            <p className={cn('mt-1 text-xs tabular-nums', err ? 'text-red-700 dark:text-red-400' : 'text-muted')}>
              {err === 'empty' ? tx('اكتب قيمة', 'Enter a value') : err === 'long' ? tx('أطول من الحد', 'Longer than the limit') : tx(`مقترح من بيانات العنصر · ${value.trim().length} حرفًا`, `Suggested from the item’s own text · ${value.trim().length} chars`)}
            </p>
          </div>
        )}
        {!can && i.field && !i.proposal && i.kind !== 'dupTitle' && <p className="text-xs text-amber-800 dark:text-amber-300">{tx('لا نص في العنصر نقترح منه؛ اكتبه من صفحته.', 'The item has no text to suggest from; write it on its page.')}</p>}
      </div>
    </li>
  );
}
