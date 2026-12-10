// server/tests/observatory-star-passages.test.js
//
// Touching a star searches the corpus with the concept's stored embedding,
// so it never calls an embedding API at request time. A concept with no
// stored vector falls back to the passages already mapped to it.
//
//   cd server && npm test

const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL ||= 'http://localhost';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
const { _test: { starPassages } } = require('../routes/observatory');

// A query builder that records its filters and resolves to fixed rows.
function fakeDb({ tables = {}, rpcRows = [] } = {}) {
  const calls = { rpc: [], from: [] };
  const builder = (table) => {
    const q = { table, filters: [] };
    const chain = new Proxy({}, {
      get(_, prop) {
        if (prop === 'then') {
          const rows = typeof tables[table] === 'function' ? tables[table](q) : (tables[table] || []);
          return (res) => res({ data: rows, error: null });
        }
        if (prop === 'maybeSingle') {
          return async () => {
            const rows = typeof tables[table] === 'function' ? tables[table](q) : (tables[table] || []);
            return { data: rows[0] || null, error: null };
          };
        }
        return (...args) => { q.filters.push([prop, ...args]); return chain; };
      },
    });
    calls.from.push(q);
    return chain;
  };
  return {
    calls,
    from: builder,
    rpc: async (name, args) => { calls.rpc.push({ name, args }); return { data: rpcRows, error: null }; },
  };
}

const aliases = new Map([
  ['Apatheia', { id: 'c1', name: 'Apatheia' }],
  ['freedom from passion', { id: 'c1', name: 'Apatheia' }],
]);
const concepts = {
  getAliasMap: async () => aliases,
  parseVector: (v) => (typeof v === 'string' ? JSON.parse(v) : v),
};

test('a canonical star searches with its stored vector', async () => {
  const hit = { author: 'Epictetus', work: 'Discourses', chunk_text: 'x' };
  const db = fakeDb({ tables: { canonical_concepts: [{ embedding: '[0.1,0.2]' }] }, rpcRows: [hit] });
  const rows = await starPassages('apatheia', { db, concepts });
  assert.deepEqual(rows, [hit]);
  assert.equal(db.calls.rpc.length, 1);
  assert.equal(db.calls.rpc[0].name, 'match_rag_corpus');
  assert.deepEqual(db.calls.rpc[0].args.query_embedding, [0.1, 0.2]);
});

test('a raw label resolves to its canonical star', async () => {
  const db = fakeDb({ tables: { canonical_concepts: [{ embedding: [0.3] }] }, rpcRows: [{ chunk_text: 'y' }] });
  await starPassages('Freedom from passion', { db, concepts });
  const lookup = db.calls.from.find(q => q.table === 'canonical_concepts');
  assert.deepEqual(lookup.filters.find(f => f[0] === 'eq'), ['eq', 'id', 'c1']);
});

test('no stored vector falls back to mapped passages, in map order', async () => {
  const db = fakeDb({
    tables: {
      canonical_concepts: [],
      concept_passage_map: [{ chunk_id: 'b' }, { chunk_id: 'a' }],
      rag_corpus: [{ id: 'a', chunk_text: 'A' }, { id: 'b', chunk_text: 'B' }],
    },
  });
  const rows = await starPassages('Apatheia', { db, concepts });
  assert.deepEqual(rows.map(r => r.id), ['b', 'a']);
  assert.equal(db.calls.rpc.length, 0);
  const map = db.calls.from.find(q => q.table === 'concept_passage_map');
  const labels = map.filters.find(f => f[0] === 'in')[2];
  assert.ok(labels.includes('freedom from passion'));
});

test('an unknown concept with nothing mapped returns no passages', async () => {
  const db = fakeDb({ tables: { concept_passage_map: [] } });
  assert.deepEqual(await starPassages('nothing here', { db, concepts }), []);
});
