// Passage-metadata enrichment for rag_corpus — in-place section_label updates.
//
// The primary Stoic texts were ingested as 400-word chunks (stride 350) over
// the raw source files, with no passage metadata. This script re-reads the
// same source files, locates the canonical passage boundaries (book/chapter/
// section) as word offsets, and labels every existing chunk with the
// passage(s) it covers — WITHOUT re-chunking or re-embedding, so chunk ids,
// embeddings, and every table referencing them stay intact.
//
// Alignment invariant: chunk i starts at word 350*i of the file's whitespace
// word stream (CHUNK_SIZE 400, OVERLAP 50 — see corpus-ingestion/
// ingest-sources.js and lib/corpus/ingest.ts). The script verifies this
// against the stored chunk_text before writing anything and aborts on drift.
//
// Covered works (source file → label scheme):
//   Epictetus, Enchiridion   → Higginson: centered roman-numeral chapters → "5"
//   Epictetus, Discourses    → Std Ebooks (Long): "Book I" + "XXIV: Title" → "1.24"
//   Marcus Aurelius, Meditations → Long: "BOOK V." + "1. …" sections → "5.1"
//
// Usage (from academy/web, service-role env required):
//   LABEL_PASSAGES=1 npx tsx src/scripts/label-passages.ts          # dry run
//   LABEL_PASSAGES=1 APPLY=1 npx tsx src/scripts/label-passages.ts  # write
//
// A write refuses any work whose labels would differ from the database (a
// hand correction would be undone) until the dry-run list has been read and
// ALLOW_RELABEL=1 is added. Tests: node --test src/scripts/label-passages.test.mjs
//
// Also sets rag_corpus.translator for these works (used by Scribe's
// reference lists) — it is currently null everywhere.

import { readFileSync } from 'fs'
import { join } from 'path'
import { createAdminClient } from '../lib/supabase-admin'
import {
  STRIDE,
  romanToInt,
  findBoundaries,
  findTokenBoundaries,
  reconstructWords,
  labelFor,
  onAngerTokenMatcher,
  type Boundary,
  type MatcherState,
} from './label-passages-lib'

const SOURCE_DIR = join(__dirname, '../../../corpus-ingestion/source_texts')

interface WorkSpec {
  author: string
  work: string
  file: string | null // null → reconstruct the text from the chunks themselves
  translator: string
  matcher?: (line: string, state: MatcherState) => string | null
  // Word-stream matcher for reconstructed texts (no line structure survives
  // chunking): called per token, returns a label when a passage starts here.
  tokenMatcher?: (tokens: string[], i: number, state: MatcherState) => string | null
}

// Stewart's Minor Dialogues: twelve dialogue "books", each one essay (De Ira
// spans dialogue-books III–V as its books 1–3), then On Clemency I–II. The
// same fixed table serves both ingested copies of the collection. Book XI is
// To Helvia and XII To Polybius, as the text's own headings say; the two were
// transposed here until 20261005134832_seneca_consolation_labels.sql.
const ORDINALS = ['', 'FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH', 'ELEVENTH', 'TWELFTH']
const DIALOGUE_ESSAYS = ['', 'On Providence', 'On Constancy', 'On Anger 1', 'On Anger 2', 'On Anger 3', 'Consolation to Marcia', 'On a Happy Life', 'On Leisure', 'On Peace of Mind', 'On the Shortness of Life', 'Consolation to Helvia', 'Consolation to Polybius']

function minorDialoguesMatcher(line: string, state: Record<string, number | string>): string | null {
  const bookHead = line.match(/^THE ([A-Z]+) BOOK OF THE DIALOGUES/)
  if (bookHead) {
    const n = ORDINALS.indexOf(bookHead[1])
    if (n > 0) state.essay = DIALOGUE_ESSAYS[n]
    return null // the first chapter line carries the label
  }
  if (/^ON CLEMENCY\.\s*$/.test(line)) {
    state.clemencyBook = ((state.clemencyBook as number) ?? 0) + 1
    state.essay = `On Clemency ${state.clemencyBook}`
    return null
  }
  if (/\*\*\* END OF/.test(line)) { state.essay = ''; return 'end matter' }
  if (!state.essay) return null
  const ch = line.match(/^([IVXL]+)\.\s/)
  if (!ch) return null
  const essay = state.essay as string
  const n = romanToInt(ch[1])
  // Essays whose name ends in a book number join with '.', others with space:
  // "On Anger 1.5" · "On Providence 3"
  return /\d$/.test(essay) ? `${essay}.${n}` : `${essay} ${n}`
}

