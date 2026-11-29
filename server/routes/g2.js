// ---------------------------------------------------------------------------
// Know Thyself on the Even Realities G2 — the backend for the Even Hub plugin
// in glasses/know-thyself-g2/.
//
// The plugin runs in the Even app's WebView on the phone. The glasses only
// display; every request below comes from the phone. Three endpoints:
//
//   POST /api/g2/transcribe  raw 16 kHz s16le PCM (application/octet-stream)
//                            -> { text }. Nothing is stored.
//   POST /api/g2/ask         { question, counselor } -> a lens answer of at
//                            most three short lines, plus the sources.
//   POST /api/g2/chime       { transcript, counselor } -> either { chime:
//                            false } or a lens answer, for listen mode.
//
// Fidelity before fluency. The model sees numbered passages from rag_corpus
// on the counselor fence (primary texts of the chosen counselor, plus public
// domain scholarship and Mode 2 summaries), must say only what they say, and
// must name the passages it used. The server then checks: an answer that
// cites nothing it was given is replaced by "the sources don't answer this".
// No passages above the similarity floor means no model call at all.
//
// index.js owns auth, retrieval and the API key and hands them in through
// init(), as agora.js does. Every endpoint needs a verified Supabase JWT and
// is capped per user per day, so the glasses can't be used to spend the key
// anonymously.
// ---------------------------------------------------------------------------
const express = require('express');

const router = express.Router();

const MODEL = process.env.G2_MODEL || 'claude-opus-5-5';
const TRANSCRIBE_MODEL = process.env.G2_TRANSCRIBE_MODEL || 'gpt-4o-mini-transcribe';

// The lens: rows short enough to sit on one line of the G2 display at the
// default font. An asked answer may run to ASK_MAX_LINES rows, which the
// plugin pages a few at a time (tap for more); most answers still fit on one
// page. An unasked chime-in stays to CHIME_MAX_LINES, one page, so listen mode
// never interrupts at length.
const ASK_MAX_LINES = 12;
const CHIME_MAX_LINES = 3;
const MAX_LINES = ASK_MAX_LINES;
const LINE_CHARS = 44;

const ASK_FLOOR = 0.35;     // weakest passage similarity worth showing the model
// Stricter than ASK: an unasked interruption needs a closer match. Probed
// 2026-11-27: at 0.45 "what is actually in my control?" found nothing from
// Epictetus (top primary 0.37); "should I be afraid of dying?" found 0.47-0.50.
// The model's chime/no-chime decision is the second gate.
const CHIME_FLOOR = 0.40;
const PRIMARY_K = 4;
const SECONDARY_K = 2;
const PASSAGE_CHARS = 900;
const SECONDARY_TEXT_TYPES = ['scholarship', 'paper_summary'];

const SAMPLE_RATE = 16000;
const MAX_AUDIO_SECONDS = 45;
// transcribe covers Brain mode, which runs all day on speech only (docs/second-brain.md).
const DAILY_CAP = { transcribe: 6000, ask: 300, chime: 600 };

// The choices the lens offers, in menu order. rag_corpus.author values as
// agora.js has them (checked against the corpus 2026-09-13). The Library has
// no author: it retrieves across every work on the counselor fence.
const COUNSELORS = [
  { slug: 'marcus-aurelius', label: 'Aurelius', author: 'Marcus Aurelius' },
  { slug: 'epictetus', label: 'Epictetus', author: 'Epictetus' },
  { slug: 'library', label: 'Library', author: null },
];
const LIBRARY_PRIMARY_K = 5;
const BY_SLUG = Object.fromEntries(COUNSELORS.map(c => [c.slug, c]));

// A memory must be at least this close to the conversation to be offered to a chime-in.
const MEMORY_CHIME_FLOOR = 0.35;

const NO_ANSWER_LINES = ["The sources don't answer this."];

let deps = null;

/**
 * @param {object} d
 * @param {(req) => Promise<string|null>} d.getAuthenticatedUserId
 * @param {(query: string, topK?: number, author?: string|null) => Promise<any[]>} d.getStoicContext
 * @param {string|undefined} d.claudeApiKey
 */
function init(d) {
  deps = d;
}

// ── guards ─────────────────────────────────────────────────────────────────

const hits = new Map(); // `${kind}:${userId}:${day}` -> count; resets on restart
function overCap(kind, userId) {
  const day = new Date().toISOString().slice(0, 10);
  const key = `${kind}:${userId}:${day}`;
  const n = (hits.get(key) || 0) + 1;
  hits.set(key, n);
  if (hits.size > 50000) hits.clear();
  return n > DAILY_CAP[kind];
}

