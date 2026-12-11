#!/usr/bin/env node
// academy/course-deepening/deepen.js
//
// Rewrites the briefing and main-session prose of an Academy course from the
// whole corpus, one session at a time, and saves each result as a draft for
// review. It changes nothing that members see: drafts land in
// drafts/<course>/, and only apply.js (run by hand, reviewed in a PR) turns
// them into the course data the site reads.
//
//   node deepen.js --course phil-702                 every session
//   node deepen.js --course phil-702 --session 3     one session (or 3,4,5)
//   node deepen.js --course phil-702 --dry-run       build the prompts, call no model
//
// Options: --max-usd 40 (stop before spending more), --effort high,
// --model claude-fable-5-2, --force (rewrite a session that already has a draft),
// --emit (also print each draft to stdout, gzipped and base64'd in DRAFT lines,
// for a one-off container whose disk is thrown away; read it back with
// node collect.js <saved log>). With --emit the process always exits 0, so a
// restart policy never runs a paid job twice.
//
// Reads CLAUDE_API_KEY (or ANTHROPIC_API_KEY), OPENAI_API_KEY (query
// embeddings), SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the
// environment, or from academy/course-deepening/.env, server/.env or
// academy/corpus-ingestion/.env. Supabase is only read, never written.
//
// Why Fable: Kyle asked for the most capable model for this rewrite (thread
// "Deepen all Academy course material with a stronger model", Dec 10), and
// approved Claude Fable 5.2 for the PHIL 702 sample at about $25 to $30.

const fs = require('fs');
const path = require('path');

for (const envFile of ['.env', '../../server/.env', '../corpus-ingestion/.env']) {
  const p = path.resolve(__dirname, envFile);
  if (fs.existsSync(p)) require('dotenv').config({ path: p, quiet: true });
}

const Anthropic = require('@anthropic-ai/sdk');
const OpenAI = require('openai');
const { createClient } = require('@supabase/supabase-js');
const { loadTs, WEB_SRC } = require('./lib/load-ts');
const { Corpus, view } = require('./lib/corpus');
const { verifySession } = require('./lib/verify');
const { systemPrompt, sessionPrompt, TOOLS } = require('./lib/prompt');
const { COURSES } = require('./lib/courses');

const MAX_TURNS = 40;
const RESEARCH_TURNS = 20; // after this many turns, research tools refuse and the model is told to write
const RESEARCH_DONE = 'Research is finished for this session. Write it now from the passages you have already found and call submit_session with the whole session.';
const MAX_SUBMISSIONS = 4;
const MAX_NUDGES = 2;
const MAX_TOKENS = 128000; // the writing turn plans at length; 64K ran out on session 2
const ASSIGNED_AFTER = 12; // passages read on from an assigned reading's first chunk

// Per million tokens. Cache writes are 1.25x input (5-minute cache).
const PRICES = {
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
};

function parseArgs(argv) {
  const args = { sessions: null, dryRun: false, force: false, maxUsd: 40, effort: 'high', model: 'claude-fable-5-2' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--course') args.course = next();
    else if (a === '--session' || a === '--sessions') args.sessions = next().split(',').map(Number);
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--force') args.force = true;
    else if (a === '--max-usd') args.maxUsd = Number(next());
    else if (a === '--effort') args.effort = next();
    else if (a === '--model') args.model = next();
    else if (a === '--emit') args.emit = true;
    else throw new Error(`Unknown option ${a}`);
  }
  if (!args.course || !COURSES[args.course]) {
    throw new Error(`--course is required: one of ${Object.keys(COURSES).join(', ')}`);
  }
  return args;
}

function requireEnv(names) {
  const missing = names.filter(n => !process.env[n]);
  if (missing.length) throw new Error(`Missing ${missing.join(', ')} (set in the environment or server/.env)`);
}

const EMIT_CHUNK = 1500;

// Prints a draft as DRAFT lines: "DRAFT <course> <session> <i>/<n> <base64 of gzip>".
function emitDraft(course, sessionId, draft) {
  const b64 = require('zlib').gzipSync(Buffer.from(JSON.stringify(draft))).toString('base64');
  const n = Math.ceil(b64.length / EMIT_CHUNK);
  for (let i = 0; i < n; i++) {
    console.log(`DRAFT ${course} ${sessionId} ${i + 1}/${n} ${b64.slice(i * EMIT_CHUNK, (i + 1) * EMIT_CHUNK)}`);
  }
}

