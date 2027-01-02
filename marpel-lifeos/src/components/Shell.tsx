import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bell, LogOut, Menu, Plus, Search, X } from 'lucide-react';
import type { ModuleId, Task } from '@/types';
import { NAV, NAV_ITEMS, type NavItem } from '@/nav';
import { hasModule, store, useMe, useStore, useWs } from '@/state/store';
import { askConfirm, go, useRoute, useUi } from '@/state/ui';
import { buildNotices } from '@/lib/notifications';
import { CLOUD } from '@/cloud/config';
import { cx, money } from '@/lib/util';
import { relDay } from '@/lib/dates';
import * as ed from '@/modules/editors';
import { editWorkout } from '@/modules/workoutForms';
import { Avatar, IconButton, Mark, Wordmark } from './ui';
import { Dialog } from './Overlays';

export const useAllowed = () => {
  const me = useMe()!;
  return (i: NavItem) => (i.admin ? me.role === 'admin' : !i.module || hasModule(me, i.module));
};
export const signOut = async () => {
  if (!(await askConfirm('Sign out?', CLOUD ? 'Your records stay saved in your account.' : 'Your records stay saved in this browser.', 'Sign out', false))) return;
  if (await store().logout()) {
    if (!(await askConfirm('Some changes are not saved', 'LifeOS cannot reach the server. If you sign out now, your latest changes are lost.', 'Sign out anyway'))) return;
    await store().logout(true);
  }
  go('sign-in');
};

const parent: Record<string, string> = { project: 'projects', 'business-profile': 'business', goal: 'goals' };

const NavList = ({ rail }: { rail?: boolean }) => {
  const { page } = useRoute();
  const allowed = useAllowed();
  const here = parent[page] ?? page;
  return (
    <nav aria-label="Main" className="space-y-5">
      {NAV.map((g) => {
        const items = g.items.filter(allowed);
        return items.length > 0 && (
          <div key={g.label}>
            <p className={cx('mb-1 px-3 text-[13px] text-mute', rail && 'lg:block hidden')}>{g.label}</p>
            {items.map((i) => (
              <a key={i.id} href={'#' + i.id} title={i.label} aria-current={here === i.id ? 'page' : undefined} onClick={() => useUi.setState({ menu: false })}
                className={cx('flex min-h-11 items-center gap-3 rounded-[9px] px-3 text-[15px] transition-colors lg:min-h-10', rail && 'max-lg:justify-center max-lg:px-0',
                  here === i.id ? 'bg-gradient-to-r from-gold/22 to-gold/5 font-semibold text-champagne' : 'text-soft hover:bg-raised hover:text-ink')}>
                <i.icon size={18} strokeWidth={1.7} className={cx('flex-none', here === i.id && 'text-gold')} />
                <span className={cx(rail && 'max-lg:sr-only')}>{i.label}</span>
                {i.soon && <span className={cx('ml-auto text-[13px] font-normal text-mute', rail && 'max-lg:hidden')}>Later</span>}
              </a>
            ))}
          </div>
        );
      })}
    </nav>
  );
};

const QUICK: { label: string; module: ModuleId; run: () => void }[] = [
  { label: 'Task', module: 'planner', run: () => ed.editTask() },
  { label: 'Event', module: 'planner', run: () => ed.editTask({ preset: { kind: 'event', startTime: '09:00' } }) },
  { label: 'Goal', module: 'goals', run: () => ed.editGoal() },
  { label: 'Habit', module: 'habits', run: () => ed.editHabit() },
  { label: 'Workout', module: 'health', run: () => editWorkout() },
  { label: 'Transaction', module: 'finance', run: () => ed.editTx() },
  { label: 'Online order', module: 'finance', run: () => ed.editOrder() },
  { label: 'Book', module: 'vault', run: () => ed.editBook() },
  { label: 'Wishlist item', module: 'vault', run: () => ed.editWish() },
  { label: 'Note', module: 'vault', run: () => ed.editNote() },
  { label: 'Project', module: 'projects', run: () => ed.editProject() },
  { label: 'Business', module: 'business', run: () => ed.editBusiness() },
];

