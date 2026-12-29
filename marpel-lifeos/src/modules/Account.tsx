import { useState } from 'react';
import { AlarmClock, Bell, CalendarDays, Check, CheckCircle2, Lock, Target, TriangleAlert, Wallet, Workflow, X } from 'lucide-react';
import { canSpeak, greet, setVoice, voiceOn } from '@/lib/voice';
import { CURRENCIES, cx, plural } from '@/lib/util';
import { fmtDate, fmtStamp, stampDay } from '@/lib/dates';
import { buildNotices, type NoticeKind } from '@/lib/notifications';
import { FUTURE_PLANS } from '@/future/subscription';
import { THEMES } from '@/data/themes';
import { MODULE_LABEL } from '@/nav';
import { MODULES } from '@/types';
import { loginName, passwordProblem } from '@/services/auth';
import { CLOUD } from '@/cloud/config';
import { hasModule, store, useMe, useWs } from '@/state/store';
import { askConfirm, go, openForm, toast } from '@/state/ui';
import { signOut } from '@/components/Shell';
import { Avatar, Button, Empty, IconButton, Page, Panel, Select, Tabs, Tag } from '@/components/ui';

const ICON: Record<NoticeKind, [typeof Bell, string]> = { overdue: [TriangleAlert, 'Overdue tasks'], deadline: [AlarmClock, 'Upcoming deadlines'], goal: [Target, 'Goal reminders'], habit: [CheckCircle2, 'Habit reminders'], project: [Workflow, 'Project updates'], event: [CalendarDays, 'Important events'], finance: [Wallet, 'Payments'] };

export const Notifications = () => {
  const ws = useWs();
  const [show, setShow] = useState<'all' | 'unread'>('all'), [kind, setKind] = useState('');
  const all = buildNotices(ws), isRead = (id: string) => ws.readNotifications.includes(id);
  const list = all.filter((n) => (show === 'all' || !isRead(n.id)) && (!kind || n.kind === kind)), unread = all.filter((n) => !isRead(n.id));
  const mark = (ids: string[], on: boolean) => store().patch((w) => ({ readNotifications: on ? [...new Set([...w.readNotifications, ...ids])].slice(-500) : w.readNotifications.filter((x) => !ids.includes(x)) }));
  return (
    <Page title="Notifications" sub={`${unread.length} unread`} actions={<><Button disabled={!unread.length} onClick={() => mark(unread.map((n) => n.id), true)}>Mark all as read</Button>{ws.dismissedNotifications.length > 0 && <Button onClick={() => store().patch(() => ({ dismissedNotifications: [] }))}>Restore dismissed</Button>}</>}>
      <div className="flex flex-wrap gap-2"><Tabs label="Filter" value={show} onChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }]} /><Select label="Type" value={kind} onChange={setKind} options={[{ value: '', label: 'All types' }, ...Object.entries(ICON).map(([value, [, label]]) => ({ value, label }))]} /></div>
      <Panel flush className="pt-2">
        {list.length ? <ul>{list.map((n) => { const [I, label] = ICON[n.kind], read = isRead(n.id); return (
          <li key={n.id} className="row-hover flex items-center gap-2 border-line pr-2 not-first:border-t sm:pr-3">
            <button type="button" onClick={() => { mark([n.id], true); go(n.route); }} className="flex flex-1 items-center gap-4 py-3.5 pl-5 text-left"><I size={20} strokeWidth={1.6} className={cx('flex-none', n.weight === 0 ? 'text-bad' : read ? 'text-mute' : 'text-gold')} /><span className={cx('flex-1 leading-snug', read ? 'text-soft' : 'font-semibold')}>{n.title}<span className="block text-[13px] font-normal text-mute">{label}. {n.detail}</span></span></button>
            <button type="button" onClick={() => mark([n.id], !read)} className="btn btn-text max-sm:hidden">{read ? 'Mark unread' : 'Mark read'}</button>
            <IconButton icon={X} size={16} label={`Dismiss ${n.title}`} onClick={() => store().patch((w) => ({ dismissedNotifications: [...w.dismissedNotifications, n.id].slice(-500) }))} />
          </li>); })}</ul> : <Empty icon={Bell} title="All caught up" body="Deadlines, overdue tasks and reminders show here." />}
      </Panel>
      <p className="text-[13px] text-mute">Notifications are created from your records while the app is open. LifeOS does not send email or push messages yet.</p>
    </Page>
  );
};

