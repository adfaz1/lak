// «بريد باسم متجرك» (`#/dashboard/apps/free/businessmail`): pick the mail provider, get the exact DNS records to add
// (one merged SPF), copy them, and check them live against public DNS (dns.google DNS-over-HTTPS, from the browser).
// Nothing is created at the provider: the merchant opens the mailbox there; LAK only shows and verifies the records.
import { useState } from 'react';
import { AlertCircle, CheckCircle2, CircleDashed, Copy, Loader2, RefreshCw, Search, XCircle } from 'lucide-react';
import { createStore } from '../../../../core/store';
import { link } from '../../../../core/router';
import { useLang } from '../../../../core/lang';
import { logAction, settingsStore } from '../../../merchant/stores';
import { Badge, Button, Card, CardHeader, InfoHint, Segmented, cn, useTx, type Tone } from '../../../../ds/ui';
import { Alert, Field, Input, Textarea, useToast } from '../../../../ds/kit';
import { AppSaveBar, AppStates, Results, useAppDraft } from './store-kit';
import {
  MAIL_DEFAULTS, PROVIDER_SPF, mailErrors, mailRecords, mergeSpf, normDomain, runCheck,
  type CheckResult, type CheckRun, type CheckState, type MailError, type MailProvider, type MailRecord, type MailSettings, type RecKind,
} from './businessmail-model';
import type { FreeAppId } from './registry';

/** Live-check runs of this session (newest first). Not settings: a check never changes what is saved. */
const runsStore = createStore.key('dashboard.freeApps.businessmail.runs')<CheckRun[]>(() => []);

const STATE: Record<CheckState, { ar: string; en: string; tone: Tone }> = {
  ok: { ar: 'موجود وصحيح', en: 'Found and correct', tone: 'green' },
  missing: { ar: 'غير موجود', en: 'Missing', tone: 'red' },
  wrong: { ar: 'موجود لكنه خطأ', en: 'Found but wrong', tone: 'amber' },
  input: { ar: 'يحتاج قيمة من المزوّد', en: 'Needs a value from the provider', tone: 'gray' },
};

