// Spaced review for the Academy (academy/web/src/lib/spaced-review.ts): when
// an earlier item falls due, which one a dialogue or a quiz brings back, how
// a verdict moves its date, and what an assessment is told to judge.
//
// The module is plain TypeScript with no imports that run, so Node loads it
// directly (type stripping, Node 22.18 or later). On an older Node the tests
// are skipped.
//
//   cd server && node --test tests/spaced-review.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const WEB = path.join(__dirname, '../../academy/web/src');
const CAN_LOAD_TS = !!process.features.typescript;
const load = () => import(pathToFileURL(path.join(WEB, 'lib/spaced-review.ts')).href);
const loadSrs = () => import(pathToFileURL(path.join(WEB, 'lib/srs.ts')).href);
const opts = { skip: CAN_LOAD_TS ? false : 'this Node cannot load TypeScript directly' };

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const T0 = Date.parse('2026-12-16T15:00:00Z');
const iso = t => new Date(t).toISOString();

const OBJECTIVES = [
  { id: 'phil701-s2-obj1', session: 2, prompt: 'What are the three categories of value?', description: 'Define the three categories of value.' },
  { id: 'phil701-s2-obj2', session: 2, prompt: 'What is a preferred indifferent?', description: 'Explain preferred indifferents.' },
  { id: 'phil701-s3-obj1', session: 3, prompt: 'Name the steps from impression to action.', description: 'Trace the chain from impression to action.' },
];
const passed = (session, at, missed = []) => ({ session, passedAt: at, missed });

test('review runs in PHIL 701 to 707 and 801 only, and never in a capstone session', opts, async () => {
  const R = await load();
  assert.equal(R.reviewEnabled('phil-701'), true);
  assert.equal(R.reviewEnabled('phil-701', true), false);
  assert.equal(R.reviewEnabled('phil-702'), true);
  assert.equal(R.reviewEnabled('phil-702', true), false);
  assert.equal(R.reviewEnabled('phil-703'), true);
  assert.equal(R.reviewEnabled('phil-703', true), false);
  assert.equal(R.reviewEnabled('phil-704'), true);
  assert.equal(R.reviewEnabled('phil-704', true), false);
  assert.equal(R.reviewEnabled('phil-705'), true);
  assert.equal(R.reviewEnabled('phil-705', true), false);
  assert.equal(R.reviewEnabled('grek-101'), false);
  assert.equal(R.reviewEnabled('phil-706'), true);
  assert.equal(R.reviewEnabled('phil-706', true), false);
  assert.equal(R.reviewEnabled('phil-707'), true);
  assert.equal(R.reviewEnabled('phil-707', true), false);
  assert.equal(R.reviewEnabled('phil-801'), true);
  assert.equal(R.reviewEnabled('phil-801', true), false);
});

const loadOpeners = () => import(pathToFileURL(path.join(WEB, 'lib/proctor-openers.ts')).href);
const REVIEW = { objective: 'phil702-s2-obj1', text: 'Before today\'s question, one from session 2.' };

test('a due review opens a session even where the course has no opener (PHIL 702)', opts, async () => {
  const O = await loadOpeners();
  assert.equal(O.proctorOpener('phil-702', 3), null);
  // No review due: the panel stays empty, as before.
  assert.deepEqual(O.withOpener([], 'phil-702', 3, 'socratic-proctor', T0, null), { messages: [], unsaved: null });
  // A review due: the thread opens on it, marked for the next reply.
  const { messages, unsaved } = O.withOpener([], 'phil-702', 3, 'socratic-proctor', T0, REVIEW);
  assert.equal(messages.length, 1);
  assert.deepEqual(unsaved, { role: 'assistant', content: REVIEW.text, timestamp: T0, review: { objective: 'phil702-s2-obj1' } });
  // Never for another agent, and never over a saved thread.
  assert.deepEqual(O.withOpener([], 'phil-702', 3, 'other-agent', T0, REVIEW), { messages: [], unsaved: null });
  const saved = [{ role: 'user', content: 'hi' }];
  assert.equal(O.withOpener(saved, 'phil-702', 3, 'socratic-proctor', T0, REVIEW).messages, saved);
  // PHIL 701 still opens on its own opener when no review is due.
  assert.equal(O.withOpener([], 'phil-701', 3, 'socratic-proctor', T0, null).unsaved.content, O.proctorOpener('phil-701', 3));
});

