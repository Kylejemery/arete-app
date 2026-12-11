// The classroom's printed reading (server/seminar/reading-pane.js): passages
// that overlap lose the repeated opening, markup is scrubbed, the text is set
// in paragraphs, and each passage keeps its chunk id for the Library link.
//
//   cd server && node --test tests/seminar-reading-pane.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const { readablePassages } = require('../seminar/reading-pane');

const A = 'Seneca greets his friend Lucilius. Nothing, Lucilius, is ours, except time. We were entrusted by nature with the ownership of this single thing, so fleeting and slippery that anyone who will can oust us from possession of it.';
const OVERLAP = 'so fleeting and slippery that anyone who will can oust us from possession of it.';
const B = `${OVERLAP} What fools these mortals be! They allow the cheapest and most useless things to be charged in the reckoning.[12] Farewell.`;

test('a passage loses the opening it repeats from the one before', () => {
  const out = readablePassages([
    { chunk_id: 'a', section_label: '1', text: A },
    { chunk_id: 'b', section_label: '1–2', text: B },
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0].chunk_id, 'a');
  assert.equal(out[1].chunk_id, 'b');
  assert.equal(out[1].section_label, '1–2');
  assert.ok(out[1].text.startsWith('What fools'), out[1].text);
  assert.ok(!out[1].text.includes(OVERLAP));
  assert.ok(!out[1].text.includes('[12]'), 'footnote markers are scrubbed');
  const all = out.map(p => p.text).join(' ');
  assert.equal(all.split('oust us from possession').length - 1, 1, 'the seam is printed once');
});

test('a passage the overlap swallows whole is dropped', () => {
  const out = readablePassages([
    { chunk_id: 'a', text: A },
    { chunk_id: 'dup', text: OVERLAP },
  ]);
  assert.deepEqual(out.map(p => p.chunk_id), ['a']);
});

test('passages that do not overlap are kept as they are, in order', () => {
  const out = readablePassages([
    { chunk_id: 'x', text: 'First passage on anger. It ends here.' },
    { chunk_id: 'y', text: 'A second passage from elsewhere in the work. It ends too.' },
  ]);
  assert.deepEqual(out.map(p => p.chunk_id), ['x', 'y']);
  assert.ok(out[1].text.startsWith('A second passage'));
});

test('a long chunk is set in paragraphs', () => {
  const sentence = 'The wise man is content with himself, and yet he wishes for a friend, because he wants to practise friendship. ';
  const out = readablePassages([{ chunk_id: 'long', text: sentence.repeat(30) }]);
  assert.ok(out[0].text.includes('\n\n'), 'paragraph breaks are added');
});

test('nothing in, nothing out', () => {
  assert.deepEqual(readablePassages([]), []);
  assert.deepEqual(readablePassages(null), []);
});
