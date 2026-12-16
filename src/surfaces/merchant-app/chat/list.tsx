// Chat list: cases waiting on us first (by reply time left, as the dashboard sorts «due soonest»), then the ones
// waiting on the customer or carrier (each row says which: «بانتظار العميل» or the carrier's time chip), then resolved. Filter in the URL (`?f=reply|waiting|resolved`).
import { Inbox, Lock, MessageCircle } from 'lucide-react';
import { useLang } from '../../../core/lang';
import type { Route } from '../../../core/router';
import { formatInt } from '../../../core/format';
import { type Case } from '../../merchant/inbox';
import { EmptyState, Ref, cn, useTx } from '../../../ds/ui';
import { SlaChip, TypeIcon, useInboxText } from '../../dashboard/inbox/text';
import { useCasePerms } from './perms';
import { BUCKETS, breachedCount, bucketCases, bucketCounts, lastMessage, readBucket, type Bucket } from './model';
import { TopBar, Page } from '../kit';
import { mhref } from '../nav';

export function CaseList({ all, now, route }: { all: Case[]; now: number; route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const T = useInboxText();
  const perms = useCasePerms();
  const b = readBucket(route.query.get('f'));
  const counts = bucketCounts(all);
  const late = breachedCount(all, now);
  const rows = bucketCases(all, b, now);
  const label: Record<Bucket, string> = { reply: tx('تحتاج ردك', 'To reply'), waiting: tx('بانتظار غيرك', 'Waiting on others'), resolved: tx('محلولة', 'Resolved') };

  if (!perms.manage) return (
    <><TopBar title={tx('المحادثات', 'Chats')} />
      <Page><div className="px-4"><EmptyState as="h2" icon={<Lock className="size-6" aria-hidden="true" />} title={tx('المحادثات ليست ضمن دورك', 'Chats are not part of your role')}>{tx('اطلب من مالك المتجر إضافة الطلبات أو مراسلة العملاء إلى دورك.', 'Ask the store owner to add orders or customer messaging to your role.')}</EmptyState></div></Page></>
  );

  return (
    <>
      <TopBar title={tx('المحادثات', 'Chats')}
        sub={counts.reply ? tx(`${formatInt(counts.reply)} تنتظر ردك${late ? ` · ${formatInt(late)} تجاوزت المهلة` : ''}`, `${formatInt(counts.reply)} need a reply${late ? ` · ${formatInt(late)} past due` : ''}`) : tx('لا شيء ينتظر ردك', 'Nothing waiting on you')} />
      <Page className="pt-3">
        <nav aria-label={tx('تصفية المحادثات', 'Filter chats')} className="px-4">
          <ul className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1">
            {BUCKETS.map((k) => (
              <li key={k}>
                <a href={mhref('chat', { f: k === 'reply' ? undefined : k })} aria-current={k === b ? 'page' : undefined} data-m-filter={k}
                  className={cn('flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-[13px] font-semibold no-underline', k === b ? 'bg-surface text-fg shadow-sm' : 'text-muted')}>
                  <span className="truncate">{label[k]}</span>
                  <bdi dir="ltr" className={cn('rounded-full px-1.5 text-[11px] leading-5', k === 'reply' && counts.reply ? 'bg-red-600 text-white' : 'bg-border/70 text-fg')}>{counts[k]}</bdi>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {rows.length === 0 ? (
          <div className="px-4">
            <EmptyState as="h2" icon={b === 'reply' ? <MessageCircle className="size-6" aria-hidden="true" /> : <Inbox className="size-6" aria-hidden="true" />}
              title={b === 'reply' ? tx('ما فيه محادثة تنتظر ردك', 'No chat is waiting on you') : b === 'waiting' ? tx('لا محادثات بانتظار العميل أو الناقل', 'Nothing waiting on a customer or carrier') : tx('لا محادثات محلولة بعد', 'No resolved chats yet')}>
              {b === 'reply' ? tx('تصلك هنا رسائل العملاء من المتجر والتقييمات المنخفضة والأسئلة والمرتجعات.', 'Customer messages from the store, low reviews, questions and returns land here.') : undefined}
            </EmptyState>
          </div>
        ) : (
          <ul className="divide-y divide-border border-y border-border bg-surface" data-m-cases>
            {rows.map((c) => {
              const m = lastMessage(c);
              const unread = c.status === 'new';
              return (
                <li key={c.id}>
                  <a href={mhref(`chat/${c.id}`, { f: b === 'reply' ? undefined : b })} data-m-case={c.id} className="flex min-h-16 items-start gap-3 px-4 py-3 no-underline active:bg-surface-2">
                    <TypeIcon t={c.type} className="mt-0.5" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={cn('min-w-0 flex-1 truncate text-[15px] text-fg', unread ? 'font-bold' : 'font-semibold')}>{c.customer[lang]}</span>
                        {c.orderRef && <span className="shrink-0 text-xs text-muted"><Ref>#{c.orderRef}</Ref></span>}
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] font-medium text-fg">{c.subject[lang]} <span className="font-normal text-muted">· {T.type(c.type)}</span></span>
                      {m && <span className="mt-0.5 block truncate text-[13px] text-muted" dir="auto">{m.from === 'store' ? tx('أنت: ', 'You: ') : ''}{m.text}</span>}
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">{b === 'waiting' && c.status === 'customer' && <span className="rounded-full bg-surface-2 px-2 text-[11px] font-semibold leading-5 text-fg" data-m-waits-on={c.status}>{T.status(c.status)}</span>}<SlaChip c={c} now={now} />{c.assignee && <span className="text-[11px] text-muted">{tx(`المسؤول: ${c.assignee}`, `Owner: ${c.assignee}`)}</span>}</span>
                    </span>
                    {unread && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-brand-600" aria-label={tx('جديدة', 'New')} />}
                  </a>
                </li>
              );
            })}
          </ul>
        )}
        <p className="px-4 text-xs text-muted">{tx('نفس صندوق الخدمة في لوحة التحكم: أي رد أو تغيير هنا يظهر هناك فورًا.', 'The same service inbox as the dashboard: any reply or change here shows there right away.')}</p>
      </Page>
    </>
  );
}
