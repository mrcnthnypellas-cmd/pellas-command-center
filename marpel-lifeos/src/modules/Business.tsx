import { Briefcase, FileText, Pencil, Trash2 } from 'lucide-react';
import type { Business, BusinessDoc, MonthResult } from '@/types';
import { DOC_KINDS } from '@/data/options';
import { fmtDate, fmtDay, fmtMonth, fmtMonthShort, monthKey, relMid, shiftMonth, today } from '@/lib/dates';
import { projectProgress, projectSpend } from '@/lib/metrics';
import { byTime, isOpen, isOverdue } from '@/lib/tasks';
import { money, moneyShort, plural, sum } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { go } from '@/state/ui';
import { ChartPanel } from '@/components/charts';
import { TaskList } from '@/components/records';
import { AddButton, Bar, Button, EditDelete, Empty, Figures, IconButton, Page, Panel, Tag, Tick, opts } from '@/components/ui';
import { BUSINESS_STATUSES, editBusiness, editEntry, editProject, editTask, removeRecord } from './editors';

const statusTone = { operating: 'good', planning: 'gold', paused: 'neutral' } as const;
const BStatus = ({ b }: { b: Business }) => <Tag tone={statusTone[b.status]}>{BUSINESS_STATUSES.find((s) => s.value === b.status)!.label}</Tag>;
const months = Array.from({ length: 6 }, (_, i) => shiftMonth(monthKey(today()), i - 6));
const resultFor = (b: Business, m: string) => b.results.find((r) => r.month === m);

export const BusinessHome = () => {
  const ws = useWs(), cur = ws.currency;
  const active = ws.projects.filter((p) => p.businessId && p.status === 'active');
  const team = ws.tasks.filter((t) => t.kind === 'task' && isOpen(t) && (t.businessId || t.projectId)).sort(byTime);
  const last = months[5];
  const rev = sum(ws.businesses, (b) => resultFor(b, last)?.revenue ?? 0), profit = rev - sum(ws.businesses, (b) => resultFor(b, last)?.costs ?? 0);
  const charted = ws.businesses.filter((b) => b.results.length).slice(0, 3);
  return (
    <Page title="Business command center" actions={<AddButton onClick={() => editBusiness()}>Add business</AddButton>}>
      <Figures items={[
        { label: 'Businesses', value: ws.businesses.length, note: `${ws.businesses.filter((b) => b.status === 'operating').length} operating` },
        { label: `Revenue, ${fmtMonthShort(last)}`, value: moneyShort(rev, cur) },
        { label: `Profit, ${fmtMonthShort(last)}`, value: moneyShort(profit, cur), note: rev ? `${Math.round((profit / rev) * 100)}% margin` : undefined, tone: profit >= 0 ? 'good' : 'bad' },
        { label: 'Active projects', value: active.length, onClick: () => go('projects') },
        { label: 'Open team tasks', value: team.length, note: `${team.filter((t) => isOverdue(t)).length} overdue`, tone: team.some((t) => isOverdue(t)) ? 'bad' : 'good' },
      ]} />
      {ws.businesses.length ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {ws.businesses.map((b) => {
            const ps = ws.projects.filter((p) => p.businessId === b.id), r = resultFor(b, last), next = b.goals.find((g) => !g.done);
            return (
              <article key={b.id} className="panel flex flex-col p-5">
                <div className="flex items-start justify-between gap-3"><div><h2 className="font-display text-[23px] leading-tight">{b.name}</h2><p className="mt-1 text-sm text-mute">{b.industry || 'No industry set'}</p></div><BStatus b={b} /></div>
                <p className="mt-3 flex-1 text-soft">{b.description}</p>
                <dl className="my-4 grid grid-cols-3 gap-3 border-y border-line py-3 text-sm">
                  <div><dt className="text-mute">Revenue</dt><dd className="mt-0.5 text-[17px]">{r ? moneyShort(r.revenue, cur) : 'None yet'}</dd></div>
                  <div><dt className="text-mute">Projects</dt><dd className="mt-0.5 text-[17px]">{ps.filter((p) => p.status !== 'completed').length} open</dd></div>
                  <div><dt className="text-mute">Next goal</dt><dd className="mt-0.5 leading-snug">{next?.title ?? 'None set'}</dd></div>
                </dl>
                <div className="flex items-center"><a href={'#business-profile--' + b.id} className="btn btn-line">Open profile</a><span className="flex-1" /><EditDelete name={b.name} onEdit={() => editBusiness({ rec: b })} onDelete={() => removeRecord('businesses', b.id, b.name, 'Its projects and tasks stay, without a business.')} /></div>
              </article>
            );
          })}
        </div>
      ) : <Panel><Empty icon={Briefcase} title="Add your first business" body="Keep its projects, team, documents and results in one place." action={<AddButton onClick={() => editBusiness()}>Add business</AddButton>} /></Panel>}
      {charted.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-2">
          <ChartPanel title="Revenue by business" labels={months.map(fmtMonthShort)} fmt={(n) => moneyShort(n, cur)} series={charted.map((b, i) => ({ name: b.name, color: `var(--color-s${i + 1})`, values: months.map((m) => resultFor(b, m)?.revenue ?? 0) }))} />
          <Panel flush title="Team tasks" action={<Button kind="text" onClick={() => editTask({ preset: { businessId: ws.businesses[0].id } })}>Add task</Button>}><TaskList tasks={team.slice(0, 7)} empty="No open team tasks." /></Panel>
        </div>
      )}
    </Page>
  );
};

