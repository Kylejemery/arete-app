// What a student is shown about a session's objectives on the lesson and quiz
// tabs (academy/web/src/lib/objective-view.ts): the word for each mark, the
// count, the sentence on where they stand, and the sentence that says the quiz
// alone decides the pass.
//
// The module is plain TypeScript with no imports that run, so Node loads it
// directly (type stripping, Node 22.18 or later). On an older Node the tests
// are skipped.
//
//   cd server && node --test tests/objective-view.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const WEB = path.join(__dirname, '../../academy/web/src');
const CAN_LOAD_TS = !!process.features.typescript;
const load = () => import(pathToFileURL(path.join(WEB, 'lib/objective-view.ts')).href);
const loadObjectives = () => import(pathToFileURL(path.join(WEB, 'data/objectives.ts')).href);
const opts = { skip: CAN_LOAD_TS ? false : 'this Node cannot load TypeScript directly' };

const OBJECTIVES = [
  { id: 'o1', description: 'Define the three categories of value.' },
  { id: 'o2', description: 'Explain preferred indifferents.' },
  { id: 'o3', description: 'Apply the distinction to a case.' },
];
const marks = (...statuses) =>
  Object.fromEntries(statuses.map((s, i) => [`o${i + 1}`, s && { status: s }]).filter(([, v]) => v));

// Hyphen, en dash, em dash, minus: none belongs in what a student reads.
const DASH = /[-\u2010-\u2015\u2212]/;
const sentences = v => [v.count, v.progress, v.quizLine, ...v.rows.map(r => r.label)];

test('a mark reads as Shown, Partly shown or Not yet, and anything else as Not yet', opts, async () => {
  const V = await load();
  assert.equal(V.STANDING_LABEL.demonstrated, 'Shown');
  assert.equal(V.STANDING_LABEL.partial, 'Partly shown');
  assert.equal(V.STANDING_LABEL.not_demonstrated, 'Not yet');
  assert.equal(V.standingOf('demonstrated'), 'demonstrated');
  assert.equal(V.standingOf('partial'), 'partial');
  assert.equal(V.standingOf('not_demonstrated'), 'not_demonstrated');
  assert.equal(V.standingOf(undefined), 'not_demonstrated');
  assert.equal(V.standingOf(null), 'not_demonstrated');
  assert.equal(V.standingOf('something else'), 'not_demonstrated');
});

test('with nothing assessed, every objective is listed and the student is told how to be assessed', opts, async () => {
  const V = await load();
  const v = V.objectivesView({ objectives: OBJECTIVES, status: {}, quiz: 'open' });
  assert.equal(v.assessed, false);
  assert.equal(v.total, 3);
  assert.equal(v.shown, 0);
  assert.equal(v.count, 'Not yet assessed');
  assert.deepEqual(v.rows.map(r => r.id), ['o1', 'o2', 'o3']);
  assert.deepEqual(v.rows.map(r => r.description), OBJECTIVES.map(o => o.description));
  assert.ok(v.rows.every(r => r.standing === 'not_demonstrated' && r.label === 'Not yet'));
  assert.match(v.progress, /^Nothing has been assessed yet\./);
  assert.match(v.progress, /Socratic Proctor/);
});

test('assessed with none shown is called a normal place to start', opts, async () => {
  const V = await load();
  const v = V.objectivesView({ objectives: OBJECTIVES, status: marks('not_demonstrated', 'not_demonstrated', 'not_demonstrated'), quiz: 'open' });
  assert.equal(v.assessed, true);
  assert.equal(v.count, '0 of 3 shown');
  assert.match(v.progress, /normal place to start/);
});

test('partial marks only: the count stays at none shown and the sentence says what is left', opts, async () => {
  const V = await load();
  const one = V.objectivesView({ objectives: OBJECTIVES, status: marks('partial', 'not_demonstrated'), quiz: 'open' });
  assert.equal(one.shown, 0);
  assert.equal(one.partial, 1);
  assert.equal(one.count, '0 of 3 shown');
  assert.deepEqual(one.rows.map(r => r.label), ['Partly shown', 'Not yet', 'Not yet']);
  assert.match(one.progress, /^You are partway there on 1 objective\./);
  const two = V.objectivesView({ objectives: OBJECTIVES, status: marks('partial', 'partial'), quiz: 'open' });
  assert.match(two.progress, /^You are partway there on 2 objectives\./);
});

test('some shown: the count and the sentence agree, and partial ones are named', opts, async () => {
  const V = await load();
  const v = V.objectivesView({ objectives: OBJECTIVES, status: marks('demonstrated', 'partial', 'not_demonstrated'), quiz: 'open' });
  assert.equal(v.shown, 1);
  assert.equal(v.partial, 1);
  assert.equal(v.count, '1 of 3 shown');
  assert.deepEqual(v.rows.map(r => r.label), ['Shown', 'Partly shown', 'Not yet']);
  assert.match(v.progress, /^You have shown 1 of 3\. You are partway there on 1 more\./);
  const plain = V.objectivesView({ objectives: OBJECTIVES, status: marks('demonstrated', 'demonstrated', 'not_demonstrated'), quiz: 'open' });
  assert.equal(plain.count, '2 of 3 shown');
  assert.doesNotMatch(plain.progress, /partway/);
});

