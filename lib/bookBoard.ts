import { supabase } from './supabase'
import type { BookConnection, BookNote } from './bookNotes'

/**
 * The book board: where each of a book's notes and connections sits on a
 * book page's board view, and the named groups the reader has drawn.
 * Tables: book_board_items and book_board_groups (migration 20261204160000).
 *
 * The phone and the web read and write the same rows in the same units, with
 * the same card size, so a board arranged on one looks the same on the other.
 * The phone draws the board scaled down to fit its screen; the stored places
 * are always at full size. Keep these constants in step with
 * web/src/components/BookBoard.tsx.
 *
 * Places are per book page. A connection shows on both of its books' pages,
 * and each page keeps its own place for it. A card with no row here has never
 * been moved, and the page lays it out by kind.
 */

/** The key the all-books board (All notes, /focus/notes on the web) keeps its places and groups under.
 *  No book has it: a book key is a book's id, or t: and its title and author. */
export const ALL_BOOKS_KEY = '__all__'

export type GroupColor = 'gold' | 'sage' | 'blue' | 'rose' | 'slate'

export const GROUP_COLORS: GroupColor[] = ['gold', 'sage', 'blue', 'rose', 'slate']

export interface BoardGroup {
  id: string
  book_key: string
  name: string
  color: GroupColor
  x: number
  y: number
  w: number
  h: number
  created_at: string
}

export interface BoardItem {
  id: string
  book_key: string
  note_id: string | null
  connection_id: string | null
  group_id: string | null
  x: number
  y: number
}

/** A card's place, as the page holds it before it is written. */
export interface CardPlace {
  noteId?: string
  connectionId?: string
  x: number
  y: number
  groupId: string | null
}

export interface Board {
  groups: BoardGroup[]
  items: BoardItem[]
  /** False when the board tables could not be read, so places will not save. */
  ok: boolean
}

async function getUserId(): Promise<string | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    return user?.id ?? null
  } catch {
    return null
  }
}

export async function getBoard(key: string): Promise<Board> {
  const [g, i] = await Promise.all([
    supabase.from('book_board_groups').select('*').eq('book_key', key).order('created_at'),
    supabase.from('book_board_items').select('*').eq('book_key', key),
  ])
  if (g.error) console.error('getBoard groups error:', g.error)
  if (i.error) console.error('getBoard items error:', i.error)
  return {
    groups: (g.data ?? []) as BoardGroup[],
    items: (i.data ?? []) as BoardItem[],
    ok: !g.error && !i.error,
  }
}

/** Write the places of the cards that moved. Notes and connections go apart,
 *  because each has its own unique key to upsert on. */
export async function saveCardPlaces(key: string, places: CardPlace[]): Promise<boolean> {
  if (places.length === 0) return true
  const userId = await getUserId()
  if (!userId) return false
  const now = new Date().toISOString()
  const row = (p: CardPlace) => ({
    user_id: userId,
    book_key: key,
    note_id: p.noteId ?? null,
    connection_id: p.connectionId ?? null,
    group_id: p.groupId,
    x: Math.round(p.x),
    y: Math.round(p.y),
    updated_at: now,
  })
  const noteRows = places.filter(p => p.noteId).map(row)
  const connRows = places.filter(p => p.connectionId).map(row)
  const results = await Promise.all([
    noteRows.length
      ? supabase.from('book_board_items').upsert(noteRows, { onConflict: 'user_id,book_key,note_id' })
      : null,
    connRows.length
      ? supabase.from('book_board_items').upsert(connRows, { onConflict: 'user_id,book_key,connection_id' })
      : null,
  ])
  let ok = true
  for (const r of results) {
    if (r?.error) {
      console.error('saveCardPlaces error:', r.error)
      ok = false
    }
  }
  return ok
}

export async function addBoardGroup(
  key: string,
  group: { name: string; color: GroupColor; x: number; y: number; w: number; h: number },
): Promise<BoardGroup | null> {
  const userId = await getUserId()
  if (!userId) return null
  const { data, error } = await supabase
    .from('book_board_groups')
    .insert({
      user_id: userId,
      book_key: key,
      name: group.name,
      color: group.color,
      x: Math.round(group.x),
      y: Math.round(group.y),
      w: Math.round(group.w),
      h: Math.round(group.h),
    })
    .select('*')
    .single()
  if (error) {
    console.error('addBoardGroup error:', error)
    return null
  }
  return data as BoardGroup
}

export async function updateBoardGroup(
  id: string,
  fields: Partial<Pick<BoardGroup, 'name' | 'color' | 'x' | 'y' | 'w' | 'h'>>,
): Promise<boolean> {
  const rounded: Record<string, unknown> = { ...fields, updated_at: new Date().toISOString() }
  for (const k of ['x', 'y', 'w', 'h'] as const) {
    if (typeof fields[k] === 'number') rounded[k] = Math.round(fields[k] as number)
  }
  const { error } = await supabase.from('book_board_groups').update(rounded).eq('id', id)
  if (error) {
    console.error('updateBoardGroup error:', error)
    return false
  }
  return true
}

