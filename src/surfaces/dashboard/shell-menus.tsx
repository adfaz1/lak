// Menus of the dashboard frame, loaded on first use: the «أنشئ» menu, the shortcut sheet and the «G…» hint.
import { useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { ArrowLeftRight, FilePlus2, Package, PanelsTopLeft, ShoppingBag, Tag, UserPlus, Users } from 'lucide-react';
import { useLang } from '../../core/lang';
import type { Role } from '../merchant/perms';
import { Modal } from '../../ds/kit';
import { Button, useTx } from '../../ds/ui';
import { preloadSection } from './pages';
import { createFor, goFor, letter, type CreateEntry } from './model/create';
import { Kbd, runCreate } from './shell-tools';

const CREATE_ICON: Record<string, ComponentType<{ className?: string }>> = {
  order: ShoppingBag, product: Package, customer: UserPlus, coupon: Tag, page: FilePlus2, landing: PanelsTopLeft, transfer: ArrowLeftRight, segment: Users,
};

/** The «أنشئ» menu. While it is open, the letter next to an entry picks it (that is «N then letter»). */
export function CreateMenu({ role, onClose }: { role: Role; onClose: () => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const items = createFor(role);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
      // The letter next to an entry picks it, whatever the keyboard language.
      const hit = !e.ctrlKey && !e.metaKey && !e.altKey ? items.find((x) => letter(e.code) === x.key) : undefined;
      if (hit) { e.preventDefault(); e.stopPropagation(); pick(hit); return; }
      const list = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      const i = list.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('keydown', onKey, true); if (document.activeElement === document.body) back?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (e: CreateEntry) => { onClose(); void runCreate(e); };
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30 sm:bg-transparent" onMouseDown={onClose} aria-hidden="true" />
      <div ref={ref} role="menu" aria-label={tx('أنشئ', 'Create')}
        className="fixed inset-x-2 top-[68px] z-40 overflow-hidden rounded-2xl border border-border bg-surface p-1.5 shadow-pop sm:inset-x-auto sm:end-4 sm:w-[360px] lg:end-6">
        <p className="px-3 pb-1.5 pt-2 text-xs font-semibold text-subtle">{tx('أنشئ جديدًا', 'Create new')}</p>
        {items.length === 0 ? <p className="px-3 pb-3 text-sm text-muted">{tx('دورك لا يملك صلاحية إنشاء. اطلب من مالك المتجر.', 'Your role cannot create anything. Ask the store owner.')}</p> : items.map((e) => {
          const Icon = CREATE_ICON[e.id] ?? FilePlus2;
          return (
            <button key={e.id} type="button" role="menuitem" onClick={() => pick(e)} onMouseEnter={() => preloadSection(e.tool.path.split('/')[0])} onFocus={() => preloadSection(e.tool.path.split('/')[0])}
              aria-keyshortcuts={`N ${e.key}`} data-create={e.id}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start outline-none hover:bg-surface-2 focus-visible:bg-brand-500/10">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300"><Icon className="size-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-fg">{e.label[lang]}</span>
                <span className="block truncate text-xs text-muted">{e.sub[lang]}</span>
              </span>
              <Kbd className="hidden sm:inline-flex">{e.key}</Kbd>
            </button>
          );
        })}
        <p className="hidden border-t border-border px-3 pb-1.5 pt-2.5 text-xs text-subtle sm:block">{tx('اضغط الحرف للاختيار. من أي صفحة: N ثم الحرف.', 'Press the letter to pick. From any page: N then the letter.')}</p>
      </div>
    </>
  );
}

/** Every shortcut the viewer's role can use, opened with «?». */
export function ShortcutHelp({ role, onClose }: { role: Role; onClose: () => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const row = (keys: string[], label: string, sep = tx('ثم', 'then')) => (
    <li key={label} className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm text-fg">{label}</span>
      <span className="flex shrink-0 items-center gap-1 text-xs text-subtle">{keys.map((k, i) => <span key={k + i} className="inline-flex items-center gap-1">{i > 0 && <span>{sep}</span>}<Kbd>{k}</Kbd></span>)}</span>
    </li>
  );
  const section = (title: string, rows: ReactNode) => (
    <section><h3 className="text-xs font-semibold text-subtle">{title}</h3><ul className="mt-1 divide-y divide-border">{rows}</ul></section>
  );
  return (
    <Modal title={tx('اختصارات لوحة المفاتيح', 'Keyboard shortcuts')} onClose={onClose} size="lg"
      description={tx('تعمل بأي لغة للوحة المفاتيح، ولا تعمل وأنت تكتب داخل حقل.', 'They work with any keyboard language, and never while you type in a field.')}
      footer={<Button variant="secondary" onClick={onClose}>{tx('إغلاق', 'Close')}</Button>}>
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-6">
          {section(tx('عام', 'General'), <>
            {row(['Ctrl', 'K'], tx('البحث ولوحة الأوامر', 'Search and commands'), '+')}
            {row(['/'], tx('البحث (بديل)', 'Search (alternative)'))}
            {row(['?'], tx('هذه القائمة', 'This list'))}
            {row(['G', 'N'], tx('الإشعارات', 'Notifications'))}
            {row(['Esc'], tx('إغلاق أي نافذة', 'Close any window'))}
          </>)}
          {section(tx('أنشئ', 'Create'), createFor(role).map((e) => row(['N', e.key], e.label[lang])))}
        </div>
        {section(tx('انتقل إلى', 'Go to'), goFor(role).map((g) => row(['G', g.key], g.label[lang])))}
      </div>
    </Modal>
  );
}

/** Shown after «G» while the second key is awaited. */
export function GoHint({ role }: { role: Role }) {
  const tx = useTx();
  const { lang } = useLang();
  return (
    <div className="pointer-events-none fixed top-20 start-1/2 z-50 flex max-w-[92vw] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl bg-fg px-4 py-2.5 text-sm text-bg shadow-pop rtl:translate-x-1/2" role="status">
      <span className="font-semibold">{tx('انتقل إلى…', 'Go to…')}</span>
      {goFor(role).slice(0, 6).map((g) => <span key={g.key} className="inline-flex items-center gap-1 text-bg/80"><Kbd className="border-white/20 bg-white/10 text-bg">{g.key}</Kbd>{g.label[lang]}</span>)}
      <span className="inline-flex items-center gap-1 text-bg/80"><Kbd className="border-white/20 bg-white/10 text-bg">N</Kbd>{tx('الإشعارات', 'Notifications')}</span>
    </div>
  );
}

