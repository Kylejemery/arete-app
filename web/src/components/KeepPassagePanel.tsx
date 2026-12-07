'use client';

import { useState } from 'react';
import { bookKey, type BookNote } from '@/lib/bookNotes';
import { keepPassage, requestPassageQuestion, withQuestion } from '@/lib/keptPassages';
import PassageQuestionBlock from '@/components/PassageQuestionBlock';

const MONO = 'var(--font-mono, monospace)';
const SERIF = 'var(--font-serif, Georgia, serif)';
const SANS = 'var(--font-sans, system-ui)';

interface PanelBook {
  id: string;
  title: string;
  author?: string | null;
  currentPage?: number | null;
}

// Passage to keep, inside the Focus reading card. Pick the book (the one
// selected for the timer by default), paste or type the line, keep the page.
// Saving keeps it as a quote note on that book, then asks the Cabinet one
// question about it, shown here with Answer in the Cabinet.
// Mobile twin: components/KeepPassageSheet.tsx.
export default function KeepPassagePanel({
  books,
  initialBookId,
  onClose,
  onKept,
  onUpdated,
}: {
  books: PanelBook[];
  initialBookId?: string | null;
  onClose: () => void;
  /** Called once, with the note, when it is kept. */
  onKept: (note: BookNote) => void;
  /** Called when the kept note's question arrives. */
  onUpdated: (note: BookNote) => void;
}) {
  const start = books.find(b => b.id === initialBookId) ?? books[0] ?? null;
  const [bookId, setBookId] = useState<string | null>(start?.id ?? null);
  const [text, setText] = useState('');
  const [page, setPage] = useState(start?.currentPage ? String(start.currentPage) : '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [kept, setKept] = useState<BookNote | null>(null);

  const book = books.find(b => b.id === bookId) ?? null;

  const pickBook = (id: string) => {
    const b = books.find(x => x.id === id);
    setBookId(id);
    setPage(b?.currentPage ? String(b.currentPage) : '');
  };

  const save = async () => {
    if (saving || !book) return;
    const body = text.trim();
    if (!body) { setError('Write or paste the passage first.'); return; }
    const pageNum = page.trim() === '' ? null : parseInt(page, 10);
    if (pageNum != null && (Number.isNaN(pageNum) || pageNum < 0)) {
      setError('Enter a page number, or leave it blank.');
      return;
    }
    setError(null);
    setSaving(true);
    const note = await keepPassage(
      { key: bookKey(book), title: book.title, author: book.author ? String(book.author) : null },
      body,
      pageNum,
    );
    setSaving(false);
    if (!note) { setError('The passage could not be kept. Try again in a moment.'); return; }
    setKept(note);
    onKept(note);
    setAsking(true);
    const q = await requestPassageQuestion(note.id);
    setAsking(false);
    if (q) {
      const withQ = withQuestion(note, q);
      setKept(withQ);
      onUpdated(withQ);
    }
  };

  const field = {
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(201,168,76,0.2)',
    color: '#e6eef8',
  } as const;

  return (
    <div className="flex flex-col gap-2 mb-4 p-3 rounded-xl" style={{ background: 'rgba(201,168,76,0.05)', border: '1px solid rgba(201,168,76,0.2)' }}>
      <div className="text-[10px] tracking-[1.4px] uppercase" style={{ fontFamily: MONO, color: '#c9a84c' }}>
        Keep a passage
      </div>
      {!kept ? (
        <>
          {books.length > 1 ? (
            <select
              className="px-3 py-2 rounded-xl text-[13px] outline-none"
              style={{ ...field, fontFamily: SANS }}
              value={bookId ?? ''}
              onChange={e => pickBook(e.target.value)}
            >
              {books.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
            </select>
          ) : book ? (
            <p className="text-[13px]" style={{ fontFamily: SERIF, color: '#9aa0a6' }}>{book.title}</p>
          ) : null}
          <textarea
            className="px-4 py-3 rounded-xl text-[15px] italic leading-relaxed outline-none resize-y"
            style={{ ...field, fontFamily: SERIF, minHeight: 110 }}
            placeholder="The line you want to keep"
            value={text}
            onChange={e => setText(e.target.value)}
            autoFocus
          />
          <input
            className="px-3 py-2 rounded-xl text-[14px] outline-none w-28"
            style={{ ...field, fontFamily: SANS }}
            type="number"
            placeholder="Page"
            value={page}
            onChange={e => setPage(e.target.value)}
          />
          <p className="text-[11px] italic" style={{ fontFamily: SERIF, color: '#9aa0a6' }}>
            One of your Cabinet will ask you a question about it.
          </p>
          {error && <p className="text-[11px]" style={{ fontFamily: MONO, color: '#f87171' }}>{error}</p>}
          <div className="flex gap-2 justify-end">
            <button
              onClick={onClose}
              className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70 px-2"
              style={{ fontFamily: MONO, color: '#9aa0a6' }}
            >
              Cancel
            </button>
            <button
              onClick={save}
              disabled={!book || saving}
              className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: MONO }}
            >
              {saving ? 'Keeping…' : 'Keep it'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[12px]" style={{ fontFamily: MONO, color: '#9aa0a6' }}>
            Kept in {kept.book_title}{kept.page != null ? `, page ${kept.page}` : ''}.
          </p>
          <p
            className="text-[15px] italic leading-relaxed pl-3 whitespace-pre-wrap line-clamp-6"
            style={{ fontFamily: SERIF, color: '#e0d5b5', borderLeft: '3px solid #c9a84c' }}
          >
            {kept.body}
          </p>
          {asking ? (
            <p className="text-[13px] italic mt-2" style={{ fontFamily: SERIF, color: '#9aa0a6' }}>Your Cabinet is reading it…</p>
          ) : (
            <PassageQuestionBlock note={kept} onUpdated={n => { setKept(n); onUpdated(n); }} />
          )}
          <div className="flex justify-end">
            <button
              onClick={onClose}
              className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70 px-2 py-1"
              style={{ fontFamily: MONO, color: '#9aa0a6' }}
            >
              Done
            </button>
          </div>
        </>
      )}
    </div>
  );
}
