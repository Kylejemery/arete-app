// Passage search over rag_corpus, with or without OpenAI.
//
// match_rag_corpus needs a query embedding, and the server only makes those
// with OpenAI (text-embedding-3-small, the model the corpus is embedded
// with). When OpenAI is unavailable, every caller that embedded a query went
// without passages; the Cabinet replied with no sources from 2026-12-01.
//
// This module gives those callers one entry point that picks the way in:
//
//   embedding  OPENAI_API_KEY set and working: embed the query and call
//              match_rag_corpus, exactly as before.
//   text       otherwise: have Haiku turn the message into search words in the
//              vocabulary of the older translations, and call
//              match_rag_corpus_text (supabase/migrations/
//              20261210220000_match_rag_corpus_text.sql), which ranks by those
//              words and the stored embeddings of the best keyword matches.
//
// CORPUS_SEARCH picks the mode: 'auto' (default) prefers embeddings and falls
// back to text when the embed call fails, 'text' never calls OpenAI, and
// 'embedding' never falls back. In auto, a failed embed call (a rejected key,
// an outage) stops further OpenAI calls for an hour, so one bad key costs one
// failed request an hour rather than one per turn.
//
// Two purposes, because they want different things when the keyword step has
// nothing to say:
//   conversation  a Cabinet or course turn. A greeting or thanks gets no
//                 passages (Haiku answers NONE), and so does a failed Haiku
//                 call: better no sources than unrelated ones.
//   search        an explicit corpus search (MCP tools, the Oracle). The
//                 searcher's own words are the query, so they are used as
//                 the search words if Haiku has nothing better.

const HAIKU_MODEL = 'claude-haiku-4-5';
const EMBED_MODEL = 'text-embedding-3-small';
const BREAKER_MS = 60 * 60 * 1000;
const KEYWORD_TIMEOUT_MS = 4000;
const KEYWORD_INPUT_CHARS = 2000;
const KEYWORD_MAX_CHARS = 300;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 500;

const KEYWORD_SYSTEM = `You turn a message someone wrote to their philosophical counselors into a search for passages in a library of classical philosophy (Stoics, Plato, Aristotle, Cicero, Plutarch, Montaigne and others) in older English translations.

Reply with one line of 6 to 12 search words or short phrases, comma separated, in the vocabulary those translations use (anger, grief, fortune, opinion, death, virtue, the passions), covering the feeling or question underneath the message. Include a philosopher's or work's name only if the message names it.

If the message has no question or concern a philosophical passage could speak to (a greeting, thanks, scheduling, a logistical note), reply with exactly NONE.`;

let breakerUntil = 0;
let breakerLogged = false;
const keywordCache = new Map();

function mode() {
  const m = String(process.env.CORPUS_SEARCH || 'auto').trim().toLowerCase();
  return m === 'text' || m === 'embedding' ? m : 'auto';
}

function embeddingUsable(now = Date.now()) {
  if (!process.env.OPENAI_API_KEY) return false;
  const m = mode();
  if (m === 'text') return false;
  if (m === 'embedding') return true;
  return now >= breakerUntil;
}

function textUsable() {
  return mode() !== 'embedding' && Boolean(process.env.CLAUDE_API_KEY);
}

// True when some way of searching the corpus is configured. Replaces the old
// `if (process.env.OPENAI_API_KEY)` gates at the call sites.
function available() {
  return embeddingUsable() || textUsable();
}

function tripBreaker(reason) {
  breakerUntil = Date.now() + BREAKER_MS;
  if (!breakerLogged) {
    console.warn(`[corpus-search] OpenAI embedding failed (${reason}); using keyword search for an hour.`);
    breakerLogged = true;
  }
}

async function embed(text) {
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({ model: EMBED_MODEL, input: text }),
  });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  const vector = data && Array.isArray(data.data) && data.data[0] && data.data[0].embedding;
  if (!res.ok || !Array.isArray(vector)) {
    throw new Error(`embedding ${res.status}`);
  }
  breakerLogged = false;
  return vector;
}

