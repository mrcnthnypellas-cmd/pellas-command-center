import { DEFAULT_THEME } from '@/data/themes';
import { create } from 'zustand';
import type { ActivityEntry, Collection, ModuleId, PlatformSettings, RecordOf, User, Workspace } from '@/types';
import { MODULES } from '@/types';
import { seedUsers, seedActivity } from '@/data/seedUsers';
import { buildSample, emptyWorkspace } from '@/data/seed';
import { checkLogin, obscure } from '@/services/auth';
import { readBackup } from '@/services/backup';
import { requireAdmin, requireOwner } from '@/services/access';
import { STORAGE_PREFIX, isDurable, storage, tabStorage } from '@/services/storage';
import { uid } from '@/lib/util';
import { CLOUD } from '@/cloud/config';

const vaultKey = (id: string) => `workspace.${id}`;
const now = () => new Date().toISOString();

const defaults: PlatformSettings = {
  allowRegistration: true, requireApproval: false, announcement: '', defaultModules: [...MODULES],
};

/** The prototype answers at once; the cloud build answers after the server does. */
type Answer<T> = T | Promise<T>;
export const UNVERIFIED = 'Confirm your email first.';

interface State {
  users: User[];
  activity: ActivityEntry[];
  platform: PlatformSettings;
  sessionId: string | null;
  ws: Workspace | null;
  saveFailed: boolean;
  /** Records the server refused because of their size. Cloud builds only. */
  tooLarge: number;
  /** Signed in with a temporary password. Nothing opens until the person chooses their own. */
  choosing: boolean;
  boot: 'ready' | 'loading' | 'offline';
  /** Opened from the link in a password reset email. */
  recovering: boolean;
  retry(): void;

  login(email: string, password: string, keep: boolean): Answer<string | null>;
  /** Answers "unsaved" and stays signed in when changes have not reached the server, unless forced. */
  logout(force?: boolean): Answer<string | null>;
  register(d: { name: string; email: string; password: string; sample: boolean }): Answer<{ error?: string; pending?: boolean; verify?: boolean }>;
  verifyEmail(d: { email: string; code: string; sample: boolean; name?: string; password: string }): Answer<{ error?: string; pending?: boolean }>;
  sendCode(email: string, type: 'signup' | 'recovery'): Answer<string | null>;
  resetPassword(email: string, password: string, code?: string): Answer<string | null>;
  changePassword(current: string, next: string): Answer<string | null>;
  deleteAccount(password: string): Answer<string | null>;
  updateProfile(d: Partial<Pick<User, 'name' | 'phone' | 'location' | 'headline' | 'bio' | 'shareUsage'>>): Answer<string | null>;

  createUser(d: Partial<User> & { name: string; email: string; password: string }): Answer<string | null>;
  /** Cloud builds: the server makes a temporary password, shown to the admin once. */
  openAccount(d: { name: string; username: string; modules: ModuleId[] }): Answer<{ error?: string; password?: string }>;
  resetUserPassword(id: string): Answer<{ error?: string; password?: string }>;
  choosePassword(password: string): Answer<string | null>;
  updateUser(id: string, d: Partial<Omit<User, 'id' | 'passcode'>>, note?: string): Answer<string | null>;
  deleteUser(id: string): Answer<string | null>;
  setPlatform(d: Partial<PlatformSettings>): Answer<string | null>;
  usageCounts(id: string): Answer<Record<string, number> | null>;

  patch(fn: (ws: Workspace) => Partial<Workspace>): void;
  upsert<K extends Collection>(col: K, rec: RecordOf<K>): void;
  remove(col: Collection, id: string): void;
  loadSample(): void;
  clearWorkspace(): void;
  replaceWorkspace(ws: Workspace): void;
  importWorkspace(raw: string): string | null;
  resetDemo(): void;
}

const boot = () => {
  if (CLOUD) return { users: [], activity: [], platform: defaults, sessionId: null, ws: null };
  let users = storage.read<User[]>('users');
  let activity = storage.read<ActivityEntry[]>('activity');
  if (!users) {
    users = seedUsers();
    activity = seedActivity(users);
    storage.write('users', users);
    storage.write('activity', activity);
    storage.write(vaultKey('u-admin'), buildSample('u-admin', 'owner'));
    storage.write(vaultKey('u-demo'), buildSample('u-demo', 'subscriber'));
  }
  // The sample subscriber was renamed. Browsers that opened LifeOS before keep their records and get the new name.
  if (users.some((u) => u.id === 'u-demo' && u.name === 'Elena Cruz')) {
    users = users.map((u) => (u.id === 'u-demo' ? { ...u, name: 'Jamee' } : u));
    activity = (activity ?? []).map((a) => ({ ...a, actorName: a.actorId === 'u-demo' ? 'Jamee' : a.actorName, targetName: a.targetName === 'Elena Cruz' ? 'Jamee' : a.targetName }));
    storage.write('users', users);
    storage.write('activity', activity);
    const ws = storage.read<Workspace>(vaultKey('u-demo'));
    if (ws) storage.write(vaultKey('u-demo'), { ...ws, tasks: ws.tasks.map((t) => (t.assignee === 'Elena' ? { ...t, assignee: 'Jamee' } : t)) });
  }
  const platform = { ...defaults, ...storage.read<PlatformSettings>('platform') };
  const sid = tabStorage.read<string>('session') ?? storage.read<string>('session');
  const me = users.find((u) => u.id === sid && u.status === 'active');
  return { users, activity: activity ?? [], platform, sessionId: me?.id ?? null, ws: me ? openWorkspace(me, me.id) : null };
};

