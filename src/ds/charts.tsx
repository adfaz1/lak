// Charts for the LAK design system. Accessible by construction: every point is focusable with its value, a tap or
// hover opens a readout with both periods, and each chart can switch to a plain table.
// The value axis has short labels (5k / «5 آلاف»), the line is monotone (it never dips below a real low), and an
// optional comparison period is drawn dashed on the same chart. Maths in ./chart-math.ts.
import { useId, useState } from 'react';
import { useLang } from '../core/lang';
import { cn, useTx } from './ui';
import { changePct, compactNumber, monotonePath, niceTicks } from './chart-math';

export { compactNumber, niceTicks, monotonePath } from './chart-math';

export interface Point { key: string; label: string; value: number }

export interface TrendProps {
  points: Point[];
  format: (v: number) => string;
  height?: number;
  rtl?: boolean;
  /** Comparison period aligned by position (point i ↔ compare[i]); drawn dashed. */
  compare?: Point[] | null;
  /** Values are halalas: the axis shows riyals. */
  money?: boolean;
  /** Custom axis label; defaults to a short number in the viewer's language. */
  axis?: (v: number) => string;
  type?: 'area' | 'bar';
  /** Legend names; defaults to «هذه الفترة» / «الفترة السابقة». */
  names?: { cur: string; prev: string };
  /** Column title of the table alternative (default «اليوم»). */
  keyLabel?: string;
}

/** Back-compatible name: every existing caller keeps working and gets the axis, monotone line and table. */
export function AreaChart(p: TrendProps) { return <TrendChart {...p} />; }

