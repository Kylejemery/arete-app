// Passage to keep: the prompt and parsing for one Cabinet question on a kept
// passage (server/lib/passage-question.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  PASSAGE_QUESTION_MAX_WORDS,
  PASSAGE_MAX_CHARS,
  buildPassageQuestionSystem,
  passageUserMessage,
  parsePassageQuestion,
} = require('../lib/passage-question');

const marcus = { id: 'marcus', name: 'Marcus Aurelius' };
const seneca = { id: 'seneca', name: 'Seneca' };
const voices = [marcus, seneca];

test('system prompt names the members, the reader and the reply format', () => {
  const s = buildPassageQuestionSystem({ name: 'Kyle', voices, goals: 'Read 30 books' });
  assert.match(s, /Marcus Aurelius; Seneca/);
  assert.match(s, /Kyle has just kept a passage/);
  assert.match(s, /Read 30 books/);
  assert.match(s, /Member: </);
  assert.match(s, /Question: </);
  assert.match(s, new RegExp(`At most ${PASSAGE_QUESTION_MAX_WORDS} words`));
});

test('system prompt without a name or goals', () => {
  const s = buildPassageQuestionSystem({ name: null, voices, goals: null });
  assert.match(s, /the reader has just kept/);
  assert.doesNotMatch(s, /their goals/);
});

test('user message carries book, author, page and the passage', () => {
  const m = passageUserMessage({ book_title: 'Meditations', book_author: 'Marcus Aurelius', page: 12, body: '  You have power over your mind.  ' });
  assert.equal(m, 'From Meditations by Marcus Aurelius, page 12:\n\n"You have power over your mind."');
  const bare = passageUserMessage({ book_title: 'Letters', book_author: null, page: null, body: 'x' });
  assert.equal(bare, 'From Letters:\n\n"x"');
});

test('user message holds the passage to the character limit', () => {
  const m = passageUserMessage({ book_title: 'B', body: 'a'.repeat(PASSAGE_MAX_CHARS + 500) });
  assert.equal(m.length, 'From B:\n\n""'.length + PASSAGE_MAX_CHARS);
});

test('parses member and question', () => {
  const r = parsePassageQuestion('Member: Seneca\nQuestion: Where are you spending time you will not get back?', voices, marcus);
  assert.equal(r.asker, seneca);
  assert.equal(r.question, 'Where are you spending time you will not get back?');
});

test('matches a partial member name and falls back to the chair', () => {
  assert.equal(parsePassageQuestion('Member: Marcus\nQuestion: What is in your power today?', voices, seneca).asker, marcus);
  assert.equal(parsePassageQuestion('Member: Plato\nQuestion: What is just?', voices, seneca).asker, seneca);
  assert.equal(parsePassageQuestion('Question: What is just?', voices, seneca).asker, seneca);
});

test('cleans quotes and dashes and adds a question mark', () => {
  const r = parsePassageQuestion('Member: Seneca\nQuestion: "What would you keep — and what would you let go."', voices, marcus);
  assert.equal(r.question, 'What would you keep, and what would you let go?');
});

test('cuts a question that runs far past the limit', () => {
  const long = Array.from({ length: PASSAGE_QUESTION_MAX_WORDS + 20 }, (_, i) => `w${i}`).join(' ');
  const r = parsePassageQuestion(`Member: Seneca\nQuestion: ${long}`, voices, marcus);
  assert.equal(r.question.split(' ').length, PASSAGE_QUESTION_MAX_WORDS);
  assert.ok(r.question.endsWith('?'));
});

test('returns null when no question came back', () => {
  assert.equal(parsePassageQuestion('Member: Seneca', voices, marcus), null);
  assert.equal(parsePassageQuestion('', voices, marcus), null);
});