const QuickAddMenu = ({ mobile }: { mobile?: boolean }) => {
  const [open, setOpen] = useState(false);
  const me = useMe()!;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => { if ((e as KeyboardEvent).key === 'Escape' || (e.type === 'pointerdown' && !ref.current?.contains(e.target as Node))) setOpen(false); };
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', off);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', off); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label="Add new" aria-expanded={open} onClick={() => setOpen(!open)} className={cx('btn btn-gold', mobile ? 'h-12 w-12 rounded-full! p-0!' : 'px-3! sm:px-4!')}>
        <Plus size={mobile ? 24 : 18} />{!mobile && <span className="max-sm:hidden">Add</span>}
      </button>
      {open && (
        <div className={cx('enter absolute z-40 w-48 rounded-xl border border-rule bg-raised p-1.5 shadow-2xl shadow-black', mobile ? 'bottom-16 left-1/2 -translate-x-1/2' : 'top-12 right-0')}>
          {QUICK.filter((q) => hasModule(me, q.module)).map((q) => (
            <button key={q.label} type="button" onClick={() => { setOpen(false); q.run(); }} className="block min-h-11 w-full rounded-lg px-3 text-left hover:bg-gold/12 hover:text-champagne">{q.label}</button>
          ))}
        </div>
      )}
    </div>
  );
};

const Palette = () => {
  const ws = useWs(), me = useMe()!;
  const allowed = useAllowed();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const close = () => useUi.setState({ palette: false });
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    const out: { kind: string; title: string; detail?: string; run: () => void }[] = [];
    const has = (...t: string[]) => t.join(' ').toLowerCase().includes(s);
    NAV_ITEMS.filter(allowed).forEach((i) => { if (!s || has(i.label)) out.push({ kind: 'Go to', title: i.label, run: () => go(i.id) }); });
    if (!s) return out;
    const can = (m: ModuleId) => hasModule(me, m);
    if (can('planner')) ws.tasks.filter((t) => has(t.title, t.notes)).sort((a, b) => +(a.stage === 'done') - +(b.stage === 'done')).slice(0, 6).forEach((t: Task) => out.push({ kind: t.kind === 'event' ? 'Event' : 'Task', title: t.title, detail: t.stage === 'done' ? 'Done' : relDay(t.dueDate), run: () => ed.editTask({ rec: t }) }));
    if (can('goals')) ws.goals.filter((g) => has(g.title, g.description)).slice(0, 5).forEach((g) => out.push({ kind: 'Goal', title: g.title, detail: g.progress + '%', run: () => go('goal--' + g.id) }));
    if (can('projects')) ws.projects.filter((p) => has(p.name, p.description)).slice(0, 5).forEach((p) => out.push({ kind: 'Project', title: p.name, run: () => go('project--' + p.id) }));
    if (can('business')) ws.businesses.filter((b) => has(b.name, b.industry)).forEach((b) => out.push({ kind: 'Business', title: b.name, run: () => go('business-profile--' + b.id) }));
    if (can('vault')) ws.notes.filter((n) => has(n.title, n.body, ...n.tags)).slice(0, 5).forEach((n) => out.push({ kind: 'Note', title: n.title, detail: n.category, run: () => ed.editNote({ rec: n }) }));
    if (can('health')) ws.exercises.filter((e) => has(e.activity, e.notes)).slice(0, 4).forEach((e) => out.push({ kind: 'Workout', title: e.activity, detail: `${e.minutes} min, ${relDay(e.date)}`, run: () => editWorkout({ rec: e }) }));
    if (can('finance')) ws.transactions.filter((t) => has(t.description, t.category)).slice(0, 4).forEach((t) => out.push({ kind: 'Money', title: t.description || t.category, detail: `${money(t.amount, ws.currency)}, ${relDay(t.date)}`, run: () => ed.editTx({ rec: t }) }));
    if (can('vault')) ws.books.filter((b) => has(b.title, b.author)).slice(0, 5).forEach((b) => out.push({ kind: 'Book', title: b.title, detail: b.author, run: () => go('library--' + b.id) }));
    if (can('vault')) ws.wishes.filter((x) => has(x.name, x.store)).slice(0, 5).forEach((x) => out.push({ kind: 'Wish', title: x.name, detail: x.price ? money(x.price, x.currency) : '', run: () => ed.editWish({ rec: x }) }));
    if (can('finance')) ws.bills.filter((b) => has(b.name)).slice(0, 4).forEach((b) => out.push({ kind: 'Bill', title: b.name, run: () => go('finance--bills') }));
    if (can('finance')) ws.orders.filter((x) => x.status !== 'paid' && has(x.item, x.app)).slice(0, 4).forEach((x) => out.push({ kind: 'Order', title: x.item, detail: `${money(x.amount, ws.currency)}, ${x.app}`, run: () => ed.editOrder({ rec: x }) }));
    return out;
  }, [q, ws, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (i: number) => { const h = hits[i]; if (h) { close(); setTimeout(h.run); } };
  return (
    <Dialog label="Search" onClose={close} className="w-[min(620px,calc(100vw-32px))] sm:mt-[12vh]!">
      <label className="flex items-center gap-3 border-b border-line px-5">
        <Search size={19} className="flex-none text-gold" />
        <input autoFocus className="h-15 w-full bg-transparent text-[17px] outline-none" placeholder="Search records or jump to a page" aria-label="Search records or jump to a page" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(hits.length - 1, at + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)); }
            if (e.key === 'Enter') pick(at);
          }} />
        <IconButton icon={X} label="Close search" onClick={close} />
      </label>
      <ul className="max-h-[52dvh] overflow-y-auto p-2">
        {hits.map((h, i) => (
          <li key={i}><button type="button" onClick={() => pick(i)} onMouseEnter={() => setAt(i)} className={cx('flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left', i === at && 'bg-gold/14')}>
            <span className="w-16 flex-none text-[13px] text-mute">{h.kind}</span><span className="flex-1 truncate">{h.title}</span>{h.detail && <span className="flex-none text-sm text-mute">{h.detail}</span>}
          </button></li>
        ))}
        {!hits.length && <li className="px-3 py-8 text-center text-mute">Nothing matches “{q}”.</li>}
      </ul>
    </Dialog>
  );
};

