/** A personal wishlist: things to want, save for and buy, with the purchased ones kept as a collection. */
import { useState, type CSSProperties } from 'react';
import { BookOpen, ExternalLink, Heart, HeartPulse, House, Laptop, Lock, Pencil, Plane, ShoppingBag, Sparkles, Tags, Target, Trash2, Undo2, X, type LucideIcon } from 'lucide-react';
import type { Wish, WishStatus } from '@/types';
import { buy, categoriesOf, categoryOf, pictureOf, savings, sortWishes, unbuy, webLink, WISH_CATEGORIES, WISH_PRIORITIES, WISH_SORTS, WISH_STATUSES, wishStats, type WishSort } from '@/lib/wishes';
import { fmtDate, stampDay, today } from '@/lib/dates';
import { labelOf } from '@/data/options';
import { cx, money, plural } from '@/lib/util';
import { store, useMe, useWs } from '@/state/store';
import { canUseModule } from '@/services/access';
import { askConfirm, toast } from '@/state/ui';
import { Dialog } from '@/components/Overlays';
import { AddButton, Bar, Button, EditDelete, IconButton, QuickAdd, SearchBox, Select, Tabs, Tag } from '@/components/ui';
import { addWishCategory, chooseDreams, editSavings, editWish, editWishCategory, removeWish, saveWish } from './editors';

const save = (w: Wish) => store().upsert('wishes', w);
const ART: Record<string, [LucideIcon, string]> = {
  'Beauty & Skincare': [Sparkles, '#f3d9d3'], 'Fashion & Accessories': [ShoppingBag, '#ecdccb'], 'Technology & Gadgets': [Laptop, '#e4dcd6'], 'Books & Learning': [BookOpen, '#ead7c4'],
  'Home & Lifestyle': [House, '#e9dfcf'], 'Travel & Experiences': [Plane, '#e6d8dc'], 'Health & Wellness': [HeartPulse, '#e1e0d0'], 'Personal Goals': [Target, '#efdcc9'],
};

const Picture = ({ w, className }: { w: Wish; className?: string }) => {
  const src = pictureOf(w.image), [broken, setBroken] = useState(''), [I, tint] = ART[w.category] ?? [Heart, '#eedad3'];
  return src && broken !== src
    ? <img src={src} alt={w.name} loading="lazy" onError={() => setBroken(src)} className={cx('wish-pic bg-white object-cover', className)} />
    : <span aria-hidden="true" className={cx('wish-pic grid place-items-center', className)} style={{ background: `radial-gradient(70% 60% at 50% 42%, #fffaf6, ${tint})` }}><I size={54} strokeWidth={0.9} className="text-gold/70" /></span>;
};
const Saved = ({ w }: { w: Wish }) => {
  const s = savings(w);
  return (
    <div>
      <p className="mb-1.5 flex justify-between gap-2 text-sm"><span>{money(w.saved, w.currency)} saved</span><b className="font-semibold">{s.pct}%</b></p>
      <Bar value={s.pct} color="var(--brass)" label={`Savings for ${w.name}`} />
      <p className="mt-1.5 text-sm text-soft">{s.left ? `${money(s.left, w.currency)} left of ${money(w.price, w.currency)}` : 'Fully saved. Ready when you are.'}</p>
    </div>
  );
};
const HeartButton = ({ w }: { w: Wish }) => (
  <button type="button" aria-pressed={w.favorite} aria-label={`Favourite ${w.name}`} title="Favourite" onClick={() => save({ ...w, favorite: !w.favorite })} className="wish-heart"><Heart size={19} strokeWidth={1.6} fill={w.favorite ? 'currentColor' : 'none'} /></button>
);
const undoBuy = (w: Wish) => { saveWish(unbuy(w)); toast(`${w.name} is back on your wishlist`, () => saveWish(w)); };
const setDream = (w: Wish) => { save({ ...w, dream: !w.dream }); toast(w.dream ? 'Removed from Dream Purchases' : 'Added to Dream Purchases'); };

const Notes = ({ text }: { text: string }) => {
  const [all, setAll] = useState(false);
  return <button type="button" aria-expanded={all} title={all ? 'Show less' : 'Show the whole note'} onClick={() => setAll(!all)} className={cx('block w-full text-left text-sm whitespace-pre-wrap text-soft italic', !all && 'line-clamp-2')}>{text}</button>;
};

