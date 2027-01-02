import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { cx } from '@/lib/util';
import { IconButton, Panel } from './ui';

export interface Series { name: string; color: string; values: number[] }

export const useSize = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const read = () => set((o) => (o.w === el.clientWidth && o.h === el.clientHeight ? o : { w: el.clientWidth, h: el.clientHeight }));
    const ro = new ResizeObserver(read);
    ro.observe(el);
    read();
    return () => ro.disconnect();
  }, []);
  return [ref, size.w, size.h] as const;
};

const Legend = ({ series }: { series: Series[] }) => (
  <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-soft">
    {series.map((s) => <li key={s.name} className="flex items-center gap-2"><i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: s.color }} /><span>{s.name}</span></li>)}
  </ul>
);

/** Chart card with a legend and a table view of the same numbers. */
export const ChartPanel = ({ title, labels, series, fmt, kind = 'line', height = 220, action, className, max, min }: {
  title: string; labels: string[]; series: Series[]; fmt: (n: number) => string; kind?: 'line' | 'bar'; height?: number; action?: ReactNode; className?: string; max?: number; min?: number;
}) => {
  const [table, setTable] = useState(false);
  return (
    <Panel title={title} className={className} action={<>{action}<IconButton icon={table ? BarChart3 : Table2} label={table ? 'Show chart' : 'Show as table'} onClick={() => setTable(!table)} /></>}>
      {table ? (
        <div className="scroll-x"><table className="data"><thead><tr><th>Period</th>{series.map((s) => <th key={s.name}>{s.name}</th>)}</tr></thead>
          <tbody>{labels.map((l, i) => <tr key={i}><td>{l}</td>{series.map((s) => <td key={s.name}>{fmt(s.values[i])}</td>)}</tr>)}</tbody></table></div>
      ) : (<>
        {series.length > 1 && <Legend series={series} />}
        <Plot labels={labels} series={series} fmt={fmt} kind={kind} height={height} max={max} min={min} />
      </>)}
    </Panel>
  );
};

const nice = (m: number) => {
  if (m <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(m));
  return [1, 1.5, 2, 3, 4, 5, 8, 10].map((k) => k * p).find((x) => x >= m)!;
};

