// Linked colour swatches settings (`#/dashboard/apps/free/swatches`): group separate products (the same abaya listed
// once per colour), give each a colour (picker + hex + Arabic/English name, suggested from the product name) or its own
// photo, order them, and choose whether product cards show the dots. Products deleted or taken off the store are
// flagged with a one-click removal; the store skips them anyway. Results: coverage from the real catalogue and swatch
// opens this session (simulated).
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { Badge, Button, Card, CardHeader, Segmented, cn, useTx } from '../../../../ds/ui';
import { Field, Input, Select } from '../../../../ds/kit';
import { productsStore } from '../../../merchant/stores';
import { inStock } from '../../../storefront/domain';
import { useCatalog } from '../../../storefront/data';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { SwatchDot, swatchClicksStore } from './swatches-store';
import {
  SWATCHES_DEFAULTS, coverage, groupOf, guessColour, moveMember, parseHex, staleMembers, swatchProblems, swatchesFor,
  type SwatchError, type SwatchGroup, type SwatchMember, type SwatchSettings,
} from './swatches-model';
import type { FreeAppId } from './registry';

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const problems = (s: SwatchSettings) => swatchProblems(s).map((e) => `${e.gid}|${e.pid ?? ''}|${e.code}`);
const parse = (e: string): SwatchError => { const [gid, pid, code] = e.split('|'); return { gid, pid: pid || undefined, code: code as SwatchError['code'] }; };

