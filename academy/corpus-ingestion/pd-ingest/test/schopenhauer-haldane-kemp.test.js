// pd-ingest/test/schopenhauer-haldane-kemp.test.js — Haldane and Kemp's
// Schopenhauer, The World as Will and Idea (1909), read from Project
// Gutenberg's TEI files in data/raw/<slug>/ by parsers/pg-tei.js.
//
//   cd academy/corpus-ingestion && node --test pd-ingest/test/*.test.js

const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { build, parseFiles } = require('../build');
const { chunkSections } = require('../chunk');
const { getLocal } = require('../fetch');
const { htmlToText } = require('../lib');
const pg = require('../parsers/pg-tei');
const { SOURCES } = require('../sources');

const SLUG = 'schopenhauer-world-as-will-haldane-kemp-1909';
const source = SOURCES.find((s) => s.slug === SLUG);
const files = () => source.localFiles.map((n) => getLocal(SLUG, n));
const RAW = path.resolve(__dirname, '../../../../data/raw', SLUG);

// Words with a letter or digit in them, so " / " between verse lines and the
// brackets this parser adds are not counted.
const words = (t) => String(t).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

let cache = null;
const parsed = () => (cache = cache || parseFiles(source, files()));

const tei = (body, title = 'The World As Will And Idea (Vol. 1 of 3)') => `<TEI.2><teiHeader><title>${title}</title></teiHeader><text><front><p>Front matter</p></front><body>${body}</body></text></TEI.2>`;
const heads = (h) => {
  if (h === 'Skip me.') return { skip: true };
  if (h === 'Book.') return { unit: '1', key: 's', sectionMarker: /^§\s*(\d+)\./, label: 'Book' };
  if (h === 'Chapter.') return { unit: '3.1', key: 'ch1', label: 'Chapter' };
  if (h === 'A note.') return { subhead: true };
  if (h === 'The end.') return { stop: true };
  return { unknown: true };
};

test('pg-tei: units, numbered sections, epigraph, notes as their own sections, pages', () => {
  const r = pg.parse(tei(`
<pb n='001'/><div><head>Skip me.</head><p>Translators' words.</p></div>
<div><head>Book.</head>
<quote rend='display'><lg><l>An epigraph,</l><l>in two lines.</l></lg></quote>
<p>§ 1. First<note place='foot'>The author's note, <q>quoted</q>.</note> section, <q>with a quote</q>.</p>
<pb n='002'/><p>A second paragraph.</p>
<p>§ 2. Second section.</p>
</div>
<div><head>Chapter.<note place='foot'>This chapter is connected with § 2.</note></head>
<p>Chapter text running <pb n='003'/>over a page.</p>
<head>A note.</head>
<p rend='text-align: center'><figure url='x.png'><head>Figure 1</head><figDesc>Two circles</figDesc></figure></p>
<table><row><cell>Of Time.</cell><cell>Of Space.</cell></row><row><cell>(1) One.</cell><cell>(1) Two.</cell></row></table>
</div>
<div><head>The end.</head><p>Index.</p></div>`), { headAction: heads });
  assert.deepEqual(r.reasons, []);
  assert.deepEqual(r.sections.map((s) => [s.cite, s.parent, s.text]), [
    ['1.1.1', 'v1|s1', 'An epigraph, / in two lines.'],
    ['1.1.2', 'v1|s1', '§ 1. First section, “with a quote”.'],
    ['1.1.3', 'v1|s1', '[Note: The author\'s note, “quoted”.]'],
    ['1.1.4', 'v1|s1', 'A second paragraph.'],
    ['1.2.1', 'v1|s2', '§ 2. Second section.'],
    ['3.1.1', 'v1|ch1', '[This chapter is connected with § 2.]'],
    ['3.1.2', 'v1|ch1', 'Chapter text running over a page.'],
    ['3.1.3', 'v1|ch1', 'A note.'],
    ['3.1.4', 'v1|ch1', '[Figure 1: Two circles]'],
    ['3.1.5', 'v1|ch1', 'Of Time. | Of Space.'],
    ['3.1.6', 'v1|ch1', '(1) One. | (1) Two.'],
  ]);
  assert.equal(r.sections[1].label, 'Book, § 1');
  assert.deepEqual(r.sections.find((s) => s.cite === '1.1.4').pages, ['2']);
  assert.deepEqual(r.sections.find((s) => s.cite === '3.1.2').pages, ['2', '3']);
  assert.ok(r.warnings.some((w) => /2 words outside/.test(w)), r.warnings.join('; '));
});

