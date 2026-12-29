import { useId, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, Pencil, Plus, Search, Trash2, type LucideIcon } from 'lucide-react';
import type { Priority } from '@/types';
import { cx } from '@/lib/util';
import { labelOf, PRIORITIES } from '@/data/options';

export const Mark = ({ size = 34 }: { size?: number }) => {
  const id = useId().replace(/:/g, ''), paint = `url(#${id})`;
  return (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="flex-none">
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="var(--color-sheen1)" /><stop offset=".55" stopColor="var(--color-sheen2)" /><stop offset="1" stopColor="var(--color-sheen3)" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="22" fill="none" stroke={paint} strokeWidth="1.6" />
    <path d="M12 34V15l12 13 12-13v19" fill="none" stroke={paint} strokeWidth="3.6" strokeLinejoin="miter" />
    <path d="M24 2v7" stroke={paint} strokeWidth="2.6" />
  </svg>
  );
};
export const Wordmark = ({ size = 34 }: { size?: number }) => (
  <span className="flex items-center gap-3">
    <Mark size={size} />
    <span className="font-display text-[19px] leading-none text-ink whitespace-nowrap">MARPEL <span className="text-champagne">LIFEOS</span></span>
  </span>
);

export const Page = ({ title, sub, actions, back, children }: { title: string; sub?: ReactNode; actions?: ReactNode; back?: { label: string; to: string }; children: ReactNode }) => (
  <div className="enter mx-auto w-full max-w-[1320px] space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-1">
      <div className="max-w-2xl">
        {back && <a href={'#' + back.to} className="mb-2 inline-flex min-h-9 items-center gap-1.5 text-sm text-soft hover:text-champagne"><ArrowLeft size={16} />{back.label}</a>}
        <h1 className="font-display text-[30px] leading-[1.1] sm:text-[36px] break-words">{title}</h1>
        {sub && <div className="mt-1.5 text-soft">{sub}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
    {children}
  </div>
);

export const Panel = ({ title, action, children, className, flush }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) => (
  <section className={cx('panel flex flex-col', className)}>
    {(title || action) && (
      <div className="flex min-h-[58px] items-center justify-between gap-3 px-5 pt-3 pb-1">
        <h2 className="text-[17px] font-semibold leading-tight">{title}</h2>
        {action && <div className="flex flex-none items-center gap-1">{action}</div>}
      </div>
    )}
    <div className={cx('flex flex-1 flex-col', flush ? 'pb-2' : 'p-5', !!(title || action) && !flush && 'pt-2')}>{children}</div>
  </section>
);

export const Button = ({ kind = 'line', icon: I, children, ...p }: { kind?: 'gold' | 'line' | 'bad' | 'text'; icon?: LucideIcon } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...p} className={cx('btn', `btn-${kind}`, p.className)}>{I && <I size={17} />}{children}</button>
);
export const AddButton = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <Button kind="gold" icon={Plus} onClick={onClick}>{children}</Button>;
export const IconButton = ({ icon: I, label, size = 18, ...p }: { icon: LucideIcon; label: string; size?: number } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" aria-label={label} title={label} {...p} className={cx('icon-btn', p.className)}><I size={size} /></button>
);
export const EditDelete = ({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) => (
  <span className="flex flex-none">
    <IconButton icon={Pencil} size={16} label={`Edit ${name}`} onClick={onEdit} />
    <IconButton icon={Trash2} size={16} label={`Delete ${name}`} onClick={onDelete} />
  </span>
);

export const Tick = ({ on, label, onClick, size = 24 }: { on: boolean; label: string; onClick: () => void; size?: number }) => (
  <button type="button" role="checkbox" aria-checked={on} aria-label={label} onClick={onClick} className="grid h-10 w-10 flex-none place-items-center -mx-1.5">
    <span style={{ width: size, height: size }} className={cx('grid place-items-center rounded-full border-[1.5px] transition-colors', on ? 'border-gold bg-gold text-ongold' : 'border-edge hover:border-champagne')}>
      {on && <Check size={size * 0.62} strokeWidth={3} />}
    </span>
  </button>
);

export const Bar = ({ value, color = 'var(--color-gold)', label, thick }: { value: number; color?: string; label?: string; thick?: boolean }) => (
  <div role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Progress'} className={cx('w-full overflow-hidden rounded-full bg-line', thick ? 'h-2.5' : 'h-1.5')}>
    <div className="grow-x h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} />
  </div>
);

const tones = { neutral: 'text-soft border-rule', gold: 'text-champagne border-gold/50', good: 'text-good border-good/40', warn: 'text-warn border-warn/40', bad: 'text-bad border-bad/45' };
export type Tone = keyof typeof tones;
export const Tag = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={cx('inline-flex max-w-full flex-none items-center gap-1 overflow-hidden rounded-full border px-2.5 py-0.5 text-[13px] leading-5 whitespace-nowrap', tones[tone])}>{children}</span>
);
const prioTone: Record<Priority, Tone> = { critical: 'bad', high: 'warn', medium: 'neutral', low: 'neutral' };
export const PriorityTag = ({ p }: { p: Priority }) => <Tag tone={prioTone[p]}>{labelOf(PRIORITIES, p)}</Tag>;

