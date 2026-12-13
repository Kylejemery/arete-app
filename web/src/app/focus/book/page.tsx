'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import GlassCard from '@/components/GlassCard';
import ChapterRule from '@/components/ChapterRule';
import PassageQuestionBlock from '@/components/PassageQuestionBlock';
import BookWords, { WORD_INPUT_ID } from '@/components/BookWords';
import { getBookWords, type BookWord } from '@/lib/bookWords';
import BookBoard, { boardCards, CARD_KIND_LABEL, layoutCards } from '@/components/BookBoard';
import { getBoard, type BoardGroup, type BoardItem } from '@/lib/bookBoard';
import { downloadXlsx, type CellValue } from '@/lib/xlsx';
import {
  addBookConnection,
  addBookNote,
  bookHref,
  deleteBookConnection,
  deleteBookNote,
  getBookConnections,
  getBookNotes,
  getMyBooks,
  NOTE_KINDS,
  otherSide,
  updateBookNote,
  type BookConnection,
  type BookNote,
  type BookNoteKind,
  type BookRef,
} from '@/lib/bookNotes';

/**
 * A book's own page, reached from its card in Focus or Progress: the reader's
 * commonplace book for it. The web twin of the mobile app's app/book/[key].tsx,
 * on the same tables. The book is named by ?key= (see bookKey()), with title
 * and author passed along so the header draws before reading_data loads.
 * Under the notes, in either view, sits the book's word list
 * (components/BookWords.tsx): words the reader did not know, each defined
 * from a free dictionary.
 */

type Filter = 'all' | BookNoteKind;
type View = 'board' | 'list';

const VIEW_KEY = 'arete.bookPage.view';

const GOLD = '#c9a84c';
const MONO = 'var(--font-mono, monospace)';
const SERIF = 'var(--font-serif, Georgia, serif)';
const SANS = 'var(--font-sans, system-ui)';
const TEXT = '#e6eef8';
const MUTED = '#9aa0a6';

const KIND_LABEL: Record<BookNoteKind, string> = { quote: 'Quote', idea: 'Idea', page: 'Page' };

const BODY_PLACEHOLDER: Record<BookNoteKind, string> = {
  quote: 'The words, as the author wrote them',
  idea: 'What the book set you thinking',
  page: 'What is on this page worth coming back to',
};

const inputStyle = {
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.1)',
  color: TEXT,
  fontFamily: SANS,
};

const kicker = (color = GOLD) => ({ fontFamily: MONO, color });

export default function BookPageRoute() {
  return (
    <Suspense fallback={null}>
      <BookPage />
    </Suspense>
  );
}