async function guard(req, res, kind) {
  if (!deps) {
    res.status(500).json({ error: 'not_ready' });
    return null;
  }
  const userId = await deps.getAuthenticatedUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'unauthorized' });
    return null;
  }
  if (overCap(kind, userId)) {
    res.status(429).json({ error: 'daily_limit' });
    return null;
  }
  return userId;
}

// ── retrieval ──────────────────────────────────────────────────────────────

async function retrieve(query, counselor, floor) {
  if (!counselor.author) {
    // The whole Library: one wide search, primary texts of any author first.
    const rows = (await deps.getStoicContext(query, 20, null)) || [];
    const primary = rows
      .filter(r => r.text_type === 'primary' && (r.similarity ?? 0) >= floor)
      .slice(0, LIBRARY_PRIMARY_K);
    const secondary = rows
      .filter(r => SECONDARY_TEXT_TYPES.includes(r.text_type) && (r.similarity ?? 0) >= floor)
      .slice(0, SECONDARY_K);
    return [...primary, ...secondary].map((r, i) => ({ n: i + 1, ...r }));
  }
  const [own, general] = await Promise.all([
    deps.getStoicContext(query, PRIMARY_K * 2, counselor.author),
    deps.getStoicContext(query, 10, null),
  ]);
  const primary = (own || [])
    .filter(r => r.text_type === 'primary' && (r.similarity ?? 0) >= floor)
    .slice(0, PRIMARY_K);
  const seen = new Set(primary.map(r => r.id));
  const secondary = (general || [])
    .filter(r => SECONDARY_TEXT_TYPES.includes(r.text_type) && (r.similarity ?? 0) >= floor && !seen.has(r.id))
    .slice(0, SECONDARY_K);
  return [...primary, ...secondary].map((r, i) => ({ n: i + 1, ...r }));
}

function passageBlock(passages) {
  return passages.map(p => {
    const where = [p.author, p.work, p.section_label].filter(Boolean).join(', ');
    const layer = p.text_type === 'primary' ? 'primary text' : 'secondary';
    return `[${p.n}] (${layer}) ${where}\n${String(p.chunk_text || '').slice(0, PASSAGE_CHARS)}`;
  }).join('\n\n');
}

function citationsFor(passages, used) {
  return passages
    .filter(p => used.includes(p.n))
    .map(p => ({
      n: p.n,
      author: p.author,
      work: p.work,
      section: p.section_label || null,
      text_type: p.text_type,
      source_url: p.source_url || null,
      excerpt: String(p.chunk_text || '').slice(0, 280),
    }));
}

// ── the model ──────────────────────────────────────────────────────────────

const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['answered', 'lines', 'used'],
  properties: {
    answered: { type: 'boolean' },
    lines: { type: 'array', items: { type: 'string' } },
    used: { type: 'array', items: { type: 'integer' } },
  },
};

const CHIME_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['chime', 'lines', 'used', 'used_memories'],
  properties: {
    chime: { type: 'boolean' },
    lines: { type: 'array', items: { type: 'string' } },
    used: { type: 'array', items: { type: 'integer' } },
    used_memories: { type: 'array', items: { type: 'integer' } },
  },
};

function rules(counselor, maxLines) {
  const length = maxLines > CHIME_MAX_LINES
    ? `The reader sees your words on a smart-glasses lens, ${CHIME_MAX_LINES} short lines at a time. Answer in as few lines as the question needs: usually 2 to 4, longer only when the passages genuinely support more and the question asks for it, and never more than ${maxLines} lines of at most ${LINE_CHARS} characters each.`
    : `The reader sees your words on a smart-glasses lens: at most ${maxLines} lines of at most ${LINE_CHARS} characters each.`;
  const voice = counselor.author
    ? `- Do not speak as ${counselor.author} and do not put words in his mouth. Report what the texts say ("${counselor.label}: ...").
- Primary passages are ${counselor.author}'s own words; secondary passages are scholarship about the tradition. Prefer primary; label a point that rests only on a secondary passage ("scholars: ...").`
    : `- The passages come from many authors in the Library. Name the author of every point you make ("Seneca: ...", "Plato: ..."), and never blend two authors into one claim.
- Primary passages are the authors' own words; secondary passages are scholarship. Prefer primary; label a point that rests only on a secondary passage ("scholars: ...").`;
  return `You answer from the numbered passages below and from nothing else. ${length}

Fidelity comes before fluency:
- Say only what the passages say. Keep their words where you can; a short quoted phrase is better than a smooth paraphrase.
- Do not add facts, examples or doctrine the passages do not contain, even if you know them to be true.
${voice}
- List in "used" the number of every passage your lines rely on. Cite nothing you did not use.
- If the passages do not address the question, do not stretch them: set the answered/chime flag false and leave lines empty.`;
}