class Ledger {
  constructor(maxUsd) { this.maxUsd = maxUsd; this.usd = 0; }
  add(usage, model, fallbackModel) {
    const price = PRICES[model] || PRICES[fallbackModel];
    const u = usage || {};
    const usd = ((u.input_tokens || 0) * price.input
      + (u.output_tokens || 0) * price.output
      + (u.cache_read_input_tokens || 0) * price.cacheRead
      + (u.cache_creation_input_tokens || 0) * price.cacheWrite) / 1e6;
    this.usd += usd;
    return usd;
  }
  over() { return this.usd >= this.maxUsd; }
}

function sumUsage(into, u) {
  for (const k of ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']) {
    into[k] = (into[k] || 0) + (u?.[k] || 0);
  }
  return into;
}

// The assigned reading, with each corpus passage read from its first chunk on.
async function assignedReading(corpus, items, readingLink) {
  const out = [];
  for (const r of items || []) {
    const link = readingLink(r);
    if (link?.kind === 'library' && link.chunk) {
      const passages = await corpus.readPassage({ chunk_id: link.chunk, before: 0, after: ASSIGNED_AFTER }, { cap: ASSIGNED_AFTER });
      out.push({ ...r, passages: Array.isArray(passages) ? passages : null });
    } else {
      out.push({ ...r, passages: null });
    }
  }
  return out;
}

function sourcesOf(submission, seen) {
  const order = [];
  const add = id => { if (!order.includes(id) && seen.has(id)) order.push(id); };
  submission.briefing.forEach(p => (p.cites || []).forEach(add));
  submission.parts.forEach(part => part.paragraphs.forEach(p => (p.cites || []).forEach(add)));
  return order.map(id => {
    const c = seen.get(id);
    return {
      id,
      author: c.author,
      work: c.work,
      locator: c.locator || c.section_label || null,
      translator: c.translator || null,
      text_type: c.text_type,
    };
  });
}

function markdownOf(draft) {
  const n = new Map(draft.sources.map((s, i) => [s.id, i + 1]));
  const para = p => `${p.text}${(p.cites || []).length ? ` [${p.cites.map(id => n.get(id)).filter(Boolean).join(', ')}]` : ''}`;
  const lines = [
    `# Session ${draft.session_id}: ${draft.title}`,
    '',
    `_${draft.status === 'accepted' ? 'Passed every check.' : `Saved with ${draft.problems.length} open problem(s), listed at the end.`} ${draft.stats ? `Briefing ${draft.stats.briefingWords} words, main session ${draft.stats.sessionWords} words, ${draft.stats.distinctCites} passages cited.` : ''}_`,
    '',
    '## Pre-seminar briefing',
    '',
    ...draft.briefing.flatMap(p => [para(p), '']),
    ...draft.parts.flatMap(part => [`## ${part.title}`, '', ...part.paragraphs.flatMap(p => [para(p), ''])]),
    '## Sources',
    '',
    ...draft.sources.map((s, i) => `${i + 1}. ${s.author}, ${s.work}${s.locator ? ` ${s.locator}` : ''}${s.translator ? ` (tr. ${s.translator})` : ''}, ${s.text_type}. Library chunk ${s.id}`),
  ];
  if (draft.problems.length) lines.push('', '## Open problems', '', ...draft.problems.map(p => `- ${p}`));
  return `${lines.join('\n')}\n`;
}

function validInput(name, input) {
  if (!input || typeof input !== 'object') return 'The tool input was not an object.';
  if (name === 'search_corpus' && (typeof input.query !== 'string' || !input.query.trim())) return 'search_corpus needs a non-empty query.';
  if (name === 'read_passage' && (typeof input.chunk_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.chunk_id))) return 'read_passage needs a passage id.';
  return null;
}