export default function BusinessMail({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const storeDomain = settingsStore.use().domain;
  const d = useAppDraft<MailSettings>(id, MAIL_DEFAULTS, (x) => mailErrors(x, x.domain || storeDomain.host));
  const s = d.draft;
  const domain = normDomain(s.domain || storeDomain.host);
  const errs = d.errs as MailError[];
  const runs = runsStore.use();
  const last = runs.find((r) => r.domain === domain && r.provider === s.provider);
  const [busy, setBusy] = useState(false);
  const [extra, setExtra] = useState('');
  const recs = mailRecords(s, domain, last?.existingSpf ?? []);
  const spf = mergeSpf(last?.existingSpf ?? [], []);
  const resultOf = (k: RecKind) => last?.results.find((r) => r.kind === k);

  const errText: Record<MailError, string> = {
    domain: tx('أدخل نطاقًا صحيحًا مثل darnuwa.sa', 'Enter a valid domain such as darnuwa.sa'),
    include: tx('كل مُرسِل إضافي نطاق فقط مثل sendgrid.net', 'Each extra sender is a domain only, e.g. sendgrid.net'),
    rua: tx('بريد التقارير غير صحيح', 'The report address isn’t valid'),
    selector: tx('أدخل المحدِّد (selector) كما يظهر في لوحة المزوّد: حروف وأرقام فقط', 'Enter the selector exactly as the provider shows it: letters and digits only'),
    verify: tx('رمز التحقق بلا مسافات', 'The verification code has no spaces'),
    dkim: tx('قيمة DKIM يجب أن تحوي p=', 'The DKIM value must contain p='),
  };

  const check = async () => {
    if (errs.includes('domain')) return;
    setBusy(true);
    const run = await runCheck(s, domain);
    runsStore.set((all) => [run, ...all].slice(0, 20));
    setBusy(false);
    if (!run.fail) logAction('apps', { ar: `فحص سجلات البريد لـ ${domain}`, en: `Checked mail records for ${domain}` }, { target: id });
  };
  const copy = async (v: string) => {
    try { await navigator.clipboard.writeText(v); toast({ tone: 'ok', text: tx('نُسخ', 'Copied') }); }
    catch { toast({ tone: 'bad', text: tx('تعذّر النسخ؛ حدّد النص وانسخه يدويًا.', 'Couldn’t copy; select the text and copy it yourself.') }); }
  };
  const provName: Record<MailProvider, string> = { google: 'Google Workspace', microsoft: 'Microsoft 365', zoho: 'Zoho Mail' };
  const okCount = last && !last.fail ? last.results.filter((r) => r.state === 'ok').length : null;
  const checkable = last && !last.fail ? last.results.filter((r) => r.state !== 'input').length : null;
  const fmt = (iso: string) => new Date(iso).toLocaleString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });

  return (
    <div className="space-y-4">
      <Results title={tx('حالة البريد', 'Mail status')} items={[
        { label: tx('سجلات صحيحة', 'Correct records'), value: okCount === null ? '—' : `${okCount} / ${checkable}`, hint: tx('من آخر فحص مباشر لنظام DNS العام', 'From the last live check of public DNS') },
        { label: tx('المزوّد', 'Provider'), value: <span className="text-sm">{provName[d.saved.provider]}</span> },
        { label: tx('النطاق', 'Domain'), value: domain ? <bdi dir="ltr" className="truncate text-sm">{domain}</bdi> : '—' },
        { label: tx('آخر فحص', 'Last check'), value: last ? <span className="text-sm">{fmt(last.at)}</span> : '—' },
      ]} />

      <Card aria-labelledby="bm-dom">
        <CardHeader id="bm-dom" title={tx('النطاق والمزوّد', 'Domain and provider')} hint={<InfoHint>{tx('افتح حساب البريد عند المزوّد أولًا. هنا تحصل على السجلات وتتأكد أنها تعمل.', 'Open the mail account at the provider first. Here you get the records and confirm they work.')}</InfoHint>} />
        <div className="grid gap-4 px-5 pb-5 md:grid-cols-2">
          <Field label={tx('نطاق البريد', 'Mail domain')} error={errs.includes('domain') ? errText.domain : null}
            hint={storeDomain.host ? tx(`نطاق متجرك من الإعدادات: ${storeDomain.host}. اكتب نطاقًا آخر لتغييره.`, `Your store domain from settings: ${storeDomain.host}. Type another to override.`) : <>{tx('لم تربط نطاقًا بمتجرك بعد. اكتب نطاقك هنا أو ', 'No domain is connected to your store yet. Type yours here or ')}<a className="font-semibold text-brand-700 underline dark:text-brand-300" href={link('/dashboard/settings/domains')}>{tx('اربطه', 'connect it')}</a>.</>}>
            {(p) => <Input {...p} dir="ltr" placeholder={storeDomain.host || 'darnuwa.sa'} value={s.domain} onChange={(e) => d.set({ domain: e.target.value })} />}
          </Field>
          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold text-fg">{tx('مزوّد البريد', 'Mail provider')}</p>
            <Segmented label={tx('مزوّد البريد', 'Mail provider')} value={s.provider} onChange={(v) => d.set({ provider: v, selector: v === 'google' ? 'google' : v === 'zoho' ? (s.provider === 'zoho' ? s.selector : '') : s.selector })}
              options={[{ value: 'google', label: 'Google' }, { value: 'microsoft', label: 'Microsoft 365' }, { value: 'zoho', label: 'Zoho' }]} />
          </div>
        </div>
        <div className="space-y-3 px-5 pb-5">
          {s.provider === 'microsoft' && <Alert tone="info">{tx('بعض الحسابات الجديدة يعطيها Microsoft عنوان MX ينتهي بـ mx.microsoft بدل mail.protection.outlook.com. إن ظهر لك ذلك في مركز الإدارة فاستخدمه؛ الفحص يقبل الاثنين.', 'Microsoft gives some new tenants an MX ending in mx.microsoft instead of mail.protection.outlook.com. If the admin centre shows that, use it; the check accepts both.')}</Alert>}
          {s.provider === 'zoho' && <Alert tone="info">{tx('القيم أدناه لمركز بيانات Zoho الأمريكي (zoho.com). إن كان حسابك على مركز آخر (مثل zoho.eu أو zoho.sa) فخذ قيم MX من لوحة Zoho، فنحن لا نعرفها بدقة لكل مركز.', 'The values below are for Zoho’s US data centre (zoho.com). If your account is on another one (e.g. zoho.eu or zoho.sa), take the MX values from your Zoho console; we don’t know them exactly for each centre.')}</Alert>}
        </div>
      </Card>

      <Card aria-labelledby="bm-in">
        <CardHeader id="bm-in" title={tx('قيم من لوحة المزوّد', 'Values from the provider’s console')} hint={<InfoHint>{tx('هذه القيم يولّدها المزوّد لحسابك، فلا نخمّنها. الصقها هنا لتظهر في السجلات ويقارنها الفحص.', 'The provider generates these for your account, so we never guess them. Paste them here to show them in the records and compare them in the check.')}</InfoHint>} />
        <div className="grid gap-4 px-5 pb-5 md:grid-cols-2">
          <Field label={tx('رمز التحقق من النطاق (TXT)', 'Domain verification (TXT)')} optional error={errs.includes('verify') ? errText.verify : null}
            hint={s.provider === 'google' ? 'google-site-verification=…' : s.provider === 'microsoft' ? 'MS=ms…' : 'zoho-verification=…'}>
            {(p) => <Input {...p} dir="ltr" value={s.verify} onChange={(e) => d.set({ verify: e.target.value })} />}
          </Field>
          {s.provider !== 'microsoft' ? (
            <>
              <Field label={tx('محدِّد DKIM', 'DKIM selector')} optional={s.provider === 'google'} error={errs.includes('selector') ? errText.selector : null}
                hint={s.provider === 'google' ? tx('الافتراضي في Google هو google', 'Google’s default is google') : tx('اختره في Zoho عند إضافة DKIM (مثل zmail)', 'You choose it in Zoho when adding DKIM (e.g. zmail)')}>
                {(p) => <Input {...p} dir="ltr" value={s.selector} onChange={(e) => d.set({ selector: e.target.value })} />}
              </Field>
              <Field label={tx('قيمة DKIM (TXT)', 'DKIM value (TXT)')} optional className="md:col-span-2" error={errs.includes('dkim') ? errText.dkim : null} hint="v=DKIM1; k=rsa; p=…">
                {(p) => <Textarea {...p} dir="ltr" className="min-h-20 font-mono text-xs" value={s.dkim} onChange={(e) => d.set({ dkim: e.target.value })} />}
              </Field>
            </>
          ) : (
            <>
              <Field label={tx('هدف DKIM الأول (CNAME)', 'DKIM target 1 (CNAME)')} optional hint={tx('من Microsoft Defender ← سياسات البريد ← DKIM', 'From Microsoft Defender → Email policies → DKIM')}>
                {(p) => <Input {...p} dir="ltr" value={s.msDkim1} onChange={(e) => d.set({ msDkim1: e.target.value })} />}
              </Field>
              <Field label={tx('هدف DKIM الثاني (CNAME)', 'DKIM target 2 (CNAME)')} optional>
                {(p) => <Input {...p} dir="ltr" value={s.msDkim2} onChange={(e) => d.set({ msDkim2: e.target.value })} />}
              </Field>
            </>
          )}
          <Field label={tx('بريد تقارير DMARC', 'DMARC report address')} optional error={errs.includes('rua') ? errText.rua : null} hint={tx('يفضّل أن يكون على النطاق نفسه؛ نطاق آخر يحتاج سجل تفويض عنده.', 'Best on the same domain; another domain needs an authorisation record there.')}>
            {(p) => <Input {...p} dir="ltr" placeholder={domain ? `dmarc@${domain}` : ''} value={s.dmarcRua} onChange={(e) => d.set({ dmarcRua: e.target.value })} />}
          </Field>
          <div className="space-y-1.5">
            <Field label={tx('خدمات أخرى ترسل باسم نطاقك', 'Other services sending as your domain')} optional error={errs.includes('include') ? errText.include : null} hint={tx('مثل أداة النشرات البريدية. تُضاف لسجل SPF الواحد.', 'Such as a newsletter tool. Added to the single SPF record.')}>
              {(p) => (
                <div className="flex gap-2">
                  <Input {...p} dir="ltr" placeholder="sendgrid.net" value={extra} onChange={(e) => setExtra(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && extra.trim()) { d.set({ extraIncludes: [...s.extraIncludes, extra.trim().toLowerCase()] }); setExtra(''); } }} />
                  <Button variant="secondary" disabled={!extra.trim()} onClick={() => { d.set({ extraIncludes: [...s.extraIncludes, extra.trim().toLowerCase()] }); setExtra(''); }}>{tx('أضف', 'Add')}</Button>
                </div>
              )}
            </Field>
            {s.extraIncludes.length > 0 && <ul className="flex flex-wrap gap-2">{s.extraIncludes.map((x, i) => (
              <li key={x + i}><button type="button" className="inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 px-3 text-xs text-fg hover:bg-red-500/10" aria-label={tx(`احذف ${x}`, `Remove ${x}`)} onClick={() => d.set({ extraIncludes: s.extraIncludes.filter((_, j) => j !== i) })}><bdi dir="ltr">{x}</bdi><XCircle className="size-3.5" aria-hidden="true" /></button></li>
            ))}</ul>}
          </div>
        </div>
      </Card>

      <Card aria-labelledby="bm-rec">
        <CardHeader id="bm-rec" title={tx('السجلات التي تضيفها عند مزوّد النطاق', 'Records to add at your domain registrar')}
          hint={<InfoHint>{tx('أضفها في لوحة DNS لدى مسجّل النطاق. قد يستغرق انتشارها من دقائق إلى ساعات.', 'Add them in your registrar’s DNS panel. They can take minutes to hours to spread.')}</InfoHint>}
          action={<Button size="sm" onClick={check} disabled={busy || errs.includes('domain')}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : last ? <RefreshCw className="size-4" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}{busy ? tx('جارٍ الفحص…', 'Checking…') : tx('افحص الآن', 'Check now')}</Button>} />
        <div className="space-y-3 px-5 pb-5">
          {last?.fail && <Alert tone="bad" title={tx('تعذّر الفحص', 'Couldn’t check')}>{{
            timeout: tx('لم يرد خادم DNS العام خلال ٦ ثوانٍ. أعد المحاولة.', 'Public DNS didn’t answer within 6 seconds. Try again.'),
            offline: tx('لا اتصال بالإنترنت أو أن متصفحك يمنع الوصول إلى dns.google. تحقّق من الاتصال وأعد المحاولة.', 'No internet connection, or your browser blocks dns.google. Check the connection and try again.'),
            http: tx('رد خادم DNS العام بخطأ. أعد المحاولة بعد قليل.', 'Public DNS answered with an error. Try again shortly.'),
            servfail: tx('خوادم نطاقك لا ترد (SERVFAIL). راجع إعداد خوادم الأسماء عند مسجّل النطاق.', 'Your domain’s name servers don’t answer (SERVFAIL). Check the name-server setup at your registrar.'),
          }[last.fail]}</Alert>}
          {spf.warnings.includes('multiple') && <Alert tone="warn" title={tx(`وجدنا ${spf.merged} سجلات SPF`, `We found ${spf.merged} SPF records`)}>{tx('أكثر من سجل SPF يُبطلها كلها. احذفها واترك السجل المدمج أدناه فقط.', 'More than one SPF record breaks them all. Delete them and keep only the merged record below.')}</Alert>}
          {mergeSpf(last?.existingSpf ?? [], [PROVIDER_SPF[s.provider], ...s.extraIncludes]).warnings.includes('lookups') && <Alert tone="warn">{tx('سجل SPF تجاوز ١٠ عمليات بحث؛ قد يفشل عند بعض المستقبِلين. احذف الخدمات التي لم تعد تستخدمها.', 'The SPF record passes 10 lookups and may fail at some receivers. Remove services you no longer use.')}</Alert>}
          <ul className="space-y-3">
            {recs.map((r) => <RecordRow key={r.kind} r={r} res={resultOf(r.kind)} copy={copy} domain={domain} />)}
          </ul>
          {!last && <p className="text-xs text-muted">{tx('بعد إضافة السجلات اضغط «افحص الآن». الفحص يسأل خادم DNS العام لـ Google من متصفحك مباشرة.', 'After adding the records press “Check now”. The check asks Google’s public DNS straight from your browser.')}</p>}
        </div>
      </Card>
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </div>
  );
}

