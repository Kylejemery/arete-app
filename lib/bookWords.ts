import { supabase } from './supabase'

/**
 * Book words: the words a reader did not know, kept per book on the book's
 * page and defined automatically. The web twin is web/src/lib/bookWords.ts;
 * both read and write the book_words table, so keep them alike.
 *
 * Definitions come from two free public dictionaries that need no key:
 *   1. the Free Dictionary API (api.dictionaryapi.dev), English, built from
 *      Wiktionary data, no stated rate limit and no uptime promise;
 *   2. Wiktionary's own REST endpoint (en.wiktionary.org), used when the
 *      first has no entry; it covers more rare and borrowed words, such as
 *      Greek philosophical terms.
 * Neither is the Arete API, and no key is sent anywhere. A word neither knows
 * is saved without a definition and the page offers to look again or to let
 * the reader write one.
 */

export type WordSource = 'free_dictionary' | 'wiktionary' | 'reader'

export interface BookWord {
  id: string
  book_key: string
  book_title: string
  book_author: string | null
  word: string
  definition: string | null
  part_of_speech: string | null
  source: WordSource | null
  created_at: string
  updated_at: string
}

export interface WordDefinition {
  definition: string
  partOfSpeech: string | null
  source: Exclude<WordSource, 'reader'>
}

export const SOURCE_LABEL: Record<WordSource, string> = {
  free_dictionary: 'Free Dictionary',
  wiktionary: 'Wiktionary',
  reader: 'Your words',
}

// ----------------------------------------------------------------
// Looking a word up
// ----------------------------------------------------------------

const MAX_SENSES = 3
const TIMEOUT_MS = 8000
// Wikimedia asks clients to name themselves; browsers may not set User-Agent.
const WIKI_HEADERS = { 'Api-User-Agent': 'AreteApp/1.0 (https://app.pursuearete.com)' }

// Quotes, brackets and punctuation a word may be copied with. (No \p{L}:
// older Hermes builds lack Unicode property escapes.)
const EDGE = `\\s"'\u201c\u201d\u2018\u2019.,;:!?()\\[\\]{}\u00ab\u00bb\u2014\u2013*_-`
const EDGE_START = new RegExp(`^[${EDGE}]+`)
const EDGE_END = new RegExp(`[${EDGE}]+$`)

/** The word as it should be kept: trimmed, without quotes or punctuation round it. */
export function cleanWord(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(EDGE_START, '')
    .replace(EDGE_END, '')
    .slice(0, 80)
}

// The parts of each dictionary's answer that are read here. Everything is
// optional and checked, since neither service promises its shape.
type Sense = { definition?: unknown }
type FreeDictEntry = { meanings?: { partOfSpeech?: unknown; definitions?: Sense[] }[] }
type WiktionaryAnswer = { en?: { partOfSpeech?: unknown; definitions?: Sense[] }[] }

async function getJson(url: string, headers?: Record<string, string>): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { headers, signal: controller.signal })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const stripHtml = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

/** Up to three senses as lines of "part of speech: sense". */
function format(senses: { pos: string | null; text: string }[]): string {
  return senses
    .slice(0, MAX_SENSES)
    .map(s => (s.pos ? `${s.pos}: ${s.text}` : s.text))
    .join('\n')
}

