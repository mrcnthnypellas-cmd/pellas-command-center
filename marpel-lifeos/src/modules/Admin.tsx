import { useEffect, useState } from 'react';
import { MoreHorizontal, ShieldCheck, Users as UsersIcon } from 'lucide-react';
import type { AccountStatus, User } from '@/types';
import { MODULES } from '@/types';
import { MODULE_LABEL } from '@/nav';
import { fmtDate, fmtDay, fmtStamp, stampDay, today, addDays, startOfWeek } from '@/lib/dates';
import { cx, plural } from '@/lib/util';
import { emailProblem, loginName, passwordProblem, usernameProblem } from '@/services/auth';
import { CLOUD } from '@/cloud/config';
import { store, useMe, useStore } from '@/state/store';
import { askConfirm, go, openForm, toast } from '@/state/ui';
import { Dialog } from '@/components/Overlays';
import { ChartPanel } from '@/components/charts';
import { AddButton, Avatar, Button, Empty, Figures, IconButton, Page, Panel, SearchBox, Select, Tag } from '@/components/ui';

const STATUS: Record<AccountStatus, ['good' | 'neutral' | 'bad', string]> = { active: ['good', 'Active'], inactive: ['neutral', 'Inactive'], suspended: ['bad', 'Suspended'] };
const STag = ({ s }: { s: AccountStatus }) => <Tag tone={STATUS[s][0]}>{STATUS[s][1]}</Tag>;
const moduleOptions = MODULES.filter((m) => m !== 'dashboard').map((m) => ({ value: m, label: MODULE_LABEL[m] }));
const say = (err: string | null, ok: string) => toast(err ?? ok);

