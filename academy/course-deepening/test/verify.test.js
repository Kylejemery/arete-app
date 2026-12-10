const test = require('node:test');
const assert = require('node:assert');
const { verifySession, quotations, norm } = require('../lib/verify');

const MED_43 = {
  id: '11111111-1111-1111-1111-111111111111', author: 'Marcus Aurelius', work: 'Meditations', locator: '4.3', section_label: '4.3', text_type: 'primary',
  chunk_text: 'Men seek retreats for themselves, houses in the country, sea-shores, and mountains; and thou too art wont to desire such things very much.',
};
const SUMMARY = {
  id: '22222222-2222-2222-2222-222222222222', author: 'Pierre Hadot', work: 'The Inner Citadel', locator: null, text_type: 'paper_summary',
  chunk_text: 'Hadot argues that the Meditations are spiritual exercises written for the self alone, not a treatise for readers.',
};
const seen = new Map([[MED_43.id, MED_43], [SUMMARY.id, SUMMARY]]);
const loose = { briefingWords: [0, 9999], sessionWords: [0, 99999], parts: [1, 9], minDistinctCites: 1 };
const one = (text, cites) => ({ briefing: [{ text: 'Frame.', cites: [] }], parts: [{ title: 'Part', paragraphs: [{ text, cites }] }] });

test('an exact quotation from a cited primary passage passes', () => {
  const s = one('At Meditations 4.3 Marcus writes that "men seek retreats for themselves, houses in the country, sea-shores, and mountains".', [MED_43.id]);
  assert.deepStrictEqual(verifySession(s, seen, loose).problems, []);
});

test('a misquotation is caught', () => {
  const s = one('Marcus writes that "people look for retreats, cottages in the country and the seaside".', [MED_43.id]);
  assert.match(verifySession(s, seen, loose).problems.join(' '), /does not appear word for word/);
});

test('quoting a summary of copyrighted work is refused', () => {
  const s = one('Hadot says "the Meditations are spiritual exercises written for the self alone".', [SUMMARY.id]);
  assert.match(verifySession(s, seen, loose).problems.join(' '), /paraphrase it/);
});

test('a quotation from an uncited passage asks for the citation', () => {
  const s = one('He writes "men seek retreats for themselves, houses in the country".', [SUMMARY.id]);
  assert.match(verifySession(s, seen, loose).problems.join(' '), /does not cite it/);
});

test('citing an id never retrieved is refused', () => {
  const s = one('A claim.', ['33333333-3333-3333-3333-333333333333']);
  assert.match(verifySession(s, seen, loose).problems.join(' '), /not a passage you retrieved/);
});

test('a wrong locator is caught, a right one passes', () => {
  assert.match(verifySession(one('See Meditations 5.1 on this.', [MED_43.id]), seen, loose).problems.join(' '), /no cited Meditations passage has that locator/);
  assert.deepStrictEqual(verifySession(one('See Meditations 4.3 on this.', [MED_43.id]), seen, loose).problems, []);
});

test('dashes and term markup are refused', () => {
  const p = verifySession(one('Retreat — inward {{prosoche|prosoche}}.', [MED_43.id]), seen, loose).problems.join(' ');
  assert.match(p, /dash/);
  assert.match(p, /term\}\} markup/);
});

test('length and grounding targets are enforced', () => {
  const p = verifySession(one('Short.', []), seen).problems.join(' ');
  assert.match(p, /briefing runs/);
  assert.match(p, /main session runs/);
  assert.match(p, /distinct passages/);
  assert.match(p, /cites no passage/);
});

test('quotations and norm handle curly quotes and brackets', () => {
  assert.deepStrictEqual(quotations('He said “one two” and "three"'), ['one two', 'three']);
  assert.strictEqual(norm('From my grandfather Verus [I learned] good morals'), 'from my grandfather verus good morals');
});
