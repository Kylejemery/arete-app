// Teach back, practice follow up and worked cases for the Academy's Socratic
// Proctor: academy/web/src/lib/proctor-methods.ts, the practice opener in
// academy/web/src/lib/proctor-openers.ts, and the PHIL 701 worked cases in
// academy/web/src/data/worked-cases.ts.
//
// The modules are plain TypeScript with no imports that run, so Node loads
// them directly (type stripping, Node 22.18 or later). On an older Node the
// tests are skipped.
//
//   cd server && node --test tests/proctor-methods.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const src = (p) => pathToFileURL(path.join(__dirname, '../../academy/web/src', p)).href;
const methods = () => import(src('lib/proctor-methods.ts'));
const openers = () => import(src('lib/proctor-openers.ts'));
const cases = () => import(src('data/worked-cases.ts'));
const opts = { skip: process.features.typescript ? false : 'this Node cannot load TypeScript directly' };

const HOUR = 60 * 60 * 1000;
const T0 = Date.parse('2026-12-17T15:00:00Z');
const RUBRIC = [
  { id: 'p701-s3-o1', description: 'Say what makes an impression different from assent.' },
  { id: 'p701-s3-o2', description: 'Apply the test of assent to a case of your own.' },
];
const PROCTOR_COURSES = ['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-706', 'phil-707', 'phil-801'];

// ── Teach back ──────────────────────────────────────────────────────────────

test('teach back runs in every Proctor course, never in a capstone or elsewhere', opts, async () => {
  const M = await methods();
  for (const c of PROCTOR_COURSES) assert.equal(M.teachBackEnabled(c), true, c);
  assert.equal(M.teachBackEnabled('phil-701', true), false);
  assert.equal(M.teachBackEnabled('phil-705'), false);
});

test('teach back starts when the objective due is partly shown, and not otherwise', opts, async () => {
  const M = await methods();
  const thread = [{ role: 'assistant', content: 'What is assent?' }, { role: 'user', content: 'Agreeing.' }];
  const partial = { 'p701-s3-o1': { status: 'partial', note: 'No case.' } };

  const d = M.teachBackTurn({ rubric: RUBRIC, status: partial, thread, targetId: 'p701-s3-o1' });
  assert.equal(d.stage, 'start');
  assert.equal(d.step, 1);
  assert.equal(d.objective.id, 'p701-s3-o1');
  assert.equal(d.note, 'No case.');
  assert.deepEqual(M.teachBackMark(d), { objective: 'p701-s3-o1', step: 1 });

  // Not shown at all: left to the direct question and the ladder.
  assert.equal(M.teachBackTurn({ rubric: RUBRIC, status: { 'p701-s3-o1': { status: 'not_demonstrated' } }, thread, targetId: 'p701-s3-o1' }), null);
  // Already shown.
  assert.equal(M.teachBackTurn({ rubric: RUBRIC, status: { 'p701-s3-o1': { status: 'demonstrated' } }, thread, targetId: 'p701-s3-o1' }), null);
  // Nothing due.
  assert.equal(M.teachBackTurn({ rubric: RUBRIC, status: partial, thread, targetId: null }), null);
  // An objective not in the rubric.
  assert.equal(M.teachBackTurn({ rubric: RUBRIC, status: { x: { status: 'partial' } }, thread, targetId: 'x' }), null);
});

test('a teach back goes on for its replies, then closes, and runs once per objective', opts, async () => {
  const M = await methods();
  const status = { 'p701-s3-o1': { status: 'partial' } };
  const at = (step) => [
    { role: 'assistant', content: 'Teach me.', teachBack: { objective: 'p701-s3-o1', step } },
    { role: 'user', content: 'Well, an impression just happens to you.' },
  ];

  const two = M.teachBackTurn({ rubric: RUBRIC, status, thread: at(1), targetId: null });
  assert.equal(two.stage, 'continue');
  assert.equal(two.step, 2);

  const three = M.teachBackTurn({ rubric: RUBRIC, status, thread: at(2), targetId: null });
  assert.equal(three.stage, 'close');
  assert.equal(three.step, M.TEACH_BACK_REPLIES);

  // After the last reply it does not start again on the same objective.
  assert.equal(M.teachBackTurn({ rubric: RUBRIC, status, thread: at(3), targetId: 'p701-s3-o1' }), null);

  // Shown in the meantime: it stops.
  assert.equal(M.teachBackTurn({ rubric: RUBRIC, status: { 'p701-s3-o1': { status: 'demonstrated' } }, thread: at(1), targetId: null }), null);

  // A later Proctor reply without the mark ends it.
  const after = [...at(1), { role: 'assistant', content: 'Here is a hint.' }, { role: 'user', content: 'ok' }];
  assert.equal(M.teachBackTurn({ rubric: RUBRIC, status, thread: after, targetId: null }), null);
});

