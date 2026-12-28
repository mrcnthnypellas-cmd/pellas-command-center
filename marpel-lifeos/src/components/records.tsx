import { Repeat } from 'lucide-react';
import type { Task } from '@/types';
import { fmtTime, relDay, relMid } from '@/lib/dates';
import { isOverdue } from '@/lib/tasks';
import { cx } from '@/lib/util';
import { useWs } from '@/state/store';
import { editTask, toggleTask } from '@/modules/editors';
import { Tag, Tick } from './ui';

export const TaskRow = ({ t, showDate = true, dense }: { t: Task; showDate?: boolean; dense?: boolean }) => {
  const ws = useWs();
  const done = t.stage === 'done', late = isOverdue(t);
  const where = ws.projects.find((p) => p.id === t.projectId)?.name ?? ws.businesses.find((b) => b.id === t.businessId)?.name ?? ws.goals.find((g) => g.id === t.goalId)?.title;
  const meta = [showDate && (done && t.completedAt ? `Done ${relMid(t.completedAt)}` : relDay(t.dueDate)), t.startTime && fmtTime(t.startTime), !dense && where, t.assignee].filter(Boolean).join(' · ');
  return (
    <li className="row-hover flex items-center gap-2.5 px-5 py-0.5">
      <Tick on={done} label={`${done ? 'Reopen' : 'Complete'} ${t.title}`} onClick={() => toggleTask(t)} />
      <button type="button" onClick={() => editTask({ rec: t })} className="flex-1 py-2 text-left">
        <span className={cx('block leading-snug', done && 'text-mute line-through decoration-edge')}>{t.title}</span>
        {(meta || t.recurrence !== 'none') && <span className={cx('mt-0.5 flex items-center gap-1.5 text-[13px]', late ? 'text-bad' : 'text-mute')}><span className="truncate">{meta}</span>{t.recurrence !== 'none' && <Repeat size={13} className="flex-none" aria-label="Repeats" />}</span>}
      </button>
      {!done && (t.priority === 'critical' || t.priority === 'high') && <Tag tone={t.priority === 'critical' ? 'bad' : 'warn'}>{t.priority === 'critical' ? 'Critical' : 'High'}</Tag>}
      {t.kind === 'event' && !done && <Tag>Event</Tag>}
    </li>
  );
};
export const TaskList = ({ tasks, empty, ...p }: { tasks: Task[]; empty: string; showDate?: boolean; dense?: boolean }) =>
  tasks.length ? <ul>{tasks.map((t) => <TaskRow key={t.id} t={t} {...p} />)}</ul> : <p className="px-5 py-5 text-sm text-mute">{empty}</p>;
