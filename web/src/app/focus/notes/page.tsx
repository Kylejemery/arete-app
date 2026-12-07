'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import GlassCard from '@/components/GlassCard';
import ChapterRule from '@/components/ChapterRule';
import PassageQuestionBlock from '@/components/PassageQuestionBlock';
import BookBoard, { boardCards, CARD_KIND_LABEL, layoutCards, type BoardCard, type CardKind } from '@/components/BookBoard';
import {
  bookHref,
  deleteBookConnection,
  deleteBookNote,
  getAllBookConnections,
  getAllBookNotes,
  getMyBooks,
  NOTE_KINDS,
  updateBookNote,
  type BookConnection,
  type BookNote,
  type BookNoteKind,
  type BookRef,
} from '@/lib/bookNotes';
import { ALL_BOOKS_KEY, getBoard, type BoardGroup, type BoardItem } from '@/lib/bookBoard';
import { downloadXlsx, type CellValue } from '@/lib/xlsx';

/**
 * Every note card across every book, on one board: the reader's whole
 * commonplace book. Cards can be filtered by book and by kind, dragged and
 * grouped like a book page's board (places kept under ALL_BOOKS_KEY, apart
 * from each book's own board), edited in place, and exported to Excel.
 * New notes are added from a book's own page, which knows the book.
 *
 * The list view shows the same cards (same filters) as a reading list, book
 * by book: the book with the newest card first, and within a book its notes
 * then its connections, newest first, as a book page's own list does. The
 * choice of view is remembered.
 */

type KindFilter = 'all' | CardKind;
type NotesView = 'board' | 'list';

const VIEW_KEY = 'arete.allNotes.view';

const GOLD = '#c9a84c';
const MONO = 'var(--font-mono, monospace)';
const SERIF = 'var(--font-serif, Georgia, serif)';
const SANS = 'var(--font-sans, system-ui)';
const TEXT = '#e6eef8';
const MUTED = '#9aa0a6';

const inputStyle = {
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.1)',
  color: TEXT,
  fontFamily: SANS,
};

const kicker = (color = GOLD) => ({ fontFamily: MONO, color });

const KIND_FILTERS: KindFilter[] = ['all', 'quote', 'idea', 'page', 'connection'];

interface BookOption {
  key: string;
  title: string;
  author: string | null;
}

