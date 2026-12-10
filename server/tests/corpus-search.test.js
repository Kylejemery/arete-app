// server/tests/corpus-search.test.js
//
// Passage search with and without OpenAI (lib/corpus-search.js): which way in
// a query takes, what happens when the OpenAI key is rejected, how a greeting
// is handled, and that the keyword path sends the same filters and fences as
// the embedding path.
//
//   cd server && npm test

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const cs = require('../lib/corpus-search');

const KEYS = ['OPENAI_API_KEY', 'CLAUDE_API_KEY', 'CORPUS_SEARCH'];
let saved;
let realFetch;
let fetchCalls;

function setFetch(handler) {
  global.fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null });
    return handler(String(url), init);
  };
}

function openaiOk() {
  return { ok: true, status: 200, json: async () => ({ data: [{ embedding: [0.1, 0.2] }] }) };
}

function openaiRejected() {
  return { ok: false, status: 401, json: async () => ({ error: { message: 'Incorrect API key provided' } }) };
}

function haiku(text) {
  return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text }] }) };
}

function fakeSupabase() {
  const rpcCalls = [];
  return {
    rpcCalls,
    rpc: async (name, args) => { rpcCalls.push({ name, args }); return { data: [{ id: 'r1' }], error: null }; },
  };
}

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map(k => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k];
  realFetch = global.fetch;
  fetchCalls = [];
  cs._resetForTests();
});