test('all shown says so, for one objective and for several', opts, async () => {
  const V = await load();
  const v = V.objectivesView({ objectives: OBJECTIVES, status: marks('demonstrated', 'demonstrated', 'demonstrated'), quiz: 'open' });
  assert.equal(v.count, '3 of 3 shown');
  assert.equal(v.progress, 'You have shown all 3 objectives for this session.');
  const single = V.objectivesView({ objectives: OBJECTIVES.slice(0, 1), status: marks('demonstrated'), quiz: 'open' });
  assert.equal(single.progress, 'You have shown the objective for this session.');
});

test('a mark saved for another session does not count here', opts, async () => {
  const V = await load();
  const v = V.objectivesView({ objectives: OBJECTIVES, status: { other: { status: 'demonstrated' } }, quiz: 'open' });
  assert.equal(v.assessed, false);
  assert.equal(v.shown, 0);
});

test('the quiz sentence never makes the marks a condition of passing', opts, async () => {
  const V = await load();
  const status = marks('demonstrated', 'not_demonstrated', 'not_demonstrated');
  const open = V.objectivesView({ objectives: OBJECTIVES, status, quiz: 'open' });
  assert.match(open.quizLine, /^The quiz alone decides whether you pass this session\./);
  assert.match(open.quizLine, /do not hold you back/);

  // Passed on the quiz with objectives still open: still passed, plainly.
  const passed = V.objectivesView({ objectives: OBJECTIVES, status, quiz: 'passed' });
  assert.match(passed.quizLine, /^You have passed this session on the quiz\./);
  assert.match(passed.quizLine, /come back to the Proctor/);
  const passedAll = V.objectivesView({ objectives: OBJECTIVES, status: marks('demonstrated', 'demonstrated', 'demonstrated'), quiz: 'passed' });
  assert.doesNotMatch(passedAll.quizLine, /come back/);
  const passedUnassessed = V.objectivesView({ objectives: OBJECTIVES, status: {}, quiz: 'passed' });
  assert.match(passedUnassessed.quizLine, /^You have passed this session on the quiz\./);
  assert.doesNotMatch(passedUnassessed.quizLine, /come back/);

  const none = V.objectivesView({ objectives: OBJECTIVES, status, quiz: 'none' });
  assert.match(none.quizLine, /^This session has no quiz\./);
  assert.match(none.quizLine, /do not hold you back/);
});

test('no sentence a student reads holds a dash, in any state', opts, async () => {
  const V = await load();
  const states = [
    {},
    marks('not_demonstrated', 'not_demonstrated', 'not_demonstrated'),
    marks('partial'),
    marks('partial', 'partial', 'partial'),
    marks('demonstrated', 'partial'),
    marks('demonstrated', 'demonstrated'),
    marks('demonstrated', 'demonstrated', 'demonstrated'),
  ];
  for (const status of states) {
    for (const quiz of ['none', 'open', 'passed']) {
      for (const objectives of [OBJECTIVES, OBJECTIVES.slice(0, 1)]) {
        const v = V.objectivesView({ objectives, status, quiz });
        for (const s of sentences(v)) {
          assert.ok(s.length > 0);
          assert.doesNotMatch(s, DASH, s);
        }
      }
    }
  }
});

test('every session of the seven Proctor courses, and each capstone, yields a view', opts, async () => {
  const V = await load();
  const O = await loadObjectives();
  const courses = ['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-706', 'phil-707', 'phil-801'];
  for (const courseId of courses) {
    const bySession = O.SESSION_OBJECTIVES[courseId];
    assert.ok(bySession, `${courseId} has session objectives`);
    for (const [session, objectives] of Object.entries(bySession)) {
      const { objectives: rubric, capstone } = O.getSeminarObjectives(courseId, Number(session), false);
      assert.equal(capstone, false);
      assert.deepEqual(rubric, objectives);
      const v = V.objectivesView({ objectives: rubric, status: {}, quiz: 'open' });
      assert.equal(v.total, objectives.length);
      assert.ok(v.total > 0, `${courseId} session ${session} lists objectives`);
      assert.equal(new Set(v.rows.map(r => r.id)).size, v.total, `${courseId} session ${session} ids are distinct`);
      assert.ok(v.rows.every(r => r.description.trim().length > 0));
    }
    const cap = O.getSeminarObjectives(courseId, 999, true);
    if (cap.capstone) {
      const v = V.objectivesView({ objectives: cap.objectives, status: {}, quiz: 'none' });
      assert.ok(v.total > 0);
    }
  }
});
