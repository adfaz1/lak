// Contact & follow buttons settings (`#/dashboard/apps/free/follow`): the channels (validated per kind, reorderable),
// where and when the floating button shows, the footer «Follow us» row, a live preview, and clicks per channel from
// real taps in the store this session.
import { useState } from 'react';
import { ArrowDown, ArrowUp, Download, Plus, Share2, Trash2, X } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, IconButton, InfoHint, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Select, Switch } from '../../../../ds/kit';
import { settingsStore } from '../../../merchant/stores';
import { SOCIAL_IDS } from '../../../merchant/workspace';
import { freeAppsStore, type FreeAppId } from './registry';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { FOLLOW_DEFAULTS, KINDS, KIND_HINT, KIND_NAME, MAX_CHANNELS, MAX_DELAY, PAGES, channelLink, clickCounts, floatingChannels, followProblems, footerChannels, invalidIds, move, nextChannelId, parseHandle, type Channel, type ChannelKind, type FollowError, type FollowPage, type FollowSettings } from './follow-model';
import { ChannelIcon, ChannelList, followLogStore, waBubbleShown } from './follow-store';

const PAGE_NAME: Record<FollowPage, [string, string]> = { home: ['الرئيسية', 'Home'], product: ['صفحة المنتج', 'Product'], category: ['التصنيفات', 'Categories'], cart: ['الحقيبة', 'Bag'], other: ['بقية الصفحات', 'Other pages'] };

