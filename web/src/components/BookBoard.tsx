'use client';

import { useMemo, useRef, useState, type CSSProperties, type Dispatch, type PointerEvent, type SetStateAction } from 'react';
import Link from 'next/link';
import { otherSide, type BookConnection, type BookNote } from '@/lib/bookNotes';
import {
  addBoardGroup,
  deleteBoardGroup,
  GROUP_COLORS,
  saveCardPlaces,
  updateBoardGroup,
  type BoardGroup,
  type BoardItem,
  type CardPlace,
  type GroupColor,
} from '@/lib/bookBoard';

/**
 * The board view of a book page: every quote, idea, page note and connection
 * as an index card the reader can drag around and gather into named groups.
 *
 * A card belongs to the group its centre sits in, so what the reader sees is
 * what is stored: dropping a card into a group joins it, dragging it out
 * leaves, moving a group carries its cards, and resizing one re-counts them.
 * A card that has never been moved is laid out in a column by kind, below
 * everything that has; the first move on the board fixes those in place too,
 * so later moves never shuffle them.
 *
 * With allBooks set, the same board holds the cards of every book (the web
 * notes page, /focus/notes): each card names its book, and the board's places
 * and groups are kept under ALL_BOOKS_KEY rather than a book's key.
 */

export const CARD_W = 240;
export const CARD_H = 160;
const GAP = 24;
const PAD = 24;
const DRAG_THRESHOLD = 4;
const MIN_GROUP_W = CARD_W + 32;
const MIN_GROUP_H = CARD_H + 56;

const GOLD = '#c9a84c';
const MONO = 'var(--font-mono, monospace)';
const SERIF = 'var(--font-serif, Georgia, serif)';
const SANS = 'var(--font-sans, system-ui)';
const TEXT = '#e6eef8';
const MUTED = '#9aa0a6';

export const GROUP_HEX: Record<GroupColor, string> = {
  gold: '#c9a84c',
  sage: '#8fae8b',
  blue: '#7ea6d6',
  rose: '#d69a9a',
  slate: '#9aa3ad',
};

export type CardKind = 'quote' | 'idea' | 'page' | 'connection';

export const CARD_KIND_LABEL: Record<CardKind, string> = {
  quote: 'Quote',
  idea: 'Idea',
  page: 'Page',
  connection: 'Connection',
};

export interface BoardCard {
  /** n:<note id> or c:<connection id> */
  id: string;
  kind: CardKind;
  note?: BookNote;
  connection?: BookConnection;
  created_at: string;
}

export interface Placed {
  x: number;
  y: number;
  groupId: string | null;
  /** False for a card laid out by kind that has no stored place yet. */
  saved: boolean;
}

type Point = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };

export function boardCards(notes: BookNote[], connections: BookConnection[]): BoardCard[] {
  return [
    ...notes.map(n => ({ id: `n:${n.id}`, kind: n.kind as CardKind, note: n, created_at: n.created_at })),
    ...connections.map(c => ({ id: `c:${c.id}`, kind: 'connection' as const, connection: c, created_at: c.created_at })),
  ];
}

/** Where every card sits: its stored place, or a column by kind for the rest. */
export function layoutCards(cards: BoardCard[], items: BoardItem[], groups: BoardGroup[]): Map<string, Placed> {
  const byNote = new Map<string, BoardItem>();
  const byConn = new Map<string, BoardItem>();
  for (const i of items) {
    if (i.note_id) byNote.set(i.note_id, i);
    if (i.connection_id) byConn.set(i.connection_id, i);
  }
  const out = new Map<string, Placed>();
  let bottom = 0;
  const unplaced: BoardCard[] = [];
  for (const card of cards) {
    const item = card.note ? byNote.get(card.note.id) : card.connection ? byConn.get(card.connection.id) : undefined;
    if (item) {
      out.set(card.id, { x: item.x, y: item.y, groupId: item.group_id, saved: true });
      bottom = Math.max(bottom, item.y + CARD_H);
    } else {
      unplaced.push(card);
    }
  }
  for (const g of groups) bottom = Math.max(bottom, g.y + g.h);
  const startY = bottom > 0 ? bottom + 48 : PAD;
  const column: Record<CardKind, number> = { quote: 0, idea: 1, page: 2, connection: 3 };
  const colY = [startY, startY, startY, startY];
  for (const card of unplaced) {
    const c = column[card.kind];
    out.set(card.id, { x: PAD + c * (CARD_W + GAP), y: colY[c], groupId: null, saved: false });
    colY[c] += CARD_H + 16;
  }
  return out;
}

