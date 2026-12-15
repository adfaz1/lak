// Pick list (`#/dashboard/orders/pick?refs=…`): one sheet for the selected orders, grouped by warehouse and
// product/variant, with the orders each line serves. Prints on A4 (only the sheet); readable as cards at 390px.
import { Download, ListChecks, MapPin, Printer } from 'lucide-react';
import { useLang } from '../../../core/lang';
import type { Route } from '../../../core/router';
import { levelsStore, logAction, ordersStore, settingsStore, testStore } from '../../merchant/stores';
import { LOCATIONS, type Order } from '../../merchant/domain';
import { Alert, PageHeader, useToast } from '../../../ds/kit';
import { Badge, Button, Card, EmptyState, InfoHint, Ref, useTx } from '../../../ds/ui';
import { downloadCsv } from '../finance/download';
import { orderPerms } from './model';
import { ohref } from './ui';
import { pickJobStore } from './print-link';
import { pickCsv, pickList, type PickRow, type PickSkip } from './pick-model';

export default function PickListView({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const perms = orderPerms(testStore.use().role);
  const all = ordersStore.use();
  const levels = levelsStore.use();
  const store = settingsStore.use().store;
  const job = pickJobStore.use();
  const refs = route.query.get('job') && route.query.get('job') === job.id ? job.refs : (route.query.get('refs') ?? '').split(',').filter(Boolean);
  const orders = refs.map((r) => all.find((o) => o.ref === r)).filter((o): o is Order => !!o);
  const p = pickList(orders, levels, lang);
  const back = { href: ohref(), label: tx('الطلبات', 'Orders') };
  const locName = (l: string | null) => (l ? LOCATIONS[l][lang] : tx('بلا مخزون مسجّل', 'No stock on record'));
  const why: Record<PickSkip, string> = { cancelled: tx('ملغى', 'cancelled'), unpaid: tx('لم يُدفع', 'not paid'), nothing: tx('لا شيء متبقٍ للتجهيز', 'nothing left to pick') };
  const byLoc = p.rows.reduce<Map<string, PickRow[]>>((m, r) => m.set(r.loc ?? '-', [...(m.get(r.loc ?? '-') ?? []), r]), new Map());
  const today = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' }).format(new Date());

  const print = () => {
    logAction('orders', { ar: `طُبعت قائمة تجهيز: ${p.orders.length} طلب، ${p.units} قطعة`, en: `Pick list printed: ${p.orders.length} orders, ${p.units} units` }, { target: p.orders.slice(0, 10).join(',') });
    toast({ tone: 'ok', text: tx('أُرسلت قائمة التجهيز للطباعة', 'Pick list sent to print') });
    window.setTimeout(() => window.print(), 50);
  };
  const csv = () => {
    downloadCsv(`pick-list-${new Date().toISOString().slice(0, 10)}.csv`, pickCsv(p, (l) => LOCATIONS[l][lang], lang));
    logAction('orders', { ar: `نُزّلت قائمة تجهيز CSV: ${p.orders.length} طلب`, en: `Pick list CSV downloaded: ${p.orders.length} orders` });
  };

  if (!perms.see) return <div className="space-y-6"><PageHeader back={back} title={tx('قائمة التجهيز', 'Pick list')} /><Card><EmptyState as="h2" title={tx('لا تملك صلاحية عرض الطلبات', 'You do not have access to orders')} /></Card></div>;

  return (
    <div className="space-y-6">
      <style>{`@media print {
        body * { visibility: hidden !important; }
        .lak-print, .lak-print * { visibility: visible !important; }
        .lak-print { position: absolute; inset: 0; margin: 0; padding: 0; }
        .lak-doc { box-shadow: none !important; border: none !important; margin: 0 !important; max-width: none !important; }
        .lak-noprint { display: none !important; }
        .lak-pick-table { display: table !important; }
        .lak-pick-cards { display: none !important; }
        .lak-pick-table tbody { break-inside: avoid; }
        @page { size: A4; margin: 12mm; }
      }`}</style>
      <div className="lak-noprint space-y-4">
        <PageHeader back={back} title={tx('قائمة التجهيز', 'Pick list')}
          description={p.rows.length ? tx(`${p.orders.length} طلب · ${p.units} قطعة · ${p.rows.length} سطر`, `${p.orders.length} orders · ${p.units} units · ${p.rows.length} lines`) : undefined}
          actions={p.rows.length ? <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={csv}><Download className="size-4" aria-hidden="true" />CSV</Button><Button onClick={print} className="bg-brand-gradient hover:opacity-95"><Printer className="size-4" aria-hidden="true" />{tx('اطبع', 'Print')}</Button></div> : undefined} />
        {p.rows.length > 0 && <Alert tone="info" title={<span className="flex items-center gap-1.5">{tx('من أين تُؤخذ القطع', 'Where units come from')}<InfoHint>{tx('لا تُسجّل الرفوف بعد؛ الموقع هو المستودع.', 'Shelves are not recorded yet; the location is the warehouse.')}</InfoHint></span>}>
          {tx('«محجوز» = حُجزت للطلب في ذلك المستودع. «مقترح» = لا حجز مسجّل، فاقترحنا المستودع الذي فيه أكثر مخزون. لا يتغير المخزون بالطباعة؛ يخرج عند إصدار الملصق.', '“Held” = reserved for the order at that warehouse. “Suggested” = no hold on record, so we suggest the warehouse with the most stock. Printing does not move stock; it leaves when the label is issued.')}
        </Alert>}
        {p.skipped.length > 0 && <Alert tone="warn" title={tx(`استُبعد ${p.skipped.length} طلب`, `${p.skipped.length} orders left out`)}>
          <span className="flex flex-wrap gap-x-3 gap-y-1">{p.skipped.slice(0, 12).map((s) => <a key={s.ref} href={ohref(s.ref)} className="hover:underline"><Ref>#{s.ref}</Ref> · {why[s.why]}</a>)}{p.skipped.length > 12 && <span>…</span>}</span>
        </Alert>}
      </div>

      {!p.rows.length ? (
        <Card className="lak-noprint"><EmptyState as="h2" icon={<ListChecks className="size-6" aria-hidden="true" />} title={tx('لا شيء للتجهيز', 'Nothing to pick')}>{tx('حدد طلبات مدفوعة لم تُجهّز من قائمة الطلبات، ثم «قائمة التجهيز».', 'Select paid, unfulfilled orders in the list, then “Pick list”.')}</EmptyState></Card>
      ) : (
        <div className="lak-print">
          <article className="lak-doc mx-auto max-w-[210mm] rounded-2xl border border-border bg-white p-4 text-[13px] text-neutral-900 shadow-sm sm:p-8" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-300 pb-3">
              <div><p className="text-lg font-bold">{tx('قائمة التجهيز', 'Pick list')}</p><p className="text-neutral-600">{store.name}</p></div>
              <div className="text-end text-[12px] text-neutral-600"><p>{today}</p><p>{tx(`${p.orders.length} طلب · ${p.units} قطعة`, `${p.orders.length} orders · ${p.units} units`)}</p></div>
            </header>

            <table className="lak-pick-table mt-4 hidden w-full border-collapse text-[12px] sm:table">
              <thead><tr className="border-y border-neutral-300 bg-neutral-50">
                <th className="w-8 px-2 py-2" aria-label="✓" /><th className="px-2 py-2 text-start">{tx('الصنف', 'Item')}</th><th className="px-2 py-2 text-start">SKU</th>
                <th className="px-2 py-2 text-end">{tx('الكمية', 'Qty')}</th><th className="px-2 py-2 text-start">{tx('الطلبات', 'Orders')}</th>
              </tr></thead>
              {[...byLoc.entries()].map(([loc, rows]) => (
                <tbody key={loc}>
                  <tr className="bg-neutral-100"><th colSpan={5} className="px-2 py-1.5 text-start text-[12px] font-bold"><MapPin className="me-1 inline size-3.5" aria-hidden="true" />{locName(loc === '-' ? null : loc)} · {tx(`${rows.reduce((s, r) => s + r.qty, 0)} قطعة`, `${rows.reduce((s, r) => s + r.qty, 0)} units`)}</th></tr>
                  {rows.map((r) => (
                    <tr key={`${r.sku}-${r.source}`} className="border-b border-neutral-200 align-top">
                      <td className="px-2 py-2"><span className="inline-block size-4 rounded border border-neutral-500" aria-hidden="true" /></td>
                      <td className="px-2 py-2">{r.name[lang]}{r.variant && <span className="text-neutral-500"> · {r.variant[lang]}</span>}{r.source !== 'held' && <span className="ms-1 text-[11px] text-neutral-500">({r.source === 'suggested' ? tx('مقترح', 'suggested') : tx('لا مخزون', 'no stock')})</span>}</td>
                      <td className="px-2 py-2"><Ref>{r.sku}</Ref></td>
                      <td className="px-2 py-2 text-end text-[15px] font-bold tabular-nums">{r.qty}</td>
                      <td className="px-2 py-2 text-[11px] text-neutral-600">{r.orders.map((x) => <span key={x.ref} className="me-2 inline-block whitespace-nowrap" dir="ltr">#{x.ref}×{x.qty}</span>)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>

            <div className="lak-pick-cards mt-3 space-y-4 sm:hidden">
              {[...byLoc.entries()].map(([loc, rows]) => (
                <section key={loc} aria-label={locName(loc === '-' ? null : loc)}>
                  <h2 className="mb-1.5 flex items-center gap-1 text-[13px] font-bold"><MapPin className="size-3.5" aria-hidden="true" />{locName(loc === '-' ? null : loc)}</h2>
                  <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-300">
                    {rows.map((r) => (
                      <li key={`${r.sku}-${r.source}`} className="flex items-start gap-3 px-3 py-2.5">
                        <span className="mt-0.5 inline-block size-4 shrink-0 rounded border border-neutral-500" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{r.name[lang]}{r.variant && <span className="font-normal text-neutral-500"> · {r.variant[lang]}</span>}</p>
                          <p className="text-[11px] text-neutral-500"><Ref>{r.sku}</Ref>{r.source !== 'held' && ` · ${r.source === 'suggested' ? tx('مقترح', 'suggested') : tx('لا مخزون', 'no stock')}`}</p>
                          <p className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-neutral-600">{r.orders.map((x) => <span key={x.ref} dir="ltr">#{x.ref}×{x.qty}</span>)}</p>
                        </div>
                        <span className="text-[18px] font-bold tabular-nums">{r.qty}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            <footer className="mt-4 border-t border-neutral-300 pt-3 text-[11px] text-neutral-600">
              <p>{tx('الطلبات المشمولة: ', 'Orders included: ')}<span dir="ltr">{p.orders.map((r) => `#${r}`).join('  ')}</span></p>
              <p className="mt-1">{tx('بعد الجمع: جهّز كل طلب من صفحته أو «أصدر الملصقات» من القائمة.', 'After picking: fulfil each order from its page, or “Issue labels” from the list.')}</p>
            </footer>
          </article>
          <p className="lak-noprint mt-3 flex justify-center"><Badge tone="gray">{tx('A4 · يُطبع الورق فقط', 'A4 · only the sheet prints')}</Badge></p>
        </div>
      )}
    </div>
  );
}
