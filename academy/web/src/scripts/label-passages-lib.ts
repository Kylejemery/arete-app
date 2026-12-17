// Pure helpers for label-passages.ts: no database, no file reads, so the
// labelling rules can be tested on their own (label-passages.test.mjs).

export const STRIDE = 350 // CHUNK_SIZE 400 − OVERLAP 50

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 }
export function romanToInt(s: string): number {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN[s[i]]
    const next = ROMAN[s[i + 1]] ?? 0
    n += v < next ? -v : v
  }
  return n
}

// A passage boundary: the word offset (in the file's word stream) where the
// passage starts, and its label.
export interface Boundary {
  offset: number
  label: string
}

export type MatcherState = Record<string, number | string>

// Walk the file line by line, tracking the cumulative word count, and let a
// per-work matcher decide when a line starts a new passage.
export function findBoundaries(
  lines: string[],
  matcher: (line: string, state: MatcherState) => string | null
): Boundary[] {
  const boundaries: Boundary[] = [{ offset: 0, label: 'front matter' }]
  const state: MatcherState = {}
  let offset = 0
  for (const line of lines) {
    const label = matcher(line, state)
    if (label !== null) boundaries.push({ offset, label })
    offset += line.split(/\s+/).filter(Boolean).length
  }
  return boundaries
}

export function findTokenBoundaries(
  tokens: string[],
  tokenMatcher: (tokens: string[], i: number, state: MatcherState) => string | null
): Boundary[] {
  const boundaries: Boundary[] = [{ offset: 0, label: 'front matter' }]
  const state: MatcherState = {}
  for (let i = 0; i < tokens.length; i++) {
    const label = tokenMatcher(tokens, i, state)
    if (label !== null) boundaries.push({ offset: i, label })
  }
  return boundaries
}

// Rebuild the exact ingested word stream from the stored chunks: chunk 0 in
// full, then each later chunk minus the words it shares with the one before.
// The ingest overlapped chunks by 50 words, but a later cleanup can remove
// words from a chunk (On Anger lost its "SophiaOmni <page> www.
// sophiaomni.org" footers on 2026-09-21), so an overlap can be a few words
// shorter. Take the longest overlap (up to 50) that matches word for word,
// and refuse one shorter than 30 words. Returns each chunk's start offset in
// the rebuilt stream, which is what its label is computed from.
export interface Reconstruction {
  words: string[]
  starts: Map<number, number>
}

export function reconstructWords(
  chunks: { chunk_index: number; chunk_text: string }[],
  maxOverlap = 50,
  minOverlap = 30
): Reconstruction {
  let words: string[] = []
  const starts = new Map<number, number>()
  let prevIndex = -1
  for (const c of chunks) {
    const w = c.chunk_text.split(/\s+/).filter(Boolean)
    if (prevIndex < 0) {
      if (c.chunk_index !== 0) throw new Error(`reconstruction needs chunk 0 first, got chunk ${c.chunk_index}`)
      words = w
      starts.set(0, 0)
      prevIndex = 0
      continue
    }
    if (c.chunk_index !== prevIndex + 1) {
      throw new Error(`reconstruction gap: chunk ${c.chunk_index} follows chunk ${prevIndex}`)
    }
    let overlap = 0
    for (let n = Math.min(maxOverlap, w.length, words.length); n >= minOverlap; n--) {
      if (words.slice(-n).join(' ') === w.slice(0, n).join(' ')) {
        overlap = n
        break
      }
    }
    if (!overlap) throw new Error(`reconstruction overlap mismatch at chunk ${c.chunk_index}`)
    starts.set(c.chunk_index, words.length - overlap)
    words = words.concat(w.slice(overlap))
    prevIndex = c.chunk_index
  }
  return { words, starts }
}

export function labelFor(boundaries: Boundary[], start: number, end: number): string {
  // Passage in force at `start`, plus any passages beginning before `end`.
  let first = boundaries[0]
  for (const b of boundaries) {
    if (b.offset <= start) first = b
    else break
  }
  const spanned = boundaries.filter(b => b.offset > start && b.offset < end)
  const last = spanned.length ? spanned[spanned.length - 1] : first
  if (first.label === last.label) return first.label
  if (first.label === 'front matter') return spanned.length === 1 ? last.label : `front matter–${last.label}`
  if (last.label === 'end matter') return `${first.label}–end matter`
  return `${first.label}–${last.label}`
}

// A chapter number token like "12." The On Anger text came through OCR, and
// chapter 11 of Books 1 and 2 is printed with two letter l's: "ll." Read l
// and I as 1 and O as 0, but only in numbers of two or more characters, so
// a sentence that ends "…said I." is never taken for chapter 1. A misread
// number counts only when it is the chapter the sequence expects next.
export function chapterNumeral(token: string): number | null {
  const plain = token.match(/^(\d+)\.$/)
  if (plain) return parseInt(plain[1], 10)
  const ocr = token.match(/^([0-9lIO]{2,3})\.$/)
  if (!ocr) return null
  return parseInt(ocr[1].replace(/[lI]/g, '1').replace(/O/g, '0'), 10)
}

// Seneca, On Anger (Stewart, Sophia Project text, reconstructed from the
// stored chunks). Chapters are strictly sequential "N." tokens after a
// "BOOK n" heading, and the sequence constraint keeps stray numbers out.
//
// Before 2026-12-17 this matcher read only digit tokens, so the OCR'd "ll."
// stopped the count at 10 in Books 1 and 2 and 45 chunks were labelled 1.10
// or 2.10. Those labels were corrected by hand in the database on 2026-12-15
// (supabase/migrations/20261215211400_on_anger_chapter_labels.sql). With the
// OCR reading below, a rerun gives the same labels as that migration.
export function onAngerTokenMatcher(tokens: string[], i: number, state: MatcherState): string | null {
  if (tokens[i] === 'BOOK' && /^[123]$/.test(tokens[i + 1] ?? '')) {
    state.book = parseInt(tokens[i + 1], 10)
    state.next = 1
    return null // the "1." token right after carries the label
  }
  if (!state.book) return null
  const n = chapterNumeral(tokens[i])
  if (n !== null && n === state.next) {
    state.next = n + 1
    return `${state.book}.${n}`
  }
  return null
}
