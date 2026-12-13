'use client';

// "Your copy" in a seminar's units column: how far the member is through the
// seminar's book, as a percent of their own edition, from the Focus reading
// tracker. Before a book is linked it offers "Track this book", which links a
// Focus book (or adds one) with the pages in the member's copy. See
// lib/seminarBook.ts for where the link and the unit stretches live.

import { useEffect, useState } from 'react';
import { toRoman } from '@/lib/roman';
import { likelyBook, percentThrough, unitStanding, type FocusBook, type TrackedWork } from '@/lib/seminarBook';
import { loadFocusBooks, saveFocusBooks } from '@/lib/seminarBookStore';

const NEW_BOOK = '__new__';

export default function SeminarBookCard({ courseId, work, onReadThrough }: {
  courseId: string;
  work: TrackedWork;
  /** How many units the member has read through in the book (0 when unknown). */
  onReadThrough?: (n: number) => void;
}) {
  const [books, setBooks] = useState<FocusBook[] | null>(null);
  const [signedIn, setSignedIn] = useState(true);
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState(NEW_BOOK);
  const [total, setTotal] = useState('');
  const [page, setPage] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadFocusBooks().then(r => {
      if (cancelled) return;
      if (!r) { setSignedIn(false); return; }
      setBooks(r.books);
    });
    return () => { cancelled = true; };
  }, []);

  const linked = books?.find(b => b.seminarId === courseId) ?? null;
  const pct = linked ? percentThrough(linked) : null;
  const standing = pct === null ? { unit: null, readThrough: 0 } : unitStanding(pct, work.unitPctEnds);

  useEffect(() => { onReadThrough?.(standing.readThrough); }, [standing.readThrough, onReadThrough]);

  const open = () => {
    const start = linked ?? (books ? likelyBook(books, work) : null);
    setChoice(start ? start.id : NEW_BOOK);
    setTotal(start?.totalPages ? String(start.totalPages) : '');
    setPage(start?.currentPage ? String(start.currentPage) : '');
    setError(null);
    setEditing(true);
  };

  const pick = (id: string) => {
    setChoice(id);
    const b = books?.find(x => x.id === id);
    setTotal(b?.totalPages ? String(b.totalPages) : '');
    setPage(b?.currentPage ? String(b.currentPage) : '');
  };

  const save = async () => {
    const totalPages = parseInt(total, 10);
    const currentPage = page.trim() === '' ? 0 : parseInt(page, 10);
    if (!Number.isInteger(totalPages) || totalPages < 1) { setError('Enter the number of pages in your copy.'); return; }
    if (!Number.isInteger(currentPage) || currentPage < 0 || currentPage > totalPages) { setError(`Enter a page from 0 to ${totalPages}.`); return; }
    setSaving(true); setError(null);
    const saved = await saveFocusBooks(list => {
      // One Focus book per seminar: any other link to this seminar is dropped.
      const cleared = list.map(b => (b.seminarId === courseId && b.id !== choice ? { ...b, seminarId: undefined } : b));
      if (choice === NEW_BOOK || !cleared.some(b => b.id === choice)) {
        return [...cleared, {
          id: Date.now().toString(), title: work.work, author: work.author,
          startPage: 1, currentPage, totalPages, seminarId: courseId,
        }];
      }
      return cleared.map(b => (b.id === choice ? { ...b, currentPage, totalPages, seminarId: courseId } : b));
    });
    setSaving(false);
    if (!saved) { setError('That did not save. Try again.'); return; }
    setBooks(saved);
    setEditing(false);
  };

  const stop = async () => {
    setSaving(true);
    const saved = await saveFocusBooks(list => list.map(b => (b.seminarId === courseId ? { ...b, seminarId: undefined } : b)));
    setSaving(false);
    if (saved) { setBooks(saved); setEditing(false); }
    else setError('That did not save. Try again.');
  };

  if (!signedIn || !books) return null;

  const box = 'border border-academy-border rounded px-3 py-3 mb-5';
  const label = 'text-[10px] font-bold tracking-[0.2em] uppercase text-academy-gold mb-1';
  const input = 'w-full bg-transparent border border-academy-border rounded px-2 py-1 text-sm text-academy-text';

  if (editing) {
    const others = books.filter(b => !b.seminarId || b.seminarId === courseId);
    return (
      <div className={box}>
        <p className={label}>Your copy</p>
        <p className="text-academy-muted text-xs mb-3">Link your copy of <span className="italic">{work.work}</span> to this seminar. Progress is a percent of your own edition.</p>
        {others.length > 0 && (
          <label className="block text-xs text-academy-muted mb-2">
            Book in Focus
            <select value={choice} onChange={e => pick(e.target.value)} className={`${input} mt-1`}>
              {others.map(b => <option key={b.id} value={b.id}>{b.title}{b.author ? `, ${b.author}` : ''}</option>)}
              <option value={NEW_BOOK}>Add it to Focus as a new book</option>
            </select>
          </label>
        )}
        <label className="block text-xs text-academy-muted mb-2">
          Pages in your copy
          <input inputMode="numeric" value={total} onChange={e => setTotal(e.target.value.replace(/\D/g, ''))} className={`${input} mt-1`} />
        </label>
        <label className="block text-xs text-academy-muted mb-3">
          Page you&apos;re on
          <input inputMode="numeric" value={page} onChange={e => setPage(e.target.value.replace(/\D/g, ''))} placeholder="0" className={`${input} mt-1`} />
        </label>
        {error && <p className="text-xs text-red-400 mb-2">{error}</p>}
        <div className="flex items-center gap-4 text-xs">
          <button onClick={save} disabled={saving} className="text-academy-gold font-semibold disabled:opacity-50">{saving ? 'Saving...' : linked ? 'Save' : 'Track this book'}</button>
          <button onClick={() => setEditing(false)} className="text-academy-muted">Cancel</button>
          {linked && <button onClick={stop} disabled={saving} className="text-academy-muted ml-auto">Stop tracking</button>}
        </div>
      </div>
    );
  }

  if (!linked) {
    return (
      <div className={box}>
        <p className={label}>Your copy</p>
        <p className="text-academy-muted text-xs mb-2">See how far you are through <span className="italic">{work.work}</span> as you read.</p>
        <button onClick={open} className="text-academy-gold text-xs font-semibold">Track this book &rarr;</button>
      </div>
    );
  }

  const ends = work.unitPctEnds;
  return (
    <div className={box}>
      <p className={label}>Your copy</p>
      {pct === null ? (
        <>
          <p className="text-academy-muted text-xs mb-2">Add the pages in your copy to see how far you are.</p>
          <button onClick={open} className="text-academy-gold text-xs font-semibold">Add pages &rarr;</button>
        </>
      ) : (
        <>
          <p className="text-academy-text text-sm mb-2"><span className="font-serif text-lg">{Math.round(pct)}%</span> through <span className="italic">{work.work}</span></p>
          <div className="relative h-1.5 rounded bg-academy-border mb-2" aria-hidden>
            <div className="absolute inset-y-0 left-0 rounded bg-academy-gold" style={{ width: `${pct}%` }} />
            {ends?.slice(0, -1).map(e => <div key={e} className="absolute top-[-2px] bottom-[-2px] w-px bg-academy-muted/60" style={{ left: `${e}%` }} />)}
          </div>
          <p className="text-academy-muted text-xs mb-2">
            Page {String(linked.currentPage ?? 0)} of {String(linked.totalPages)}
            {ends && (standing.unit ? ` · in the stretch for Unit ${toRoman(standing.unit)}` : ' · past every unit')}
          </p>
          <p className="text-academy-muted text-[11px] mb-2">Your page moves on when you log a reading session in Focus.</p>
          <button onClick={open} className="text-academy-gold text-xs font-semibold">Update page</button>
        </>
      )}
    </div>
  );
}
