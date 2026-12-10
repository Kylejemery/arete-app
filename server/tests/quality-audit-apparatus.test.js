// corpus.apparatus: the index-page bucket is its own warning with a stable key.
const test = require('node:test');
const assert = require('node:assert');
const { probes } = require('../lib/quality-audit/probes-corpus');

const probe = probes.find(p => p.id === 'corpus.apparatus');

function ctxWith(rows) {
  return { config: {}, supabase: { rpc: async () => ({ data: rows, error: null }) } };
}

const row = (n, signal, confidence, work = 'Plutarch\'s Morals') => ({
  id: `00000000-0000-0000-0000-00000000000${n}`,
  author: 'Plutarch', work, chunk_index: 450 + n, text_type: 'primary',
  signal, confidence, opening: 'Achilles, 12, 40-44; Agesilaus, 101; Alcibiades, 7, 88;',
});

test('index pages are a warning keyed index_pages, apart from the confirmed finding', async () => {
  const out = await probe.run(ctxWith([
    row(1, 'gutenberg', 'high'),
    row(2, 'index_pages', 'index'),
    row(3, 'index_pages', 'index', 'De Officiis'),
  ]));
  const idx = out.find(f => f.fingerprint === 'corpus.apparatus:index_pages');
  assert.ok(idx, 'index finding present');
  assert.equal(idx.severity, 'warning');
  assert.equal(idx.count, 2);
  assert.match(idx.detail, /Plutarch \/ Plutarch's Morals \(1\)/);
  assert.doesNotMatch(idx.fingerprint, /\d/);

  const confirmed = out.find(f => f.fingerprint === 'corpus.apparatus:confirmed');
  assert.equal(confirmed.count, 1, 'index rows are not counted as confirmed apparatus');
});

test('no index rows, no index finding', async () => {
  const out = await probe.run(ctxWith([row(1, 'footnote_candidate', 'candidate')]));
  assert.equal(out.find(f => f.fingerprint === 'corpus.apparatus:index_pages'), undefined);
});
