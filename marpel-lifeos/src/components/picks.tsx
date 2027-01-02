/** Inputs that are easier to tap than to type: picture choices, a five-step level, and a list of exercises with sets. */
import { Plus, X, type LucideIcon } from 'lucide-react';
import type { WorkoutMove } from '@/types';
import { cx, uid } from '@/lib/util';
import { Button, IconButton } from './ui';

export type Pick = { value: string; label: string; icon?: LucideIcon };
type Props = { id?: string; label: string; value: string; onChange: (v: string) => void; options: readonly Pick[] };
const arrows = (e: React.KeyboardEvent, p: Props) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const n = p.options.length, i = (p.options.findIndex((o) => o.value === p.value) + step + n) % n;
  p.onChange(p.options[i].value);
  (e.currentTarget.children[i] as HTMLElement).focus();
};
const on = 'border-gold bg-chip font-semibold text-champagne', off = 'border-line bg-well text-soft hover:border-edge hover:text-ink';

export const Chips = (p: Props) => (
  <div id={p.id} role="radiogroup" aria-label={p.label} onKeyDown={(e) => arrows(e, p)} className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
    {p.options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={p.value === o.value} tabIndex={p.value === o.value ? 0 : -1} onClick={() => p.onChange(o.value)} className={cx('flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-2 text-center text-[13px] leading-tight transition-colors', p.value === o.value ? on : off)}>{o.icon && <o.icon size={21} strokeWidth={1.5} />}<span className="max-w-full break-words">{o.label}</span></button>)}
  </div>
);
export const Dots = ({ n, of = 5 }: { n: number; of?: number }) => <span aria-hidden="true" className="flex gap-[3px]">{Array.from({ length: of }, (_, i) => <i key={i} className={cx('h-[7px] w-[7px] rounded-full', i < n ? 'bg-(--level)' : 'bg-edge/45')} />)}</span>;
export const Levels = (p: Props) => (
  <div id={p.id} role="radiogroup" aria-label={p.label} onKeyDown={(e) => arrows(e, p)} className="grid grid-cols-5 gap-1.5 sm:gap-2">
    {p.options.map((o, i) => <button key={o.value} type="button" role="radio" aria-checked={p.value === o.value} tabIndex={p.value === o.value ? 0 : -1} onClick={() => p.onChange(o.value)} className={cx('flex min-h-[62px] flex-col items-center justify-center gap-2 rounded-xl border px-0.5 text-center text-[11.5px] leading-tight transition-colors sm:text-[13px]', p.value === o.value ? on : off)}><Dots n={i + 1} of={i + 1} />{o.label}</button>)}
  </div>
);

export const Moves = ({ id, value, onChange }: { id?: string; value: WorkoutMove[]; onChange: (v: WorkoutMove[]) => void }) => {
  const set = (i: number, d: Partial<WorkoutMove>) => onChange(value.map((x, j) => (j === i ? { ...x, ...d } : x)));
  return (
    <div id={id} className="space-y-3">
      {value.map((m, i) => (
        <div key={m.id} className="grid grid-cols-[1fr_1fr_1.3fr_40px] items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-[2.4fr_.8fr_.9fr_1.1fr_40px]">
          <label className="text-[13px] text-mute max-sm:col-span-4">Exercise {i + 1}<input className="field mt-1" value={m.name} autoFocus={!m.name} placeholder="Goblet squat" onChange={(e) => set(i, { name: e.target.value })} /></label>
          {([['sets', 'Sets', '3'], ['reps', 'Reps', '12'], ['weight', 'Weight', '20 kg']] as const).map(([k, l, eg]) => <label key={k} className="text-[13px] text-mute">{l}<input className="field mt-1" aria-label={`${l}, exercise ${i + 1}`} inputMode={k === 'sets' ? 'numeric' : undefined} value={m[k]} placeholder={eg} onChange={(e) => set(i, { [k]: e.target.value })} /></label>)}
          <IconButton icon={X} label={`Remove exercise ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))} />
        </div>))}
      <Button icon={Plus} onClick={() => onChange([...value, { id: uid(), name: '', sets: '', reps: '', weight: '' }])}>Add exercise</Button>
    </div>
  );
};
