import {
  CARD_KIND_LABEL,
  boardCards,
  cardsInBoardOrder,
  layoutCards,
  type BoardGroup,
  type BoardItem,
  type BoardCard,
} from './bookBoard'
import { otherSide, type BookConnection, type BookNote } from './bookNotes'
import type { CellValue, SheetSpec } from './xlsx'

/**
 * The Excel sheets the book board exports, with the same columns and row
 * order as the web app's Export to Excel (web/src/app/focus/book/page.tsx and
 * web/src/app/focus/notes/page.tsx): group by group in board order, then the
 * cards in no group, each read top to bottom.
 */

const day = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const fromNote = (c: BookConnection) =>
  c.note
    ? `${CARD_KIND_LABEL[c.note.kind]}${c.note.page != null ? `, p. ${c.note.page}` : ''}${c.note.body ? `: ${c.note.body}` : ''}`
    : ''

/** A file name the share sheet and Files will take. */
export const exportFileName = (base: string) =>
  `${base.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Notes'}.xlsx`

/** One book's cards. */
export function bookSheet(args: {
  book: { key: string; title: string }
  notes: BookNote[]
  connections: BookConnection[]
  items: BoardItem[]
  groups: BoardGroup[]
}): SheetSpec {
  const { book, notes, connections, items, groups } = args
  const cards = boardCards(notes, connections)
  const places = layoutCards(cards, items, groups)
  const groupName = new Map(groups.map(g => [g.id, g.name]))
  const rows: CellValue[][] = cardsInBoardOrder(cards, places, groups).map(card => {
    const gid = places.get(card.id)?.groupId
    const group = gid ? groupName.get(gid) ?? '' : ''
    if (card.note) {
      const linked = connections
        .filter(c => c.note_id === card.note?.id)
        .map(c => otherSide(c, book.key).title)
        .join('; ')
      return [CARD_KIND_LABEL[card.kind], group, card.note.body, card.note.page, linked, '', day(card.created_at)]
    }
    const c = card.connection as BookConnection
    return [CARD_KIND_LABEL[card.kind], group, c.comment ?? '', c.note?.page ?? null, otherSide(c, book.key).title, fromNote(c), day(card.created_at)]
  })
  return {
    name: book.title,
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
  }
}

/** The All notes board's cards in view. */
export function allNotesSheet(args: {
  name: string
  cards: BoardCard[]
  allCards: BoardCard[]
  connections: BookConnection[]
  items: BoardItem[]
  groups: BoardGroup[]
  bookByKey: Map<string, { title: string; author: string | null }>
}): SheetSpec {
  const { name, cards, allCards, connections, items, groups, bookByKey } = args
  const places = layoutCards(allCards, items, groups)
  const groupName = new Map(groups.map(g => [g.id, g.name]))
  const titleOf = (key: string, fallback: string) => bookByKey.get(key)?.title ?? fallback
  const rows: CellValue[][] = cardsInBoardOrder(cards, places, groups).map(card => {
    const gid = places.get(card.id)?.groupId
    const group = gid ? groupName.get(gid) ?? '' : ''
    if (card.note) {
      const n = card.note
      const linked = connections
        .filter(c => c.note_id === n.id)
        .map(c => (c.from_book_key === n.book_key ? titleOf(c.to_book_key, c.to_book_title) : titleOf(c.from_book_key, c.from_book_title)))
        .join('; ')
      const author = bookByKey.get(n.book_key)?.author ?? n.book_author ?? ''
      return [titleOf(n.book_key, n.book_title), author, CARD_KIND_LABEL[card.kind], group, n.body, n.page, linked, '', day(card.created_at)]
    }
    const c = card.connection as BookConnection
    return [
      titleOf(c.from_book_key, c.from_book_title),
      bookByKey.get(c.from_book_key)?.author ?? '',
      CARD_KIND_LABEL[card.kind],
      group,
      c.comment ?? '',
      c.note?.page ?? null,
      titleOf(c.to_book_key, c.to_book_title),
      fromNote(c),
      day(card.created_at),
    ]
  })
  return {
    name,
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
  }
}