export const Empty = ({ icon: I, title, body, action }: { icon: LucideIcon; title: string; body: string; action?: ReactNode }) => (
  <div className="grid place-items-center gap-1 px-4 py-10 text-center">
    <I size={28} strokeWidth={1.3} className="mb-2 text-gold" />
    <p className="font-semibold">{title}</p>
    <p className="max-w-sm text-sm text-mute">{body}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export function Tabs<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: readonly { value: T; label: string; icon?: LucideIcon }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="scroll-x flex w-fit max-w-full gap-1 rounded-[10px] border border-line bg-panel p-1">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cx('flex min-h-9 flex-none items-center gap-2 rounded-[7px] px-3.5 text-sm transition-colors', value === o.value ? 'bg-chip font-semibold text-champagne' : 'text-soft hover:text-ink')}>
          {o.icon && <o.icon size={16} />}{o.label}
        </button>
      ))}
    </div>
  );
}

export const SearchBox = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => (
  <label className="relative block flex-1 basis-56">
    <Search size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute" />
    <input type="search" className="field pl-10!" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
  </label>
);
export const Select = ({ value, onChange, options, label, className }: { value: string; onChange: (v: string) => void; options: readonly { value: string; label: string }[]; label: string; className?: string }) => (
  <select className={cx('field', className ?? 'w-auto!')} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
    {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>
);
export const opts = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));

/** One ruled row of figures; the figures share a surface instead of sitting in separate boxes. */
export const Figures = ({ items }: { items: { label: string; value: ReactNode; note?: ReactNode; tone?: Tone; onClick?: () => void }[] }) => (
  <div className="panel grid grid-cols-2 gap-px overflow-hidden sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
    {items.map((f, i) => {
      const body = (<>
        <span className="block text-sm text-mute">{f.label}</span>
        <span className="mt-1 block text-[25px] leading-tight font-medium text-ink">{f.value}</span>
        {f.note && <span className={cx('mt-1 block text-[13px]', f.tone === 'good' ? 'text-good' : f.tone === 'bad' ? 'text-bad' : f.tone === 'warn' ? 'text-warn' : 'text-mute')}>{f.note}</span>}
      </>);
      const cls = cx('flex flex-col justify-start bg-panel px-5 py-4 text-left outline-1 outline-line', items.length % 2 === 1 && i === items.length - 1 && 'max-sm:col-span-2');
      return f.onClick ? <button key={f.label} type="button" onClick={f.onClick} className={cx(cls, 'hover:bg-raised transition-colors')}>{body}</button> : <div key={f.label} className={cls}>{body}</div>;
    })}
  </div>
);

export const Avatar = ({ name, size = 36 }: { name: string; size?: number }) => (
  <span aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.38 }} className="grid flex-none place-items-center rounded-full border border-gold/60 bg-block font-semibold text-champagne">
    {name.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase()}
  </span>
);

/** A one-line input that adds an item on Enter. */
export const QuickAdd = ({ placeholder, onAdd }: { placeholder: string; onAdd: (v: string) => void }) => {
  const [v, set] = useState('');
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); set(''); } }}>
      <input className="field" value={v} onChange={(e) => set(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      <button type="submit" className="btn btn-line" disabled={!v.trim()}>Add</button>
    </form>
  );
};
