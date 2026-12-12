#!/usr/bin/env node
// academy/course-deepening/handwritten.js
//
// Builds a draft from a session written by hand (in a Claude thread) instead
// of by deepen.js, so no model API is called. The source file lists each cited
// passage (key -> rag_corpus row id and metadata, plus the excerpt that holds
// any quotation) and the session's paragraphs with their cites by key.
//
//   node handwritten.js <source.js>            check, print problems and stats
//   node handwritten.js <source.js> --sql      print the SQL that checks every
//                                              quotation against rag_corpus
//   node handwritten.js <source.js> --write    write drafts/<course>/session-N.json/.md
//
// The SQL check is the authoritative one: it compares each quotation with the
// stored passage. The local check repeats verify.js against the excerpts.

const fs = require('fs');
const path = require('path');
const { verifySession, quotations, norm, QUOTE_MIN_WORDS } = require('./lib/verify');

const words = s => (s.trim().match(/\S+/g) || []).length;

function load(file) {
  const src = require(path.resolve(file));
  const ids = k => {
    if (!src.refs[k]) throw new Error(`Unknown ref key ${k}`);
    return src.refs[k].id;
  };
  const para = ([text, keys = []]) => ({ text, cites: keys.map(ids), keys });
  // A session may give its briefing as fields (PHIL 705's problem, why it
  // matters, what to watch for, your task), each a list of paragraphs.
  const fields = src.briefingFields ? Object.entries(src.briefingFields).flatMap(([f, ps]) => ps.map(() => f)) : null;
  const briefing = src.briefingFields ? Object.values(src.briefingFields).flat() : src.briefing;
  const submission = {
    fields,
    briefing: briefing.map(para),
    parts: src.parts.map(p => ({ title: p.title, paragraphs: p.paragraphs.map(para) })),
  };
  const seen = new Map(Object.entries(src.refs).map(([k, r]) => [r.id, { ...r, key: k, chunk_text: src.excerpts?.[k] ?? '' }]));
  return { src, submission, seen };
}

