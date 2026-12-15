// Smart search settings (`#/dashboard/apps/free/smartsearch`): how the store search behaves (typos, in stock first,
// suggestions, «did you mean»), the merchant's synonym groups, products pinned to a term, a tester that compares the
// store's built-in search with the draft settings on the real catalogue, and the report from this session's real
// searches (top terms, zero-result terms with a one-step «add a synonym» fix, product opens / click-through).
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Pin as PinIcon, Plus, Search, Trash2, X } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { Badge, Button, Card, CardHeader, cn, useTx } from '../../../../ds/ui';
import { Field, Input, Select, Simulated } from '../../../../ds/kit';
import { productsStore, searchLogStore } from '../../../merchant/stores';
import { listProducts, inStock } from '../../../storefront/domain';
import { useCatalog } from '../../../storefront/data';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { docsFor, searchClicksStore } from './smartsearch-store';
import {
  SMARTSEARCH_DEFAULTS, addSynonym, canon, didYouMean, pinProblems, report, search, synonymProblems, vocabulary,
  type Pin, type SmartSearchSettings, type SynGroup,
} from './smartsearch-model';
import type { FreeAppId } from './registry';

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const problems = (s: SmartSearchSettings): string[] => [
  ...synonymProblems(s.synonyms).map((p) => `syn:${p.gid}:${p.code}:${p.word ?? ''}`),
  ...pinProblems(s.pins).map((p) => `pin:${p.pid}:${p.code}`),
];

