/** Connects the store to the server: real sign-in, private records, admin tools. Loaded only in cloud builds. */
import { DEFAULT_THEME } from '@/data/themes';
import { createClient, type AuthError, type Session } from '@supabase/supabase-js';
import { loginEmail } from '@/services/auth';
import { greet } from '@/lib/voice';
import type { ActivityEntry, ModuleId, PlatformSettings, User } from '@/types';
import { buildSample, emptyWorkspace } from '@/data/seed';
import { passwordProblem } from '@/services/auth';
import { storage, tabStorage } from '@/services/storage';
import { UNVERIFIED, onWorkspaceChange, useStore } from '@/state/store';
import { go, toast, useUi } from '@/state/ui';
import { CLOUD_KEY, CLOUD_URL } from './config';
import { Sync, type Item, type Result, type Row } from './sync';

const OFFLINE = 'Cannot reach LifeOS right now. Check your connection and try again.';
const CLOSED: Record<string, string> = {
  suspended: 'This account is suspended. Contact the administrator to restore access.',
  inactive: 'This account is not active yet. An administrator needs to activate it.',
};
const RESET = 'An administrator reset your password. Sign in with the temporary password they give you.';
const PAGE = 1000, POLL = 30_000;

// "Keep me signed in" decides where the session lives: the browser, or only this tab.
let keep = true;
const box = {
  getItem: (k: string) => tabStorage.read<string>('auth.' + k) ?? storage.read<string>('auth.' + k),
  setItem: (k: string, v: string) => {
    const here = tabStorage.read('auth.' + k) !== null || !keep;
    (here ? tabStorage : storage).write('auth.' + k, v);
  },
  removeItem: (k: string) => { tabStorage.remove('auth.' + k); storage.remove('auth.' + k); },
};
const db = createClient(CLOUD_URL!, CLOUD_KEY!, { auth: { storage: box, storageKey: 'session', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true } });

type Reply<T> = { data: T; error: { message: string; code?: string } | null; status?: number };
class Refused extends Error {}
/** A reply with a database code is an answer. Anything else means the server was not reached. */
const need = async <T>(q: PromiseLike<Reply<T>>): Promise<T> => {
  const { data, error } = await q;
  if (!error) return data;
  if (error.code) throw new Refused(error.message);
  throw new Error(OFFLINE);
};
const call = <T = null>(fn: string, args?: Record<string, unknown>) => need<T>(db.rpc(fn, args) as unknown as PromiseLike<Reply<T>>);
const attempt = async (f: () => Promise<unknown>): Promise<string | null> => {
  try { await f(); return null; } catch (e) { return e instanceof Error ? e.message : OFFLINE; }
};
const authMessage = (e: AuthError) => {
  if (e.code === 'invalid_credentials') return 'That username and password do not match an account.';
  if (e.code === 'email_not_confirmed') return UNVERIFIED;
  if (e.code === 'otp_expired') return 'That code is not correct or has expired.';
  if (e.code === 'same_password') return 'Choose a password different from the current one.';
  if (e.code === 'weak_password') return passwordProblem('') ?? e.message;
  if (e.code === 'user_already_exists') return 'An account with this email already exists. Sign in instead.';
  if (e.status === 429) return 'Too many attempts. Wait a few minutes, then try again.';
  if (/registration_closed|saving new user/.test(e.message)) return 'New registrations are closed right now.';
  if (!e.status) return OFFLINE;
  return e.message;
};

// Rows to the shapes the screens use ------------------------------------------------------------
const toUser = (r: Record<string, never>): User => ({
  id: r.id, name: r.name, email: r.email, passcode: '', role: r.role, status: r.status, modules: r.modules as ModuleId[], phone: r.phone, location: r.location,
  headline: r.headline, bio: r.bio, createdAt: r.created_at, lastActiveAt: r.last_active_at, shareUsage: r.share_usage,
  mustChange: r.must_change_password, passwordResetAt: r.password_reset_at,
});
const pages = async <T>(query: (from: number, to: number) => PromiseLike<Reply<T[] | null>>) => {
  const all: T[] = [];
  for (;;) {
    const page = (await need(query(all.length, all.length + PAGE - 1))) ?? [];
    all.push(...page);
    if (page.length < PAGE) return all;
  }
};
type Raw = Record<string, never>;

const state = useStore.getState, set = useStore.setState;
const me = () => state().users.find((u) => u.id === state().sessionId);

