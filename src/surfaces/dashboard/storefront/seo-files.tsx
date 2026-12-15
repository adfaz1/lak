// SEO → files for crawlers and AI assistants: the llms.txt editor (generated from the store's real data, editable,
// restore the generated file) and the robots.txt editor (line-by-line check that refuses dangerous rules before
// saving). Both are served by the storefront in this preview at `#/store/llms.txt` and `#/store/robots.txt`.
import { AlertTriangle, CheckCircle2, ExternalLink, RotateCcw, XCircle } from 'lucide-react';
import { link } from '../../../core/router';
import { logAction, settingsStore } from '../../merchant/stores';
import { Badge, Button, LinkButton, cn, useTx } from '../../../ds/ui';
import { Alert, Drawer, Field, Textarea, useToast } from '../../../ds/kit';
import { useUnsaved } from '../unsaved';
import { useSessionDraft } from '../settings/drafts';
import { LLMS_MAX, ROBOTS_MAX, checkRobots, llmsIssue, robotsBlocked, type RobotsIssue } from './ai-files';
import { servedLlms, servedRobots, useGeneratedLlms } from './ai-files-data';
import { robotsTxt, storeBase } from './content';
import { contentStore } from './state';

export function useRobotsLabels() {
  const tx = useTx();
  return (i: RobotsIssue): string => {
    const at = i.line ? tx(`السطر ${i.line}: `, `Line ${i.line}: `) : '';
    const m: Record<RobotsIssue['code'], string> = {
      blocksAll: tx('يمنع كل محركات البحث من المتجر كله. لإيقاف الفهرسة استخدم مفتاح «السماح لمحركات البحث».', 'Blocks every search engine from the whole store. To stop indexing, use the “Let search engines index” switch.'),
      blocksProducts: tx(`يمنع صفحات المنتجات (${i.text}) عن كل محركات البحث، فتختفي منتجاتك من النتائج.`, `Blocks product pages (${i.text}) for every search engine, so your products drop out of results.`),
      blocksCategories: tx(`يمنع صفحات التصنيفات (${i.text}) عن كل محركات البحث.`, `Blocks category pages (${i.text}) for every search engine.`),
      syntax: tx(`صيغة غير مفهومة «${i.text}». كل سطر: اسم: قيمة`, `Unreadable line “${i.text}”. Each line is name: value`),
      unknown: tx(`أمر غير معروف «${i.text}». المسموح: User-agent وAllow وDisallow وSitemap.`, `Unknown directive “${i.text}”. Use User-agent, Allow, Disallow or Sitemap.`),
      noAgent: tx('قاعدة قبل أي User-agent؛ محركات البحث تتجاهلها.', 'A rule before any User-agent; crawlers ignore it.'),
      badPath: tx(`المسار «${i.text}» يجب أن يبدأ بـ / أو *.`, `The path “${i.text}” must start with / or *.`),
      empty: tx('الملف فارغ.', 'The file is empty.'),
      long: tx(`الملف أطول من ${ROBOTS_MAX} حرف.`, `The file is over ${ROBOTS_MAX} characters.`),
      cartOpen: tx('السلة أو الدفع مفتوحة للفهرسة؛ يُنصح بمنعها.', 'Cart or checkout is open to crawlers; blocking them is advised.'),
      noSitemap: tx(`لا يوجد سطر Sitemap. أضف: Sitemap: ${i.text}`, `No Sitemap line. Add: Sitemap: ${i.text}`),
      badSitemap: tx(`رابط Sitemap يجب أن يكون https كاملًا.`, 'The Sitemap must be a full https address.'),
      crawlDelay: tx('Crawl-delay يتجاهله Google.', 'Google ignores Crawl-delay.'),
    };
    return at + m[i.code];
  };
}

