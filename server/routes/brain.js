// ---------------------------------------------------------------------------
// Second brain, phase 1 (docs/second-brain.md): capture and memories.
//
//   POST   /api/brain/sessions              start Brain mode -> { id }
//   POST   /api/brain/sessions/:id/end      end it; extracts what is left
//   POST   /api/brain/utterances            the wearer's own words, batched
//   GET    /api/brain/memories              newest first, ?before=ISO&limit=
//   GET    /api/brain/status                counts, for the phone page
//   DELETE /api/brain/memories/:id          one memory
//   DELETE /api/brain/memories?from=&to=    a span (the phone sends a local day)
//   DELETE /api/brain/all                   every memory, utterance and session
//
// Only the wearer's words arrive here: the plugin never sends speech the
// glasses did not classify as the wearer's. Audio never arrives at all.
// Extraction runs in-process after a batch, once enough words are waiting
// (server/lib/brain-memories.js holds the rules); a failed call leaves the
// words pending for the next batch.
//
// Every route needs a verified Supabase JWT, and every query is scoped to
// that user id. Nothing here touches rag_corpus.
// ---------------------------------------------------------------------------
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const rules = require('../lib/brain-memories');

const router = express.Router();
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const EXTRACT_MODEL = process.env.BRAIN_EXTRACT_MODEL || 'claude-haiku-5-5';
const EMBEDDING_MODEL = 'text-embedding-3-small';
const MAX_BATCH = 50;
const EXISTING_SHOWN = 8;
const DAILY_UTTERANCE_CAP = 6000;

let deps = null;

/**
 * @param {object} d
 * @param {(req) => Promise<string|null>} d.getAuthenticatedUserId  verified JWT only
 * @param {string|undefined} d.claudeApiKey
 */
function init(d) {
  deps = d;
}

async function requireUser(req, res) {
  if (!deps) {
    res.status(500).json({ error: 'not_ready' });
    return null;
  }
  const userId = await deps.getAuthenticatedUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'unauthorized' });
    return null;
  }
  return userId;
}

const dayHits = new Map(); // `${userId}:${day}` -> utterances accepted; resets on restart
function overUtteranceCap(userId, n) {
  const key = `${userId}:${new Date().toISOString().slice(0, 10)}`;
  const total = (dayHits.get(key) || 0) + n;
  dayHits.set(key, total);
  if (dayHits.size > 20000) dayHits.clear();
  return total > DAILY_UTTERANCE_CAP;
}

// ── model and embeddings ───────────────────────────────────────────────────

async function embed(texts) {
  const r = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts }),
  });
  const d = await r.json();
  if (!d.data) throw new Error(`embedding failed: ${JSON.stringify(d.error || d).slice(0, 200)}`);
  return d.data.map(x => x.embedding);
}

const EXTRACT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['memories'],
  properties: {
    memories: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'text', 'quote', 'importance', 'sensitive', 'people', 'tags', 'due_at', 'updates_memory_id'],
        properties: {
          kind: { type: 'string', enum: rules.KINDS },
          text: { type: 'string' },
          quote: { type: 'string' },
          importance: { type: 'integer' },
          sensitive: { type: 'boolean' },
          people: { type: 'array', items: { type: 'string' } },
          tags: { type: 'array', items: { type: 'string' } },
          due_at: { type: 'string' },
          updates_memory_id: { type: 'string' },
        },
      },
    },
  },
};

const EXTRACT_SYSTEM = `You keep a private second brain for one person. You are given things they said aloud, with times, and the memories already kept that look related. Pull out only what would still be worth knowing a month from now:

- insight: something they realised about themselves, others or their life
- decision: something they decided, with the reason if they gave one
- commitment: something they said they will do
- question: something they are wrestling with and have not settled
- person: someone who matters to them, and what was said about that person
- fact: a lasting fact about their life (a move, a new job, a date that matters)
- feeling: a strong feeling they named, about something specific

Rules:
- Every memory needs "quote": a phrase of 3 to 25 words copied exactly, character for character, from one of their lines. If you cannot quote it, do not keep it.
- "text" is one short plain sentence a reader could understand on its own, without "they" or "the speaker" (write "Decided to turn down the Denver offer: the commute would eat the mornings.").
- Skip small talk, logistics with no lasting weight, and anything said only in passing. Most passes keep nothing or one to three memories.
- "importance": 1 trivial, 2 worth keeping, 3 notable, 4 significant, 5 life-shaping.
- "sensitive": true for health, grief, relationships, money, legal trouble or anything they would not want read aloud.
- "people": names or roles mentioned in the memory ("my sister", "Priya").
- "due_at": an ISO date only when they named a time for a commitment; otherwise "".
- "updates_memory_id": when a new item repeats or refines one of the existing memories, that memory's id, and write the improved text; otherwise "".
- Do not interpret, diagnose or advise. Record what they said.`;