export default function SwatchesScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<SwatchSettings>(id, SWATCHES_DEFAULTS, problems);
  const s = d.draft;
  const errs = d.errs.map(parse);
  const catalog = useCatalog();
  const merchant = productsStore.use();
  const live = useMemo(() => new Map(catalog.map((p) => [p.id, { inStock: inStock(p) }])), [catalog]);
  const liveIds = useMemo(() => new Set(live.keys()), [live]);
  const exists = useMemo(() => new Set(merchant.map((p) => p.id)), [merchant]);
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const nameOf = (pid: string) => merchant.find((p) => p.id === pid)?.name[lang] ?? tx('منتج محذوف', 'Deleted product');
  const cov = coverage(s, live);
  const clicks = swatchClicksStore.use();
  const [pv, setPv] = useState('');

  const errText: Record<SwatchError['code'], string> = {
    name: tx('اكتب اسمًا للمجموعة', 'Name the group'),
    few: tx('المجموعة تحتاج منتجين على الأقل', 'A group needs at least two products'),
    twice: tx('المنتج في مجموعة أخرى؛ المنتج في مجموعة واحدة فقط', 'This product is in another group; one group per product'),
    hex: tx('اكتب لونًا صحيحًا مثل ‎#1f2a44', 'Enter a valid colour such as #1f2a44'),
    cname: tx('اكتب اسم اللون بالعربية', 'Enter the colour’s Arabic name'),
  };
  const setGroup = (gid: string, patch: Partial<SwatchGroup>) => d.set({ groups: s.groups.map((g) => (g.id === gid ? { ...g, ...patch } : g)) });
  const setMember = (g: SwatchGroup, pid: string, patch: Partial<SwatchMember>) => setGroup(g.id, { members: g.members.map((m) => (m.pid === pid ? { ...m, ...patch } : m)) });
  const addMember = (g: SwatchGroup, pid: string) => {
    const p = merchant.find((x) => x.id === pid);
    if (!p) return;
    const guess = guessColour([p.name.ar, p.name.en, ...(p.colors.length === 1 ? [p.colors[0]] : [])]);
    const m: SwatchMember = guess ? { pid, kind: 'color', hex: guess.hex, name: guess.name } : { pid, kind: 'image', hex: '#b8b0a4', name: { ar: '', en: '' } };
    setGroup(g.id, { members: [...g.members, m], name: g.name || p.name.ar.split(' ')[0] });
  };
  const addGroup = () => d.set({ groups: [...s.groups, { id: newId(), name: '', members: [] }] });

  const results = (
    <Results items={[
      { label: tx('مجموعات ظاهرة في المتجر', 'Groups showing in the store'), value: `${cov.showing}/${cov.groups}`, hint: tx('تظهر المجموعة عندما يبقى فيها منتجان معروضان على الأقل', 'A group shows while at least two of its products are on sale') },
      { label: tx('منتجات مرتبطة', 'Linked products'), value: cov.linked },
      { label: tx('ألوان نافدة (مشطوبة)', 'Sold-out swatches (crossed out)'), value: cov.soldOut },
      { label: tx('فتح منتج من الألوان', 'Products opened from swatches'), value: clicks.length, sim: true },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="sw-show">
        <CardHeader id="sw-show" title={tx('العرض', 'Display')} />
        <div className="space-y-3 px-5 pb-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('العنوان بالعربية', 'Title in Arabic')}>{(p) => <Input {...p} value={s.title.ar} maxLength={40} onChange={(e) => d.set({ title: { ...s.title, ar: e.target.value } })} />}</Field>
            <Field label={tx('العنوان بالإنجليزية', 'Title in English')}>{(p) => <Input {...p} dir="ltr" value={s.title.en} maxLength={40} onChange={(e) => d.set({ title: { ...s.title, en: e.target.value } })} />}</Field>
          </div>
          <ToggleRow label={tx('نقاط الألوان في بطاقات المنتجات', 'Colour dots on product cards')} hint={tx('في الأقسام ونتائج البحث، وتنقل للمنتج مباشرة', 'In categories and search results; each opens its product')} checked={s.onCards} onChange={(v) => d.set({ onCards: v })} />
        </div>
      </Card>

      <Card aria-labelledby="sw-groups">
        <CardHeader id="sw-groups" title={tx('مجموعات الألوان', 'Colour groups')} hint={tx('كل منتج في مجموعته يعرض بقية المنتجات كألوان في صفحته. المنتج في مجموعة واحدة فقط.', 'Each product in a group shows the others as colours on its page. One group per product.')}
          action={<Button size="sm" variant="secondary" onClick={addGroup}><Plus className="size-4" aria-hidden="true" />{tx('مجموعة', 'Group')}</Button>} />
        <div className="space-y-4 px-5 pb-5">
          {!s.groups.length && (
            <div className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted">
              <p>{tx('لا مجموعات بعد. مثال: «عباية سوداء» و«عباية كحلية» منتجان منفصلان يظهران كلونين لنفس العباية.', 'No groups yet. Example: “black abaya” and “navy abaya” are two products shown as two colours of the same abaya.')}</p>
              <Button className="mt-3" onClick={addGroup}><Plus className="size-4" aria-hidden="true" />{tx('أنشئ مجموعة', 'Create a group')}</Button>
            </div>
          )}
          {s.groups.map((g, gi) => {
            const gErr = errs.filter((e) => e.gid === g.id);
            const stale = staleMembers(g, liveIds, exists);
            const options = merchant.filter((p) => p.status !== 'archived' && !g.members.some((m) => m.pid === p.id));
            return (
              <section key={g.id} aria-label={tx(`مجموعة ${gi + 1}`, `Group ${gi + 1}`)} className={cn('space-y-3 rounded-xl border p-3 sm:p-4', gErr.length ? 'border-red-500/60' : 'border-border')} data-sw-group={gi}>
                <div className="flex items-end gap-2">
                  <Field label={tx('اسم المجموعة (للتنظيم فقط)', 'Group name (for you only)')} className="min-w-0 flex-1" error={gErr.some((e) => e.code === 'name') ? errText.name : null}>{(p) => <Input {...p} value={g.name} maxLength={60} onChange={(e) => setGroup(g.id, { name: e.target.value })} placeholder={tx('مثال: عباية الكتان', 'e.g. Linen abaya')} />}</Field>
                  <Button size="sm" variant="ghost" className="mb-1" aria-label={tx(`احذف المجموعة ${gi + 1}`, `Delete group ${gi + 1}`)} onClick={() => d.set({ groups: s.groups.filter((x) => x.id !== g.id) })}><Trash2 className="size-4" aria-hidden="true" /></Button>
                </div>
                <ol className="space-y-2">
                  {g.members.map((m, i) => {
                    const st = stale.find((x) => x.pid === m.pid);
                    const mErr = gErr.filter((e) => e.pid === m.pid);
                    const sp = byId.get(m.pid);
                    return (
                      <li key={m.pid} className={cn('space-y-2.5 rounded-lg bg-surface-2 p-2.5', mErr.length && 'ring-1 ring-red-500/60')}>
                        <div className="flex items-center gap-2">
                          <SwatchDot it={{ kind: m.kind, hex: m.hex, soldOut: !!sp && !inStock(sp) }} p={sp} size={28} />
                          <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', st && 'text-muted line-through')}>{nameOf(m.pid)}</span>
                          {st && <Badge tone="amber">{st.why === 'deleted' ? tx('محذوف', 'Deleted') : tx('غير معروض', 'Not on sale')}</Badge>}
                          {!st && sp && !inStock(sp) && <Badge tone="gray">{tx('نفد', 'Sold out')}</Badge>}
                          {!st && <>
                          <button type="button" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-border disabled:opacity-30" disabled={i === 0} aria-label={tx('أعلى', 'Up')} onClick={() => setGroup(g.id, { members: moveMember(g, m.pid, -1).members })}><ArrowUp className="size-4" aria-hidden="true" /></button>
                          <button type="button" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-border disabled:opacity-30" disabled={i === g.members.length - 1} aria-label={tx('أسفل', 'Down')} onClick={() => setGroup(g.id, { members: moveMember(g, m.pid, 1).members })}><ArrowDown className="size-4" aria-hidden="true" /></button></>}
                          <button type="button" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-border" aria-label={tx(`أزل ${nameOf(m.pid)}`, `Remove ${nameOf(m.pid)}`)} onClick={() => setGroup(g.id, { members: g.members.filter((x) => x.pid !== m.pid) })}><X className="size-4" aria-hidden="true" /></button>
                        </div>
                        {!st && (
                          <div className="flex flex-wrap items-end gap-2">
                            <Segmented label={tx('نوع العيّنة', 'Swatch type')} value={m.kind} onChange={(v) => setMember(g, m.pid, { kind: v })} options={[{ value: 'color', label: tx('لون', 'Colour') }, { value: 'image', label: tx('صورة المنتج', 'Product photo') }]} />
                            {m.kind === 'color' && (
                              <>
                                <label className="grid gap-1 text-[13px] font-medium">
                                  <span>{tx('اللون', 'Colour')}</span>
                                  <span className="flex items-center gap-1.5">
                                    <input type="color" aria-label={tx(`منتقي لون ${nameOf(m.pid)}`, `Colour picker for ${nameOf(m.pid)}`)} value={parseHex(m.hex) ?? '#b8b0a4'} onChange={(e) => setMember(g, m.pid, { hex: e.target.value })} className="h-10 w-11 cursor-pointer rounded-lg border border-border bg-surface p-1" />
                                    <Input aria-label={tx(`رمز لون ${nameOf(m.pid)}`, `Hex for ${nameOf(m.pid)}`)} dir="ltr" className="w-28" value={m.hex} maxLength={7} onChange={(e) => setMember(g, m.pid, { hex: e.target.value })} aria-invalid={mErr.some((e) => e.code === 'hex')} />
                                  </span>
                                </label>
                                <Field label={tx('اسم اللون', 'Colour name')} className="w-32">{(p) => <Input {...p} value={m.name.ar} maxLength={24} onChange={(e) => setMember(g, m.pid, { name: { ...m.name, ar: e.target.value } })} aria-invalid={mErr.some((e) => e.code === 'cname')} />}</Field>
                                <Field label={tx('بالإنجليزية', 'In English')} optional className="w-32">{(p) => <Input {...p} dir="ltr" value={m.name.en} maxLength={24} onChange={(e) => setMember(g, m.pid, { name: { ...m.name, en: e.target.value } })} />}</Field>
                              </>
                            )}
                          </div>
                        )}
                        {mErr.map((e) => <p key={e.code} className="text-xs font-medium text-red-600 dark:text-red-400">{errText[e.code]}</p>)}
                      </li>
                    );
                  })}
                </ol>
                {stale.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-[13px] text-amber-900 dark:text-amber-200">
                    <span className="min-w-0 flex-1">{tx(`${stale.length} من المنتجات لم يعد معروضًا ولا يظهر للعملاء.`, `${stale.length} product(s) no longer on sale and hidden from shoppers.`)}</span>
                    <Button size="sm" variant="secondary" onClick={() => setGroup(g.id, { members: g.members.filter((m) => !stale.some((x) => x.pid === m.pid)) })}>{tx('أزلها من المجموعة', 'Remove from group')}</Button>
                  </div>
                )}
                <Select aria-label={tx(`أضف منتجًا للمجموعة ${gi + 1}`, `Add a product to group ${gi + 1}`)} value="" onChange={(e) => e.target.value && addMember(g, e.target.value)}>
                  <option value="">{tx('+ أضف منتجًا', '+ Add a product')}</option>
                  {options.map((p) => { const other = groupOf(s, p.id, g.id); return <option key={p.id} value={p.id} disabled={!!other}>{p.name[lang]}{other ? tx(` — في «${other.name || 'مجموعة أخرى'}»`, ` — in “${other.name || 'another group'}”`) : ''}</option>; })}
                </Select>
                {gErr.filter((e) => !e.pid && e.code !== 'name').map((e) => <p key={e.code} className="text-xs font-medium text-red-600 dark:text-red-400">{errText[e.code]}</p>)}
              </section>
            );
          })}
        </div>
      </Card>
    </>
  );

  const ready = s.groups.filter((g) => g.members.some((m) => live.has(m.pid)));
  const pg = ready.find((g) => g.id === pv) ?? ready[0];
  const first = pg?.members.find((m) => live.has(m.pid));
  const shown = pg && first ? swatchesFor({ groups: [pg] }, first.pid, live) : undefined;
  const nm = (m: SwatchMember) => (m.kind === 'color' ? (lang === 'en' && m.name.en.trim() ? m.name.en : m.name.ar) : nameOf(m.pid));
  const preview = (
    <PreviewFrame page={tx('صفحة المنتج', 'Product page')} note={tx('من منتجاتك الحقيقية ومخزونها الآن.', 'From your real products and their stock now.')}>
      {ready.length > 1 && <Select aria-label={tx('المجموعة المعروضة', 'Group shown')} className="mb-3" value={pg?.id} onChange={(e) => setPv(e.target.value)}>{ready.map((g, i) => <option key={g.id} value={g.id}>{g.name || tx(`مجموعة ${i + 1}`, `Group ${i + 1}`)}</option>)}</Select>}
      {shown && first ? (
        <div>
          <p className="text-base font-semibold">{nameOf(first.pid)}</p>
          <p className="mb-3 mt-3 text-sm font-semibold">{lang === 'ar' ? s.title.ar : s.title.en || s.title.ar}<span className="font-normal text-muted"> · {nm(shown.items[0])}</span></p>
          <ul className="flex flex-wrap gap-2.5">
            {shown.items.map((it) => (
              <li key={it.pid} className={cn('grid size-11 place-items-center rounded-full', it.current ? 'ring-2 ring-fg' : 'ring-1 ring-border')} title={nm(it)}>
                <SwatchDot it={it} p={byId.get(it.pid)} size={32} />
                <span className="sr-only">{nm(it)}{it.soldOut ? tx(' – نفد', ' – sold out') : ''}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">{tx('كل دائرة رابط لمنتجها، والنافد مشطوب ويبقى قابلًا للفتح.', 'Each dot links to its product; sold-out ones are crossed out and still open.')}</p>
        </div>
      ) : <p className="py-10 text-center text-sm text-muted">{tx('أضف منتجين معروضين على الأقل لمجموعة لعرض المعاينة.', 'Add at least two products on sale to a group to preview.')}</p>}
    </PreviewFrame>
  );

  const e0 = errs[0];
  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={e0 ? errText[e0.code] : undefined} />
    </>
  );
}