function sqlCheck({ submission, seen }) {
  const rows = [];
  const all = [...submission.briefing, ...submission.parts.flatMap(p => p.paragraphs)];
  for (const p of all) {
    for (const q of quotations(p.text)) {
      if (words(q) < QUOTE_MIN_WORDS) continue;
      rows.push({ q: norm(q), ids: p.cites });
    }
  }
  const esc = s => s.replace(/'/g, "''");
  const normSql = col => `trim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(lower(${col}), '[‘’ʼ]', '''', 'g'), '\\[[^]]*\\]', ' ', 'g'), '[^[:alnum:]''[:space:]]', ' ', 'g'), '\\s+', ' ', 'g'))`;
  const cited = [...new Set(all.flatMap(p => p.cites))];
  const quoteValues = rows.map((r, i) => `(${i + 1}, '${esc(r.q)}', array[${r.ids.map(id => `'${id}'`).join(',')}]::text[])`).join(',\n  ');
  return `with q(n, qn, ids) as (values\n  ${quoteValues || "(0, '', array[]::text[])"}\n),
c as (select id::text id, text_type, deprecated, ${normSql('chunk_text')} t from rag_corpus where id::text = any(array[${cited.map(id => `'${id}'`).join(',')}]))
,
r as (select 'quote' kind, q.n, left(q.qn, 60) what,
  coalesce(bool_or(strpos(c.t, q.qn) > 0 and c.text_type in ('primary','scholarship')), false) ok,
  string_agg(case when strpos(c.t, q.qn) > 0 then c.text_type end, ',') found_in
from q left join c on c.id = any(q.ids) where q.n > 0 group by q.n, q.qn
union all
select 'cite', null, u.id, c.id is not null and not coalesce(c.deprecated, false) and c.text_type not in ('synthesis','concordance','modern_primary','modern_summary','counterposition_summary'), c.text_type
from unnest(array[${cited.map(id => `'${id}'`).join(',')}]::text[]) u(id) left join c on c.id = u.id
),
x as (select count(*) filter (where kind='quote') quotes, count(*) filter (where kind='cite') cites, count(*) filter (where not ok) failed from r)
select x.quotes, x.cites, x.failed, r.kind, r.n, r.what, r.found_in from x left join r on not r.ok;`;
}

function markdown(draft, keysById) {
  const n = new Map(draft.sources.map((s, i) => [s.id, i + 1]));
  const refs = cites => (cites.length ? ` [${cites.map(id => n.get(id)).join(', ')}]` : '');
  const out = [`# Session ${draft.session_id}: ${draft.title}`, '',
    `_Passed every check. Briefing ${draft.stats.briefingWords} words, main session ${draft.stats.sessionWords} words, ${draft.stats.distinctCites} passages cited. Written in a thread from the corpus; every quotation checked against rag_corpus by SQL._`, '',
    '## Pre-seminar briefing', ''];
  for (const p of draft.briefing) out.push(p.text + refs(p.cites), '');
  for (const part of draft.parts) {
    out.push(`## ${part.title}`, '');
    for (const p of part.paragraphs) out.push(p.text + refs(p.cites), '');
  }
  out.push('## Sources', '');
  draft.sources.forEach((s, i) => out.push(`${i + 1}. ${s.author}, ${s.work}${s.locator ? ` ${s.locator}` : ''}${s.translator ? ` (tr. ${s.translator})` : ''} [${s.id}]`));
  return out.join('\n') + '\n';
}

function main() {
  const [file, flag] = process.argv.slice(2);
  const loaded = load(file);
  const { src, submission, seen } = loaded;
  if (flag === '--sql') { console.log(sqlCheck(loaded)); return; }
  const strip = s => ({ briefing: s.briefing.map(({ text, cites }) => ({ text, cites })), parts: s.parts.map(p => ({ title: p.title, paragraphs: p.paragraphs.map(({ text, cites }) => ({ text, cites })) })) });
  const { problems, stats } = verifySession(strip(submission), seen);
  console.log(JSON.stringify(stats));
  problems.forEach(p => console.log(`- ${p}`));
  if (flag !== '--write') return;
  if (problems.length) { console.log('Not written: fix the problems first.'); process.exitCode = 1; return; }
  if (!src.sqlChecked) { console.log('Not written: run the --sql check and set sqlChecked in the source.'); process.exitCode = 1; return; }
  const used = new Set([...submission.briefing, ...submission.parts.flatMap(p => p.paragraphs)].flatMap(p => p.cites));
  const order = [];
  for (const p of [...submission.briefing, ...submission.parts.flatMap(x => x.paragraphs)]) for (const id of p.cites) if (!order.includes(id)) order.push(id);
  const sources = order.filter(id => used.has(id)).map(id => { const r = seen.get(id); return { id, author: r.author, work: r.work, locator: r.locator ?? null, translator: r.translator ?? null, text_type: r.text_type }; });
  const s = strip(submission);
  const draft = {
    course: src.course, session_id: src.session, title: src.title,
    generated_at: new Date().toISOString(),
    model: 'claude', models_used: ['claude'], effort: null,
    method: 'Written in a Claude thread from rag_corpus searches, no API run. Every quotation was checked against the stored passage by SQL.',
    sql_checked_at: src.sqlChecked,
    status: 'accepted', problems: [], stats, usage: {}, cost_usd: 0,
    briefing: s.briefing, ...(submission.fields ? { briefing_fields: submission.fields } : {}), parts: s.parts, sources,
    passages: Object.fromEntries(sources.map(x => [x.id, seen.get(x.id).chunk_text])),
  };
  const dir = path.join(__dirname, 'drafts', src.course);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `session-${src.session}.json`), `${JSON.stringify(draft, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, `session-${src.session}.md`), markdown(draft));
  console.log(`Wrote drafts/${src.course}/session-${src.session}.json and .md`);
}

main();
