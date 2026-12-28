import { useState } from 'react';
import { BookOpen, Star } from 'lucide-react';
import type { Note } from '@/types';
import { NOTE_CATEGORIES } from '@/data/options';
import { fmtDate, stampDay } from '@/lib/dates';
import { cx } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { AddButton, Empty, EditDelete, Page, Panel, SearchBox, Select, opts } from '@/components/ui';
import { editNote, removeRecord } from './editors';

export const Vault = () => {
  const ws = useWs();
  const [q, setQ] = useState(''), [cat, setCat] = useState(''), [tag, setTag] = useState(''), [fav, setFav] = useState(false), [sort, setSort] = useState('updatedAt'), [openId, setOpen] = useState('');
  const tags = [...new Set(ws.notes.flatMap((n) => n.tags))].sort();
  const list = ws.notes.filter((n) => (!cat || n.category === cat) && (!tag || n.tags.includes(tag)) && (!fav || n.favorite) && `${n.title} ${n.body} ${n.tags.join(' ')} ${n.category}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (sort === 'title' ? a.title.localeCompare(b.title) : b[sort as 'updatedAt'].localeCompare(a[sort as 'updatedAt'])));
  const cur = list.find((n) => n.id === openId) ?? list[0];
  const star = (n: Note) => store().upsert('notes', { ...n, favorite: !n.favorite });
  return (
    <Page title="Knowledge vault" sub={`${ws.notes.length} notes, ${ws.notes.filter((n) => n.favorite).length} favorites`} actions={<AddButton onClick={() => editNote({ preset: cat ? { category: cat } : undefined })}>Add note</AddButton>}>
      <div className="flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search titles, text and tags" />
        <Select label="Category" value={cat} onChange={setCat} options={[{ value: '', label: 'All categories' }, ...opts(NOTE_CATEGORIES)]} />
        <Select label="Sort" value={sort} onChange={setSort} options={[{ value: 'updatedAt', label: 'Recently updated' }, { value: 'createdAt', label: 'Recently created' }, { value: 'title', label: 'Title' }]} />
        <button type="button" aria-pressed={fav} onClick={() => setFav(!fav)} className={cx('btn btn-line', fav && 'border-gold! text-champagne!')}><Star size={16} fill={fav ? 'currentColor' : 'none'} />Favorites</button>
      </div>
      {tags.length > 0 && <div className="scroll-x flex gap-2 pb-1">{tags.map((t) => <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? '' : t)} className={cx('min-h-9 flex-none rounded-full border px-3.5 text-sm transition-colors', tag === t ? 'border-gold bg-gold/15 text-champagne' : 'border-line text-soft hover:border-edge')}>{t}</button>)}</div>}
      {!cur ? <Panel><Empty icon={BookOpen} title={ws.notes.length ? 'No notes match' : 'Your vault is empty'} body={ws.notes.length ? 'Try fewer filters or another word.' : 'Save ideas, lessons and references so you can find them again.'} action={!ws.notes.length && <AddButton onClick={() => editNote()}>Add note</AddButton>} /></Panel> : (
        <div className="grid items-start gap-5 lg:grid-cols-[380px_1fr]">
          <Panel flush className="pt-2"><ul>{list.map((n) => (
            <li key={n.id} className={cx('border-line not-first:border-t', cur.id === n.id && 'lg:bg-gold/10')}>
              <button type="button" onClick={() => setOpen(n.id)} aria-expanded={cur.id === n.id} className="row-hover block w-full px-5 py-3 text-left"><span className="flex items-start gap-2"><span className="flex-1 font-medium leading-snug">{n.title}</span>{n.favorite && <Star size={15} className="mt-1 flex-none text-gold" fill="currentColor" aria-label="Favorite" />}</span><span className="mt-0.5 line-clamp-1 text-sm text-mute">{n.body}</span><span className="mt-1 block text-[13px] text-mute">{n.category} · {fmtDate(stampDay(n.updatedAt))}</span></button>
              {openId === n.id && <div className="px-5 pb-4 lg:hidden"><Reader n={n} star={star} /></div>}
            </li>))}</ul></Panel>
          <article className="panel sticky top-0 p-7 max-lg:hidden"><Reader n={cur} star={star} /></article>
        </div>
      )}
    </Page>
  );
};
const Reader = ({ n, star }: { n: Note; star: (n: Note) => void }) => (<>
  <div className="flex items-start justify-between gap-3"><h2 className="font-display text-[26px] leading-tight max-lg:sr-only">{n.title}</h2><span className="flex"><button type="button" aria-pressed={n.favorite} aria-label={n.favorite ? 'Remove from favorites' : 'Add to favorites'} onClick={() => star(n)} className={cx('icon-btn', n.favorite && 'text-gold!')}><Star size={18} fill={n.favorite ? 'currentColor' : 'none'} /></button><EditDelete name={n.title} onEdit={() => editNote({ rec: n })} onDelete={() => removeRecord('notes', n.id, n.title)} /></span></div>
  <p className="mt-2 text-sm text-mute">{n.category}. Created {fmtDate(stampDay(n.createdAt))}, updated {fmtDate(stampDay(n.updatedAt))}{n.tags.length > 0 && `. Tags: ${n.tags.join(', ')}`}</p>
  <p className="mt-5 max-w-[66ch] text-[16.5px] leading-relaxed break-words whitespace-pre-wrap">{n.body}</p>
</>);