/** The only way a workspace is ever loaded. */
export function openWorkspace(actor: User | null, ownerId: string): Workspace {
  requireOwner(actor, ownerId);
  const saved = storage.read<Workspace>(vaultKey(ownerId));
  return { ...emptyWorkspace(ownerId), ...saved };
}

const lastAdmin = (users: User[], id: string) =>
  !users.some((u) => u.id !== id && u.role === 'admin' && u.status === 'active');

let notify: ((ws: Workspace) => void) | null = null;
/** The cloud build saves through this instead of the browser's storage. */
export const onWorkspaceChange = (fn: (ws: Workspace) => void) => { notify = fn; };

export const useStore = create<State>((set, get) => {
  const save = (key: string, value: unknown) => {
    const ok = storage.write(key, value) && isDurable;
    if (!ok !== get().saveFailed) set({ saveFailed: !ok });
  };
  const me = () => get().users.find((u) => u.id === get().sessionId) ?? null;
  const setUsers = (users: User[]) => { set({ users }); save('users', users); };
  const log = (kind: ActivityEntry['kind'], message: string, actor: User, targetName?: string) => {
    const activity = [{ id: uid(), at: now(), actorId: actor.id, actorName: actor.name, targetName, kind, message }, ...get().activity].slice(0, 400);
    set({ activity });
    save('activity', activity);
  };
  const setWs = (ws: Workspace) => {
    requireOwner(me(), ws.ownerId);
    set({ ws });
    if (CLOUD) notify?.(ws); else save(vaultKey(ws.ownerId), ws);
  };
  const endSession = () => {
    storage.remove('session');
    tabStorage.remove('session');
    set({ sessionId: null, ws: null });
  };
  const emailTaken = (email: string, except?: string) =>
    get().users.some((u) => u.id !== except && u.email.toLowerCase() === email.trim().toLowerCase());

  return {
    ...boot(),
    saveFailed: !CLOUD && !isDurable,
    tooLarge: 0,
    choosing: false,
    boot: CLOUD ? 'loading' : 'ready',
    recovering: false,
    retry() {},

    login(email, password, keep) {
      const r = checkLogin(get().users, email, password);
      if (!r.ok) return r.error;
      (keep ? storage : tabStorage).write('session', r.user.id);
      (keep ? tabStorage : storage).remove('session');
      const user = { ...r.user, lastActiveAt: now() };
      setUsers(get().users.map((u) => (u.id === user.id ? user : u)));
      set({ sessionId: user.id, ws: openWorkspace(user, user.id) });
      log('auth', 'Signed in', user);
      return null;
    },
    logout() {
      const u = me();
      if (u) log('auth', 'Signed out', u);
      endSession();
      return null;
    },
    register({ name, email, password, sample }) {
      const { platform, users } = get();
      if (!platform.allowRegistration) return { error: 'New registrations are closed right now.' };
      if (emailTaken(email)) return { error: 'An account with this email already exists. Sign in instead.' };
      const mail = email.trim().toLowerCase();
      const pending = platform.requireApproval;
      const user: User = {
        id: 'u-' + uid(), name: name.trim(), email: mail, passcode: obscure(password, mail), role: 'subscriber',
        status: pending ? 'inactive' : 'active', modules: [...platform.defaultModules], phone: '', location: '',
        headline: '', bio: '', createdAt: now(), lastActiveAt: pending ? null : now(), shareUsage: false,
      };
      setUsers([...users, user]);
      save(vaultKey(user.id), sample ? buildSample(user.id, 'subscriber') : emptyWorkspace(user.id));
      log('account', pending ? 'Registered, waiting for approval' : 'Registered a new account', user);
      if (!pending) {
        storage.write('session', user.id);
        set({ sessionId: user.id, ws: openWorkspace(user, user.id) });
      }
      return { pending };
    },
    verifyEmail: () => ({}),
    sendCode: (email) => (emailTaken(email) ? null : 'No account in this browser uses that email.'),
    deleteAccount: () => null,
    openAccount: () => ({}),
    resetUserPassword: () => ({}),
    choosePassword: () => null,
    resetPassword(email, password) {
      const u = get().users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
      if (!u) return 'No account in this browser uses that email.';
      setUsers(get().users.map((x) => (x.id === u.id ? { ...x, passcode: obscure(password, x.email) } : x)));
      log('auth', 'Reset password from the sign-in page', u);
      return null;
    },
    changePassword(current, next) {
      const u = me();
      if (!u) return 'Sign in again to change your password.';
      if (u.passcode !== obscure(current, u.email)) return 'Your current password is not correct.';
      setUsers(get().users.map((x) => (x.id === u.id ? { ...x, passcode: obscure(next, x.email) } : x)));
      log('auth', 'Changed password', u);
      return null;
    },
    updateProfile(d) {
      const u = me();
      if (!u) return 'Sign in again.';
      setUsers(get().users.map((x) => (x.id === u.id ? { ...x, ...d } : x)));
      log('account', 'Updated own profile', { ...u, ...d });
      return null;
    },

    createUser({ password, ...d }) {
      const actor = me();
      requireAdmin(actor);
      if (emailTaken(d.email)) return 'An account with this email already exists.';
      const email = d.email.trim().toLowerCase();
      const user: User = {
        role: 'subscriber', status: 'active', modules: [...get().platform.defaultModules], phone: '', location: '',
        headline: '', bio: '', lastActiveAt: null, shareUsage: false, ...d,
        id: 'u-' + uid(), email, passcode: obscure(password, email), createdAt: now(),
      };
      setUsers([...get().users, user]);
      save(vaultKey(user.id), emptyWorkspace(user.id));
      log('account', 'Created account', actor, user.name);
      return null;
    },
    updateUser(id, d, note) {
      const actor = me();
      requireAdmin(actor);
      const u = get().users.find((x) => x.id === id);
      if (!u) return 'This account no longer exists.';
      if (u.role === 'admin' && ((d.role && d.role !== 'admin') || (d.status && d.status !== 'active')) && lastAdmin(get().users, id))
        return 'At least one active Super Admin is required.';
      if (d.email && emailTaken(d.email, id)) return 'An account with this email already exists.';
      // The demo passcode is derived from the email, so the sign-in email stays fixed after creation.
      const { email: _email, ...rest } = d;
      setUsers(get().users.map((x) => (x.id === id ? { ...x, ...rest } : x)));
      log(d.modules && !d.name ? 'permission' : 'account', note ?? 'Updated account details', actor, u.name);
      return null;
    },
    deleteUser(id) {
      const actor = me();
      requireAdmin(actor);
      const u = get().users.find((x) => x.id === id);
      if (!u) return null;
      if (id === actor.id) return 'You cannot delete the account you are signed in with.';
      setUsers(get().users.filter((x) => x.id !== id));
      storage.remove(vaultKey(id));
      log('account', 'Deleted account and its records', actor, u.name);
      return null;
    },
    setPlatform(d) {
      const actor = me();
      requireAdmin(actor);
      const platform = { ...get().platform, ...d };
      set({ platform });
      save('platform', platform);
      log('settings', 'Changed platform settings', actor);
      return null;
    },
    /** Record counts only, and only for accounts whose owner opted in. Contents never leave the owner's session. */
    usageCounts(id) {
      requireAdmin(me());
      if (!get().users.find((u) => u.id === id)?.shareUsage) return null;
      const w = storage.read<Workspace>(vaultKey(id));
      if (!w) return null;
      return { Goals: w.goals.length, Tasks: w.tasks.length, Habits: w.habits.length, Projects: w.projects.length, Notes: w.notes.length, Transactions: w.transactions.length };
    },

    patch(fn) {
      const ws = get().ws;
      if (ws) setWs({ ...ws, ...fn(ws) });
    },
    upsert(col, rec) {
      get().patch((ws) => {
        const list = ws[col] as { id: string }[];
        const r = rec as { id: string };
        return { [col]: list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [r, ...list] };
      });
    },
    remove(col, id) {
      get().patch((ws) => ({ [col]: (ws[col] as { id: string }[]).filter((x) => x.id !== id) }));
    },
    loadSample() {
      const u = me();
      if (u) setWs({ ...buildSample(u.id, u.role === 'admin' ? 'owner' : 'subscriber'), theme: get().ws?.theme ?? DEFAULT_THEME });
    },
    clearWorkspace() {
      const u = me();
      if (u) setWs({ ...emptyWorkspace(u.id), currency: get().ws?.currency ?? 'PHP', theme: get().ws?.theme ?? DEFAULT_THEME });
    },
    replaceWorkspace: setWs,
    importWorkspace(raw) {
      const u = me();
      if (!u) return 'Sign in first.';
      const r = readBackup(raw, u.id);
      if ('error' in r) return r.error;
      setWs(r.ws);
      return null;
    },
    resetDemo() {
      requireAdmin(me());
      storage.keys().forEach((k) => storage.remove(k));
      tabStorage.remove('session');
      set({ ...boot(), sessionId: null, ws: null });
    },
  };
});

/** Follows changes made in another tab, including being suspended or signed out there. */
if (typeof window !== 'undefined' && !CLOUD)
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key.startsWith(STORAGE_PREFIX)) useStore.setState(boot());
  });

export const useMe = () => useStore((s) => s.users.find((u) => u.id === s.sessionId) ?? null);
/** Only used inside the signed-in shell, where a workspace is always open. */
export const useWs = () => useStore((s) => s.ws) as Workspace;
export const store = () => useStore.getState();
export const hasModule = (u: User, m: ModuleId) => u.role === 'admin' || u.modules.includes(m) || m === 'dashboard';
