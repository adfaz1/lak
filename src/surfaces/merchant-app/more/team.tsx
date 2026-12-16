// Team (`#/m/team`): members and roles from the dashboard's team store, and a clearly labelled demo switch that
// previews the app as another role. It sets `testStore.role` exactly like the dashboard's review role switch, so the
// dashboard (opened in this browser) follows the same role and both hide the same sections.
import { Check, FlaskConical, X } from 'lucide-react';
import { useLang } from '../../../core/lang';
import type { Route } from '../../../core/router';
import { ROLES, can, canSee, canSeeSettings, type Page as PermPage, type Role } from '../../merchant/perms';
import { teamStore, testStore } from '../../merchant/stores';
import { roleName, useRole } from '../../dashboard/marketing/access';
import { Avatar, Badge, cn, useTx } from '../../../ds/ui';
import { useToast } from '../../../ds/kit';
import { List, Page, Row, Section, TopBar } from '../kit';
import { backToMore } from './ui';
import { sessionStore } from '../sync/api';
import { mhref } from '../nav';

export default function Team(_: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const role = useRole();
  const session = sessionStore.use();
  const members = teamStore.use().members;
  const status = (s: string) => ({ active: tx('نشط', 'Active'), invited: tx('دعوة مرسلة', 'Invited'), expired: tx('دعوة منتهية', 'Invite expired') } as Record<string, string>)[s] ?? s;
  const pick = (r: Role) => {
    if (r === role || session) return;
    testStore.set((t) => ({ ...t, role: r }));
    toast({ tone: 'info', text: tx(`تعرض التطبيق الآن بدور ${roleName(r, tx)} (تجربة)`, `Now previewing the app as ${roleName(r, tx)} (demo)`) });
  };
  const sections: { key: string; label: string; ok: (r: Role) => boolean }[] = [
    { key: 'orders', label: tx('الطلبات', 'Orders'), ok: (r) => canSee(r, 'orders') },
    { key: 'chat', label: tx('المحادثات', 'Chats'), ok: (r) => can(r, 'customer.message') || can(r, 'order.fulfil') || can(r, 'order.refund') },
    ...([['products', tx('المنتجات', 'Products')], ['inventory', tx('المخزون', 'Stock')], ['finance', tx('المال', 'Money')], ['analytics', tx('التقارير', 'Reports')], ['marketing', tx('التقييمات', 'Reviews')]] as [PermPage, string][])
      .map(([p, label]) => ({ key: p, label, ok: (r: Role) => canSee(r, p) })),
    { key: 'refund', label: tx('الاسترداد', 'Refunds'), ok: (r) => can(r, 'order.refund') },
  ];

  return (
    <>
      <TopBar title={tx('الفريق والأدوار', 'Team & roles')} back={backToMore(tx)} />
      <Page>
        {session ? (
          <div className="mx-4 rounded-2xl border border-border bg-surface p-4" data-m-server-role={role}>
            <p className="text-[15px] font-bold text-fg">{tx(`دورك في المتجر: ${roleName(role, tx)}`, `Your role in the store: ${roleName(role, tx)}`)}</p>
            <p className="mt-1 text-xs text-muted">{tx('مسجّل الدخول: الدور يحدده المالك ويفرضه الخادم، فتجربة الأدوار متوقفة.', 'Signed in: the owner sets your role and the server enforces it, so role preview is off.')} <a className="font-semibold text-brand-700 dark:text-brand-300" href={mhref('account')}>{tx('الفريق الحقيقي في «حسابي»', 'The real team is in «My account»')}</a></p>
          </div>
        ) : (
        <section aria-labelledby="m-demo-role" className="mx-4 rounded-2xl border-2 border-dashed border-brand-300 bg-brand-500/5 p-4 dark:border-brand-500/40" data-m-demo-role>
          <h2 id="m-demo-role" className="flex items-center gap-2 text-[15px] font-bold text-fg"><FlaskConical className="size-4 text-brand-600" aria-hidden="true" />{tx('جرّب التطبيق بدور:', 'Try the app as:')}</h2>
          <p className="mt-1 text-xs text-muted">{tx('معاينة فقط: لا يغيّر صلاحيات أحد في فريقك. يتبعها أيضًا لوحة التحكم في هذا المتصفح.', 'Preview only: it changes nobody’s access in your team. The dashboard in this browser follows it too.')}</p>
          <div role="radiogroup" aria-label={tx('الدور المعروض', 'Previewed role')} className="mt-3 grid grid-cols-2 gap-2">
            {ROLES.map((r) => (
              <button key={r} type="button" role="radio" aria-checked={r === role} onClick={() => pick(r)} data-m-role={r}
                className={cn('flex min-h-12 items-center justify-center gap-1.5 rounded-xl border text-[15px] font-bold', r === role ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg')}>
                {r === role && <Check className="size-4" aria-hidden="true" />}{roleName(r, tx)}
              </button>
            ))}
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]" aria-label={tx(`ما يراه دور ${roleName(role, tx)}`, `What ${roleName(role, tx)} sees`)} data-m-role-sees>
            {sections.map((s) => {
              const ok = s.ok(role);
              return <li key={s.key} className={cn('flex items-center gap-1.5', ok ? 'text-fg' : 'text-muted line-through')} data-ok={ok ? '1' : '0'} data-sec={s.key}>
                {ok ? <Check className="size-3.5 shrink-0 text-emerald-600" aria-hidden="true" /> : <X className="size-3.5 shrink-0" aria-hidden="true" />}<span>{s.label}</span><span className="sr-only">{ok ? tx('متاح', 'available') : tx('مخفي', 'hidden')}</span></li>;
            })}
          </ul>
        </section>
        )}

        <Section title={tx('أعضاء الفريق', 'Team members')}>
          {canSeeSettings(role, 'team') ? (
            <List>
              {members.map((m) => (
                <Row key={m.id} lead={<Avatar name={m.name} />} title={m.name} sub={<bdi dir="ltr">{m.email}</bdi>} data-m-member={m.id}
                  trail={<span className="flex flex-col items-end gap-1"><Badge tone="brand">{roleName(m.role, tx)}</Badge><span className="text-[11px] text-muted">{status(m.status)}</span></span>} />
              ))}
            </List>
          ) : <p className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-muted">{tx('قائمة الفريق لمن يملك إدارة الفريق (المالك).', 'The member list is for whoever manages the team (the owner).')}</p>}
          {can(role, 'team.manage') && <a href="#/dashboard/settings/team" className="mt-3 flex min-h-12 items-center justify-center rounded-2xl border border-border bg-surface text-[15px] font-bold text-fg no-underline">{tx('ادعُ عضوًا أو غيّر دورًا في لوحة التحكم', 'Invite or change a role in the dashboard')}</a>}
        </Section>
        <p className="px-4 text-xs text-muted">{lang === 'ar' ? 'تنبيه: إخفاء الأقسام في الواجهة ليس نظام صلاحيات؛ المنصة الحقيقية تفرض نفس القواعد على الخادم.' : 'Note: hiding sections in the UI is not a permission system; the real platform enforces the same rules on the server.'}</p>
      </Page>
    </>
  );
}
