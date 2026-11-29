// Second brain: the rules for turning the wearer's words into memories, as
// pure functions so they can be tested without a database or a model.
// I/O lives in server/routes/brain.js. Spec: docs/second-brain.md.

const KINDS = Object.freeze(['insight', 'decision', 'commitment', 'question', 'person', 'fact', 'feeling']);
const MAX_PER_EXTRACTION = 12;
const MAX_TEXT = 400;
const MAX_QUOTE = 300;
const MIN_IMPORTANCE = 2;           // the extractor's 1s are chatter; never stored
const EXTRACT_AT_WORDS = 300;       // run the extractor once this many new words are waiting
const EXTRACT_FINAL_MIN_WORDS = 20; // at session end, anything shorter is not worth a call

// Health, grief, relationships, money: kept, but never pushed (spec, rule 5).
// The model flags these; this is the belt to its braces.
const SENSITIVE = /\b(diagnos\w*|therap\w*|depress\w*|anxi\w*|medic\w*|illness|sick|cancer|surgery|hospital|pregnan\w*|grie\w*|funeral|died|death|dying|divorc\w*|breakup|broke up|affair|marriage|debt|loan|salary|bankrupt\w*|mortgage|lawsuit|addict\w*|drinking|suicid\w*)\b/i;

const norm = s => String(s || '').toLowerCase().replace(/[“”"'‘’]/g, '').replace(/\s+/g, ' ').trim();

function wordCount(text) {
  return String(text || '').split(/\s+/).filter(Boolean).length;
}

/** Is it time to run the extractor on these pending utterances? */
function shouldExtract(pendingUtterances, { final = false } = {}) {
  const words = (pendingUtterances || []).reduce((n, u) => n + wordCount(u.text), 0);
  return final ? words >= EXTRACT_FINAL_MIN_WORDS : words >= EXTRACT_AT_WORDS;
}

/** The utterance a quote was taken from, or null if it is not verbatim. */
function findQuoteSource(quote, utterances) {
  const q = norm(quote);
  if (q.length < 3) return null;
  return (utterances || []).find(u => norm(u.text).includes(q)) || null;
}

function cleanList(xs, max, maxLen) {
  if (!Array.isArray(xs)) return [];
  const out = [];
  for (const x of xs) {
    const v = typeof x === 'string' ? x.trim().slice(0, maxLen) : '';
    if (v && !out.includes(v)) out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Turn the extractor's candidates into writes.
 *
 * candidates: [{ kind, text, quote, importance, sensitive, people, tags,
 *                due_at, updates_memory_id }]
 * utterances: the wearer's own utterances this pass read: [{ text, spoken_at }]
 * existing:   memories the extractor was shown: [{ id }]
 *
 * Returns { inserts, updates }. Rules:
 *   - only known kinds, a non-empty text, and importance of at least 2
 *   - the quote must appear verbatim (ignoring case, quotes and spacing) in
 *     one of the wearer's utterances; the memory is dated to that utterance.
 *     No quote, no memory: nothing is kept that the wearer did not say.
 *   - updates_memory_id must name a memory the extractor was shown;
 *     otherwise it is a new memory
 *   - sensitive if the model says so or the text/quote matches SENSITIVE
 *   - due_at only on commitments, and only if it parses
 *   - at most MAX_PER_EXTRACTION per pass, most important first
 */
function planMemoryWrites(candidates, utterances, existing) {
  const known = new Set((existing || []).map(m => m.id));
  const seen = new Set();
  const plan = [];
  for (const c of Array.isArray(candidates) ? candidates : []) {
    if (!c || !KINDS.includes(c.kind)) continue;
    const text = typeof c.text === 'string' ? c.text.trim().slice(0, MAX_TEXT) : '';
    const quote = typeof c.quote === 'string' ? c.quote.trim().slice(0, MAX_QUOTE) : '';
    if (!text || !quote) continue;
    const importance = Math.max(1, Math.min(5, Math.round(Number(c.importance) || 2)));
    if (importance < MIN_IMPORTANCE) continue;
    const source = findQuoteSource(quote, utterances);
    if (!source) continue;
    const key = norm(text);
    if (seen.has(key)) continue;
    seen.add(key);
    let due_at = null;
    if (c.kind === 'commitment' && c.due_at) {
      const t = Date.parse(c.due_at);
      if (Number.isFinite(t)) due_at = new Date(t).toISOString();
    }
    plan.push({
      updates: typeof c.updates_memory_id === 'string' && known.has(c.updates_memory_id) ? c.updates_memory_id : null,
      row: {
        kind: c.kind,
        text,
        quote,
        occurred_at: source.spoken_at,
        importance,
        sensitive: c.sensitive === true || SENSITIVE.test(`${text} ${quote}`),
        people: cleanList(c.people, 8, 60),
        tags: cleanList(c.tags, 8, 40),
        due_at,
        status: c.kind === 'commitment' ? 'open' : null,
      },
    });
  }
  plan.sort((a, b) => b.row.importance - a.row.importance);
  const kept = plan.slice(0, MAX_PER_EXTRACTION);
  return {
    inserts: kept.filter(p => !p.updates).map(p => p.row),
    updates: kept.filter(p => p.updates).map(p => ({ id: p.updates, ...p.row })),
  };
}

/** The extractor's view of the words: numbered, timed, the wearer's only. */
function utteranceBlock(utterances) {
  return (utterances || [])
    .map(u => `[${new Date(u.spoken_at).toISOString().slice(11, 16)}] ${u.text}`)
    .join('\n');
}

function existingBlock(memories) {
  if (!memories || !memories.length) return '(none)';
  return memories.map(m => `- id ${m.id} (${m.kind}, ${String(m.occurred_at).slice(0, 10)}): ${m.text}`).join('\n');
}

// ── recall (phase 2) ────────────────────────────────────────────────────────

const STOP = new Set(('about after again also because been before being could does doing done from have just know like more much only other said should some something than that their them then there these they thing think this those what when where which while will with would your yours ' +
  'what\'s didn\'t don\'t i\'m i\'ve really maybe still even into over want going')
  .split(' '));

function keywords(text) {
  return [...new Set(String(text || '').toLowerCase().match(/[a-z][a-z']{3,}/g) || [])].filter(w => !STOP.has(w));
}

/**
 * The wearer's recent words that share the most keywords with a question,
 * newest first among equals. Utterances carry no embedding (they live 7
 * days), so this is plain overlap; memories are recalled by embedding.
 */
function rankRecentWords(question, utterances, k = 8) {
  const keys = keywords(question);
  if (!keys.length) return [];
  return (utterances || [])
    .map(u => {
      const text = String(u.text || '').toLowerCase();
      return { u, score: keys.reduce((n, w) => n + (text.includes(w) ? 1 : 0), 0) };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || Date.parse(b.u.spoken_at) - Date.parse(a.u.spoken_at))
    .slice(0, k)
    .map(x => x.u);
}

/** A date the wearer would say, in their own time zone when it is valid. */
function spokenDate(iso, timeZone) {
  const d = new Date(iso);
  const opts = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  try {
    return d.toLocaleString('en-US', { ...opts, timeZone: timeZone || 'UTC' });
  } catch {
    return d.toLocaleString('en-US', { ...opts, timeZone: 'UTC' });
  }
}

/** Numbered recall items for a prompt: memories first, then recent words. */
function recallItems(memories, words) {
  return [
    ...(memories || []).map(m => ({ type: 'memory', id: m.id, kind: m.kind, text: m.text, quote: m.quote, at: m.occurred_at })),
    ...(words || []).map(w => ({ type: 'words', id: w.id, kind: null, text: w.text, quote: w.text, at: w.spoken_at })),
  ].map((it, i) => ({ n: i + 1, ...it }));
}

function recallBlock(items, timeZone) {
  return items.map(it => it.type === 'memory'
    ? `[${it.n}] ${spokenDate(it.at, timeZone)}, ${it.kind}: ${it.text} They said: "${it.quote}"`
    : `[${it.n}] ${spokenDate(it.at, timeZone)}, their words: "${it.text}"`).join('\n');
}

module.exports = {
  keywords,
  rankRecentWords,
  spokenDate,
  recallItems,
  recallBlock,
  KINDS,
  MAX_PER_EXTRACTION,
  EXTRACT_AT_WORDS,
  EXTRACT_FINAL_MIN_WORDS,
  wordCount,
  shouldExtract,
  findQuoteSource,
  planMemoryWrites,
  utteranceBlock,
  existingBlock,
};