function RecordRow({ r, res, copy, domain }: { r: MailRecord; res?: CheckResult; copy: (v: string) => void; domain: string }) {
  const tx = useTx();
  const title: Record<RecKind, string> = {
    mx: tx('استقبال البريد (MX)', 'Receiving mail (MX)'), spf: tx('المرسلون المسموح لهم (SPF)', 'Allowed senders (SPF)'), dkim: tx('توقيع الرسائل (DKIM)', 'Message signing (DKIM)'),
    dkim2: tx('توقيع الرسائل ٢ (DKIM)', 'Message signing 2 (DKIM)'), dmarc: tx('سياسة الحماية (DMARC)', 'Protection policy (DMARC)'), verify: tx('إثبات ملكية النطاق', 'Domain ownership proof'), autodiscover: tx('الإعداد التلقائي لـ Outlook', 'Outlook auto-setup'),
  };
  const note: Record<string, string> = {
    oldMx: tx('السجل الموجود لمزوّد آخر. احذف سجلات MX القديمة وأضف الجديدة.', 'The record found is another provider’s. Delete the old MX records and add the new ones.'),
    extraMx: tx('توجد سجلات MX لمزوّد آخر بجانب الصحيحة؛ احذفها وإلا قد يضيع بعض البريد.', 'Another provider’s MX records sit beside the right ones; delete them or some mail may be lost.'),
    multiSpf: tx('أكثر من سجل SPF؛ اتركه سجلًا واحدًا (المدمج أعلاه).', 'More than one SPF record; keep a single one (the merged record).'),
    noInclude: tx('سجل SPF موجود لكنه لا يسمح لمزوّدك؛ استبدله بالسجل المدمج.', 'An SPF record exists but doesn’t allow your provider; replace it with the merged record.'),
    multiDmarc: tx('أكثر من سجل DMARC؛ اترك واحدًا.', 'More than one DMARC record; keep one.'),
    keyDiffers: tx('المفتاح المنشور يختلف عما لصقته من لوحة المزوّد.', 'The published key differs from the one you pasted.'),
    targetDiffers: tx('يشير لعنوان مختلف عن المطلوب.', 'Points somewhere other than required.'),
    nxdomain: tx('النطاق غير موجود في DNS. تأكد من كتابته ومن تسجيله.', 'The domain doesn’t exist in DNS. Check its spelling and registration.'),
    legacyGoogle: tx('إعداد Google القديم (ASPMX) ما زال يعمل.', 'Google’s older setup (ASPMX) still works.'),
  };
  const st = res ? STATE[res.state] : null;
  const Icon = !res ? CircleDashed : res.state === 'ok' ? CheckCircle2 : res.state === 'input' ? CircleDashed : res.state === 'wrong' ? AlertCircle : XCircle;
  return (
    <li className="rounded-xl border border-border p-3" data-rec={r.kind} data-state={res?.state ?? 'unchecked'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-fg"><Icon className={cn('size-4 shrink-0', res?.state === 'ok' ? 'text-emerald-600' : res?.state === 'missing' ? 'text-red-600' : res?.state === 'wrong' ? 'text-amber-600' : 'text-subtle')} aria-hidden="true" />{title[r.kind]}</p>
        {st ? <Badge tone={st.tone}>{tx(st.ar, st.en)}</Badge> : <Badge>{tx('لم يُفحص', 'Not checked')}</Badge>}
      </div>
      <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-[auto_auto_minmax(0,1fr)] sm:gap-x-4">
        <div><dt className="text-muted">{tx('النوع', 'Type')}</dt><dd className="font-mono text-fg">{r.type}</dd></div>
        <div className="min-w-0"><dt className="text-muted">{tx('الاسم', 'Name / host')}</dt><dd className="flex items-center gap-1"><bdi dir="ltr" className="break-all font-mono text-fg">{r.host}</bdi><button type="button" className="grid size-7 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2" aria-label={tx('انسخ الاسم', 'Copy name')} onClick={() => copy(r.host === '@' ? domain : r.host)}><Copy className="size-3.5" aria-hidden="true" /></button></dd></div>
        <div className="min-w-0"><dt className="text-muted">{r.type === 'MX' ? tx('الأولوية والخادم', 'Priority and server') : tx('القيمة', 'Value')}</dt>
          <dd className="space-y-1">
            {r.values.length ? r.values.map((v) => (
              <div key={v} className="flex items-start gap-1"><bdi dir="ltr" className="min-w-0 break-all font-mono text-fg">{v}</bdi><button type="button" className="grid size-7 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2" aria-label={tx('انسخ القيمة', 'Copy value')} onClick={() => copy(r.type === 'MX' ? v.split(' ')[1] : v)}><Copy className="size-3.5" aria-hidden="true" /></button></div>
            )) : <span className="text-muted">{tx('الصقها من لوحة المزوّد في الأعلى', 'Paste it from the provider’s console above')}</span>}
          </dd>
        </div>
      </dl>
      {res && res.note && <p className="mt-2 text-xs text-amber-800 dark:text-amber-200">{note[res.note]}</p>}
      {res && res.found.length > 0 && res.state !== 'ok' && (
        <details className="mt-2 text-xs"><summary className="cursor-pointer text-muted">{tx('ما وجدناه في DNS', 'What we found in DNS')}</summary>
          <ul className="mt-1 space-y-1">{res.found.map((f) => <li key={f}><bdi dir="ltr" className="break-all font-mono">{f}</bdi></li>)}</ul>
        </details>
      )}
    </li>
  );
}
