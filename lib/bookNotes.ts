import { supabase } from './supabase'
import { getReadingData } from './db'

/**
 * Book notes: a commonplace book for each book a reader keeps in Focus.
 *
 * Books are JSON entries in reading_data (current_books, books_read), not
 * rows, so a book is named by a key. A book with an id (every book added in
 * Focus, on either platform) uses that id. Older finished books carry no id,
 * so they fall back to their title and author. The key never changes when a
 * book moves from Currently Reading to Finished, because finishing keeps the id.
 */

export type BookNoteKind = 'quote' | 'idea' | 'page'

export const NOTE_KINDS: { kind: BookNoteKind; label: string; icon: string }[] = [
  { kind: 'quote', label: 'Quote', icon: 'chatbox-ellipses-outline' },
  { kind: 'idea', label: 'Idea', icon: 'bulb-outline' },
  { kind: 'page', label: 'Page', icon: 'bookmark-outline' },
]

export interface BookRef {
  key: string
  title: string
  author: string | null
  status: 'reading' | 'finished'
}

export interface BookNote {
  id: string
  book_key: string
  book_title: string
  book_author: string | null
  kind: BookNoteKind
  body: string
  page: number | null
  created_at: string
  updated_at: string
  // Passage to keep: the one Cabinet question asked about a kept quote.
  // Null until asked, and cleared when the quote's words change.
  question?: string | null
  question_counselor_id?: string | null
  question_counselor_name?: string | null
  question_at?: string | null
}

export interface BookConnection {
  id: string
  from_book_key: string
  from_book_title: string
  to_book_key: string
  to_book_title: string
  note_id: string | null
  comment: string | null
  created_at: string
  note?: Pick<BookNote, 'id' | 'kind' | 'body' | 'page'> | null
}

/** The other book in a connection, seen from the book whose page is open. */
export function otherSide(c: BookConnection, key: string): { key: string; title: string } {
  return c.from_book_key === key
    ? { key: c.to_book_key, title: c.to_book_title }
    : { key: c.from_book_key, title: c.from_book_title }
}

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

export function bookKey(book: { id?: unknown; title?: unknown; author?: unknown }): string {
  if (book.id != null && String(book.id).trim() !== '') return String(book.id)
  return `t:${norm(book.title)}|${norm(book.author)}`
}

/**
 * The list without one book. Finished books saved before Dec 2026 carry no id,
 * so matching on id alone removes every id-less book at once. Match on the
 * book's key and finish date instead, and drop only the first match.
 */
export function withoutBook<T extends { id?: unknown; title?: unknown; author?: unknown; dateFinished?: unknown }>(
  list: T[],
  book: T,
): T[] {
  const key = bookKey(book)
  const date = String(book.dateFinished ?? '')
  const i = list.findIndex(b => bookKey(b) === key && String(b.dateFinished ?? '') === date)
  return i === -1 ? list : [...list.slice(0, i), ...list.slice(i + 1)]
}

async function getUserId(): Promise<string | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    return user?.id ?? null
  } catch {
    return null
  }
}

/** Every book the reader keeps in Focus, current first, without duplicates. */
export async function getMyBooks(): Promise<BookRef[]> {
  const data = await getReadingData()
  if (!data) return []
  const seen = new Set<string>()
  const out: BookRef[] = []
  const add = (b: any, status: BookRef['status']) => {
    if (!b?.title) return
    const key = bookKey(b)
    if (seen.has(key)) return
    seen.add(key)
    out.push({ key, title: String(b.title), author: b.author ? String(b.author) : null, status })
  }
  for (const b of data.current_books ?? []) add(b, 'reading')
  for (const b of data.books_read ?? []) add(b, 'finished')
  return out
}

// ----------------------------------------------------------------
// Notes
// ----------------------------------------------------------------

export async function getBookNotes(key: string): Promise<BookNote[]> {
  const { data, error } = await supabase
    .from('book_notes')
    .select('*')
    .eq('book_key', key)
    .order('created_at', { ascending: false })
  if (error) {
    console.error('getBookNotes error:', error)
    return []
  }
  return (data ?? []) as BookNote[]
}

/** Every note from every book, newest first, for the All notes board. */
export async function getAllBookNotes(): Promise<BookNote[]> {
  const { data, error } = await supabase
    .from('book_notes')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) {
    console.error('getAllBookNotes error:', error)
    return []
  }
  return (data ?? []) as BookNote[]
}

