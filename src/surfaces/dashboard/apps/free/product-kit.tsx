// Small parts shared by the product-page free apps' settings screens: a switch row and a searchable product picker
// over the merchant's real catalogue (active products only).
import { useState, type ReactNode } from 'react';
import { useLang } from '../../../../core/lang';
import { cn, useTx } from '../../../../ds/ui';
import { Checkbox, SearchInput, Switch } from '../../../../ds/kit';
import { productsStore } from '../../../merchant/stores';

export function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3">
      <span className="min-w-0 text-sm font-medium text-fg">{label}{hint && <span className="block text-xs font-normal text-muted">{hint}</span>}</span>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

/** Pick products by id. */
export function ProductPicker({ value, onChange, label, error }: { value: string[]; onChange: (ids: string[]) => void; label: string; error?: string | null }) {
  const tx = useTx();
  const { lang } = useLang();
  const [q, setQ] = useState('');
  const all = productsStore.use().filter((p) => p.status === 'active');
  const list = all.filter((p) => !q.trim() || `${p.name.ar} ${p.name.en} ${p.sku}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-[13px] font-semibold text-fg">{label} <span className="font-normal text-muted">· {tx(`${value.length} مختار`, `${value.length} chosen`)}</span></legend>
      <SearchInput value={q} onChange={setQ} placeholder={tx('ابحث باسم المنتج أو رمزه', 'Search by name or SKU')} />
      <ul className={cn('max-h-60 divide-y divide-border overflow-y-auto rounded-xl border', error ? 'border-red-500' : 'border-border')}>
        {list.map((p) => (
          <li key={p.id}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-surface-2">
              <Checkbox checked={value.includes(p.id)} onChange={(v) => onChange(v ? [...value, p.id] : value.filter((x) => x !== p.id))} label={p.name[lang]} />
              <span className="min-w-0 flex-1 truncate">{p.name[lang]}</span>
              <bdi dir="ltr" className="shrink-0 text-xs text-muted">{p.sku}</bdi>
            </label>
          </li>
        ))}
        {!list.length && <li className="px-3 py-4 text-center text-sm text-muted">{tx('لا منتج بهذا البحث', 'No product matches')}</li>}
      </ul>
      {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
    </fieldset>
  );
}