afterEach(() => {
  global.fetch = realFetch;
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

test('with a working OpenAI key the query is embedded, as before', async () => {
  process.env.OPENAI_API_KEY = 'k';
  process.env.CLAUDE_API_KEY = 'c';
  setFetch(() => openaiOk());
  const prepared = await cs.prepareQuery('How do I stop being angry at my brother?');
  assert.deepEqual(prepared, { kind: 'embedding', embedding: [0.1, 0.2] });
  assert.equal(fetchCalls.length, 1);
  assert.match(fetchCalls[0].url, /api\.openai\.com/);
});

test('a rejected OpenAI key falls back to search words, and OpenAI is not called again for an hour', async () => {
  process.env.OPENAI_API_KEY = 'bad';
  process.env.CLAUDE_API_KEY = 'c';
  const realWarn = console.warn;
  console.warn = () => {};
  try {
    setFetch(url => (url.includes('openai') ? openaiRejected() : haiku('anger, brother, injury, the passions')));
    const first = await cs.prepareQuery('How do I stop being angry at my brother?');
    assert.deepEqual(first, { kind: 'text', terms: 'anger, brother, injury, the passions' });

    fetchCalls.length = 0;
    const second = await cs.prepareQuery('I cannot stop grieving my father.');
    assert.equal(second.kind, 'text');
    assert.ok(fetchCalls.every(c => !c.url.includes('openai')), 'OpenAI was called again while the breaker is open');
  } finally {
    console.warn = realWarn;
  }
});

test('no OpenAI key: Haiku writes the search words, and only Haiku is called', async () => {
  process.env.CLAUDE_API_KEY = 'c';
  setFetch(() => haiku('grief, death of a father, consolation, mourning'));
  const prepared = await cs.prepareQuery('My dad died last month and I keep replaying it.');
  assert.deepEqual(prepared, { kind: 'text', terms: 'grief, death of a father, consolation, mourning' });
  assert.equal(fetchCalls.length, 1);
  assert.match(fetchCalls[0].url, /api\.anthropic\.com/);
  assert.equal(fetchCalls[0].body.model, 'claude-haiku-4-5');
  assert.equal(fetchCalls[0].body.system, cs.KEYWORD_SYSTEM);
});

test('a greeting in conversation gets no search at all', async () => {
  process.env.CLAUDE_API_KEY = 'c';
  setFetch(() => haiku('NONE'));
  const prepared = await cs.prepareQuery('thanks, that helps!', { purpose: 'conversation' });
  assert.equal(prepared.kind, 'none');

  const supabase = fakeSupabase();
  const result = await cs.matchCorpus(supabase, prepared, { match_count: 7 });
  assert.deepEqual(result, { data: [], error: null });
  assert.equal(supabase.rpcCalls.length, 0);
});

test('an explicit search keeps its own words when Haiku answers NONE or fails', async () => {
  process.env.CLAUDE_API_KEY = 'c';
  setFetch(() => haiku('NONE'));
  assert.deepEqual(await cs.prepareQuery('Chrysippus cylinder', { purpose: 'search' }),
    { kind: 'text', terms: 'Chrysippus cylinder' });

  cs._resetForTests();
  const realWarn = console.warn;
  console.warn = () => {};
  try {
    setFetch(() => ({ ok: false, status: 529, json: async () => ({}) }));
    assert.deepEqual(await cs.prepareQuery('the master argument', { purpose: 'search' }),
      { kind: 'text', terms: 'the master argument' });
    // The same failure in conversation means no passages rather than a guess.
    cs._resetForTests();
    assert.equal((await cs.prepareQuery('the master argument', { purpose: 'conversation' })).kind, 'none');
  } finally {
    console.warn = realWarn;
  }
});

test('with no keys at all an explicit search still runs on its words; a conversation does not', async () => {
  setFetch(() => { throw new Error('no network call expected'); });
  assert.equal(cs.available(), false);
  assert.deepEqual(await cs.prepareQuery('providence', { purpose: 'search' }), { kind: 'text', terms: 'providence' });
  assert.equal((await cs.prepareQuery('providence')).kind, 'none');
  assert.equal(fetchCalls.length, 0);
});

test('CORPUS_SEARCH=text never calls OpenAI, even with a key', async () => {
  process.env.CORPUS_SEARCH = 'text';
  process.env.OPENAI_API_KEY = 'k';
  process.env.CLAUDE_API_KEY = 'c';
  setFetch(url => (url.includes('openai') ? openaiOk() : haiku('fortune, adversity')));
  const prepared = await cs.prepareQuery('I lost my job today.');
  assert.equal(prepared.kind, 'text');
  assert.ok(fetchCalls.every(c => !c.url.includes('openai')));
});

test('CORPUS_SEARCH=embedding surfaces an OpenAI failure instead of falling back', async () => {
  process.env.CORPUS_SEARCH = 'embedding';
  process.env.OPENAI_API_KEY = 'bad';
  process.env.CLAUDE_API_KEY = 'c';
  setFetch(url => (url.includes('openai') ? openaiRejected() : haiku('anger')));
  await assert.rejects(() => cs.prepareQuery('anger'), /embedding 401/);
});

test('search words are cached, so a repeated message makes one Haiku call', async () => {
  process.env.CLAUDE_API_KEY = 'c';
  setFetch(() => haiku('envy, the good fortune of others'));
  await cs.prepareQuery('Why do I resent my friend\'s success?');
  await cs.prepareQuery('Why do I resent my friend\'s success?');
  assert.equal(fetchCalls.length, 1);
});

test('cleanKeywords keeps one line and reads NONE as nothing', () => {
  assert.equal(cs.cleanKeywords('anger, injury\nHere are some more thoughts'), 'anger, injury');
  assert.equal(cs.cleanKeywords('"anger, injury"'), 'anger, injury');
  assert.equal(cs.cleanKeywords('NONE'), null);
  assert.equal(cs.cleanKeywords('none.'), null);
  assert.equal(cs.cleanKeywords(''), null);
  assert.equal(cs.cleanKeywords('x'.repeat(500)).length, 300);
});

test('both paths send the same filters and fence to the database', async () => {
  const fence = { exclude_text_types: ['concordance', 'modern_primary'] };
  const opts = { match_count: 7, filter_author: 'Seneca', filter_language: 'english', ...fence };

  const supabase = fakeSupabase();
  await cs.matchCorpus(supabase, { kind: 'embedding', embedding: [0.5] }, opts);
  await cs.matchCorpus(supabase, { kind: 'text', terms: 'grief, consolation' }, opts);

  const [byVector, byText] = supabase.rpcCalls;
  assert.equal(byVector.name, 'match_rag_corpus');
  assert.deepEqual(byVector.args.query_embedding, [0.5]);
  assert.equal(byText.name, 'match_rag_corpus_text');
  assert.equal(byText.args.query_text, 'grief, consolation');
  for (const call of [byVector, byText]) {
    assert.equal(call.args.match_count, 7);
    assert.equal(call.args.filter_author, 'Seneca');
    assert.equal(call.args.filter_language, 'english');
    assert.deepEqual(call.args.exclude_text_types, fence.exclude_text_types);
  }
});

// The surfaces that answer people (the Cabinet, a single counselor, the
// courses, the Oracle, the corpus tools) go through corpus-search, so none of
// them goes dark when OpenAI does. A direct call in one of these files would
// bring the old failure back; this catches it. Background agents and the
// probes that search by a stored embedding are not on this list.
test('the user-facing search paths call match_rag_corpus only through corpus-search', () => {
  const fs = require('fs');
  const path = require('path');
  const root = path.join(__dirname, '..');
  const files = ['index.js', 'retrieval.js', 'routes/corpus-mcp.js', 'routes/mcp.js'];
  const offenders = files.filter(f =>
    /rpc\(\s*'match_rag_corpus'/.test(fs.readFileSync(path.join(root, f), 'utf8')));
  assert.deepEqual(offenders, []);
});