export default function SmartSearchScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<SmartSearchSettings>(id, SMARTSEARCH_DEFAULTS, problems);
  const s = d.draft;
  const catalog = useCatalog();
  const merchant = productsStore.use();
  const docs = useMemo(() => docsFor(catalog, merchant), [catalog, merchant]);
  const rep = report(searchLogStore.use(), searchClicksStore.use());
  const vocab = useMemo(() => vocabulary(catalog.map((p) => ({ name: p.name, cat: p.catName })), s.synonyms), [catalog, s.synonyms]);
  const nameOf = (pid: string) => merchant.find((p) => p.id === pid)?.name[lang] ?? tx('منتج محذوف', 'Deleted product');
  const pct = (n: number | null) => (n === null ? '—' : `${Math.round(n * 100)}${lang === 'ar' ? '٪' : '%'}`);

  const errText = (e: string): string => {
    const [kind, , code, word] = e.split(':');
    if (kind === 'syn') return ({
      few: tx('كل مجموعة مرادفات تحتاج كلمتين مختلفتين على الأقل', 'Each synonym group needs at least two different words'),
      phrase: tx(`«${word}»: اكتب كلمة واحدة لكل مرادف`, `“${word}”: one word per synonym`),
      dupe: tx(`«${word}» مكررة في المجموعة (بعد توحيد الهمزات والتاء المربوطة)`, `“${word}” repeats in the group (after normalising letters)`),
      clash: tx(`«${word}» موجودة في مجموعة أخرى`, `“${word}” is already in another group`),
    } as Record<string, string>)[code] ?? '';
    return ({
      term: tx('اكتب كلمة البحث للتثبيت', 'Type the search term to pin'),
      none: tx('اختر منتجًا واحدًا على الأقل للتثبيت', 'Choose at least one product to pin'),
      dupe: tx('هذه الكلمة مثبّتة في صف آخر', 'This term is already pinned in another row'),
    } as Record<string, string>)[code] ?? '';
  };
  const errsFor = (prefix: string) => d.errs.filter((e) => e.startsWith(prefix));

  /* ── Synonyms ── */
  const setGroup = (gid: string, patch: Partial<SynGroup>) => d.set({ synonyms: s.synonyms.map((g) => (g.id === gid ? { ...g, ...patch } : g)) });
  const [typed, setTyped] = useState<Record<string, string>>({});
  const addWord = (gid: string) => {
    const w = (typed[gid] ?? '').trim();
    if (!w) return;
    const g = s.synonyms.find((x) => x.id === gid)!;
    setGroup(gid, { words: [...g.words, ...w.split(/[،,]+/).map((x) => x.trim()).filter(Boolean)] });
    setTyped((t) => ({ ...t, [gid]: '' }));
  };

  /* ── Pins ── */
  const setPin = (pid: string, patch: Partial<Pin>) => d.set({ pins: s.pins.map((p) => (p.id === pid ? { ...p, ...patch } : p)) });
  const active = catalog;

  /* ── Zero-result quick fix ── */
  const [fix, setFix] = useState<{ term: string; raw: string; target: string; with: string } | null>(null);
  const openFix = (raw: string, term: string) => {
    const near = didYouMean(raw, vocab, (t) => search(docs, t, s).hits.length > 0);
    const g = near ? s.synonyms.find((x) => x.words.some((w) => canon(w) === canon(near))) : undefined;
    setFix({ term, raw, target: g?.id ?? 'new', with: g ? '' : near ?? '' });
  };
  const applyFix = () => {
    if (!fix) return;
    const next = fix.target === 'new' ? addSynonym(s.synonyms, fix.raw, { with: fix.with, id: newId() }) : addSynonym(s.synonyms, fix.raw, { gid: fix.target });
    d.set({ synonyms: next });
    setFix(null);
  };
  const nowFinds = (raw: string) => search(docs, raw, s).hits.length;

  /* ── Tester ── */
  const [probe, setProbe] = useState('');
  const builtIn = probe.trim() ? listProducts(catalog, { q: probe, sort: 'featured', sizes: [], colors: [], inStockOnly: false }).length : 0;
  const smart = probe.trim() ? search(docs, probe.slice(0, 200), s) : null;
  const byId = new Map(catalog.map((p) => [p.id, p]));

  const results = (
    <Results title={tx('نتائج هذه الجلسة', 'This session’s results')} items={[
      { label: tx('عمليات بحث', 'Searches'), value: rep.searches, sim: true, hint: tx('عمليات بحث المتسوقين في متجرك خلال هذه الجلسة؛ السجل التجريبي السابق غير محسوب', 'Shopper searches in your store this session; the demo history is not counted') },
      { label: tx('بلا نتائج', 'No results'), value: rep.searches ? `${rep.zero} · ${pct(rep.zero / rep.searches)}` : 0, sim: true },
      { label: tx('فتح منتج من البحث', 'Products opened from search'), value: rep.clicks, sim: true },
      { label: tx('نسبة النقر', 'Click-through'), value: pct(rep.ctr), sim: true, hint: tx('من عمليات البحث التي أظهرت نتائج: كم منها انتهى بفتح منتج', 'Of the searches that showed results, how many ended with a product opened') },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="ss-how">
        <CardHeader id="ss-how" title={tx('طريقة البحث', 'How search behaves')} hint={tx('يوحّد الهمزات والتاء المربوطة والألف المقصورة والتشكيل والأرقام العربية دائمًا.', 'Hamza, ta marbuta, alef maqsura, diacritics and Arabic digits are always normalised.')} />
        <div className="space-y-2.5 px-5 pb-5">
          <ToggleRow label={tx('تحمّل الأخطاء الإملائية', 'Tolerate typos')} hint={tx('حرف واحد للكلمات ٤–٦ أحرف، وحرفان للأطول', 'One letter for 4–6 letter words, two for longer')} checked={s.typos} onChange={(v) => d.set({ typos: v })} />
          <ToggleRow label={tx('المتوفر أولًا', 'In stock first')} hint={tx('المنتجات النافدة تبقى في النتائج بعد المتوفرة', 'Sold-out products stay, after the ones in stock')} checked={s.inStockFirst} onChange={(v) => d.set({ inStockFirst: v })} />
          <ToggleRow label={tx('اقتراحات فورية أثناء الكتابة', 'Instant suggestions while typing')} hint={tx('منتجات وأقسام، وتعمل بالأسهم وEnter', 'Products and categories; arrow keys and Enter work')} checked={s.suggest} onChange={(v) => d.set({ suggest: v })} />
          <ToggleRow label={tx('«هل تقصد…» عند عدم وجود نتائج', '“Did you mean…” when nothing is found')} hint={tx('من كلمات منتجاتك وأقسامك فقط', 'From your own product and category words only')} checked={s.didYouMean} onChange={(v) => d.set({ didYouMean: v })} />
        </div>
      </Card>

      <Card aria-labelledby="ss-syn">
        <CardHeader id="ss-syn" title={tx('المرادفات', 'Synonyms')} hint={tx('كلمات المجموعة الواحدة تُعامل ككلمة واحدة: من يبحث بأي منها يجد الباقي. العربية والإنجليزية معًا.', 'Words in a group count as one: searching any finds the others. Arabic and English together.')}
          action={<Button size="sm" variant="secondary" onClick={() => d.set({ synonyms: [...s.synonyms, { id: newId(), words: [] }] })}><Plus className="size-4" aria-hidden="true" />{tx('مجموعة', 'Group')}</Button>} />
        <div className="space-y-3 px-5 pb-5">
          {!s.synonyms.length && <p className="text-sm text-muted">{tx('لا مرادفات بعد. أضف مجموعة مثل: جوال، موبايل، هاتف.', 'No synonyms yet. Add a group such as: mobile, phone, cell.')}</p>}
          {s.synonyms.map((g, gi) => {
            const errs = errsFor(`syn:${g.id}:`);
            return (
              <div key={g.id} className={cn('rounded-xl border p-3', errs.length ? 'border-red-500/60' : 'border-border')} data-syn-group={gi}>
                <div className="flex flex-wrap items-center gap-1.5">
                  {g.words.map((w, wi) => (
                    <span key={`${w}-${wi}`} className="inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 ps-3 pe-1 text-[13px]">
                      <bdi>{w}</bdi>
                      <button type="button" className="grid size-6 place-items-center rounded-full text-muted hover:bg-border hover:text-fg" aria-label={tx(`احذف «${w}»`, `Remove “${w}”`)} onClick={() => setGroup(g.id, { words: g.words.filter((_, j) => j !== wi) })}><X className="size-3.5" aria-hidden="true" /></button>
                    </span>
                  ))}
                  <div className="flex min-w-[12rem] flex-1 items-center gap-1.5">
                  <form className="flex min-w-0 flex-1 items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); addWord(g.id); }}>
                    <Input className="h-8 min-w-0 flex-1 text-[13px]" value={typed[g.id] ?? ''} onChange={(e) => setTyped((t) => ({ ...t, [g.id]: e.target.value }))} placeholder={tx('أضف كلمة', 'Add a word')} aria-label={tx(`أضف كلمة للمجموعة ${gi + 1}`, `Add a word to group ${gi + 1}`)} />
                    <Button type="submit" size="sm" variant="ghost" aria-label={tx('أضف', 'Add')}><Plus className="size-4" aria-hidden="true" /></Button>
                  </form>
                  <Button size="sm" variant="ghost" aria-label={tx(`احذف المجموعة ${gi + 1}`, `Delete group ${gi + 1}`)} onClick={() => d.set({ synonyms: s.synonyms.filter((x) => x.id !== g.id) })}><Trash2 className="size-4" aria-hidden="true" /></Button>
                  </div>
                </div>
                {errs.map((e) => <p key={e} className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{errText(e)}</p>)}
              </div>
            );
          })}
        </div>
      </Card>

      <Card aria-labelledby="ss-pins">
        <CardHeader id="ss-pins" title={tx('تثبيت منتجات لكلمة', 'Pin products to a term')} hint={tx('تظهر المنتجات المثبّتة أولًا وبترتيبك عند البحث بهذه الكلمة أو أحد مرادفاتها.', 'Pinned products show first, in your order, for this term or one of its synonyms.')}
          action={<Button size="sm" variant="secondary" onClick={() => d.set({ pins: [...s.pins, { id: newId(), term: '', ids: [] }] })}><PinIcon className="size-4" aria-hidden="true" />{tx('تثبيت', 'Pin')}</Button>} />
        <div className="space-y-3 px-5 pb-5">
          {!s.pins.length && <p className="text-sm text-muted">{tx('لا تثبيت. مثال: «هدية» ← طقم الضيافة أولًا.', 'Nothing pinned. Example: “gift” → the hospitality set first.')}</p>}
          {s.pins.map((pin, pi) => {
            const errs = errsFor(`pin:${pin.id}:`);
            const left = active.filter((p) => !pin.ids.includes(p.id));
            return (
              <div key={pin.id} className={cn('space-y-2.5 rounded-xl border p-3', errs.length ? 'border-red-500/60' : 'border-border')}>
                <div className="flex items-end gap-2">
                  <Field label={tx('كلمة البحث', 'Search term')} className="min-w-0 flex-1">{(p) => <Input {...p} value={pin.term} onChange={(e) => setPin(pin.id, { term: e.target.value })} placeholder={tx('مثال: هدية', 'e.g. gift')} />}</Field>
                  <Button size="sm" variant="ghost" className="mb-1" aria-label={tx(`احذف التثبيت ${pi + 1}`, `Delete pin ${pi + 1}`)} onClick={() => d.set({ pins: s.pins.filter((x) => x.id !== pin.id) })}><Trash2 className="size-4" aria-hidden="true" /></Button>
                </div>
                <ol className="space-y-1.5">
                  {pin.ids.map((pid, i) => (
                    <li key={pid} className="flex items-center gap-2 rounded-lg bg-surface-2 px-2.5 py-1.5 text-sm">
                      <span className="w-5 text-center text-xs text-muted tabular-nums">{i + 1}</span>
                      <span className={cn('min-w-0 flex-1 truncate', !byId.has(pid) && 'text-muted line-through')}>{nameOf(pid)}</span>
                      {!byId.has(pid) && <Badge tone="amber">{tx('غير معروض', 'Not shown')}</Badge>}
                      <button type="button" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-border disabled:opacity-30" disabled={i === 0} aria-label={tx('أعلى', 'Up')} onClick={() => { const ids = [...pin.ids]; [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; setPin(pin.id, { ids }); }}><ArrowUp className="size-4" aria-hidden="true" /></button>
                      <button type="button" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-border disabled:opacity-30" disabled={i === pin.ids.length - 1} aria-label={tx('أسفل', 'Down')} onClick={() => { const ids = [...pin.ids]; [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]]; setPin(pin.id, { ids }); }}><ArrowDown className="size-4" aria-hidden="true" /></button>
                      <button type="button" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-border" aria-label={tx(`أزل ${nameOf(pid)}`, `Remove ${nameOf(pid)}`)} onClick={() => setPin(pin.id, { ids: pin.ids.filter((x) => x !== pid) })}><X className="size-4" aria-hidden="true" /></button>
                    </li>
                  ))}
                </ol>
                {left.length > 0 && (
                  <Select aria-label={tx('أضف منتجًا للتثبيت', 'Add a product to pin')} value="" onChange={(e) => e.target.value && setPin(pin.id, { ids: [...pin.ids, e.target.value] })}>
                    <option value="">{tx('+ أضف منتجًا', '+ Add a product')}</option>
                    {left.map((p) => <option key={p.id} value={p.id}>{p.name[lang]}</option>)}
                  </Select>
                )}
                {errs.map((e) => <p key={e} className="text-xs font-medium text-red-600 dark:text-red-400">{errText(e)}</p>)}
              </div>
            );
          })}
        </div>
      </Card>

      <Card aria-labelledby="ss-rep">
        <CardHeader id="ss-rep" title={<span className="inline-flex items-center gap-2">{tx('ماذا يبحث عملاؤك', 'What shoppers search for')}<Simulated /></span>} hint={tx('من عمليات البحث الفعلية في متجرك خلال هذه الجلسة.', 'From real searches in your store during this session.')} />
        <div className="grid gap-5 px-5 pb-5 lg:grid-cols-2">
          <section aria-labelledby="ss-zero">
            <h3 id="ss-zero" className="mb-2 text-[13px] font-semibold text-fg">{tx('بحث بلا نتائج', 'Searches with no results')}</h3>
            {!rep.zeroTerms.length ? <p className="text-sm text-muted">{tx('لا يوجد بعد. كل ما بُحث عنه وجد نتائج.', 'None yet. Everything searched found results.')}</p> : (
              <ul className="space-y-2">
                {rep.zeroTerms.map((r) => {
                  const now = nowFinds(r.raw);
                  return (
                    <li key={r.term} className="rounded-xl bg-surface-2 p-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <bdi className="font-medium">{r.raw}</bdi>
                        <span className="text-xs text-muted tabular-nums">{tx(`${r.n} مرة`, `${r.n}×`)}</span>
                        {now > 0 && <Badge tone="green">{tx(`الآن: ${now} نتيجة`, `Now: ${now} results`)}</Badge>}
                        <Button size="sm" variant="secondary" className="ms-auto" onClick={() => openFix(r.raw, r.term)}>{tx('أضف مرادف', 'Add synonym')}</Button>
                      </div>
                      {fix?.term === r.term && (
                        <form className="mt-2.5 space-y-2 border-t border-border pt-2.5" onSubmit={(e) => { e.preventDefault(); applyFix(); }}>
                          <Field label={tx(`أضف «${r.raw}» إلى`, `Add “${r.raw}” to`)}>{(p) => (
                            <Select {...p} value={fix.target} onChange={(e) => setFix({ ...fix, target: e.target.value })}>
                              <option value="new">{tx('مجموعة جديدة مع كلمة…', 'A new group with…')}</option>
                              {s.synonyms.filter((g) => g.words.length).map((g) => <option key={g.id} value={g.id}>{g.words.join('، ')}</option>)}
                            </Select>
                          )}</Field>
                          {fix.target === 'new' && <Field label={tx('الكلمة التي في متجرك', 'The word your store uses')} hint={tx('مقترحة من أقرب كلمة في منتجاتك', 'Suggested from the nearest word in your products')}>{(p) => <Input {...p} value={fix.with} onChange={(e) => setFix({ ...fix, with: e.target.value })} />}</Field>}
                          <div className="flex gap-2">
                            <Button type="submit" size="sm" disabled={fix.target === 'new' && !fix.with.trim()}>{tx('أضف', 'Add')}</Button>
                            <Button type="button" size="sm" variant="ghost" onClick={() => setFix(null)}>{tx('إلغاء', 'Cancel')}</Button>
                          </div>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section aria-labelledby="ss-top">
            <h3 id="ss-top" className="mb-2 text-[13px] font-semibold text-fg">{tx('الأكثر بحثًا', 'Top searches')}</h3>
            {!rep.top.length ? <p className="text-sm text-muted">{tx('لا عمليات بحث بنتائج في هذه الجلسة بعد. جرّب البحث من متجرك.', 'No searches with results this session yet. Try searching in your store.')}</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-xs text-muted"><th className="pb-1.5 text-start font-medium">{tx('الكلمة', 'Term')}</th><th className="pb-1.5 text-end font-medium">{tx('مرات', 'Times')}</th><th className="pb-1.5 text-end font-medium">{tx('نتائج', 'Results')}</th><th className="pb-1.5 text-end font-medium">{tx('نقرات', 'Clicks')}</th></tr></thead>
                <tbody>{rep.top.map((r) => <tr key={r.term} className="border-t border-border"><td className="py-1.5"><bdi>{r.raw}</bdi></td><td className="py-1.5 text-end tabular-nums">{r.n}</td><td className="py-1.5 text-end tabular-nums">{r.results}</td><td className="py-1.5 text-end tabular-nums">{r.clicks}</td></tr>)}</tbody>
              </table>
            )}
          </section>
        </div>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('البحث', 'Search')} note={tx('يجرّب إعداداتك الحالية (قبل الحفظ) على منتجاتك الحقيقية.', 'Tries your current settings (before saving) on your real products.')}>
      <label htmlFor="ss-probe" className="mb-1.5 block text-[13px] font-semibold">{tx('جرّب كلمة كما يكتبها العميل', 'Try a term as a shopper types it')}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
        <Input id="ss-probe" type="search" className="ps-9" value={probe} onChange={(e) => setProbe(e.target.value)} placeholder={tx('مثال: عبايه سودا', 'e.g. abaya blak')} />
      </div>
      {smart && (
        <div className="mt-3 space-y-2" role="status">
          <p className="text-xs text-muted">{tx(`البحث الحالي في المتجر: ${builtIn} · البحث الذكي: ${smart.hits.length}`, `Store’s current search: ${builtIn} · Smart search: ${smart.hits.length}`)}</p>
          {smart.partial && <p className="text-xs text-muted">{tx('لا منتج يطابق كل الكلمات؛ تظهر الأقرب.', 'No product matches every word; the closest show.')}</p>}
          <ol className="space-y-1.5">
            {smart.hits.slice(0, 6).map((h, i) => (
              <li key={h.id} className="flex items-center gap-2 rounded-lg bg-surface-2 px-2.5 py-2 text-sm">
                <span className="w-4 text-xs text-muted tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{byId.get(h.id) ? (lang === 'ar' ? byId.get(h.id)!.name.ar : byId.get(h.id)!.name.en) : h.id}</span>
                {h.pinned && <Badge tone="sky">{tx('مثبّت', 'Pinned')}</Badge>}
                {byId.get(h.id) && !inStock(byId.get(h.id)!) && <Badge tone="gray">{tx('نفد', 'Sold out')}</Badge>}
              </li>
            ))}
          </ol>
          {!smart.hits.length && <p className="py-4 text-center text-sm text-muted">{tx('لا نتائج. أضف مرادفًا أو ثبّت منتجًا لهذه الكلمة.', 'No results. Add a synonym or pin a product for this term.')}</p>}
        </div>
      )}
    </PreviewFrame>
  );

  const first = d.errs[0];
  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={first ? errText(first) : undefined} />
    </>
  );
}