/** Note counts per book key, for the badges on the Focus book cards. */
export async function getBookNoteCounts(): Promise<Record<string, number>> {
  const { data, error } = await supabase.from('book_notes').select('book_key')
  if (error) {
    console.error('getBookNoteCounts error:', error)
    return {}
  }
  const counts: Record<string, number> = {}
  for (const row of data ?? []) counts[row.book_key] = (counts[row.book_key] ?? 0) + 1
  return counts
}

export async function addBookNote(
  book: { key: string; title: string; author: string | null },
  note: { kind: BookNoteKind; body: string; page: number | null },
): Promise<BookNote | null> {
  const userId = await getUserId()
  if (!userId) return null
  const { data, error } = await supabase
    .from('book_notes')
    .insert({
      user_id: userId,
      book_key: book.key,
      book_title: book.title,
      book_author: book.author,
      kind: note.kind,
      body: note.body,
      page: note.page,
    })
    .select('*')
    .single()
  if (error) {
    console.error('addBookNote error:', error)
    return null
  }
  return data as BookNote
}

/**
 * Saves an edited note. Pass the note as it was (`prev`): when a quote that
 * carries a Cabinet question has its words or kind changed, the question no
 * longer fits, so it is cleared and can be asked again.
 */
export async function updateBookNote(
  id: string,
  note: { kind: BookNoteKind; body: string; page: number | null },
  prev?: Pick<BookNote, 'kind' | 'body' | 'question'> | null,
): Promise<BookNote | null> {
  const clearQuestion = !!prev?.question && (prev.kind !== note.kind || prev.body.trim() !== note.body.trim())
  const questionFields = clearQuestion
    ? { question: null, question_counselor_id: null, question_counselor_name: null, question_at: null }
    : {}
  const { data, error } = await supabase
    .from('book_notes')
    .update({ ...note, ...questionFields, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single()
  if (error) {
    console.error('updateBookNote error:', error)
    return null
  }
  return data as BookNote
}

export async function deleteBookNote(id: string): Promise<boolean> {
  const { error } = await supabase.from('book_notes').delete().eq('id', id)
  if (error) {
    console.error('deleteBookNote error:', error)
    return false
  }
  return true
}

// ----------------------------------------------------------------
// Connections
// ----------------------------------------------------------------

/** Connections on either side of this book, so a link shows on both pages. */
export async function getBookConnections(key: string): Promise<BookConnection[]> {
  const select = '*, note:book_notes(id, kind, body, page)'
  const [from, to] = await Promise.all([
    supabase.from('book_connections').select(select).eq('from_book_key', key),
    supabase.from('book_connections').select(select).eq('to_book_key', key),
  ])
  if (from.error) console.error('getBookConnections error:', from.error)
  if (to.error) console.error('getBookConnections error:', to.error)
  const rows = [...(from.data ?? []), ...(to.data ?? [])] as BookConnection[]
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

/** Every connection between any two books, newest first, for the All notes board. */
export async function getAllBookConnections(): Promise<BookConnection[]> {
  const { data, error } = await supabase
    .from('book_connections')
    .select('*, note:book_notes(id, kind, body, page)')
    .order('created_at', { ascending: false })
  if (error) {
    console.error('getAllBookConnections error:', error)
    return []
  }
  return (data ?? []) as BookConnection[]
}

export async function addBookConnection(args: {
  from: { key: string; title: string }
  to: { key: string; title: string }
  noteId?: string | null
  comment?: string | null
}): Promise<boolean> {
  const userId = await getUserId()
  if (!userId) return false
  const { error } = await supabase.from('book_connections').insert({
    user_id: userId,
    from_book_key: args.from.key,
    from_book_title: args.from.title,
    to_book_key: args.to.key,
    to_book_title: args.to.title,
    note_id: args.noteId ?? null,
    comment: args.comment?.trim() ? args.comment.trim() : null,
  })
  if (error) {
    console.error('addBookConnection error:', error)
    return false
  }
  return true
}

export async function deleteBookConnection(id: string): Promise<boolean> {
  const { error } = await supabase.from('book_connections').delete().eq('id', id)
  if (error) {
    console.error('deleteBookConnection error:', error)
    return false
  }
  return true
}