test('pg-tei: an unknown heading, a fix that no longer matches, and a sub-heading before the first section refuse', () => {
  const unknown = pg.parse(tei('<div><head>Mystery.</head><p>Text.</p></div>'), { headAction: heads });
  assert.ok(unknown.reasons.some((r) => /not recognised: "Mystery\."/.test(r)));
  const fix = pg.parse(tei('<div><head>Chapter.</head><p>Text.</p></div>'), { headAction: heads, fixes: { 1: [[/absent/, 'x', 'gone']] } });
  assert.ok(fix.reasons.some((r) => /fix no longer matches: gone/.test(r)));
  // Fixes keyed by volume apply only to that volume.
  const other = pg.parse(tei('<div><head>Chapter.</head><p>Text.</p></div>', 'The World As Will And Idea (Vol. 2 of 3)'), { headAction: heads, fixes: { 1: [[/absent/, 'x', 'gone']] } });
  assert.deepEqual(other.reasons, []);
  assert.equal(other.sections[0].parent, 'v2|ch1');
  const early = pg.parse(tei('<div><head>Book.</head><head>A note.</head><p>§ 1. Text.</p></div>'), { headAction: heads });
  assert.ok(early.reasons.some((r) => /before the first numbered section/.test(r)));
});

test('pg-tei: a long paragraph is cut at sentence ends, and the chunker joins its parts with a space', () => {
  const sentence = (i) => `Sentence ${i} has exactly ten words in it, cf. Kant.`;
  const para = Array.from({ length: 90 }, (_, i) => sentence(i + 1)).join(' ');
  const r = pg.parse(tei(`<div><head>Chapter.</head><p>${para}</p></div>`), { headAction: heads });
  assert.ok(r.sections.length >= 2);
  assert.equal(r.sections[0].cont, false);
  assert.ok(r.sections.slice(1).every((s) => s.cont));
  // Every cut falls after a full sentence, never after "cf.".
  for (const s of r.sections) assert.match(s.text, /^Sentence \d+ .*Kant\.$/);
  assert.ok(r.sections.every((s) => words(s.text).length <= 600));
  const { chunks } = chunkSections(r.sections, { targetWords: 2000, maxWords: 3000 });
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].chunk_text, para);
});

test('pg-tei: sentence starts skip abbreviations and initials', () => {
  const t = 'See Diog. Laert. vii. 89. Then J. Kemp wrote, e.g. this. Next one.';
  const starts = pg.sentenceStarts(t).map((i) => t.slice(i, i + 4));
  assert.deepEqual(starts, ['Then', 'Next']);
});

test('Haldane and Kemp: the parts kept, in order, and the translators\' matter left out', () => {
  const p = parsed();
  assert.deepEqual(p.reasons, []);
  const keys = [...new Set(p.sections.map((s) => s.parent))];
  const sections = keys.filter((k) => /\|s\d+$/.test(k)).map((k) => Number(k.split('|s')[1]));
  assert.deepEqual(sections, Array.from({ length: 71 }, (_, i) => i + 1), '§ 1 to 71, each once, in order');
  const chapters = keys.filter((k) => /\|ch\d+$/.test(k)).map((k) => Number(k.split('|ch')[1]));
  assert.deepEqual(chapters, Array.from({ length: 50 }, (_, i) => i + 1), 'Supplements chapters 1 to 50');
  assert.deepEqual(keys.filter((k) => !/\|(s|ch)\d+$/.test(k)), ['v1|pref1', 'v1|pref2', 'v2|kant', 'v3|pref3']);
  assert.ok(keys.slice(0, 73).every((k) => k.startsWith('v1|')));

  const text = (cite) => p.sections.find((s) => s.cite === cite).text;
  assert.match(text('1.1.2'), /^§ 1\. “The world is my idea:”/);
  assert.match(text('1.25.1'), /^§ 25\. We know that multiplicity/, 'the § 25 heading the corrigenda restore');
  assert.deepEqual(p.sections.find((s) => s.cite === '1.25.1').pages, ['166', '167']);
  assert.match(text('2.1'), /Voltaire/);
  assert.match(p.sections.filter((s) => s.parent === 'v3|pref3').map((s) => s.text).join(' '), /^What is true and genuine[\s\S]*September 1859\.$/);

  const all = p.sections.map((s) => s.text).join('\n');
  assert.ok(!/The style of “Die Welt als Wille/.test(all), 'translators\' preface left out');
  assert.ok(!/R\. B\. H\./.test(all));
  assert.ok(!/for “pancorum” read/.test(all) && !/Page {1,2}xiv\. line 9/.test(all), 'corrigenda list left out');
  const vol1 = p.sections.filter((x) => x.parent.startsWith('v1|')).map((x) => x.text).join('\n');
  assert.ok(!/pancorum|Kleanthes|Ahrimines|casual connection/.test(vol1), 'vol. 1 corrigenda applied');
  assert.ok(/Callisthenes/.test(all) && /Great wits are sure to madness near allied/.test(all));
  assert.ok(!/[\u0002-\u0004<>]/.test(all), 'no markup or sentinel left in the text');
});