const loadPlatform = async () => {
  const p = await need<Raw>(db.from('platform').select('*').single() as unknown as PromiseLike<Reply<Raw>>);
  set({ platform: { allowRegistration: p.allow_registration, requireApproval: p.require_approval, announcement: p.announcement, defaultModules: p.default_modules } as PlatformSettings });
};
const loadAdmin = async () => {
  if (me()?.role !== 'admin') return;
  const [users, log] = await Promise.all([
    pages<Raw>((a, b) => db.from('profiles').select('*').order('created_at').order('id').range(a, b)),
    need<Raw[]>(db.from('activity').select('*').order('at', { ascending: false }).order('id', { ascending: false }).limit(400) as never),
  ]);
  if (me()?.role !== 'admin') return;
  set({
    users: users.map(toUser),
    activity: log.map((a) => ({ id: String(a.id), at: a.at, actorId: a.actor_id ?? '', actorName: a.actor_name, targetId: a.target_id ?? undefined, targetName: a.target_name ?? undefined, kind: a.kind, message: a.message }) as ActivityEntry),
  });
};
const readProfile = async (id: string) => {
  const r = await need<Raw | null>(db.from('profiles').select('*').eq('id', id).maybeSingle());
  return r && toUser(r);
};

// Records ---------------------------------------------------------------------------------------
let sync: Sync | null = null, timer = 0, wait = 0;
const transport = (owner: string) => ({
  async pull(since: number) {
    const all: Row[] = [];
    for (;;) {
      let q = db.from('records').select('collection,id,data,pos,rev,deleted').eq('owner_id', owner).gt('rev', all.at(-1)?.rev ?? since);
      if (!since) q = q.eq('deleted', false);
      const page = await need<Row[]>(q.order('rev').limit(PAGE) as never);
      all.push(...page);
      if (page.length < PAGE) return all;
    }
  },
  save: (items: Item[]) => call<Result[]>('save_records', { p_owner: owner, p_items: items }),
});
const later = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(() => void tick(), ms); };
const report = (failed: boolean) => {
  const saveFailed = failed && !!sync?.pending, tooLarge = sync?.tooLarge ?? 0;
  if (state().saveFailed !== saveFailed || state().tooLarge !== tooLarge) set({ saveFailed, tooLarge });
};

