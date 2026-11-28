// node --test tests/g2.test.js
const test = require('node:test');
const assert = require('node:assert');
const { toLens, pcmToWav, MAX_LINES, LINE_CHARS } = require('../routes/g2');

test('toLens rewraps model lines into lens rows', () => {
  const rows = toLens(['Aurelius: "the things themselves do not', 'touch the soul"; our opinions trouble us.']);
  assert.ok(rows.length <= MAX_LINES);
  for (const r of rows) assert.ok(r.length <= LINE_CHARS, r);
  assert.strictEqual(rows.join(' '), 'Aurelius: "the things themselves do not touch the soul"; our opinions trouble us.');
});

test('toLens refuses to truncate an answer that will not fit', () => {
  const long = Array(40).fill('opinion').join(' ');
  assert.strictEqual(toLens([long]), null);
});

test('toLens returns null for empty output', () => {
  assert.strictEqual(toLens([]), null);
  assert.strictEqual(toLens(['   ']), null);
});

test('pcmToWav writes a 16 kHz mono 16-bit header', () => {
  const wav = pcmToWav(Buffer.alloc(3200));
  assert.strictEqual(wav.length, 44 + 3200);
  assert.strictEqual(wav.toString('ascii', 0, 4), 'RIFF');
  assert.strictEqual(wav.readUInt32LE(24), 16000);
  assert.strictEqual(wav.readUInt16LE(22), 1);
  assert.strictEqual(wav.readUInt16LE(34), 16);
  assert.strictEqual(wav.readUInt32LE(40), 3200);
});

const { ASK_MAX_LINES, CHIME_MAX_LINES, rules, COUNSELORS } = require('../routes/g2');

test('an asked answer may run to several lens pages; a chime may not', () => {
  const long = [Array(30).fill('opinion').join(' ')];   // 239 chars, 6 rows
  assert.strictEqual(toLens(long, CHIME_MAX_LINES), null);
  const rows = toLens(long, ASK_MAX_LINES);
  assert.ok(rows && rows.length > CHIME_MAX_LINES && rows.length <= ASK_MAX_LINES);
});

test('the Library answers from many authors and must name each', () => {
  const library = COUNSELORS.find(c => c.slug === 'library');
  assert.ok(library && library.author === null);
  assert.match(rules(library, ASK_MAX_LINES), /Name the author of every point/);
  assert.match(rules(COUNSELORS[0], ASK_MAX_LINES), /Do not speak as Marcus Aurelius/);
  assert.match(rules(COUNSELORS[0], CHIME_MAX_LINES), /at most 3 lines/);
});