test('each teach back stage has its own instruction, and none gives the answer away', opts, async () => {
  const M = await methods();
  const objective = RUBRIC[0];
  const start = M.teachBackParagraph({ stage: 'start', step: 1, objective, note: 'No case.' });
  const mid = M.teachBackParagraph({ stage: 'continue', step: 2, objective });
  const end = M.teachBackParagraph({ stage: 'close', step: 3, objective });
  assert.match(start, /newcomer/);
  assert.match(start, /No case\./);
  assert.match(mid, /Stay in the role/);
  assert.match(end, /step out of the role/);
  assert.match(end, /Assess my understanding/);
  for (const p of [start, mid]) assert.match(p, /Do not explain the point yourself/);
  for (const p of [start, mid, end]) assert.ok(p.includes(objective.description));
});

// ── Practice follow up ──────────────────────────────────────────────────────

test('practice follow up runs in the Proctor courses but PHIL 706, never in a capstone', opts, async () => {
  const M = await methods();
  for (const c of ['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-707', 'phil-801']) assert.equal(M.practiceEnabled(c), true, c);
  assert.equal(M.practiceEnabled('phil-706'), false);
  assert.equal(M.practiceEnabled('phil-705'), false);
  assert.equal(M.practiceEnabled('phil-701', true), false);
});

test('the practice asked about is the previous session\'s, passed at least a night ago', opts, async () => {
  const M = await methods();
  const previous = { coreIdea: 'Assent is ours.', assignment: 'Catch one impression today and hold off assent.' };

  const due = M.practiceDue({ session: 4, passed: [{ session: 3, passedAt: T0 }], previous, now: T0 + 13 * HOUR });
  assert.deepEqual(due, { session: 3, coreIdea: 'Assent is ours.', assignment: previous.assignment });

  // Too soon: the student went straight on.
  assert.equal(M.practiceDue({ session: 4, passed: [{ session: 3, passedAt: T0 }], previous, now: T0 + 2 * HOUR }), null);
  // Exactly the gap counts.
  assert.ok(M.practiceDue({ session: 4, passed: [{ session: 3, passedAt: T0 }], previous, now: T0 + M.PRACTICE_GAP_MS }));
  // Previous session not passed.
  assert.equal(M.practiceDue({ session: 4, passed: [{ session: 2, passedAt: T0 }], previous, now: T0 + 24 * HOUR }), null);
  // No previous practice, or an empty one.
  assert.equal(M.practiceDue({ session: 4, passed: [{ session: 3, passedAt: T0 }], previous: null, now: T0 + 24 * HOUR }), null);
  assert.equal(M.practiceDue({ session: 4, passed: [{ session: 3, passedAt: T0 }], previous: { coreIdea: 'x', assignment: '  ' }, now: T0 + 24 * HOUR }), null);
  // Session 1 has nothing before it.
  assert.equal(M.practiceDue({ session: 1, passed: [], previous, now: T0 }), null);
});

