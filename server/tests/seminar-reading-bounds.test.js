// Where a full text seminar reading opens and closes
// (server/seminar/reading-bounds.js): the corpus is cut in overlapping
// windows, so a reading built from section labels used to open in the middle
// of a sentence. These check that a reading opens at its section heading,
// stops before the next one, and that the printed pane keeps only that text.
//
//   cd server && node --test tests/seminar-reading-bounds.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../seminar/reading-bounds');
const { readablePassages } = require('../seminar/reading-pane');

// Three windows of a Seneca dialogue, cut the way the corpus cuts them: each
// starts inside a section and overlaps the window before.
const W = 'On Providence';
const c3 = { chunk_index: 3, section_label: 'On Providence 1–On Providence 2', chunk_text:
  'how great it is and how mighty it is by proving how much they can endure. I. You have asked me, Lucilius, why many evils befall good men. II. Why do many things turn out badly for good men? No evil can befall a good man, for opposites do not mingle.' };
const c4 = { chunk_index: 4, section_label: 'On Providence 2', chunk_text:
  'No evil can befall a good man, for opposites do not mingle. Just as rivers and rain do not change the taste of the sea, so the onset of adversity does not weaken a brave man.' };
const c5 = { chunk_index: 5, section_label: 'On Providence 2–On Providence 3', chunk_text:
  'so the onset of adversity does not weaken a brave man. He keeps his poise. III. But I will go further and show that what seem evils are not.' };

test('labels: a range label splits in two, a plain one does not', () => {
  assert.deepEqual(B.labelParts('On Providence 1–On Providence 2'), ['On Providence 1', 'On Providence 2']);
  assert.deepEqual(B.labelParts('On Providence 2'), ['On Providence 2']);
  assert.deepEqual(B.labelParts('Book 3, sections 50 to 57'), ['Book 3, sections 50 to 57']);
  assert.equal(B.nextLabel('On Providence 2'), 'On Providence 3');
  assert.equal(B.toRoman(14), 'XIV');
});

test('sections: a reading over 1–2 to 2–3 covers section 2 only', () => {
  assert.deepEqual(B.coveredSections('On Providence 1–On Providence 2', 'On Providence 2–On Providence 3'),
    { first: 'On Providence 2', last: 'On Providence 2' });
});

test('On Providence opens at "II. Why do many things" and stops before III', () => {
  const r = B.boundsForSegments('Seneca', W, [[c4]], i => ({ 3: c3, 5: c5 })[i] || null);
  assert.ok(r, 'bounds found');
  assert.match(r.spans[0].from, /^II\. Why do many things/);
  assert.match(r.spans[0].until, /^III\. But I will/);
  assert.deepEqual(r.chunks.map(c => c.chunk_index), [3, 4, 5], 'the windows holding the opening and the close join the reading');

  const passages = r.chunks.map(c => ({ chunk_id: String(c.chunk_index), section_label: c.section_label, text: c.chunk_text }));
  const out = readablePassages(passages, r.spans);
  const all = out.map(p => p.text).join(' ');
  assert.ok(all.startsWith('II. Why do many things turn out badly for good men?'), all);
  assert.ok(all.trim().endsWith('He keeps his poise.'), all);
  assert.ok(!all.includes('how mighty it is'), 'the tail of section 1 is gone');
  assert.ok(!all.includes('III.'), 'section 3 is gone');
  assert.equal(out[0].section_label, 'On Providence 2', 'a cut boundary passage is labelled with what it shows');
  assert.equal(out[out.length - 1].section_label, 'On Providence 2');
});

test('a work whose headings are not known keeps its reading as it was', () => {
  const plain = { chunk_index: 1, section_label: '', chunk_text: 'Some text with no headings at all.' };
  assert.equal(B.boundsForSegments('Cicero', 'Unknown Work', [[plain]], () => null), null);
  const out = readablePassages([{ chunk_id: 'x', text: plain.chunk_text }], null);
  assert.equal(out[0].text, plain.chunk_text);
});

test('spans: quote style and case do not stop a phrase being found; a bad span never blanks a reading', () => {
  const text = 'Before. “Why,” he said, “do good men suffer?” After that, the end.';
  assert.equal(B.locate(text, '"why," he said'), text.indexOf('“Why,”'));
  assert.deepEqual(B.keptIntervals(text, [{ from: 'no such words', until: null }]), [[0, text.length]]);
  const [[a, b]] = B.keptIntervals(text, [{ from: '“Why,” he said', until: 'After that' }]);
  assert.equal(text.slice(a, b), '“Why,” he said, “do good men suffer?” ');
});

test('Seneca letters, Epictetus and On Anger find their headings', () => {
  const letter = 'end of the last letter. Farewell. LETTER 47. ON MASTER AND SLAVE 1. I am glad to learn';
  assert.ok(B.findSection(letter, 'Seneca', 'Moral Letters to Lucilius', '47') > 0);
  const disc = 'that is the whole of it.282 X How We May Discover the Duties of Life from Names';
  assert.ok(B.findSection(disc, 'Epictetus', 'Discourses', '2.10') > 0);
  const anger = 'and so it ends. 2. Anger is a short madness';
  assert.ok(B.findSection(anger, 'Seneca', 'On Anger', 'On Anger 1.2') > 0);
});

test('the builder fetches the windows on either side and returns the spans it stores', async () => {
  const { fakeDb } = require('./helpers/fake-supabase');
  const { readingBounds } = require('../seminar/syllabus');
  const row = (c, id) => ({ id, author: 'Seneca', work: W, deprecated: false, ...c });
  const db = fakeDb({ rag_corpus: [row(c3, 'r3'), row(c4, 'r4'), row(c5, 'r5')] });
  const b = await readingBounds(db, 'Seneca', W, [{ id: 'r4', chunk_index: 4, section_label: 'On Providence 2' }]);
  assert.deepEqual(b.chunks.map(c => c.id), ['r3', 'r4', 'r5']);
  assert.match(b.spans[0].from, /^II\. Why do many things/);
});