/** The group a card at this place belongs to: the topmost one holding its centre. */
export function groupAt(p: Point, groups: BoardGroup[]): BoardGroup | null {
  const cx = p.x + CARD_W / 2;
  const cy = p.y + CARD_H / 2;
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h) return g;
  }
  return null;
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

type Drag =
  | { type: 'card'; cardId: string; start: Point; origin: Point; moved: boolean }
  | { type: 'group'; groupId: string; start: Point; origin: Rect; members: { id: string; origin: Point }[]; moved: boolean }
  | { type: 'resize'; groupId: string; start: Point; origin: Rect; moved: boolean };

type Live = { cards: Record<string, Point>; group?: Rect & { id: string } };

const clampPoint = (p: Point): Point => ({ x: Math.max(0, Math.round(p.x)), y: Math.max(0, Math.round(p.y)) });

// Pointer presses on a link, button or field act on that control, never drag.
const fromControl = (e: PointerEvent) => !!(e.target as HTMLElement).closest('a, button, input, textarea');

const clamp = (lines: number): CSSProperties => ({
  display: '-webkit-box',
  WebkitLineClamp: lines,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
});

export default function BookBoard(props: {
  bookKey: string;
  notes: BookNote[];
  connections: BookConnection[];
  groups: BoardGroup[];
  items: BoardItem[];
  setGroups: Dispatch<SetStateAction<BoardGroup[]>>;
  setItems: Dispatch<SetStateAction<BoardItem[]>>;
  /** False when the board tables could not be read; the board still works but keeps nothing. */
  canSave: boolean;
  editingNoteId: string | null;
  onOpenNote: (note: BookNote) => void;
  onRemoveConnection: (c: BookConnection) => void;
  hrefFor: (other: { key: string; title: string }) => string;
  onError: (msg: string) => void;
  /** Cards from every book: each card names its book. */
  allBooks?: boolean;
  /** Cards to draw. The rest keep their places but are hidden, so a filter
   *  never moves anything. */
  visible?: (card: BoardCard) => boolean;
}) {
  const {
    bookKey, notes, connections, groups, items, setGroups, setItems, canSave,
    editingNoteId, onOpenNote, onRemoveConnection, hrefFor, onError, allBooks = false, visible,
  } = props;

  const cards = useMemo(() => boardCards(notes, connections), [notes, connections]);
  const places = useMemo(() => layoutCards(cards, items, groups), [cards, items, groups]);
  const linksByNote = useMemo(() => {
    const m = new Map<string, BookConnection[]>();
    for (const c of connections) if (c.note_id) m.set(c.note_id, [...(m.get(c.note_id) ?? []), c]);
    return m;
  }, [connections]);

  const [live, setLive] = useState<Live | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const posOf = (cardId: string): Point => live?.cards[cardId] ?? places.get(cardId) ?? { x: PAD, y: PAD };
  const rectOf = (g: BoardGroup): Rect => (live?.group?.id === g.id ? live.group : g);

  // ── Saving ──────────────────────────────────────────────────────────────

  /** Bring every card's group in line with where it now sits, store what
   *  changed, and fix in place any card still laid out by kind. */
  const reconcile = (moved: Map<string, Point>, nextGroups: BoardGroup[]) => {
    const changes: (CardPlace & { cardId: string })[] = [];
    for (const card of cards) {
      const cur = places.get(card.id);
      if (!cur) continue;
      const p = moved.get(card.id) ?? { x: cur.x, y: cur.y };
      const groupId = groupAt(p, nextGroups)?.id ?? null;
      if (cur.saved && cur.x === p.x && cur.y === p.y && cur.groupId === groupId) continue;
      changes.push({
        cardId: card.id,
        noteId: card.note?.id,
        connectionId: card.connection?.id,
        x: p.x,
        y: p.y,
        groupId,
      });
    }
    if (changes.length === 0) return;

    setItems(prev => {
      const next = [...prev];
      for (const ch of changes) {
        const at = next.findIndex(i => (ch.noteId ? i.note_id === ch.noteId : i.connection_id === ch.connectionId));
        const item: BoardItem = {
          id: at >= 0 ? next[at].id : `local:${ch.cardId}`,
          book_key: bookKey,
          note_id: ch.noteId ?? null,
          connection_id: ch.connectionId ?? null,
          group_id: ch.groupId,
          x: ch.x,
          y: ch.y,
        };
        if (at >= 0) next[at] = item;
        else next.push(item);
      }
      return next;
    });

    // A group made while the board could not save has a local id the database
    // has never seen, so nothing is written for it.
    if (canSave) {
      saveCardPlaces(bookKey, changes).then(ok => {
        if (!ok) onError('The board could not be saved. Your last move may not be kept.');
      });
    }
  };

  // ── Cards ───────────────────────────────────────────────────────────────

  const cardDown = (e: PointerEvent<HTMLDivElement>, card: BoardCard) => {
    if (e.button !== 0 || fromControl(e)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { type: 'card', cardId: card.id, start: { x: e.clientX, y: e.clientY }, origin: posOf(card.id), moved: false };
  };

  const cardMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.type !== 'card') return;
    const dx = e.clientX - d.start.x;
    const dy = e.clientY - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!d.moved) { d.moved = true; setDraggingId(d.cardId); }
    setLive({ cards: { [d.cardId]: clampPoint({ x: d.origin.x + dx, y: d.origin.y + dy }) } });
  };

  const cardUp = (e: PointerEvent<HTMLDivElement>, card: BoardCard) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.type !== 'card') return;
    if (!d.moved) {
      if (card.note) onOpenNote(card.note);
      return;
    }
    const p = clampPoint({ x: d.origin.x + e.clientX - d.start.x, y: d.origin.y + e.clientY - d.start.y });
    reconcile(new Map([[d.cardId, p]]), groups);
    setLive(null);
    setDraggingId(null);
  };

  // ── Groups ──────────────────────────────────────────────────────────────

  const groupDown = (e: PointerEvent<HTMLDivElement>, g: BoardGroup, type: 'group' | 'resize') => {
    if (e.button !== 0 || (type === 'group' && fromControl(e))) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const origin = { x: g.x, y: g.y, w: g.w, h: g.h };
    const start = { x: e.clientX, y: e.clientY };
    drag.current = type === 'group'
      ? {
          type,
          groupId: g.id,
          start,
          origin,
          members: cards.filter(c => places.get(c.id)?.groupId === g.id).map(c => ({ id: c.id, origin: posOf(c.id) })),
          moved: false,
        }
      : { type, groupId: g.id, start, origin, moved: false };
  };

  const groupMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.type === 'card') return;
    const dx = e.clientX - d.start.x;
    const dy = e.clientY - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!d.moved) { d.moved = true; setDraggingId(`g:${d.groupId}`); }
    if (d.type === 'group') {
      const x = Math.max(0, Math.round(d.origin.x + dx));
      const y = Math.max(0, Math.round(d.origin.y + dy));
      const sx = x - d.origin.x;
      const sy = y - d.origin.y;
      const moved: Record<string, Point> = {};
      for (const m of d.members) moved[m.id] = clampPoint({ x: m.origin.x + sx, y: m.origin.y + sy });
      setLive({ cards: moved, group: { id: d.groupId, x, y, w: d.origin.w, h: d.origin.h } });
    } else {
      setLive({
        cards: {},
        group: {
          id: d.groupId,
          x: d.origin.x,
          y: d.origin.y,
          w: Math.max(MIN_GROUP_W, Math.round(d.origin.w + dx)),
          h: Math.max(MIN_GROUP_H, Math.round(d.origin.h + dy)),
        },
      });
    }
  };

  const groupUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.type === 'card' || !d.moved || !live?.group) return;
    const r = live.group;
    const fields = d.type === 'group' ? { x: r.x, y: r.y } : { w: r.w, h: r.h };
    const nextGroups = groups.map(g => (g.id === d.groupId ? { ...g, ...fields } : g));
    setGroups(nextGroups);
    reconcile(new Map(Object.entries(live.cards)), nextGroups);
    setLive(null);
    setDraggingId(null);
    if (canSave && !d.groupId.startsWith('local:')) {
      updateBoardGroup(d.groupId, fields).then(ok => {
        if (!ok) onError('The group could not be saved. Try again in a moment.');
      });
    }
  };

  /** A new group goes in the first clear space in view, so it starts empty. */
  const newGroup = async () => {
    const w = CARD_W * 2 + 64;
    const h = CARD_H + 96;
    const view = scroller.current;
    const left = (view?.scrollLeft ?? 0) + PAD;
    const top = (view?.scrollTop ?? 0) + PAD;
    const taken: Rect[] = [
      ...groups.map(g => ({ x: g.x, y: g.y, w: g.w, h: g.h })),
      ...cards.map(c => ({ ...posOf(c.id), w: CARD_W, h: CARD_H })),
    ];
    let spot: Point | null = null;
    for (let row = 0; row < 40 && !spot; row++) {
      for (let col = 0; col < 4 && !spot; col++) {
        const r = { x: left + col * (CARD_W + GAP), y: top + row * 40, w, h };
        if (!taken.some(t => overlaps(r, t))) spot = { x: r.x, y: r.y };
      }
    }
    if (!spot) spot = { x: PAD, y: Math.max(PAD, ...taken.map(t => t.y + t.h)) + 48 };

    const color = GROUP_COLORS[groups.length % GROUP_COLORS.length];
    const fields = { name: `Group ${groups.length + 1}`, color, x: spot.x, y: spot.y, w, h };
    let made: BoardGroup | null = null;
    if (canSave) {
      made = await addBoardGroup(bookKey, fields);
      if (!made) { onError('The group could not be made. Try again in a moment.'); return; }
    } else {
      made = { id: `local:${Date.now()}`, book_key: bookKey, created_at: new Date().toISOString(), ...fields };
    }
    const nextGroups = [...groups, made];
    setGroups(nextGroups);
    reconcile(new Map(), nextGroups);
  };

  const renameGroup = (g: BoardGroup, raw: string) => {
    const name = raw.trim() || 'Group';
    if (name === g.name) return;
    setGroups(prev => prev.map(x => (x.id === g.id ? { ...x, name } : x)));
    if (canSave && !g.id.startsWith('local:')) updateBoardGroup(g.id, { name });
  };

  const recolorGroup = (g: BoardGroup) => {
    const color = GROUP_COLORS[(GROUP_COLORS.indexOf(g.color) + 1) % GROUP_COLORS.length];
    setGroups(prev => prev.map(x => (x.id === g.id ? { ...x, color } : x)));
    if (canSave && !g.id.startsWith('local:')) updateBoardGroup(g.id, { color });
  };

  const removeGroup = async (g: BoardGroup) => {
    if (!window.confirm(`Remove the group "${g.name}"? Its cards stay where they are.`)) return;
    if (canSave && !g.id.startsWith('local:') && !(await deleteBoardGroup(g.id))) {
      onError('The group could not be removed. Try again in a moment.');
      return;
    }
    const nextGroups = groups.filter(x => x.id !== g.id);
    setGroups(nextGroups);
    reconcile(new Map(), nextGroups);
  };

  // ── Render ──────────────────────────────────────────────────────────────

  let maxX = 0;
  let maxY = 0;
  for (const c of cards) {
    const p = posOf(c.id);
    maxX = Math.max(maxX, p.x + CARD_W);
    maxY = Math.max(maxY, p.y + CARD_H);
  }
  for (const g of groups) {
    const r = rectOf(g);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  const canvasW = Math.max(1100, maxX + 320);
  const canvasH = Math.max(640, maxY + 240);

  const groupNames = new Map(groups.map(g => [g.id, g.name]));
  const shown = visible ? cards.filter(visible) : cards;

  return (
    <div>
      <div className="flex items-center gap-3 mb-2 flex-wrap">
        <button
          onClick={newGroup}
          className="rounded-full px-3 py-1 text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-80"
          style={{ fontFamily: MONO, color: GOLD, border: '1px solid rgba(201,168,76,0.35)' }}
        >
          + Group
        </button>
        <span className="text-[11px]" style={{ fontFamily: MONO, color: MUTED }}>
          Drag cards to arrange them. Drop one inside a group to add it.
        </span>
      </div>
      {!canSave && (
        <p className="text-[11px] mb-2" style={{ fontFamily: MONO, color: '#e0b070' }}>
          The board can&apos;t save yet, so arrangements here last until you leave the page.
        </p>
      )}

      <div
        ref={scroller}
        className="relative overflow-auto rounded-xl"
        style={{
          height: '70vh',
          minHeight: 420,
          border: '1px solid rgba(255,255,255,0.07)',
          background: 'rgba(0,0,0,0.18)',
        }}
      >
        <div
          className="relative"
          style={{
            width: canvasW,
            height: canvasH,
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        >
          {shown.length === 0 && groups.length === 0 && (
            <p className="absolute text-[13px] italic" style={{ left: PAD, top: PAD, fontFamily: SERIF, color: MUTED }}>
              {cards.length > 0
                ? 'No cards match these filters.'
                : allBooks
                  ? 'No notes yet. Open a book from Focus and keep a quote, an idea or a page, and it shows up here.'
                  : 'Nothing on the board yet. Add a quote, an idea or a page above, and it lands here as a card.'}
            </p>
          )}

          {/* ── Groups, beneath the cards ─────────────────────────── */}
          {groups.map(g => {
            const r = rectOf(g);
            const hex = GROUP_HEX[g.color] ?? GOLD;
            const lifted = draggingId === `g:${g.id}`;
            return (
              <div
                key={g.id}
                className="absolute rounded-2xl"
                style={{
                  left: r.x,
                  top: r.y,
                  width: r.w,
                  height: r.h,
                  zIndex: lifted ? 40 : 1,
                  background: `${hex}12`,
                  border: `1px dashed ${hex}88`,
                }}
              >
                <div
                  className="flex items-center gap-2 px-3 py-2 cursor-grab active:cursor-grabbing select-none"
                  style={{ touchAction: 'none' }}
                  onPointerDown={e => groupDown(e, g, 'group')}
                  onPointerMove={groupMove}
                  onPointerUp={groupUp}
                  onPointerCancel={groupUp}
                >
                  <button
                    onClick={() => recolorGroup(g)}
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ background: hex }}
                    aria-label="Change the group's colour"
                    title="Change colour"
                  />
                  <input
                    key={`${g.id}:${g.name}`}
                    defaultValue={g.name}
                    onBlur={e => renameGroup(g, e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                    className="flex-1 min-w-0 bg-transparent outline-none text-[11px] tracking-[1.2px] uppercase"
                    style={{ fontFamily: MONO, color: hex }}
                    aria-label="Group name"
                  />
                  <span className="text-[10px]" style={{ fontFamily: MONO, color: MUTED }}>
                    {shown.filter(c => places.get(c.id)?.groupId === g.id).length}
                  </span>
                  <button
                    onClick={() => removeGroup(g)}
                    className="text-[11px] transition-colors hover:text-red-400"
                    style={{ color: MUTED }}
                    aria-label="Remove group"
                    title="Remove group (its cards stay)"
                  >
                    ✕
                  </button>
                </div>
                <div
                  className="absolute right-0 bottom-0 w-5 h-5 cursor-nwse-resize"
                  style={{ touchAction: 'none' }}
                  onPointerDown={e => groupDown(e, g, 'resize')}
                  onPointerMove={groupMove}
                  onPointerUp={groupUp}
                  onPointerCancel={groupUp}
                  aria-label="Resize group"
                  title="Drag to resize"
                >
                  <span
                    className="absolute right-1.5 bottom-1.5 w-2.5 h-2.5"
                    style={{ borderRight: `2px solid ${hex}`, borderBottom: `2px solid ${hex}` }}
                  />
                </div>
              </div>
            );
          })}

          {/* ── Cards ─────────────────────────────────────────────── */}
          {shown.map(card => {
            const p = posOf(card.id);
            const lifted = draggingId === card.id;
            const editing = !!card.note && card.note.id === editingNoteId;
            const groupId = places.get(card.id)?.groupId ?? null;
            const accent = groupId ? GROUP_HEX[groups.find(g => g.id === groupId)?.color ?? 'gold'] : GOLD;
            return (
              <div
                key={card.id}
                className="absolute rounded-xl px-3 py-2.5 flex flex-col cursor-grab active:cursor-grabbing select-none"
                style={{
                  left: p.x,
                  top: p.y,
                  width: CARD_W,
                  height: CARD_H,
                  zIndex: lifted ? 50 : 2,
                  touchAction: 'none',
                  background: '#141c2b',
                  border: `1px solid ${editing ? GOLD : 'rgba(255,255,255,0.09)'}`,
                  borderTop: `3px solid ${accent}`,
                  boxShadow: lifted ? '0 12px 28px rgba(0,0,0,0.45)' : '0 2px 6px rgba(0,0,0,0.25)',
                  transform: lifted ? 'rotate(-1deg)' : undefined,
                }}
                onPointerDown={e => cardDown(e, card)}
                onPointerMove={cardMove}
                onPointerUp={e => cardUp(e, card)}
                onPointerCancel={() => { drag.current = null; setLive(null); setDraggingId(null); }}
                title={card.note ? 'Drag to move. Click to edit.' : 'Drag to move.'}
              >
                <div className="flex justify-between items-center mb-1.5 gap-2">
                  <span className="text-[9px] tracking-[1.4px] uppercase truncate" style={{ fontFamily: MONO, color: GOLD }}>
                    {CARD_KIND_LABEL[card.kind]}
                    {groupId && groupNames.get(groupId) ? (
                      <span style={{ color: MUTED }}> · {groupNames.get(groupId)}</span>
                    ) : null}
                  </span>
                  {card.note?.page != null && (
                    <span className="text-[11px] font-bold shrink-0" style={{ fontFamily: MONO, color: GOLD }}>
                      p. {card.note.page}
                    </span>
                  )}
                  {card.connection && (
                    <button
                      onClick={() => onRemoveConnection(card.connection as BookConnection)}
                      className="text-[10px] shrink-0 transition-colors hover:text-red-400"
                      style={{ color: MUTED }}
                      aria-label="Remove connection"
                      title="Remove connection"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {card.note && (
                  <>
                    {card.note.body ? (
                      card.note.kind === 'quote' ? (
                        <p
                          className="text-[14px] italic leading-snug pl-2 whitespace-pre-wrap"
                          style={{ ...clamp(allBooks ? 4 : 5), fontFamily: SERIF, color: '#e0d5b5', borderLeft: `2px solid ${GOLD}` }}
                        >
                          {card.note.body}
                        </p>
                      ) : (
                        <p className="text-[13px] leading-snug whitespace-pre-wrap" style={{ ...clamp(allBooks ? 4 : 5), fontFamily: SANS, color: '#e0e0e0' }}>
                          {card.note.body}
                        </p>
                      )
                    ) : (
                      <p className="text-[12px] italic" style={{ fontFamily: SERIF, color: MUTED }}>No words yet</p>
                    )}
                    {allBooks ? (
                      <Link
                        href={hrefFor({ key: card.note.book_key, title: card.note.book_title })}
                        className="mt-auto pt-1 text-[11px] truncate transition-opacity hover:opacity-80"
                        style={{ fontFamily: SERIF, color: TEXT }}
                        title={`Open ${card.note.book_title}`}
                      >
                        {card.note.book_title}
                        {(linksByNote.get(card.note.id)?.length ?? 0) > 0 && (
                          <span style={{ fontFamily: MONO, color: GOLD }}> · ↳ {linksByNote.get(card.note.id)?.length}</span>
                        )}
                      </Link>
                    ) : (linksByNote.get(card.note.id)?.length ?? 0) > 0 && (
                      <div className="mt-auto pt-1 flex gap-1 overflow-hidden">
                        {(linksByNote.get(card.note.id) ?? []).slice(0, 2).map(c => {
                          const other = otherSide(c, bookKey);
                          return (
                            <Link
                              key={c.id}
                              href={hrefFor(other)}
                              className="rounded-full px-2 py-0.5 text-[10px] truncate max-w-[110px] transition-opacity hover:opacity-80"
                              style={{ fontFamily: SANS, color: GOLD, background: 'rgba(201,168,76,0.1)' }}
                            >
                              ↳ {other.title}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {card.connection && allBooks && (() => {
                  const c = card.connection;
                  const from = { key: c.from_book_key, title: c.from_book_title };
                  const to = { key: c.to_book_key, title: c.to_book_title };
                  return (
                    <>
                      <Link
                        href={hrefFor(from)}
                        className="text-[13px] font-medium truncate transition-opacity hover:opacity-80"
                        style={{ fontFamily: SERIF, color: TEXT }}
                      >
                        {from.title}
                      </Link>
                      <Link
                        href={hrefFor(to)}
                        className="text-[13px] font-medium truncate transition-opacity hover:opacity-80"
                        style={{ fontFamily: SERIF, color: TEXT }}
                      >
                        ↳ {to.title}
                      </Link>
                      {c.note && (
                        <p className="text-[12px] leading-snug mt-1" style={{ ...clamp(2), fontFamily: SANS, color: '#e0d5b5' }}>
                          Your {c.note.kind}
                          {c.note.page != null ? ` on p. ${c.note.page}` : ''}
                          {c.note.body ? `: ${c.note.body}` : ''}
                        </p>
                      )}
                      {c.comment && (
                        <p className="text-[12px] italic leading-snug mt-1" style={{ ...clamp(c.note ? 1 : 3), fontFamily: SERIF, color: '#b8bec6' }}>
                          {c.comment}
                        </p>
                      )}
                    </>
                  );
                })()}

                {card.connection && !allBooks && (() => {
                  const c = card.connection;
                  const other = otherSide(c, bookKey);
                  const fromHere = c.from_book_key === bookKey;
                  return (
                    <>
                      <Link
                        href={hrefFor(other)}
                        className="text-[14px] font-medium truncate transition-opacity hover:opacity-80"
                        style={{ fontFamily: SERIF, color: TEXT }}
                      >
                        ↳ {other.title}
                      </Link>
                      {c.note && (
                        <p className="text-[12px] leading-snug mt-1" style={{ ...clamp(2), fontFamily: SANS, color: '#e0d5b5' }}>
                          {fromHere ? 'From your ' : `From ${other.title}, your `}
                          {c.note.kind}
                          {c.note.page != null ? ` on p. ${c.note.page}` : ''}
                          {c.note.body ? `: ${c.note.body}` : ''}
                        </p>
                      )}
                      {c.comment && (
                        <p className="text-[12px] italic leading-snug mt-1" style={{ ...clamp(c.note ? 2 : 4), fontFamily: SERIF, color: '#b8bec6' }}>
                          {c.comment}
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