export const Plot = ({ labels, series, fmt, kind, height: least, max, min = 0 }: { labels: string[]; series: Series[]; fmt: (n: number) => string; kind: 'line' | 'bar'; height: number; max?: number; min?: number }) => {
  const [ref, w, height] = useSize();
  const [at, setAt] = useState<number | null>(null);
  const top = max ?? nice(Math.max(0, ...series.flatMap((s) => s.values)));
  const L = 52, R = 14, T = 10, B = 28, n = labels.length;
  const iw = Math.max(1, w - L - R), ih = height - T - B;
  const band = iw / Math.max(1, n);
  const x = (i: number) => (kind === 'bar' ? L + band * (i + 0.5) : L + (n < 2 ? iw / 2 : (iw * i) / (n - 1)));
  const y = (v: number) => T + ih - (Math.max(0, v - min) / (top - min)) * ih;
  const every = Math.ceil(n / Math.max(1, Math.floor(iw / 56)));
  const bw = Math.min(22, (band * 0.62 - 2 * (series.length - 1)) / series.length);
  const find = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left - L;
    setAt(Math.min(n - 1, Math.max(0, kind === 'bar' ? Math.floor(px / band) : Math.round((px / iw) * (n - 1)))));
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') setAt((a) => Math.min(n - 1, (a ?? -1) + 1));
    if (e.key === 'ArrowLeft') setAt((a) => Math.max(0, (a ?? n) - 1));
  };
  const column = (cx0: number, v: number, c: string, dim: boolean) => {
    const h = T + ih - y(v), r = Math.min(4, h, bw / 2), yy = y(v);
    return h > 0 && <path d={`M${cx0} ${T + ih}V${yy + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${T + ih}z`} fill={c} opacity={dim ? 0.45 : 1} />;
  };
  return (
    <div ref={ref} className="relative flex-1" style={{ minHeight: least }}>
      {w > 0 && n > 0 && (
        <svg width={w} height={height} tabIndex={0} role="img" aria-label={`Chart of ${series.map((s) => s.name).join(', ')}. Use left and right arrows to read values.`} className="absolute inset-0 touch-pan-y"
          onPointerMove={find} onPointerDown={find} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
          {[0, 0.5, 1].map((k) => <g key={k}><line x1={L} x2={w - R} y1={y(min + (top - min) * k)} y2={y(min + (top - min) * k)} stroke="var(--color-line)" /><text x={L - 8} y={y(min + (top - min) * k) + 4} textAnchor="end" fontSize="13" fill="var(--color-mute)">{fmt(min + (top - min) * k)}</text></g>)}
          {labels.map((l, i) => (n - 1 - i) % every === 0 && <text key={i} x={x(i)} y={height - 7} textAnchor={kind === 'line' && i === n - 1 && n > 1 ? 'end' : 'middle'} fontSize="13" fill="var(--color-mute)">{l}</text>)}
          {kind === 'line' && at !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={T + ih} stroke="var(--color-edge)" />}
          {kind === 'line' ? series.map((s, k) => {
            const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('');
            return <g key={s.name}>
              {k === 0 && series.length === 1 && <path d={`${d}L${x(n - 1)} ${T + ih}L${x(0)} ${T + ih}z`} fill={s.color} opacity=".12" />}
              <path d={d} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={x(at ?? n - 1)} cy={y(s.values[at ?? n - 1])} r="5" fill={s.color} stroke="var(--color-panel)" strokeWidth="2" />
            </g>;
          }) : labels.map((_, i) => <g key={i}>{series.map((s, k) => <g key={s.name}>{column(x(i) - (bw * series.length + 2 * (series.length - 1)) / 2 + k * (bw + 2), s.values[i], s.color, at !== null && at !== i)}</g>)}</g>)}
        </svg>
      )}
      {at !== null && at < n && (
        <div className="pointer-events-none absolute top-0 z-10 min-w-32 rounded-lg border border-rule bg-raised px-3 py-2 text-[13px] shadow-xl shadow-black/60"
          style={x(at) > w / 2 ? { right: w - x(at) + 14 } : { left: x(at) + 14 }}>
          <p className="mb-1 text-mute">{labels[at]}</p>
          {series.map((s) => <p key={s.name} className="flex items-center gap-2 whitespace-nowrap"><i className="h-2 w-2 rounded-[2px]" style={{ background: s.color }} /><b className="font-semibold">{fmt(s.values[at])}</b><span className="text-soft">{s.name}</span></p>)}
        </div>
      )}
    </div>
  );
};

export const Ring = ({ value, size = 92, label, stroke = 7 }: { value: number; size?: number; label?: string; stroke?: number }) => {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="relative grid flex-none place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${label ?? 'Progress'} ${value}%`}>
      <svg width={size} height={size} className="absolute -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
        {value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-gold)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(c * Math.min(100, value)) / 100} ${c}`} style={{ transition: 'stroke-dasharray .5s' }} />}
      </svg>
      <span className="font-medium" style={{ fontSize: size * 0.23 }}>{value}%</span>
    </div>
  );
};

/** Ranked bars with the value written at the end of each row. */
export const RankBars = ({ rows, fmt, max }: { rows: { label: string; value: number; limit?: number }[]; fmt: (n: number) => string; max?: number }) => {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => {
        const over = r.limit !== undefined && r.limit > 0 && r.value > r.limit;
        return (
          <li key={r.label}>
            <div className="mb-1.5 flex justify-between gap-3 text-sm"><span>{r.label}</span><span className={cx(over ? 'text-bad' : 'text-soft')}>{fmt(r.value)}{r.limit ? <span className="text-mute"> of {fmt(r.limit)}{over && ', over'}</span> : null}</span></div>
            <div className="relative h-2 rounded-full bg-line">
              <div className="grow-x h-full rounded-full" style={{ width: `${Math.min(100, (r.value / (r.limit || top)) * 100)}%`, background: over ? 'var(--color-s3)' : 'var(--color-s1)' }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
};
