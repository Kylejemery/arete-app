import { supabase } from './supabase'

/**
 * The Arete card: a year's goals on a 5 by 5 card with A R E T E across the
 * top, like a New Year's bingo card. Opened from the Goals tab.
 *
 * Squares are numbered 0 to 24 across the rows, so the center is 12. The
 * center starts as a free square reading "Live according to nature"; the
 * reader can rewrite it, and can make it a 25th goal instead of a free one.
 * A square is marked when it is done (or is the free center). A full row,
 * column or diagonal is an "Arete!", and all 25 marked is the full card.
 *
 * The web twin is web/src/lib/areteCard.ts; both read and write the same
 * arete_card_squares table, so keep the two in step.
 */

export const ARETE_LETTERS = ['A', 'R', 'E', 'T', 'E'] as const
export const CARD_SIZE = 5
export const SQUARE_COUNT = CARD_SIZE * CARD_SIZE
export const CENTER = 12
export const DEFAULT_CENTER_TEXT = 'Live according to nature'
export const MAX_GOAL_LENGTH = 280

export interface CardSquare {
  position: number
  body: string
  is_free: boolean
  completed_at: string | null
}

/**
 * The year a card is for by default. December belongs to the coming year, so
 * the card can be written before New Year's Day; the rest of the year shows
 * the current card.
 */
export function defaultCardYear(now: Date = new Date()): number {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear()
}

/**
 * The New Year banner on Home: shown from December 15 through January 31,
 * pointing to the card for defaultCardYear() (the coming year in December,
 * the current year in January). It stops showing once this many goal squares
 * have words in them, or once the reader dismisses it for that year.
 */
export const BANNER_FILLED_ENOUGH = 3

export function isCardBannerSeason(now: Date = new Date()): boolean {
  const month = now.getMonth()
  return (month === 11 && now.getDate() >= 15) || month === 0
}

/** Storage key for a dismissed banner, per user and per card year. */
export function cardBannerDismissKey(userId: string, year: number): string {
  return `arete:card_banner_dismissed:${userId}:${year}`
}

export function blankSquare(position: number): CardSquare {
  return position === CENTER
    ? { position, body: DEFAULT_CENTER_TEXT, is_free: true, completed_at: null }
    : { position, body: '', is_free: false, completed_at: null }
}

export function isMarked(s: CardSquare): boolean {
  return s.is_free || !!s.completed_at
}

/** Rows, columns, then the two diagonals, as lists of positions. */
export const CARD_LINES: number[][] = (() => {
  const lines: number[][] = []
  for (let r = 0; r < CARD_SIZE; r++) {
    lines.push(Array.from({ length: CARD_SIZE }, (_, c) => r * CARD_SIZE + c))
  }
  for (let c = 0; c < CARD_SIZE; c++) {
    lines.push(Array.from({ length: CARD_SIZE }, (_, r) => r * CARD_SIZE + c))
  }
  lines.push(Array.from({ length: CARD_SIZE }, (_, i) => i * CARD_SIZE + i))
  lines.push(Array.from({ length: CARD_SIZE }, (_, i) => i * CARD_SIZE + (CARD_SIZE - 1 - i)))
  return lines
})()

export interface CardProgress {
  /** Goal squares done, counting a center that has been made a goal. */
  done: number
  /** Goal squares that can be done: 24, or 25 when the center is a goal. */
  goals: number
  /** Goal squares with something written in them. */
  written: number
  /** Lines (rows, columns, diagonals) fully marked. */
  lines: number[][]
  /** Every position that sits in a finished line. */
  inLine: Set<number>
  /** All 25 marked. */
  full: boolean
}

export function cardProgress(squares: CardSquare[]): CardProgress {
  const goalSquares = squares.filter(s => !s.is_free)
  const lines = CARD_LINES.filter(line => line.every(p => isMarked(squares[p])))
  const inLine = new Set<number>()
  lines.forEach(line => line.forEach(p => inLine.add(p)))
  return {
    done: goalSquares.filter(s => !!s.completed_at).length,
    goals: goalSquares.length,
    written: goalSquares.filter(s => s.body.trim().length > 0).length,
    lines,
    inLine,
    full: squares.every(isMarked),
  }
}

/** The card for a year: all 25 squares, blank where nothing is saved. */
export async function getCard(userId: string, year: number): Promise<CardSquare[]> {
  const { data, error } = await supabase
    .from('arete_card_squares')
    .select('position, body, is_free, completed_at')
    .eq('user_id', userId)
    .eq('year', year)
  if (error) throw error
  const squares = Array.from({ length: SQUARE_COUNT }, (_, i) => blankSquare(i))
  for (const row of (data ?? []) as CardSquare[]) {
    if (row.position >= 0 && row.position < SQUARE_COUNT) {
      squares[row.position] = {
        position: row.position,
        body: row.body ?? '',
        is_free: row.position === CENTER && !!row.is_free,
        completed_at: row.completed_at ?? null,
      }
    }
  }
  return squares
}

/** Save one square (its words, whether it is free, whether it is done). */
export async function saveSquare(userId: string, year: number, square: CardSquare): Promise<void> {
  const isFree = square.position === CENTER && square.is_free
  const { error } = await supabase
    .from('arete_card_squares')
    .upsert(
      {
        user_id: userId,
        year,
        position: square.position,
        body: square.body.trim().slice(0, MAX_GOAL_LENGTH),
        is_free: isFree,
        completed_at: isFree ? null : square.completed_at,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,year,position' },
    )
  if (error) throw error
}

/**
 * The squares that are goals someone wrote: words in them, and not the free
 * center. The Goals list shows these beside the reader's other goals, so a
 * goal put on the card is listed too.
 */
export function writtenGoals(squares: CardSquare[]): CardSquare[] {
  return squares.filter(s => !s.is_free && s.body.trim().length > 0)
}

/** The column letter and row number of a square, e.g. "R3". */
export function squareLabel(position: number): string {
  const row = Math.floor(position / CARD_SIZE)
  const col = position % CARD_SIZE
  return `${ARETE_LETTERS[col]}${row + 1}`
}