export const Profile = () => {
  const me = useMe()!;
  const edit = () => openForm({ title: 'Edit profile', values: me, fields: [{ name: 'name', label: 'Full name', type: 'text', required: true }, { name: 'headline', label: 'Headline', type: 'text', placeholder: 'Founder and owner' }, { name: 'phone', label: 'Phone', type: 'text', half: true }, { name: 'location', label: 'Location', type: 'text', half: true }, { name: 'bio', label: 'About you', type: 'textarea' }], onSubmit: async (v) => { const e = await store().updateProfile({ name: v.name, headline: v.headline, phone: v.phone, location: v.location, bio: v.bio }); if (e) return e; toast('Profile saved'); } });
  const password = () => openForm({ title: 'Change password', submit: 'Change password', values: { cur: '', next: '', again: '' }, fields: [{ name: 'cur', label: 'Current password', type: 'password', required: true }, { name: 'next', label: 'New password', type: 'password', required: true, help: 'At least 8 characters with a number.' }, { name: 'again', label: 'Repeat new password', type: 'password', required: true }], onSubmit: async (v) => { const e = passwordProblem(v.next) ?? (v.next !== v.again ? 'The new passwords do not match.' : await store().changePassword(v.cur, v.next)); if (e) return e; toast('Password changed'); } });
  const erase = () => openForm({ title: 'Delete your account', submit: 'Delete my account', values: { pw: '' }, fields: [{ name: 'pw', label: 'Your password', type: 'password', required: true, help: 'Your account and every record in it are removed for good. Download a backup in Preferences first if you want a copy.' }], onSubmit: (v) => store().deleteAccount(v.pw) });
  return (
    <Page title="Profile" actions={<><Button onClick={signOut}>Sign out</Button><Button kind="gold" onClick={edit}>Edit profile</Button></>}>
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Panel><div className="flex items-center gap-5"><Avatar name={me.name} size={84} /><div><h2 className="font-display text-[26px] leading-tight">{me.name}</h2><p className="text-soft">{me.headline || 'Add a headline'}</p></div></div>
          {me.bio && <p className="mt-5 text-soft">{me.bio}</p>}
          <dl className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">{[[me.email === loginName(me.email) ? 'Email' : 'Username', loginName(me.email)], ['Phone', me.phone || 'Not set'], ['Location', me.location || 'Not set'], ['Member since', fmtDate(stampDay(me.createdAt))]].map(([l, v]) => <div key={l}><dt className="text-sm text-mute">{l}</dt><dd className="break-words">{v}</dd></div>)}</dl></Panel>
        <div className="space-y-5">
          <Panel title="Account status"><div className="flex flex-wrap gap-2"><Tag tone="good">Active</Tag><Tag tone="gold">{me.role === 'admin' ? 'Super Admin' : 'Subscriber'}</Tag><Tag>{CLOUD ? 'Test access, no billing' : 'Prototype access, no billing'}</Tag></div><p className="mt-4 text-sm text-mute">Last sign-in {fmtStamp(me.lastActiveAt)}</p><p className="mt-4 text-sm text-soft">Your modules: {MODULES.filter((m) => hasModule(me, m)).map((m) => MODULE_LABEL[m]).join(', ')}.</p></Panel>
          <Panel title="Security"><Button onClick={password}>Change password</Button><p className="mt-3 text-sm text-mute">{CLOUD ? 'Changing it signs you out on every other device.' : 'Sign-in here is simulated. Real accounts will use server-side security.'}</p>{me.passwordResetAt && <p className="mt-3 text-sm text-soft">An administrator last reset your password on {fmtStamp(me.passwordResetAt)}.</p>}</Panel>
          {me.role !== 'admin' && <Panel title="Privacy"><label className="flex cursor-pointer items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 flex-none" checked={me.shareUsage} onChange={async (e) => { const on = e.target.checked, err = await store().updateProfile({ shareUsage: on }); toast(err ?? (on ? 'Counts are now shared' : 'Counts are private again')); }} /><span>Share record counts with administrators<span className="mt-1 block text-sm text-mute">They would see how many goals or tasks you have, never what is in them. Turn it off at any time.</span></span></label></Panel>}
          {CLOUD && <Panel title="Delete account"><p className="mb-4 text-soft">Removes your account and all of your records from LifeOS.</p><Button kind="bad" onClick={erase}>Delete my account</Button></Panel>}
        </div>
      </div>
    </Page>
  );
};