const WORKS: WorkSpec[] = [
  {
    author: 'Epictetus',
    work: 'Enchiridion',
    file: 'Epictetus_Enchiridion_English.txt',
    translator: 'Thomas Wentworth Higginson',
    matcher: (line, state) => {
      // Body begins at the centered title; chapters are centered bare
      // roman numerals. End matter begins at the Gutenberg END marker.
      if (/^\s*THE ENCHIRIDION\s*$/.test(line)) { state.inBody = 1; return null }
      if (/\*\*\* END OF/.test(line)) { state.inBody = 0; return 'end matter' }
      if (!state.inBody) return null
      const m = line.match(/^\s*([IVXLC]+)\s*$/)
      return m ? String(romanToInt(m[1])) : null
    },
  },
  {
    author: 'Epictetus',
    work: 'Discourses',
    file: 'Epictetus_Discourses_English.txt',
    translator: 'George Long',
    matcher: (line, state) => {
      // The TOC lists "Book I" and "XXIV: Title" lines; the BODY starts at
      // the second "Book I" and marks chapters as a BARE roman numeral line
      // followed by the title line. Nothing before the second "Book I" counts.
      const book = line.match(/^Book ([IVX]+)\s*$/)
      if (book) {
        const n = romanToInt(book[1])
        if (n === 1) {
          state.bookOneSeen = Number(state.bookOneSeen ?? 0) + 1
          if (Number(state.bookOneSeen) < 2) return null // TOC "Book I"
        }
        if (!state.inBody && n !== 1) return null // TOC "Book II"–"Book IV"
        state.book = n
        state.inBody = 1
        return null // the bare-numeral chapter line right after carries the label
      }
      if (!state.inBody) return null
      // Long's endnotes follow Book IV chapter 13 — everything after is end matter.
      if (/^Endnotes\s*$/.test(line)) { state.inBody = 0; return 'end matter' }
      const ch = line.match(/^([IVXLC]+)\s*$/)
      return ch ? `${state.book}.${romanToInt(ch[1])}` : null
    },
  },
  {
    author: 'Marcus Aurelius',
    work: 'Meditations',
    file: 'Marcus_Meditations_Long_English.txt',
    translator: 'George Long',
    matcher: (line, state) => {
      const book = line.match(/^BOOK ([IVX]+)\.\s*$/)
      if (book) {
        state.book = romanToInt(book[1])
        state.inBody = 1
        return null
      }
      // Long's closing essay follows Meditations 12.36 — end matter.
      if (/^THE PHILOSOPHY OF MARCUS AURELIUS/.test(line) || /\*\*\* END OF/.test(line)) {
        if (state.inBody) { state.inBody = 0; return 'end matter' }
        return null
      }
      if (!state.inBody) return null
      const sec = line.match(/^([0-9]+)\. /)
      return sec ? `${state.book}.${sec[1]}` : null
    },
  },
  {
    author: 'Seneca',
    work: 'On Benefits',
    file: 'Seneca_OnBenefits_English.txt',
    translator: 'Aubrey Stewart',
    matcher: (line, state) => {
      const book = line.match(/^BOOK ([IVX]+)\.\s*$/)
      if (book) {
        state.book = romanToInt(book[1])
        state.inBody = 1
        return null
      }
      if (/\*\*\* END OF/.test(line)) { state.inBody = 0; return 'end matter' }
      if (!state.inBody) return null
      const ch = line.match(/^([IVXL]+)\.\s/)
      return ch ? `${state.book}.${romanToInt(ch[1])}` : null
    },
  },
  {
    // Gutenberg #64576 — Stewart's Minor Dialogues, ingested under the
    // (misleading) work name 'Shortness'. Essay-aware labels correct the
    // attribution at citation level without re-ingesting.
    author: 'Seneca',
    work: 'Shortness',
    file: 'Seneca_Shortness_English.txt',
    translator: 'Aubrey Stewart',
    matcher: minorDialoguesMatcher,
  },
  {
    // The other Gutenberg production of the SAME Stewart collection,
    // ingested under 'Clemency' — a full duplicate of 'Shortness'.
    author: 'Seneca',
    work: 'Clemency',
    file: 'Seneca_Clemency_Providence_Happy_Life_English.txt',
    translator: 'Aubrey Stewart',
    matcher: minorDialoguesMatcher,
  },
  {
    // Sophia Project text — no source file on disk; the word stream is
    // reconstructed exactly from the stored chunks. Sections are strictly
    // sequential "N." tokens, which the sequence constraint enforces.
    author: 'Seneca',
    work: 'On Anger',
    file: null,
    translator: 'Aubrey Stewart',
    // Chapter 11 of Books 1 and 2 is OCR'd as "ll.": onAngerTokenMatcher
    // reads it, so a rerun keeps the 2026-12-15 corrected labels.
    tokenMatcher: onAngerTokenMatcher,
  },
]

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

