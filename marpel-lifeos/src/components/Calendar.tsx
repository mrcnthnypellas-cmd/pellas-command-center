import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, fmtLong, fmtMonth, monthKey, monthStart, range, shiftMonth, startOfWeek, today } from '@/lib/dates';
import { cx } from '@/lib/util';
import { Button, IconButton, Panel } from './ui';

export interface CalItem { id: string; date: string; title: string; tone?: 'gold' | 'bad' | 'done' | 'ghost' | 'line'; onClick?: () => void }
const tone = {
  gold: 'bg-gold/20 text-champagne', bad: 'bg-bad/20 text-[#f3b5a6]', done: 'text-mute line-through', ghost: 'text-mute border border-dashed border-line', line: 'border border-gold/50 text-champagne',
};

/** Month grid. On phones the cells show markers and the chosen day is listed underneath. */
export const MonthCalendar = ({ items, onAdd, day }: { items: CalItem[]; onAdd?: (d: string) => void; day?: (d: string) => ReactNode }) => {
  const now = today();
  const [m, setM] = useState(monthKey(now)), [sel, setSel] = useState(now);
  const first = startOfWeek(monthStart(m));
  const days = range(first, addDays(first, 41)).filter((_, i, a) => i < 35 || monthKey(a[35]) === m);
  const move = (n: number) => { const x = shiftMonth(m, n); setM(x); setSel(x === monthKey(now) ? now : monthStart(x)); };
  const on = items.filter((i) => i.date === sel);
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
      <Panel flush title={fmtMonth(m)} action={<><Button kind="text" onClick={() => { setM(monthKey(now)); setSel(now); }}>Today</Button><IconButton icon={ChevronLeft} label="Previous month" onClick={() => move(-1)} /><IconButton icon={ChevronRight} label="Next month" onClick={() => move(1)} /></>}>
        <div className="grid grid-cols-7 px-2 sm:px-3">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-2 text-center text-[13px] text-mute">{d}</div>)}
          {days.map((d) => {
            const its = items.filter((i) => i.date === d);
            return (
              <button key={d} type="button" onClick={() => setSel(d)} onDoubleClick={() => onAdd?.(d)} aria-pressed={sel === d} aria-label={`${fmtLong(d)}, ${its.length} items`}
                className={cx('flex min-h-14 flex-col gap-1 border-t border-line p-1 text-left align-top transition-colors sm:min-h-[104px] sm:p-1.5', sel === d ? 'bg-gold/10' : 'hover:bg-raised', monthKey(d) !== m && 'opacity-40')}>
                <span className={cx('grid h-6 w-6 place-items-center rounded-full text-sm max-sm:mx-auto', d === now && 'bg-gold font-bold text-[#1a1408]')}>{+d.slice(8)}</span>
                <span className="hidden w-full flex-col gap-1 sm:flex">{its.slice(0, 3).map((i) => <span key={i.id} className={cx('block w-full truncate rounded px-1.5 text-[13px] leading-[19px]', tone[i.tone ?? 'gold'])}>{i.title}</span>)}{its.length > 3 && <span className="px-1.5 text-[13px] text-mute">{its.length - 3} more</span>}</span>
                <span className="flex justify-center gap-1 sm:hidden">{its.slice(0, 3).map((i) => <i key={i.id} className={cx('h-1.5 w-1.5 rounded-full', i.tone === 'bad' ? 'bg-bad' : i.tone === 'done' || i.tone === 'ghost' ? 'bg-edge' : 'bg-gold')} />)}</span>
              </button>
            );
          })}
        </div>
      </Panel>
      <Panel flush title={fmtLong(sel).replace(/, \d{4}$/, '')} action={onAdd && <Button kind="text" onClick={() => onAdd(sel)}>Add</Button>}>
        {day ? day(sel) : on.length ? <ul>{on.map((i) => <li key={i.id}><button type="button" onClick={i.onClick} className={cx('row-hover block min-h-11 w-full px-5 py-2 text-left', i.tone === 'done' && 'text-mute line-through')}>{i.title}</button></li>)}</ul> : <p className="px-5 py-4 text-sm text-mute">Nothing on this day.</p>}
      </Panel>
    </div>
  );
};
