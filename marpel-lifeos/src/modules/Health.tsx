import { useState } from 'react';
import { Minus, Pencil, Plus } from 'lucide-react';
import type { DayActivity, Exercise, Routine, Sleep } from '@/types';
import { addDays, fmtDay, fmtTime, range, relDay, startOfWeek, today } from '@/lib/dates';
import { labelOf } from '@/data/options';
import { INTENSITIES } from '@/lib/fitness';
import { sleepHours } from '@/lib/metrics';
import { pct, sum, uid } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { openForm, toast } from '@/state/ui';
import { ChartPanel, Ring } from '@/components/charts';
import { AddButton, Bar, Button, EditDelete, IconButton, Page, Panel, Tabs, Tick } from '@/components/ui';
import { removeRecord } from './editors';

const SCALE = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: ['1, very low', '2, low', '3, fair', '4, good', '5, excellent'][n - 1] }));
const editExercise = (rec?: Exercise) => openForm({
  title: rec ? 'Edit exercise' : 'Log exercise', values: rec ?? { id: uid(), date: today(), activity: '', minutes: 30, intensity: 'moderate', notes: '' }, onDelete: rec && (() => removeRecord('exercises', rec.id, rec.activity)),
  fields: [{ name: 'activity', label: 'Activity', type: 'text', required: true, placeholder: 'Morning run' }, { name: 'date', label: 'Date', type: 'date', required: true, half: true }, { name: 'minutes', label: 'Minutes', type: 'number', required: true, min: 1, max: 1440, half: true }, { name: 'intensity', label: 'Intensity', type: 'select', half: true, options: INTENSITIES }, { name: 'notes', label: 'Notes', type: 'textarea' }],
  onSubmit: (v) => { store().upsert('exercises', v as Exercise); toast('Exercise saved'); },
});
const editSleep = (rec?: Sleep) => openForm({
  title: rec ? 'Edit sleep' : 'Log sleep', values: { ...(rec ?? { id: uid(), date: today(), bedtime: '22:30', wake: '05:30' }), quality: String(rec?.quality ?? 3) }, onDelete: rec && (() => removeRecord('sleep', rec.id, `sleep on ${fmtDay(rec.date)}`)),
  fields: [{ name: 'date', label: 'Morning you woke up', type: 'date', required: true, half: true }, { name: 'quality', label: 'Quality', type: 'select', options: SCALE, half: true }, { name: 'bedtime', label: 'Went to bed', type: 'time', required: true, half: true }, { name: 'wake', label: 'Woke up', type: 'time', required: true, half: true }],
  onSubmit: (v) => { if (store().ws!.sleep.some((s) => s.date === v.date && s.id !== v.id)) return 'That morning already has a sleep entry. Edit it instead.'; store().upsert('sleep', { ...v, quality: +v.quality } as Sleep); toast('Sleep saved'); },
});
const editActivity = (rec?: DayActivity) => openForm({
  title: rec ? 'Edit activity' : 'Log daily activity', values: { ...(rec ?? { id: uid(), date: today(), title: '', steps: '', notes: '' }), energy: String(rec?.energy ?? 3) }, onDelete: rec && (() => removeRecord('dayActivities', rec.id, rec.title)),
  fields: [{ name: 'title', label: 'What did the day hold?', type: 'text', required: true, placeholder: 'Site visits and errands' }, { name: 'date', label: 'Date', type: 'date', required: true, half: true }, { name: 'steps', label: 'Steps', type: 'number', half: true }, { name: 'energy', label: 'Energy', type: 'select', options: SCALE, half: true }, { name: 'notes', label: 'Notes', type: 'textarea' }],
  onSubmit: (v) => { store().upsert('dayActivities', { ...v, energy: +v.energy } as DayActivity); toast('Activity saved'); },
});
const editRoutine = (rec?: Routine) => openForm({
  title: rec ? 'Edit routine' : 'New routine', values: rec ?? { id: uid(), name: '', time: '', steps: [], log: {} }, onDelete: rec && (() => removeRecord('routines', rec.id, rec.name)),
  fields: [{ name: 'name', label: 'Routine', type: 'text', required: true, half: true, placeholder: 'Morning launch' }, { name: 'time', label: 'Start time', type: 'time', half: true }, { name: 'steps', label: 'Steps', type: 'checklist', required: true }],
  onSubmit: (v) => { store().upsert('routines', v as Routine); toast('Routine saved'); },
});
const editTargets = () => openForm({
  title: 'Wellness goals', values: store().ws!.wellness,
  fields: [{ name: 'water', label: 'Glasses of water a day', type: 'number', min: 1, max: 40, required: true, half: true }, { name: 'sleepHours', label: 'Hours of sleep a night', type: 'number', min: 1, max: 16, required: true, half: true }, { name: 'exerciseMinutes', label: 'Exercise minutes a week', type: 'number', min: 1, required: true, half: true }, { name: 'steps', label: 'Steps a day', type: 'number', min: 1, required: true, half: true }],
  onSubmit: (v) => { store().patch(() => ({ wellness: v as never })); toast('Wellness goals saved'); },
});

