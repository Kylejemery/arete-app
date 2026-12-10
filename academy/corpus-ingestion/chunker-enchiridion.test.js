// academy/corpus-ingestion/chunker-enchiridion.test.js
//
// Higginson's Enchiridion (Gutenberg 45109, the 1948 Liberal Arts Press
// reprint) chunks to its chapters only: no introduction, bibliography,
// footnotes or publisher's catalogue, labelled with Higginson's name and
// standard chapter locators.
//
//   node --test chunker-enchiridion.test.js

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { chunkFile, chunkRaw, TEXT_METADATA } = require('./chunker');

const FILE = 'epictetus-enchiridion.txt';
const raw = fs.readFileSync(path.join(__dirname, 'texts', FILE), 'utf8');
const chunks = chunkFile(FILE, raw);

// Words that only occur in the reprint's apparatus, never in Epictetus.
const APPARATUS = /Liberal Arts|\(LLA \d|Revue|Bibliography|Footnotes|Project Gutenberg|Albert Salomon|New School/i;

test('the file is labelled as Higginson, not Long', () => {
  assert.equal(TEXT_METADATA[FILE].translator, 'Thomas Wentworth Higginson');
  for (const c of chunks) assert.equal(c.translator, 'Thomas Wentworth Higginson');
});

test('one chunk per chapter of the reprint, standard locators', () => {
  assert.equal(chunks.length, 50);
  const locators = chunks.map(c => c.locator);
  assert.equal(locators[0], '1');
  assert.ok(!locators.includes('29'), 'the reprint has no chapter 29');
  assert.equal(locators.at(-2), '50–51');
  assert.equal(locators.at(-1), '52–53');
  assert.equal(chunks.at(-1).section_label, 'Chapter 52–53');
  assert.ok(chunks.every(c => !('chapter_locators' in c)), 'config does not leak into rows');
});

test('the body starts at chapter 1 and ends with chapter 53', () => {
  assert.match(chunks[0].chunk_text, /^There are things which are within our power/);
  assert.match(chunks.at(-1).chunk_text, /hurt me they cannot\.”\[11\]$/);
});

test('no chunk carries the introduction, bibliography, footnotes or catalogue', () => {
  const bad = chunks.filter(c => APPARATUS.test(c.chunk_text)).map(c => c.locator);
  assert.deepEqual(bad, []);
});

test('the same holds through chunkRaw, the path ingest.js and the nightly agent use', () => {
  const viaRaw = chunkRaw(raw, 'enchiridion', { author: 'Epictetus', work: 'Enchiridion' });
  assert.equal(viaRaw.length, 50);
  assert.deepEqual(viaRaw.filter(c => APPARATUS.test(c.chunk_text)).map(c => c.section_label), []);
});