async function deepenSession({ client, corpus, args, course, session, outline, system, readingLink, readingFor, ledger, outDir }) {
  corpus.seen.clear();
  const assigned = await assignedReading(corpus, readingFor(session.id), readingLink);
  const user = sessionPrompt({ course, session, outline, assigned });
  if (args.dryRun) {
    fs.mkdirSync(path.join(outDir, 'prompts'), { recursive: true });
    fs.writeFileSync(path.join(outDir, 'prompts', `session-${session.id}.txt`), user);
    return { dry: true, chars: user.length };
  }

  const messages = [{ role: 'user', content: user }];
  const usage = {};
  const modelsUsed = new Set();
  let cost = 0;
  let submissions = 0;
  let nudges = 0;
  let overflows = 0;
  let accepted = null;
  let last = null;
  const problems = [];

  for (let turn = 0; turn < MAX_TURNS && !accepted; turn++) {
    if (ledger.over()) { problems.push(`Stopped: the run reached its $${ledger.maxUsd} limit.`); break; }
    const stream = client.beta.messages.stream({
      model: args.model,
      max_tokens: MAX_TOKENS,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: args.effort },
      cache_control: { type: 'ephemeral' },
      system: [{ type: 'text', text: system }],
      tools: TOOLS,
      tool_choice: { type: 'auto' },
      messages,
    });
    const msg = await stream.finalMessage();
    modelsUsed.add(msg.model);
    sumUsage(usage, msg.usage);
    cost += ledger.add(msg.usage, msg.model, args.model);
    process.stdout.write(`  turn ${turn + 1}: ${msg.stop_reason}, ${msg.usage?.output_tokens ?? 0} out, run $${ledger.usd.toFixed(2)}\n`);

    if (msg.stop_reason === 'refusal') { problems.push(`The model declined (${msg.stop_details?.category ?? 'no category'}).`); break; }
    if (msg.stop_reason === 'max_tokens') {
      if (overflows++ >= 1) { problems.push('The model ran out of output room before finishing.'); break; }
      const lastUser = messages[messages.length - 1];
      const note = { type: 'text', text: 'Your last reply ran out of output room before it called submit_session. Keep your planning short and submit the whole session now.' };
      lastUser.content = Array.isArray(lastUser.content) ? [...lastUser.content, note] : [{ type: 'text', text: lastUser.content }, note];
      continue;
    }
    messages.push({ role: 'assistant', content: msg.content });

    const uses = msg.content.filter(b => b.type === 'tool_use');
    if (!uses.length) {
      if (nudges++ >= MAX_NUDGES) { problems.push('The model stopped without submitting the session.'); break; }
      messages.push({ role: 'user', content: 'Please call submit_session with the whole session now.' });
      continue;
    }

    const results = [];
    for (const tu of uses) {
      const bad = validInput(tu.name, tu.input);
      if (bad) { results.push({ type: 'tool_result', tool_use_id: tu.id, is_error: true, content: bad }); continue; }
      if (turn + 1 >= RESEARCH_TURNS && (tu.name === 'search_corpus' || tu.name === 'read_passage')) {
        results.push({ type: 'tool_result', tool_use_id: tu.id, is_error: true, content: RESEARCH_DONE });
        continue;
      }
      try {
        if (tu.name === 'search_corpus') {
          const hits = await corpus.search(tu.input);
          results.push({ type: 'tool_result', tool_use_id: tu.id, content: JSON.stringify(hits.length ? hits : 'No passages matched; try other words.') });
        } else if (tu.name === 'read_passage') {
          const rows = await corpus.readPassage(tu.input);
          const isErr = !Array.isArray(rows);
          results.push({ type: 'tool_result', tool_use_id: tu.id, is_error: isErr, content: JSON.stringify(rows) });
        } else if (tu.name === 'submit_session') {
          submissions++;
          last = tu.input;
          const { problems: found, stats } = verifySession(tu.input, corpus.seen);
          if (!found.length) {
            accepted = { submission: tu.input, stats };
            results.push({ type: 'tool_result', tool_use_id: tu.id, content: 'Accepted. The session is saved for review.' });
          } else if (submissions >= MAX_SUBMISSIONS) {
            problems.push(...found);
            accepted = { submission: tu.input, stats, unresolved: true };
            results.push({ type: 'tool_result', tool_use_id: tu.id, content: 'Saved for human review with the problems still open.' });
          } else {
            results.push({ type: 'tool_result', tool_use_id: tu.id, is_error: true, content: `Fix these and submit the whole session again:\n- ${found.join('\n- ')}` });
          }
        } else {
          results.push({ type: 'tool_result', tool_use_id: tu.id, is_error: true, content: `Unknown tool ${tu.name}.` });
        }
      } catch (err) {
        results.push({ type: 'tool_result', tool_use_id: tu.id, is_error: true, content: `The tool failed: ${err.message}` });
      }
    }
    if (accepted) break;
    if (!submissions && turn + 1 >= RESEARCH_TURNS - 1) results.push({ type: 'text', text: turn + 1 >= RESEARCH_TURNS ? RESEARCH_DONE : 'One research turn left. Use it to fill any gap, then write and submit the session.' });
    messages.push({ role: 'user', content: results });
  }

  const final = accepted?.submission ?? last;
  if (!final) return { failed: true, problems, cost, usage };
  const stats = accepted?.stats ?? verifySession(final, corpus.seen).stats;
  const draft = {
    course: args.course,
    session_id: session.id,
    title: session.title,
    generated_at: new Date().toISOString(),
    model: args.model,
    models_used: [...modelsUsed],
    effort: args.effort,
    status: accepted && !accepted.unresolved ? 'accepted' : 'unresolved',
    problems,
    stats,
    usage,
    cost_usd: Number(cost.toFixed(4)),
    briefing: final.briefing,
    parts: final.parts,
    sources: sourcesOf(final, corpus.seen),
    // The full text of every cited passage, so a reviewer (and apply.js) can
    // check quotations without the database.
    passages: Object.fromEntries(sourcesOf(final, corpus.seen).map(s => [s.id, view(corpus.seen.get(s.id), { full: true }).text])),
  };
  fs.writeFileSync(path.join(outDir, `session-${session.id}.json`), `${JSON.stringify(draft, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, `session-${session.id}.md`), markdownOf(draft));
  if (args.emit) emitDraft(args.course, session.id, draft);
  return { draft };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const course = COURSES[args.course];
  requireEnv(['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'OPENAI_API_KEY']);
  const apiKey = process.env.CLAUDE_API_KEY || process.env.ANTHROPIC_API_KEY;
  if (!args.dryRun && !apiKey) throw new Error('Missing CLAUDE_API_KEY (or ANTHROPIC_API_KEY)');

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const client = args.dryRun ? null : new Anthropic({ apiKey, timeout: 30 * 60 * 1000, maxRetries: 3 });
  const corpus = new Corpus({ supabase, openai });

  const sessions = loadTs(path.join(WEB_SRC, 'data', course.file))[course.sessionsExport];
  const reading = loadTs(path.join(WEB_SRC, 'data', course.readingFile))[course.readingExport];
  const { readingLink } = loadTs(path.join(WEB_SRC, 'data', 'reading-links.ts'));
  const outline = sessions.map(s => ({ id: s.id, title: s.title }));
  const todo = sessions.filter(s => !args.sessions || args.sessions.includes(s.id));
  const outDir = path.join(__dirname, 'drafts', args.course);
  fs.mkdirSync(outDir, { recursive: true });

  const catalog = await corpus.catalog();
  const system = systemPrompt({ course, catalog });
  if (args.dryRun) fs.writeFileSync(path.join(outDir, 'system-prompt.txt'), system);

  const ledger = new Ledger(args.maxUsd);
  const log = fs.createWriteStream(path.join(outDir, 'run-log.jsonl'), { flags: 'a' });
  console.log(`${course.code}: ${todo.length} session(s), ${args.dryRun ? 'dry run' : `${args.model} at ${args.effort}, stop at $${args.maxUsd}`}`);

  for (const session of todo) {
    if (!args.force && !args.dryRun && fs.existsSync(path.join(outDir, `session-${session.id}.json`))) {
      console.log(`Session ${session.id}: draft exists, skipped (use --force to redo)`);
      continue;
    }
    if (ledger.over()) { console.log(`Stopping: reached $${args.maxUsd}`); break; }
    console.log(`Session ${session.id}: ${session.title}`);
    const res = await deepenSession({
      client, corpus, args, course, session, outline, system, readingLink,
      readingFor: id => reading[id], ledger, outDir,
    });
    if (res.dry) { console.log(`  prompt written (${res.chars} chars)`); continue; }
    if (res.failed) {
      console.log(`  no draft: ${res.problems.join(' ')}`);
      log.write(`${JSON.stringify({ at: new Date().toISOString(), session: session.id, failed: true, problems: res.problems, cost_usd: res.cost, usage: res.usage })}\n`);
      continue;
    }
    const d = res.draft;
    console.log(`  ${d.status}: briefing ${d.stats?.briefingWords} words, session ${d.stats?.sessionWords} words, ${d.sources.length} sources, $${d.cost_usd.toFixed(2)}`);
    log.write(`${JSON.stringify({ at: d.generated_at, session: session.id, status: d.status, problems: d.problems.length, cost_usd: d.cost_usd, usage: d.usage, models_used: d.models_used })}\n`);
  }
  log.end();
  console.log(`Done. Spent about $${ledger.usd.toFixed(2)}. Drafts are in ${path.relative(process.cwd(), outDir) || '.'}`);
}

if (require.main === module) {
  const emit = process.argv.includes('--emit');
  main()
    .then(() => { if (emit) process.exit(0); })
    .catch(err => { console.error(err.message); process.exit(emit ? 0 : 1); });
}

module.exports = { parseArgs, sourcesOf, markdownOf, Ledger, emitDraft };
