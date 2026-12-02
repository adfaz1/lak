// Store check-up (`#/dashboard/apps/free/health?area=`): every setup check computed from the live store (status,
// payments, shipping, policies, identity, products, verification), failing ones ranked by impact with a link to fix
// each. «Save check-up» records the score so progress shows over time; low-impact checks can be marked not relevant.
import { useMemo } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, EyeOff, RotateCcw, Stethoscope } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link, replace, useRoute } from '../../../../core/router';
import { currentActor, levelsStore, logAction, productsStore, settingsStore, themeStore } from '../../../merchant/stores';
import { verificationStore } from '../../../merchant/verification-store';
import { normPolicy } from '../../../merchant/workspace';
import { available } from '../../../merchant/inventory';
import { skusOf } from '../../../merchant/catalog';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, Ref, cn, useTx, type Tone } from '../../../../ds/ui';
import { FilterChip, useToast } from '../../../../ds/kit';
import { freeAppsStore, saveAppSettings, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { AppStates } from './store-kit';
import { Stat, Stats } from './integrations-ui';
import { AREAS, AREA_LABEL, HEALTH_DEFAULTS, checks, healthScore, ranked, type Area, type Check, type HealthInput, type HealthSettings, type Impact } from './health-model';

const IMPACT: Record<Impact, { ar: string; en: string; tone: Tone }> = {
  3: { ar: 'يوقف البيع', en: 'Blocks sales', tone: 'red' },
  2: { ar: 'يُفقدك مبيعات', en: 'Costs sales', tone: 'amber' },
  1: { ar: 'تحسين', en: 'Polish', tone: 'gray' },
};

function useHealthInput(): HealthInput {
  const st = settingsStore.use();
  const theme = themeStore.use();
  const v = verificationStore.use();
  const products = productsStore.use();
  const levels = levelsStore.use();
  return useMemo(() => {
    const avail: Record<string, number | undefined> = {};
    for (const p of products) {
      const skus = skusOf(p);
      const ls = levels.filter((l) => skus.includes(l.sku));
      avail[p.id] = ls.length ? ls.reduce((s, l) => s + available(l), 0) : undefined;
    }
    return {
      status: st.status, providers: st.providers, zones: st.zones, policies: st.policies.map(normPolicy), store: st.store, domain: st.domain,
      logo: theme.published.identity?.logo ?? null, verification: v.status, products, available: avail,
    };
  }, [st, theme, v, products, levels]);
}

export default function Health({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const route = useRoute();
  const saved = settingsOf<HealthSettings>(freeAppsStore.use(), id, HEALTH_DEFAULTS);
  const all = checks(useHealthInput());
  const cs = all.filter((c) => !saved.hidden.includes(c.id));
  const sc = healthScore(cs);
  const failing = ranked(cs);
  const areaF = (route.query.get('area') ?? '') as Area | '';
  const shown = failing.filter((c) => !areaF || c.area === areaF);
  const passed = cs.filter((c) => c.ok);
  const last = saved.runs[0];

  const record = () => {
    const run = { at: new Date().toISOString(), by: currentActor().name, score: sc, failing: failing.length };
    saveAppSettings(id, { runs: [run, ...saved.runs].slice(0, 12) });
    logAction('apps', { ar: `حفظ فحص المتجر: ${sc}٪ و${failing.length} ملاحظات`, en: `Saved store check-up: ${sc}% with ${failing.length} items` }, { target: id });
    toast({ tone: 'ok', text: tx('حُفظ الفحص في السجل', 'Check-up saved to the history') });
  };
  const hide = (c: Check, on: boolean) => {
    saveAppSettings(id, { hidden: on ? [...saved.hidden, c.id] : saved.hidden.filter((x) => x !== c.id) });
    logAction('apps', on ? { ar: `أخفى بند الفحص «${c.title.ar}»`, en: `Hid check “${c.title.en}”` } : { ar: `أعاد بند الفحص «${c.title.ar}»`, en: `Restored check “${c.title.en}”` }, { target: id });
  };

  return (
    <div className="space-y-4">
      <Card aria-labelledby="hc-res">
        <CardHeader id="hc-res" title={tx('جاهزية متجرك', 'Your store’s readiness')} hint={<InfoHint>{tx('تُحسب الآن من إعداداتك ومنتجاتك. البنود الأهم وزنها أكبر.', 'Computed now from your settings and products. Bigger issues weigh more.')}</InfoHint>}
          action={<Button size="sm" variant="secondary" onClick={record}><Stethoscope className="size-4" aria-hidden="true" />{tx('احفظ الفحص', 'Save check-up')}</Button>} />
        <div className="space-y-4 px-5 pb-5">
          <div className="flex items-center gap-4">
            <div className="relative size-20 shrink-0" role="img" aria-label={tx(`الدرجة ${sc} من 100`, `Score ${sc} of 100`)}>
              <svg viewBox="0 0 36 36" className="size-20 -rotate-90"><circle cx="18" cy="18" r="15.9" fill="none" className="stroke-surface-2" strokeWidth="3.2" /><circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.2" strokeLinecap="round" strokeDasharray={`${sc} 100`} className={sc >= 80 ? 'stroke-emerald-500' : sc >= 50 ? 'stroke-amber-500' : 'stroke-red-500'} /></svg>
              <span className="absolute inset-0 grid place-items-center text-lg font-bold tabular-nums text-fg">{sc}</span>
            </div>
            <p className="min-w-0 text-sm text-muted">{!failing.length ? tx('كل البنود مكتملة. أحسنت!', 'Everything is in place. Well done!') : failing.some((c) => c.impact === 3) ? tx(`ابدأ بالبنود الحمراء: تمنع البيع أو تحجز أموالك (${failing.filter((c) => c.impact === 3).length}).`, `Start with the red items: they block sales or hold your money (${failing.filter((c) => c.impact === 3).length}).`) : tx(`لا شيء يوقف البيع. ابدأ بالبرتقالية: تُفقدك مبيعات (${failing.filter((c) => c.impact === 2).length}).`, `Nothing blocks sales. Start with the amber items: they cost sales (${failing.filter((c) => c.impact === 2).length}).`)}</p>
          </div>
          <Stats>
            <Stat label={tx('الدرجة', 'Score')} value={`${sc}%`} tone={sc >= 80 ? 'ok' : sc < 50 ? 'bad' : undefined} />
            <Stat label={tx('يوقف البيع', 'Block sales')} value={failing.filter((c) => c.impact === 3).length} tone={failing.some((c) => c.impact === 3) ? 'bad' : 'ok'} />
            <Stat label={tx('مكتمل', 'Passed')} value={`${passed.length}/${cs.length}`} />
            <Stat label={tx('منذ آخر فحص محفوظ', 'Since last saved')} value={last ? <span className={cn(sc > last.score ? 'text-emerald-700 dark:text-emerald-300' : sc < last.score ? 'text-red-700 dark:text-red-400' : '')}>{sc - last.score > 0 ? '+' : ''}{sc - last.score}</span> : '—'} hint={last ? tx(`آخر فحص ${last.score}٪`, `Last check-up ${last.score}%`) : undefined} />
          </Stats>
        </div>
      </Card>

      <Card aria-labelledby="hc-list">
        <CardHeader id="hc-list" title={tx('ما يحتاج إصلاحًا', 'What needs fixing')} hint={tx('مرتبة بالأثر. افتح الرابط وأصلح؛ يتحدث الفحص تلقائيًا.', 'Ranked by impact. Open the link and fix; the check updates by itself.')} />
        <div className="space-y-3 px-5 pb-5">
          <FilterChip label={tx('القسم', 'Area')} value={areaF} onChange={(v) => replace(link('/dashboard/apps/free/health', { area: v || undefined }))} options={AREAS.map((a) => ({ value: a, label: `${AREA_LABEL[a][lang]} (${failing.filter((c) => c.area === a).length})` }))} />
          {!failing.length ? <EmptyState icon={<CheckCircle2 className="size-6" aria-hidden="true" />} title={tx('لا شيء يحتاج إصلاحًا', 'Nothing to fix')} />
            : !shown.length ? <EmptyState icon={<CheckCircle2 className="size-6" aria-hidden="true" />} title={tx('هذا القسم مكتمل', 'This area is complete')} action={<Button variant="secondary" onClick={() => replace(link('/dashboard/apps/free/health'))}>{tx('كل الأقسام', 'All areas')}</Button>} />
              : <ol className="divide-y divide-border rounded-xl border border-border">{shown.map((c, n) => <Item key={c.id} c={c} n={n + 1} onHide={c.impact === 1 ? () => hide(c, true) : undefined} />)}</ol>}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card aria-labelledby="hc-ok">
          <CardHeader id="hc-ok" title={tx(`مكتمل (${passed.length})`, `Passed (${passed.length})`)} />
          <ul className="space-y-2 px-5 pb-5 text-sm">
            {passed.map((c) => <li key={c.id} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" /><span className="min-w-0"><span className="text-fg">{c.title[lang]}</span> <span className="text-xs text-muted">· {c.detail[lang]}</span></span></li>)}
            {all.filter((c) => saved.hidden.includes(c.id)).map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-muted"><EyeOff className="size-4 shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1">{c.title[lang]} · {tx('غير مهم لمتجري', 'Not relevant to my store')}</span><Button size="sm" variant="ghost" onClick={() => hide(c, false)}><RotateCcw className="size-3.5" aria-hidden="true" />{tx('أعده', 'Restore')}</Button></li>
            ))}
          </ul>
        </Card>
        <Card aria-labelledby="hc-runs">
          <CardHeader id="hc-runs" title={tx('سجل الفحوصات', 'Check-up history')} />
          <div className="px-5 pb-5">
            {!saved.runs.length ? <p className="text-sm text-muted">{tx('احفظ الفحص لتتابع تحسّن متجرك.', 'Save a check-up to follow your progress.')}</p> : (
              <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                {saved.runs.map((r, i) => <li key={i} className="flex flex-wrap items-center gap-3 px-4 py-2.5"><span className="font-semibold tabular-nums text-fg">{r.score}%</span><span className="text-muted">{tx(`${r.failing} ملاحظات`, `${r.failing} items`)}</span><span className="ms-auto text-xs text-muted">{r.by} · <Ref>{r.at.slice(0, 16).replace('T', ' ')}</Ref></span></li>)}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Item({ c, n, onHide }: { c: Check; n: number; onHide?: () => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;
  return (
    <li className="flex flex-wrap items-start gap-3 px-4 py-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold tabular-nums text-muted">{n}</span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2"><AlertTriangle className={cn('size-4', c.impact === 3 ? 'text-red-600' : c.impact === 2 ? 'text-amber-600' : 'text-muted')} aria-hidden="true" /><span className="font-medium text-fg">{c.title[lang]}</span><Badge tone={IMPACT[c.impact].tone}>{IMPACT[c.impact][lang]}</Badge><span className="text-xs text-muted">{AREA_LABEL[c.area][lang]}</span></p>
        <p className="mt-1 text-sm text-muted">{c.detail[lang]}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {onHide && <Button size="sm" variant="ghost" onClick={onHide}><EyeOff className="size-3.5" aria-hidden="true" />{tx('غير مهم', 'Not relevant')}</Button>}
        <a href={link(c.fix.path, c.fix.query)} className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-sm font-semibold text-brand-700 hover:border-brand-300 dark:text-brand-300">{tx('أصلح', 'Fix')}<Arrow className="size-3.5" aria-hidden="true" /></a>
      </div>
    </li>
  );
}