export const Health = () => {
  const ws = useWs(), T = today(), g = ws.wellness;
  const [log, setLog] = useState<'exercise' | 'sleep' | 'activity'>('exercise');
  const water = ws.water[T] ?? 0, setWater = (n: number) => store().patch((w) => ({ water: { ...w.water, [T]: Math.max(0, n) } }));
  const sleep = ws.sleep.find((s) => s.date === T), wk = startOfWeek(T);
  const minutes = sum(ws.exercises.filter((e) => e.date >= wk && e.date <= T), (e) => e.minutes), steps = sum(ws.dayActivities.filter((a) => a.date === T), (a) => a.steps);
  const days = range(addDays(T, -13), T);
  const nights = days.map((d) => ws.sleep.find((s) => s.date === d));
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(wk, (i - 5) * 7));
  const by = <R extends { date: string }>(xs: R[]) => [...xs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  const Row = ({ title, detail, value, onClick }: { title: string; detail: string; value: string; onClick: () => void }) => <li><button type="button" onClick={onClick} className="row-hover flex min-h-12 w-full items-center gap-4 border-t border-line px-5 py-2 text-left"><span className="flex-1">{title}<span className="block text-[13px] text-mute">{detail}</span></span>{value}<Pencil size={15} className="text-mute" /></button></li>;
  const tile = (label: string, v: number, text: string, action: React.ReactNode) => <div className="flex items-center gap-4 bg-panel p-5"><Ring value={v} size={78} label={label} /><div className="flex-1"><p className="text-sm text-mute">{label}</p><p className="text-[17px] leading-snug font-medium">{text}</p><div className="mt-1">{action}</div></div></div>;
  return (
    <Page title="Health and wellness" actions={<><Button onClick={editTargets}>Wellness goals</Button><Button onClick={() => editSleep(sleep)}>{sleep ? 'Edit sleep' : 'Log sleep'}</Button><AddButton onClick={() => editExercise()}>Log exercise</AddButton></>}>
      <div className="panel grid gap-px overflow-hidden bg-line! md:grid-cols-2 xl:grid-cols-4">
        {tile('Water today', pct(water, g.water), `${water} of ${g.water} glasses`, <span className="-ml-2 flex"><IconButton icon={Minus} label="Remove a glass" disabled={!water} onClick={() => setWater(water - 1)} /><IconButton icon={Plus} label="Add a glass" onClick={() => setWater(water + 1)} /></span>)}
        {tile('Last night', sleep ? pct(sleepHours(sleep), g.sleepHours) : 0, sleep ? `${sleepHours(sleep)} of ${g.sleepHours} hours` : 'Not logged', <Button kind="text" className="px-0!" onClick={() => editSleep(sleep)}>{sleep ? 'Edit' : 'Log sleep'}</Button>)}
        {tile('Exercise this week', pct(minutes, g.exerciseMinutes), `${minutes} of ${g.exerciseMinutes} minutes`, <Button kind="text" className="px-0!" onClick={() => editExercise()}>Log</Button>)}
        {tile('Steps today', pct(steps, g.steps), `${steps.toLocaleString()} of ${g.steps.toLocaleString()}`, <Button kind="text" className="px-0!" onClick={() => editActivity()}>Log activity</Button>)}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <ChartPanel title="Sleep, 14 nights" labels={days.map(fmtDay)} fmt={(n) => Math.round(n * 10) / 10 + 'h'} series={[{ name: 'Hours', color: 'var(--color-s1)', values: nights.map((s) => (s ? sleepHours(s) : 0)) }]} />
        <ChartPanel title="Exercise by week" kind="bar" labels={weeks.map(fmtDay)} fmt={(n) => Math.round(n) + ' min'} series={[{ name: 'Minutes', color: 'var(--color-s1)', values: weeks.map((w) => sum(ws.exercises.filter((e) => e.date >= w && e.date <= addDays(w, 6)), (e) => e.minutes)) }]} />
        <ChartPanel title="Water, 14 days" kind="bar" labels={days.map(fmtDay)} fmt={(n) => String(Math.round(n * 10) / 10)} series={[{ name: 'Glasses', color: 'var(--color-s2)', values: days.map((d) => ws.water[d] ?? 0) }]} />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Personal routines" action={<Button kind="text" onClick={() => editRoutine()}>Add</Button>}>
          {ws.routines.length ? <div className="space-y-6">{ws.routines.map((r) => { const done = r.log[T] ?? []; const n = r.steps.filter((s) => done.includes(s.id)).length; return (
            <div key={r.id}><div className="flex items-center gap-2"><p className="flex-1 font-semibold">{r.name}<span className="ml-2 text-sm font-normal text-mute">{r.time && fmtTime(r.time)}</span></p><span className="text-sm text-mute">{n} of {r.steps.length}</span><EditDelete name={r.name} onEdit={() => editRoutine(r)} onDelete={() => removeRecord('routines', r.id, r.name)} /></div><Bar value={pct(n, r.steps.length)} label={r.name} />
              <ul className="mt-1">{r.steps.map((s) => <li key={s.id} className="flex items-center gap-2.5"><Tick on={done.includes(s.id)} label={s.title} onClick={() => store().upsert('routines', { ...r, log: { ...r.log, [T]: done.includes(s.id) ? done.filter((x) => x !== s.id) : [...done, s.id] } })} />{s.title}</li>)}</ul></div>); })}</div> : <p className="text-sm text-mute">Create a short sequence you repeat every day.</p>}
        </Panel>
        <div className="space-y-3">
          <Tabs label="Wellness log" value={log} onChange={setLog} options={[{ value: 'exercise', label: 'Exercise log' }, { value: 'sleep', label: 'Sleep log' }, { value: 'activity', label: 'Daily activities' }]} />
          <Panel flush title="History" action={<Button kind="text" onClick={() => (log === 'exercise' ? editExercise() : log === 'sleep' ? editSleep() : editActivity())}>Add entry</Button>}>
            <ul>{log === 'exercise' ? by(ws.exercises).map((e) => <Row key={e.id} title={e.activity} detail={`${relDay(e.date)}, ${labelOf(INTENSITIES, e.intensity).toLowerCase()}`} value={`${e.minutes} min`} onClick={() => editExercise(e)} />)
              : log === 'sleep' ? by(ws.sleep).map((s) => <Row key={s.id} title={`${fmtTime(s.bedtime)} to ${fmtTime(s.wake)}`} detail={`${relDay(s.date)}, quality ${s.quality} of 5`} value={`${sleepHours(s)} h`} onClick={() => editSleep(s)} />)
              : by(ws.dayActivities).map((a) => <Row key={a.id} title={a.title} detail={`${relDay(a.date)}, energy ${a.energy} of 5`} value={`${a.steps.toLocaleString()} steps`} onClick={() => editActivity(a)} />)}</ul>
            {!(log === 'exercise' ? ws.exercises : log === 'sleep' ? ws.sleep : ws.dayActivities).length && <p className="px-5 py-4 text-sm text-mute">Nothing logged yet.</p>}
          </Panel>
        </div>
      </div>
    </Page>
  );
};