export default function AllNotesPage() {
  const router = useRouter();

  const [books, setBooks] = useState<BookRef[]>([]);
  const [notes, setNotes] = useState<BookNote[]>([]);
  const [connections, setConnections] = useState<BookConnection[]>([]);
  const [groups, setGroups] = useState<BoardGroup[]>([]);
  const [items, setItems] = useState<BoardItem[]>([]);
  const [boardOk, setBoardOk] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [view, setView] = useState<NotesView>('board');
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_KEY);
      if (saved === 'board' || saved === 'list') setView(saved);
    } catch { /* board, which is fine */ }
  }, []);
  const chooseView = (v: NotesView) => {
    setView(v);
    try { window.localStorage.setItem(VIEW_KEY, v); } catch { /* not kept, which is fine */ }
  };

  const [bookFilter, setBookFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');

  // Note editor: the note being edited, or null.
  const [editing, setEditing] = useState<BookNote | null>(null);
  const [draftKind, setDraftKind] = useState<BookNoteKind>('quote');
  const [draftBody, setDraftBody] = useState('');
  const [draftPage, setDraftPage] = useState('');
  const [saving, setSaving] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace('/login'); return; }
    const [b, n, c, board] = await Promise.all([
      getMyBooks(),
      getAllBookNotes(),
      getAllBookConnections(),
      getBoard(ALL_BOOKS_KEY),
    ]);
    setBooks(b);
    setNotes(n);
    setConnections(c);
    setGroups(board.groups);
    setItems(board.items);
    setBoardOk(board.ok);
    setLoading(false);
  }, [router]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (editing) panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [editing]);

  // Every book that has a card, named as Focus names it where Focus still has
  // it, else as the note or connection recorded it.
  const bookOptions: BookOption[] = useMemo(() => {
    const byKey = new Map<string, BookOption>();
    for (const b of books) byKey.set(b.key, { key: b.key, title: b.title, author: b.author });
    const note = (key: string, title: string, author: string | null) => {
      if (!byKey.has(key)) byKey.set(key, { key, title, author });
    };
    for (const n of notes) note(n.book_key, n.book_title, n.book_author);
    for (const c of connections) {
      note(c.from_book_key, c.from_book_title, null);
      note(c.to_book_key, c.to_book_title, null);
    }
    const used = new Set<string>([
      ...notes.map(n => n.book_key),
      ...connections.flatMap(c => [c.from_book_key, c.to_book_key]),
    ]);
    return [...byKey.values()]
      .filter(b => used.has(b.key))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [books, notes, connections]);

  const bookByKey = useMemo(() => new Map(bookOptions.map(b => [b.key, b])), [bookOptions]);

  const inBook = useCallback((card: BoardCard, key: string) => {
    if (card.note) return card.note.book_key === key;
    if (card.connection) return card.connection.from_book_key === key || card.connection.to_book_key === key;
    return false;
  }, []);

  const visible = useCallback(
    (card: BoardCard) =>
      (bookFilter === 'all' || inBook(card, bookFilter)) && (kindFilter === 'all' || card.kind === kindFilter),
    [bookFilter, kindFilter, inBook],
  );

  const allCards = useMemo(() => boardCards(notes, connections), [notes, connections]);
  const inBookCards = bookFilter === 'all' ? allCards : allCards.filter(c => inBook(c, bookFilter));
  const kindCount = (k: KindFilter) => (k === 'all' ? inBookCards.length : inBookCards.filter(c => c.kind === k).length);
  const bookCount = (key: string) => allCards.filter(c => inBook(c, key)).length;
  const shownCount = allCards.filter(visible).length;

  // The list view: the cards in view, book by book. A connection sits under
  // the book it starts from, or under the chosen book when one is chosen.
  const sections = useMemo(() => {
    const byBook = new Map<string, { notes: BookNote[]; connections: BookConnection[]; newest: string }>();
    const add = (key: string, created: string) => {
      const s = byBook.get(key) ?? { notes: [], connections: [], newest: '' };
      if (created > s.newest) s.newest = created;
      byBook.set(key, s);
      return s;
    };
    for (const card of allCards) {
      if (!visible(card)) continue;
      if (card.note) add(card.note.book_key, card.created_at).notes.push(card.note);
      else if (card.connection) {
        const c = card.connection;
        const key = bookFilter !== 'all' && c.to_book_key === bookFilter ? bookFilter : c.from_book_key;
        add(key, card.created_at).connections.push(c);
      }
    }
    const newestFirst = (a: { created_at: string }, b: { created_at: string }) => b.created_at.localeCompare(a.created_at);
    return [...byBook.entries()]
      .map(([key, s]) => ({ key, ...s, notes: s.notes.sort(newestFirst), connections: s.connections.sort(newestFirst) }))
      .sort((a, b) => b.newest.localeCompare(a.newest));
  }, [allCards, visible, bookFilter]);

  const titleOf = (key: string, fallback: string) => bookByKey.get(key)?.title ?? fallback;

  const hrefFor = (other: { key: string; title: string }) => {
    const ref = bookByKey.get(other.key);
    return bookHref({ key: other.key, title: ref?.title ?? other.title, author: ref?.author });
  };

  // ── Editing ─────────────────────────────────────────────────────────────

  const openNote = (note: BookNote) => {
    setError('');
    setEditing(note);
    setDraftKind(note.kind);
    setDraftBody(note.body);
    setDraftPage(note.page != null ? String(note.page) : '');
  };

  const saveNote = async () => {
    if (!editing) return;
    const body = draftBody.trim();
    const pageNum = draftPage.trim() === '' ? null : parseInt(draftPage, 10);
    if (pageNum != null && (Number.isNaN(pageNum) || pageNum < 0)) {
      setError('Enter a page number, or leave it blank.');
      return;
    }
    if (!body && !(draftKind === 'page' && pageNum != null)) {
      setError(draftKind === 'page' ? 'Add a page number or a few words about the page.' : 'Write the note first.');
      return;
    }
    setSaving(true);
    const saved = await updateBookNote(editing.id, { kind: draftKind, body, page: pageNum }, editing);
    setSaving(false);
    if (!saved) { setError('The note could not be saved. Try again in a moment.'); return; }
    setNotes(prev => prev.map(n => (n.id === saved.id ? saved : n)));
    setEditing(null);
  };

  const removeNote = async (note: BookNote) => {
    const linked = connections.filter(c => c.note_id === note.id).length;
    const msg = linked > 0
      ? `Delete this note? Its ${linked === 1 ? 'connection' : `${linked} connections`} to other books will go with it.`
      : 'Delete this note? This cannot be undone.';
    if (!window.confirm(msg)) return;
    if (await deleteBookNote(note.id)) {
      setNotes(prev => prev.filter(n => n.id !== note.id));
      setConnections(prev => prev.filter(c => c.note_id !== note.id));
      setEditing(null);
    } else {
      setError('The note could not be deleted. Try again in a moment.');
    }
  };

  const removeConnection = async (c: BookConnection) => {
    if (!window.confirm(`Remove the connection between ${c.from_book_title} and ${c.to_book_title}? It will go from both books.`)) return;
    if (await deleteBookConnection(c.id)) setConnections(prev => prev.filter(x => x.id !== c.id));
    else setError('The connection could not be removed. Try again in a moment.');
  };

  // ── Export ──────────────────────────────────────────────────────────────

  /** The cards in view as spreadsheet rows, group by group in board order,
   *  then the cards in no group, each read top to bottom. */
  const exportToExcel = () => {
    const cards = allCards.filter(visible);
    const places = layoutCards(allCards, items, groups);
    const at = (id: string) => places.get(id) ?? { x: 0, y: 0, groupId: null };
    const byPlace = (a: { x: number; y: number }, b: { x: number; y: number }) => a.y - b.y || a.x - b.x;
    const orderedGroups = [...groups].sort(byPlace);
    const groupName = new Map(groups.map(g => [g.id, g.name]));
    const sorted = [...cards].sort((a, b) => {
      const ga = at(a.id).groupId;
      const gb = at(b.id).groupId;
      const ia = ga ? orderedGroups.findIndex(g => g.id === ga) : orderedGroups.length;
      const ib = gb ? orderedGroups.findIndex(g => g.id === gb) : orderedGroups.length;
      return ia - ib || byPlace(at(a.id), at(b.id));
    });
    const day = (iso: string) => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };
    const titleOf = (key: string, fallback: string) => bookByKey.get(key)?.title ?? fallback;
    const rows: CellValue[][] = sorted.map(card => {
      const gid = at(card.id).groupId;
      const group = gid ? groupName.get(gid) ?? '' : '';
      if (card.note) {
        const n = card.note;
        const linked = connections
          .filter(c => c.note_id === n.id)
          .map(c => (c.from_book_key === n.book_key ? titleOf(c.to_book_key, c.to_book_title) : titleOf(c.from_book_key, c.from_book_title)))
          .join('; ');
        const author = bookByKey.get(n.book_key)?.author ?? n.book_author ?? '';
        return [titleOf(n.book_key, n.book_title), author, CARD_KIND_LABEL[card.kind], group, n.body, n.page, linked, '', day(card.created_at)];
      }
      const c = card.connection as BookConnection;
      const from = c.note
        ? `${CARD_KIND_LABEL[c.note.kind]}${c.note.page != null ? `, p. ${c.note.page}` : ''}${c.note.body ? `: ${c.note.body}` : ''}`
        : '';
      return [
        titleOf(c.from_book_key, c.from_book_title),
        bookByKey.get(c.from_book_key)?.author ?? '',
        CARD_KIND_LABEL[card.kind],
        group,
        c.comment ?? '',
        c.note?.page ?? null,
        titleOf(c.to_book_key, c.to_book_title),
        from,
        day(card.created_at),
      ];
    });
    const scope = bookFilter === 'all' ? 'All notes' : `${bookByKey.get(bookFilter)?.title ?? 'Book'} notes`;
    const base = scope.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Notes';
    downloadXlsx(`${base}.xlsx`, {
      name: scope,
      columns: [
        { header: 'Book', width: 30, wrap: true },
        { header: 'Author', width: 20, wrap: true },
        { header: 'Type', width: 12 },
        { header: 'Group', width: 18, wrap: true },
        { header: 'Text', width: 70, wrap: true },
        { header: 'Page', width: 8 },
        { header: 'Connected book', width: 28, wrap: true },
        { header: 'From note', width: 40, wrap: true },
        { header: 'Added', width: 12 },
      ],
      rows,
    });
  };

  // ── Render ──────────────────────────────────────────────────────────────

  const chip = (active: boolean) => ({
    fontFamily: MONO,
    background: active ? GOLD : 'rgba(201,168,76,0.08)',
    color: active ? '#0f1724' : GOLD,
  });

  return (
    <div className="min-h-screen pb-8">
      <div className="px-5 pt-3 pb-5">
        <Link
          href="/focus"
          className="inline-block text-[10px] tracking-[1.4px] uppercase mb-3 transition-opacity hover:opacity-70"
          style={kicker(MUTED)}
        >
          ‹ Focus
        </Link>
        <div className="text-[10px] tracking-[1.8px] uppercase mb-1" style={kicker()}>Commonplace book</div>
        <h1 className="text-[30px] font-medium leading-tight tracking-tight" style={{ fontFamily: SERIF, color: TEXT }}>
          All notes
        </h1>
        {!loading && (
          <p className="text-[13px] mt-1" style={{ fontFamily: MONO, color: MUTED }}>
            {allCards.length} {allCards.length === 1 ? 'card' : 'cards'} from {bookOptions.length}{' '}
            {bookOptions.length === 1 ? 'book' : 'books'}
          </p>
        )}
      </div>

      <ChapterRule className="mx-5" />

      {error && (
        <p className="px-5 pb-3 text-[12px]" style={{ fontFamily: MONO, color: '#ff8a80' }}>{error}</p>
      )}

      {loading ? (
        <p className="px-5 text-[13px]" style={{ fontFamily: MONO, color: MUTED }}>Loading</p>
      ) : (
        <>
          {editing && (
            <div ref={panelRef} className="px-4 pb-4 scroll-mt-4">
              <GlassCard>
                <div className="p-4 flex flex-col gap-2">
                  <div className="flex justify-between items-center gap-3">
                    <span className="text-[10px] tracking-[1.8px] uppercase" style={kicker()}>Edit note</span>
                    <Link
                      href={hrefFor({ key: editing.book_key, title: editing.book_title })}
                      className="text-[12px] truncate transition-opacity hover:opacity-80"
                      style={{ fontFamily: SERIF, color: TEXT }}
                    >
                      {bookByKey.get(editing.book_key)?.title ?? editing.book_title} ›
                    </Link>
                  </div>
                  <div className="flex gap-2">
                    {NOTE_KINDS.map(k => (
                      <button
                        key={k.kind}
                        onClick={() => setDraftKind(k.kind)}
                        className="rounded-full px-3 py-1 text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-80"
                        style={{
                          fontFamily: MONO,
                          background: draftKind === k.kind ? GOLD : 'transparent',
                          color: draftKind === k.kind ? '#0f1724' : GOLD,
                          border: `1px solid ${GOLD}`,
                        }}
                      >
                        {k.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    className="px-4 py-3 rounded-xl text-[14px] outline-none min-h-[110px] resize-y"
                    style={{
                      ...inputStyle,
                      ...(draftKind === 'quote' ? { fontFamily: SERIF, fontStyle: 'italic', color: '#e0d5b5', fontSize: 16 } : {}),
                    }}
                    value={draftBody}
                    onChange={e => setDraftBody(e.target.value)}
                  />
                  <input
                    className="px-4 py-3 rounded-xl text-[14px] outline-none"
                    style={inputStyle}
                    inputMode="numeric"
                    placeholder={draftKind === 'page' ? 'Page number' : 'Page number (optional)'}
                    value={draftPage}
                    onChange={e => setDraftPage(e.target.value.replace(/[^0-9]/g, ''))}
                  />
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      onClick={() => setEditing(null)}
                      className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                      style={kicker(MUTED)}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={saveNote}
                      disabled={saving}
                      className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90 disabled:opacity-60"
                      style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: MONO }}
                    >
                      {saving ? 'Saving' : 'Save'}
                    </button>
                    <span className="flex-1" />
                    <button
                      onClick={() => removeNote(editing)}
                      className="text-[10px] tracking-[1px] uppercase transition-colors hover:text-red-400"
                      style={kicker(MUTED)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </GlassCard>
            </div>
          )}

          <div className="px-4 pb-4">
            <GlassCard>
              <div className="p-4">
                <div className="flex items-center gap-3 mb-3 flex-wrap">
                  <div className="flex rounded-full overflow-hidden" style={{ border: '1px solid rgba(201,168,76,0.35)' }}>
                    {(['board', 'list'] as NotesView[]).map(v => (
                      <button
                        key={v}
                        onClick={() => chooseView(v)}
                        className="px-3 py-1 text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-80"
                        style={{
                          fontFamily: MONO,
                          background: view === v ? GOLD : 'transparent',
                          color: view === v ? '#0f1724' : GOLD,
                        }}
                        aria-pressed={view === v}
                      >
                        {v === 'board' ? 'Board' : 'List'}
                      </button>
                    ))}
                  </div>
                  <select
                    value={bookFilter}
                    onChange={e => setBookFilter(e.target.value)}
                    className="rounded-lg px-2 py-1 text-[12px] outline-none max-w-[260px]"
                    style={{ ...inputStyle, fontFamily: SERIF }}
                    aria-label="Show cards from"
                  >
                    <option value="all">All books</option>
                    {bookOptions.map(b => (
                      <option key={b.key} value={b.key}>
                        {b.title} ({bookCount(b.key)})
                      </option>
                    ))}
                  </select>
                  <span className="flex-1" />
                  <button
                    onClick={exportToExcel}
                    disabled={shownCount === 0}
                    className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70 disabled:opacity-40"
                    style={kicker()}
                    title="Download the cards in view as an Excel sheet"
                  >
                    Export to Excel
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-3">
                  {KIND_FILTERS.map(k => (
                    <button
                      key={k}
                      onClick={() => setKindFilter(k)}
                      className="rounded-full px-2.5 py-1 text-[10px] tracking-[0.8px] uppercase transition-opacity hover:opacity-80"
                      style={chip(kindFilter === k)}
                    >
                      {k === 'all' ? 'All' : `${CARD_KIND_LABEL[k]}s`} · {kindCount(k)}
                    </button>
                  ))}
                </div>

                {view === 'board' ? (
                  <BookBoard
                    bookKey={ALL_BOOKS_KEY}
                    allBooks
                    visible={visible}
                    notes={notes}
                    connections={connections}
                    groups={groups}
                    items={items}
                    setGroups={setGroups}
                    setItems={setItems}
                    canSave={boardOk}
                    editingNoteId={editing?.id ?? null}
                    onOpenNote={openNote}
                    onRemoveConnection={removeConnection}
                    hrefFor={hrefFor}
                    onError={setError}
                  />
                ) : sections.length === 0 ? (
                  <p className="text-[13px] italic text-center py-3" style={{ fontFamily: SERIF, color: MUTED }}>
                    {allCards.length > 0
                      ? 'No cards match these filters.'
                      : 'No notes yet. Open a book from Focus and keep a quote, an idea or a page, and it shows up here.'}
                  </p>
                ) : (
                  <div className="flex flex-col gap-5">
                    {sections.map(sec => {
                      const ref = bookByKey.get(sec.key);
                      const title = ref?.title ?? sec.notes[0]?.book_title ?? sec.connections[0]?.from_book_title ?? 'Book';
                      const count = sec.notes.length + sec.connections.length;
                      return (
                        <section key={sec.key}>
                          <Link
                            href={hrefFor({ key: sec.key, title })}
                            className="flex items-baseline gap-2 pb-1.5 mb-2 transition-opacity hover:opacity-80"
                            style={{ borderBottom: '1px solid rgba(201,168,76,0.15)' }}
                          >
                            <span className="text-[17px] font-medium truncate" style={{ fontFamily: SERIF, color: TEXT }}>{title} ›</span>
                            <span className="text-[11px] shrink-0" style={{ fontFamily: MONO, color: MUTED }}>
                              {[ref?.author, `${count} ${count === 1 ? 'card' : 'cards'}`].filter(Boolean).join(' · ')}
                            </span>
                          </Link>
                          <div className="flex flex-col gap-2">
                            {sec.notes.map(note => {
                              const links = connections.filter(c => c.note_id === note.id);
                              return (
                                <div
                                  key={note.id}
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => openNote(note)}
                                  onKeyDown={e => { if (e.key === 'Enter') openNote(note); }}
                                  className="text-left px-3 py-3 rounded-xl cursor-pointer transition-colors hover:bg-white/[0.05]"
                                  style={{
                                    background: 'rgba(255,255,255,0.03)',
                                    border: `1px solid ${editing?.id === note.id ? GOLD : 'rgba(255,255,255,0.07)'}`,
                                  }}
                                  title="Edit this note"
                                >
                                  <div className="flex justify-between items-center mb-1.5">
                                    <span className="text-[10px] tracking-[1.4px] uppercase" style={kicker()}>
                                      {CARD_KIND_LABEL[note.kind]}
                                    </span>
                                    {note.page != null && (
                                      <span className="text-[12px] font-bold" style={{ fontFamily: MONO, color: GOLD }}>
                                        p. {note.page}
                                      </span>
                                    )}
                                  </div>
                                  {note.body && (note.kind === 'quote' ? (
                                    <>
                                      <p
                                        className="text-[16px] italic leading-relaxed pl-3 whitespace-pre-wrap"
                                        style={{ fontFamily: SERIF, color: '#e0d5b5', borderLeft: `3px solid ${GOLD}` }}
                                      >
                                        {note.body}
                                      </p>
                                      {note.question && (
                                        <PassageQuestionBlock
                                          note={note}
                                          onUpdated={n => setNotes(prev => prev.map(x => (x.id === n.id ? n : x)))}
                                        />
                                      )}
                                    </>
                                  ) : (
                                    <p className="text-[14px] leading-relaxed whitespace-pre-wrap" style={{ fontFamily: SANS, color: '#e0e0e0' }}>
                                      {note.body}
                                    </p>
                                  ))}
                                  {links.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mt-2" onClick={e => e.stopPropagation()}>
                                      {links.map(c => {
                                        const other = c.from_book_key === note.book_key
                                          ? { key: c.to_book_key, title: titleOf(c.to_book_key, c.to_book_title) }
                                          : { key: c.from_book_key, title: titleOf(c.from_book_key, c.from_book_title) };
                                        return (
                                          <Link
                                            key={c.id}
                                            href={hrefFor(other)}
                                            className="rounded-full px-2 py-0.5 text-[11px] truncate max-w-full transition-opacity hover:opacity-80"
                                            style={{ fontFamily: SANS, color: GOLD, background: 'rgba(201,168,76,0.1)' }}
                                          >
                                            ↳ {other.title}
                                          </Link>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                            {sec.connections.map(c => {
                              const from = { key: c.from_book_key, title: titleOf(c.from_book_key, c.from_book_title) };
                              const to = { key: c.to_book_key, title: titleOf(c.to_book_key, c.to_book_title) };
                              return (
                                <div
                                  key={c.id}
                                  className="px-3 py-3 rounded-xl"
                                  style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
                                >
                                  <div className="flex justify-between items-center mb-1.5 gap-2">
                                    <span className="text-[10px] tracking-[1.4px] uppercase" style={kicker()}>Connection</span>
                                    <button
                                      onClick={() => removeConnection(c)}
                                      className="text-[10px] transition-colors hover:text-red-400"
                                      style={{ color: MUTED }}
                                      aria-label="Remove connection"
                                      title="Remove connection"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                  <p className="text-[14px]" style={{ fontFamily: SERIF, color: TEXT }}>
                                    <Link href={hrefFor(from)} className="hover:opacity-80">{from.title}</Link>
                                    <span style={{ color: GOLD }}> ↳ </span>
                                    <Link href={hrefFor(to)} className="hover:opacity-80">{to.title}</Link>
                                  </p>
                                  {c.note && (
                                    <p className="text-[13px] leading-relaxed mt-1.5" style={{ fontFamily: SANS, color: '#e0d5b5' }}>
                                      Your {CARD_KIND_LABEL[c.note.kind].toLowerCase()}
                                      {c.note.page != null ? ` on p. ${c.note.page}` : ''}
                                      {c.note.body ? `: ${c.note.body}` : ''}
                                    </p>
                                  )}
                                  {c.comment && (
                                    <p className="text-[13px] italic leading-relaxed mt-1" style={{ fontFamily: SERIF, color: '#b8bec6' }}>
                                      {c.comment}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                )}
              </div>
            </GlassCard>
          </div>
        </>
      )}
    </div>
  );
}