/** One round: save, read what is new, and notice if an admin changed this account. */
const tick = async (): Promise<void> => {
  clearTimeout(timer);
  const mine = sync, id = state().sessionId;
  if (!mine || !id) return;
  // An open form holds the copy it started from. Reading waits until it closes, so the merge sees both versions.
  if (useUi.getState().form) return later(3000);
  try {
    await mine.run();
    const p = await readProfile(id);
    if (sync !== mine) return;
    if (!p || p.status !== 'active') return await shut(p ? CLOSED[p.status] : 'This account no longer exists.');
    if (p.mustChange) return await shut(RESET);
    if (JSON.stringify(p) !== JSON.stringify(me())) set((s) => ({ users: s.users.map((u) => (u.id === id ? p : u)) }));
    await loadPlatform();
    if (/^#(admin|users|activity|platform)/.test(location.hash)) await loadAdmin();
    wait = 0;
    report(false);
    if (document.visibilityState === 'visible') later(mine.pending ? 500 : POLL);
  } catch (e) {
    if (sync !== mine) return;
    if (e instanceof Refused) {
      const p = await readProfile(id).catch(() => undefined);
      if (p?.mustChange) return shut(RESET);
      if (p === null || (p && p.status !== 'active')) return shut(p ? CLOSED[p.status] : 'This account no longer exists.');
    }
    report(true);
    wait = Math.min(wait ? wait * 2 : 2000, POLL);
    later(wait);
  }
};

const clear = () => {
  clearTimeout(timer);
  sync = null;
  set({ sessionId: null, ws: null, users: [], activity: [], choosing: false, saveFailed: false, tooLarge: 0 });
};
const shut = async (message?: string) => {
  clear();
  await db.auth.signOut({ scope: 'local' }).catch(() => {});
  go('sign-in');
  if (message) toast(message);
};

/** `logged` is there when the person just signed in, and settles once that is in the activity log. */
const open = async (session: Session, logged?: Promise<unknown>): Promise<string | null> => {
  const id = session.user.id;
  // Records and settings start loading together with the profile. An account that may not open gets none, and what came is dropped.
  const fresh = new Sync(emptyWorkspace(id), transport(id), (ws) => { if (sync === fresh && state().sessionId === id) set({ ws }); });
  const loading = Promise.all([fresh.load(), loadPlatform()]);
  loading.catch(() => {});
  const profile = await readProfile(id);
  if (!profile || profile.status !== 'active') {
    await db.auth.signOut({ scope: 'local' });
    return CLOSED[profile?.status ?? 'inactive'];
  }
  set({ choosing: !!profile.mustChange });
  if (profile.mustChange) return null;
  if (logged) greet(profile.name);
  sync = fresh;
  set({ users: [profile] });
  await loading;
  if (sync !== fresh) return null;
  set({ sessionId: id, ws: fresh.current });
  await logged;
  await loadAdmin();
  later(POLL);
  return null;
};
const enter = (session: Session) => open(session, call('log_session', { p_event: 'in' }).catch(() => {}));

// Email links ------------------------------------------------------------------------------------
const home = () => location.origin + location.pathname;
let recovery: { access_token: string; refresh_token: string } | null = null;
/** Reads what an email link brought in the address, and removes it from the address and the history at once. */
const readLink = (): string | null => {
  const q = new URLSearchParams(location.hash.slice(1));
  const access_token = q.get('access_token'), refresh_token = q.get('refresh_token');
  const failed = q.get('error_code') ?? q.get('error');
  if (!access_token && !failed) return null;
  const reset = q.get('type') === 'recovery' && access_token && refresh_token;
  history.replaceState(null, '', reset ? '#forgot-password' : '#sign-in');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  if (reset) { recovery = { access_token, refresh_token }; box.removeItem('session'); set({ recovering: true }); return null; }
  // The link proves the address and nothing more: the person still signs in, so a link cannot put someone in another account.
  return failed ? 'That link has expired or was already used. Try signing in, or ask for a new one.' : 'Email confirmed. Sign in to continue.';
};

/** Asks the server to make a temporary password. Only it holds the key for that. */
const accounts = async (body: Record<string, unknown>): Promise<{ error?: string; password?: string }> => {
  const { data, error } = await db.functions.invoke<{ password: string }>('accounts', { body });
  if (error) {
    const said = error.context instanceof Response ? ((await error.context.json().catch(() => null)) as { error?: string } | null)?.error : null;
    return { error: said ?? OFFLINE };
  }
  await loadAdmin().catch(() => {});
  return { password: data!.password };
};

const settings = async () => {
  const s = await call<{ allowRegistration: boolean; requireApproval: boolean }>('signup_settings');
  set((x) => ({ platform: { ...x.platform, ...s } }));
};

const boot = async () => {
  set({ boot: 'loading' });
  try {
    const { data } = await db.auth.getSession();
    if (data.session) {
      const problem = await open(data.session);
      if (problem) toast(problem);
    } else await settings();
    set({ boot: 'ready' });
  } catch {
    clear();
    set({ boot: 'offline' });
  }
};

export const start = () => {
  const note = readLink();
  onWorkspaceChange((ws) => { sync?.changed(ws); later(600); });
  set({
    retry: boot,
    async login(email, password, k) {
      keep = k;
      box.removeItem('session');
      const { data, error } = await db.auth.signInWithPassword({ email: loginEmail(email), password });
      if (error) return authMessage(error);
      try { return await enter(data.session); } catch (e) { await shut(); return e instanceof Error ? e.message : OFFLINE; }
    },
    async logout(force) {
      if (!force && sync) {
        await sync.run().catch(() => {});
        if (sync?.pending) return 'unsaved';
      }
      await attempt(() => call('log_session', { p_event: 'out' }));
      await shut();
      await settings().catch(() => {});
      return null;
    },
    async register({ name, email, password }) {
      keep = true;
      const { error } = await db.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: home(), data: { name: name.trim() } } });
      return error ? { error: authMessage(error) } : { verify: true };
    },
    async verifyEmail({ email, code, sample, name, password }) {
      const { data, error } = await db.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'signup' });
      if (error) return { error: authMessage(error) };
      // Someone else may have registered this address first, with their own password. The person who holds the code
      // owns the address, so their password replaces whatever was there before the account can be used.
      const { error: e2 } = await db.auth.updateUser({ password });
      if (e2 && e2.code !== 'same_password') {
        await db.auth.signOut({ scope: 'local' }).catch(() => {});
        return { error: 'Your email is confirmed, but your password was not saved. Go back to sign in and choose “Forgot password?” to set it.' };
      }
      try {
        const p = await readProfile(data.user!.id);
        if (p && name && p.name !== name.trim()) await call('update_my_profile', { p_name: name, p_phone: p.phone, p_location: p.location, p_headline: p.headline, p_bio: p.bio, p_share: p.shareUsage });
        if (p?.status === 'inactive') { await db.auth.signOut({ scope: 'local' }); return { pending: true }; }
        const problem = await enter(data.session!);
        if (problem) return { error: problem };
        const ws = state().ws;
        if (sample && ws && !ws.goals.length && !ws.tasks.length) state().loadSample();
        return {};
      } catch (e) { return { error: e instanceof Error ? e.message : OFFLINE }; }
    },
    async sendCode(email, type) {
      const { error } = type === 'signup' ? await db.auth.resend({ type, email: email.trim(), options: { emailRedirectTo: home() } }) : await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: home() });
      return error ? authMessage(error) : null;
    },
    async resetPassword(email, password, code = '') {
      keep = false;
      const { error } = recovery ? await db.auth.setSession(recovery) : await db.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
      if (error) return recovery ? 'That link has expired. Ask for a new one.' : authMessage(error);
      const { error: e2 } = await db.auth.updateUser({ password });
      if (recovery && e2 && e2.code !== 'same_password') return authMessage(e2);
      if (!e2 || e2.code === 'same_password') await attempt(() => call('log_session', { p_event: 'password' }));
      recovery = null;
      set({ recovering: false });
      // Whoever else was signed in with the old password is signed out too.
      await db.auth.signOut({ scope: e2 && e2.code !== 'same_password' ? 'local' : 'global' }).catch(() => {});
      return e2 && e2.code !== 'same_password' ? `${authMessage(e2)} Request a new code to try again.` : null;
    },
    async changePassword(current, next) {
      const email = me()?.email;
      if (!email) return 'Sign in again to change your password.';
      const check = await db.auth.signInWithPassword({ email, password: current });
      if (check.error) return check.error.code === 'invalid_credentials' ? 'Your current password is not correct.' : authMessage(check.error);
      const { error } = await db.auth.updateUser({ password: next });
      if (error) return authMessage(error);
      await db.auth.signOut({ scope: 'others' }).catch(() => {});
      await attempt(() => call('log_session', { p_event: 'password' }));
      return null;
    },
    updateProfile: (d) => attempt(async () => {
      const u = { ...me()!, ...d };
      await call('update_my_profile', { p_name: u.name, p_phone: u.phone, p_location: u.location, p_headline: u.headline, p_bio: u.bio, p_share: u.shareUsage });
      set((s) => ({ users: s.users.map((x) => (x.id === u.id ? u : x)) }));
    }),
    async deleteAccount(password) {
      const email = me()?.email;
      if (!email) return 'Sign in first.';
      const check = await db.auth.signInWithPassword({ email, password });
      if (check.error) return check.error.code === 'invalid_credentials' ? 'Your password is not correct.' : authMessage(check.error);
      const problem = await attempt(() => call('delete_my_account'));
      if (!problem) await shut('Your account and records are deleted');
      return problem;
    },
    createUser: () => null,
    async openAccount({ username, ...d }) {
      const r = await accounts({ action: 'create', ...d, email: loginEmail(username) });
      return r.error?.includes('already exists') ? { error: 'This username is already taken. Choose another.' } : r;
    },
    resetUserPassword: (id) => accounts({ action: 'reset', id }),
    async choosePassword(password) {
      const { error } = await db.auth.updateUser({ password });
      if (error) return error.code === 'same_password' ? 'Choose a password different from the temporary one.' : authMessage(error);
      const { data } = await db.auth.getSession();
      if (!data.session) { await shut('Password saved. Sign in with it.'); return null; }
      try { return await enter(data.session); } catch (e) { return e instanceof Error ? e.message : OFFLINE; }
    },
    updateUser: (id, d, note) => attempt(async () => {
      const { name, role, status, modules, phone, location } = d;
      await call('admin_update_user', { p_id: id, p: { name, role, status, modules, phone, location }, p_note: note ?? null });
      await loadAdmin();
    }),
    deleteUser: (id) => attempt(async () => { await call('admin_delete_user', { p_id: id }); await loadAdmin(); }),
    setPlatform: (d) => attempt(async () => { await call('admin_set_platform', { p: d }); await loadPlatform(); await loadAdmin(); }),
    usageCounts: (id) => call<Record<string, number> | null>('admin_usage_counts', { p_id: id }).catch(() => null),
    resetDemo: () => {},
    loadSample: () => { const u = me(); if (u) state().replaceWorkspace({ ...buildSample(u.id, u.role === 'admin' ? 'owner' : 'subscriber'), theme: state().ws?.theme ?? DEFAULT_THEME }); },
  });

  // Another tab signed out, or signed in as someone else.
  db.auth.onAuthStateChange((event, session) => {
    const id = state().sessionId;
    if (!id) return;
    if (event === 'SIGNED_OUT') setTimeout(() => { if (state().sessionId === id) { clear(); go('sign-in'); } });
    else if (session && session.user.id !== id) setTimeout(() => window.location.reload());
  });
  document.addEventListener('visibilitychange', () => void tick());
  window.addEventListener('online', () => void tick());
  window.addEventListener('beforeunload', (e) => { if (sync?.pending) e.preventDefault(); });
  void boot().then(() => { if (note) toast(note); });
};
