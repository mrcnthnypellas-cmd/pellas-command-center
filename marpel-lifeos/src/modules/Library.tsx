/** A personal bookcase: covers or spines on wooden shelves, with reading progress. */
import { useState, type CSSProperties } from 'react';
import { BookOpen, Minus, Pencil, Plus, Star, X } from 'lucide-react';
import type { Book, BookStatus } from '@/types';
import { BOOK_STATUSES, isSample, libraryStats, moveBook, progress, sampleBooks, seedOf, setPage } from '@/lib/books';
import { addDays, fmtDate, fmtDay, today } from '@/lib/dates';
import { labelOf } from '@/data/options';
import { cx, plural } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { askConfirm, go, toast } from '@/state/ui';
import { Dialog } from '@/components/Overlays';
import { AddButton, Bar, Button, IconButton, SearchBox, Select, Tabs, opts } from '@/components/ui';
import { editBook, removeRecord } from './editors';

/* ---- covers ---- */
const CLOTH = [['#7d2e48', '#f3d9cf', '#d9a067'], ['#2f5548', '#f1e4cb', '#d8b26a'], ['#b9804f', '#fff3e2', '#6b3a2a'], ['#e7c3bb', '#5b2a35', '#a4495d'], ['#34415c', '#f0e3d3', '#d99b8b'], ['#ecdcc3', '#4a3226', '#b06a4c'], ['#a44f3c', '#fbe9d7', '#efc27f'], ['#8c9b83', '#fdf6ea', '#4b5b45'], ['#5c4a63', '#f2dfe0', '#cf9fa6']];
const cloth = (b: Book) => CLOTH[seedOf(b) % CLOTH.length];
/** Simple printed ornaments. The title is set below them. */
const ART = [
  (c: string) => <><circle cx="100" cy="205" r="46" fill={c} /><path d="M0 232q50-26 100 0t100 0v68H0z" fill={c} opacity=".45" /><path d="M0 256q50-22 100 0t100 0v44H0z" fill={c} opacity=".6" /></>,
  (c: string) => <g fill="none" stroke={c} strokeWidth="3" strokeLinecap="round"><path d="M100 284V166" />{[0, 1, 2, 3].map((i) => <g key={i} fill={c} stroke="none"><ellipse cx="80" cy={188 + i * 24} rx="20" ry="8" transform={`rotate(32 80 ${188 + i * 24})`} /><ellipse cx="120" cy={188 + i * 24} rx="20" ry="8" transform={`rotate(-32 120 ${188 + i * 24})`} /></g>)}<ellipse cx="100" cy="160" rx="8" ry="16" fill={c} stroke="none" /></g>,
  (c: string) => <g fill="none" stroke={c} strokeWidth="4">{[62, 48, 34, 20].map((r) => <path key={r} d={`M${100 - r} 284v-56a${r} ${r} 0 0 1 ${2 * r} 0v56`} />)}</g>,
  (c: string) => <><path d="M126 246a48 48 0 1 1-34-82 38 38 0 0 0 34 82z" fill={c} />{[[142, 176, 4], [158, 212, 3], [44, 180, 3], [140, 262, 3], [50, 262, 4]].map(([x, y, r]) => <circle key={x + '-' + y} cx={x} cy={y} r={r} fill={c} />)}</>,
  (c: string) => <g fill={c}>{[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx="100" cy="194" rx="14" ry="30" transform={`rotate(${a} 100 222)`} opacity=".85" />)}<circle cx="100" cy="222" r="11" fill="#fff" opacity=".7" /></g>,
];
const Cover = ({ b, className }: { b: Book; className?: string }) => {
  const [bg, ink, art] = cloth(b), own = b.cover.startsWith('data:image/');
  const longest = Math.max(...b.title.split(/\s+/).map((w) => w.length)), size = Math.min(15, 78 / Math.max(5.2, longest * 0.62), b.title.length > 24 ? 11.5 : 15);
  return (
    <span aria-hidden="true" className={cx('book-cover', className)} style={{ background: bg, color: ink }}>
      {own ? <img src={b.cover} alt="" loading="lazy" className="h-full w-full object-cover" /> : <>
        <svg viewBox="0 0 200 300" className="absolute inset-0 h-full w-full">{ART[(seedOf(b) >>> 5) % ART.length](art)}<rect x="10" y="10" width="180" height="280" fill="none" stroke={art} strokeWidth="1.5" opacity=".7" /></svg>
        <span className="absolute inset-x-[11%] top-[9%] text-center"><span className="font-book block leading-[1.08]" style={{ fontSize: size + 'cqw' }}>{b.title}</span><span className="mt-[4%] block text-[6.5cqw] leading-tight opacity-85">{b.author}</span></span>
      </>}
    </span>
  );
};