export const Preferences = () => {
  const ws = useWs(), me = useMe()!;
  const [voice, setOn] = useState(voiceOn);
  const embedded = window.self !== window.top;
  const json = () => JSON.stringify(ws, null, 1);
  const copy = async () => { try { await navigator.clipboard.writeText(json()); toast('Backup copied'); } catch { openForm({ title: 'Copy your backup', submit: 'Done', values: { t: json() }, fields: [{ name: 't', label: 'Select all of this text and copy it', type: 'textarea' }], onSubmit: () => {} }); } };
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json()], { type: 'application/json' })); a.download = 'lifeos-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const restore = () => openForm({ title: 'Restore from backup', submit: 'Replace my records', values: { t: '' }, fields: [{ name: 't', label: 'Paste your backup text', type: 'textarea', required: true, help: 'This replaces everything in your current workspace.' }], onSubmit: (v) => { const e = store().importWorkspace(v.t); if (e) return e; toast('Backup restored'); } });
  return (
    <Page title="Preferences">
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Theme" className="lg:col-span-2">
          <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {THEMES.map((t) => {
              const on = t.value === ws.theme;
              return (
                <button key={t.value} type="button" role="radio" aria-checked={on} onClick={() => store().patch(() => ({ theme: t.value }))}
                  className={cx('flex flex-col overflow-hidden rounded-xl border text-left transition-colors', on ? 'border-gold ring-1 ring-gold' : 'border-rule hover:border-gold')}>
                  <span aria-hidden="true" className="flex h-14 w-full flex-none">{t.swatch.map((c) => <i key={c} className="flex-1" style={{ background: c }} />)}</span>
                  <span className="flex w-full items-center gap-2 px-3 py-2.5"><span className="flex-1"><span className="block font-semibold">{t.label}</span><span className="block text-sm text-mute">{t.note}</span></span>{on && <Check size={18} className="flex-none text-gold" />}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-mute">Only your account changes. Your records stay the same.</p>
        </Panel>
        <Panel title="Regional"><label htmlFor="cur" className="mb-1.5 block text-sm text-soft">Currency shown</label><select id="cur" className="field" value={ws.currency} onChange={(e) => store().patch(() => ({ currency: e.target.value }))}>{CURRENCIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select><p className="mt-2 text-sm text-mute">Changes the symbol only. Amounts are not converted.</p></Panel>
        {canSpeak && <Panel title="Voice greeting"><label className="flex cursor-pointer items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 flex-none" checked={voice} onChange={(e) => { setVoice(e.target.checked); setOn(e.target.checked); }} /><span>Say “Good morning” or “Good evening” with your name when you sign in<span className="mt-1 block text-sm text-mute">Uses this device’s own voice and volume. No sound? Check that the phone is not on silent. This choice is for this device only.</span></span></label><Button className="mt-4" disabled={!voice} onClick={() => greet(me.name)}>Hear it</Button></Panel>}
        <Panel title="Backup"><p className="mb-4 text-soft">{CLOUD ? 'Your records are saved in your account and open on every device you sign in to. You can also keep your own copy.' : 'Your records live in this browser only. Keep a copy, or move them to another device.'}</p><div className="flex flex-wrap gap-2"><Button onClick={copy}>Copy backup</Button>{!embedded && <Button onClick={download}>Download backup</Button>}<Button onClick={restore}>Restore</Button></div></Panel>
        <Panel title="Sample records"><p className="mb-4 text-soft">Replace your workspace with a fresh sample, or clear it to start with your own records.</p><div className="flex flex-wrap gap-2"><Button onClick={async () => { if (await askConfirm('Load sample records?', 'Everything in your current workspace is replaced. Copy a backup first if you need it.', 'Replace with sample')) { store().loadSample(); toast('Sample records loaded'); } }}>Load sample records</Button><Button kind="bad" onClick={async () => { if (await askConfirm('Clear your whole workspace?', 'Goals, tasks, finances, notes and everything else are removed. This cannot be undone.', 'Clear everything')) { store().clearWorkspace(); toast('Workspace cleared'); } }}>Clear workspace</Button></div></Panel>
        <Panel title="Use it like an app"><p className="text-soft">Once LifeOS has its own web address, open it in Safari, tap Share, then Add to Home Screen. In Chrome, use the menu and choose Install or Add to Home screen.</p></Panel>
      </div>
    </Page>
  );
};

export const Subscription = () => (
  <Page title="Subscription" sub="Not active yet. Nothing here charges you, and no payment details are collected.">
    <Panel><div className="flex items-start gap-4"><Lock className="mt-1 flex-none text-gold" /><div><h2 className="text-[17px] font-semibold">Billing is switched off</h2><p className="mt-1 max-w-2xl text-soft">{CLOUD ? 'Every account has full access during testing. These features are planned for launch.' : 'Every demo and registered account has full prototype access. These features are planned for the production version, after you approve the prototype.'}</p></div></div>
      <ul className="mt-6 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">{FUTURE_PLANS.map((f) => <li key={f.title} className="bg-panel p-5"><p className="font-semibold">{f.title}</p><p className="mt-1 text-sm text-mute">{f.detail}</p></li>)}</ul></Panel>
    <p className="text-sm text-mute">{plural(FUTURE_PLANS.length, 'feature')} planned. Prices have not been set.</p>
  </Page>
);