test('the opener quotes the start of the practice and asks what happened', opts, async () => {
  const M = await methods();
  assert.equal(M.assignmentGist('Short one. Then a second sentence. And a third.'), 'Short one. Then a second sentence.');
  const long = 'Each evening this week, write down one thing that upset you and say which judgement made it upsetting. Then see if it still holds.';
  assert.equal(M.assignmentGist(long), 'Each evening this week, write down one thing that upset you and say which judgement made it upsetting.');
  assert.equal(M.assignmentGist('No full stop at all'), 'No full stop at all');
  assert.equal(M.assignmentGist('Did it help? Write down why. Then stop.'), 'Did it help? Write down why.');

  const text = M.practiceOpenerText({ session: 3, coreIdea: 'x', assignment: long });
  assert.match(text, /^Before today's question: session 3 ended with a practice to try\./);
  assert.match(text, /What happened when you tried it\?/);
  assert.ok(!text.includes('Then see if it still holds'));
});

test('the student\'s next message is the report only while the practice question is last', opts, async () => {
  const M = await methods();
  const asked = [{ role: 'assistant', content: 'How did it go?', practice: { session: 3 } }];
  assert.deepEqual(M.practiceBeingAnswered(asked), { session: 3 });
  assert.equal(M.practiceBeingAnswered([...asked, { role: 'user', content: 'Fine.' }]), null);
  assert.equal(M.practiceBeingAnswered([{ role: 'assistant', content: 'Hello.' }]), null);
  assert.equal(M.practiceBeingAnswered([]), null);

  const p = M.practiceParagraph({ coreIdea: 'Assent is ours.', assignment: 'Hold off assent once.' }, 'What did you choose today?');
  assert.match(p, /Hold off assent once\./);
  assert.match(p, /What did you choose today\?/);
  assert.match(p, /do not scold/);
  assert.match(M.practiceParagraph({ coreIdea: 'a', assignment: 'b' }, null), /ask one opening question/);
});

test('a dialogue opens with the practice question when no review is due', opts, async () => {
  const O = await openers();
  const practice = { session: 3, text: 'Before today\'s question: ...' };
  const review = { objective: 'p701-s2-o1', text: 'A review question.' };

  const p = O.withOpener([], 'phil-701', 4, 'socratic-proctor', T0, null, practice);
  assert.equal(p.messages.length, 1);
  assert.equal(p.messages[0].content, practice.text);
  assert.deepEqual(p.messages[0].practice, { session: 3 });

  // A review goes first.
  const r = O.withOpener([], 'phil-701', 4, 'socratic-proctor', T0, review, practice);
  assert.equal(r.messages[0].content, review.text);
  assert.equal(r.messages[0].practice, undefined);

  // A course with no opener of its own still opens with the practice question.
  const s = O.withOpener([], 'phil-707', 4, 'socratic-proctor', T0, null, practice);
  assert.equal(s.messages[0].content, practice.text);

  // Not for another agent, and never over a thread already started.
  assert.equal(O.withOpener([], 'phil-701', 4, 'other-agent', T0, null, practice).messages.length, 0);
  const started = [{ role: 'user', content: 'hi' }];
  assert.equal(O.withOpener(started, 'phil-701', 4, 'socratic-proctor', T0, null, practice).messages, started);
});

// ── Worked cases ────────────────────────────────────────────────────────────

test('PHIL 701 has a worked case for each lesson session, and the cases are whole', opts, async () => {
  const W = await cases();
  const sessions = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
  for (const n of sessions) {
    const c = W.workedCase('phil-701', n);
    assert.ok(c, `session ${n}`);
    assert.ok(c.method.length > 20, `session ${n} method`);
    assert.ok(c.steps.length >= 3, `session ${n} steps`);
    assert.equal(c.worked.steps.length, c.steps.length, `session ${n} worked`);
    assert.ok(c.faded.given.length >= 1, `session ${n} given`);
    assert.ok(c.faded.answer.length >= 1, `session ${n} answer`);
    assert.equal(c.faded.given.length + c.faded.answer.length, c.steps.length, `session ${n} faded`);
    assert.ok(c.own.length > 20, `session ${n} own`);
    assert.notEqual(c.worked.situation, c.faded.situation, `session ${n} situations`);
    for (const t of [c.method, ...c.steps, c.worked.situation, ...c.worked.steps, c.faded.situation, ...c.faded.given, ...c.faded.answer, c.own]) {
      assert.ok(t.trim().length > 0, `session ${n} empty text`);
      assert.ok(!/[\u2013\u2014]/.test(t), `session ${n} has a dash: ${t}`);
    }
  }
  for (const n of [1, 11, 13, 14]) assert.equal(W.workedCase('phil-701', n), null, `session ${n}`);
  assert.equal(W.workedCase('phil-702', 2), null);
  assert.deepEqual(W.workedCaseSituations('phil-702', 2), []);
  assert.equal(W.workedCaseSituations('phil-701', 3).length, 2);
});