const Stars = ({ n, set }: { n: number; set?: (n: number) => void }) => set
  ? <span className="flex" role="group" aria-label="Your rating">{[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" aria-label={plural(i, 'star')} aria-pressed={n === i} onClick={() => set(n === i ? 0 : i)} className="grid h-10 w-9 place-items-center text-(--brass)"><Star size={21} strokeWidth={1.5} fill={i <= n ? 'currentColor' : 'none'} /></button>)}</span>
  : <span role="img" aria-label={`Rated ${n} of 5`} className="inline-flex gap-px">{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={11} strokeWidth={1.6} fill={i <= n ? 'currentColor' : 'none'} />)}</span>;

/* ---- changes ---- */
const save = (was: Book, next: Book) => {
  if (next === was) return;
  store().upsert('books', next);
  const text = next.status === was.status ? (next.page !== was.page ? `Page ${next.page}, ${progress(next)}%` : 'Saved') : next.status === 'finished' ? `You finished ${next.title}` : `Moved to ${labelOf(BOOK_STATUSES, next.status)}`;
  toast(text, () => store().upsert('books', was));
};

/* ---- one book ---- */
const Detail = ({ b, close }: { b: Book; close: () => void }) => {
  const [at, setAt] = useState<number | ''>(b.page);
  const move = (next: Book) => { save(b, next); setAt(next.page); };
  // A form closes when the address changes, so it opens after this dialog's address is gone.
  const edit = () => { window.addEventListener('hashchange', () => setTimeout(() => editBook({ rec: b })), { once: true }); close(); };
  const step = (d: number) => setAt(Math.min(b.pages, Math.max(0, (at || 0) + d)));
  return (
    <Dialog label={b.title} onClose={close} className="sheet w-[min(720px,calc(100vw-32px))] max-sm:w-full!">
      <div className="max-h-[88dvh] overflow-y-auto p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-7">
        <div className="float-right -mt-1.5 -mr-2"><IconButton icon={X} label="Close" onClick={close} /></div>
        <div className="flex gap-5 sm:gap-8">
          <Cover b={b} className="w-26 flex-none self-start sm:w-50" />
          <div className="flex-1">
            <h2 className="font-book text-[25px] leading-[1.12] sm:text-[32px]">{b.title}</h2>
            <p className="mt-1 text-soft">{b.author}</p>
            <p className="mt-0.5 text-sm text-mute">{b.genre}, {plural(b.pages, 'page')}</p>
            <div className="mt-4 max-sm:hidden"><Progress b={b} at={at} setAt={setAt} step={step} move={move} /></div>
          </div>
        </div>
        <div className="mt-5 sm:hidden"><Progress b={b} at={at} setAt={setAt} step={step} move={move} /></div>
        <div className="mt-6 grid gap-x-6 gap-y-4 border-t border-line pt-5 sm:grid-cols-2">
          <div><p className="mb-1.5 text-sm text-soft">Shelf</p><Select className="w-full" label="Shelf" value={b.status} onChange={(s) => move(moveBook(b, s as BookStatus))} options={BOOK_STATUSES} /></div>
          <div><p className="mb-0.5 text-sm text-soft">Your rating</p><Stars n={b.rating} set={(rating) => save(b, { ...b, rating })} /></div>
        </div>
        {b.finishedOn && <p className="mt-4 text-soft">Finished on {fmtDate(b.finishedOn)}</p>}
        {b.notes && <p className="mt-4 whitespace-pre-wrap text-soft">{b.notes}</p>}
        <div className="mt-6 flex justify-between gap-2"><Button kind="text" className="text-bad!" onClick={async () => { if (await removeRecord('books', b.id, b.title)) close(); }}>Delete</Button><Button icon={Pencil} onClick={edit}>Edit book</Button></div>
      </div>
    </Dialog>
  );
};
const Progress = ({ b, at, setAt, step, move }: { b: Book; at: number | ''; setAt: (n: number | '') => void; step: (d: number) => void; move: (b: Book) => void }) => (
  <form onSubmit={(e) => { e.preventDefault(); if (at !== '') move(setPage(b, at)); }}>
    <div className="mb-2 flex justify-between text-sm"><span>Page {b.page} of {b.pages}</span><span className="font-semibold">{progress(b)}%</span></div>
    <Bar thick value={progress(b)} color="var(--brass)" label={`${b.title} progress`} />
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <span className="flex items-center rounded-[9px] border border-edge bg-well">
        <IconButton icon={Minus} size={16} label="Ten pages back" onClick={() => step(-10)} />
        <input type="number" inputMode="numeric" min={0} max={b.pages} aria-label="Page you are on" value={at} onFocus={(e) => e.target.select()} onChange={(e) => setAt(e.target.value === '' ? '' : +e.target.value)} className="page-input h-10 w-16 bg-transparent text-center text-[16px]" />
        <IconButton icon={Plus} size={16} label="Ten pages forward" onClick={() => step(10)} />
      </span>
      <button type="submit" className="btn btn-gold">Save page</button>
      {b.status !== 'finished' && <Button onClick={() => move(moveBook(b, 'finished'))}>Finished it</Button>}
    </div>
  </form>
);

/* ---- shelves ---- */
const Candle = () => <svg aria-hidden="true" viewBox="0 0 34 74" className="ml-3 h-[74px] w-[34px] flex-none"><circle cx="17" cy="17" r="16" fill="#f4c677" opacity=".22" /><path d="M17 6c6 7 6 15 0 18-6-3-6-11 0-18z" fill="#f6c667" /><path d="M17 23v6" stroke="#4a3226" strokeWidth="1.5" /><rect x="8" y="28" width="18" height="46" rx="2" fill="#f7ead9" /><rect x="8" y="46" width="18" height="16" fill="#e3b9b0" /></svg>;

const Shelf = ({ title, status, books, look, open }: { title: string; status: BookStatus; books: Book[]; look: string; open: (id: string) => void }) => (
  <section aria-label={title} className="px-4 pt-5 pb-2 sm:px-7">
    <div className="mb-1 flex items-center justify-between gap-3">
      <h2 className="case-tag">{title} <span className="ml-1.5 opacity-75">{books.length}</span></h2>
      <button type="button" onClick={() => editBook({ preset: { status } })} aria-label={`Add a book to ${title}`} className="case-add"><Plus size={16} />Add</button>
    </div>
    <ul className={cx('shelf', look === 'spines' ? 'shelf-spines' : status === 'want' && 'shelf-short')}>
      {books.map((b) => { const s = seedOf(b), [bg, ink, art] = cloth(b), note = b.status === 'finished' ? (b.finishedOn ? `Finished ${fmtDate(b.finishedOn)}` : 'Finished') : b.status === 'want' ? '' : `${labelOf(BOOK_STATUSES, b.status)}, ${progress(b)}%`; return (
        <li key={b.id} className="shelf-item">
          {look === 'spines'
            ? <button type="button" title={`${b.title}, ${b.author}`} aria-label={`${b.title}, ${b.author}`} onClick={() => open(b.id)} className="spine" style={{ background: `linear-gradient(90deg,#0004,#fff2 18%,#fff0 45%,#0003), ${bg}`, color: ink, width: Math.min(58, Math.max(30, 22 + b.pages / 17)), height: 158 + (s % 5) * 9, '--band': art } as CSSProperties}><span>{b.title}</span></button>
            : <button type="button" aria-label={`${b.title}, ${b.author}${note && `. ${note}`}`} onClick={() => open(b.id)} className="shelf-book">
                <span className="stand"><Cover b={b} className={['w-full', 'w-[96%]', 'w-[92%]'][s % 3]} /></span>
                <span className="caption"><span className="line-clamp-2 text-[14px] leading-[1.2] font-medium text-[#f7ebdd]">{b.title}</span><span className="block truncate text-[13px] leading-snug text-[#cdb7a5]">{b.author}</span>
                  {b.status === 'finished' ? <span className="flex flex-wrap items-center gap-x-1.5 text-[13px] leading-snug text-[#e0b978]">{b.finishedOn && fmtDay(b.finishedOn) + ', ' + b.finishedOn.slice(0, 4)}{b.rating > 0 && <Stars n={b.rating} />}</span> : note && <span className="block text-[13px] leading-snug text-[#e0b978]">{note}</span>}
                </span>
              </button>}
        </li>); })}
      {!books.length ? <li className="shelf-item"><button type="button" onClick={() => editBook({ preset: { status } })} className="slot"><Plus size={20} />Place a book here</button></li> : look === 'spines' && <li aria-hidden="true" className="shelf-item"><Candle /></li>}
    </ul>
  </section>
);

export const Library = ({ id }: { id: string }) => {
  const ws = useWs(), books = ws.books, s = libraryStats(books);
  const [q, setQ] = useState(''), [genre, setGenre] = useState(''), [status, setStatus] = useState(''), [look, setLook] = useState<'covers' | 'spines'>('covers');
  const open = (x: string) => go('library--' + x), close = () => go('library'), shown = books.find((b) => b.id === id);
  const filtered = !!(q.trim() || genre || status);
  const list = books.filter((b) => (!genre || b.genre === genre) && (!status || b.status === status) && `${b.title} ${b.author}`.toLowerCase().includes(q.trim().toLowerCase()));
  const on = (...xs: BookStatus[]) => list.filter((b) => xs.includes(b.status));
  const reading = on('reading'), year = today().slice(0, 4), done = books.filter((b) => b.finishedOn.startsWith(year)).length, samples = books.filter(isSample);
  const shelves: [string, BookStatus, Book[]][] = [['Want to Read', 'want', on('want')], ['Finished Books', 'finished', on('finished').sort((a, b) => b.finishedOn.localeCompare(a.finishedOn))], ['On Hold / DNF', 'hold', on('hold', 'dnf')]];
  const clearSamples = async () => {
    if (!(await askConfirm('Remove the sample books?', 'Books you added yourself stay on your shelves.', 'Remove'))) return;
    store().patch((w) => ({ books: w.books.filter((b) => !isSample(b)) }));
    toast('Sample books removed', () => store().patch((w) => ({ books: [...w.books, ...samples] })));
  };
  return (
    <div className="library library-tones">
      <div className="library-sky" aria-hidden="true" />
      <div className="relative mx-auto max-w-[1320px] space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-2 sm:pt-6">
          <div><h1 className="font-book text-[44px] leading-none sm:text-[60px]">Library</h1><p className="mt-2 text-soft">{books.length ? `${done} finished in ${year}. ${s.read.toLocaleString('en-US')} pages read so far.` : 'Your own shelves, ready for the first book.'}</p></div>
          <AddButton onClick={() => editBook()}>Add a book</AddButton>
        </header>

        {!books.length ? (
          <div className="panel flex flex-col items-center gap-2 px-5 py-12 text-center"><BookOpen size={30} strokeWidth={1.3} className="text-gold" /><h2 className="font-book text-[26px]">Start your bookcase</h2><p className="max-w-sm text-soft">Add a book you are reading, or fill the shelves with sample books first to see how it looks.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2"><AddButton onClick={() => editBook()}>Add a book</AddButton><Button onClick={() => { const add = sampleBooks((n) => addDays(today(), n)); store().patch((w) => ({ books: [...w.books, ...add] })); toast('Sample books added'); }}>Use sample books</Button></div></div>
        ) : (<>
          <div className="flex flex-wrap gap-2"><SearchBox value={q} onChange={setQ} placeholder="Search title or author" />
            <Select label="Genre" value={genre} onChange={setGenre} options={[{ value: '', label: 'All genres' }, ...opts([...new Set(books.map((b) => b.genre))].sort())]} />
            <Select label="Reading status" value={status} onChange={setStatus} options={[{ value: '', label: 'All shelves' }, ...BOOK_STATUSES]} />
            <Tabs label="Shelf view" value={look} onChange={setLook} options={[{ value: 'covers', label: 'Covers' }, { value: 'spines', label: 'Spines' }]} /></div>

          {(reading.length > 0 || !filtered) && <section aria-label="Currently Reading">
            <h2 className="font-book mb-3 text-[24px]">Currently Reading</h2>
            {reading.length ? <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{reading.map((b) => (
              <li key={b.id} className="panel flex gap-5 p-4 sm:p-5">
                <button type="button" aria-label={`Open ${b.title}`} onClick={() => open(b.id)} className="w-28 flex-none self-start sm:w-32"><Cover b={b} className="w-full" /></button>
                <div className="flex flex-1 flex-col"><h3 className="font-book text-[21px] leading-[1.15]">{b.title}</h3><p className="mt-1 text-sm text-soft">{b.author}</p>
                  <div className="mt-auto pt-3"><p className="mb-2 flex justify-between gap-2 text-sm"><span><b className="font-semibold">{b.page}</b> of {b.pages} pages</span><b className="font-semibold">{progress(b)}%</b></p><Bar value={progress(b)} color="var(--brass)" label={`${b.title} progress`} /></div>
                  <button type="button" onClick={() => open(b.id)} aria-label={`Continue reading ${b.title}`} className="btn btn-soft mt-4 self-start">Continue Reading</button></div>
              </li>))}</ul> : <p className="panel p-5 text-soft">Nothing open right now. Pick one from your shelves, or <button type="button" className="text-champagne underline underline-offset-4" onClick={() => editBook({ preset: { status: 'reading' } })}>add what you are reading</button>.</p>}
          </section>}

          {shelves.some((x) => x[2].length) || !filtered ? <div className="bookcase">{shelves.filter((x) => x[2].length || !filtered).map(([title, st, xs]) => <Shelf key={st} title={title} status={st} books={xs} look={look} open={open} />)}</div>
            : !reading.length && <p className="panel p-8 text-center text-soft">No books match. <button type="button" className="text-champagne underline underline-offset-4" onClick={() => { setQ(''); setGenre(''); setStatus(''); }}>Show all books</button></p>}

          <section aria-label="Reading statistics">
            <h2 className="font-book mb-3 text-[24px]">Your reading</h2>
            <div className="panel p-5 sm:p-6">
              <dl className="grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">{([['Books in my library', s.total], ['Currently reading', s.reading], ['Finished', s.finished], ['Want to read', s.want], ['Pages read', s.read]] as const).map(([k, v]) => <div key={k} className="flex flex-col-reverse"><dt className="text-sm text-soft">{k}</dt><dd className="font-book text-[34px] leading-tight">{v.toLocaleString('en-US')}</dd></div>)}</dl>
              <div className="mt-6 border-t border-line pt-5"><p className="mb-2 flex justify-between gap-3 text-sm"><span>Overall reading progress</span><span><b className="font-semibold">{s.overall}%</b> of {s.all.toLocaleString('en-US')} pages</span></p><Bar thick value={s.overall} color="var(--brass)" label="Overall reading progress" /></div>
            </div>
          </section>
          {samples.length > 0 && <p className="text-sm text-soft">{plural(samples.length, 'book')} here {samples.length === 1 ? 'is a sample' : 'are samples'}. <button type="button" className="text-champagne underline underline-offset-4" onClick={clearSamples}>Remove the samples</button></p>}
        </>)}
      </div>
      {shown && <Detail key={shown.id} b={shown} close={close} />}
    </div>
  );
};
