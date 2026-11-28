import test from 'node:test';
import assert from 'node:assert';
import { LINE_CHARS, clampLines, questionLine } from './lens.ts';

test('a short question shows whole, in quotes', () => {
  assert.strictEqual(questionLine('Should I fear death?'), '“Should I fear death?”');
});

test('a long question is cut at a word to one lens row', () => {
  const q = questionLine('What does Epictetus say about the things that are within our power and the things that are not?');
  assert.ok(q.length <= LINE_CHARS, q);
  assert.ok(q.endsWith('…”'), q);
  assert.ok(!/\s…/.test(q), q);
});

test('the answer under it stays within three rows', () => {
  const rows = clampLines([Array(30).fill('opinion').join(' ')]).split('\n');
  assert.strictEqual(rows.length, 3);
  for (const r of rows) assert.ok(r.length <= LINE_CHARS, r);
});
