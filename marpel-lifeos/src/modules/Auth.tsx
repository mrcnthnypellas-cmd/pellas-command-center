import { useState, type FormEvent, type ReactNode } from 'react';
import { DEMO } from '@/data/seedUsers';
import type { Task } from '@/types';
import { fmtTime, fromMinutes } from '@/lib/dates';
import { firstName } from '@/lib/util';
import { emailProblem, passwordProblem } from '@/services/auth';
import { greet, readyVoice } from '@/lib/voice';
import { CLOUD, LINKS } from '@/cloud/config';
import { UNVERIFIED, store, useStore } from '@/state/store';
import { go, toast, useRoute } from '@/state/ui';
import { Dial, useMinute } from '@/components/Dial';
import { Button, Wordmark } from '@/components/ui';

const block = (title: string, startTime: string, duration: number, kind: Task['kind'] = 'task', priority: Task['priority'] = 'medium') =>
  ({ id: title, title, startTime, duration, kind, priority, stage: 'todo' }) as Task;
const DAY = [
  block('Quiet hour', '05:00', 60), block('Training', '06:15', 45), block('Deep work', '08:30', 150), block('Client visit', '11:30', 75, 'event'),
  block('Operations', '14:00', 120), block('Study', '16:30', 60), block('Family dinner', '18:30', 90, 'event'), block('Reflection', '21:00', 30),
];

const Text = ({ id, label, error, ...p }: { id: string; label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-soft">{label}</label>
    <input id={id} {...p} className="field" aria-invalid={!!error} aria-describedby={error ? id + '-e' : undefined} />
    {error && <p id={id + '-e'} role="alert" className="mt-1.5 text-sm text-bad">{error}</p>}
  </div>
);
const Gold = ({ children, busy }: { children: ReactNode; busy?: boolean }) => <button type="submit" disabled={busy} className="btn btn-gold min-h-12! w-full">{busy ? 'One moment…' : children}</button>;
/** Runs one request at a time, so a double tap cannot send two. */
const useBusy = () => {
  const [busy, setBusy] = useState(false);
  return [busy, async (f: () => unknown) => { if (busy) return; setBusy(true); try { await f(); } finally { setBusy(false); } }] as const;
};

const Verify = ({ onPending, ...d }: { email: string; sample: boolean; name?: string; password: string; onPending: () => void }) => {
  const { email } = d;
  const [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, run] = useBusy();
  const submit = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    if (!code.trim()) return setErr('Enter the code from the email.');
    const r = await store().verifyEmail({ ...d, code });
    if (r.error) return setErr(r.error);
    if (r.pending) return onPending();
    go('dashboard');
    toast('Your account is ready');
  }); };
  const opened = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    const x = await store().login(email, d.password, true);
    if (x === UNVERIFIED) return setErr('Your email is not confirmed yet. Open the link in the email, then try again.');
    if (x) return /not active yet/.test(x) ? onPending() : setErr(x);
    const ws = store().ws;
    if (d.sample && ws && !ws.goals.length && !ws.tasks.length) store().loadSample();
    go('dashboard');
    toast('Your account is ready');
  }); };
  if (LINKS) return (<>
    <h1 className="font-display text-[34px] leading-tight">Check your email</h1>
    <p className="mt-3 text-soft">If <b className="break-all text-ink">{email}</b> can be registered, a link is on its way. Open it on any device, then come back here. Look in the spam folder too.</p>
    <form className="mt-6" noValidate onSubmit={opened}>{err && <p role="alert" className="mb-4 text-sm text-bad">{err}</p>}<Gold busy={busy}>I opened the link</Gold></form>
    <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="btn btn-text" onClick={() => run(async () => toast((await store().sendCode(email, 'signup')) ?? 'A new link was sent'))}>Send a new link</button><a href="#sign-in" className="btn btn-text">Back to sign in</a></div>
  </>);
  return (<>
    <h1 className="font-display text-[34px] leading-tight">Check your email</h1>
    <p className="mt-3 text-soft">If <b className="break-all text-ink">{email}</b> can be registered, a 6-digit code is on its way. Already have an account with it? Sign in instead.</p>
    <form className="mt-6 space-y-4" noValidate onSubmit={submit}>
      <Text id="ver-code" label="Code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => { setCode(e.target.value); setErr(''); }} error={err} />
      <Gold busy={busy}>Confirm email</Gold>
    </form>
    <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="btn btn-text" onClick={() => run(async () => toast((await store().sendCode(email, 'signup')) ?? 'A new code was sent'))}>Send a new code</button><a href="#sign-in" className="btn btn-text">Back to sign in</a></div>
  </>);
};
const Waiting = () => (<><h1 className="font-display text-[34px] leading-tight">Waiting for approval</h1><p className="mt-3 text-soft">Your account was created. You can sign in once an administrator activates it.</p><a href="#sign-in" className="btn btn-line mt-6">Back to sign in</a></>);