test('Haldane and Kemp: every word of the kept divisions reaches the sections', () => {
  const p = parsed();
  for (const name of source.localFiles) {
    const xml = fs.readFileSync(path.join(RAW, name), 'utf8');
    const r = pg.parse(xml, source.parse);
    const body = xml.slice(xml.indexOf('<body'), xml.lastIndexOf('</body>'))
      .replace(/<head\b[\s\S]*?<\/head>/g, ' ')
      .replace(/<figure\b[\s\S]*?<\/figure>/g, ' ')
      .replace(/<\/?(foreign|hi|emph|q|ref|anchor|index|milestone|lb)\b[^>]*>/g, '')
      .replace(/<pb\b[^>]*>/g, '');
    const total = words(htmlToText(body)).length;
    const kept = r.sections.reduce((n, s) => n + words(s.text.replace(/^\[Note: /, '').replace(/\[Figure[^\]]*\]/g, '')).length, 0);
    const skipped = Number((r.warnings.find((w) => /outside the cited/.test(w)) || '0 words').match(/(\d+) words/)[1]);
    const subheads = r.sections.filter((s) => /^(Notes to the Annexed Table|\(\d\) To No\.|Note On What Has Been Said About Bichat)/.test(s.text));
    const headWords = subheads.reduce((n, s) => n + words(s.text).length, 0);
    // Skipped text is counted with the verse separators of the corrigenda
    // list, so allow a small margin; any lost paragraph would be far larger.
    const missing = total - (kept - headWords) - skipped;
    assert.ok(Math.abs(missing) < 0.004 * total, `${name}: ${missing} words unaccounted for of ${total}`);
  }
  assert.ok(p.sections.length > 2000);
});

test('Haldane and Kemp: builds 1,581 chunks within the size limits, none crossing a §, chapter or preface', () => {
  const r = build(source, files());
  assert.ok(r.ok, r.reasons && r.reasons.join('; '));
  assert.equal(r.stats.bodyChunks, 1581);
  assert.equal(r.stats.noteChunks, 0);
  const body = r.chunks.filter((c) => c.kind === 'body');
  assert.ok(body.every((c) => c.word_count >= 60 && c.word_count <= 700), 'all chunks 60 to 700 words');
  assert.ok(r.warnings.every((w) => !/over 700/.test(w)));
  assert.equal(body[0].locator, 'Preface to the First Edition (vol. 1, p. vii)');
  const s1 = body.find((c) => /^§ 1 \(vol\. 1/.test(c.locator));
  assert.equal(s1.section_label, 'First Book: The World as Idea, § 1');
  assert.ok(body.some((c) => c.locator.startsWith('Supplements, ch. 41 (vol. 3, pp.')));
  assert.ok(body.some((c) => c.locator.startsWith('Criticism of the Kantian Philosophy (vol. 2, pp.')));
  assert.equal(body[body.length - 1].locator, 'Preface to the Third Edition (printed in vol. 3, p. 508, among the corrigenda)');
  assert.ok(body.every((c) => c.parallel_locator === null));
  assert.equal(r.licenseEvidence, source.licenseEvidence);
});
