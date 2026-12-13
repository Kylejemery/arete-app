import { supabase } from '@/lib/supabase';

// How far a member is through a Seminar Track book, from the Focus reading
// tracker. Members read their own copy in whatever edition they have, so
// progress is a percent: the page they are on over the pages in their copy.
//
// The link lives on the Focus book itself: an entry in
// reading_data.current_books gets seminarId ("sem-802") and totalPages. Focus
// on the phone and the web app copy every book with {...b} when they move the
// current page, so both fields survive a reading session.
//
// The book a seminar tracks is a source_works entry on seminar_courses: the
// one marked track: true, else the counter work, else the first. That entry
// may carry unit_pct_ends, where each unit's stretch of the book ends as a
// percent ([10, 22, ...], unit 1 first); without it progress is shown for the
// whole book only. The Academy site has the same logic in
// academy/web/src/lib/seminarBook.ts, which also picks the book for this app.

export interface SourceWork { role?: string; work: string; author: string; track?: boolean; unit_pct_ends?: number[] }
export interface TrackedWork { author: string; work: string; unitPctEnds: number[] | null }

export interface FocusBook {
  id: string;
  title: string;
  author: string;
  currentPage?: number | string;
  startPage?: number | string;
  totalPages?: number | string;
  seminarId?: string;
  [k: string]: unknown;
}

/** The book a seminar's units follow, or null when it names none. */
export function trackedWork(sourceWorks: SourceWork[] | null | undefined): TrackedWork | null {
  const works = (sourceWorks ?? []).filter(w => w && w.work && w.author);
  const w = works.find(x => x.track) ?? works.find(x => x.role === 'counter') ?? works[0];
  if (!w) return null;
  const ends = Array.isArray(w.unit_pct_ends) && w.unit_pct_ends.length > 0 && w.unit_pct_ends.every(n => typeof n === 'number' && n > 0 && n <= 100)
    ? w.unit_pct_ends : null;
  return { author: w.author, work: w.work, unitPctEnds: ends };
}

const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) ? n : 0;
};

/** Percent through the book (0 to 100), or null when the pages in the copy are unknown. */
export function percentThrough(book: FocusBook): number | null {
  const total = num(book.totalPages);
  if (total <= 0) return null;
  return Math.max(0, Math.min(100, (num(book.currentPage) / total) * 100));
}

/** The unit whose stretch holds this percent, and the units already read through. */
export function unitStanding(pct: number, ends: number[] | null): { unit: number | null; readThrough: number } {
  if (!ends) return { unit: null, readThrough: 0 };
  const readThrough = ends.filter(e => pct >= e).length;
  const unit = readThrough >= ends.length ? null : readThrough + 1;
  return { unit, readThrough };
}

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A Focus book that looks like the seminar's book, by title, to offer first. */
export function likelyBook(books: FocusBook[], work: TrackedWork): FocusBook | null {
  return books.find(b => !b.seminarId && sameText(b.title || '', work.work))
    ?? books.find(b => !b.seminarId && (b.title || '').toLowerCase().includes(work.work.toLowerCase()))
    ?? null;
}

export async function loadFocusBooks(): Promise<{ userId: string; books: FocusBook[] } | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('reading_data').select('current_books').eq('user_id', user.id).maybeSingle();
  return { userId: user.id, books: ((data?.current_books ?? []) as FocusBook[]) };
}

/**
 * Changes the member's Focus books and saves them. It reads the list fresh
 * first, so a session saved meanwhile in Focus is kept. Returns the saved
 * list, or null when the save failed.
 */
export async function saveFocusBooks(change: (books: FocusBook[]) => FocusBook[]): Promise<FocusBook[] | null> {
  const fresh = await loadFocusBooks();
  if (!fresh) return null;
  const books = change(fresh.books);
  const { error } = await supabase
    .from('reading_data')
    .upsert({ user_id: fresh.userId, current_books: books, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  return error ? null : books;
}