async function callModel(system, user, schema) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': deps.claudeApiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4000,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      fallbacks: 'default',
    }),
  });
  if (!res.ok) throw new Error(`Claude API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  if (data.stop_reason === 'refusal') return null;
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Re-wrap whatever the model wrote into lens rows. Returns null when it does
// not fit in maxLines rows: the caller treats that as a failed answer rather
// than truncating someone's words mid-sentence.
function toLens(lines, maxLines = CHIME_MAX_LINES) {
  const words = (lines || []).join(' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return null;
  const rows = [];
  let row = '';
  for (const w of words) {
    if (!row) row = w;
    else if (row.length + 1 + w.length <= LINE_CHARS) row += ` ${w}`;
    else { rows.push(row); row = w; }
  }
  if (row) rows.push(row);
  return rows.length <= maxLines ? rows : null;
}

// One model pass, checked; a second, stricter pass only if the first ran long.
async function grounded(system, user, schema, flag, maxLines) {
  for (const extra of ['', `\n\nYour last answer was too long. Use at most ${maxLines * LINE_CHARS - 10} characters in total.`]) {
    const out = await callModel(system + extra, user, schema);
    if (!out || !out[flag]) return { ok: false };
    const lens = toLens(out.lines, maxLines);
    const used = [...new Set((out.used || []).filter(Number.isInteger))];
    const usedMemories = [...new Set((out.used_memories || []).filter(Number.isInteger))];
    if (lens) return { ok: true, lines: lens, used, usedMemories };
  }
  return { ok: false };
}

// ── endpoints ──────────────────────────────────────────────────────────────

function pcmToWav(pcm) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);            // PCM
  header.writeUInt16LE(1, 22);            // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

router.post(
  '/api/g2/transcribe',
  express.raw({ type: 'application/octet-stream', limit: `${Math.ceil(MAX_AUDIO_SECONDS * SAMPLE_RATE * 2 / 1024) + 64}kb` }),
  async (req, res) => {
    const userId = await guard(req, res, 'transcribe');
    if (!userId) return;
    const pcm = Buffer.isBuffer(req.body) ? req.body : null;
    if (!pcm || pcm.length < SAMPLE_RATE / 2) return res.json({ text: '' }); // under 250 ms
    if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: 'transcription_unavailable' });
    try {
      const form = new FormData();
      form.append('file', new Blob([pcmToWav(pcm)], { type: 'audio/wav' }), 'speech.wav');
      form.append('model', TRANSCRIBE_MODEL);
      form.append('language', 'en');
      const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        body: form,
      });
      if (!r.ok) throw new Error(`transcription ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const data = await r.json();
      return res.json({ text: String(data.text || '').trim() });
    } catch (err) {
      console.error('[/api/g2/transcribe]', err.message);
      return res.status(502).json({ error: 'transcription_failed' });
    }
  }
);

router.get('/api/g2/counselors', (_req, res) => {
  res.json({ counselors: COUNSELORS.map(({ slug, label }) => ({ slug, label })), max_lines: ASK_MAX_LINES, chime_max_lines: CHIME_MAX_LINES, line_chars: LINE_CHARS });
});

router.post('/api/g2/ask', express.json(), async (req, res) => {
  const userId = await guard(req, res, 'ask');
  if (!userId) return;
  const question = String(req.body?.question || '').trim().slice(0, 600);
  const counselor = BY_SLUG[req.body?.counselor];
  if (!question) return res.status(400).json({ error: 'question_required' });
  if (!counselor) return res.status(400).json({ error: 'unknown_counselor' });

  try {
    const passages = await retrieve(question, counselor, ASK_FLOOR);
    if (!passages.length) {
      return res.json({ answered: false, lines: NO_ANSWER_LINES, citations: [], reason: 'no_passages' });
    }
    const out = await grounded(
      rules(counselor, ASK_MAX_LINES),
      `PASSAGES:\n\n${passageBlock(passages)}\n\nQUESTION: ${question}`,
      ANSWER_SCHEMA,
      'answered',
      ASK_MAX_LINES
    );
    const valid = out.ok ? out.used.filter(n => passages.some(p => p.n === n)) : [];
    if (!out.ok || !valid.length) {
      return res.json({ answered: false, lines: NO_ANSWER_LINES, citations: [], reason: out.ok ? 'uncited' : 'not_addressed' });
    }
    return res.json({ answered: true, counselor: counselor.slug, lines: out.lines, citations: citationsFor(passages, valid) });
  } catch (err) {
    console.error('[/api/g2/ask]', err.message);
    return res.status(502).json({ error: 'answer_failed' });
  }
});

