import { useState } from 'react';
import { Pencil } from 'lucide-react';
import type { Horizon, VisionItem } from '@/types';
import { VISION_AREAS } from '@/data/options';
import { addDays, fmtDate, today } from '@/lib/dates';
import { activeGoals } from '@/lib/metrics';
import { cx } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { openForm, toast } from '@/state/ui';
import { AddButton, Button, IconButton, Page, Panel, Select, Tag, Tick, opts } from '@/components/ui';
import { editGoal, editVision } from './editors';

const NAMES: Record<Horizon, string> = { 1: 'One year', 3: 'Three years', 5: 'Five years' };
const HORIZONS: Horizon[] = [1, 3, 5];

export const Vision = () => {
  const ws = useWs(), T = today();
  const [area, setArea] = useState('');
  const items = ws.visionItems.filter((v) => !area || v.area === area).sort((a, b) => a.date.localeCompare(b.date));
  const write = (h: Horizon) => openForm({ title: `${NAMES[h]} from now`, values: { t: ws.visionStatements[h] }, fields: [{ name: 't', label: 'Describe your life and work as if it already happened', type: 'textarea' }], onSubmit: (v) => { store().patch((w) => ({ visionStatements: { ...w.visionStatements, [h]: v.t.trim() } })); toast('Vision saved'); } });
  // Each year gets equal width, so near milestones do not crowd out distant ones.
  const end = addDays(T, 5 * 365), pos = (d: string) => { const days = (new Date(d).getTime() - new Date(T).getTime()) / 864e5, y = Math.max(0, Math.min(5, days / 365)); return y <= 1 ? y * 40 : 40 + ((y - 1) / 4) * 60; };
  const ahead = items.filter((v) => v.date >= T && v.date <= end);
  return (
    <Page title="Future vision" actions={<AddButton onClick={() => editVision()}>Add milestone</AddButton>}>
      <div className="grid gap-px overflow-hidden rounded-[14px] border border-line bg-line lg:grid-cols-3">
        {HORIZONS.map((h, i) => (
          <section key={h} className="flex flex-col p-6" style={{ background: `color-mix(in srgb, var(--color-glow) ${[100, 60, 25][i]}%, var(--color-panel))` }}>
            <div className="flex items-center justify-between"><h2 className="text-champagne">{NAMES[h]}</h2><IconButton icon={Pencil} size={16} label={`Edit ${NAMES[h].toLowerCase()} vision`} onClick={() => write(h)} /></div>
            {ws.visionStatements[h] ? <p className="mt-2 flex-1 font-display text-[21px] leading-snug">{ws.visionStatements[h]}</p> : <button type="button" onClick={() => write(h)} className="mt-2 flex-1 text-left text-mute underline underline-offset-4">Write your {NAMES[h].toLowerCase()} vision</button>}
          </section>
        ))}
      </div>
      <Panel title="The road ahead" action={<Select label="Area" value={area} onChange={setArea} options={[{ value: '', label: 'All areas' }, ...opts(VISION_AREAS)]} />}>
        {ahead.length ? (
          <div className="scroll-x"><div className="relative mx-3 h-[400px] min-w-[960px]">
            <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded bg-gradient-to-r from-champagne via-gold to-chip" />
            {[0, 1, 2, 3, 4, 5].map((y) => <div key={y} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${pos(addDays(T, y * 365))}%` }}><i className="block h-4 w-4 rounded-full border-[3px] border-champagne bg-panel" /><span className={cx('absolute top-5 text-[13px] whitespace-nowrap text-mute', y === 5 ? 'right-0' : y === 0 ? 'left-0' : 'left-1/2 -translate-x-1/2')}>{y ? `Year ${y}` : 'Today'}</span></div>)}
            {ahead.map((v, i) => {
              const p = pos(v.date), up = i % 2 === 0, lane = Math.floor(i / 2) % 2, h = lane ? 126 : 54;
              return (
                <div key={v.id} className="absolute" style={{ left: `${p}%`, top: up ? `calc(50% - ${h}px)` : '50%', height: h }}>
                  <i className={cx('absolute top-0 h-full w-px', v.done ? 'bg-good' : 'bg-gold/50')} />
                  <button type="button" onClick={() => editVision({ rec: v })} title={`${v.title}, ${fmtDate(v.date)}`} className={cx('absolute w-[142px] rounded-lg border bg-raised px-2.5 py-1.5 text-left text-[13px] leading-tight transition-colors hover:border-gold', v.done ? 'border-good/50' : 'border-rule', up ? 'bottom-full' : 'top-full', p > 88 ? '-right-px' : '-left-px')}><span className="line-clamp-2">{v.title}</span><span className="text-mute">{fmtDate(v.date)}</span></button>
                </div>
              );
            })}
          </div></div>
        ) : <p className="text-sm text-mute">Add milestones with dates to draw your road ahead.</p>}
      </Panel>
      <div className="grid items-start gap-5 lg:grid-cols-3">
        {HORIZONS.map((h) => { const xs = items.filter((v) => v.horizon === h); return (
          <Panel key={h} flush title={NAMES[h]} action={<Button kind="text" onClick={() => editVision({ preset: { horizon: h, date: addDays(T, h * 365 - 30) } })}>Add</Button>}>
            {xs.length ? <ul>{xs.map((v) => <Milestone key={v.id} v={v} />)}</ul> : <p className="px-5 py-4 text-sm text-mute">No milestones yet.</p>}
          </Panel>); })}
      </div>
    </Page>
  );
};
const Milestone = ({ v }: { v: VisionItem }) => {
  const ws = useWs(), linked = activeGoals(ws).some((g) => g.title === v.title);
  return (
    <li className="row-hover flex items-start gap-2.5 px-5 py-2.5"><Tick on={v.done} label={v.title} onClick={() => store().upsert('visionItems', { ...v, done: !v.done })} />
      <div className="flex-1 pt-1.5"><button type="button" onClick={() => editVision({ rec: v })} className={cx('block w-full text-left leading-snug hover:text-champagne', v.done && 'text-mute')}>{v.title}</button><p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-mute"><Tag>{v.area}</Tag>{fmtDate(v.date)}{!v.done && !linked && <button type="button" className="min-h-8 text-champagne underline underline-offset-4" onClick={() => editGoal({ preset: { title: v.title, description: v.description, targetDate: v.date, category: ({ Personal: 'Personal', Business: 'Business', Financial: 'Financial', Career: 'Career', Family: 'Family', Lifestyle: 'Lifestyle' } as Record<string, string>)[v.area] } })}>Make it a goal</button>}</p></div></li>
  );
};