test('every review question names a real objective, and PHIL 702 covers sessions 1 to 9', () => {
  const prompts = fs.readFileSync(path.join(WEB, 'data/review-prompts.ts'), 'utf8');
  const objectives = fs.readFileSync(path.join(WEB, 'data/objectives.ts'), 'utf8');
  const ids = [...prompts.matchAll(/'(phil70[12]-s\d+-obj\d+)':/g)].map(m => m[1]);
  for (const id of ids) assert.ok(objectives.includes(`id: '${id}'`), `${id} is not an objective`);
  assert.equal(new Set(ids).size, ids.length);
  const p702 = ids.filter(id => id.startsWith('phil702-'));
  const sessions = new Set(p702.map(id => Number(id.match(/-s(\d+)-/)[1])));
  assert.deepEqual([...sessions].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const inObjectives = [...objectives.matchAll(/id: '(phil702-s[1-9]-obj\d+)'/g)].map(m => m[1]);
  assert.deepEqual([...p702].sort(), [...inObjectives].sort());
});

test('the gaps follow the vocabulary drill\'s rule', opts, async () => {
  const R = await load();
  const S = await loadSrs();
  // Walk the same run of grades through both and compare at every step.
  const grades = ['good', 'good', 'hard', 'good', 'again', 'hard', 'good', 'good', 'again', 'again', 'good'];
  let row = R.emptyReviewRow('x', 'objective', 2);
  let card = { ...S.NEW_CARD_STATE };
  let now = T0;
  for (const g of grades) {
    row = R.schedule(row, g, now);
    const next = S.review(card, g, new Date(now));
    assert.equal(row.ease, next.ease, `ease after ${g}`);
    assert.equal(row.interval_days, next.intervalDays, `interval after ${g}`);
    assert.equal(row.reps, next.reps, `reps after ${g}`);
    assert.equal(row.lapses, next.lapses, `lapses after ${g}`);
    assert.equal(row.due_at, next.dueAt.toISOString(), `due date after ${g}`);
    assert.equal(row.reviewed_at, iso(now));
    assert.equal(row.last_grade, g);
    card = { ease: next.ease, intervalDays: next.intervalDays, reps: next.reps, lapses: next.lapses };
    now += 3 * DAY;
  }
});

test('a good answer comes back in a day, then later each time; a miss comes back at once', opts, async () => {
  const R = await load();
  const first = R.schedule(R.emptyReviewRow('x', 'objective', 2), 'good', T0);
  assert.equal(Date.parse(first.due_at) - T0, DAY);
  const second = R.schedule(first, 'good', T0 + DAY);
  assert.equal(second.interval_days, 2.5);
  const third = R.schedule(second, 'good', T0 + 4 * DAY);
  assert.ok(third.interval_days > second.interval_days);
  const missed = R.schedule(third, 'again', T0 + 12 * DAY);
  assert.equal(Date.parse(missed.due_at) - (T0 + 12 * DAY), 10 * MINUTE);
  assert.equal(missed.reps, 0);
  assert.equal(missed.lapses, 1);
  assert.ok(missed.ease < third.ease);
  // Ease never falls below the floor.
  let row = R.emptyReviewRow('y', 'question', 2);
  for (let i = 0; i < 20; i++) row = R.schedule(row, 'again', T0 + i * HOUR);
  assert.equal(row.ease, 1.3);
});

test('verdicts map to grades: a full answer is good, a partial one hard, a miss again', opts, async () => {
  const R = await load();
  assert.equal(R.gradeFromStatus('demonstrated'), 'good');
  assert.equal(R.gradeFromStatus('partial'), 'hard');
  assert.equal(R.gradeFromStatus('not_demonstrated'), 'again');
  assert.equal(R.gradeFromStatus('something else'), 'again');
  assert.equal(R.gradeFromVerdict('correct'), 'good');
  assert.equal(R.gradeFromVerdict('partial'), 'hard');
  assert.equal(R.gradeFromVerdict('incorrect'), 'again');
});

test('only earlier sessions the student has passed feed review', opts, async () => {
  const R = await load();
  const progress = [
    { session_id: 4, status: 'passed', submitted_at: iso(T0 - DAY) },                 // the current session
    { session_id: 3, status: 'failed', submitted_at: iso(T0 - 2 * DAY) },             // not passed
    { session_id: 2, status: 'passed', submitted_at: iso(T0 - 5 * DAY),
      grading: [{ index: 0, verdict: 'correct' }, { index: 1, verdict: 'partial' }, { index: 2, verdict: 'incorrect' }] },
    { session_id: 1, status: 'passed', submitted_at: null, updated_at: iso(T0 - 9 * DAY) },
    { session_id: 5, status: 'passed', submitted_at: iso(T0) },                       // later than current
    { session_id: 0, status: 'passed' },                                              // no date at all
  ];
  const out = R.passedSessions(progress, 4);
  assert.deepEqual(out.map(p => p.session), [1, 2]);
  assert.equal(out[0].passedAt, T0 - 9 * DAY);
  assert.equal(out[1].passedAt, T0 - 5 * DAY);
  assert.deepEqual(out[1].missed, [1, 2]);
});

test('nothing is due until a day after the session was passed', opts, async () => {
  const R = await load();
  const base = { objectives: OBJECTIVES, reviews: {} };
  assert.equal(R.dueObjective({ ...base, passed: [passed(2, T0 - 23 * HOUR)], now: T0 }), null);
  assert.equal(R.dueObjective({ ...base, passed: [passed(2, T0 - 25 * HOUR)], now: T0 }).id, 'phil701-s2-obj1');
  // An objective of a session not passed is never asked.
  assert.equal(R.dueObjective({ ...base, passed: [passed(3, T0 - 3 * DAY)], now: T0 }).id, 'phil701-s3-obj1');
  assert.equal(R.dueObjective({ ...base, passed: [], now: T0 }), null);
});

test('the opening review is the objective longest overdue', opts, async () => {
  const R = await load();
  const reviews = {
    'phil701-s2-obj1': { ...R.emptyReviewRow('phil701-s2-obj1', 'objective', 2), due_at: iso(T0 + 3 * DAY), reviewed_at: iso(T0 - DAY) },
    'phil701-s2-obj2': { ...R.emptyReviewRow('phil701-s2-obj2', 'objective', 2), due_at: iso(T0 - 2 * HOUR), reviewed_at: iso(T0 - DAY) },
  };
  const pick = now => R.dueObjective({
    objectives: OBJECTIVES, reviews, now,
    passed: [passed(2, T0 - 10 * DAY), passed(3, T0 - 30 * HOUR)],
  });
  // s3-obj1 fell due 6 hours ago (a day after the pass), s2-obj2 2 hours ago.
  assert.equal(pick(T0).id, 'phil701-s3-obj1');
  // The same choice every time it is asked: the web page and the phone's
  // server must open on the same question.
  assert.equal(pick(T0).id, pick(T0).id);
});

test('a question asked and not yet judged waits behind the others', opts, async () => {
  const R = await load();
  const asked = R.markAsked(R.emptyReviewRow('phil701-s2-obj1', 'objective', 2), T0 - HOUR);
  const input = {
    objectives: OBJECTIVES, now: T0,
    passed: [passed(2, T0 - 10 * DAY)],
    reviews: { 'phil701-s2-obj1': asked },
  };
  assert.equal(R.dueObjective(input).id, 'phil701-s2-obj2');
  // With nothing else due it is asked again.
  assert.equal(R.dueObjective({ ...input, objectives: OBJECTIVES.slice(0, 1) }).id, 'phil701-s2-obj1');
  // Once judged it is an ordinary row again, due on its date.
  const judged = R.reviewAfterAssessment(OBJECTIVES[0], asked, 'demonstrated', T0);
  assert.equal(R.dueObjective({ ...input, objectives: OBJECTIVES.slice(0, 1), reviews: { 'phil701-s2-obj1': judged } }), null);
});

test('the opening names the earlier session and asks the question', opts, async () => {
  const R = await load();
  const text = R.reviewOpenerText(OBJECTIVES[2]);
  assert.match(text, /session 3/);
  assert.match(text, /from memory/);
  assert.ok(text.endsWith(OBJECTIVES[2].prompt));
});

test('only the first reply of a thread answers the review', opts, async () => {
  const R = await load();
  const opener = { role: 'assistant', content: 'q', timestamp: T0, review: { objective: 'phil701-s2-obj1' } };
  assert.deepEqual(R.reviewBeingAnswered([opener]), { objective: 'phil701-s2-obj1' });
  assert.equal(R.reviewBeingAnswered([]), null);
  assert.equal(R.reviewBeingAnswered([{ role: 'assistant', content: 'the session\'s own opener' }]), null);
  assert.equal(R.reviewBeingAnswered([opener, { role: 'user', content: 'a' }]), null);
  assert.equal(R.reviewBeingAnswered([opener, { role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }]), null);
});

test('the Proctor is told to answer the review and then ask the session\'s own opening question', opts, async () => {
  const R = await load();
  const p = R.reviewParagraph({ description: 'Define the three categories of value.' }, 'What did you want most this week?');
  assert.match(p, /Define the three categories of value\./);
  assert.match(p, /What did you want most this week\?/);
  assert.match(p, /may state the point outright/);
  assert.match(p, /Do not mention a review schedule/);
  // A session with no written opener still gets one asked.
  assert.match(R.reviewParagraph({ description: 'd' }, null), /one opening question/);
});

test('an assessment judges the review answer once', opts, async () => {
  const R = await load();
  const opener = { role: 'assistant', content: 'q', timestamp: T0, review: { objective: 'phil701-s2-obj1' } };
  const answer = { role: 'user', content: 'goods, bads and indifferents', timestamp: T0 + MINUTE };
  const rest = [{ role: 'assistant', content: 'b', timestamp: T0 + 2 * MINUTE }, { role: 'user', content: 'c', timestamp: T0 + 3 * MINUTE }];
  const asked = R.markAsked(R.emptyReviewRow('phil701-s2-obj1', 'objective', 2), T0 + MINUTE);

  const pending = R.reviewForEvaluation([opener, answer, ...rest], { 'phil701-s2-obj1': asked }, OBJECTIVES);
  assert.deepEqual(pending, { objective_id: 'phil701-s2-obj1', description: OBJECTIVES[0].description, answerTurn: 1 });
  // No row yet (the save failed, say): still judged.
  assert.ok(R.reviewForEvaluation([opener, answer], {}, OBJECTIVES));

  // After the verdict a second assessment of the same thread has nothing to judge.
  const judged = R.reviewAfterAssessment(OBJECTIVES[0], asked, 'partial', T0 + 10 * MINUTE);
  assert.equal(judged.last_grade, 'hard');
  assert.equal(judged.kind, 'objective');
  assert.equal(R.reviewForEvaluation([opener, answer, ...rest], { 'phil701-s2-obj1': judged }, OBJECTIVES), null);

  // A verdict from before this question was put does not count as its verdict.
  const earlier = { ...asked, reviewed_at: iso(T0 - 5 * DAY) };
  assert.ok(R.reviewForEvaluation([opener, answer], { 'phil701-s2-obj1': earlier }, OBJECTIVES));

  // Nothing to judge: no answer yet, an ordinary opener, the opening no
  // longer in what the Evaluator is sent, or an objective with no question.
  assert.equal(R.reviewForEvaluation([opener], {}, OBJECTIVES), null);
  assert.equal(R.reviewForEvaluation([{ role: 'assistant', content: 'q' }, answer], {}, OBJECTIVES), null);
  assert.equal(R.reviewForEvaluation([answer, ...rest], {}, OBJECTIVES), null);
  assert.equal(R.reviewForEvaluation([{ ...opener, review: { objective: 'gone' } }, answer], {}, OBJECTIVES), null);
});

test('a missed review comes back at the next dialogue; a good one waits', opts, async () => {
  const R = await load();
  const miss = R.reviewAfterAssessment(OBJECTIVES[0], undefined, 'not_demonstrated', T0);
  assert.equal(miss.item_id, 'phil701-s2-obj1');
  assert.equal(miss.source_session, 2);
  const input = { objectives: OBJECTIVES.slice(0, 1), passed: [passed(2, T0 - 10 * DAY)] };
  assert.equal(R.dueObjective({ ...input, reviews: { [miss.item_id]: miss }, now: T0 + HOUR }).id, miss.item_id);
  const good = R.reviewAfterAssessment(OBJECTIVES[0], undefined, 'demonstrated', T0);
  assert.equal(R.dueObjective({ ...input, reviews: { [good.item_id]: good }, now: T0 + HOUR }), null);
  assert.equal(R.dueObjective({ ...input, reviews: { [good.item_id]: good }, now: T0 + 25 * HOUR }).id, good.item_id);
});

test('a quiz carries two earlier questions, spread across sessions', opts, async () => {
  const R = await load();
  const input = {
    courseId: 'phil-701', quizSizes: { 2: 5, 3: 5 }, reviews: {}, now: T0,
    passed: [passed(2, T0 - 10 * DAY), passed(3, T0 - 5 * DAY)],
  };
  const picked = R.dueQuestions(input);
  assert.equal(picked.length, R.QUIZ_REVIEW_COUNT);
  assert.deepEqual(picked.map(q => q.session), [2, 3]);
  assert.deepEqual(picked[0], { item_id: 'phil-701:s2:q0', session: 2, index: 0 });
  // One earlier session: both come from it.
  assert.deepEqual(R.dueQuestions({ ...input, passed: [passed(2, T0 - 10 * DAY)] }).map(q => q.item_id),
    ['phil-701:s2:q0', 'phil-701:s2:q1']);
  // Nothing passed, or passed less than a day ago: none.
  assert.deepEqual(R.dueQuestions({ ...input, passed: [] }), []);
  assert.deepEqual(R.dueQuestions({ ...input, passed: [passed(2, T0 - HOUR)] }), []);
});

test('questions missed on the passing attempt come first', opts, async () => {
  const R = await load();
  const picked = R.dueQuestions({
    courseId: 'phil-701', quizSizes: { 2: 5, 3: 5 }, reviews: {}, now: T0,
    passed: [passed(2, T0 - 10 * DAY), passed(3, T0 - 5 * DAY, [3, 4])],
  });
  assert.deepEqual(picked.map(q => q.item_id), ['phil-701:s3:q3', 'phil-701:s2:q0']);
});

test('reviewed questions return on their date, ahead of new ones, and not before', opts, async () => {
  const R = await load();
  const q0 = { item_id: 'phil-701:s2:q0', session: 2, index: 0 };
  const q1 = { item_id: 'phil-701:s2:q1', session: 2, index: 1 };
  const right = R.reviewAfterQuiz(q0, undefined, 'correct', T0 - 2 * DAY);   // due a day later: now overdue
  const wrong = R.reviewAfterQuiz(q1, undefined, 'incorrect', T0 - DAY);     // due ten minutes later
  assert.equal(right.kind, 'question');
  assert.equal(right.asked_at, right.reviewed_at);
  const input = {
    courseId: 'phil-701', quizSizes: { 2: 5, 3: 5 }, now: T0,
    passed: [passed(2, T0 - 10 * DAY), passed(3, T0 - 5 * DAY)],
    reviews: { [q0.item_id]: right, [q1.item_id]: wrong },
  };
  // q0 fell due first (a day after two days ago), then q1.
  assert.deepEqual(R.dueQuestions(input).map(q => q.item_id), [q0.item_id, q1.item_id]);
  // Answered right again today, q0 is not due; a new question from the
  // session least reviewed takes its place.
  const again = R.reviewAfterQuiz(q0, right, 'correct', T0);
  assert.ok(Date.parse(again.due_at) - T0 > DAY);
  const next = R.dueQuestions({ ...input, reviews: { [q0.item_id]: again, [q1.item_id]: wrong } });
  assert.deepEqual(next.map(q => q.item_id), [q1.item_id, 'phil-701:s3:q0']);
  // No question is carried twice.
  assert.equal(new Set(next.map(q => q.item_id)).size, next.length);
});

test('every review question belongs to a PHIL 701 objective, and sessions 2 to 10 are covered', opts, () => {
  // The two data files use path aliases, so they are read as text here.
  const prompts = fs.readFileSync(path.join(WEB, 'data/review-prompts.ts'), 'utf8');
  const objectives = fs.readFileSync(path.join(WEB, 'data/objectives.ts'), 'utf8');
  const promptIds = [...prompts.matchAll(/^\s+'(phil701-s\d+-obj\d+)':\s*'/gm)].map(m => m[1]);
  const objectiveIds = [...objectives.matchAll(/id: '(phil701-s\d+-obj\d+)'/g)].map(m => m[1]);
  assert.equal(new Set(promptIds).size, promptIds.length, 'a question is written twice');
  for (const id of promptIds) assert.ok(objectiveIds.includes(id), `${id} is not an objective`);
  const expected = objectiveIds.filter(id => {
    const session = Number(id.match(/-s(\d+)-/)[1]);
    return session >= 2 && session <= 10 && id !== 'phil701-s3-obj4';
  });
  assert.deepEqual([...promptIds].sort(), [...expected].sort());
});

// The later courses: which sessions have review questions, and which of their
// objectives are left out on purpose. Every other objective in those sessions
// must have exactly one question.
const COVERAGE = {
  'phil703': { sessions: [1, 2, 3, 4, 5, 6, 7, 8, 9], leftOut: ['phil703-s3-obj4'] },
  'phil704': { sessions: [1, 2, 3, 4, 5, 6, 7, 8, 9], leftOut: [] },
  'phil706': { sessions: [1, 2, 3, 4, 5], leftOut: [] },
  'phil707': { sessions: [1, 2, 3, 4, 5, 6, 7], leftOut: [] },
  'phil801': { sessions: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], leftOut: [] },
};

test('the later courses have one question for each objective they review', () => {
  const prompts = fs.readFileSync(path.join(WEB, 'data/review-prompts.ts'), 'utf8');
  const objectives = fs.readFileSync(path.join(WEB, 'data/objectives.ts'), 'utf8');
  for (const [course, { sessions, leftOut }] of Object.entries(COVERAGE)) {
    const re = new RegExp(`^\\s+'(${course}-s\\d+-obj\\d+)':\\s*["']`, 'gm');
    const promptIds = [...prompts.matchAll(re)].map(m => m[1]);
    const objectiveIds = [...objectives.matchAll(new RegExp(`id: '(${course}-s\\d+-obj\\d+)'`, 'g'))].map(m => m[1]);
    assert.equal(new Set(promptIds).size, promptIds.length, `${course}: a question is written twice`);
    for (const id of promptIds) assert.ok(objectiveIds.includes(id), `${id} is not an objective`);
    const expected = objectiveIds.filter(id => sessions.includes(Number(id.match(/-s(\d+)-/)[1])) && !leftOut.includes(id));
    assert.deepEqual([...promptIds].sort(), [...expected].sort(), course);
  }
});

// PHIL 705 has the quiz half only: its multiple choice quizzes are the review
// material. phil705.ts imports its rewrites through the site's '@/' alias,
// which Node cannot resolve, so a copy with that one import pointed at the
// real file is loaded from a temporary folder.
async function loadPhil705() {
  const os = require('node:os');
  const src = fs.readFileSync(path.join(WEB, 'data/phil705.ts'), 'utf8');
  const deepened = pathToFileURL(path.join(WEB, 'data/phil705_deepened.ts')).href;
  const patched = src.replace("from '@/data/phil705_deepened'", `from '${deepened}'`);
  assert.notEqual(patched, src, 'phil705.ts no longer imports its rewrites as expected');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phil705-'));
  const file = path.join(dir, 'phil705.ts');
  fs.writeFileSync(file, patched);
  return import(pathToFileURL(file).href);
}

test('PHIL 705: sessions 1 to 19 each have ten well formed quiz questions to review, the exam none', opts, async () => {
  const P = await loadPhil705();
  const LETTERS = ['A', 'B', 'C', 'D'];
  for (const s of P.PHIL_705_SESSIONS) {
    if (s.isFinalExam) { assert.equal(s.quiz.length, 0, `session ${s.id}`); continue; }
    assert.equal(s.quiz.length, 10, `session ${s.id}`);
    const lesson = P.phil705ToLesson(s);
    s.quiz.forEach((q, i) => {
      assert.equal(q.options.length, 4, `s${s.id} q${i}`);
      q.options.forEach((o, k) => assert.ok(o.startsWith(`${LETTERS[k]}) `), `s${s.id} q${i} option ${k}`));
      assert.ok(LETTERS.includes(q.correct), `s${s.id} q${i} answer`);
      assert.equal(lesson.quiz[i].correct, LETTERS.indexOf(q.correct), `s${s.id} q${i} index`);
    });
  }
  assert.deepEqual(P.PHIL_705_SESSIONS.filter(s => s.quiz.length > 0).map(s => s.id), Array.from({ length: 19 }, (_, i) => i + 1));
});

test('PHIL 705: a quiz carries two earlier questions from different passed sessions', opts, async () => {
  const R = await load();
  const P = await loadPhil705();
  const quizSizes = Object.fromEntries(P.PHIL_705_SESSIONS.map(s => [s.id, s.quiz.length]));
  const picked = R.dueQuestions({
    courseId: 'phil-705',
    quizSizes,
    passed: [passed(1, T0), passed(2, T0), passed(3, T0 + 2 * DAY)],
    reviews: {},
    now: T0 + DAY,
  });
  assert.equal(picked.length, R.QUIZ_REVIEW_COUNT);
  assert.deepEqual(picked.map(q => q.session).sort(), [1, 2]);
  for (const q of picked) {
    assert.match(q.item_id, /^phil-705:s\d+:q\d$/);
    assert.ok(q.index >= 0 && q.index < 10);
  }
  // A right answer moves the question out; a wrong one brings it back at the next quiz.
  const right = R.reviewAfterQuiz(picked[0], undefined, 'correct', T0 + DAY);
  const wrong = R.reviewAfterQuiz(picked[1], undefined, 'incorrect', T0 + DAY);
  assert.equal(Date.parse(right.due_at), T0 + 2 * DAY);
  assert.equal(Date.parse(wrong.due_at), T0 + DAY + 10 * MINUTE);
});