/** Delete a group. Its cards stay where they are, ungrouped. */
export async function deleteBoardGroup(id: string): Promise<boolean> {
  const { error } = await supabase.from('book_board_groups').delete().eq('id', id)
  if (error) {
    console.error('deleteBoardGroup error:', error)
    return false
  }
  return true
}

// ----------------------------------------------------------------
// Layout, shared by the board and the export. Mirrors the web board.
// ----------------------------------------------------------------

export const CARD_W = 240
export const CARD_H = 160
export const BOARD_GAP = 24
export const BOARD_PAD = 24
export const MIN_GROUP_W = CARD_W + 32
export const MIN_GROUP_H = CARD_H + 56

export const GROUP_HEX: Record<GroupColor, string> = {
  gold: '#c9a84c',
  sage: '#8fae8b',
  blue: '#7ea6d6',
  rose: '#d69a9a',
  slate: '#9aa3ad',
}

export type CardKind = 'quote' | 'idea' | 'page' | 'connection'

export const CARD_KIND_LABEL: Record<CardKind, string> = {
  quote: 'Quote',
  idea: 'Idea',
  page: 'Page',
  connection: 'Connection',
}

export interface BoardCard {
  /** n:<note id> or c:<connection id> */
  id: string
  kind: CardKind
  note?: BookNote
  connection?: BookConnection
  created_at: string
}

export interface Placed {
  x: number
  y: number
  groupId: string | null
  /** False for a card laid out by kind that has no stored place yet. */
  saved: boolean
}

export type Point = { x: number; y: number }
export type Rect = { x: number; y: number; w: number; h: number }

export function boardCards(notes: BookNote[], connections: BookConnection[]): BoardCard[] {
  return [
    ...notes.map(n => ({ id: `n:${n.id}`, kind: n.kind as CardKind, note: n, created_at: n.created_at })),
    ...connections.map(c => ({ id: `c:${c.id}`, kind: 'connection' as const, connection: c, created_at: c.created_at })),
  ]
}

/** Where every card sits: its stored place, or a column by kind for the rest. */
export function layoutCards(cards: BoardCard[], items: BoardItem[], groups: BoardGroup[]): Map<string, Placed> {
  const byNote = new Map<string, BoardItem>()
  const byConn = new Map<string, BoardItem>()
  for (const i of items) {
    if (i.note_id) byNote.set(i.note_id, i)
    if (i.connection_id) byConn.set(i.connection_id, i)
  }
  const out = new Map<string, Placed>()
  let bottom = 0
  const unplaced: BoardCard[] = []
  for (const card of cards) {
    const item = card.note ? byNote.get(card.note.id) : card.connection ? byConn.get(card.connection.id) : undefined
    if (item) {
      out.set(card.id, { x: item.x, y: item.y, groupId: item.group_id, saved: true })
      bottom = Math.max(bottom, item.y + CARD_H)
    } else {
      unplaced.push(card)
    }
  }
  for (const g of groups) bottom = Math.max(bottom, g.y + g.h)
  const startY = bottom > 0 ? bottom + 48 : BOARD_PAD
  const column: Record<CardKind, number> = { quote: 0, idea: 1, page: 2, connection: 3 }
  const colY = [startY, startY, startY, startY]
  for (const card of unplaced) {
    const c = column[card.kind]
    out.set(card.id, { x: BOARD_PAD + c * (CARD_W + BOARD_GAP), y: colY[c], groupId: null, saved: false })
    colY[c] += CARD_H + 16
  }
  return out
}

/** The group a card at this place belongs to: the topmost one holding its centre. */
export function groupAt(p: Point, groups: BoardGroup[]): BoardGroup | null {
  const cx = p.x + CARD_W / 2
  const cy = p.y + CARD_H / 2
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i]
    if (cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h) return g
  }
  return null
}

export const rectsOverlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Cards in reading order for an export: group by group in board order,
 *  then the cards in no group, each read top to bottom, left to right. */
export function cardsInBoardOrder(cards: BoardCard[], places: Map<string, Placed>, groups: BoardGroup[]): BoardCard[] {
  const at = (id: string) => places.get(id) ?? { x: 0, y: 0, groupId: null }
  const byPlace = (a: Point, b: Point) => a.y - b.y || a.x - b.x
  const orderedGroups = [...groups].sort(byPlace)
  return [...cards].sort((a, b) => {
    const ga = at(a.id).groupId
    const gb = at(b.id).groupId
    const ia = ga ? orderedGroups.findIndex(g => g.id === ga) : orderedGroups.length
    const ib = gb ? orderedGroups.findIndex(g => g.id === gb) : orderedGroups.length
    return ia - ib || byPlace(at(a.id), at(b.id))
  })
}