export function TrendChart({ points, format, height = 220, rtl, compare, money, axis, type = 'area', names, keyLabel }: TrendProps) {
  const tx = useTx();
  const { lang } = useLang();
  const gid = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const prev = compare && compare.length ? compare : null;
  const W = 640, H = height, TOP = 10, BOT = 4;
  const ticks = niceTicks(Math.max(0, ...points.map((p) => p.value), ...(prev ?? []).map((p) => p.value)));
  const max = ticks[ticks.length - 1] || 1;
  const n = points.length;
  const bar = type === 'bar';
  const slot = W / Math.max(1, n);
  const x = (i: number) => (bar ? slot * (i + 0.5) : n <= 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => H - BOT - (Math.max(0, v) / max) * (H - TOP - BOT);
  const line = (ps: Point[]) => monotonePath(ps.slice(0, n).map((p, i) => [x(i), y(p.value)] as const));
  const label = axis ?? ((v: number) => compactNumber(money ? v / 100 : v, lang));
  const cur = names?.cur ?? tx('هذه الفترة', 'This period');
  const prv = names?.prev ?? tx('الفترة السابقة', 'Previous period');
  const h = hover === null ? null : points[hover];
  const hp = hover === null || !prev ? null : prev[hover] ?? null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          {prev ? <>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-brand-600" aria-hidden="true" />{cur}</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-subtle" aria-hidden="true" />{prv}</span>
          </> : <span>{tx('اختر نقطة لرؤية قيمتها', 'Hover or tap a point to see its value')}</span>}
        </div>
        <button type="button" onClick={() => setTable((t) => !t)} className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
          {table ? tx('عرض كرسم', 'Show as chart') : tx('عرض كجدول', 'Show as table')}
        </button>
      </div>
      {table ? (
        <div className="max-h-[260px] overflow-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface-2 text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-start font-semibold">{keyLabel ?? tx('اليوم', 'Day')}</th>
                <th scope="col" className="px-3 py-2 text-end font-semibold">{prev ? cur : tx('القيمة', 'Value')}</th>
                {prev && <th scope="col" className="hidden px-3 py-2 text-start font-semibold sm:table-cell">{tx('المقابل', 'Matching')}</th>}
                {prev && <th scope="col" className="px-3 py-2 text-end font-semibold">{prv}</th>}
                {prev && <th scope="col" className="px-3 py-2 text-end font-semibold">{tx('التغير', 'Change')}</th>}
              </tr>
            </thead>
            <tbody>{points.map((p, i) => {
              const q = prev?.[i];
              const d = changePct(p.value, q?.value);
              return (
                <tr key={p.key} className="border-t border-border">
                  <th scope="row" className="px-3 py-2 text-start font-medium">{p.label}</th>
                  <td className="px-3 py-2 text-end tabular-nums">{format(p.value)}</td>
                  {prev && <td className="hidden px-3 py-2 text-muted sm:table-cell">{q?.label ?? '—'}</td>}
                  {prev && <td className="px-3 py-2 text-end tabular-nums text-muted">{q ? format(q.value) : '—'}</td>}
                  {prev && <td className="px-3 py-2 text-end tabular-nums"><bdi dir="ltr">{d === null ? '—' : `${d > 0 ? '+' : ''}${d}%`}</bdi></td>}
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-2">
          <div className="relative w-11 shrink-0" style={{ height: H }} aria-hidden="true">
            {ticks.map((t) => (
              <span key={t} className="absolute end-0 -translate-y-1/2 whitespace-nowrap text-[11px] leading-none text-subtle tabular-nums" style={{ top: `${(y(t) / H) * 100}%` }}>{label(t)}</span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1" style={{ height: H }} onMouseLeave={() => setHover(null)}>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={cn('absolute inset-0 h-full w-full overflow-visible', rtl && '-scale-x-100')} aria-hidden="true">
              <defs>
                <linearGradient id={`a${gid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-brand-500)" stopOpacity="0.22" /><stop offset="100%" stopColor="var(--color-sky-500)" stopOpacity="0" /></linearGradient>
                <linearGradient id={`l${gid}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="var(--color-sky-500)" /><stop offset="100%" stopColor="var(--color-brand-600)" /></linearGradient>
              </defs>
              {ticks.map((t) => <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray={t === 0 ? undefined : '3 6'} vectorEffect="non-scaling-stroke" />)}
              {bar ? points.map((p, i) => {
                const bw = Math.max(2, slot * 0.62);
                return <rect key={p.key} x={x(i) - bw / 2} y={y(p.value)} width={bw} height={Math.max(0, y(0) - y(p.value))} rx="3" fill={hover === i ? 'var(--color-brand-600)' : 'var(--color-brand-500)'} fillOpacity={hover === null || hover === i ? 0.85 : 0.45} />;
              }) : n > 0 && <>
                <path d={`${line(points)} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#a${gid})`} />
                <path d={line(points)} fill="none" stroke={`url(#l${gid})`} strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </>}
              {prev && <path d={line(prev)} fill="none" stroke="var(--subtle)" strokeWidth="1.75" strokeDasharray="5 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
              {hover !== null && !bar && <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="var(--color-brand-400)" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />}
            </svg>
            <div className="absolute inset-0 flex">
              {points.map((p, i) => {
                const q = prev?.[i];
                return (
                  <button key={p.key} type="button" className="relative min-w-0 flex-1 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                    aria-label={`${p.label}: ${format(p.value)}${q ? ` · ${prv} ${q.label}: ${format(q.value)}` : ''}`}
                    onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onClick={() => setHover(i)}>
                    {hover === i && !bar && <span className="absolute start-1/2 size-3 -translate-x-1/2 rounded-full border-[3px] border-brand-600 bg-surface shadow rtl:translate-x-1/2" style={{ top: `calc(${(y(p.value) / H) * 100}% - 6px)` }} />}
                    {hover === i && q && !bar && <span className="absolute start-1/2 size-2.5 -translate-x-1/2 rounded-full border-2 border-subtle bg-surface rtl:translate-x-1/2" style={{ top: `calc(${(y(q.value) / H) * 100}% - 5px)` }} />}
                  </button>
                );
              })}
            </div>
            {h && (
              <div role="status" className={cn('pointer-events-none absolute top-0 z-10 w-max max-w-[14rem] rounded-xl border border-border bg-surface/95 px-3 py-2 text-start shadow-lg backdrop-blur', (hover ?? 0) < n / 2 ? 'start-[var(--tip)]' : 'end-[var(--tip)]')}
                style={{ ['--tip' as string]: `${(((hover ?? 0) < n / 2 ? (hover ?? 0) : n - 1 - (hover ?? 0)) / Math.max(1, n)) * 100}%` }}>
                <p className="text-xs text-muted">{h.label}</p>
                <p className="text-sm font-bold tabular-nums text-fg">{format(h.value)}</p>
                {hp && <>
                  <p className="mt-1 text-xs text-muted">{prv} · {hp.label}</p>
                  <p className="flex items-center gap-2 text-[13px] font-semibold tabular-nums text-muted">{format(hp.value)}{(() => { const d = changePct(h.value, hp.value); return d === null ? null : <bdi dir="ltr" className={cn('text-xs', d >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400')}>{d > 0 ? '+' : ''}{d}%</bdi>; })()}</p>
                </>}
              </div>
            )}
          </div>
        </div>
      )}
      {!table && n > 1 && <div className="mt-2 flex justify-between ps-[3.25rem] text-xs text-subtle"><span>{points[0].label}</span><span>{points[n - 1].label}</span></div>}
    </div>
  );
}

/** Horizontal bars for categories (channel, city, product…): value and, with a comparison, the previous value. */
export function CategoryBars({ points, compare, format }: { points: Point[]; compare?: Point[] | null; format: (v: number) => string }) {
  const tx = useTx();
  const max = Math.max(1, ...points.map((p) => p.value), ...(compare ?? []).map((p) => p.value));
  return (
    <ul className="space-y-3">
      {points.map((p) => {
        const q = compare?.find((c) => c.key === p.key) ?? null;
        const d = q ? changePct(p.value, q.value) : null;
        return (
          <li key={p.key}>
            <div className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className="min-w-0 truncate font-medium text-fg">{p.label}</span>
              <span className="shrink-0 tabular-nums text-fg">{format(p.value)}{d !== null && <bdi dir="ltr" className={cn('ms-2 text-xs', d >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400')}>{d > 0 ? '+' : ''}{d}%</bdi>}</span>
            </div>
            <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-brand-gradient" style={{ width: `${(p.value / max) * 100}%` }} />
            </div>
            {compare && <div className="relative mt-1 h-1 rounded-full" title={tx('الفترة السابقة', 'Previous period')}><div className="h-full rounded-full border-t-2 border-dashed border-subtle" style={{ width: `${((q?.value ?? 0) / max) * 100}%` }} /></div>}
          </li>
        );
      })}
    </ul>
  );
}
