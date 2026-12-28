import { useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Habit } from '@/types';
import { addDays, fmtDay, fmtLong, fmtMonth, fmtTime, fmtWeekday, monthEnd, monthKey, monthStart, range, shiftMonth, startOfWeek, today, weekday } from '@/lib/dates';
import { bestStreak, habitRate, isHabitDue, streak, weeklyTrend } from '@/lib/metrics';
import { cx, plural } from '@/lib/util';
import { useWs } from '@/state/store';
import { ChartPanel, RankBars, Ring } from '@/components/charts';
import { AddButton, EditDelete, Empty, Figures, IconButton, Page, Panel, Tabs, Tick } from '@/components/ui';
import { editHabit, removeRecord, tickHabit } from './editors';

const Cell = ({ h, d, small }: { h: Habit; d: string; small?: boolean }) => {
  const due = h.days.includes(weekday(d)), on = !!h.log[d], future = d > today();
  return (
    <button type="button" disabled={future} aria-pressed={on} aria-label={`${h.name}, ${fmtLong(d)}, ${on ? 'kept' : due ? 'not kept' : 'rest day'}`} title={fmtLong(d)} onClick={() => tickHabit(h.id, d)}
      className={cx('mx-auto grid place-items-center rounded-md border transition-colors disabled:opacity-30', small ? 'h-6 w-6' : 'h-10 w-10', on ? 'border-gold bg-gold text-[#1a1408]' : due ? 'border-edge hover:border-champagne' : 'border-transparent bg-raised hover:border-edge')}>
      {on && <CheckCircle2 size={small ? 13 : 18} strokeWidth={2.4} />}
    </button>
  );
};
const actions = (h: Habit) => <EditDelete name={h.name} onEdit={() => editHabit({ rec: h })} onDelete={() => removeRecord('habits', h.id, h.name, 'Its full history goes with it. You can undo for a few seconds.')} />;

export const Habits = () => {
  const ws = useWs(), T = today();
  const [view, setView] = useState<'today' | 'week' | 'month'>('today');
  const [week, setWeek] = useState(startOfWeek(T)), [month, setMonth] = useState(monthKey(T));
  const w7 = habitRate(ws.habits, addDays(T, -6), T), m30 = habitRate(ws.habits, addDays(T, -29), T);
  const best = [...ws.habits].sort((a, b) => streak(b) - streak(a))[0];
  const due = ws.habits.filter((h) => isHabitDue(h, T) || h.log[T]), kept = due.filter((h) => h.log[T]).length;
  const trend = weeklyTrend(ws, 12);
  const days = view === 'week' ? range(week, addDays(week, 6)) : range(monthStart(month), monthEnd(month));
  if (!ws.habits.length) return <Page title="Habits" actions={<AddButton onClick={() => editHabit()}>Add habit</AddButton>}><Panel><Empty icon={CheckCircle2} title="Build one habit first" body="Pick something small enough to do on your worst day." action={<AddButton onClick={() => editHabit()}>Add habit</AddButton>} /></Panel></Page>;
  return (
    <Page title="Habits" actions={<AddButton onClick={() => editHabit()}>Add habit</AddButton>}>
      <Figures items={[
        { label: 'Kept today', value: `${kept} of ${due.length}` },
        { label: 'Last 7 days', value: w7.rate + '%', note: `${w7.done} of ${w7.due}` },
        { label: 'Last 30 days', value: m30.rate + '%', note: `${m30.done} of ${m30.due}` },
        { label: 'Longest current streak', value: plural(best ? streak(best) : 0, 'day'), note: best?.name },
      ]} />
      <Tabs label="Habit view" value={view} onChange={setView} options={[{ value: 'today', label: 'Today' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
      {view === 'today' ? (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_330px]">
          <Panel flush title="Daily checklist">
            <ul>{ws.habits.map((h) => {
              const on = isHabitDue(h, T);
              return (
                <li key={h.id} className="row-hover flex items-center gap-3 px-5 py-2">
                  <Tick size={28} on={!!h.log[T]} label={h.name} onClick={() => tickHabit(h.id, T)} />
                  <span className="flex-1"><span className={cx('block', !on && !h.log[T] && 'text-mute')}>{h.name}</span><span className="block text-[13px] text-mute">{on ? [h.reminderTime && fmtTime(h.reminderTime), h.area].filter(Boolean).join(' · ') : 'Rest day'}</span></span>
                  <span className="hidden text-right text-sm sm:block">{plural(streak(h), 'day')}<span className="block text-[13px] text-mute">Best {bestStreak(h)}</span></span>
                  {actions(h)}
                </li>
              );
            })}</ul>
          </Panel>
          <Panel title="Today"><div className="grid place-items-center gap-3 py-3"><Ring value={due.length ? Math.round((kept / due.length) * 100) : 0} size={170} stroke={12} /><p className="text-center text-sm text-soft">{kept === due.length && due.length ? 'Every habit kept today.' : `${plural(due.length - kept, 'habit')} to go`}</p></div></Panel>
        </div>
      ) : (
        <Panel flush title={view === 'week' ? `${fmtDay(week)} to ${fmtDay(addDays(week, 6))}` : fmtMonth(month)}
          action={<><IconButton icon={ChevronLeft} label="Earlier" onClick={() => (view === 'week' ? setWeek(addDays(week, -7)) : setMonth(shiftMonth(month, -1)))} /><IconButton icon={ChevronRight} label="Later" disabled={view === 'week' ? week >= startOfWeek(T) : month >= monthKey(T)} onClick={() => (view === 'week' ? setWeek(addDays(week, 7)) : setMonth(shiftMonth(month, 1)))} /></>}>
          <div className="scroll-x">
            <table className="w-full border-collapse text-sm">
              <thead><tr><th className="sticky left-0 z-10 bg-panel py-2 pr-3 pl-5 text-left font-normal text-mute">Habit</th>{days.map((d) => <th key={d} className={cx('px-0.5 pb-1 text-center text-[13px] font-normal', d === T ? 'text-champagne' : 'text-mute')}>{view === 'week' ? <>{fmtWeekday(d)}<br />{+d.slice(8)}</> : +d.slice(8)}</th>)}<th className="px-4 text-right font-normal text-mute">Kept</th></tr></thead>
              <tbody>{ws.habits.map((h) => <tr key={h.id} className="border-t border-line"><th scope="row" className="sticky left-0 z-10 max-w-44 min-w-32 bg-panel py-2.5 pr-3 pl-5 text-left font-normal">{h.name}</th>{days.map((d) => <td key={d} className="px-[3px] py-1.5"><Cell h={h} d={d} small={view === 'month'} /></td>)}<td className="px-4 text-right">{habitRate([h], days[0], days[days.length - 1]).rate}%</td></tr>)}</tbody>
            </table>
          </div>
        </Panel>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <ChartPanel title="Habits kept by week" labels={trend.map((x) => fmtDay(x.to))} max={100} fmt={(n) => Math.round(n) + '%'} series={[{ name: 'Kept', color: 'var(--color-s1)', values: trend.map((x) => x.habits) }]} />
        <Panel title="Consistency, last 30 days"><RankBars max={100} rows={ws.habits.map((h) => ({ label: h.name, value: habitRate([h], addDays(T, -29), T).rate })).sort((a, b) => b.value - a.value)} fmt={(n) => n + '%'} /></Panel>
      </div>
    </Page>
  );
};