export function RobotsEditor({ onClose, canEdit }: { onClose: () => void; canEdit: boolean }) {
  const tx = useTx();
  const toast = useToast();
  const label = useRobotsLabels();
  const content = contentStore.use();
  const base = storeBase(settingsStore.use().domain);
  const current = servedRobots({ ...content, seo: { ...content.seo, indexing: true } }, base);
  const def = robotsTxt(base, true);
  const [text, setText, clearText] = useSessionDraft<string>('seo:robots', current);
  const dirty = text !== current;
  useUnsaved(dirty, { ar: 'تعديل robots.txt', en: 'robots.txt edit' });
  const issues = checkRobots(text, base);
  const blocked = robotsBlocked(issues);
  const save = () => {
    if (blocked) return;
    const custom = text.trim() === def.trim() ? null : text.replace(/\s+$/, '') + '\n';
    contentStore.set((c) => ({ ...c, robots: custom }));
    logAction('store', custom ? { ar: 'عدّل ملف robots.txt', en: 'Edited robots.txt' } : { ar: 'أعاد robots.txt للافتراضي', en: 'Restored the default robots.txt' }, { before: current.split('\n').length + ' lines', after: text.split('\n').length + ' lines' });
    clearText();
    toast({ tone: 'ok', text: tx('حُفظ robots.txt ويُخدم الآن من المتجر', 'robots.txt saved and now served by the store') });
    onClose();
  };
  return (
    <Drawer title="robots.txt" onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={() => { clearText(); onClose(); }}>{tx('إلغاء', 'Cancel')}</Button>
        {canEdit && <Button onClick={save} disabled={!dirty || blocked}>{tx('احفظ', 'Save')}</Button>}
      </>}>
      <div className="space-y-4">
        {!content.seo.indexing && <Alert tone="warn">{tx('الفهرسة متوقفة الآن، فيُخدم ملف يمنع كل الصفحات مهما كان هنا. يعود ملفك عند تشغيل الفهرسة.', 'Indexing is off, so a block-everything file is served whatever is here. Your file returns when indexing is on.')}</Alert>}
        <Field label={tx('محتوى الملف', 'File content')} hint={<span className="tabular-nums">{text.length}/{ROBOTS_MAX}</span>}>
          {(f) => <Textarea {...f} rows={12} dir="ltr" spellCheck={false} className="font-mono text-[13px]" value={text} disabled={!canEdit} onChange={(e) => setText(e.target.value)} data-editor="robots" />}
        </Field>
        <section aria-live="polite" aria-label={tx('نتيجة الفحص', 'Check result')} className="space-y-2" data-check="robots">
          {issues.length === 0 ? (
            <p className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-4" aria-hidden="true" />{tx('الصيغة سليمة ولا يمنع صفحات متجرك المهمة.', 'Valid, and it does not block your important store pages.')}</p>
          ) : issues.map((i, k) => (
            <p key={k} data-level={i.level} data-code={i.code} className={cn('flex items-start gap-2 rounded-lg px-3 py-2 text-[13px]', i.level === 'block' ? 'bg-red-500/10 text-red-800 dark:text-red-300' : 'bg-amber-500/10 text-amber-900 dark:text-amber-200')}>
              {i.level === 'block' ? <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}<span>{label(i)}</span>
            </p>
          ))}
          {blocked && <p className="text-xs font-semibold text-red-700 dark:text-red-400">{tx('لا يمكن الحفظ حتى تصلح الأسطر باللون الأحمر.', 'Saving is blocked until the red lines are fixed.')}</p>}
        </section>
        <div className="flex flex-wrap gap-2">
          {canEdit && <Button size="sm" variant="ghost" disabled={text.trim() === def.trim()} onClick={() => setText(def)}><RotateCcw className="size-4" aria-hidden="true" />{tx('استعد الافتراضي', 'Restore default')}</Button>}
          <LinkButton size="sm" variant="ghost" href={link('/store/robots.txt')} target="_blank" rel="noopener"><ExternalLink className="size-4" aria-hidden="true" />{tx('افتح الملف المنشور', 'Open the live file')}</LinkButton>
        </div>
      </div>
    </Drawer>
  );
}

export function LlmsEditor({ onClose, canEdit }: { onClose: () => void; canEdit: boolean }) {
  const tx = useTx();
  const toast = useToast();
  const content = contentStore.use();
  const generated = useGeneratedLlms();
  const current = servedLlms(content, generated);
  const [text, setText, clearText] = useSessionDraft<string>('seo:llms', current);
  const dirty = text !== current;
  useUnsaved(dirty, { ar: 'تعديل llms.txt', en: 'llms.txt edit' });
  const issue = llmsIssue(text);
  const custom = content.llms != null;
  const save = () => {
    if (issue) return;
    const v = text.trim() === generated.trim() ? null : text.replace(/\s+$/, '') + '\n';
    contentStore.set((c) => ({ ...c, llms: v }));
    logAction('store', v ? { ar: 'عدّل ملف llms.txt', en: 'Edited llms.txt' } : { ar: 'أعاد llms.txt للنسخة المولّدة', en: 'Restored the generated llms.txt' });
    clearText();
    toast({ tone: 'ok', text: tx('حُفظ llms.txt ويُخدم الآن من المتجر', 'llms.txt saved and now served by the store') });
    onClose();
  };
  return (
    <Drawer title="llms.txt" onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={() => { clearText(); onClose(); }}>{tx('إلغاء', 'Cancel')}</Button>
        {canEdit && <Button onClick={save} disabled={!dirty || !!issue}>{tx('احفظ', 'Save')}</Button>}
      </>}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{tx('ملف قصير يعرّف مساعدات الذكاء الاصطناعي بمتجرك: نبذة، التصنيفات، السياسات المنشورة، والأكثر مبيعًا من طلباتك الفعلية.', 'A short file that introduces your store to AI assistants: about, categories, published policies, and best sellers from your real orders.')}</p>
        <p className="flex flex-wrap items-center gap-2 text-xs">{custom ? <Badge tone="brand">{tx('معدّل يدويًا: لا يتحدّث تلقائيًا', 'Edited by hand: no longer updates by itself')}</Badge> : <Badge tone="green">{tx('مولّد: يتحدّث مع بيانات متجرك', 'Generated: updates with your store data')}</Badge>}</p>
        <Field label={tx('محتوى الملف (Markdown)', 'File content (Markdown)')} error={dirty && issue ? (issue === 'title' ? tx('ابدأ بسطر عنوان يبدأ بـ «# »', 'Start with a title line beginning “# ”') : issue === 'empty' ? tx('الملف فارغ', 'The file is empty') : tx(`أطول من ${LLMS_MAX} حرف`, `Over ${LLMS_MAX} characters`)) : null}
          hint={<span className="tabular-nums">{text.length}/{LLMS_MAX}</span>}>
          {(f) => <Textarea {...f} rows={16} dir="auto" spellCheck={false} style={{ unicodeBidi: "plaintext" }} className="font-mono text-[13px]" value={text} disabled={!canEdit} onChange={(e) => setText(e.target.value)} data-editor="llms" />}
        </Field>
        <div className="flex flex-wrap gap-2">
          {canEdit && <Button size="sm" variant="ghost" disabled={text.trim() === generated.trim()} onClick={() => setText(generated)}><RotateCcw className="size-4" aria-hidden="true" />{tx('استعد النسخة المولّدة', 'Restore generated')}</Button>}
          <LinkButton size="sm" variant="ghost" href={link('/store/llms.txt')} target="_blank" rel="noopener"><ExternalLink className="size-4" aria-hidden="true" />{tx('افتح الملف المنشور', 'Open the live file')}</LinkButton>
        </div>
      </div>
    </Drawer>
  );
}
