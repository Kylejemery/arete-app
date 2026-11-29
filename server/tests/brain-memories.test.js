// node --test tests/brain-memories.test.js
const test = require('node:test');
const assert = require('node:assert');
const {
  MAX_PER_EXTRACTION,
  shouldExtract,
  findQuoteSource,
  planMemoryWrites,
} = require('../lib/brain-memories');

const U = [
  { text: "I think I'm going to turn down the Denver offer, the commute would eat my mornings.", spoken_at: '2026-11-29T15:02:00.000Z' },
  { text: 'I need to call my sister about Dad on Friday.', spoken_at: '2026-11-29T15:05:00.000Z' },
  { text: 'Honestly the hardest part of the week was the meeting with Priya.', spoken_at: '2026-11-29T15:09:00.000Z' },
];

test('extraction waits for enough words, and less at session end', () => {
  assert.strictEqual(shouldExtract(U), false);
  assert.strictEqual(shouldExtract(U, { final: true }), true);
  assert.strictEqual(shouldExtract([{ text: 'okay then' }], { final: true }), false);
  assert.strictEqual(shouldExtract([{ text: Array(300).fill('word').join(' ') }]), true);
});

test('a quote must be the wearer\'s own words, verbatim', () => {
  assert.strictEqual(findQuoteSource('turn down the Denver offer', U), U[0]);
  assert.strictEqual(findQuoteSource('TURN DOWN   the denver OFFER', U), U[0]);
  assert.strictEqual(findQuoteSource('I accepted the Denver offer', U), null);
  assert.strictEqual(findQuoteSource('a', U), null);
});

test('memories without a real quote, or of unknown kind, or trivial, are dropped', () => {
  const { inserts, updates } = planMemoryWrites([
    { kind: 'decision', text: 'Turning down the Denver offer because of the commute.', quote: 'turn down the Denver offer', importance: 4 },
    { kind: 'decision', text: 'Accepted Denver.', quote: 'I accepted Denver', importance: 5 },
    { kind: 'gossip', text: 'x', quote: 'the meeting with Priya', importance: 3 },
    { kind: 'insight', text: 'Mentioned the week.', quote: 'hardest part of the week', importance: 1 },
  ], U, []);
  assert.strictEqual(updates.length, 0);
  assert.strictEqual(inserts.length, 1);
  assert.strictEqual(inserts[0].kind, 'decision');
  assert.strictEqual(inserts[0].occurred_at, U[0].spoken_at);
});

test('commitments are open, dated only when said; sensitive topics are flagged', () => {
  const { inserts } = planMemoryWrites([
    { kind: 'commitment', text: 'Call my sister about Dad on Friday.', quote: 'call my sister about Dad on Friday', importance: 4, due_at: '2026-12-04', people: ['sister', 'Dad', 'sister'] },
    { kind: 'feeling', text: 'The meeting with Priya was the hardest part of the week.', quote: 'hardest part of the week was the meeting with Priya', importance: 3, sensitive: true },
    { kind: 'insight', text: 'Mornings matter more than salary to me.', quote: 'the commute would eat my mornings', importance: 3, due_at: '2026-12-04' },
  ], U, []);
  const commit = inserts.find(m => m.kind === 'commitment');
  assert.strictEqual(commit.status, 'open');
  assert.ok(commit.due_at.startsWith('2026-12-04'));
  assert.deepStrictEqual(commit.people, ['sister', 'Dad']);
  assert.strictEqual(inserts.find(m => m.kind === 'feeling').sensitive, true);
  const insight = inserts.find(m => m.kind === 'insight');
  assert.strictEqual(insight.due_at, null);
  assert.strictEqual(insight.status, null);
  assert.strictEqual(insight.sensitive, true, 'salary matches the sensitive pattern');
});

test('an update must name a memory the extractor was shown', () => {
  const { inserts, updates } = planMemoryWrites([
    { kind: 'decision', text: 'Turning down Denver (confirmed).', quote: 'turn down the Denver offer', importance: 4, updates_memory_id: 'm-1' },
    { kind: 'commitment', text: 'Call my sister on Friday.', quote: 'call my sister', importance: 3, updates_memory_id: 'not-shown' },
  ], U, [{ id: 'm-1' }]);
  assert.deepStrictEqual(updates.map(u => u.id), ['m-1']);
  assert.strictEqual(inserts.length, 1);
});

test('a pass keeps at most the most important dozen, without duplicates', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({
    kind: 'insight', text: `Insight ${i}`, quote: 'the commute would eat my mornings', importance: (i % 5) + 1,
  }));
  many.push({ kind: 'insight', text: 'insight 19', quote: 'the commute would eat my mornings', importance: 5 });
  const { inserts } = planMemoryWrites(many, U, []);
  assert.ok(inserts.length <= MAX_PER_EXTRACTION);
  assert.ok(inserts.every(m => m.importance >= 2));
  assert.strictEqual(new Set(inserts.map(m => m.text.toLowerCase())).size, inserts.length);
  assert.ok(inserts[0].importance >= inserts[inserts.length - 1].importance);
});

const { keywords, rankRecentWords, spokenDate, recallItems, recallBlock } = require('../lib/brain-memories');

test('recent words are ranked by shared keywords, newest first among equals', () => {
  const words = [
    { id: 'a', text: 'The Denver offer pays more but the commute is brutal.', spoken_at: '2026-11-27T10:00:00Z' },
    { id: 'b', text: 'Lunch was fine.', spoken_at: '2026-11-28T10:00:00Z' },
    { id: 'c', text: 'I keep thinking about the Denver offer.', spoken_at: '2026-11-28T11:00:00Z' },
  ];
  assert.deepStrictEqual(keywords('What did I decide about the Denver offer?'), ['decide', 'denver', 'offer']);
  assert.deepStrictEqual(rankRecentWords('What did I decide about the Denver offer?', words).map(w => w.id), ['c', 'a']);
  assert.deepStrictEqual(rankRecentWords('what did I say', words), []);
});

test('recall items number memories before words, dated in the wearer\'s zone', () => {
  const items = recallItems(
    [{ id: 'm', kind: 'decision', text: 'Turning down Denver.', quote: 'turn down the Denver offer', occurred_at: '2026-11-27T23:30:00Z' }],
    [{ id: 'u', text: 'Denver again.', spoken_at: '2026-11-28T15:00:00Z' }],
  );
  assert.deepStrictEqual(items.map(i => [i.n, i.type]), [[1, 'memory'], [2, 'words']]);
  assert.match(spokenDate('2026-11-27T23:30:00Z', 'America/Denver'), /Fri, Nov 27, 4:30\sPM/);
  assert.match(spokenDate('2026-11-27T23:30:00Z', 'Not/AZone'), /Nov 27/);
  const block = recallBlock(items, 'America/New_York');
  assert.match(block, /\[1\] .*decision: Turning down Denver\. They said: "turn down the Denver offer"/);
  assert.match(block, /\[2\] .*their words: "Denver again\."/);
});