function BookPage() {
  const router = useRouter();
  const search = useSearchParams();
  const key = search.get('key') ?? '';
  const paramTitle = search.get('title');
  const paramAuthor = search.get('author');

  const [books, setBooks] = useState<BookRef[]>([]);
  const [notes, setNotes] = useState<BookNote[]>([]);
  const [connections, setConnections] = useState<BookConnection[]>([]);
  const [words, setWords] = useState<BookWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState('');

  // Note editor: null when closed, 'new' for a new note, else the note's id.
  const [editorFor, setEditorFor] = useState<string | null>(null);
  const [draftKind, setDraftKind] = useState<BookNoteKind>('quote');
  const [draftBody, setDraftBody] = useState('');
  const [draftPage, setDraftPage] = useState('');
  const [saving, setSaving] = useState(false);

  // Connection picker: open with or without a note to hang from.
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkNote, setLinkNote] = useState<BookNote | null>(null);
  const [linkComment, setLinkComment] = useState('');

  // Board view: where each card sits and the groups drawn around them.
  const [view, setView] = useState<View>('board');
  const [groups, setGroups] = useState<BoardGroup[]>([]);
  const [items, setItems] = useState<BoardItem[]>([]);
  const [boardOk, setBoardOk] = useState(true);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_KEY);
      if (saved === 'board' || saved === 'list') setView(saved);
    } catch {
      // Storage can be blocked; the board is the default either way.
    }
  }, []);

  const chooseView = (v: View) => {
    setView(v);
    try { window.localStorage.setItem(VIEW_KEY, v); } catch { /* not kept, which is fine */ }
  };

  const thisBook: BookRef = useMemo(() => {
    const found = books.find(b => b.key === key);
    return found ?? { key, title: paramTitle || 'Untitled', author: paramAuthor || null, status: 'reading' };
  }, [books, key, paramTitle, paramAuthor]);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace('/login'); return; }
    if (!key) { setLoading(false); return; }
    const [b, n, c, board, w] = await Promise.all([
      getMyBooks(), getBookNotes(key), getBookConnections(key), getBoard(key), getBookWords(key),
    ]);
    setBooks(b);
    setNotes(n);
    setConnections(c);
    setWords(w);
    setGroups(board.groups);
    setItems(board.items);
    setBoardOk(board.ok);
    setLoading(false);
  }, [key, router]);

  useEffect(() => {
    setLoading(true);
    setFilter('all');
    setEditorFor(null);
    setLinkOpen(false);
    load();
  }, [load]);

  const shownNotes = filter === 'all' ? notes : notes.filter(n => n.kind === filter);
  const otherBooks = books.filter(b => b.key !== key);
  const booksByKey = useMemo(() => new Map(books.map(b => [b.key, b])), [books]);
  const editingNote = editorFor && editorFor !== 'new' ? notes.find(n => n.id === editorFor) ?? null : null;

  const counts: Record<Filter, number> = {
    all: notes.length,
    quote: notes.filter(n => n.kind === 'quote').length,
    idea: notes.filter(n => n.kind === 'idea').length,
    page: notes.filter(n => n.kind === 'page').length,
  };

  // ── Notes ────────────────────────────────────────────────────────────────

  const openNewNote = (kind: BookNoteKind) => {
    setLinkOpen(false);
    setError('');
    setDraftKind(kind);
    setDraftBody('');
    setDraftPage('');
    setEditorFor('new');
  };

  const openEditNote = (note: BookNote) => {
    setLinkOpen(false);
    setError('');
    setDraftKind(note.kind);
    setDraftBody(note.body);
    setDraftPage(note.page != null ? String(note.page) : '');
    setEditorFor(note.id);
  };

  const saveNote = async () => {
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
    const fields = { kind: draftKind, body, page: pageNum };
    const saved = editingNote
      ? await updateBookNote(editingNote.id, fields, editingNote)
      : await addBookNote(thisBook, fields);
    setSaving(false);
    if (!saved) { setError('The note could not be saved. Try again in a moment.'); return; }
    setNotes(prev => editingNote ? prev.map(n => (n.id === saved.id ? saved : n)) : [saved, ...prev]);
    setEditorFor(null);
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
      setEditorFor(null);
    } else {
      setError('The note could not be deleted. Try again in a moment.');
    }
  };

  // ── Connections ─────────────────────────────────────────────────────────

  const openLink = (note: BookNote | null) => {
    setEditorFor(null);
    setError('');
    setLinkNote(note);
    setLinkComment('');
    setLinkOpen(true);
  };

  const connectTo = async (target: BookRef) => {
    const ok = await addBookConnection({
      from: { key: thisBook.key, title: thisBook.title },
      to: { key: target.key, title: target.title },
      noteId: linkNote?.id ?? null,
      comment: linkComment,
    });
    if (!ok) { setError('The connection could not be saved. Try again in a moment.'); return; }
    setLinkOpen(false);
    setLinkNote(null);
    setConnections(await getBookConnections(key));
  };

  const removeConnection = async (c: BookConnection) => {
    const other = otherSide(c, key);
    if (!window.confirm(`Remove this connection? It will go from both this book and ${other.title}.`)) return;
    if (await deleteBookConnection(c.id)) setConnections(prev => prev.filter(x => x.id !== c.id));
  };

  const hrefFor = (other: { key: string; title: string }) => {
    const ref = booksByKey.get(other.key);
    return bookHref({ key: other.key, title: ref?.title ?? other.title, author: ref?.author });
  };

  // ── Board and export ────────────────────────────────────────────────────

  // In the board view the editor and the link picker open above the board,
  // which may be scrolled well out of sight, so bring them into view.
  useEffect(() => {
    if (view === 'board' && (editorFor || linkOpen)) {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [view, editorFor, linkOpen]);

  /** Every card as a spreadsheet row, group by group in board order, then the
   *  cards in no group, each read top to bottom. */
  const exportToExcel = () => {
    const cards = boardCards(notes, connections);
    const places = layoutCards(cards, items, groups);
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
    const rows: CellValue[][] = sorted.map(card => {
      const gid = at(card.id).groupId;
      const group = gid ? groupName.get(gid) ?? '' : '';
      if (card.note) {
        const linked = connections
          .filter(c => c.note_id === card.note?.id)
          .map(c => otherSide(c, key).title)
          .join('; ');
        return [CARD_KIND_LABEL[card.kind], group, card.note.body, card.note.page, linked, '', day(card.created_at)];
      }
      const c = card.connection as BookConnection;
      const from = c.note
        ? `${KIND_LABEL[c.note.kind]}${c.note.page != null ? `, p. ${c.note.page}` : ''}${c.note.body ? `: ${c.note.body}` : ''}`
        : '';
      return [CARD_KIND_LABEL[card.kind], group, c.comment ?? '', c.note?.page ?? null, otherSide(c, key).title, from, day(card.created_at)];
    });
    const base = `${thisBook.title} notes`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Book notes';
    downloadXlsx(`${base}.xlsx`, {
      name: thisBook.title,
      columns: [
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

  /** The header's + Word chip: bring the word list into view and focus its box. */
  const goToWords = () => {
    const input = document.getElementById(WORD_INPUT_ID) as HTMLInputElement | null;
    if (!input) return;
    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    input.focus({ preventScroll: true });
  };

  // ── Render ──────────────────────────────────────────────────────────────

  const editor = (
    <div className="flex flex-col gap-2 mb-3">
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
        placeholder={BODY_PLACEHOLDER[draftKind]}
        value={draftBody}
        onChange={e => setDraftBody(e.target.value)}
        autoFocus={editorFor === 'new'}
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
          onClick={() => setEditorFor(null)}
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
        {editingNote && (
          <>
            <span className="flex-1" />
            <button
              onClick={() => openLink(editingNote)}
              className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
              style={kicker()}
            >
              Connect to a book
            </button>
            <button
              onClick={() => removeNote(editingNote)}
              className="text-[10px] tracking-[1px] uppercase transition-colors hover:text-red-400"
              style={kicker(MUTED)}
            >
              Delete
            </button>
          </>
        )}
      </div>
    </div>
  );

  const linkPicker = (
    <div className="flex flex-col gap-2 mb-4">
      <p className="text-[12px]" style={{ fontFamily: MONO, color: MUTED }}>
        {linkNote
          ? `Your ${KIND_LABEL[linkNote.kind].toLowerCase()}${linkNote.page != null ? ` on p. ${linkNote.page}` : ''}${linkNote.body ? `: ${linkNote.body.slice(0, 120)}${linkNote.body.length > 120 ? '…' : ''}` : ''}`
          : `${thisBook.title}, to another book`}
      </p>
      <input
        className="px-4 py-3 rounded-xl text-[14px] outline-none"
        style={inputStyle}
        placeholder="How they connect (optional)"
        value={linkComment}
        onChange={e => setLinkComment(e.target.value)}
      />
      {otherBooks.length === 0 ? (
        <p className="text-[13px] italic py-2" style={{ fontFamily: SERIF, color: MUTED }}>
          Add another book in Focus and it will appear here.
        </p>
      ) : (
        <div className="flex flex-col gap-1.5 max-h-[320px] overflow-y-auto">
          {otherBooks.map(b => (
            <button
              key={b.key}
              onClick={() => connectTo(b)}
              className="w-full text-left px-3 py-2.5 rounded-xl transition-colors hover:bg-white/[0.06]"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
            >
              <p className="text-[14px] font-medium truncate" style={{ fontFamily: SERIF, color: TEXT }}>{b.title}</p>
              <p className="text-[11px]" style={{ fontFamily: MONO, color: MUTED }}>
                {[b.author, b.status === 'finished' ? 'Finished' : 'Reading'].filter(Boolean).join(' · ')}
              </p>
            </button>
          ))}
        </div>
      )}
      <button
        onClick={() => { setLinkOpen(false); setLinkNote(null); }}
        className="self-start text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
        style={kicker(MUTED)}
      >
        Cancel
      </button>
    </div>
  );

  return (
    <div className="min-h-screen pb-8">
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="px-5 pt-3 pb-5">
        <div className="flex justify-between items-center mb-3">
          <Link
            href="/focus"
            className="text-[10px] tracking-[1.4px] uppercase transition-opacity hover:opacity-70"
            style={kicker(MUTED)}
          >
            ‹ Focus
          </Link>
          <Link
            href="/focus/notes"
            className="text-[10px] tracking-[1.4px] uppercase transition-opacity hover:opacity-70"
            style={kicker()}
          >
            All notes ›
          </Link>
        </div>
        <div className="text-[10px] tracking-[1.8px] uppercase mb-1" style={kicker()}>
          {thisBook.status === 'finished' ? 'Finished' : 'Reading'}
        </div>
        <h1 className="text-[30px] font-medium leading-tight tracking-tight" style={{ fontFamily: SERIF, color: TEXT }}>
          {thisBook.title}
        </h1>
        {thisBook.author && (
          <p className="text-[13px] mt-1" style={{ fontFamily: MONO, color: MUTED }}>{thisBook.author}</p>
        )}
        <div className="flex gap-2 mt-4">
          {NOTE_KINDS.map(k => (
            <button
              key={k.kind}
              onClick={() => openNewNote(k.kind)}
              className="rounded-full px-3 py-1.5 text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-80"
              style={{ fontFamily: MONO, color: GOLD, border: '1px solid rgba(201,168,76,0.35)' }}
            >
              + {k.label}
            </button>
          ))}
          {key && (
            <button
              onClick={goToWords}
              className="rounded-full px-3 py-1.5 text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-80"
              style={{ fontFamily: MONO, color: GOLD, border: '1px solid rgba(201,168,76,0.35)' }}
            >
              + Word
            </button>
          )}
        </div>
        {key && !loading && (
          <div className="flex items-center gap-3 mt-4 flex-wrap">
            <div className="flex rounded-full overflow-hidden" style={{ border: '1px solid rgba(201,168,76,0.35)' }}>
              {(['board', 'list'] as View[]).map(v => (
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
            <span className="flex-1" />
            <button
              onClick={exportToExcel}
              disabled={notes.length === 0 && connections.length === 0}
              className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70 disabled:opacity-40"
              style={kicker()}
              title="Download every card as an Excel sheet"
            >
              Export to Excel
            </button>
          </div>
        )}
      </div>

      <ChapterRule className="mx-5" />

      {error && (
        <p className="px-5 pb-3 text-[12px]" style={{ fontFamily: MONO, color: '#ff8a80' }}>{error}</p>
      )}

      {!key ? (
        <p className="px-5 text-[14px] italic" style={{ fontFamily: SERIF, color: MUTED }}>
          This book could not be found. Open it from Focus.
        </p>
      ) : loading ? (
        <p className="px-5 text-[13px]" style={{ fontFamily: MONO, color: MUTED }}>Loading</p>
      ) : view === 'board' ? (
        <>
          {(editorFor || linkOpen) && (
            <div ref={panelRef} className="px-4 pb-4 scroll-mt-4">
              <GlassCard>
                <div className="p-4">
                  <div className="text-[10px] tracking-[1.8px] uppercase mb-3" style={kicker()}>
                    {linkOpen
                      ? 'Connect to a book'
                      : editorFor === 'new'
                        ? `New ${KIND_LABEL[draftKind].toLowerCase()}`
                        : 'Edit note'}
                  </div>
                  {editorFor && editor}
                  {linkOpen && linkPicker}
                </div>
              </GlassCard>
            </div>
          )}

          {/* ── Board ──────────────────────────────────────────────── */}
          <div className="px-4 pb-4">
            <GlassCard>
              <div className="p-4">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-[10px] tracking-[1.8px] uppercase" style={kicker()}>Board</span>
                  {!linkOpen && (
                    <button
                      onClick={() => openLink(null)}
                      className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                      style={kicker()}
                    >
                      + Connect
                    </button>
                  )}
                </div>
                <BookBoard
                  bookKey={key}
                  notes={notes}
                  connections={connections}
                  groups={groups}
                  items={items}
                  setGroups={setGroups}
                  setItems={setItems}
                  canSave={boardOk}
                  editingNoteId={editorFor && editorFor !== 'new' ? editorFor : null}
                  onOpenNote={openEditNote}
                  onRemoveConnection={removeConnection}
                  hrefFor={hrefFor}
                  onError={setError}
                />
              </div>
            </GlassCard>
          </div>
        </>
      ) : (
        <>
          {/* ── Marginalia ─────────────────────────────────────────── */}
          <div className="px-4 pb-4">
            <GlassCard>
              <div className="p-4">
                <div className="text-[10px] tracking-[1.8px] uppercase mb-3" style={kicker()}>Marginalia</div>

                {editorFor === 'new' && editor}

                {notes.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {(['all', 'quote', 'idea', 'page'] as Filter[]).map(f => (
                      <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className="rounded-full px-2.5 py-1 text-[10px] tracking-[0.8px] uppercase transition-opacity hover:opacity-80"
                        style={{
                          fontFamily: MONO,
                          background: filter === f ? GOLD : 'rgba(201,168,76,0.08)',
                          color: filter === f ? '#0f1724' : GOLD,
                        }}
                      >
                        {f === 'all' ? 'All' : `${KIND_LABEL[f]}s`} · {counts[f]}
                      </button>
                    ))}
                  </div>
                )}

                {shownNotes.length === 0 && editorFor !== 'new' ? (
                  <p className="text-[13px] italic text-center py-3" style={{ fontFamily: SERIF, color: MUTED }}>
                    {notes.length === 0
                      ? 'Nothing kept from this book yet. A quote, an idea, a page to return to.'
                      : `No ${KIND_LABEL[filter as BookNoteKind].toLowerCase()}s yet.`}
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {shownNotes.map(note => {
                      if (editorFor === note.id) return <div key={note.id}>{editor}</div>;
                      const links = connections.filter(c => c.note_id === note.id);
                      return (
                        <div
                          key={note.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => openEditNote(note)}
                          onKeyDown={e => { if (e.key === 'Enter') openEditNote(note); }}
                          className="text-left px-3 py-3 rounded-xl cursor-pointer transition-colors hover:bg-white/[0.05]"
                          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
                          title="Edit this note"
                        >
                          <div className="flex justify-between items-center mb-1.5">
                            <span className="text-[10px] tracking-[1.4px] uppercase" style={kicker()}>
                              {KIND_LABEL[note.kind]}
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
                              <PassageQuestionBlock
                                note={note}
                                onUpdated={n => setNotes(prev => prev.map(x => (x.id === n.id ? n : x)))}
                              />
                            </>
                          ) : (
                            <p className="text-[14px] leading-relaxed whitespace-pre-wrap" style={{ fontFamily: SANS, color: '#e0e0e0' }}>
                              {note.body}
                            </p>
                          ))}
                          {links.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-2" onClick={e => e.stopPropagation()}>
                              {links.map(c => {
                                const other = otherSide(c, key);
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
                  </div>
                )}
              </div>
            </GlassCard>
          </div>

          {/* ── Connections ────────────────────────────────────────── */}
          <div className="px-4 pb-4">
            <GlassCard>
              <div className="p-4">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-[10px] tracking-[1.8px] uppercase" style={kicker()}>Connections</span>
                  {!linkOpen && (
                    <button
                      onClick={() => openLink(null)}
                      className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                      style={kicker()}
                    >
                      + Connect
                    </button>
                  )}
                </div>

                {linkOpen && linkPicker}

                {connections.length === 0 ? (
                  !linkOpen && (
                    <p className="text-[13px] italic text-center py-3" style={{ fontFamily: SERIF, color: MUTED }}>
                      No connections yet. Link this book, or one of its notes, to another book you keep.
                    </p>
                  )
                ) : (
                  <div className="flex flex-col gap-2">
                    {connections.map(c => {
                      const other = otherSide(c, key);
                      const fromHere = c.from_book_key === key;
                      return (
                        <div
                          key={c.id}
                          className="px-3 py-3 rounded-xl"
                          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
                        >
                          <div className="flex items-center gap-2">
                            <Link
                              href={hrefFor(other)}
                              className="flex-1 min-w-0 text-[15px] font-medium truncate transition-opacity hover:opacity-80"
                              style={{ fontFamily: SERIF, color: TEXT }}
                            >
                              ↳ {other.title}
                            </Link>
                            <button
                              onClick={() => removeConnection(c)}
                              className="text-[11px] transition-colors hover:text-red-400"
                              style={{ color: MUTED }}
                              aria-label="Remove connection"
                              title="Remove connection"
                            >
                              ✕
                            </button>
                          </div>
                          {c.note && (
                            <p className="text-[13px] leading-relaxed mt-2" style={{ fontFamily: SANS, color: '#e0d5b5' }}>
                              {fromHere ? 'From your ' : `From ${other.title}, your `}
                              {KIND_LABEL[c.note.kind].toLowerCase()}
                              {c.note.page != null ? ` on p. ${c.note.page}` : ''}
                              {c.note.body ? `: ${c.note.body}` : ''}
                            </p>
                          )}
                          {c.comment && (
                            <p className="text-[13px] italic mt-1.5" style={{ fontFamily: SERIF, color: '#b8bec6' }}>{c.comment}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </GlassCard>
          </div>
        </>
      )}

      {/* ── Words ─────────────────────────────────────────────────── */}
      {key && !loading && (
        <div className="px-4 pb-4">
          <BookWords book={thisBook} words={words} setWords={setWords} />
        </div>
      )}
    </div>
  );
}
