// Shared parts of the marketing & messages app screens: audience choice from saved segments, the after-delivery
// "who is due now" card (review requests, survey) with a confirm step, and a short link to open a store page.
import { useState, type ReactNode } from 'react';
import { ExternalLink, Send } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { customersStore, ordersStore, segmentsStore } from '../../../merchant/stores';
import { customerStats, matchesRules, type Customer } from '../../../merchant/workspace';
import { riyadhDate } from '../../../storefront/bridge';
import { Badge, Button, Card, CardHeader, Ref, useTx } from '../../../../ds/ui';
import { Alert, Modal, Simulated } from '../../../../ds/kit';
import { freeAppsStore } from './registry';
import { smsLive } from './sms-model';
import { afterPlan, afterSend, type AfterBlock, type AfterRecord } from './after-delivery';
import { Stat } from './integrations-ui';

/** Audience keys: 'all' (everyone the channel allows) or `seg:<id>` for a saved segment. */
export function useAudiences() {
  const tx = useTx();
  const { lang } = useLang();
  const segs = segmentsStore.use();
  const orders = ordersStore.use();
  const options = [{ value: 'all', label: tx('كل العملاء الموافقين', 'All consenting customers') }, ...segs.map((s) => ({ value: `seg:${s.id}`, label: `${tx('شريحة', 'Segment')}: ${s.name[lang]}` }))];
  const matcher = (key: string): ((c: Customer) => boolean) | null => {
    const seg = key.startsWith('seg:') ? segs.find((s) => s.id === key.slice(4)) : undefined;
    return seg ? (c) => matchesRules(c, customerStats(c, orders), seg.rules) : null;
  };
  const label = (key: string) => options.find((o) => o.value === key)?.label ?? key;
  return { options, matcher, label };
}

/** A store page link that opens in a new tab (to check what the customer sees). */
export function StoreLink({ path, children }: { path: string; children: ReactNode }) {
  return <a href={link(`/store${path}`)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:underline dark:text-brand-300">{children}<ExternalLink className="size-3.5" aria-hidden="true" /></a>;
}

/** Delivered orders due a message now, why the rest are not, and a send button with a confirm step. */
export function AfterDueCard({ app, title, hint, delayDays, channel, sent, blockedBy, onSend }: {
  app: string; title: string; hint: string; delayDays: number; channel: 'email' | 'sms'; sent: ReadonlySet<string>; blockedBy: string | null;
  onSend: (records: AfterRecord[]) => void;
}) {
  const tx = useTx();
  const orders = ordersStore.use();
  const customers = customersStore.use();
  const apps = freeAppsStore.use();
  const [confirm, setConfirm] = useState(false);
  const today = riyadhDate(Date.now());
  const plan = afterPlan(orders, customers, sent, delayDays, today);
  const smsOff = channel === 'sms' && !smsLive(apps);
  const why = blockedBy ?? (smsOff ? tx('قناة SMS تحتاج تطبيق «رسائل نصية SMS» مفعّلًا باسم مرسل معتمد', 'SMS needs the SMS app on with an approved sender name') : !plan.due.length ? tx('لا طلبات مستحقة الآن', 'No orders due now') : null);
  const reasons: Record<AfterBlock, string> = {
    done: tx('أُرسل لها سابقًا', 'Already sent'), early: tx('لم تمض المدة بعد', 'Not due yet'), cancelled: tx('ملغاة', 'Cancelled'), noCustomer: tx('بلا سجل عميل', 'No customer record'),
    tooOld: tx('أقدم من ٦٠ يومًا', 'Older than 60 days'), notDelivered: tx('لم تُسلَّم', 'Not delivered'),
  };
  const send = () => {
    onSend(afterSend(app, plan.due, customersStore.get(), channel, Date.now()));
    setConfirm(false);
  };
  return (
    <Card aria-labelledby={`${app}-due`}>
      <CardHeader id={`${app}-due`} title={title} hint={hint} action={<Simulated />} />
      <div className="space-y-3 px-5 pb-5">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label={tx('مستحقة الآن', 'Due now')} value={plan.due.length} /><Stat label={tx('أُرسل لها', 'Already sent')} value={plan.blocked.done ?? 0} /></dl>
        {Object.keys(plan.blocked).length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label={tx('لن تصلها رسالة الآن', 'Won’t get a message now')}>
            {(Object.entries(plan.blocked) as [AfterBlock, number][]).map(([k, n]) => <li key={k}><Badge tone="gray">{reasons[k]} · <Ref>{n}</Ref></Badge></li>)}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setConfirm(true)} disabled={!!why}><Send className="size-4" aria-hidden="true" />{tx('أرسل للمستحقة', 'Send to due orders')}</Button>
          {why && <span className="text-xs text-muted">{why}</span>}
        </div>
      </div>
      {confirm && (
        <Modal title={tx('تأكيد الإرسال', 'Confirm sending')} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={send}><Send className="size-4" aria-hidden="true" />{tx(`أرسل ${plan.due.length}`, `Send ${plan.due.length}`)}</Button></>}>
          <p className="text-sm text-fg">{tx(`تصل رسالة واحدة عبر ${channel === 'email' ? 'البريد' : 'SMS'} لكل طلب من ${plan.due.length} طلبًا مُسلَّمًا. لا تُرسل مرة ثانية للطلب نفسه.`, `One ${channel === 'email' ? 'email' : 'SMS'} per order to ${plan.due.length} delivered orders. The same order is never asked twice.`)}</p>
          <Alert tone="info">{tx('الإرسال في هذه المعاينة محاكاة؛ الروابط تعمل في متجرك.', 'Sending is simulated in this preview; the links work in your store.')}</Alert>
        </Modal>
      )}
    </Card>
  );
}