// One line of comma separated words, or null for NONE / nothing usable.
function cleanKeywords(raw) {
  const first = String(raw || '').split('\n').map(s => s.trim()).find(Boolean) || '';
  const line = first.replace(/^["'`]+|["'`]+$/g, '').trim();
  if (!line || /^none\.?$/i.test(line)) return null;
  return line.slice(0, KEYWORD_MAX_CHARS);
}

function cacheGet(key, now = Date.now()) {
  const hit = keywordCache.get(key);
  if (!hit) return undefined;
  if (now - hit.at > CACHE_TTL_MS) {
    keywordCache.delete(key);
    return undefined;
  }
  return hit.value;
}

function cacheSet(key, value, now = Date.now()) {
  if (keywordCache.size >= CACHE_MAX) {
    keywordCache.delete(keywordCache.keys().next().value);
  }
  keywordCache.set(key, { value, at: now });
}

// Returns { terms } (terms null for NONE) or throws on a failed call.
async function keywordsFor(text) {
  const input = String(text || '').slice(0, KEYWORD_INPUT_CHARS);
  const cached = cacheGet(input);
  if (cached !== undefined) return { terms: cached };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), KEYWORD_TIMEOUT_MS);
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.CLAUDE_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: HAIKU_MODEL,
        max_tokens: 80,
        system: KEYWORD_SYSTEM,
        messages: [{ role: 'user', content: input }],
      }),
    });
    if (!res.ok) throw new Error(`Haiku ${res.status}`);
    const data = await res.json();
    const block = (data.content || []).find(b => b.type === 'text');
    const terms = cleanKeywords(block ? block.text : '');
    cacheSet(input, terms);
    return { terms };
  } finally {
    clearTimeout(timer);
  }
}

// Turns a user's text into something matchCorpus can search with.
//   { kind: 'embedding', embedding }
//   { kind: 'text', terms }
//   { kind: 'none', reason }      nothing to search for, or no way to search
async function prepareQuery(text, { purpose = 'conversation' } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return { kind: 'none', reason: 'empty' };

  if (embeddingUsable()) {
    try {
      return { kind: 'embedding', embedding: await embed(raw) };
    } catch (err) {
      if (mode() === 'embedding') throw err;
      tripBreaker(err.message);
    }
  }

  if (!textUsable()) {
    // Without Haiku a search can still run on the searcher's own words.
    if (purpose === 'search' && mode() !== 'embedding') {
      return { kind: 'text', terms: raw.slice(0, KEYWORD_INPUT_CHARS) };
    }
    return { kind: 'none', reason: 'unavailable' };
  }

  try {
    const { terms } = await keywordsFor(raw);
    if (terms) return { kind: 'text', terms };
    if (purpose === 'search') return { kind: 'text', terms: raw.slice(0, KEYWORD_INPUT_CHARS) };
    return { kind: 'none', reason: 'nothing_to_search' };
  } catch (err) {
    console.warn(`[corpus-search] keyword step failed: ${err.message}`);
    if (purpose === 'search') return { kind: 'text', terms: raw.slice(0, KEYWORD_INPUT_CHARS) };
    return { kind: 'none', reason: 'keywords_failed' };
  }
}

// Same shape as supabase.rpc: resolves { data, error }.
async function matchCorpus(supabase, prepared, {
  match_count = 5,
  filter_author = null,
  filter_language = 'english',
  exclude_text_types,
} = {}) {
  const shared = { match_count, filter_author, filter_language };
  if (exclude_text_types) shared.exclude_text_types = exclude_text_types;

  if (!prepared || prepared.kind === 'none') return { data: [], error: null };
  if (prepared.kind === 'embedding') {
    return supabase.rpc('match_rag_corpus', { query_embedding: prepared.embedding, ...shared });
  }
  return supabase.rpc('match_rag_corpus_text', { query_text: prepared.terms, ...shared });
}

// The kind of search a turn used, for retrieval_log and observability.
function searchKind(prepared) {
  return prepared ? prepared.kind : 'none';
}

function _resetForTests() {
  breakerUntil = 0;
  breakerLogged = false;
  keywordCache.clear();
}

module.exports = {
  available,
  prepareQuery,
  matchCorpus,
  searchKind,
  cleanKeywords,
  KEYWORD_SYSTEM,
  _resetForTests,
};
