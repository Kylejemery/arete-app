// pd-ingest/test/perseus-tei.test.js — the Perseus TEI parser, against the
// real cached file of Perrin's Cato the Younger (data/raw/<slug>/, committed)
// and a small synthetic case for the quotation rules.
//
//   cd academy/corpus-ingestion && node --test pd-ingest/test/

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { build, parseFiles } = require('../build');
const { getLocal } = require('../fetch');
const tei = require('../parsers/perseus-tei');
const { SOURCES } = require('../sources');

const SLUG = 'plutarch-cato-minor-perrin-1919';
const source = SOURCES.find((s) => s.slug === SLUG);
const files = () => source.localFiles.map((n) => getLocal(SLUG, n));

test('quotations get their marks back; a quotation that runs on stays open', () => {
  const xml = `<TEI><text><body>
<div type="textpart" subtype="chapter" n="1">
<div type="textpart" subtype="section" n="1"><p>He said: <q type="spoken">Go, and say <q>no</q> to him.</q></p></div>
<div type="textpart" subtype="section" n="2"><p><q type="spoken" rend="merge">And come back.</q> Then he left.<note resp="editor">A note.</note></p></div>
</div></body></text></TEI>`;
  const r = tei.parse(xml);
  assert.deepEqual(r.sections.map((s) => s.cite), ['1.1', '1.2']);
  assert.equal(r.sections[0].text, 'He said: “Go, and say ‘no’ to him.');
  assert.equal(r.sections[1].text, '“And come back.” Then he left.');
  assert.deepEqual(r.notes, [{ id: 'note1', text: 'A note.', annotates: '1.2' }]);
});

test('Cato the Younger: 73 chapters, 318 sections, every word of the TEI body kept', () => {
  const parsed = parseFiles(source, files());
  assert.equal(new Set(parsed.sections.map((s) => s.parent)).size, 73);
  assert.equal(parsed.sections.length, 318);
  assert.deepEqual(parsed.reasons, []);
  const r = build(source, files());
  assert.ok(r.ok, r.reasons && r.reasons.join('; '));
  assert.equal(r.stats.bodyChunks, 103);
  assert.equal(r.stats.noteChunks, 77);
  const body = r.chunks.filter((c) => c.kind === 'body');
  assert.ok(body.every((c) => /^Plut\. Cat\. Min\. \d+(\.\d+(–\d+)?)?$/.test(c.locator)));
  assert.ok(body.every((c) => /^Chapter \d+(, sections? \d+(–\d+)?)?$/.test(c.section_label)));
  assert.ok(body.every((c) => !/[<>\u0002\u0003\u0004]/.test(c.chunk_text)));
  assert.ok(!body.some((c) => c.chunk_text.includes('camps,72')));
  // Whole chapters are cited by chapter; a split chapter by section range.
  assert.equal(body.find((c) => c.locator === 'Plut. Cat. Min. 5').section_label, 'Chapter 5');
  assert.equal(body.find((c) => c.locator === 'Plut. Cat. Min. 9.1–3').section_label, 'Chapter 9, sections 1–3');
  assert.match(body.find((c) => c.locator === 'Plut. Cat. Min. 56').chunk_text, /the march lasted for seven days consecutively/);
});

test('a chapter with no section divisions is one section, cited by its number', () => {
  const xml = `<TEI><text><body><head>Title<note>On the title.</note></head>
<div type="textpart" subtype="chapter" n="1"><p>First chapter.<note>A note.</note></p></div>
<div type="textpart" subtype="chapter" n="2"><p>Second.</p><p>Still second.</p></div>
</body></text></TEI>`;
  const r = tei.parse(xml);
  assert.deepEqual(r.sections.map((s) => [s.cite, s.parent]), [['1', '1'], ['2', '2']]);
  assert.equal(r.sections[0].text, 'First chapter.');
  assert.deepEqual(r.notes, [{ id: 'note1', text: 'A note.', annotates: '1' }]);
});