export default function FollowScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<FollowSettings>(id, FOLLOW_DEFAULTS, followProblems);
  const s = d.draft;
  const errs = d.errs as FollowError[];
  const apps = freeAppsStore.use();
  const log = followLogStore.use();
  const social = settingsStore.use().store.social ?? {};
  const waBubble = waBubbleShown(apps);
  const bad = new Set(invalidIds(s));
  const [kind, setKind] = useState<ChannelKind>('whatsapp');
  const [value, setValue] = useState('');
  const [tried, setTried] = useState(false);
  const newOk = !!channelLink({ kind, value });
  const errText: Record<FollowError, string> = {
    none: tx('أضف قناة واحدة مفعّلة على الأقل', 'Add at least one channel that is on'), invalid: tx('صحّح القنوات المعلّمة بالأحمر', 'Fix the channels marked in red'),
    dup: tx('قناة مكررة', 'A channel is listed twice'), label: tx('اكتب نص الزر باللغتين (حتى ٣٠ حرفًا)', 'Write the button text in both languages (up to 30 characters)'),
    pages: tx('اختر صفحة واحدة على الأقل', 'Choose at least one page'), delay: tx(`التأخير من 0 إلى ${MAX_DELAY} ثانية`, `Delay from 0 to ${MAX_DELAY} seconds`), many: tx(`حتى ${MAX_CHANNELS} قناة`, `Up to ${MAX_CHANNELS} channels`),
  };
  const setCh = (list: Channel[]) => d.set({ channels: list });
  const add = () => {
    setTried(true);
    if (!newOk || s.channels.length >= MAX_CHANNELS) return;
    setCh([...s.channels, { id: nextChannelId(s.channels), kind, value: value.trim(), on: true }]);
    setValue(''); setTried(false);
  };
  // The store's social accounts (Settings → Store) not yet in the list.
  const importable = SOCIAL_IDS.flatMap((k) => {
    const url = social[k]?.trim();
    const kk = k as ChannelKind;
    if (!url || !KINDS.includes(kk) || !parseHandle(kk, url)) return [];
    return s.channels.some((c) => c.kind === kk && channelLink(c) === channelLink({ kind: kk, value: url })) ? [] : [{ kind: kk, value: url }];
  });
  const doImport = () => {
    let list = s.channels;
    for (const x of importable) list = [...list, { id: nextChannelId(list), kind: x.kind, value: x.value, on: true }];
    setCh(list);
  };
  const counts = clickCounts(s.channels, log.clicks);
  const total = log.clicks.length;
  const top = counts.find((c) => c.n > 0);
  const topCh = top && s.channels.find((c) => c.id === top.id);

  const results = (
    <Results items={[
      { label: tx('نقرات على القنوات', 'Channel taps'), value: total, sim: true, hint: tx('من نقرات المتجر في هذه الجلسة', 'Store taps this session') },
      { label: tx('فتح الزر العائم', 'Button opened'), value: log.opens, sim: true },
      { label: tx('الأكثر نقرًا', 'Most tapped'), value: topCh ? KIND_NAME[topCh.kind][lang] : '—' },
      { label: tx('قنوات مفعّلة', 'Channels on'), value: d.saved.channels.filter((c) => c.on).length },
    ]} />
  );

  const settings = (
    <>
      {waBubble && s.channels.some((c) => c.kind === 'whatsapp') && (
        <Alert tone="info" title={tx('زر واتساب يظهر من تطبيق «واتساب للأعمال»', 'The WhatsApp button already shows from the “WhatsApp Business” app')}>
          {tx('حتى لا يرى العميل زرّي واتساب، لا نكرر واتساب في قائمة الزر العائم ونرفع الزر فوقه إن كانا في الجهة نفسها.', 'So shoppers never see two WhatsApp buttons, WhatsApp is left out of this floating list, and this button sits above it when on the same side.')}{' '}
          <a className="font-semibold underline" href={link('/dashboard/apps/free/whatsapp')}>{tx('إعدادات واتساب', 'WhatsApp settings')}</a>
        </Alert>
      )}
      <Card aria-labelledby="fl-ch">
        <CardHeader id="fl-ch" title={tx('قنواتك', 'Your channels')} hint={<InfoHint>{tx('الترتيب هنا هو ترتيبها للعميل. لا نعرض أعداد المتابعين.', 'This order is the order shoppers see. No follower counts are shown.')}</InfoHint>}
          action={importable.length ? <Button size="sm" variant="secondary" onClick={doImport}><Download className="size-4" aria-hidden="true" />{tx(`استورد ${importable.length} من حسابات المتجر`, `Import ${importable.length} from store accounts`)}</Button> : undefined} />
        {s.channels.length ? (
          <ul className="divide-y divide-border px-5">
            {s.channels.map((c, i) => {
              const n = counts.find((x) => x.id === c.id)?.n ?? 0;
              const invalid = bad.has(c.id);
              return (
                <li key={c.id} className="flex flex-wrap items-start gap-3 py-3">
                  <span className="mt-1 grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-muted"><ChannelIcon kind={c.kind} /></span>
                  <div className="min-w-0 flex-1 basis-48">
                    <Field label={<span className="flex items-center gap-2">{KIND_NAME[c.kind][lang]}{waBubble && c.kind === 'whatsapp' && <Badge tone="gray">{tx('من تطبيق واتساب', 'Via WhatsApp app')}</Badge>}<span className="text-xs font-normal text-muted">{tx(`${n} نقرة`, `${n} taps`)}</span></span>}
                      error={invalid ? KIND_HINT[c.kind][lang] : null}>
                      {(p) => <Input {...p} dir="ltr" value={c.value} onChange={(e) => setCh(s.channels.map((x) => (x.id === c.id ? { ...x, value: e.target.value } : x)))} />}
                    </Field>
                  </div>
                  <div className="mt-6 flex items-center gap-1">
                    <Switch checked={c.on} onChange={(v) => setCh(s.channels.map((x) => (x.id === c.id ? { ...x, on: v } : x)))} label={tx(`إظهار ${KIND_NAME[c.kind].ar}`, `Show ${KIND_NAME[c.kind].en}`)} />
                    <IconButton label={tx('للأعلى', 'Move up')} disabled={i === 0} onClick={() => setCh(move(s.channels, i, -1))}><ArrowUp className="size-4" aria-hidden="true" /></IconButton>
                    <IconButton label={tx('للأسفل', 'Move down')} disabled={i === s.channels.length - 1} onClick={() => setCh(move(s.channels, i, 1))}><ArrowDown className="size-4" aria-hidden="true" /></IconButton>
                    <IconButton label={tx('احذف', 'Delete')} onClick={() => setCh(s.channels.filter((x) => x.id !== c.id))}><Trash2 className="size-4" aria-hidden="true" /></IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="px-5 pb-2 text-sm text-muted">{tx('لا قنوات بعد. أضف رقم واتساب أو حساباتك.', 'No channels yet. Add a WhatsApp number or your accounts.')}</p>}
        <form className="grid gap-3 border-t border-border px-5 py-4 sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <Field label={tx('القناة', 'Channel')}>{(p) => <Select {...p} value={kind} onChange={(e) => { setKind(e.target.value as ChannelKind); setTried(false); }}>{KINDS.map((k) => <option key={k} value={k}>{KIND_NAME[k][lang]}</option>)}</Select>}</Field>
          <Field label={tx('الرقم أو الحساب', 'Number or account')} error={tried && !newOk ? KIND_HINT[kind][lang] : tried && s.channels.length >= MAX_CHANNELS ? errText.many : null}>
            {(p) => <Input {...p} dir="ltr" value={value} placeholder={KIND_HINT[kind][lang]} onChange={(e) => { setValue(e.target.value); setTried(false); }} />}
          </Field>
          <Button type="submit" variant="secondary"><Plus className="size-4" aria-hidden="true" />{tx('أضف', 'Add')}</Button>
        </form>
        {(errs.includes('dup') || errs.includes('none')) && s.channels.length > 0 && <p className="px-5 pb-4 text-xs font-medium text-red-600 dark:text-red-400">{errText[errs.includes('dup') ? 'dup' : 'none']}</p>}
      </Card>
      <Card aria-labelledby="fl-where">
        <CardHeader id="fl-where" title={tx('الزر العائم', 'Floating button')} />
        <div className="space-y-4 px-5 pb-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('نص الزر بالعربية', 'Button text (Arabic)')} error={errs.includes('label') && !s.label.ar.trim() ? errText.label : null}>{(p) => <Input {...p} dir="rtl" maxLength={30} value={s.label.ar} onChange={(e) => d.set({ label: { ...s.label, ar: e.target.value } })} />}</Field>
            <Field label={tx('نص الزر بالإنجليزية', 'Button text (English)')} error={errs.includes('label') && !s.label.en.trim() ? errText.label : null}>{(p) => <Input {...p} dir="ltr" maxLength={30} value={s.label.en} onChange={(e) => d.set({ label: { ...s.label, en: e.target.value } })} />}</Field>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm font-medium text-fg">{tx('الجهة', 'Side')}</span>
            <Segmented label={tx('الجهة', 'Side')} value={s.side} onChange={(v) => d.set({ side: v })} options={[{ value: 'start', label: tx('اليمين', 'Left') }, { value: 'end', label: tx('اليسار', 'Right') }]} /></div>
          <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm font-medium text-fg">{tx('الأجهزة', 'Devices')}</span>
            <Segmented label={tx('الأجهزة', 'Devices')} value={s.devices} onChange={(v) => d.set({ devices: v })} options={[{ value: 'all', label: tx('الكل', 'All') }, { value: 'mobile', label: tx('الجوال', 'Phones') }, { value: 'desktop', label: tx('الكمبيوتر', 'Computers') }]} /></div>
          <Field label={<span className="flex items-center gap-1.5">{tx('يظهر بعد (ثانية)', 'Shows after (seconds)')}<InfoHint>{tx('0 = فورًا', '0 = right away')}</InfoHint></span>} error={errs.includes('delay') ? errText.delay : null} className="max-w-40">
            {(p) => <NumInput {...p} value={s.delay} onChange={(n) => d.set({ delay: n })} />}
          </Field>
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold text-fg">{tx('الصفحات', 'Pages')} <span className="font-normal text-muted">{tx('(لا يظهر في إتمام الطلب)', '(never at checkout)')}</span></legend>
            <div className="flex flex-wrap gap-2">
              {PAGES.map((p) => { const on = s.pages.includes(p); return (
                <button key={p} type="button" aria-pressed={on} onClick={() => d.set({ pages: on ? s.pages.filter((x) => x !== p) : [...s.pages, p] })}
                  className={cn('h-9 rounded-xl border px-3 text-[13px] font-semibold', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-muted hover:text-fg')}>{tx(...PAGE_NAME[p])}</button>
              ); })}
            </div>
            {errs.includes('pages') && <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">{errText.pages}</p>}
          </fieldset>
          {s.channels.some((c) => c.kind === 'whatsapp') && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tx('رسالة واتساب الجاهزة (عربي)', 'Ready WhatsApp message (Arabic)')} optional>{(p) => <Input {...p} dir="rtl" maxLength={120} value={s.waText.ar} onChange={(e) => d.set({ waText: { ...s.waText, ar: e.target.value } })} />}</Field>
              <Field label={tx('رسالة واتساب الجاهزة (إنجليزي)', 'Ready WhatsApp message (English)')} optional>{(p) => <Input {...p} dir="ltr" maxLength={120} value={s.waText.en} onChange={(e) => d.set({ waText: { ...s.waText, en: e.target.value } })} />}</Field>
            </div>
          )}
        </div>
      </Card>
      <Card aria-labelledby="fl-foot">
        <label className="flex items-center justify-between gap-3 px-5 py-4">
          <span id="fl-foot" className="text-sm font-medium text-fg">{tx('قسم «تابعنا» في تذييل المتجر', '“Follow us” in the store footer')} <InfoHint>{tx('أيقونات حساباتك الاجتماعية فقط، بدل روابط الحسابات النصية.', 'Icons for your social accounts only, in place of the text links.')}</InfoHint></span>
          <Switch checked={s.footer} onChange={(v) => d.set({ footer: v })} label={tx('قسم «تابعنا»', '“Follow us” row')} />
        </label>
      </Card>
    </>
  );

  const list = floatingChannels(s, waBubble);
  const foot = footerChannels(s);
  const preview = (
    <PreviewFrame note={tx('المعاينة لا تفتح الروابط ولا تُحسب نقراتها.', 'The preview does not open links or count taps.')}>
      <div className="flex min-h-72 flex-col justify-end gap-3">
        {list.length ? (
          <div className={cn('flex flex-col gap-2', s.side === 'start' ? 'items-start' : 'items-end')}>
            <div className="w-[min(280px,100%)] rounded-2xl border border-border bg-surface p-2 shadow-pop">
              <p className="flex items-center justify-between px-2 py-1 text-sm font-semibold text-fg">{s.label[lang] || '—'}<X className="size-4 text-muted" aria-hidden="true" /></p>
              <ChannelList list={list} s={s} where="float" preview />
            </div>
            <span className="flex h-11 items-center gap-2 rounded-full bg-fg px-4 text-sm font-semibold text-bg"><Share2 className="size-4" aria-hidden="true" />{s.label[lang] || '—'}</span>
          </div>
        ) : <p className="py-8 text-center text-sm text-muted">{tx('أضف قناة صحيحة ومفعّلة ليظهر الزر.', 'Add a valid channel that is on to show the button.')}</p>}
        {s.footer && foot.length > 0 && (
          <div className="rounded-lg border border-border bg-surface p-3">
            <p className="mb-2 text-[12px] font-semibold">{tx('تابعنا', 'Follow us')}</p>
            <div className="flex flex-wrap gap-2">{foot.map((c) => <span key={c.id} className="grid size-9 place-items-center rounded-full border border-border text-muted" title={KIND_NAME[c.kind][lang]}><ChannelIcon kind={c.kind} /></span>)}</div>
          </div>
        )}
      </div>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
