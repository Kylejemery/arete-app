import test from 'node:test';
import assert from 'node:assert';
import { ANSWER_ROWS, LINE_CHARS, READ_ROWS, answerRows, bookRows, pageCount, pageOf, questionLine } from './lens.ts';

test('a short question shows whole, in quotes', () => {
  assert.strictEqual(questionLine('Should I fear death?'), '“Should I fear death?”');
});

test('a long question is cut at a word to one lens row', () => {
  const q = questionLine('What does Epictetus say about the things that are within our power and the things that are not?');
  assert.ok(q.length <= LINE_CHARS, q);
  assert.ok(q.endsWith('…”'), q);
  assert.ok(!/\s…/.test(q), q);
});

test('a long answer pages three rows at a time, nothing dropped', () => {
  const words = Array.from({ length: 60 }, (_, i) => `w${i}`);
  const rows = answerRows([words.join(' ')]);
  for (const r of rows) assert.ok(r.length <= LINE_CHARS, r);
  const pages = pageCount(rows.length, ANSWER_ROWS);
  assert.ok(pages > 1);
  const back = Array.from({ length: pages }, (_, p) => pageOf(rows, p, ANSWER_ROWS)).flat().join(' ');
  assert.strictEqual(back, words.join(' '));
});

test('a book keeps its paragraphs as indents and every word', () => {
  const body = 'First paragraph has a few words in it.\n\nSecond one is here too, and it runs a little longer than a single row would hold.';
  const rows = bookRows(body);
  assert.ok(rows[0].startsWith('  First'));
  assert.ok(rows.some(r => r.startsWith('  Second')));
  for (const r of rows) assert.ok(r.length <= LINE_CHARS, r);
  assert.strictEqual(rows.join(' ').replace(/\s+/g, ' ').trim(), body.replace(/\s+/g, ' ').trim());
  assert.strictEqual(pageCount(0, READ_ROWS), 1);
});
