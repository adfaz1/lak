// Visitor behaviour (`#/dashboard/apps/free/heatmap?page=&device=`): for a chosen store page, a click map (positions on
// a schematic of the page, not a screenshot), scroll reach at 25/50/75/100%, the most clicked elements, rage and dead
// clicks, and anonymous session trails. Everything comes from real clicks and scrolls recorded in this browser's store
// visits while the app is on (heatmap-store.tsx); settings: sample rate and excluded page kinds.
import { useState } from 'react';
import { ExternalLink, Flame, MousePointerClick, Route as RouteIcon, Trash2, Ban } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link, replace, useRoute } from '../../../../core/router';
import { logAction, productsStore } from '../../../merchant/stores';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, LinkButton, Ref, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Checkbox, Field, Modal, SaveBar, Select, Simulated, useToast } from '../../../../ds/kit';
import { freeAppsStore, isOn, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { AppStates, Stat, Stats, useAppForm } from './integrations-ui';
import { clearHeatmap, heatmapStore } from './heatmap-store';
import {
  HEATMAP_DEFAULTS, PAGE_KINDS, SAMPLES, clickGrid, dur, pageKind, pages, problems, scrollReach, topElements, totals, trails, viewsOf,
  type Device, type HeatmapSettings, type HmData, type PageKind,
} from './heatmap-model';

const KIND: Record<PageKind, [string, string]> = {
  home: ['الرئيسية', 'Home'], listing: ['الأقسام والبحث', 'Categories & search'], product: ['صفحات المنتجات', 'Product pages'], cart: ['الحقيبة', 'Bag'],
  checkout: ['الدفع', 'Checkout'], account: ['حسابي', 'My account'], order: ['تتبع الطلب والإرجاع', 'Order tracking & returns'], content: ['الصفحات والمدونة', 'Pages & blog'], other: ['أخرى', 'Other'],
};

export default function Heatmap({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function usePageName() {
  const { lang } = useLang();
  const products = productsStore.use();
  return (page: string) => {
    const k = pageKind(page);
    if (k === 'product') { const pid = page.split('/')[2]; const p = products.find((x) => x.id.toLowerCase() === pid); return p ? p.name[lang] : page; }
    if (page === '/') return KIND.home[lang === 'ar' ? 0 : 1];
    if (page === '/cart' || page === '/checkout' || page === '/search') return KIND[k][lang === 'ar' ? 0 : 1];
    return page;
  };
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const route = useRoute();
  const apps = freeAppsStore.use();
  const on = isOn(apps, id);
  const saved = settingsOf<HeatmapSettings>(apps, id, HEATMAP_DEFAULTS);
  const f = useAppForm<HeatmapSettings>(id, saved, { ar: 'إعدادات «سلوك الزوار»', en: '“Visitor behaviour” settings' });
  const d = heatmapStore.use();
  const name = usePageName();
  const [confirm, setConfirm] = useState(false);

  const list = pages(d);
  const qPage = route.query.get('page') ?? '';
  const page = list.some((p) => p.page === qPage) ? qPage : list[0]?.page ?? '';
  const qDev = route.query.get('device');
  const device: Device | undefined = qDev === 'phone' || qDev === 'desktop' ? qDev : undefined;
  const setQ = (patch: Record<string, string | undefined>) => replace(link('/dashboard/apps/free/heatmap', { page: page || undefined, device, ...patch }));
  const t = totals(d);

  const save = () => f.commit(f.draft, { ar: `حفظ «سلوك الزوار»: عيّنة ${f.draft.sample}%، استثناء ${f.draft.exclude.length} نوع صفحات`, en: `Saved “Visitor behaviour”: ${f.draft.sample}% sample, ${f.draft.exclude.length} page kinds excluded` });
  const clear = () => {
    clearHeatmap();
    logAction('apps', { ar: `مسح بيانات «سلوك الزوار» (${t.clicks} نقرة، ${t.views} مشاهدة)`, en: `Cleared “Visitor behaviour” data (${t.clicks} clicks, ${t.views} views)` }, { target: id });
    setConfirm(false);
    toast({ tone: 'info', text: tx('مُسحت البيانات. يبدأ التسجيل من جديد مع الزيارات القادمة.', 'Data cleared. Recording starts again with the next visits.') });
  };

  return (
    <div className="space-y-4">
      {!on && <Alert tone="warn" title={tx('التسجيل متوقف', 'Recording is paused')}>{tx('لا تُسجَّل نقرات ولا تمرير حتى تشغّل التطبيق. البيانات السابقة باقية.', 'No clicks or scrolling are recorded until you resume. Earlier data stays.')}</Alert>}
      <Card aria-labelledby="hm-res">
        <CardHeader id="hm-res" title={tx('النتائج', 'Results')} action={<Simulated />}
          hint={<InfoHint>{tx('نقرات وتمرير حقيقيان من زيارات المتجر في هذا المتصفح فقط. في المتجر المنشور تُجمع من زوارك بنسبة العيّنة التي تختارها.', 'Real clicks and scrolling from store visits in this browser only. On the published store they come from your visitors at the sample rate you choose.')}</InfoHint>} />
        <div className="px-5 pb-5">
          <Stats>
            <Stat label={tx('جلسات', 'Sessions')} value={t.sessions} />
            <Stat label={tx('مشاهدات صفحات', 'Page views')} value={t.views} />
            <Stat label={tx('نقرات غاضبة', 'Rage clicks')} value={t.rage} tone={t.rage ? 'bad' : undefined} hint={tx('٣ نقرات أو أكثر خلال ٠٫٧ ثانية في المكان نفسه: الزائر ينتظر استجابة لم تحدث.', '3+ clicks within 0.7 s on the same spot: the visitor expected something that didn’t happen.')} />
            <Stat label={tx('نقرات بلا استجابة', 'Dead clicks')} value={t.dead} tone={t.dead ? 'bad' : undefined} hint={tx('نقرة على عنصر لا يتفاعل (نص أو صورة ليست رابطًا).', 'A click on something that doesn’t respond (text or an image that isn’t a link).')} />
          </Stats>
          <div className="mt-3 flex flex-wrap gap-2">
            <LinkButton size="sm" variant="secondary" href={link('/store')}><ExternalLink className="size-4" aria-hidden="true" />{tx('افتح المتجر وتصفّح', 'Open the store and browse')}</LinkButton>
            {(t.views > 0 || t.clicks > 0) && <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}><Trash2 className="size-4" aria-hidden="true" />{tx('امسح البيانات', 'Clear data')}</Button>}
          </div>
        </div>
      </Card>

      {!list.length ? (
        <Card><EmptyState icon={<MousePointerClick className="size-6" aria-hidden="true" />} title={tx('لا زيارات مسجّلة بعد', 'No visits recorded yet')}
          action={<LinkButton href={link('/store')}>{tx('افتح المتجر', 'Open the store')}</LinkButton>}>
          {on ? tx('افتح متجرك في هذا المتصفح وتنقّل وانقر كما يفعل العميل، ثم ارجع هنا لترى الخريطة.', 'Open your store in this browser, browse and click like a shopper, then come back to see the map.') : tx('شغّل التطبيق أولًا، ثم تصفّح متجرك.', 'Resume the app first, then browse your store.')}
        </EmptyState></Card>
      ) : (
        <>
          <Card className="flex flex-wrap items-end gap-3 p-4">
            <Field label={tx('الصفحة', 'Page')} className="w-full min-w-0 sm:w-auto sm:flex-1 sm:max-w-md">{(p) => (
              <Select {...p} value={page} onChange={(e) => setQ({ page: e.target.value })}>
                {list.map((r) => <option key={r.page} value={r.page}>{name(r.page)} · {tx(`${r.views} مشاهدة، ${r.clicks} نقرة`, `${r.views} views, ${r.clicks} clicks`)}</option>)}
              </Select>
            )}</Field>
            <Segmented label={tx('الجهاز', 'Device')} value={device ?? 'all'} onChange={(v) => setQ({ device: v === 'all' ? undefined : v })}
              options={[{ value: 'all', label: tx('الكل', 'All') }, { value: 'phone', label: tx('جوال', 'Phone') }, { value: 'desktop', label: tx('كمبيوتر', 'Desktop') }]} />
          </Card>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <ClickMap d={d} page={page} device={device} />
            <div className="min-w-0 space-y-4">
              <ScrollCard d={d} page={page} device={device} />
              <TopCard d={d} page={page} device={device} />
            </div>
          </div>
          <ProblemsCard d={d} name={name} />
          <TrailsCard d={d} name={name} />
        </>
      )}

      <Card aria-labelledby="hm-set">
        <CardHeader id="hm-set" title={tx('الإعدادات', 'Settings')} hint={tx('الحقول المكتوبة لا تُسجَّل قيمها أبدًا، والأرقام الطويلة في النصوص تُخفى.', 'Typed values are never recorded, and long numbers in text are masked.')} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          <Field label={tx('نسبة الجلسات المسجّلة', 'Share of sessions recorded')} hint={tx('للمتاجر الكبيرة: عيّنة أصغر تكفي وتخفّف التخزين.', 'For busy stores a smaller sample is enough and stores less.')}>{(p) => (
            <Select {...p} value={String(f.draft.sample)} onChange={(e) => f.set({ sample: Number(e.target.value) as HeatmapSettings['sample'] })}>
              {SAMPLES.map((s) => <option key={s} value={s}>{s}%</option>)}
            </Select>
          )}</Field>
          <fieldset className="min-w-0">
            <legend className="mb-2 text-[13px] font-semibold text-fg">{tx('صفحات لا تُسجَّل', 'Pages not recorded')}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PAGE_KINDS.map((k) => (
                <label key={k} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox label={KIND[k][lang === 'ar' ? 0 : 1]} checked={f.draft.exclude.includes(k)} onChange={(v) => f.set({ exclude: v ? PAGE_KINDS.filter((x) => x === k || f.draft.exclude.includes(x)) : f.draft.exclude.filter((x) => x !== k) })} />
                  <span className="text-fg">{KIND[k][lang === 'ar' ? 0 : 1]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </Card>
      <SaveBar dirty={f.dirty} saving={f.saving} onSave={save} onDiscard={f.discard} />

      {confirm && (
        <Modal title={tx('مسح بيانات سلوك الزوار؟', 'Clear visitor behaviour data?')} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button variant="danger" onClick={clear}><Trash2 className="size-4" aria-hidden="true" />{tx('امسح', 'Clear')}</Button></>}>
          <p className="text-sm text-muted">{tx(`تُحذف ${t.clicks} نقرة و${t.views} مشاهدة صفحة و${t.sessions} جلسة نهائيًا. الإعدادات تبقى.`, `${t.clicks} clicks, ${t.views} page views and ${t.sessions} sessions are deleted for good. Settings stay.`)}</p>
        </Modal>
      )}
    </div>
  );
}

const COLS = 12, ROWS = 24;
function ClickMap({ d, page, device }: { d: HmData; page: string; device?: Device }) {
  const tx = useTx();
  const g = clickGrid(d, page, device, COLS, ROWS);
  const dots = d.clicks.filter((c) => c.page === page && (!device || c.device === device)).slice(-400);
  return (
    <Card aria-labelledby="hm-map">
      <CardHeader id="hm-map" title={tx('خريطة النقر', 'Click map')} hint={<InfoHint>{tx('مواضع النقر على مخطط للصفحة بطولها الكامل (اليسار واليمين كما يراهما الزائر)، وليست لقطة شاشة. الخطوط تبيّن ٢٥ و٥٠ و٧٥٪ من طول الصفحة.', 'Click positions on a schematic of the full page (left and right as the visitor sees them), not a screenshot. Lines mark 25, 50 and 75% of the page height.')}</InfoHint>} />
      <div className="px-5 pb-5">
        {!g.n ? <p className="text-sm text-muted">{tx('لا نقرات على هذه الصفحة بهذا الفلتر.', 'No clicks on this page with this filter.')}</p> : null}
        <div dir="ltr" className={cn('relative mx-auto mt-2 w-full overflow-hidden rounded-xl border border-border bg-surface-2', device === 'phone' ? 'max-w-[200px]' : 'max-w-[300px]')} style={{ aspectRatio: device === 'phone' ? '1 / 2.6' : '1 / 1.7' }} role="img"
          aria-label={tx(`خريطة ${g.n} نقرة`, `Map of ${g.n} clicks`)}>
          {/* Schematic: header band, content blocks, footer band. */}
          <div className="absolute inset-x-0 top-0 h-[5%] border-b border-dashed border-border bg-surface" />
          <div className="absolute inset-x-[8%] top-[9%] h-[22%] rounded-md bg-surface" />
          <div className="absolute inset-x-[8%] top-[35%] grid h-[30%] grid-cols-2 gap-[6%]"><i className="rounded-md bg-surface" /><i className="rounded-md bg-surface" /></div>
          <div className="absolute inset-x-[8%] top-[70%] h-[16%] rounded-md bg-surface" />
          <div className="absolute inset-x-0 bottom-0 h-[8%] border-t border-dashed border-border bg-surface" />
          {g.cells.map((n, i) => n ? <span key={i} className="absolute bg-red-500" style={{ left: `${(i % COLS) * (100 / COLS)}%`, top: `${Math.floor(i / COLS) * (100 / ROWS)}%`, width: `${100 / COLS}%`, height: `${100 / ROWS}%`, opacity: 0.15 + 0.55 * (n / g.max) }} /> : null)}
          {dots.map((c) => <span key={c.id} className={cn('absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-white', c.rage ? 'bg-red-700' : c.dead ? 'bg-amber-500' : 'bg-brand-600')} style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }} />)}
          {[25, 50, 75].map((p) => <span key={p} className="absolute inset-x-0 border-t border-sky-500/60" style={{ top: `${p}%` }}><span className="absolute end-1 -top-3.5 rounded bg-surface/90 px-1 text-[10px] text-muted">{p}%</span></span>)}
        </div>
        <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
          <li className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-brand-600" />{tx('نقرة', 'Click')}</li>
          <li className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-amber-500" />{tx('بلا استجابة', 'Dead')}</li>
          <li className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-red-700" />{tx('غاضبة', 'Rage')}</li>
          <li className="flex items-center gap-1.5"><i className="h-2 w-4 rounded-sm bg-red-500/50" />{tx('كثافة', 'Density')}</li>
        </ul>
      </div>
    </Card>
  );
}

function ScrollCard({ d, page, device }: { d: HmData; page: string; device?: Device }) {
  const tx = useTx();
  const r = scrollReach(d, page, device);
  const n = viewsOf(d, page, device);
  return (
    <Card aria-labelledby="hm-scroll">
      <CardHeader id="hm-scroll" title={tx('عمق التمرير', 'Scroll depth')} hint={<InfoHint>{tx('نسبة مشاهدات الصفحة التي وصلت إلى كل عمق. ١٠٠٪ = وصل إلى ٩٥٪ من الصفحة أو أكثر.', 'Share of page views that reached each depth. 100% = reached 95% of the page or more.')}</InfoHint>} />
      <div className="space-y-2.5 px-5 pb-5">
        {!n ? <p className="text-sm text-muted">{tx('لا مشاهدات بهذا الفلتر.', 'No views with this filter.')}</p> : r.map((x) => (
          <div key={x.at} className="grid grid-cols-[3rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-sm">
            <span className="tabular-nums text-muted">{x.at}%</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.round(x.share * 100)}%` }} /></span>
            <span className="text-end tabular-nums text-fg">{Math.round(x.share * 100)}% <span className="text-xs text-muted">({x.n})</span></span>
          </div>
        ))}
        {n > 0 && <p className="text-xs text-muted">{tx(`من ${n} مشاهدة`, `Of ${n} views`)}</p>}
      </div>
    </Card>
  );
}

function TopCard({ d, page, device }: { d: HmData; page: string; device?: Device }) {
  const tx = useTx();
  const top = topElements(d, page, device);
  return (
    <Card aria-labelledby="hm-top">
      <CardHeader id="hm-top" title={tx('أكثر ما يُنقر', 'Most clicked')} />
      <div className="px-5 pb-5">
        {!top.length ? <p className="text-sm text-muted">{tx('لا نقرات بهذا الفلتر.', 'No clicks with this filter.')}</p> : (
          <ol className="space-y-2 text-sm">
            {top.map((e, i) => (
              <li key={e.label} className="flex items-center gap-3">
                <span className="w-5 text-xs tabular-nums text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-fg">{e.label}</span>
                <span className="tabular-nums text-muted">{e.clicks} · {Math.round(e.share * 100)}%</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Card>
  );
}

function ProblemsCard({ d, name }: { d: HmData; name: (p: string) => string }) {
  const tx = useTx();
  const ps = problems(d);
  return (
    <Card aria-labelledby="hm-prob">
      <CardHeader id="hm-prob" title={tx('أين يتعثر الزوار', 'Where visitors get stuck')} hint={tx('كل الصفحات. ابدأ بالنقرات الغاضبة: عناصر يتوقع الزائر أن تعمل.', 'All pages. Start with rage clicks: things visitors expect to work.')} />
      <div className="px-5 pb-5">
        {!ps.length ? <p className="text-sm text-muted">{tx('لا نقرات غاضبة ولا نقرات بلا استجابة. جيد.', 'No rage or dead clicks. Good.')}</p> : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {ps.slice(0, 20).map((p) => (
              <li key={`${p.kind}${p.page}${p.label}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
                {p.kind === 'rage' ? <Badge tone="red" icon={<Flame className="size-3.5" aria-hidden="true" />}>{tx('غاضبة', 'Rage')}</Badge> : <Badge tone="amber" icon={<Ban className="size-3.5" aria-hidden="true" />}>{tx('بلا استجابة', 'Dead')}</Badge>}
                <span className="min-w-0 flex-1 truncate font-medium text-fg">{p.label}</span>
                <a className="text-xs text-brand-700 hover:underline dark:text-brand-300" href={link('/dashboard/apps/free/heatmap', { page: p.page })}>{name(p.page)}</a>
                <span className="text-xs tabular-nums text-muted">{tx(`${p.count} مرة · ${p.sessions} جلسة`, `${p.count}× · ${p.sessions} session(s)`)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function TrailsCard({ d, name }: { d: HmData; name: (p: string) => string }) {
  const tx = useTx();
  const ts = trails(d);
  const [more, setMore] = useState(false);
  const shown = more ? ts.slice(0, 50) : ts.slice(0, 8);
  return (
    <Card aria-labelledby="hm-trails">
      <CardHeader id="hm-trails" title={tx('مسارات الجلسات', 'Session trails')} hint={tx('جلسات مجهولة الهوية: معرّف عشوائي لكل زيارة، بلا اسم أو جوال.', 'Anonymous sessions: a random id per visit, no name or mobile.')} />
      <div className="px-5 pb-5">
        <ul className="space-y-3">
          {shown.map((s) => (
            <li key={s.sid} className="rounded-xl border border-border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <RouteIcon className="size-4" aria-hidden="true" /><Ref>{s.sid.slice(0, 8)}</Ref>
                <span>{s.device === 'phone' ? tx('جوال', 'Phone') : tx('كمبيوتر', 'Desktop')}</span>
                <span className="tabular-nums">{tx(`${s.steps.length} صفحة`, `${s.steps.length} page(s)`)} · {dur(s.ms)} · {tx(`${s.clicks} نقرة`, `${s.clicks} click(s)`)}</span>
                {s.problems > 0 && <Badge tone="red">{tx(`${s.problems} تعثّر`, `${s.problems} stuck`)}</Badge>}
                <span className="ms-auto tabular-nums">{new Date(s.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <ol className="mt-2 flex flex-wrap items-center gap-1.5">
                {s.steps.map((p, i) => (
                  <li key={i} className="flex min-w-0 items-center gap-1.5">
                    {i > 0 && <span className="text-subtle" aria-hidden="true">{tx('←', '→')}</span>}
                    <span className="max-w-[12rem] truncate rounded-lg bg-surface-2 px-2 py-0.5 text-xs text-fg">{name(p)}</span>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
        {ts.length > 8 && <Button size="sm" variant="ghost" className="mt-3" onClick={() => setMore(!more)}>{more ? tx('أقل', 'Fewer') : tx(`كل الجلسات (${ts.length})`, `All sessions (${ts.length})`)}</Button>}
      </div>
    </Card>
  );
}