/** First sign-in with a password an administrator made. */
const Choose = () => {
  const [pw, setPw] = useState(''), [again, setAgain] = useState(''), [err, setErr] = useState(''), [busy, run] = useBusy();
  const submit = (e: FormEvent) => { e.preventDefault(); readyVoice(); void run(async () => {
    const x = passwordProblem(pw) ?? (pw !== again ? 'The passwords do not match.' : await store().choosePassword(pw));
    if (x) return setErr(x);
    const s = store(), me = s.users.find((u) => u.id === s.sessionId);
    if (me) { go('dashboard'); toast('Your account is ready'); }
  }); };
  return (<>
    <h1 className="font-display text-[34px] leading-tight">Choose your password</h1>
    <p className="mt-3 text-soft">You signed in with a temporary password. Choose one only you know to open your account.</p>
    <form className="mt-6 space-y-4" noValidate onSubmit={submit}>
      <Text id="new-pw" label="New password, 8 or more characters with a number" type="password" autoComplete="new-password" value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} />
      <Text id="new-pw2" label="Repeat password" type="password" autoComplete="new-password" value={again} onChange={(e) => { setAgain(e.target.value); setErr(''); }} error={err} />
      <Gold busy={busy}>Save and open LifeOS</Gold>
    </form>
    <button type="button" className="btn btn-text mt-4" onClick={() => store().logout(true)}>Sign out</button>
  </>);
};

const Login = () => {
  const allow = useStore((s) => s.platform.allowRegistration);
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [keep, setKeep] = useState(true), [err, setErr] = useState(''), [busy, run] = useBusy(), [step, setStep] = useState<'' | 'verify' | 'wait'>('');
  const enter = (e: string, p: string) => { readyVoice(); return run(async () => {
    const x = await store().login(e, p, keep);
    if (x === UNVERIFIED) { await store().sendCode(e, 'signup'); return setStep('verify'); }
    if (x) return setErr(x);
    if (store().choosing) return;
    const me = store().users.find((u) => u.id === store().sessionId);
    go(me?.role === 'admin' ? 'admin' : 'dashboard');
    if (me && !CLOUD) greet(me.name);
  }); };
  if (step === 'verify') return <Verify email={email} password={pw} sample={false} onPending={() => setStep('wait')} />;
  if (step === 'wait') return <Waiting />;
  return (<>
    <h1 className="font-display text-[34px] leading-tight">Sign in</h1>
    <form className="mt-6 space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); enter(email, pw); }}>
      <Text id="login-email" label={CLOUD ? 'Username or email' : 'Email'} type={CLOUD ? 'text' : 'email'} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} />
      <Text id="login-pw" label="Password" type="password" autoComplete="current-password" value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} error={err} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5"><input type="checkbox" className="h-5 w-5" checked={keep} onChange={(e) => setKeep(e.target.checked)} />Keep me signed in</label>
        <a href="#forgot-password" className="btn-text btn">Forgot password?</a>
      </div>
      <Gold busy={busy}>Sign in</Gold>
    </form>
    <p className="mt-5 text-center text-soft">{CLOUD && !allow ? 'Need an account? Ask the administrator to create one for you.' : <>New here? <a href="#register" className="text-champagne underline underline-offset-4">Create an account</a></>}</p>
    {!CLOUD && <div className="mt-8 border-t border-line pt-5">
      <p className="mb-3 text-sm text-mute">Prototype demo accounts</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button onClick={() => enter(DEMO.admin.email, DEMO.admin.password)}>Super Admin</Button>
        <Button onClick={() => enter(DEMO.subscriber.email, DEMO.subscriber.password)}>Subscriber</Button>
      </div>
    </div>}
  </>);
};

