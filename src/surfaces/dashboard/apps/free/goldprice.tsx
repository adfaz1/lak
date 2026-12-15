// Daily gold pricing (`#/dashboard/apps/free/goldprice`): today's gram price (24k, other karats by purity or typed),
// its history and freshness; each piece's weight, karat, making charge, extras and margin; rounding and the guard;
// «apply prices» with a before/after preview that writes the real catalogue prices and logs the change.
// No live gold price source is reachable from this preview, so prices are typed by the merchant.
import { useEffect, useState } from 'react';
import { AlertTriangle, Coins, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { createStore } from '../../../../core/store';
import { Badge, Button, Card, CardHeader, InfoHint, Money, Ref, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Checkbox, Field, Input, Modal, Select, useToast } from '../../../../ds/kit';
import { productsStore } from '../../../merchant/stores';
import { freeAppsStore, isOn, type FreeAppId } from './registry';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import {
  GOLD_DEFAULTS, KARATS, ageHours, derive, deriveSilver, goldProblems, guard, isStale, newPiece, planApply, quote, toHalalas, toMg,
  type GoldError, type GoldSettings, type Karat, type Piece, type PriceEntry, type Rounding,
} from './goldprice-model';
import { applyGold, goldStore, savePrice } from './goldprice-run';
import { GoldFactsView } from './goldprice-store';

const sar = (h: number) => (Number.isFinite(h) ? (h / 100).toFixed(2) : '');
const grams = (mg: number) => (Number.isFinite(mg) ? String(mg / 1000) : '');

/** A decimal input that keeps what is typed (Arabic digits and decimal mark accepted) and reports the parsed value (NaN while invalid). */
function DecInput({ value, onChange, parse, show, ...p }: { value: number; onChange: (n: number) => void; parse: (s: string) => number; show: (n: number) => string; id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string; className?: string; placeholder?: string }) {
  const [text, setText] = useState(Number.isFinite(value) && value ? show(value) : '');
  useEffect(() => { if (parse(text) !== value && Number.isFinite(value)) setText(value ? show(value) : ''); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Input {...p} inputMode="decimal" dir="ltr" value={text} onChange={(e) => { setText(e.target.value); onChange(e.target.value.trim() ? parse(e.target.value) : 0); }} />;
}

/** Today's price as typed, kept for the session so leaving the page does not lose it. */
interface PriceDraft { k24: string; own: boolean; k22: string; k21: string; k18: string; silver: string }
const EMPTY: PriceDraft = { k24: '', own: false, k22: '', k21: '', k18: '', silver: '' };
const priceDraftStore = createStore.key('dashboard.freeApps.goldPriceDraft')<PriceDraft>(() => EMPTY);

export default function GoldScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const d = useAppDraft<GoldSettings>(id, GOLD_DEFAULTS, goldProblems);
  const s = d.draft;
  const errs = d.errs as GoldError[];
  const on = isOn(freeAppsStore.use(), id);
  const products = productsStore.use();
  const data = goldStore.use();
  const latest = data.prices[0];
  const lastApply = data.applies[0];
  const now = Date.now();
  const stale = isStale(latest, now, s.staleHours);
  const [ask, setAsk] = useState(false);
  const [sure, setSure] = useState(false);
  const [adding, setAdding] = useState('');
  const fmtTime = (ms: number) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(ms);
  const hrs = (h: number) => (h < 1 ? tx('أقل من ساعة', 'under an hour') : tx(`${Math.floor(h)} ساعة`, `${Math.floor(h)} h`));

  const errText: Record<GoldError, string> = {
    pieces: tx('أضف قطعة واحدة على الأقل', 'Add at least one piece'), weight: tx('الوزن بالغرام أكبر من صفر (حتى ٣ منازل عشرية)', 'Weight in grams above zero (up to 3 decimals)'),
    margin: tx('المصنعية والإضافات مبالغ صحيحة، والربح من ٠ إلى ٣٠٠٪', 'Making and extras must be valid amounts, margin 0–300%'),
    stale: tx('مدة صلاحية السعر من ١ إلى ٧٢ ساعة', 'Price freshness 1–72 hours'), guard: tx('حد التغير من ١ إلى ٥٠٪', 'Change limit 1–50%'),
  };
  const setPiece = (i: number, patch: Partial<Piece>) => d.set({ pieces: s.pieces.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const candidates = products.filter((p) => p.status !== 'archived' && !s.pieces.some((x) => x.productId === p.id));

  const rows = latest ? planApply(s.pieces, products, latest, s.rounding) : [];
  const g = latest ? guard(lastApply?.k24, latest.k24, s.guardPct) : { confirm: false, pct: 0 };
  const canApply = on && !!latest && s.pieces.length > 0 && !d.dirty && !errs.length;
  const blockWhy = !on ? tx('التطبيق موقوف.', 'The app is paused.') : !latest ? tx('سجّل سعر اليوم أولًا.', 'Record today’s price first.') : !s.pieces.length ? tx('أضف قطعة واحدة على الأقل.', 'Add at least one piece.') : d.dirty ? tx('احفظ إعدادات القطع أولًا.', 'Save the piece settings first.') : errs.length ? errText[errs[0]] : '';

  const results = (
    <Results items={[
      { label: tx('قطع مُعدّة', 'Pieces set up'), value: s.pieces.length },
      { label: tx('قطع حُدّث سعرها', 'Pieces repriced'), value: lastApply ? lastApply.pieces : 0, hint: tx('في آخر تطبيق للأسعار', 'At the last price apply') },
      { label: tx('آخر تحديث للمتجر', 'Last store update'), value: lastApply ? <span className="text-sm">{fmtTime(lastApply.at)}</span> : '—' },
      { label: tx('عمر سعر اليوم', 'Price age'), value: latest ? <span className="flex items-center gap-2 text-sm">{hrs(ageHours(latest, now))}{stale && <Badge tone="amber">{tx('قديم', 'Stale')}</Badge>}</span> : '—' },
    ]} />
  );

  const settings = (
    <>
      <PriceCard latest={latest} prev={data.prices[1]} history={data.prices} stale={stale} staleHours={s.staleHours} fmtTime={fmtTime} on={on} onSaved={() => toast({ tone: 'ok', text: tx('سُجّل سعر اليوم. راجع القطع ثم طبّق الأسعار.', 'Today’s price recorded. Review pieces, then apply.') })} />

      <Card aria-labelledby="gp-pieces">
        <CardHeader id="gp-pieces" title={tx('القطع', 'Pieces')} hint={<InfoHint>{tx('السعر = (المعدن + المصنعية + الأحجار والإضافات) × (١ + الربح) + ضريبة القيمة المضافة إذا كان المنتج خاضعًا لها، ثم التقريب.', 'Price = (metal + making + stones/extras) × (1 + margin) + VAT if the product is taxable, then rounding.')}</InfoHint>} />
        <div className="space-y-3 px-5 pb-5">
          {!s.pieces.length && <p className="text-sm text-muted">{tx('اربط منتجاتك بوزنها وعيارها ليُحسب سعرها من سعر الغرام.', 'Link your products to their weight and karat so they are priced from the gram price.')}</p>}
          {s.pieces.map((pc, i) => {
            const p = products.find((x) => x.id === pc.productId);
            const q = latest && p ? quote(pc, latest, p.taxable !== false, s.rounding) : null;
            const name = p?.name[lang] ?? pc.productId;
            return (
              <fieldset key={pc.productId} className="space-y-3 rounded-xl bg-surface-2 p-3" aria-label={name}>
                <div className="flex flex-wrap items-center gap-2">
                  <legend className="min-w-0 basis-full truncate text-sm font-semibold sm:basis-0 sm:flex-1">{name}</legend>
                  {p && <span className="text-xs text-muted">{tx('الآن', 'Now')} <Money v={p.price} /></span>}
                  {q && <Badge tone={q.price === p?.price ? 'gray' : 'brand'}>{tx('بعد التطبيق', 'After apply')} <Money v={q.price} /></Badge>}
                  <Button size="sm" variant="ghost" onClick={() => d.set({ pieces: s.pieces.filter((_, j) => j !== i) })} aria-label={tx(`أزل ${name}`, `Remove ${name}`)}><Trash2 className="size-4" aria-hidden="true" /></Button>
                </div>
                {p?.taxable === false && <p className="text-xs text-muted">{tx('المنتج مُعلَّم «غير خاضع للضريبة» في بياناته، فلا تُضاف الضريبة.', 'The product is marked non-taxable in its details, so no VAT is added.')}</p>}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Field label={tx('المعدن', 'Metal')}>{(f) => <Select {...f} value={pc.metal} onChange={(e) => setPiece(i, { metal: e.target.value as Piece['metal'] })}><option value="gold">{tx('ذهب', 'Gold')}</option><option value="silver">{tx('فضة', 'Silver')}</option></Select>}</Field>
                  {pc.metal === 'gold'
                    ? <Field label={tx('العيار', 'Karat')}>{(f) => <Select {...f} value={pc.karat} onChange={(e) => setPiece(i, { karat: Number(e.target.value) as Karat })}>{KARATS.map((k) => <option key={k} value={k}>{k}</option>)}</Select>}</Field>
                    : <Field label={tx('النقاء', 'Purity')}>{(f) => <Select {...f} value={pc.purity} onChange={(e) => setPiece(i, { purity: Number(e.target.value) as 999 | 925 })}><option value={999}>999</option><option value={925}>925</option></Select>}</Field>}
                  <Field label={tx('الوزن (غ)', 'Weight (g)')} error={!(pc.mg > 0) ? errText.weight : null}>{(f) => <DecInput {...f} value={pc.mg} parse={toMg} show={grams} onChange={(n) => setPiece(i, { mg: n })} placeholder="5.25" />}</Field>
                  <Field label={tx('المصنعية', 'Making charge')}>{(f) => <Select {...f} value={pc.makingKind} onChange={(e) => setPiece(i, { makingKind: e.target.value as Piece['makingKind'] })}><option value="gram">{tx('للغرام', 'Per gram')}</option><option value="fixed">{tx('مبلغ للقطعة', 'Per piece')}</option></Select>}</Field>
                  <Field label={tx('قيمة المصنعية (ر.س)', 'Making (SAR)')}>{(f) => <DecInput {...f} value={pc.making} parse={toHalalas} show={sar} onChange={(n) => setPiece(i, { making: n })} placeholder="0" />}</Field>
                  <Field label={tx('أحجار وإضافات (ر.س)', 'Stones & extras (SAR)')}>{(f) => <DecInput {...f} value={pc.extra} parse={toHalalas} show={sar} onChange={(n) => setPiece(i, { extra: n })} placeholder="0" />}</Field>
                  <Field label={tx('الربح ٪', 'Margin %')}>{(f) => <NumInput {...f} value={pc.margin} onChange={(n) => setPiece(i, { margin: n })} />}</Field>
                </div>
                {q && <p className="text-xs text-muted tabular-nums">{tx('المعدن', 'Metal')} {sar(q.metal)} + {tx('المصنعية', 'making')} {sar(q.making)} + {tx('إضافات', 'extras')} {sar(q.extra)} + {tx('الربح', 'margin')} {sar(q.margin)}{q.vat ? ` + ${tx('الضريبة', 'VAT')} ${sar(q.vat)}` : ''} = {sar(q.total)} → {sar(q.price)} {tx('ر.س', 'SAR')}</p>}
                {!q && latest && pc.metal === 'silver' && !latest.silver && <p className="text-xs text-amber-800 dark:text-amber-300">{tx('لا سعر للفضة اليوم؛ لن تُحدّث هذه القطعة.', 'No silver price today; this piece will not be updated.')}</p>}
              </fieldset>
            );
          })}
          <div className="flex flex-wrap items-end gap-2">
            <Field label={tx('أضف منتجًا كقطعة', 'Add a product as a piece')} className="min-w-0 flex-1 basis-56">{(f) => <Select {...f} value={adding} onChange={(e) => setAdding(e.target.value)}><option value="">{tx('اختر منتجًا', 'Choose a product')}</option>{candidates.map((p) => <option key={p.id} value={p.id}>{p.name[lang]}</option>)}</Select>}</Field>
            <Button variant="secondary" disabled={!adding} onClick={() => { d.set({ pieces: [...s.pieces, newPiece(adding)] }); setAdding(''); }}><Plus className="size-4" aria-hidden="true" />{tx('أضف', 'Add')}</Button>
          </div>
          {(['weight', 'margin'] as const).filter((k) => errs.includes(k)).map((k) => <p key={k} className="text-xs font-medium text-red-600 dark:text-red-400">{errText[k]}</p>)}
        </div>
      </Card>

      <Card aria-labelledby="gp-rules">
        <CardHeader id="gp-rules" title={tx('التقريب والحماية', 'Rounding and safeguards')} />
        <div className="space-y-4 px-5 pb-5">
          <div className="space-y-2">
            <p className="text-[13px] font-semibold text-fg">{tx('تقريب السعر النهائي', 'Round the final price')}</p>
            <Segmented label={tx('خطوة التقريب', 'Rounding step')} value={String(s.rounding.step)} onChange={(v) => d.set({ rounding: { ...s.rounding, step: Number(v) as Rounding['step'] } })}
              options={[{ value: '0', label: tx('بلا', 'None') }, { value: '100', label: tx('ريال', '1 SAR') }, { value: '500', label: tx('٥ ريال', '5 SAR') }, { value: '1000', label: tx('١٠ ريال', '10 SAR') }]} />
            {s.rounding.step > 0 && <Segmented label={tx('اتجاه التقريب', 'Direction')} value={s.rounding.mode} onChange={(v) => d.set({ rounding: { ...s.rounding, mode: v as Rounding['mode'] } })} options={[{ value: 'up', label: tx('للأعلى', 'Up') }, { value: 'nearest', label: tx('للأقرب', 'Nearest') }]} />}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tx('السعر قديم بعد (ساعات)', 'Price is stale after (hours)')} error={errs.includes('stale') ? errText.stale : null}>{(f) => <NumInput {...f} value={s.staleHours} onChange={(n) => d.set({ staleHours: n })} />}</Field>
            <Field label={tx('اطلب تأكيدًا إذا تغيّر السعر أكثر من ٪', 'Confirm if the price moved more than %')} error={errs.includes('guard') ? errText.guard : null} hint={tx('مقارنة بآخر سعر طُبّق', 'Against the last applied price')}>{(f) => <NumInput {...f} value={s.guardPct} onChange={(n) => d.set({ guardPct: n })} />}</Field>
          </div>
          <ToggleRow label={tx('اعرض الوزن والعيار والمصنعية في صفحة المنتج', 'Show weight, karat and making on the product page')} checked={s.facts} onChange={(v) => d.set({ facts: v })} />
          <Alert tone="info" title={tx('ملاحظة عن الضريبة', 'A note on VAT')}>{tx('في السعودية قد يكون الذهب الاستثماري (نقاء ٩٩٪ فأكثر) خاضعًا لنسبة الصفر. التطبيق لا يقرر ذلك: يضيف الضريبة حسب خانة «خاضع للضريبة» في بيانات كل منتج. راجع محاسبك.', 'In Saudi Arabia investment gold (99%+ purity) may be zero-rated. The app does not decide this: it adds VAT by each product’s “taxable” setting. Check with your accountant.')}</Alert>
        </div>
      </Card>

      <Card aria-labelledby="gp-apply">
        <CardHeader id="gp-apply" title={tx('تطبيق الأسعار على المتجر', 'Apply prices to the store')} />
        <div className="space-y-3 px-5 pb-5">
          {latest && stale && <Alert tone="warn" title={tx('سعر اليوم قديم', 'Today’s price is stale')}>{tx(`آخر سعر سُجّل قبل ${hrs(ageHours(latest, now))}. حدّثه قبل التطبيق.`, `The last price was recorded ${hrs(ageHours(latest, now))} ago. Update it before applying.`)}</Alert>}
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 basis-full text-sm text-muted sm:basis-0">{canApply ? tx(`${rows.filter((r) => !r.skip && r.before !== r.after).length} قطعة سيتغير سعرها`, `${rows.filter((r) => !r.skip && r.before !== r.after).length} pieces will change price`) : blockWhy}</p>
            <Button disabled={!canApply} onClick={() => { setSure(false); setAsk(true); }}><RefreshCw className="size-4" aria-hidden="true" />{tx('طبّق الأسعار', 'Apply prices')}</Button>
          </div>
          {data.applies.length > 0 && (
            <ul className="divide-y divide-border rounded-xl border border-border text-sm">
              {data.applies.slice(0, 5).map((a) => <li key={a.at} className="flex flex-wrap gap-x-3 px-3 py-2"><span className="font-medium">{fmtTime(a.at)}</span><span className="text-muted">{a.by}</span><span className="min-w-0 flex-1">{tx(`${a.pieces} قطعة · عيار ٢٤ ${sar(a.k24)} ر.س`, `${a.pieces} piece${a.pieces === 1 ? '' : 's'} · 24k SAR ${sar(a.k24)}`)}{a.skipped ? tx(` · تُخطّي ${a.skipped}`, ` · ${a.skipped} skipped`) : ''}</span></li>)}
            </ul>
          )}
        </div>
      </Card>
    </>
  );

  const first = s.pieces.find((p) => p.mg > 0);
  const fp = first && products.find((p) => p.id === first.productId);
  const fq = first && fp && latest ? quote(first, latest, fp.taxable !== false, s.rounding) : null;
  const preview = (
    <PreviewFrame page={tx('صفحة المنتج', 'Product page')} note={tx('من أول قطعة في قائمتك وسعر اليوم المسجل.', 'From your first piece and today’s recorded price.')}>
      {first && fp ? (
        <div className="space-y-3">
          <p className="text-sm font-semibold">{fp.name[lang]}</p>
          <p className="text-lg font-semibold"><Money v={fq?.price ?? fp.price} /></p>
          {s.facts ? <GoldFactsView piece={first} entry={latest} /> : <p className="text-xs text-muted">{tx('تفاصيل الوزن والعيار مخفية في صفحة المنتج.', 'Weight and karat details are hidden on the product page.')}</p>}
        </div>
      ) : <p className="py-10 text-center text-sm text-muted">{tx('أضف قطعة بوزنها لعرض المعاينة', 'Add a piece with its weight to preview')}</p>}
    </PreviewFrame>
  );

  const confirmRows = rows;
  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
      {ask && latest && (
        <Modal size="lg" title={tx('تطبيق أسعار الذهب', 'Apply gold prices')} description={tx(`بسعر عيار ٢٤: ${sar(latest.k24)} ر.س للغرام · سُجّل ${fmtTime(latest.at)}`, `At 24k SAR ${sar(latest.k24)}/g · recorded ${fmtTime(latest.at)}`)} onClose={() => setAsk(false)}
          footer={<><Button variant="secondary" onClick={() => setAsk(false)}>{tx('إلغاء', 'Cancel')}</Button><Button disabled={g.confirm && !sure} onClick={() => {
            const r = applyGold(s, latest);
            setAsk(false);
            toast({ tone: 'ok', text: tx(`حُدّث سعر ${r.changed} قطعة في المتجر.`, `${r.changed} pieces repriced in the store.`) });
          }}>{tx('طبّق الآن', 'Apply now')}</Button></>}>
          <div className="space-y-3">
            {g.confirm && (
              <Alert tone="warn" title={tx(`تغيّر السعر ${g.pct}٪ منذ آخر تطبيق`, `The price moved ${g.pct}% since the last apply`)}>
                <p>{tx(`أكثر من حدّك (${s.guardPct}٪). تأكد أن السعر مكتوب صحيحًا.`, `More than your limit (${s.guardPct}%). Make sure it was typed correctly.`)}</p>
                <div className="mt-2 flex items-center gap-2"><Checkbox checked={sure} onChange={setSure} label={tx('تأكدت من السعر', 'I checked the price')} /><span className="text-sm">{tx('تأكدت من السعر وأريد التطبيق', 'I checked the price and want to apply')}</span></div>
              </Alert>
            )}
            {stale && <Alert tone="warn" title={tx('السعر قديم', 'The price is stale')}>{tx(`مسجّل قبل ${hrs(ageHours(latest, now))}.`, `Recorded ${hrs(ageHours(latest, now))} ago.`)}</Alert>}
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-border text-xs text-muted"><th scope="col" className="px-3 py-2 text-start">{tx('القطعة', 'Piece')}</th><th scope="col" className="px-3 py-2 text-end">{tx('قبل', 'Before')}</th><th scope="col" className="px-3 py-2 text-end">{tx('بعد', 'After')}</th><th scope="col" className="px-3 py-2 text-end">{tx('الفرق', 'Change')}</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {confirmRows.map((r) => (
                    <tr key={r.productId}>
                      <td className="px-3 py-2">{r.name[lang]}{r.skip && <span className="block text-xs text-amber-800 dark:text-amber-300">{r.skip === 'noSilver' ? tx('يُتخطّى: لا سعر فضة', 'Skipped: no silver price') : r.skip === 'archived' ? tx('يُتخطّى: مؤرشف', 'Skipped: archived') : tx('يُتخطّى: غير موجود', 'Skipped: not found')}</span>}</td>
                      <td className="px-3 py-2 text-end"><Money v={r.before} /></td>
                      <td className="px-3 py-2 text-end font-semibold">{r.skip ? '—' : <Money v={r.after} />}</td>
                      <td className={cn('px-3 py-2 text-end tabular-nums', r.after > r.before ? 'text-red-700 dark:text-red-400' : r.after < r.before ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted')}>{r.skip ? '' : <bdi dir="ltr">{r.after - r.before > 0 ? '+' : ''}{sar(r.after - r.before)}</bdi>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted">{tx('يُكتب السعر الجديد على المنتج وكل خياراته، ويُزال «السعر قبل الخصم» حتى لا يظهر خصم غير حقيقي. يُسجَّل التغيير في سجل النشاط.', 'The new price is written to the product and all its options, and the “was” price is removed so no false discount shows. The change is logged.')}</p>
          </div>
        </Modal>
      )}
    </>
  );
}

function PriceCard({ latest, prev, history, stale, staleHours, fmtTime, on, onSaved }: { latest?: PriceEntry; prev?: PriceEntry; history: PriceEntry[]; stale: boolean; staleHours: number; fmtTime: (ms: number) => string; on: boolean; onSaved: () => void }) {
  const tx = useTx();
  const pd = priceDraftStore.use();
  const set = (patch: Partial<PriceDraft>) => priceDraftStore.set((x) => ({ ...x, ...patch }));
  const [tried, setTried] = useState(false);
  const k24 = toHalalas(pd.k24);
  const ownOf = (v: string) => (v.trim() ? toHalalas(v) : undefined);
  const own: Partial<Record<Karat, number>> = pd.own ? Object.fromEntries(([22, 21, 18] as const).map((k) => [k, ownOf(pd[`k${k}`])]).filter(([, v]) => v !== undefined)) : {};
  const silver = pd.silver.trim() ? toHalalas(pd.silver) : undefined;
  const bad24 = !(k24 > 0);
  const badOwn = Object.values(own).some((v) => !(v! > 0));
  const badSilver = silver !== undefined && !(silver > 0);
  const invalid = bad24 || badOwn || badSilver;
  const save = () => {
    setTried(true);
    if (invalid) return;
    savePrice({ k24, ...(Object.keys(own).length ? { own } : {}), ...(silver ? { silver } : {}) });
    priceDraftStore.set(EMPTY); setTried(false); onSaved();
  };
  const change = latest && prev ? ((latest.k24 - prev.k24) / prev.k24) * 100 : null;
  return (
    <Card aria-labelledby="gp-price">
      <CardHeader id="gp-price" title={tx('سعر غرام اليوم', 'Today’s gram price')} hint={<InfoHint>{tx('لا يتصل التطبيق بمزوّد أسعار عالمي في هذه المعاينة؛ أدخل السعر الذي تعتمده. العيارات الأخرى تُحسب بالنقاء (العيار ÷ ٢٤) ما لم تكتبها بنفسك.', 'This preview does not connect to a live price provider; type the price you use. Other karats follow purity (karat ÷ 24) unless you type them.')}</InfoHint>} />
      <div className="space-y-4 px-5 pb-5">
        {latest ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-surface-2 p-3 text-sm">
            <Coins className="size-5 text-amber-600" aria-hidden="true" />
            {KARATS.map((k) => <span key={k}><span className="text-muted">{tx(`عيار ${k}`, `${k}k`)}</span> <Money v={k === 24 ? latest.k24 : latest.own?.[k] ?? derive(latest.k24, k)} className="font-semibold" /></span>)}
            {latest.silver ? <span><span className="text-muted">{tx('فضة 999', 'Silver 999')}</span> <Money v={latest.silver} className="font-semibold" /></span> : null}
            <span className="ms-auto text-xs text-muted">{fmtTime(latest.at)} · {latest.by}{change !== null && <> · <bdi dir="ltr">{change > 0 ? '+' : ''}{change.toFixed(1)}%</bdi></>}</span>
            {stale && <Badge tone="amber" icon={<AlertTriangle className="size-3" aria-hidden="true" />}>{tx(`أقدم من ${staleHours} ساعة`, `Older than ${staleHours} h`)}</Badge>}
          </div>
        ) : <Alert tone="info" title={tx('لا سعر مسجّل بعد', 'No price recorded yet')}>{tx('سجّل سعر غرام عيار ٢٤ لتُحسب القطع.', 'Record the 24k gram price to price your pieces.')}</Alert>}
        <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('عيار ٢٤ (ر.س للغرام)', '24k (SAR per gram)')} error={tried && bad24 ? tx('اكتب سعرًا أكبر من صفر، حتى منزلتين عشريتين', 'Type a price above zero, up to 2 decimals') : null}>{(f) => <Input {...f} inputMode="decimal" dir="ltr" value={pd.k24} onChange={(e) => set({ k24: e.target.value })} placeholder="0.00" />}</Field>
            <Field label={tx('فضة 999 (ر.س للغرام)', 'Silver 999 (SAR per gram)')} optional error={tried && badSilver ? tx('سعر غير صحيح', 'Invalid price') : null}>{(f) => <Input {...f} inputMode="decimal" dir="ltr" value={pd.silver} onChange={(e) => set({ silver: e.target.value })} placeholder="0.00" />}</Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={pd.own} onChange={(v) => set({ own: v })} label={tx('أكتب أسعار العيارات الأخرى بنفسي', 'I’ll type the other karats myself')} />{tx('أكتب أسعار العيارات الأخرى بنفسي', 'I’ll type the other karats myself')}</label>
          <div className="grid grid-cols-3 gap-3">
            {([22, 21, 18] as const).map((k) => (
              <Field key={k} label={tx(`عيار ${k}`, `${k}k`)} error={tried && pd.own && own[k] !== undefined && !(own[k]! > 0) ? tx('غير صحيح', 'Invalid') : null}>
                {(f) => pd.own
                  ? <Input {...f} inputMode="decimal" dir="ltr" value={pd[`k${k}`]} onChange={(e) => set({ [`k${k}`]: e.target.value } as Partial<PriceDraft>)} placeholder={k24 > 0 ? sar(derive(k24, k)) : '0.00'} />
                  : <Input {...f} dir="ltr" readOnly value={k24 > 0 ? sar(derive(k24, k)) : ''} placeholder="—" className="bg-surface-2" />}
              </Field>
            ))}
          </div>
          {silver !== undefined && silver > 0 && <p className="text-xs text-muted">{tx(`فضة 925: ${sar(deriveSilver(silver, 925))} ر.س للغرام`, `925 silver: SAR ${sar(deriveSilver(silver, 925))} per gram`)}</p>}
          <Button type="submit" disabled={!on}>{tx('سجّل سعر اليوم', 'Record today’s price')}</Button>
        </form>
        {history.length > 1 && (
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">{tx(`السجل (${history.length})`, `History (${history.length})`)}</summary>
            <ul className="mt-2 divide-y divide-border rounded-xl border border-border">{history.slice(0, 15).map((h) => <li key={h.at} className="flex flex-wrap gap-x-3 px-3 py-2"><span>{fmtTime(h.at)}</span><span className="text-muted">{h.by}</span><span className="ms-auto">{tx('عيار ٢٤', '24k')} <Money v={h.k24} /></span></li>)}</ul>
          </details>
        )}
        <p className="text-xs text-muted"><Ref>{tx('السعر يدوي', 'Manual price')}</Ref> · {tx('تنبيه عند قِدم السعر وحماية من الأخطاء الكبيرة عند التطبيق.', 'Stale-price warning and a safeguard against big typos when applying.')}</p>
      </div>
    </Card>
  );
}
