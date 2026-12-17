// Holding a quiz's answers back until it is passed
// (academy/web/src/lib/quiz-hold.ts): which courses, which attempts, and
// what a failed attempt may still show.
//
// The module is plain TypeScript with no imports that run, so Node loads it
// directly (type stripping, Node 22.18 or later). On an older Node the tests
// are skipped.
//
//   cd server && node --test tests/quiz-hold.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const MODULE = pathToFileURL(path.join(__dirname, '../../academy/web/src/lib/quiz-hold.ts')).href;
const load = () => import(MODULE);
const opts = { skip: process.features.typescript ? false : 'this Node cannot load TypeScript directly' };

const QUESTIONS = [
  { question: 'Why is health an indifferent?', answer: 'Because it can be used well or badly.' },
  { type: 'mc', question: 'Which is up to us?', options: ['Reputation', 'Assent', 'Health'], correct: 1, explanation: 'Assent is the only one.' },
  { type: 'msq', question: 'Which are passions?', options: ['Fear', 'Joy', 'Distress', 'Caution'], correct: [0, 2], explanation: 'Fear and distress.' },
];

test('the Proctor courses hold their answers, and only on a failed attempt', opts, async () => {
  const H = await load();
  for (const c of ['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-706', 'phil-707', 'phil-801']) {
    assert.equal(H.holdsQuizAnswers(c), true, c);
  }
  assert.equal(H.holdsQuizAnswers('phil-705'), false);
  assert.equal(H.holdsQuizAnswers(undefined), false);
  assert.equal(H.answersHeld('phil-701', 'failed'), true);
  assert.equal(H.answersHeld('phil-701', 'passed'), false);
  assert.equal(H.answersHeld('phil-701', 'not_started'), false);
  assert.equal(H.answersHeld('phil-801', 'failed'), true);
  assert.equal(H.answersHeld('phil-705', 'failed'), false);
});

test('a held attempt marks only the picks the student got right', opts, async () => {
  const H = await load();
  assert.deepEqual(H.rightPicks(QUESTIONS[1], 1), [1]);
  assert.deepEqual(H.rightPicks(QUESTIONS[1], 0), []);
  assert.deepEqual(H.rightPicks(QUESTIONS[1], null), []);
  assert.deepEqual(H.rightPicks(QUESTIONS[2], [0, 1]), [0]);
  assert.deepEqual(H.rightPicks(QUESTIONS[2], [1, 3]), []);
  assert.deepEqual(H.rightPicks(QUESTIONS[0], 'a written answer'), []);
});

test('a held attempt drops the explanation of a choice question the student missed', opts, async () => {
  const H = await load();
  const grading = [
    { index: 0, verdict: 'partial', feedback: 'You have the conclusion but not the reason for it.' },
    { index: 1, verdict: 'incorrect', feedback: 'Assent is the only one.' },
    { index: 2, verdict: 'correct', feedback: 'Fear and distress.' },
  ];
  const shown = H.heldGrading(QUESTIONS, grading);
  assert.equal(shown[0].feedback, grading[0].feedback, 'the grader\'s feedback on a written answer stays');
  assert.equal(shown[1].feedback, '');
  assert.equal(shown[1].verdict, 'incorrect');
  assert.equal(shown[2].feedback, 'Fear and distress.', 'an explanation the student has earned stays');
  assert.equal(grading[1].feedback, 'Assent is the only one.', 'the saved grading is not changed');
});

test('the grader is told not to give the answer away', opts, async () => {
  const H = await load();
  assert.match(H.GRADER_HOLD_APPENDIX, /must not give the answer away/);
  assert.match(H.GRADER_HOLD_APPENDIX, /do not state the reference answer/);
});