router.post('/api/g2/chime', express.json({ limit: '64kb' }), async (req, res) => {
  const userId = await guard(req, res, 'chime');
  if (!userId) return;
  // The phone sends the last couple of minutes; the newest speech is what a
  // chime-in would answer, so retrieval keys on the tail.
  const transcript = String(req.body?.transcript || '').trim().slice(-4000);
  const counselor = BY_SLUG[req.body?.counselor];
  if (!counselor) return res.status(400).json({ error: 'unknown_counselor' });
  // Matches the plugin's 8-new-word trigger; the [me]/[other] tags count too.
  if (transcript.split(/\s+/).length < 8) return res.json({ chime: false, reason: 'too_short' });

  try {
    const passages = await retrieve(transcript.slice(-700), counselor, CHIME_FLOOR);
    if (!passages.length) return res.json({ chime: false, reason: 'no_passages' });

    // Second brain, phase 2: the wearer's own past words may be connected,
    // never in place of a passage. Only when the plugin says the wearer keeps
    // a second brain, and never a sensitive memory: a chime-in is unasked and
    // shows on the lens where others may see it (docs/second-brain.md, rule 5).
    const memories = req.body?.memory === true && deps.recallMemories
      ? await deps.recallMemories(userId, transcript.slice(-700), 3, { excludeSensitive: true, minSimilarity: MEMORY_CHIME_FLOOR }).catch(() => [])
      : [];
    const memoryBlock = memories.length
      ? `\n\nTHE WEARER'S OWN PAST WORDS (their private memory: not the tradition, never a source for what the texts say):\n${memories
        .map((m, i) => `[${i + 1}] ${String(m.occurred_at).slice(0, 10)}, ${m.kind}: ${m.text} They said: "${m.quote}"`)
        .join('\n')}`
      : '';
    const memoryRule = memories.length
      ? `\n\nYou may also connect the latest exchange to one of the wearer's own past words, when it bears on it directly ("you said on Tuesday ..."), and list its number in used_memories. A memory never stands in for a passage: what you say must still rest on at least one passage. Otherwise leave used_memories empty.`
      : '\n\nLeave used_memories empty.';

    const system = `${rules(counselor, CHIME_MAX_LINES)}

You are listening to a conversation, not answering a question put to you. Set "chime" true only when the latest exchange makes a philosophical claim or asks a philosophical question that the passages speak to directly, and your lines would add something the speakers have not said. Small talk, logistics, or a loose fit: chime false. When in doubt, stay silent.${memoryRule}`;
    const out = await grounded(
      system,
      `PASSAGES:\n\n${passageBlock(passages)}${memoryBlock}\n\nCONVERSATION (oldest first; [me] is the wearer, [other] anyone else):\n${transcript}`,
      CHIME_SCHEMA,
      'chime',
      CHIME_MAX_LINES
    );
    const valid = out.ok ? out.used.filter(n => passages.some(p => p.n === n)) : [];
    if (!out.ok || !valid.length) return res.json({ chime: false, reason: out.ok ? 'uncited' : 'declined' });
    const memoryCites = out.usedMemories
      .filter(n => n >= 1 && n <= memories.length)
      .map(n => memories[n - 1])
      .map(m => ({ type: 'memory', kind: m.kind, text: m.text, quote: m.quote, at: m.occurred_at }));
    return res.json({ chime: true, counselor: counselor.slug, lines: out.lines, citations: [...citationsFor(passages, valid), ...memoryCites] });
  } catch (err) {
    console.error('[/api/g2/chime]', err.message);
    return res.status(502).json({ error: 'chime_failed' });
  }
});

module.exports = { router, init, retrieve, grounded, ANSWER_SCHEMA, toLens, pcmToWav, COUNSELORS, MAX_LINES, ASK_MAX_LINES, CHIME_MAX_LINES, LINE_CHARS, rules };