export const Shell = ({ children }: { children: ReactNode }) => {
  const me = useMe()!, ws = useWs();
  const { palette, menu } = useUi();
  const { platform, saveFailed, tooLarge } = useStore();
  const { page, id } = useRoute();
  const allowed = useAllowed();
  const [hidden, setHidden] = useState('');
  const main = useRef<HTMLElement>(null);
  const unread = useMemo(() => buildNotices(ws).filter((n) => !ws.readNotifications.includes(n.id)).length, [ws]);
  const here = parent[page] ?? page;

  useEffect(() => { main.current?.scrollTo(0, 0); }, [page, id]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); useUi.setState((s) => ({ palette: !s.palette && !s.form && !s.confirm })); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const tabs = (['dashboard', 'planner', 'goals', 'finance', 'habits', 'projects', 'vault'].map((x) => NAV_ITEMS.find((i) => i.id === x)!)).filter(allowed).slice(0, 3);
  const [t1, t2, t3] = tabs;
  const TabLink = ({ i }: { i: NavItem }) => (
    <a href={'#' + i.id} aria-current={here === i.id ? 'page' : undefined} className={cx('flex flex-1 flex-col items-center justify-center gap-1 text-[13px]', here === i.id ? 'text-champagne' : 'text-mute')}><i.icon size={21} strokeWidth={1.7} />{i.label}</a>
  );
  return (
    <div className="flex h-full">
      <aside className="hidden w-[76px] flex-none flex-col border-r border-line bg-nav md:flex lg:w-[248px]">
        <a href="#dashboard" className="flex h-[72px] flex-none items-center px-5 max-lg:justify-center max-lg:px-0" aria-label="MARPEL LIFEOS dashboard"><span className="lg:hidden"><Mark size={36} /></span><span className="hidden lg:block"><Wordmark /></span></a>
        <div className="flex-1 overflow-y-auto px-3 pt-2 pb-6 [scrollbar-width:none]"><NavList rail /></div>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex h-[calc(64px+env(safe-area-inset-top))] flex-none items-center gap-2 border-b border-line bg-nav pt-[env(safe-area-inset-top)] pr-[max(12px,env(safe-area-inset-right))] pl-[max(16px,env(safe-area-inset-left))] md:h-[72px] md:px-6">
          <a href="#dashboard" className="md:hidden" aria-label="MARPEL LIFEOS dashboard"><Mark size={36} /></a>
          <button type="button" onClick={() => useUi.setState({ palette: true })} className="ml-1 flex h-11 max-w-md flex-1 items-center gap-3 rounded-[9px] border border-line bg-panel px-3.5 text-left text-mute transition-colors hover:border-edge md:ml-0">
            <Search size={17} /><span className="flex-1 truncate">Search</span><kbd className="hidden font-sans text-[13px] lg:block">Ctrl K</kbd>
          </button>
          <span className="flex-1 max-md:hidden" />
          <span className="max-md:hidden"><QuickAddMenu /></span>
          <a href="#notifications" className="icon-btn relative" aria-label={`Notifications, ${unread} unread`} title="Notifications"><Bell size={20} />{unread > 0 && <span className="absolute top-0.5 right-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[12px] font-bold text-ongold">{unread}</span>}</a>
          <a href="#profile" className="flex items-center gap-2.5 rounded-full lg:pr-1" aria-label="Your profile" title={me.name}><Avatar name={me.name} /></a>
          <span className="max-md:hidden"><IconButton icon={LogOut} label="Sign out" onClick={signOut} /></span>
        </header>
        <main ref={main} className="flex-1 overflow-x-clip overflow-y-auto overscroll-contain"><div className="px-4 pt-6 pb-28 md:px-6 md:pb-10 xl:px-9 xl:pt-8">
          {saveFailed && <p role="alert" className="mb-5 rounded-xl border border-bad/50 px-4 py-3 text-sm">{CLOUD ? 'Your latest changes are not saved yet. Keep this page open; LifeOS saves them when the connection returns.' : 'This browser is not letting LifeOS save. Your changes will be lost when you close or refresh the page.'}</p>}
          {tooLarge > 0 && <p role="alert" className="mb-5 rounded-xl border border-bad/50 px-4 py-3 text-sm">{tooLarge === 1 ? 'One record is' : `${tooLarge} records are`} too large to save, or your account is full. Shorten or remove what you added last.</p>}
          {platform.announcement && hidden !== platform.announcement && (
            <div className="mb-5 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/8 py-1.5 pr-2 pl-4"><p className="flex-1 text-sm">{platform.announcement}</p><IconButton icon={X} size={16} label="Hide announcement" onClick={() => setHidden(platform.announcement)} /></div>
          )}
          <div key={page + id}>{children}</div>
          </div>
        </main>
        <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 flex h-[calc(68px+env(safe-area-inset-bottom))] border-t border-line bg-nav pb-[env(safe-area-inset-bottom)] md:hidden">
          {t1 && <TabLink i={t1} />}{t2 && <TabLink i={t2} />}
          <div className="grid flex-1 place-items-center"><QuickAddMenu mobile /></div>
          {t3 && <TabLink i={t3} />}
          <button type="button" onClick={() => useUi.setState({ menu: true })} className="flex flex-1 flex-col items-center justify-center gap-1 text-[13px] text-mute"><Menu size={21} strokeWidth={1.7} />More</button>
        </nav>
      </div>
      {menu && (
        <Dialog label="Menu" onClose={() => useUi.setState({ menu: false })}>
          <div className="flex max-h-[84dvh] flex-col">
            <div className="flex items-center justify-between border-b border-line py-3 pr-3 pl-5"><Wordmark size={30} /><IconButton icon={X} label="Close menu" onClick={() => useUi.setState({ menu: false })} /></div>
            <div className="overflow-y-auto p-4 pb-[max(20px,env(safe-area-inset-bottom))]">
              <NavList />
              <button type="button" onClick={() => { useUi.setState({ menu: false }); signOut(); }} className="mt-4 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-soft"><LogOut size={18} />Sign out</button>
            </div>
          </div>
        </Dialog>
      )}
      {palette && <Palette />}
    </div>
  );
};