const Card = ({ w, category, onBuy }: { w: Wish; category: string; onBuy: () => void }) => {
  const bought = w.status === 'purchased', link = webLink(w.url);
  return (
    <li className="panel flex flex-col overflow-hidden">
      <div className="relative"><Picture w={w} className={cx('w-full sm:aspect-[5/4]', w.image ? 'aspect-square' : 'aspect-[2/1]')} /><HeartButton w={w} /></div>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div>
          <p className="text-sm text-soft">{category}{w.store && ` · ${w.store}`}</p>
          <h3 className="font-book mt-1 text-[21px] leading-[1.18] break-words">{w.name}</h3>
          {!bought && <p className="mt-1.5 text-[17px] font-medium">{w.price ? money(w.price, w.currency) : <span className="text-base font-normal text-mute">No price yet</span>}</p>}
        </div>
        {bought ? (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-soft">Paid</dt><dd className="text-[17px] font-medium">{money(w.actual, w.currency)}</dd></div>
            <div><dt className="text-soft">Estimated</dt><dd className="text-[17px]">{w.price ? money(w.price, w.currency) : 'None'}</dd></div>
          </dl>
        ) : <p className="flex flex-wrap gap-1.5"><Tag tone={w.priority === 'high' ? 'gold' : 'neutral'}>{labelOf(WISH_PRIORITIES, w.priority)} priority</Tag><Tag>{labelOf(WISH_STATUSES, w.status)}</Tag></p>}
        {w.status === 'saving' && <div><Saved w={w} /><Button className="mt-3 w-full" onClick={() => editSavings(w)} aria-label={`Update savings for ${w.name}`}>Update savings</Button></div>}
        {w.notes && <Notes text={w.notes} />}
        <p className="mt-auto text-sm text-mute">{bought ? `Bought ${fmtDate(w.purchasedOn)}` : <>Added {fmtDate(stampDay(w.createdAt))}{w.targetDate && <><br />Target {fmtDate(w.targetDate)}</>}</>}</p>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2 border-t border-line pt-3">
          {bought ? <Button icon={Undo2} onClick={() => undoBuy(w)} aria-label={`Undo purchase of ${w.name}`}>Undo purchase</Button>
            : <button type="button" onClick={onBuy} aria-label={`Bought it: ${w.name}`} className="btn btn-soft"><Heart size={16} />Bought It!</button>}
          <span className="-mr-2 ml-auto flex">
            {link && <a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Open the shop page of ${w.name}`} title="Open shop page" className="icon-btn"><ExternalLink size={16} /></a>}
            {!bought && <IconButton icon={Sparkles} size={16} aria-pressed={w.dream} label={w.dream ? `Remove ${w.name} from Dream Purchases` : `Add ${w.name} to Dream Purchases`} onClick={() => setDream(w)} className={w.dream ? 'bg-chip text-champagne!' : ''} />}
            <IconButton icon={Pencil} size={16} label={`Edit ${w.name}`} onClick={() => editWish({ rec: w })} />
            <IconButton icon={Trash2} size={16} label={`Delete ${w.name}`} onClick={() => removeWish(w)} />
          </span>
        </div>
      </div>
    </li>
  );
};

/* ---- buying ---- */
const SHAPES = ['M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.400-7 10-7 10z', 'M12 3c.8 5.500 3.500 8.200 9 9-5.500.8-8.200 3.500-9 9-.8-5.500-3.500-8.200-9-9 5.500-.8 8.200-3.500 9-9z', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'];
const Sparkle = () => {
  const [bits] = useState(() => Array.from({ length: 26 }, (_, i) => ({ d: SHAPES[i % 3], c: ['#c98a97', '#d6ad68', '#e7c3bb', '#a4495d'][i % 4], x: Math.random() * 100, s: 9 + Math.random() * 11, t: Math.random() * 0.9, v: 2.4 + Math.random() * 1.6, r: Math.random() * 200 - 100 })));
  return <div className="wish-bits" aria-hidden="true">{bits.map((b, i) => <svg key={i} viewBox="0 0 24 24" width={b.s} height={b.s} fill={b.c} style={{ left: `${b.x}%`, animationDelay: `${b.t}s`, animationDuration: `${b.v}s`, '--r': `${b.r}deg` } as CSSProperties}><path d={b.d} /></svg>)}</div>;
};
const BuyDialog = ({ w, close, see }: { w: Wish; close: () => void; see: () => void }) => {
  const [paid, setPaid] = useState(w.price ? String(w.price) : ''), [on, setOn] = useState(today()), [done, setDone] = useState(false), [err, setErr] = useState('');
  const me = useMe()!, cur = useWs().currency;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(paid);
    if (paid.trim() === '' || !Number.isFinite(n) || n < 0) return setErr('Enter the price you paid. Use 0 if it was a gift.');
    if (!on) return setErr('Choose the purchase date.');
    saveWish(buy(w, Math.round(n * 100) / 100, on));
    setDone(true);
  };
  return (
    <Dialog label={done ? 'Purchased' : 'Bought it'} onClose={close} className="w-[min(460px,calc(100vw-32px))]">
      <div className="relative max-h-[88dvh] overflow-x-hidden overflow-y-auto p-6 pb-[max(24px,env(safe-area-inset-bottom))] text-center sm:p-8">
        {done && <Sparkle />}
        <Picture w={w} className="mx-auto h-32 w-32 rounded-2xl" />
        <p className="mt-3 text-soft">{w.name}</p>
        {done ? (<div role="status">
          <h2 className="font-book mx-auto mt-3 max-w-[16em] text-[25px] leading-[1.22]">One less thing on the wishlist, one more little dream fulfilled. ♡</h2>
          <div className="mt-6 flex flex-wrap justify-center gap-2"><Button kind="gold" autoFocus onClick={see}>See my purchases</Button><Button onClick={close}>Close</Button></div>
          <Button kind="text" className="mt-2" onClick={() => { saveWish(w); toast(`${w.name} is back on your wishlist`); close(); }}>Undo purchase</Button>
        </div>) : (<>
          <h2 className="font-book mt-3 text-[27px] leading-tight">Yay! A little dream came true! ♡</h2>
          <form noValidate onSubmit={submit} className="mt-5 text-left">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label htmlFor="paid" className="mb-1.5 block text-sm text-soft">Actual price ({w.currency})</label><input id="paid" type="number" inputMode="decimal" min={0} step="any" className="field" value={paid} onChange={(e) => { setPaid(e.target.value); setErr(''); }} /></div>
              <div><label htmlFor="paid-on" className="mb-1.5 block text-sm text-soft">Purchase date</label><input id="paid-on" type="date" className="field" value={on} onChange={(e) => { setOn(e.target.value); setErr(''); }} /></div>
            </div>
            {canUseModule(me, 'finance') && <p className="mt-3 text-sm text-soft">{w.currency === cur ? 'This is also recorded as a Shopping expense in Finance.' : `Finance uses ${cur}, so this ${w.currency} purchase is not recorded there. You can add it yourself in ${cur}.`}</p>}
            {err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}
            <div className="mt-6 flex justify-end gap-2"><Button onClick={close}>Not yet</Button><button type="submit" className="btn btn-gold">Move to Purchased</button></div>
          </form>
        </>)}
      </div>
    </Dialog>
  );
};

const Categories = ({ close }: { close: () => void }) => {
  const { wishes, wishCategories: mine } = useWs(), [err, setErr] = useState('');
  const count = (id: string) => wishes.filter((w) => categoryOf(w, mine) === id).length;
  const remove = async (id: string, name: string) => {
    const n = count(id), rec = mine.find((c) => c.id === id)!;
    if (!(await askConfirm(`Delete “${name}”?`, n ? `${plural(n, 'item')} will move to Other. Nothing else about ${n === 1 ? 'it' : 'them'} changes.` : 'No items use this category.'))) return;
    store().remove('wishCategories', id);
    toast('Category deleted', () => store().patch((w) => ({ wishCategories: [...w.wishCategories, rec] })));
  };
  return (
    <Dialog label="Wishlist categories" onClose={close} className="w-[min(480px,calc(100vw-32px))]">
      <div className="max-h-[88dvh] overflow-y-auto p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6">
        <div className="mb-3 flex items-center justify-between"><h2 className="font-book text-[25px]">Categories</h2><IconButton icon={X} label="Close" onClick={close} /></div>
        <QuickAdd placeholder="New category name" onAdd={(v) => setErr(addWishCategory(v) ? '' : `You already have “${v}”.`)} />
        {err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}
        <ul className="mt-4 divide-y divide-line">
          {mine.map((c) => <li key={c.id} className="flex min-h-12 items-center gap-3"><span className="flex-1 break-words">{c.name}</span><span className="text-sm text-mute">{count(c.id)}</span><EditDelete name={c.name} onEdit={() => editWishCategory(c)} onDelete={() => remove(c.id, c.name)} /></li>)}
          {WISH_CATEGORIES.map((c) => <li key={c} className="flex min-h-12 items-center gap-3"><span className="flex-1">{c}</span><span className="text-sm text-mute">{count(c)}</span><span className="grid h-10 w-20 place-items-center text-mute" title="Standard category"><Lock size={15} aria-label="Standard category" /></span></li>)}
        </ul>
      </div>
    </Dialog>
  );
};

type Tab = 'all' | 'favourites' | 'saving' | 'purchased';
const NONE: Record<Tab, [string, string]> = {
  all: ['Your wishlist is waiting', 'Add the first thing you are dreaming of, big or small.'],
  favourites: ['No favourites yet', 'Tap the heart on anything you love most and it will gather here.'],
  saving: ['Nothing to save for yet', 'Set an item’s status to Saving for, and watch the amount grow here.'],
  purchased: ['Your first little dream is on its way', 'When you buy something, tap Bought It! and it will be kept here.'],
};

export const Wishlist = () => {
  const ws = useWs(), cur = ws.currency, all = ws.wishes, custom = ws.wishCategories, s = wishStats(all, cur);
  const [tab, setTab] = useState<Tab>('all'), [q, setQ] = useState(''), [cat, setCat] = useState(''), [prio, setPrio] = useState(''), [status, setStatus] = useState(''), [sort, setSort] = useState<WishSort>('newest');
  const [buying, setBuying] = useState<Wish | null>(null), [cats, setCats] = useState(false);
  const options = categoriesOf(custom), chosen = options.some((o) => o.value === cat) ? cat : '', fixed = tab === 'saving' || tab === 'purchased';
  const filtered = !!(q.trim() || chosen || prio || (status && !fixed));
  const inTab = all.filter((w) => (tab === 'purchased') === (w.status === 'purchased') && (tab !== 'favourites' || w.favorite) && (tab !== 'saving' || w.status === 'saving'));
  const list = sortWishes(inTab.filter((w) => (!chosen || categoryOf(w, custom) === chosen) && (!prio || w.priority === prio) && (!status || fixed || w.status === status) && w.name.toLowerCase().includes(q.trim().toLowerCase())), sort, cur);
  const dreams = all.filter((w) => w.dream && w.status !== 'purchased'), active = all.some((w) => w.status !== 'purchased');
  const clear = () => { setQ(''); setCat(''); setPrio(''); setStatus(''); };
  const show = (t: Tab) => { setTab(t); setStatus(''); };
  const figures = tab === 'purchased'
    ? [['Purchased', s.bought], ['Actually spent', s.spent], ['Estimated value', s.boughtValue]]
    : [['Items on my wishlist', s.active], ['Estimated value', s.value], ['Saving for', s.saving], ['Purchased', s.bought], ['Actually spent', s.spent]];
  return (
    <div className="library library-tones wishlist">
      <div className="relative mx-auto max-w-[1320px] space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-2 sm:pt-5">
          <div><h1 className="font-book flex items-center gap-3 text-[44px] leading-none sm:text-[60px]">Wishlist<Heart aria-hidden="true" size={30} strokeWidth={0} className="mt-2 fill-[#b9788a]" /></h1><p className="mt-2.5 text-soft">A little collection of things I’m dreaming of.</p></div>
          <AddButton onClick={() => editWish()}>Add to Wishlist</AddButton>
        </header>

        <dl aria-label="Summary" className={cx('panel grid grid-cols-2 gap-x-5 gap-y-5 p-5 sm:p-6', tab === 'purchased' ? 'sm:grid-cols-3' : 'sm:grid-cols-3 lg:grid-cols-5')}>{figures.map(([k, v], i) => <div key={k} className={cx('flex flex-col-reverse justify-end', i === 0 && 'max-sm:col-span-2')}><dt className="text-sm text-soft">{k}</dt><dd className={cx('font-book leading-tight break-words', String(v).length > 11 ? 'text-[21px]' : 'text-[30px]')}>{v}</dd></div>)}</dl>

        <p className="wish-motto font-book">Dream it. Plan for it. Work for it. Eventually, own it. ♡</p>

        <div className="flex flex-wrap items-center justify-between gap-2"><Tabs label="Wishlist view" value={tab} onChange={show} options={[{ value: 'all', label: 'All Items' }, { value: 'favourites', label: 'Favourites ♡' }, { value: 'saving', label: 'Saving For' }, { value: 'purchased', label: 'Purchased' }]} /><Button icon={Tags} onClick={() => setCats(true)}>Categories</Button></div>
        {all.length > 0 && <div className="flex flex-wrap gap-2 max-sm:[&>select]:flex-1 max-sm:[&>select]:basis-[45%]">
          <SearchBox value={q} onChange={setQ} placeholder="Search items" />
          <Select label="Category" value={chosen} onChange={setCat} options={[{ value: '', label: 'All categories' }, ...options]} />
          <Select label="Priority" value={prio} onChange={setPrio} options={[{ value: '', label: 'Any priority' }, ...WISH_PRIORITIES]} />
          {!fixed && <Select label="Status" value={status} onChange={(v) => (v === 'purchased' ? show('purchased') : setStatus(v as WishStatus | ''))} options={[{ value: '', label: 'Any status' }, ...WISH_STATUSES]} />}
          <Select label="Sort by" value={sort} onChange={(v) => setSort(v as WishSort)} options={WISH_SORTS} />
        </div>}

        {list.length ? <ul aria-label="Items" className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 2xl:grid-cols-4">{list.map((w) => <Card key={w.id} w={w} category={options.find((o) => o.value === categoryOf(w, custom))!.label} onBuy={() => setBuying(w)} />)}</ul>
          : filtered && inTab.length ? <p className="panel p-8 text-center text-soft">No items match. <button type="button" className="text-champagne underline underline-offset-4" onClick={clear}>Show all</button></p>
          : <div className="panel flex flex-col items-center gap-2 px-5 py-12 text-center"><Heart size={30} strokeWidth={1.2} className="text-gold" /><h2 className="font-book text-[26px]">{NONE[tab][0]}</h2><p className="max-w-sm text-soft">{NONE[tab][1]}</p>{tab !== 'purchased' && tab !== 'favourites' && <div className="mt-4"><Button onClick={() => editWish({ preset: { status: tab === 'saving' ? 'saving' : 'wanted' } })}>{tab === 'saving' ? 'Save for something' : 'Add your first wish'}</Button></div>}</div>}

        {active && tab !== 'purchased' && <section aria-label="Dream Purchases" className="dreams">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-book text-[30px] leading-tight sm:text-[36px]">Dream Purchases</h2><p className="mt-1 text-soft">The special ones, worth waiting for.</p></div><Button onClick={chooseDreams}>Choose from my wishlist</Button></div>
          {dreams.length ? <ul className="dream-row">{dreams.map((w) => (
            <li key={w.id} className="flex flex-col"><button type="button" onClick={() => editWish({ rec: w })} aria-label={`Open ${w.name}`} className="block"><Picture w={w} className="dream-pic" /></button>
              <h3 className="font-book mt-3 text-[22px] leading-[1.15] break-words">{w.name}</h3>
              <p className="mt-1 mb-3 text-soft">{w.price ? money(w.price, w.currency) : 'No price yet'}{w.targetDate && `, by ${fmtDate(w.targetDate)}`}</p>
              {w.status === 'saving' && <div className="mt-auto"><Saved w={w} /></div>}</li>))}</ul>
            : <p className="mt-5 text-soft">Nothing here yet. Tap the sparkle on any item, or choose from your wishlist.</p>}
        </section>}
      </div>
      {buying && <BuyDialog w={buying} close={() => setBuying(null)} see={() => { setBuying(null); clear(); show('purchased'); }} />}
      {cats && <Categories close={() => setCats(false)} />}
    </div>
  );
};
