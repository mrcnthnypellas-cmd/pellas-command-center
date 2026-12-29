import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Trash2 } from 'lucide-react';
import type { CoachAction, CoachMessage, Note, Task } from '@/types';
import { coach, SUGGESTED } from '@/services/coach';
import { today } from '@/lib/dates';
import { cx, firstName, plural, uid } from '@/lib/util';
import { store, useMe, useWs } from '@/state/store';
import { askConfirm, go, toast } from '@/state/ui';
import { Button, Mark, Page, Tag } from '@/components/ui';

export const Coach = () => {
  const ws = useWs(), me = useMe()!;
  const [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [ws.coach.length, busy]);

  const push = (m: Omit<CoachMessage, 'id' | 'at'>) => store().patch((w) => ({ coach: [...w.coach, { ...m, id: uid(), at: new Date().toISOString() }].slice(-60) }));
  const ask = async (q: string) => {
    if (!q.trim() || busy) return;
    const owner = ws.ownerId;
    setText('');
    push({ from: 'user', text: q.trim() });
    setBusy(true);
    const r = await coach.reply(q, store().ws!);
    setBusy(false);
    if (store().ws?.ownerId === owner) push({ from: 'coach', ...r });
  };
  const run = (msg: CoachMessage, a: CoachAction) => {
    const r = a.run;
    if (r.kind === 'open') return go(r.route);
    store().patch((w) => {
      const coachLog = w.coach.map((m) => (m.id === msg.id ? { ...m, actions: m.actions?.map((x) => (x.id === a.id ? { ...x, done: true } : x)) } : m));
      if (r.kind === 'add-tasks') return { coach: coachLog, tasks: [...w.tasks, ...r.tasks.map((t): Task => ({ id: uid(), kind: 'task', notes: 'Suggested by the coach', priority: 'medium', startTime: '', duration: 30, recurrence: 'none', reminder: true, stage: 'todo', goalId: '', projectId: '', businessId: '', assignee: '', createdAt: today(), ...t }))] };
      if (r.kind === 'schedule') return { coach: coachLog, tasks: w.tasks.map((t) => { const s = r.items.find((i) => i.taskId === t.id); return s && t.stage !== 'done' ? { ...t, dueDate: s.dueDate, startTime: s.startTime ?? t.startTime } : t; }) };
      const at = new Date().toISOString();
      return { coach: coachLog, notes: [{ id: uid(), title: r.title, body: r.body, category: r.category, tags: ['coach'], favorite: false, createdAt: at, updatedAt: at } as Note, ...w.notes] };
    });
    toast(r.kind === 'add-tasks' ? `${plural(r.tasks.length, 'task')} added to your planner` : r.kind === 'schedule' ? 'Planner updated' : 'Saved to your vault');
  };
  const empty = !ws.coach.length;
  return (
    <Page title="Life coach" sub="Simulated for this prototype. It follows set rules over your own records, and no AI service is connected."
      actions={!empty && <Button icon={Trash2} onClick={async () => { if (await askConfirm('Clear this conversation?', 'The messages are removed. Tasks and notes you saved stay.', 'Clear')) store().patch(() => ({ coach: [] })); }}>Clear</Button>}>
      <div className="panel mx-auto flex min-h-[calc(100dvh-300px)] max-w-[900px] flex-col">
        <div className="flex-1 space-y-6 p-5 sm:p-7">
          {empty && (
            <div className="py-4"><Mark size={52} /><h2 className="mt-5 font-display text-[28px] leading-tight">What needs a clear head, {firstName(me.name)}?</h2><p className="mt-2 max-w-lg text-soft">Ask about your day, goals, projects or money. Answers come from what you have recorded.</p>
              <div className="mt-6 grid gap-2 sm:grid-cols-2">{SUGGESTED.map((s) => <button key={s} type="button" onClick={() => ask(s)} className="min-h-12 rounded-xl border border-line bg-raised px-4 py-2.5 text-left transition-colors hover:border-gold hover:text-champagne">{s}</button>)}</div></div>
          )}
          <div role="log" aria-live="polite" className="space-y-6">
            {ws.coach.map((m) => m.from === 'user' ? (
              <p key={m.id} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-event px-4 py-2.5 break-words">{m.text}</p>
            ) : (
              <div key={m.id} className="flex gap-3.5"><Mark size={32} /><div className="flex-1 space-y-3.5 pt-0.5">
                <p>{m.text}</p>
                {!!m.points?.length && <ol className="space-y-3">{m.points.map((p, i) => <li key={i} className="flex gap-3"><span className="grid h-6 w-6 flex-none place-items-center rounded-full border border-gold/60 text-[13px] text-champagne">{i + 1}</span><span><b className="font-semibold">{p.title}</b>{p.detail && <span className="block text-soft">{p.detail}</span>}</span></li>)}</ol>}
                {m.closing && <p className="text-soft">{m.closing}</p>}
                {!!m.actions?.length && <div className="flex flex-wrap gap-2">{m.actions.map((a) => a.done ? <Tag key={a.id} tone="good"><Check size={14} />{a.label}</Tag> : <Button key={a.id} onClick={() => run(m, a)}>{a.label}</Button>)}</div>}
              </div></div>
            ))}
            {busy && <div className="flex items-center gap-3.5" aria-label="Coach is replying"><Mark size={32} /><span className="typing flex gap-1.5"><i /><i /><i /></span></div>}
          </div>
          <div ref={end} className="scroll-mb-60" />
        </div>
        <div className="sticky bottom-[calc(68px+env(safe-area-inset-bottom))] rounded-b-[14px] border-t border-line bg-panel p-3 sm:p-4 md:bottom-0">
          {!empty && <div className="scroll-x mb-3 flex gap-2 pb-1">{SUGGESTED.map((s) => <button key={s} type="button" disabled={busy} onClick={() => ask(s)} className="min-h-9 flex-none rounded-full border border-line px-3.5 text-sm text-soft hover:border-gold hover:text-champagne">{s}</button>)}</div>}
          <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex gap-2"><input id="coach-ask" className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about your day, goals or projects" aria-label="Message to coach" autoComplete="off" /><button type="submit" aria-label="Send" disabled={!text.trim() || busy} className={cx('btn btn-gold w-12 p-0!')}><ArrowUp size={20} /></button></form>
        </div>
      </div>
    </Page>
  );
};