async function callExtractor(utterances, existing) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': deps.claudeApiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: EXTRACT_MODEL,
      max_tokens: 4000,
      system: EXTRACT_SYSTEM,
      messages: [{
        role: 'user',
        content: `EXISTING MEMORIES:\n${rules.existingBlock(existing)}\n\nWHAT THEY SAID:\n${rules.utteranceBlock(utterances)}`,
      }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: EXTRACT_SCHEMA } },
    }),
  });
  if (!res.ok) throw new Error(`Claude API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  if (data.stop_reason === 'refusal') return { memories: [], refused: true };
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  return JSON.parse(text);
}

// ── extraction ─────────────────────────────────────────────────────────────

const extracting = new Set(); // user ids with a pass in flight

/**
 * Extract memories from a session's pending words. Returns a summary; never
 * throws to the caller (it runs after the response has gone).
 */
async function extractSession(userId, sessionId, { final = false } = {}) {
  if (extracting.has(userId)) return { skipped: 'busy' };
  extracting.add(userId);
  try {
    const { data: pending, error } = await supabase
      .from('brain_utterances')
      .select('id, text, spoken_at')
      .eq('user_id', userId)
      .eq('session_id', sessionId)
      .eq('speaker', 'me')
      .is('extracted_at', null)
      .order('spoken_at', { ascending: true })
      .limit(400);
    if (error) throw error;
    if (!rules.shouldExtract(pending, { final })) return { skipped: 'too_few_words' };

    const joined = pending.map(u => u.text).join(' ').slice(-6000);
    const [queryEmbedding] = await embed([joined]);
    const { data: existing, error: mErr } = await supabase.rpc('match_user_memories', {
      p_user_id: userId, p_embedding: queryEmbedding, p_k: EXISTING_SHOWN, p_since: null,
    });
    if (mErr) throw mErr;

    const out = await callExtractor(pending, existing || []);
    const { inserts, updates } = rules.planMemoryWrites(out.memories, pending, existing || []);
    const rows = [...inserts, ...updates];
    const vectors = rows.length ? await embed(rows.map(r => r.text)) : [];

    if (inserts.length) {
      const { error: iErr } = await supabase.from('user_memories').insert(inserts.map((r, i) => ({
        ...r, user_id: userId, session_id: sessionId, source: 'g2', embedding: vectors[i],
      })));
      if (iErr) throw iErr;
    }
    for (let i = 0; i < updates.length; i++) {
      const { id, ...r } = updates[i];
      const { error: uErr } = await supabase.from('user_memories')
        .update({ ...r, embedding: vectors[inserts.length + i], updated_at: new Date().toISOString() })
        .eq('id', id).eq('user_id', userId);
      if (uErr) throw uErr;
    }

    const { error: xErr } = await supabase.from('brain_utterances')
      .update({ extracted_at: new Date().toISOString() })
      .in('id', pending.map(u => u.id))
      .eq('user_id', userId);
    if (xErr) throw xErr;
    return { read: pending.length, inserted: inserts.length, updated: updates.length, refused: !!out.refused };
  } catch (err) {
    console.error('[brain] extraction failed:', err.message);
    return { error: err.message };
  } finally {
    extracting.delete(userId);
  }
}

// ── recall (phase 2) ────────────────────────────────────────────────────────

/**
 * The wearer's memories nearest a text. Used by /api/brain/ask and, through
 * g2.init, by chime-ins. excludeSensitive drops private memories (anything
 * unasked must never show them); minSimilarity drops loose matches.
 */
async function recallMemories(userId, text, k = 8, { excludeSensitive = false, minSimilarity = 0 } = {}) {
  const [embedding] = await embed([String(text || '').slice(-6000)]);
  const { data, error } = await supabase.rpc('match_user_memories', {
    p_user_id: userId, p_embedding: embedding, p_k: excludeSensitive ? k * 3 : k, p_since: null,
  });
  if (error) throw error;
  return (data || [])
    .filter(m => (m.similarity ?? 0) >= minSimilarity && !(excludeSensitive && m.sensitive))
    .slice(0, k);
}

const ASK_SYSTEM = `You answer a person's questions about their own past, from their private memory below and from nothing else. Each item is numbered and dated: a memory (something kept from what they said) or their own recent words.

- Speak to them as "you", and give the day ("On Thursday you decided ...").
- Say only what the items say. Quote their words briefly where it helps.
- Do not guess, fill gaps, read motives into what they said, or advise.
- If items disagree, say both, with their days; the later one is not automatically right.
- List in "used" the number of every item your lines rely on. Cite nothing you did not use.
- If the items do not answer the question, set "answered" false and leave lines empty.`;

const NOTHING_LINES = ['Nothing in your memory about that yet.'];
const ASK_MEMORY_CAP = 300;
const askHits = new Map();
function overAskCap(userId) {
  const key = `${userId}:${new Date().toISOString().slice(0, 10)}`;
  const n = (askHits.get(key) || 0) + 1;
  askHits.set(key, n);
  if (askHits.size > 20000) askHits.clear();
  return n > ASK_MEMORY_CAP;
}

// ── routes ─────────────────────────────────────────────────────────────────

router.use('/api/brain', express.json({ limit: '256kb' }));

router.post('/api/brain/ask', async (req, res) => {
  const userId = await requireUser(req, res);
  if (!userId) return;
  if (overAskCap(userId)) return res.status(429).json({ error: 'daily_limit' });
  const question = String(req.body?.question || '').trim().slice(0, 600);
  if (!question) return res.status(400).json({ error: 'question_required' });
  const timeZone = typeof req.body?.tz === 'string' ? req.body.tz.slice(0, 64) : 'UTC';
  try {
    const since = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
    const [memories, recent] = await Promise.all([
      recallMemories(userId, question, 10, { minSimilarity: 0.2 }),
      supabase.from('brain_utterances').select('id, text, spoken_at')
        .eq('user_id', userId).eq('speaker', 'me').gte('spoken_at', since)
        .order('spoken_at', { ascending: false }).limit(400)
        .then(r => r.data || []),
    ]);
    const items = rules.recallItems(memories, rules.rankRecentWords(question, recent, 8));
    if (!items.length) return res.json({ answered: false, lines: NOTHING_LINES, citations: [], reason: 'empty' });

    const g2 = require('./g2');
    const out = await g2.grounded(
      `${ASK_SYSTEM}\n\nThe reader sees your words on a smart-glasses lens, ${g2.CHIME_MAX_LINES} short lines at a time. Use as few lines as the question needs: usually 1 to 3, never more than ${g2.ASK_MAX_LINES} lines of at most ${g2.LINE_CHARS} characters each.`,
      `MEMORY (now is ${rules.spokenDate(new Date().toISOString(), timeZone)}):\n${rules.recallBlock(items, timeZone)}\n\nQUESTION: ${question}`,
      g2.ANSWER_SCHEMA,
      'answered',
      g2.ASK_MAX_LINES
    );
    const used = out.ok ? out.used.filter(n => items.some(it => it.n === n)) : [];
    if (!out.ok || !used.length) return res.json({ answered: false, lines: NOTHING_LINES, citations: [], reason: out.ok ? 'uncited' : 'not_answered' });
    const citations = items.filter(it => used.includes(it.n)).map(it => ({
      type: it.type, kind: it.kind, text: it.text, quote: it.quote, at: it.at,
    }));
    return res.json({ answered: true, lines: out.lines, citations });
  } catch (err) {
    console.error('[/api/brain/ask]', err.message);
    return res.status(502).json({ error: 'ask_failed' });
  }
});

async function ownSession(userId, id) {
  const { data } = await supabase.from('brain_sessions').select('id, ended_at').eq('id', id).eq('user_id', userId).maybeSingle();
  return data;
}

router.post('/api/brain/sessions', async (req, res) => {
  const userId = await requireUser(req, res);
  if (!userId) return;
  const counselor = typeof req.body?.counselor === 'string' ? req.body.counselor.slice(0, 40) : null;
  const { data, error } = await supabase.from('brain_sessions').insert({ user_id: userId, counselor }).select('id').single();
  if (error) return res.status(500).json({ error: 'session_failed' });
  res.json({ id: data.id });
});

router.post('/api/brain/sessions/:id/end', async (req, res) => {
  const userId = await requireUser(req, res);
  if (!userId) return;
  const s = await ownSession(userId, req.params.id);
  if (!s) return res.status(404).json({ error: 'no_session' });
  if (!s.ended_at) {
    await supabase.from('brain_sessions').update({ ended_at: new Date().toISOString() }).eq('id', s.id).eq('user_id', userId);
  }
  res.json({ ok: true });
  void extractSession(userId, s.id, { final: true });
});

router.post('/api/brain/utterances', async (req, res) => {
  const userId = await requireUser(req, res);
  if (!userId) return;
  const sessionId = req.body?.session_id;
  const list = Array.isArray(req.body?.utterances) ? req.body.utterances.slice(0, MAX_BATCH) : [];
  const s = typeof sessionId === 'string' ? await ownSession(userId, sessionId) : null;
  if (!s) return res.status(404).json({ error: 'no_session' });
  if (s.ended_at) return res.status(409).json({ error: 'session_ended' });

  const now = Date.now();
  const rows = [];
  for (const u of list) {
    const text = typeof u?.text === 'string' ? u.text.trim().slice(0, 4000) : '';
    if (!text) continue;
    const t = Date.parse(u.spoken_at);
    const spoken = Number.isFinite(t) && t <= now + 60_000 && t >= now - 24 * 3600_000 ? new Date(t) : new Date(now);
    rows.push({ user_id: userId, session_id: s.id, speaker: 'me', text, spoken_at: spoken.toISOString() });
  }
  if (!rows.length) return res.json({ stored: 0 });
  if (overUtteranceCap(userId, rows.length)) return res.status(429).json({ error: 'daily_limit' });

  const { error } = await supabase.from('brain_utterances').insert(rows);
  if (error) return res.status(500).json({ error: 'store_failed' });
  res.json({ stored: rows.length });
  void extractSession(userId, s.id);
});

router.get('/api/brain/memories', async (req, res) => {
  const userId = await requireUser(req, res);
  if (!userId) return;
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
  let q = supabase.from('user_memories')
    .select('id, kind, text, quote, occurred_at, importance, sensitive, people, tags, due_at, status, source')
    .eq('user_id', userId)
    .order('occurred_at', { ascending: false })
    .limit(limit);
  if (req.query.before && Number.isFinite(Date.parse(req.query.before))) q = q.lt('occurred_at', req.query.before);
  const { data, error } = await q;
  if (error) return res.status(500).json({ error: 'list_failed' });
  res.json({ memories: data || [] });
});

router.get('/api/brain/status', async (req, res) => {
  const userId = await requireUser(req, res);
  if (!userId) return;
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [m, u, p] = await Promise.all([
    supabase.from('user_memories').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('brain_utterances').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('spoken_at', since),
    supabase.from('brain_utterances').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('extracted_at', null),
  ]);
  res.json({ memories: m.count || 0, words_24h_utterances: u.count || 0, pending_utterances: p.count || 0 });
});

router.delete('/api/brain/memories/:id', async (req, res) => {
  const userId = await requireUser(req, res);
  if (!userId) return;
  const { error, count } = await supabase.from('user_memories').delete({ count: 'exact' }).eq('id', req.params.id).eq('user_id', userId);
  if (error) return res.status(500).json({ error: 'delete_failed' });
  res.json({ deleted: count || 0 });
});

router.delete('/api/brain/memories', async (req, res) => {
  const userId = await requireUser(req, res);
  if (!userId) return;
  const from = Date.parse(req.query.from);
  const to = Date.parse(req.query.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 48 * 3600_000) {
    return res.status(400).json({ error: 'from_and_to_required' });
  }
  const span = [new Date(from).toISOString(), new Date(to).toISOString()];
  const [m, u] = await Promise.all([
    supabase.from('user_memories').delete({ count: 'exact' }).eq('user_id', userId).gte('occurred_at', span[0]).lt('occurred_at', span[1]),
    supabase.from('brain_utterances').delete({ count: 'exact' }).eq('user_id', userId).gte('spoken_at', span[0]).lt('spoken_at', span[1]),
  ]);
  if (m.error || u.error) return res.status(500).json({ error: 'delete_failed' });
  res.json({ deleted_memories: m.count || 0, deleted_utterances: u.count || 0 });
});

router.delete('/api/brain/all', async (req, res) => {
  const userId = await requireUser(req, res);
  if (!userId) return;
  const m = await supabase.from('user_memories').delete({ count: 'exact' }).eq('user_id', userId);
  const u = await supabase.from('brain_utterances').delete({ count: 'exact' }).eq('user_id', userId);
  const s = await supabase.from('brain_sessions').delete({ count: 'exact' }).eq('user_id', userId);
  if (m.error || u.error || s.error) return res.status(500).json({ error: 'delete_failed' });
  res.json({ deleted_memories: m.count || 0, deleted_utterances: u.count || 0, deleted_sessions: s.count || 0 });
});

module.exports = { router, init, extractSession, recallMemories, EXTRACT_SCHEMA, EXTRACT_SYSTEM, ASK_SYSTEM };
