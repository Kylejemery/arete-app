// pd-ingest/test/hierocles-taylor.test.js — Thomas Taylor's Hierocles (1822),
// against the committed transcription in data/raw/<slug>/, the two Perseus TEI
// options it needs (pages, noteNumbers), and the Circles of Concern exhibit,
// whose Hierocles lines must all be Taylor word for word.
//
//   cd academy/corpus-ingestion && node --test pd-ingest/test/

const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { build } = require('../build');
const { getLocal } = require('../fetch');
const { htmlToText } = require('../lib');
const tei = require('../parsers/perseus-tei');
const { SOURCES } = require('../sources');

const SLUG = 'hierocles-ethical-fragments-taylor-1822';
const source = SOURCES.find((s) => s.slug === SLUG);
const files = () => source.localFiles.map((n) => getLocal(SLUG, n));
const REPO = path.resolve(__dirname, '../../../..');

const built = () => {
  const r = build(source, files());
  assert.ok(r.ok, r.reasons && r.reasons.join('; '));
  return r;
};

test('pages: a page break that opens a section belongs to that section, and pb is dropped without the option', () => {
  const xml = `<TEI><text><body>
<div type="textpart" subtype="chapter" n="1">
<div type="textpart" subtype="section" n="1"><p><pb n="10"/>One, running <pb n="11"/>over.</p></div>
<div type="textpart" subtype="section" n="2"><pb n="12"/><p>Two.</p></div>
<div type="textpart" subtype="section" n="3"><p>Three.</p></div>
</div></body></text></TEI>`;
  const withPages = tei.parse(xml, { pages: true });
  assert.deepEqual(withPages.sections.map((s) => [s.cite, s.pages]), [['1.1', ['10', '11']], ['1.2', ['12']], ['1.3', ['12']]]);
  assert.deepEqual(withPages.sections.map((s) => s.text), ['One, running over.', 'Two.', 'Three.']);
  const without = tei.parse(xml);
  assert.deepEqual(without.sections.map((s) => s.text), ['One, running over.', 'Two.', 'Three.']);
  assert.ok(without.sections.every((s) => s.pages.length === 0));
});

test('noteNumbers: a note keeps its printed number; without the option notes are counted as before', () => {
  const xml = `<TEI><text><body>
<div type="textpart" subtype="chapter" n="1"><p>First [word<note n="36">On it.</note>] here.<note n="37">Another.</note></p></div>
</body></text></TEI>`;
  const numbered = tei.parse(xml, { noteNumbers: true });
  assert.deepEqual(numbered.notes.map((n) => n.id), ['note36', 'note37']);
  assert.equal(numbered.sections[0].text, 'First [word] here.');
  assert.deepEqual(tei.parse(xml).notes.map((n) => n.id), ['note1', 'note2']);
  const missing = tei.parse(xml.replace(' n="37"', ''), { noteNumbers: true });
  assert.ok(missing.reasons.some((r) => /no n attribute/.test(r)));
});

test('Taylor\'s Hierocles: seven fragments, pages kept, notes 36 to 53 under their own numbers', () => {
  const r = built();
  const body = r.chunks.filter((c) => c.kind === 'body');
  const notes = r.chunks.filter((c) => c.kind === 'note');
  assert.equal(body.length, 20);
  assert.equal(notes.length, 18);
  assert.ok(body.every((c) => /^Fragment [1-7], pp?\. \d+(–\d+)?$/.test(c.locator)), body.map((c) => c.locator).join(' | '));
  assert.deepEqual([...new Set(body.map((c) => c.locator.match(/^Fragment (\d)/)[1]))], ['1', '2', '3', '4', '5', '6', '7']);
  assert.equal(body[0].locator, 'Fragment 1, pp. 75–77');
  assert.equal(body.at(-1).locator, 'Fragment 7, pp. 113–115');
  assert.equal(body[0].section_label, 'How we ought to conduct ourselves towards the Gods');
  assert.deepEqual(notes.map((c) => c.section_label), Array.from({ length: 18 }, (_, i) => `Note ${36 + i}`));
  assert.equal(notes.find((c) => c.section_label === 'Note 51').annotates_locator, 'Fragment 6, pp. 106–107');
  assert.ok(r.chunks.every((c) => !/[<>\u0002\u0003\u0004]|@@|\[ | \]/.test(c.chunk_text)));
});

test('Taylor\'s Hierocles: the circles passage is whole and word for word', () => {
  const circles = built().chunks.find((c) => c.locator === 'Fragment 6, pp. 106–107');
  assert.match(circles.chunk_text, /^The consideration of the duties pertaining to \[our other\] kindred/);
  assert.ok(circles.chunk_text.includes('For, in short, each of us is, as it were, circumscribed by many circles;'));
  assert.ok(circles.chunk_text.endsWith('But the outermost and greatest circle, and which comprehends all the other circles, is that of the whole human race.'));
});

test('Taylor\'s Hierocles: every word of the TEI body, heads and notes aside, reaches the chunks in order', () => {
  const xml = files()[0].body.toString('utf8');
  const words = (s) => s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/);
  const teiWords = words(htmlToText(
    xml.slice(xml.indexOf('<body'), xml.lastIndexOf('</body>'))
      .replace(/<head\b[\s\S]*?<\/head>/g, ' ').replace(/<note\b[\s\S]*?<\/note>/g, ' '),
  ));
  const body = built().chunks.filter((c) => c.kind === 'body');
  assert.deepEqual(words(body.map((c) => c.chunk_text).join(' ')), teiWords);
});

test('the Circles of Concern exhibit quotes Taylor word for word, in both apps', () => {
  const corpus = built().chunks.filter((c) => c.kind === 'body').map((c) => c.chunk_text).join('\n');
  const mobile = fs.readFileSync(path.join(REPO, 'lib/circles.ts'), 'utf8');
  const web = fs.readFileSync(path.join(REPO, 'web/src/lib/circles.ts'), 'utf8');
  // The two copies differ only in the note on mirroring and the import line.
  const strip = (s) => s.split('\n').filter((l) => !/^\/\/ Mirror|^import /.test(l)).join('\n');
  assert.equal(strip(mobile), strip(web));
  const quotes = [...mobile.matchAll(/“([^”]+)”/g)].map((m) => m[1].replace(/^…|…$/g, ''));
  assert.ok(quotes.length >= 10, `only ${quotes.length} quotations found`);
  for (const q of quotes) assert.ok(corpus.includes(q), `not in Taylor: ${q}`);
  assert.doesNotMatch(mobile, /paraphras|in our words/);
});
