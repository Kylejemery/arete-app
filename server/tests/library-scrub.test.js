// server/tests/library-scrub.test.js
//
// The reading text's cleanup (formatReadable in server/library.js), for the
// marks three Gutenberg sources leave in seminar readings and the Library:
// Miller's De Officiis (#marginal notes#, *section numbers*, [BX] note calls,
// "--"), De Natura Deorum ("Event Date: -50 LA" before every section) and
// Diogenes Laertius VII ("SECTION 121. ." with a stray stop).
//
//   cd server && node --test tests/library-scrub.test.js

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { formatReadable } = require('../library');

test('De Officiis: marginal notes go, section numbers stay as section marks', () => {
  const raw = 'Those actions, therefore, should not be considered at all. #Moral rectitude and secret sin.# Furthermore, in any such consideration we must banish any vain hope. *38* IX. By way of illustrating this truth Plato introduces the story of Gyges. #(2) the example of Regulus.# Marcus Atilius Regulus was taken prisoner. *(55)* "Can you say," answers Diogenes.';
  const out = formatReadable(raw);
  assert.ok(!out.includes('#'), out);
  assert.ok(!out.includes('Moral rectitude and secret sin'), out);
  assert.ok(!out.includes('the example of Regulus'), out);
  assert.ok(out.includes('§38 IX. By way of illustrating'), out);
  assert.ok(out.includes('§55 "Can you say,"'), out);
  assert.ok(!out.includes('*'), out);
});

test('De Officiis: lettered note calls are dropped, a bracketed capital opening a word is not', () => {
  const out = formatReadable('the command of Hannibal\'s father Hamilcar.[BX] He was sent to the senate on parole, if certain noble prisoners of war[BY] were not restored. "[I]t contains a great deal," he said.');
  assert.ok(out.includes('Hamilcar. He was sent'), out);
  assert.ok(out.includes('prisoners of war were not'), out);
  assert.ok(out.includes('"[I]t contains'), out);
});

test('a Gutenberg double hyphen is set as a dash', () => {
  const out = formatReadable('expenses--both for the necessities and for the comforts of life -- so there must be a method.');
  assert.equal(out, 'expenses—both for the necessities and for the comforts of life — so there must be a method.');
});

test('De Natura Deorum: the source metadata line goes, the section opens a paragraph', () => {
  const raw = 'by our hands we endeavor to make, as it were, another nature. Event Date: -50 LA SECTION 2.153. But what shall I say of human reason? Has it not even entered the heavens? Event Date: -50 LA SECTION 2.154. I am now to prove, by way of conclusion, that every thing in this world was made for us.';
  const paras = formatReadable(raw).split('\n\n');
  assert.ok(!paras.join(' ').includes('Event Date'), paras.join(' | '));
  assert.ok(paras.includes('SECTION 2.153.'), paras.join(' | '));
  assert.ok(paras.includes('SECTION 2.154.'), paras.join(' | '));
  // the lone "I" that opens the prose is not taken for a heading and lost
  assert.ok(paras.some(p => p.startsWith('I am now to prove')), paras.join(' | '));
});

test('Diogenes Laertius: "SECTION 121. ." loses its stray second stop', () => {
  const out = formatReadable('SECTION 121. . But Heraclides of Tarsus assert that sins are not equal. Freedom is power of independent action, whereas slavery is privation of the same; SECTION 122. . though indeed there is also a second form of slavery.');
  assert.ok(!/\.\s*\./.test(out), out);
  assert.ok(out.startsWith('SECTION 121.\n\nBut Heraclides'), out);
  assert.ok(out.includes('of the same; SECTION 122. though indeed'), out);
});

test('a one-capital word swallowed by a heading run goes back to the prose', () => {
  const out = formatReadable('CHAPTER II. WHERE THE TRUE ARE WANTING A gentleman will still be courteous.');
  assert.ok(out.includes('A gentleman will still be courteous'), out);
});

test('marks inside OCR noise elsewhere in the corpus are left alone', () => {
  // Arnold's Roman Stoicism and Pearson's fragments carry stray # and * in
  // garbled Greek; only the De Officiis shapes are touched.
  const noise = 'Sen. Z#. 117, 6. rr 81 Cic. 1V. D. ii 2, 5. # and ^*7** T( and p- 3*7* 9- and aXXa [T] /jLereatpa';
  assert.equal(formatReadable(noise), noise);
});
