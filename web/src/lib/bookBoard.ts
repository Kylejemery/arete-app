import { supabase } from '@/lib/supabase'

/**
 * The book board: where each of a book's notes and connections sits on the
 * web book page's board view, and the named groups the reader has drawn.
 * Tables: book_board_items and book_board_groups (migration 20261204160000).
 *
 * Places are per book page. A connection shows on both of its books' pages,
 * and each page keeps its own place for it. A card with no row here has never
 * been moved, and the page lays it out by kind.
 */

/** The key the all-books board (/focus/notes) keeps its places and groups under.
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