async function main() {
  if (process.env.LABEL_PASSAGES !== '1') {
    console.error('Refusing to run: set LABEL_PASSAGES=1 (dry run) and APPLY=1 to write.')
    process.exit(1)
  }
  const apply = process.env.APPLY === '1'
  const admin = createAdminClient()

  for (const spec of WORKS) {
    console.log(`\n════ ${spec.author}, ${spec.work} ════`)

    const { data: chunks, error } = await admin
      .from('rag_corpus')
      .select('id, chunk_index, chunk_text, word_count, section_label')
      .eq('author', spec.author)
      .eq('work', spec.work)
      .eq('text_type', 'primary')
      // Deprecated rows are superseded and stay as they are. They would also
      // break the overlap check when the text is rebuilt from the chunks
      // (On Anger's deprecated 18-word chunk 112).
      .eq('deprecated', false)
      .order('chunk_index')
    if (error) throw new Error(error.message)
    if (!chunks?.length) { console.log('no chunks — skipped'); continue }

    let words: string[]
    let boundaries: Boundary[]
    // Chunk start offsets, known exactly when the text is rebuilt from the
    // chunks; null means the file's own 350-word stride.
    let starts: Map<number, number> | null = null
    if (spec.file) {
      const raw = readFileSync(join(SOURCE_DIR, spec.file), 'utf8')
      words = raw.split(/\s+/).filter(Boolean)
      boundaries = findBoundaries(raw.split(/\n/), spec.matcher!)
    } else {
      // No source file on disk — rebuild the word stream from the chunks
      // (overlap-verified, so alignment is exact by construction).
      const rebuilt = reconstructWords(chunks)
      words = rebuilt.words
      starts = rebuilt.starts
      boundaries = findTokenBoundaries(words, spec.tokenMatcher!)
      console.log('source: reconstructed from stored chunks')
    }
    const real = boundaries.filter(b => !['front matter', 'end matter'].includes(b.label))
    console.log(`text: ${words.length.toLocaleString()} words · ${real.length} passages (${real[0]?.label} … ${real[real.length - 1]?.label})`)

    // Chunks beyond the file's own coverage are later APPENDED ingestions
    // (ingestText appends after maxChunkIndex — Meditations has 36 such
    // chunks: a partial duplicate). They can't be aligned to this file, so
    // they're labeled explicitly rather than guessed at.
    const fileChunkCount = Math.ceil(words.length / STRIDE)
    const startOf = (chunkIndex: number) => starts?.get(chunkIndex) ?? chunkIndex * STRIDE
    const aligned = chunks.filter(c => (starts ? starts.has(c.chunk_index) : c.chunk_index < fileChunkCount))
    const appended = chunks.filter(c => !aligned.includes(c))

    // Alignment check: the first 8 words of every 25th aligned chunk must
    // match the word stream at its start (350*i for a file).
    let checked = 0
    let misaligned = 0
    for (let i = 0; i < aligned.length; i += 25) {
      const c = aligned[i]
      const expected = norm(words.slice(startOf(c.chunk_index), startOf(c.chunk_index) + 8).join(' '))
      const actual = norm(c.chunk_text.split(/\s+/).filter(Boolean).slice(0, 8).join(' '))
      checked++
      if (expected !== actual) {
        misaligned++
        if (misaligned <= 3) console.log(`  MISALIGNED chunk ${c.chunk_index}:\n    file:  ${expected}\n    chunk: ${actual}`)
      }
    }
    if (misaligned > 0) {
      console.log(`ABORT ${spec.work}: ${misaligned}/${checked} sample chunks misaligned — file no longer matches the ingested text.`)
      continue
    }
    console.log(`alignment: ${checked}/${checked} sample chunks match ${starts ? 'their rebuilt offsets' : `at stride ${STRIDE}`}`)

    const planned: { c: (typeof aligned)[number]; label: string }[] = []
    const sample: string[] = []
    for (const c of aligned) {
      const start = startOf(c.chunk_index)
      const end = start + (c.word_count ?? c.chunk_text.split(/\s+/).filter(Boolean).length)
      const label = labelFor(boundaries, start, end)
      if (sample.length < 6 || c.chunk_index % 50 === 0) {
        sample.push(`  chunk ${c.chunk_index} → ${label}`)
      }
      planned.push({ c, label })
    }
    for (const c of appended) planned.push({ c, label: 'duplicate ingestion' })
    console.log(sample.join('\n'))

    // Labels in the database may have been corrected by hand since the last
    // run (On Anger's 45 chapter labels on 2026-12-15). Never overwrite a
    // label silently: list every change, and refuse to write a work that has
    // any unless ALLOW_RELABEL=1 says the list was reviewed.
    const changes = planned.filter(p => p.label !== p.c.section_label)
    if (changes.length) {
      console.log(`${changes.length} label(s) would change:`)
      for (const p of changes) console.log(`  chunk ${p.c.chunk_index}: ${p.c.section_label ?? '(none)'} → ${p.label}`)
    } else {
      console.log('labels: all match the database')
    }
    if (apply && changes.length && process.env.ALLOW_RELABEL !== '1') {
      console.log(`SKIPPED ${spec.work}: nothing written. Review the changes above, then rerun with ALLOW_RELABEL=1 to write them.`)
      continue
    }

    if (apply) {
      for (const { c, label } of planned) {
        const { error: upErr } = await admin
          .from('rag_corpus')
          .update({ section_label: label, translator: spec.translator })
          .eq('id', c.id)
        if (upErr) throw new Error(`chunk ${c.chunk_index}: ${upErr.message}`)
      }
    }
    console.log(`${apply ? 'UPDATED' : 'DRY RUN'}: ${aligned.length} chunks labeled${appended.length ? ` · ${appended.length} appended duplicates marked` : ''} · ${changes.length} label change(s) · translator = ${spec.translator}`)
  }
}

main().catch(e => { console.error('FAILED:', e); process.exit(1) })
