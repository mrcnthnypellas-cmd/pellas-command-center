import type { Book, BookStatus } from '@/types';
import { today } from './dates';
import { clamp, pct, sum } from './util';

export const BOOK_STATUSES: { value: BookStatus; label: string }[] = [
  { value: 'reading', label: 'Currently reading' },
  { value: 'want', label: 'Want to read' },
  { value: 'finished', label: 'Finished' },
  { value: 'hold', label: 'On hold' },
  { value: 'dnf', label: 'Did not finish' },
];
export const GENRES = ['Fiction', 'Fantasy', 'Romance', 'Mystery', 'Science fiction', 'Classic', 'Historical', 'Young adult', 'Biography', 'Self-help', 'Business', 'Spiritual', 'Poetry', 'Nonfiction', 'Other'];

/** Moving a book to a shelf keeps its page, date and progress consistent with that shelf. */
export const moveBook = (b: Book, status: BookStatus, now = today()): Book => {
  if (status === b.status) return b;
  const done = status === 'finished';
  const page = done ? b.pages : status === 'want' || (status === 'reading' && b.page >= b.pages) ? 0 : b.page;
  return { ...b, status, page, finishedOn: done ? now : '' };
};
/** Reaching the last page finishes the book. Opening a waiting book starts it. */
export const setPage = (b: Book, to: number, now = today()): Book => {
  const page = clamp(Math.round(to), 0, b.pages);
  if (page >= b.pages) return moveBook({ ...b, page }, 'finished', now);
  if (b.status === 'finished') return { ...moveBook(b, 'reading', now), page };
  return { ...b, page, status: page > 0 && b.status !== 'reading' && page !== b.page ? 'reading' : b.status };
};
/** Never shows 100% before the last page. */
export const progress = (b: Book) => (b.page >= b.pages ? 100 : Math.min(99, pct(b.page, b.pages)));
export const libraryStats = (books: Book[]) => {
  const n = (s: BookStatus) => books.filter((b) => b.status === s).length, read = sum(books, (b) => b.page), all = sum(books, (b) => b.pages);
  return { total: books.length, reading: n('reading'), finished: n('finished'), want: n('want'), read, all, overall: read >= all ? pct(read, all) : Math.min(99, pct(read, all)) };
};
/** A steady number for each book, so its drawn cover, spine and height never change. */
export const seedOf = (b: { title: string; author: string }) => {
  let h = 7;
  for (const c of b.title + b.author) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
};

/** Redraws a photo smaller on the device, so pages stay quick to open and the original is never sent. */
const shrink = async (file: File, size: (w: number, h: number) => [number, number], max: number): Promise<string> => {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const iw = img.naturalWidth, ih = img.naturalHeight, [w, h] = size(iw, ih);
    const c = document.createElement('canvas'), k = Math.max(w / iw, h / ih), g = c.getContext('2d')!;
    c.width = w; c.height = h;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k);
    let out = '';
    for (const q of [0.82, 0.7, 0.55, 0.4]) { out = c.toDataURL('image/jpeg', q); if (out.length <= max) break; }
    return out;
  } finally { URL.revokeObjectURL(url); }
};
export const readCover = (file: File) => shrink(file, () => [320, 480], 60_000);
/** Keeps the whole picture, at most 600 pixels on its longer side. */
export const readPicture = (file: File) => shrink(file, (w, h) => { const k = Math.min(1, 600 / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; }, 90_000);

const sample = (n: number, title: string, author: string, genre: string, pages: number, status: BookStatus, page = 0, finishedOn = '', rating = 0): Book =>
  ({ id: `sample-book-${n}`, title, author, genre, pages, page: status === 'finished' ? pages : page, status, cover: '', finishedOn, rating, notes: '' });
export const isSample = (b: Book) => b.id.startsWith('sample-book-');
export const sampleBooks = (at: (days: number) => string): Book[] => [
  sample(1, 'The Midnight Library', 'Matt Haig', 'Fiction', 304, 'reading', 187),
  sample(2, 'Atomic Habits', 'James Clear', 'Self-help', 320, 'reading', 96),
  sample(3, 'Little Women', 'Louisa May Alcott', 'Classic', 449, 'reading', 312),
  sample(4, 'Pachinko', 'Min Jin Lee', 'Historical', 490, 'want'),
  sample(5, 'Circe', 'Madeline Miller', 'Fantasy', 393, 'want'),
  sample(6, 'Before the Coffee Gets Cold', 'Toshikazu Kawaguchi', 'Fiction', 213, 'want'),
  sample(7, 'The Night Circus', 'Erin Morgenstern', 'Fantasy', 387, 'want'),
  sample(8, 'Klara and the Sun', 'Kazuo Ishiguro', 'Science fiction', 303, 'want'),
  sample(9, 'Pride and Prejudice', 'Jane Austen', 'Classic', 432, 'finished', 0, at(-18), 5),
  sample(10, 'The Alchemist', 'Paulo Coelho', 'Spiritual', 208, 'finished', 0, at(-41), 4),
  sample(11, 'Where the Crawdads Sing', 'Delia Owens', 'Mystery', 384, 'finished', 0, at(-77), 5),
  sample(12, 'The Little Prince', 'Antoine de Saint-Exupéry', 'Classic', 96, 'finished', 0, at(-103), 5),
  sample(13, 'Becoming', 'Michelle Obama', 'Biography', 448, 'finished', 0, at(-150), 4),
  sample(14, 'The Goldfinch', 'Donna Tartt', 'Fiction', 771, 'hold', 212),
  sample(15, 'Ulysses', 'James Joyce', 'Classic', 730, 'dnf', 64),
];