const Register = () => {
  const allow = useStore((s) => s.platform.allowRegistration), approval = useStore((s) => s.platform.requireApproval);
  const [v, set] = useState({ name: '', email: '', password: '', again: '', sample: true });
  const [err, setErr] = useState<Record<string, string>>({}), [pending, setPending] = useState(false), [verify, setVerify] = useState(false), [busy, run] = useBusy();
  const f = (k: 'name' | 'email' | 'password' | 'again') => ({ value: v[k], error: err[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => { set({ ...v, [k]: e.target.value }); setErr({}); } });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!v.name.trim()) x.name = 'Enter your name.';
    const m = emailProblem(v.email), p = passwordProblem(v.password);
    if (m) x.email = m;
    if (p) x.password = p;
    if (v.password !== v.again) x.again = 'The passwords do not match.';
    if (Object.keys(x).length) return setErr(x);
    void run(async () => {
      const r = await store().register(v);
      if (r.error) return setErr({ email: r.error });
      if (r.verify) return setVerify(true);
      if (r.pending) return setPending(true);
      go('dashboard');
      toast(`Welcome, ${firstName(v.name)}`);
    });
  };
  if (pending) return <Waiting />;
  if (verify) return <Verify email={v.email} name={v.name} password={v.password} sample={v.sample} onPending={() => setPending(true)} />;
  if (!allow) return (<><h1 className="font-display text-[34px] leading-tight">Registration is closed</h1><p className="mt-3 text-soft">{CLOUD ? 'Ask the administrator to create an account for you.' : 'The administrator is not accepting new accounts right now.'}</p><a href="#sign-in" className="btn btn-line mt-6">Back to sign in</a></>);
  return (<>
    <h1 className="font-display text-[34px] leading-tight">Create your account</h1>
    {approval && <p className="mt-2 text-sm text-soft">An administrator reviews new accounts before they open.</p>}
    <form className="mt-6 space-y-4" noValidate onSubmit={submit}>
      <Text id="reg-name" label="Full name" autoComplete="name" {...f('name')} />
      <Text id="reg-email" label="Email" type="email" autoComplete="email" {...f('email')} />
      <Text id="reg-pw" label="Password, 8 or more characters with a number" type="password" autoComplete="new-password" {...f('password')} />
      <Text id="reg-pw2" label="Repeat password" type="password" autoComplete="new-password" {...f('again')} />
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm"><input type="checkbox" className="h-5 w-5" checked={v.sample} onChange={(e) => set({ ...v, sample: e.target.checked })} />Start with sample records to explore</label>
      <Gold busy={busy}>Create account</Gold>
    </form>
    {!CLOUD && <p className="mt-4 text-sm text-mute">Use a made-up password. This prototype stores accounts in this browser only.</p>}
    <p className="mt-5 text-center text-soft">Have an account? <a href="#sign-in" className="text-champagne underline underline-offset-4">Sign in</a></p>
  </>);
};