async function fromFreeDictionary(word: string): Promise<WordDefinition | null> {
  const data = await getJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`)
  if (!Array.isArray(data)) return null
  const entries = data as FreeDictEntry[]
  const senses: { pos: string | null; text: string }[] = []
  // Take the first two senses of each part of speech, so a word used as both
  // a noun and a verb shows both, then fill to three.
  for (const pass of [2, Infinity]) {
    for (const entry of entries) {
      for (const meaning of entry?.meanings ?? []) {
        const pos = typeof meaning?.partOfSpeech === 'string' ? meaning.partOfSpeech : null
        let taken = 0
        for (const d of meaning?.definitions ?? []) {
          const text = typeof d?.definition === 'string' ? d.definition.trim() : ''
          if (!text || taken >= pass) continue
          taken++
          if (!senses.some(s => s.text === text)) senses.push({ pos, text })
        }
      }
    }
    if (senses.length >= MAX_SENSES) break
  }
  if (senses.length === 0) return null
  return { definition: format(senses), partOfSpeech: senses[0].pos, source: 'free_dictionary' }
}

async function fromWiktionary(word: string): Promise<WordDefinition | null> {
  const tries = word === word.toLowerCase() ? [word] : [word, word.toLowerCase()]
  for (const w of tries) {
    const data = await getJson(
      `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(w.replace(/ /g, '_'))}`,
      WIKI_HEADERS,
    )
    const en = (data as WiktionaryAnswer | null)?.en
    const groups = Array.isArray(en) ? en : []
    const senses: { pos: string | null; text: string }[] = []
    for (const g of groups) {
      const pos = typeof g?.partOfSpeech === 'string' ? g.partOfSpeech.toLowerCase() : null
      for (const d of g?.definitions ?? []) {
        const text = typeof d?.definition === 'string' ? stripHtml(d.definition) : ''
        if (text && !senses.some(s => s.text === text)) senses.push({ pos, text })
        if (senses.length >= MAX_SENSES) break
      }
      if (senses.length >= MAX_SENSES) break
    }
    if (senses.length > 0) {
      return { definition: format(senses), partOfSpeech: senses[0].pos, source: 'wiktionary' }
    }
  }
  return null
}

/** The word's definition from a free dictionary, or null when none has it. */
export async function lookupWord(raw: string): Promise<WordDefinition | null> {
  const word = cleanWord(raw)
  if (!word) return null
  return (await fromFreeDictionary(word)) ?? (await fromWiktionary(word))
}

// ----------------------------------------------------------------
// Saved words
// ----------------------------------------------------------------

async function getUserId(): Promise<string | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    return user?.id ?? null
  } catch {
    return null
  }
}

/** This book's words, A to Z. */
export async function getBookWords(key: string): Promise<BookWord[]> {
  const { data, error } = await supabase
    .from('book_words')
    .select('*')
    .eq('book_key', key)
  if (error) {
    console.error('getBookWords error:', error)
    return []
  }
  return sortWords((data ?? []) as BookWord[])
}

export function sortWords(words: BookWord[]): BookWord[] {
  return [...words].sort((a, b) => a.word.localeCompare(b.word, undefined, { sensitivity: 'base' }))
}

export type AddWordResult =
  | { ok: true; word: BookWord }
  | { ok: false; reason: 'duplicate' | 'error' }

/** Saves the word with no definition yet; call defineBookWord next. */
export async function addBookWord(
  book: { key: string; title: string; author: string | null },
  raw: string,
): Promise<AddWordResult> {
  const word = cleanWord(raw)
  const userId = await getUserId()
  if (!word || !userId) return { ok: false, reason: 'error' }
  const { data, error } = await supabase
    .from('book_words')
    .insert({
      user_id: userId,
      book_key: book.key,
      book_title: book.title,
      book_author: book.author,
      word,
    })
    .select('*')
    .single()
  if (error) {
    if (error.code === '23505') return { ok: false, reason: 'duplicate' }
    console.error('addBookWord error:', error)
    return { ok: false, reason: 'error' }
  }
  return { ok: true, word: data as BookWord }
}

/**
 * Looks the word up and saves what was found. Returns the saved row, which
 * still has a null definition when no dictionary knew the word, or null when
 * the row could not be saved.
 */
export async function defineBookWord(w: Pick<BookWord, 'id' | 'word'>): Promise<BookWord | null> {
  const found = await lookupWord(w.word)
  if (!found) return getBookWord(w.id)
  return updateBookWord(w.id, {
    definition: found.definition,
    part_of_speech: found.partOfSpeech,
    source: found.source,
  })
}

async function getBookWord(id: string): Promise<BookWord | null> {
  const { data, error } = await supabase.from('book_words').select('*').eq('id', id).single()
  if (error) return null
  return data as BookWord
}

export async function updateBookWord(
  id: string,
  fields: Partial<Pick<BookWord, 'word' | 'definition' | 'part_of_speech' | 'source'>>,
): Promise<BookWord | null> {
  const patch = { ...fields }
  if (patch.word != null) patch.word = cleanWord(patch.word)
  const { data, error } = await supabase
    .from('book_words')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single()
  if (error) {
    console.error('updateBookWord error:', error)
    return null
  }
  return data as BookWord
}

export async function deleteBookWord(id: string): Promise<boolean> {
  const { error } = await supabase.from('book_words').delete().eq('id', id)
  if (error) {
    console.error('deleteBookWord error:', error)
    return false
  }
  return true
}