/** The only time the temporary password is shown. If it is lost, a reset makes a new one. */
const handOver = (title: string, login: string, password: string) => openForm({
  title, submit: 'Copy and close', values: { t: `MARPEL LIFEOS\n${location.origin}\n\nUsername: ${loginName(login)}\nTemporary password: ${password}\n\nYou will choose your own password when you sign in.` },
  fields: [{ name: 't', label: 'Send this to them', type: 'textarea', rows: 8, help: 'This is shown only once. After they choose their own password, this one stops working and you no longer know theirs.' }],
  onSubmit: async (v) => { try { await navigator.clipboard.writeText(v.t); toast('Copied. Paste it in your message to them.'); } catch { return 'Your browser did not allow copying. Select the text and copy it.'; } },
});
const resetPassword = async (u: User) => {
  if (!(await askConfirm(`Reset the password of ${u.name}?`, 'You get a new temporary password to send them. Their current password stops working and they are signed out. They will see that you did this.', 'Reset password'))) return;
  const r = await store().resetUserPassword(u.id);
  if (r.password) handOver(`New password for ${u.name}`, u.email, r.password); else toast(r.error!);
};
const newAccount = () => openForm({
  title: 'Create user', submit: 'Create account', values: { name: '', username: '', modules: store().platform.defaultModules },
  fields: [{ name: 'name', label: 'Full name', type: 'text', required: true, half: true }, { name: 'username', label: 'Username', type: 'text', required: true, half: true, placeholder: 'jamee', help: 'They sign in with this. No spaces.' }, { name: 'modules', label: 'Module access', type: 'multi', options: moduleOptions }],
  onSubmit: async (v) => { const e = usernameProblem(v.username); if (e) return e; const r = await store().openAccount(v as never); if (!r.password) return r.error; handOver(`${v.name} can sign in now`, v.username.toLowerCase(), r.password); },
});
const createUser = () => CLOUD ? newAccount() : openForm({
  title: 'New account', submit: 'Create account', values: { name: '', email: '', password: '', role: 'subscriber', status: 'active', modules: store().platform.defaultModules },
  fields: [{ name: 'name', label: 'Full name', type: 'text', required: true, half: true }, { name: 'email', label: 'Email', type: 'email', required: true, half: true }, { name: 'password', label: 'Temporary password', type: 'password', required: true, help: 'At least 8 characters with a number.' }, { name: 'role', label: 'Role', type: 'select', half: true, options: [{ value: 'subscriber', label: 'Subscriber' }, { value: 'admin', label: 'Super Admin' }] }, { name: 'status', label: 'Status', type: 'select', half: true, options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }] }, { name: 'modules', label: 'Module access', type: 'multi', options: moduleOptions, show: (v) => v.role === 'subscriber' }],
  onSubmit: async (v) => { const e = emailProblem(v.email) ?? passwordProblem(v.password) ?? await store().createUser(v as never); if (e) return e; toast('Account created'); },
});
const editUser = (u: User) => openForm({
  title: `Edit ${u.name}`, values: u,
  fields: [{ name: 'name', label: 'Full name', type: 'text', required: true, half: true }, { name: 'role', label: 'Role', type: 'select', half: true, options: [{ value: 'subscriber', label: 'Subscriber' }, { value: 'admin', label: 'Super Admin' }] }, { name: 'phone', label: 'Phone', type: 'text', half: true }, { name: 'location', label: 'Location', type: 'text', half: true }],
  onSubmit: async (v) => { const e = await store().updateUser(u.id, { name: v.name, role: v.role, phone: v.phone, location: v.location }); if (e) return e; toast('Account saved'); },
});
const permissions = (u: User) => openForm({
  title: `Module access for ${u.name}`, submit: 'Save access', values: { modules: u.modules }, fields: [{ name: 'modules', label: 'This subscriber can open', type: 'multi', options: moduleOptions, help: 'Removing a module hides it. The records inside are kept.' }],
  onSubmit: async (v) => { const m = ['dashboard', ...(v.modules as string[]).filter((x) => x !== 'dashboard')] as User['modules']; const e = await store().updateUser(u.id, { modules: m }, `Set access to ${plural(m.length - 1, 'module')}`); if (e) return e; toast('Access saved'); },
});
const setStatus = async (u: User, status: AccountStatus) => {
  if (status !== 'active' && !(await askConfirm(`${status === 'suspended' ? 'Suspend' : 'Deactivate'} ${u.name}?`, 'They cannot sign in until you activate the account again. Their records are kept.', status === 'suspended' ? 'Suspend' : 'Deactivate'))) return;
  say(await store().updateUser(u.id, { status }, { active: 'Activated account', inactive: 'Deactivated account', suspended: 'Suspended account' }[status]), `${u.name} is now ${status}`);
};
const deleteUser = async (u: User) => {
  if (await askConfirm(`Delete ${u.name}?`, 'The account and all of its private records are removed for good. Suspend it instead if you may need it back.', 'Delete account')) { const e = await store().deleteUser(u.id); say(e, 'Account deleted'); return !e; }
  return false;
};

const Log = ({ n, q = '', kind = '' }: { n: number; q?: string; kind?: string }) => {
  const activity = useStore((s) => s.activity).filter((a) => (!kind || a.kind === kind) && `${a.actorName} ${a.message} ${a.targetName ?? ''}`.toLowerCase().includes(q.toLowerCase())).slice(0, n);
  return activity.length ? <ul>{activity.map((a) => <li key={a.id} className="flex flex-wrap items-baseline gap-x-4 border-t border-line px-5 py-3"><span className="flex-1 basis-60"><b className="font-semibold">{a.actorName}</b> <span className="text-soft">{a.message}{a.targetName && `, ${a.targetName}`}</span></span><span className="text-[13px] text-mute">{fmtStamp(a.at)}</span></li>)}</ul> : <p className="px-5 py-5 text-sm text-mute">No activity matches.</p>;
};

