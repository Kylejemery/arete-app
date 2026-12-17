// academy/web/src/scripts/label-passages.test.mjs
//
// The labelling rules in label-passages-lib.ts, checked without a database.
// On Anger's chapter labels were corrected by hand on 2026-12-15 because the
// script misread chapter 11 ("ll.") in Books 1 and 2; these tests make sure a
// rerun of the script gives exactly the corrected labels.
//
//   node --test src/scripts/label-passages.test.mjs   (from academy/web, Node 22.18+)

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  chapterNumeral,
  findTokenBoundaries,
  labelFor,
  onAngerTokenMatcher,
  reconstructWords,
} from './label-passages-lib.ts'

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/on-anger-chapters.json', import.meta.url), 'utf8')
)

// Rebuild On Anger as placeholder chunks: every word is a unique placeholder
// except the BOOK headings and chapter numbers, which sit at their real
// offsets. Cutting the stream at the stored chunk starts gives chunks with the
// same overlaps as the database (mostly 50 words, 46 where a footer was
// removed from the overlap, 49 for chunk 91).
function onAngerChunks() {
  const last = fixture.chunks[fixture.chunks.length - 1]
  const stream = Array.from({ length: last[0] + last[1] }, (_, k) => `w${k}`)
  for (const [offset, token] of fixture.tokens) stream[offset] = token
  return fixture.chunks.map(([start, count], i) => ({
    chunk_index: i,
    chunk_text: stream.slice(start, start + count).join(' '),
  }))
}

function onAngerLabels(matcher = onAngerTokenMatcher) {
  const chunks = onAngerChunks()
  const { words, starts } = reconstructWords(chunks)
  const boundaries = findTokenBoundaries(words, matcher)
  return chunks.map(c => {
    const start = starts.get(c.chunk_index)
    return labelFor(boundaries, start, start + c.chunk_text.split(' ').length)
  })
}

test('chapterNumeral reads plain numbers and the OCR forms of 11', () => {
  assert.equal(chapterNumeral('10.'), 10)
  assert.equal(chapterNumeral('ll.'), 11)
  assert.equal(chapterNumeral('Il.'), 11)
  assert.equal(chapterNumeral('lO.'), 10)
  assert.equal(chapterNumeral('I.'), null) // "…said I." is never chapter 1
  assert.equal(chapterNumeral('ill.'), null)
  assert.equal(chapterNumeral('ll'), null)
  assert.equal(chapterNumeral('12'), null)
})

test('On Anger: a rerun gives the corrected label for every live chunk', () => {
  const labels = onAngerLabels()
  assert.equal(labels.length, 112)
  const diffs = labels
    .map((label, i) => ({ i, label, stored: fixture.labels[i] }))
    .filter(d => d.label !== d.stored)
  assert.deepEqual(diffs, [])
})

test('On Anger: the rebuild finds every chunk at its stored start', () => {
  const { starts } = reconstructWords(onAngerChunks())
  assert.deepEqual([...starts.values()], fixture.chunks.map(([start]) => start))
})

test('On Anger: chapter counts are 21, 36 and 43', () => {
  const { words } = reconstructWords(onAngerChunks())
  const boundaries = findTokenBoundaries(words, onAngerTokenMatcher)
  const perBook = [1, 2, 3].map(b => boundaries.filter(x => x.label.startsWith(`${b}.`)).length)
  assert.deepEqual(perBook, [21, 36, 43])
})

test('On Anger: the old digits-only reading is what produced the wrong labels', () => {
  const digitsOnly = (tokens, i, state) => {
    if (tokens[i] === 'BOOK' && /^[123]$/.test(tokens[i + 1] ?? '')) {
      state.book = parseInt(tokens[i + 1], 10)
      state.next = 1
      return null
    }
    if (!state.book) return null
    const m = tokens[i].match(/^(\d+)\.$/)
    if (m && parseInt(m[1], 10) === state.next) {
      state.next += 1
      return `${state.book}.${m[1]}`
    }
    return null
  }
  const old = onAngerLabels(digitsOnly)
  const changed = old.map((l, i) => (l === fixture.labels[i] ? null : i)).filter(i => i !== null)
  const expected = [...Array.from({ length: 16 }, (_, k) => 11 + k), ...Array.from({ length: 29 }, (_, k) => 36 + k)]
  assert.deepEqual(changed, expected) // the 45 chunks fixed on 2026-12-15
  assert.equal(old[12], '1.10')
  assert.equal(old[54], '2.10')
})

test('reconstructWords takes a shortened overlap and refuses a stray chunk', () => {
  const w = n => Array.from({ length: n }, (_, k) => `w${k}`)
  const c0 = { chunk_index: 0, chunk_text: w(400).join(' ') }
  // Four words cut from the overlap, as when a page footer was removed.
  const c1 = { chunk_index: 1, chunk_text: w(400).slice(354).concat(w(30).map(s => s + 'b')).join(' ') }
  const { words, starts } = reconstructWords([c0, c1])
  assert.equal(words.length, 430)
  assert.equal(starts.get(1), 354)
  const stray = { chunk_index: 2, chunk_text: 'eighteen words of a deprecated tail fragment' }
  assert.throws(() => reconstructWords([c0, c1, stray]), /overlap mismatch at chunk 2/)
  assert.throws(() => reconstructWords([c0, { ...c1, chunk_index: 2 }]), /gap/)
})
