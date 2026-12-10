#!/usr/bin/env node
// academy/course-deepening/collect.js
//
// Rebuilds drafts printed by `deepen.js --emit` from a saved log (any text with
// DRAFT lines in it, in any order, duplicates allowed) and writes them to
// drafts/<course>/session-N.json and .md, as a local run would have.
//
//   node collect.js run.log [more.log ...]

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { markdownOf } = require('./deepen');

function collect(text) {
  const parts = new Map();
  for (const m of text.matchAll(/DRAFT (\S+) (\d+) (\d+)\/(\d+) ([A-Za-z0-9+/=]+)/g)) {
    const key = `${m[1]} ${m[2]}`;
    if (!parts.has(key)) parts.set(key, { course: m[1], session: Number(m[2]), n: Number(m[4]), chunks: new Map() });
    parts.get(key).chunks.set(Number(m[3]), m[5]);
  }
  const out = [];
  for (const p of parts.values()) {
    const missing = [];
    for (let i = 1; i <= p.n; i++) if (!p.chunks.has(i)) missing.push(i);
    if (missing.length) { out.push({ ...p, missing }); continue; }
    const b64 = Array.from({ length: p.n }, (_, i) => p.chunks.get(i + 1)).join('');
    out.push({ ...p, draft: JSON.parse(zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8')) });
  }
  return out;
}

if (require.main === module) {
  const text = process.argv.slice(2).map(f => fs.readFileSync(f, 'utf8')).join('\n');
  for (const r of collect(text)) {
    if (r.missing) { console.log(`${r.course} session ${r.session}: missing chunks ${r.missing.join(', ')} of ${r.n}`); continue; }
    const dir = path.join(__dirname, 'drafts', r.course);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `session-${r.session}.json`), `${JSON.stringify(r.draft, null, 2)}\n`);
    fs.writeFileSync(path.join(dir, `session-${r.session}.md`), markdownOf(r.draft));
    console.log(`${r.course} session ${r.session}: ${r.draft.status}, $${r.draft.cost_usd}`);
  }
}

module.exports = { collect };