export const AdminHome = () => {
  const { users } = useStore(), T = today();
  const count = (s: AccountStatus) => users.filter((u) => u.status === s).length;
  const fresh = users.filter((u) => stampDay(u.createdAt) >= addDays(T, -29)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const recent = users.filter((u) => u.lastActiveAt).sort((a, b) => b.lastActiveAt!.localeCompare(a.lastActiveAt!)).slice(0, 5);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(startOfWeek(T), (i - 11) * 7));
  const waiting = users.filter((u) => u.status === 'inactive' && !u.lastActiveAt);
  return (
    <Page title="Admin overview" sub="Accounts and platform settings. Subscribers’ private records are not shown here." actions={<AddButton onClick={createUser}>Create user</AddButton>}>
      <Figures items={[
        { label: 'Total users', value: users.length, onClick: () => go('users') }, { label: 'Active', value: count('active') }, { label: 'Inactive', value: count('inactive') }, { label: 'Suspended', value: count('suspended') }, { label: 'New in 30 days', value: fresh.length },
      ]} />
      {waiting.length > 0 && <Panel flush title="Waiting for activation"><ul>{waiting.map((u) => <li key={u.id} className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3"><Avatar name={u.name} /><span className="flex-1 basis-44">{u.name}<span className="block text-[13px] break-all text-mute">{loginName(u.email)}, registered {fmtDay(stampDay(u.createdAt))}</span></span><Button onClick={() => setStatus(u, 'active')}>Activate</Button></li>)}</ul></Panel>}
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartPanel title="Registered users" labels={weeks.map(fmtDay)} fmt={(n) => String(Math.round(n * 10) / 10)} series={[{ name: 'Users', color: 'var(--color-s1)', values: weeks.map((w) => users.filter((u) => stampDay(u.createdAt) <= addDays(w, 6)).length) }]} />
        <Panel flush title="Recently active" action={<a href="#users" className="btn btn-text">All users</a>}><ul>{recent.map((u) => <li key={u.id} className="flex items-center gap-3 px-5 py-2"><Avatar name={u.name} size={34} /><span className="flex-1">{u.name}</span><span className="text-[13px] text-mute">{fmtStamp(u.lastActiveAt)}</span></li>)}</ul></Panel>
        <Panel flush title="New registrations"><ul>{fresh.slice(0, 5).map((u) => <li key={u.id} className="flex items-center gap-3 px-5 py-2"><Avatar name={u.name} size={34} /><span className="flex-1">{u.name}<span className="block text-[13px] text-mute">{fmtDate(stampDay(u.createdAt))}</span></span><STag s={u.status} /></li>)}</ul></Panel>
        <Panel flush title="Latest activity" action={<a href="#activity" className="btn btn-text">Full log</a>}><Log n={5} /></Panel>
      </div>
    </Page>
  );
};

const UserSheet = ({ u, onClose }: { u: User; onClose: () => void }) => {
  const me = useMe()!, activity = useStore((s) => s.activity).filter((a) => a.actorId === u.id || (a.targetId ? a.targetId === u.id : a.targetName === u.name)).slice(0, 6);
  const self = u.id === me.id, [counts, setCounts] = useState<Record<string, number> | null>(null);
  useEffect(() => { let on = true; setCounts(null); if (!self) void Promise.resolve(store().usageCounts(u.id)).then((c) => on && setCounts(c)); return () => { on = false; }; }, [u.id, u.shareUsage, self]);
  return (
    <Dialog label={u.name} onClose={onClose}>
      <div className="max-h-[88dvh] space-y-5 overflow-y-auto p-5 pb-[max(24px,env(safe-area-inset-bottom))] sm:p-6">
        <div className="flex items-start gap-4"><Avatar name={u.name} size={56} /><div className="flex-1"><h2 className="font-display text-[24px] leading-tight">{u.name}</h2><p className="text-sm break-all text-soft">{loginName(u.email)}</p><p className="mt-2 flex flex-wrap gap-2"><STag s={u.status} /><Tag tone={u.role === 'admin' ? 'gold' : 'neutral'}>{u.role === 'admin' ? 'Super Admin' : 'Subscriber'}</Tag>{u.mustChange && <Tag>Temporary password</Tag>}</p></div><Button onClick={onClose}>Close</Button></div>
        <dl className="grid grid-cols-2 gap-4 border-y border-line py-4">{[['Registered', fmtDate(stampDay(u.createdAt))], ['Last active', fmtStamp(u.lastActiveAt)], ['Phone', u.phone || 'Not set'], ['Location', u.location || 'Not set']].map(([l, v]) => <div key={l}><dt className="text-sm text-mute">{l}</dt><dd>{v}</dd></div>)}</dl>
        <div><p className="mb-2 text-sm text-mute">Module access</p><p>{u.role === 'admin' ? 'All modules' : u.modules.map((m) => MODULE_LABEL[m]).join(', ')}</p></div>
        {!self && <div className="flex gap-3 rounded-xl border border-line p-4 text-sm"><ShieldCheck size={20} className="flex-none text-gold" />{counts ? <p>Shared by the user: {Object.entries(counts).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(', ')}. The contents stay private.</p> : <p>Private records are closed to administrators. This user has not chosen to share record counts.</p>}</div>}
        {activity.length > 0 && <div><p className="mb-2 text-sm text-mute">Account activity</p><ul className="space-y-2 text-sm">{activity.map((a) => <li key={a.id} className="flex justify-between gap-4"><span>{a.message}</span><span className="text-mute">{fmtStamp(a.at)}</span></li>)}</ul></div>}
        <div className="flex flex-wrap gap-2 border-t border-line pt-5">
          <Button onClick={() => editUser(u)}>Edit details</Button>
          {u.role !== 'admin' && <Button onClick={() => permissions(u)}>Module access</Button>}
          {!self && (u.status === 'active' ? <><Button onClick={() => setStatus(u, 'inactive')}>Deactivate</Button><Button onClick={() => setStatus(u, 'suspended')}>Suspend</Button></> : <><Button kind="gold" onClick={() => setStatus(u, 'active')}>Activate</Button>{u.status === 'inactive' && <Button onClick={() => setStatus(u, 'suspended')}>Suspend</Button>}</>)}
          {CLOUD && !self && <Button onClick={() => resetPassword(u)}>Reset password</Button>}
          {!self && <Button kind="bad" onClick={async () => { if (await deleteUser(u)) onClose(); }}>Delete</Button>}
        </div>
      </div>
    </Dialog>
  );
};

export const AdminUsers = () => {
  const users = useStore((s) => s.users);
  const [q, setQ] = useState(''), [st, setSt] = useState(''), [role, setRole] = useState(''), [open, setOpen] = useState('');
  const list = users.filter((u) => (!st || u.status === st) && (!role || u.role === role) && `${u.name} ${loginName(u.email)} ${u.location}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const cur = users.find((u) => u.id === open);
  return (
    <Page title="Users" sub={`${users.length} accounts`} actions={<AddButton onClick={createUser}>Create user</AddButton>}>
      <div className="flex flex-wrap gap-2"><SearchBox value={q} onChange={setQ} placeholder="Search name, username or location" /><Select label="Status" value={st} onChange={setSt} options={[{ value: '', label: 'Any status' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'suspended', label: 'Suspended' }]} /><Select label="Role" value={role} onChange={setRole} options={[{ value: '', label: 'Any role' }, { value: 'subscriber', label: 'Subscribers' }, { value: 'admin', label: 'Super Admins' }]} /></div>
      <Panel flush className="pt-1">
        {list.length ? <table className="data"><thead><tr><th>User</th><th className="max-md:hidden">Role</th><th>Status</th><th className="max-lg:hidden">Registered</th><th className="max-md:hidden">Last active</th><th /></tr></thead>
          <tbody>{list.map((u) => <tr key={u.id} className="row-hover cursor-pointer" onClick={() => setOpen(u.id)}><td><span className="flex items-center gap-3"><span className="max-sm:hidden"><Avatar name={u.name} /></span><span><b className="font-semibold">{u.name}</b><span className="block text-[13px] break-all text-mute">{loginName(u.email)}</span></span></span></td><td className="max-md:hidden">{u.role === 'admin' ? 'Super Admin' : 'Subscriber'}</td><td><STag s={u.status} /></td><td className="max-lg:hidden">{fmtDate(stampDay(u.createdAt))}</td><td className="max-md:hidden">{fmtStamp(u.lastActiveAt)}</td><td className="w-12 p-0!"><IconButton icon={MoreHorizontal} label={`Manage ${u.name}`} onClick={() => setOpen(u.id)} /></td></tr>)}</tbody></table>
          : <Empty icon={UsersIcon} title="No users match" body="Try another name or status." />}
      </Panel>
      {cur && <UserSheet u={cur} onClose={() => setOpen('')} />}
    </Page>
  );
};

export const AdminActivity = () => {
  const [q, setQ] = useState(''), [kind, setKind] = useState(''), [n, setN] = useState(40);
  return (
    <Page title="Activity log" sub="Account and platform events. What people write in their workspace is never logged.">
      <div className="flex flex-wrap gap-2"><SearchBox value={q} onChange={setQ} placeholder="Search activity" /><Select label="Type" value={kind} onChange={setKind} options={[{ value: '', label: 'All activity' }, { value: 'auth', label: 'Sign-in and passwords' }, { value: 'account', label: 'Accounts' }, { value: 'permission', label: 'Permissions' }, { value: 'settings', label: 'Settings' }]} /></div>
      <Panel flush><Log n={n} q={q} kind={kind} /></Panel>
      {useStore((s) => s.activity).length > n && <Button onClick={() => setN(n + 60)}>Show more</Button>}
    </Page>
  );
};

const Switch = ({ on, label, help, set }: { on: boolean; label: string; help: string; set: (v: boolean) => string | null | Promise<string | null> }) => (
  <button type="button" role="switch" aria-checked={on} onClick={async () => say(await set(!on), 'Setting saved')} className="flex w-full items-center gap-4 py-3 text-left"><span className="flex-1">{label}<span className="block text-sm text-mute">{help}</span></span><span className={cx('h-7 w-12 flex-none rounded-full border p-[3px] transition-colors', on ? 'border-gold bg-gold' : 'border-edge')}><i className={cx('block h-5 w-5 rounded-full transition-transform', on ? 'translate-x-5 bg-ongold' : 'bg-edge')} /></span></button>
);

export const AdminPlatform = () => {
  const p = useStore((s) => s.platform);
  const [msg, setMsg] = useState(p.announcement);
  return (
    <Page title="Platform settings">
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Registration"><Switch on={p.allowRegistration} label="Allow new registrations" help={CLOUD ? 'When off, only administrators create accounts.' : 'Shows the sign-up form to visitors.'} set={(v) => store().setPlatform({ allowRegistration: v })} /><Switch on={p.requireApproval} label="Require approval" help="New accounts stay inactive until you activate them." set={(v) => store().setPlatform({ requireApproval: v })} /></Panel>
        <Panel title="Announcement"><label htmlFor="ann" className="mb-1.5 block text-sm text-soft">Shown at the top of every signed-in page</label><textarea id="ann" className="field" value={msg} onChange={(e) => setMsg(e.target.value)} /><div className="mt-3 flex gap-2"><Button kind="gold" disabled={msg.trim() === p.announcement} onClick={async () => say(await store().setPlatform({ announcement: msg.trim() }), msg.trim() ? 'Announcement published' : 'Announcement removed')}>{msg.trim() || !p.announcement ? 'Publish' : 'Remove'}</Button></div></Panel>
        <Panel title="Modules for new subscribers"><div className="grid sm:grid-cols-2">{moduleOptions.map((o) => <label key={o.value} className="flex min-h-10 cursor-pointer items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={p.defaultModules.includes(o.value)} onChange={async (e) => { const err = await store().setPlatform({ defaultModules: e.target.checked ? [...p.defaultModules, o.value] : p.defaultModules.filter((x) => x !== o.value) }); if (err) toast(err); }} />{o.label}</label>)}</div></Panel>
        {!CLOUD && <Panel title="Reset the demo"><p className="mb-4 text-soft">Returns all accounts, records and settings in this browser to their original state, and signs you out.</p><Button kind="bad" onClick={async () => { if (await askConfirm('Reset the whole demo?', 'Every account and record created in this browser is removed. This cannot be undone.', 'Reset demo')) { store().resetDemo(); go('sign-in'); } }}>Reset demo</Button></Panel>}
      </div>
    </Page>
  );
};