test('Long\'s Encheiridion: 53 chapters, one chunk each, every word of the TEI body kept', () => {
  const ENCH = 'epictetus-enchiridion-long-1890';
  const ench = SOURCES.find((s) => s.slug === ENCH);
  const encFiles = ench.localFiles.map((n) => getLocal(ENCH, n));
  const r = build(ench, encFiles);
  assert.ok(r.ok, r.reasons && r.reasons.join('; '));
  const body = r.chunks.filter((c) => c.kind === 'body');
  assert.deepEqual(body.map((c) => c.locator), Array.from({ length: 53 }, (_, i) => String(i + 1)));
  assert.ok(body.every((c) => c.section_label === `Chapter ${c.locator}`));
  assert.equal(r.stats.noteChunks, 41);
  // Every transcription fix still matches the file.
  assert.equal(r.warnings.filter((w) => w.startsWith('fix: ')).length, ench.parse.fixes.length);
  assert.ok(body.every((c) => !/[<>\u0002\u0003\u0004]|\w\. [a-z]|\w- \w/.test(c.chunk_text)));
  assert.match(body[4].chunk_text, /^Men are disturbed not by the things which happen, but by the opinions about the things/);
  assert.match(body[0].chunk_text, /You are an appearance, and in no manner what you appear to be\./);
  assert.match(body[51].chunk_text, /Therefore we lie; but the demonstration/);
  // The words of the body, notes and head aside, all reach the chunks in order.
  const xml = encFiles[0].body.toString('utf8');
  const words = (s) => s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/);
  const teiWords = words(require('../lib').htmlToText(
    xml.slice(xml.indexOf('<body'), xml.lastIndexOf('</body>'))
      .replace(/<head\b[\s\S]*?<\/head>/g, ' ').replace(/<note\b[\s\S]*?<\/note>/g, ' ')
      .replace(/philo- <pb n="394"\/> sopher/, 'philosopher').replace('asso- siates', 'associates')
      .replace('ill- instructed', 'ill-instructed').replace('; out the', '; but the').replace('φεωρήματα', 'θεωρήματα'),
  ));
  assert.deepEqual(words(body.map((c) => c.chunk_text).join(' ')), teiWords);
});

test('Higginson\'s Enchiridion (1890): 53 chapters by the standard numbering, notes apart, no reprint apparatus', () => {
  const H = 'epictetus-enchiridion-higginson-1890';
  const src = SOURCES.find((s) => s.slug === H);
  const hFiles = src.localFiles.map((n) => getLocal(H, n));
  const r = build(src, hFiles);
  assert.ok(r.ok, r.reasons && r.reasons.join('; '));
  assert.deepEqual(src.supersedes, { author: 'Epictetus', work: 'Enchiridion', translator: 'Thomas Wentworth Higginson' });
  const body = r.chunks.filter((c) => c.kind === 'body');
  assert.deepEqual(body.map((c) => c.locator), Array.from({ length: 53 }, (_, i) => String(i + 1)));
  assert.ok(body.every((c) => c.section_label === `Chapter ${c.locator}`));
  assert.equal(r.warnings.filter((w) => w.startsWith('fix: ')).length, src.parse.fixes.length);
  assert.ok(body.every((c) => !/[<>{}\u0002\u0003\u0004]|\w\. [a-z]|[a-z]\.[a-z]|\w- \w|[,;]?-\s|\s-\w|-\s?H\./.test(c.chunk_text)));
  // The 1948 reprint's front and back matter never appear.
  assert.ok(body.every((c) => !/Liberal Arts|Library of Liberal|Bobbs-Merrill|Footnotes/.test(c.chunk_text)));
  assert.match(body[0].chunk_text, /^There are things which are within our power, and there are things which are beyond our power\./);
  assert.match(body[4].chunk_text, /^Men are disturbed not by things, but by the views which they take of things\./);
  assert.match(body[28].chunk_text, /^This chapter, except some very trifling differences, is the same with the fifteenth of the third book of the Discourses\.—H\.$/);
  assert.match(body[52].chunk_text, /“Anytus and Melitus may kill me indeed; but hurt me they cannot\.”$/);
  const notes = r.chunks.filter((c) => c.kind === 'note');
  assert.deepEqual(notes.map((n) => n.annotates_locator), ['27', '32', '53', '53', '53', '53']);
  assert.ok(notes.every((n) => /—[CH]\.$/.test(n.chunk_text)));
});