const Forgot = () => {
  const recovering = useStore((s) => s.recovering);
  const [step, setStep] = useState(1), [email, setEmail] = useState(''), [code, setCode] = useState(''), [typed, setTyped] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, run] = useBusy();
  const submit = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    setErr('');
    if (step === 1 && !recovering) {
      const p = emailProblem(email);
      if (p) return setErr(p);
      const x = await store().sendCode(email, 'recovery');
      if (x) return setErr(x);
      if (!CLOUD) setCode(String(Math.floor(100000 + Math.random() * 900000)));
      return setStep(2);
    }
    if (!CLOUD && typed.trim() !== code) return setErr('That code is not correct.');
    const p = passwordProblem(pw);
    if (p) return setErr(p);
    const x = await store().resetPassword(email, pw, typed);
    if (x) return setErr(x);
    toast('Password changed. Sign in with the new one.');
    go('sign-in');
  }); };
  return (<>
    <h1 className="font-display text-[34px] leading-tight">Reset your password</h1>
    <form className="mt-5 space-y-4" noValidate onSubmit={submit}>
      {recovering ? <>
        <Text id="fp-pw" label="New password, 8 or more characters with a number" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={err} />
        <Gold busy={busy}>Change password</Gold>
      </> : step === 2 && LINKS ? <p className="text-soft">If <b className="break-all text-ink">{email}</b> has an account, a link is on its way to it. Open the link to choose a new password.</p> : step === 1 ? <>
        <p className="text-soft">Enter your account email to get a reset {LINKS ? 'link' : 'code'}.</p>
        {CLOUD && <p className="text-soft">If you sign in with a username, ask the administrator to reset your password instead.</p>}
        <Text id="fp-email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={err} />
        <Gold busy={busy}>Get reset {LINKS ? 'link' : 'code'}</Gold>
      </> : <>
        {CLOUD ? <p className="text-soft">If <b className="break-all text-ink">{email}</b> has an account, a 6-digit code is on its way to it.</p> : <p className="rounded-xl border border-gold/40 px-4 py-3 text-soft">No email is sent in this prototype. Your code is <b className="text-champagne">{code}</b>.</p>}
        <Text id="fp-code" label="Reset code" inputMode="numeric" autoComplete="one-time-code" value={typed} onChange={(e) => setTyped(e.target.value)} />
        <Text id="fp-pw" label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={err} />
        <Gold busy={busy}>Change password</Gold>
      </>}
    </form>
    <a href="#sign-in" className="btn btn-text mt-4">Back to sign in</a>
  </>);
};

export const Auth = () => {
  const { page } = useRoute();
  const now = useMinute(), choosing = useStore((s) => s.choosing);
  return (
    <div className="grid min-h-full lg:grid-cols-[1.15fr_1fr]">
      <div className="intro relative hidden flex-col justify-between overflow-hidden bg-[radial-gradient(90%_70%_at_50%_42%,var(--color-glow),var(--color-nav)_70%)] p-10 lg:flex">
        <Wordmark size={40} />
        <div className="mx-auto w-full max-w-[min(500px,58vh)]"><Dial tasks={DAY} now={now}><span className="font-display text-[42px] leading-none text-ink">{fmtTime(fromMinutes(now)).replace(/ .M/, '')}</span></Dial></div>
        <div><p className="font-display text-[26px] leading-snug">Plan Your Life. Manage Your Business.<br />Build Your Future.</p><p className="mt-2 text-soft">Personal Life &amp; Business Operating System</p></div>
      </div>
      <div className="flex flex-col justify-center border-line px-5 pt-[max(32px,env(safe-area-inset-top))] pb-[max(32px,env(safe-area-inset-bottom))] sm:px-10 lg:border-l">
        <div key={choosing ? 'choose' : ['register', 'forgot-password'].includes(page) ? page : 'sign-in'} className="enter mx-auto w-full max-w-[400px]">
          <div className="mb-10 lg:hidden"><Wordmark size={42} /><p className="mt-3 text-sm text-soft">Plan Your Life. Manage Your Business. Build Your Future.</p></div>
          {choosing ? <Choose /> : page === 'register' ? <Register /> : page === 'forgot-password' ? <Forgot /> : <Login />}
          <p className="mt-6 text-[13px] text-mute">{CLOUD ? 'Test version. Your records are private to your account; app administrators cannot open them.' : 'Prototype: sign-in is simulated and does not protect data. Do not enter real passwords or sensitive records.'}</p>
        </div>
      </div>
    </div>
  );
};