export const BusinessProfile = ({ id }: { id: string }) => {
  const ws = useWs(), b = ws.businesses.find((x) => x.id === id), cur = ws.currency;
  if (!b) return <Page title="Business not found" back={{ label: 'Command center', to: 'business' }}><Panel><Empty icon={Briefcase} title="This business was deleted" body="It is no longer in your records." /></Panel></Page>;
  const save = (d: Partial<Business>) => store().upsert('businesses', { ...b, ...d });
  const ps = ws.projects.filter((p) => p.businessId === b.id), pids = ps.map((p) => p.id);
  const tasks = ws.tasks.filter((t) => (t.businessId === b.id || pids.includes(t.projectId)) && isOpen(t)).sort(byTime);
  const results = [...b.results].sort((x, y) => x.month.localeCompare(y.month)).slice(-8);
  const doc = (d?: BusinessDoc) => editEntry<BusinessDoc>({ title: d ? 'Edit document' : 'Add document', list: b.documents, save: (documents) => save({ documents }), values: d ?? { name: '', kind: 'Contract', link: '', date: today() }, fields: [{ name: 'name', label: 'Document name', type: 'text', required: true }, { name: 'kind', label: 'Type', type: 'select', options: opts(DOC_KINDS), half: true }, { name: 'date', label: 'Date', type: 'date', half: true }, { name: 'link', label: 'Where it is kept', type: 'text', placeholder: 'Link or location', help: 'LifeOS records the location for now. File upload arrives with cloud storage.' }] });
  const person = (m?: Business['team'][number]) => editEntry<Business['team'][number]>({ title: m ? 'Edit team member' : 'Add team member', list: b.team, save: (team) => save({ team }), values: m ?? { name: '', role: '' }, fields: [{ name: 'name', label: 'Name', type: 'text', required: true, half: true }, { name: 'role', label: 'Role', type: 'text', half: true }] });
  const result = (r?: MonthResult) => editEntry<MonthResult>({ title: r ? 'Edit month' : 'Add monthly result', list: b.results, save: (x) => { const [head] = r ? [r] : x; save({ results: r ? x : x.filter((y) => y.id === head.id || y.month !== head.month) }); }, values: r ?? { month: monthKey(today()), revenue: 0, costs: 0 }, fields: [{ name: 'month', label: 'Month', type: 'month', required: true }, { name: 'revenue', label: 'Revenue', type: 'number', half: true }, { name: 'costs', label: 'Costs', type: 'number', half: true }] });
  return (
    <Page title={b.name} back={{ label: 'Command center', to: 'business' }} sub={<><span className="mt-3 flex flex-wrap items-center gap-2"><BStatus b={b} />{b.industry && <Tag>{b.industry}</Tag>}</span>{b.description && <p className="mt-3">{b.description}</p>}</>}
      actions={<><Button icon={Trash2} onClick={async () => { if (await removeRecord('businesses', b.id, b.name, 'Its projects and tasks stay, without a business.')) go('business'); }}>Delete</Button><Button icon={Pencil} onClick={() => editBusiness({ rec: b })}>Edit</Button><AddButton onClick={() => editProject({ preset: { businessId: b.id, status: 'active' } })}>Add project</AddButton></>}>
      <div className="grid gap-5 lg:grid-cols-2">
        {results.length ? <ChartPanel title="Performance" kind="bar" labels={results.map((r) => fmtMonthShort(r.month))} fmt={(n) => moneyShort(n, cur)} action={<Button kind="text" onClick={() => result()}>Add month</Button>} series={[{ name: 'Revenue', color: 'var(--color-s1)', values: results.map((r) => r.revenue) }, { name: 'Costs', color: 'var(--color-s2)', values: results.map((r) => r.costs) }]} />
          : <Panel title="Performance"><Empty icon={FileText} title="No monthly results yet" body="Add revenue and costs to see the trend." action={<Button onClick={() => result()}>Add month</Button>} /></Panel>}
        <Panel flush title="Projects">
          {ps.length ? <ul>{ps.map((p) => { const v = projectProgress(ws, p); return <li key={p.id}><a href={'#project--' + p.id} className="row-hover block px-5 py-3"><span className="mb-2 flex justify-between gap-3"><span>{p.name}<span className="block text-[13px] text-mute">{p.status === 'completed' ? 'Finished' : `Due ${relMid(p.deadline)}`} · {money(projectSpend(p), cur)} of {money(p.budget, cur)}</span></span><span className="flex-none text-sm">{v}%</span></span><Bar value={v} label={p.name} /></a></li>; })}</ul> : <p className="px-5 py-4 text-sm text-mute">No projects yet.</p>}
        </Panel>
        <Panel title="Business goals" action={<Button kind="text" onClick={() => editBusiness({ rec: b })}>Edit</Button>}>
          {b.goals.length ? <ul>{b.goals.map((g) => <li key={g.id} className="flex items-center gap-2.5"><Tick on={g.done} label={g.title} onClick={() => save({ goals: b.goals.map((x) => (x.id === g.id ? { ...x, done: !x.done } : x)) })} /><span className={g.done ? 'flex-1 text-mute' : 'flex-1'}>{g.title}</span>{g.date && <span className="text-[13px] text-mute">{fmtDay(g.date)}</span>}</li>)}</ul> : <p className="text-sm text-mute">No goals set.</p>}
        </Panel>
        <Panel flush title="Team tasks" action={<Button kind="text" onClick={() => editTask({ preset: { businessId: b.id } })}>Add task</Button>}><TaskList tasks={tasks.slice(0, 8)} empty="No open tasks." />{tasks.length > 8 && <p className="px-5 py-2 text-sm text-mute">{plural(tasks.length - 8, 'more task')} in the planner</p>}</Panel>
        <Panel flush title="Important documents" action={<Button kind="text" onClick={() => doc()}>Add</Button>}>
          {b.documents.length ? <ul>{b.documents.map((d) => <li key={d.id} className="row-hover flex items-center gap-3 px-5 py-2"><FileText size={18} className="flex-none text-gold" /><span className="flex-1">{d.name}<span className="block text-[13px] break-words text-mute">{[d.kind, d.date && fmtDate(d.date), d.link].filter(Boolean).join(' · ')}</span></span><IconButton icon={Pencil} size={16} label={`Edit ${d.name}`} onClick={() => doc(d)} /></li>)}</ul> : <p className="px-5 py-4 text-sm text-mute">List contracts, permits and where they are kept.</p>}
        </Panel>
        <Panel flush title="Team" action={<Button kind="text" onClick={() => person()}>Add</Button>}>
          {b.team.length ? <ul>{b.team.map((m) => <li key={m.id} className="row-hover flex items-center gap-3 px-5 py-2"><span className="flex-1">{m.name}<span className="block text-[13px] text-mute">{m.role}</span></span><span className="text-sm text-mute">{plural(tasks.filter((t) => t.assignee === m.name).length, 'open task')}</span><IconButton icon={Pencil} size={16} label={`Edit ${m.name}`} onClick={() => person(m)} /></li>)}</ul> : <p className="px-5 py-4 text-sm text-mute">Add the people you assign work to.</p>}
        </Panel>
        <Panel title="Business notes" action={<Button kind="text" onClick={() => editBusiness({ rec: b })}>Edit</Button>}><p className="whitespace-pre-wrap text-soft">{b.notes || 'No notes yet.'}</p>{b.contact && <p className="mt-3 text-sm text-mute">Contact: {b.contact}</p>}</Panel>
        {b.results.length > 0 && <Panel flush title="Monthly results"><div className="scroll-x"><table className="data"><thead><tr><th>Month</th><th>Revenue</th><th>Costs</th><th>Profit</th><th /></tr></thead><tbody>{[...results].reverse().map((r) => <tr key={r.id}><td>{fmtMonth(r.month)}</td><td>{money(r.revenue, cur)}</td><td>{money(r.costs, cur)}</td><td className={r.revenue >= r.costs ? 'text-good' : 'text-bad'}>{money(r.revenue - r.costs, cur)}</td><td className="w-10 p-0!"><IconButton icon={Pencil} size={16} label={`Edit ${fmtMonth(r.month)}`} onClick={() => result(r)} /></td></tr>)}</tbody></table></div></Panel>}
      </div>
    </Page>
  );
};
