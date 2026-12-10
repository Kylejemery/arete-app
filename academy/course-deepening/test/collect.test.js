const test = require('node:test');
const assert = require('node:assert');
const { emitDraft } = require('../deepen');
const { collect } = require('../collect');

test('emitted drafts come back whole, in any order', () => {
  const draft = { session_id: 2, status: 'accepted', text: 'x'.repeat(20000) + Math.random() };
  const lines = [];
  const orig = console.log;
  console.log = l => lines.push(`2026-12-10T21:00:00Z ${l}`);
  try { emitDraft('phil-702', 2, draft); } finally { console.log = orig; }
  const [r] = collect(lines.reverse().concat(lines[0]).join('\n'));
  assert.deepStrictEqual(r.draft, draft);
});

test('a missing chunk is reported, not guessed', () => {
  const lines = [];
  const orig = console.log;
  console.log = l => lines.push(l);
  try { emitDraft('phil-702', 3, { t: require('crypto').randomBytes(9000).toString('hex') }); } finally { console.log = orig; }
  lines.splice(1, 1);
  const [r] = collect(lines.join('\n'));
  assert.deepStrictEqual(r.missing, [2]);
});
