// The stuck student ladder for the Academy's Socratic Proctor
// (academy/web/src/lib/proctor-ladder.ts): what counts as a sign of being
// stuck, how the help rises one rung at a time, when an objective is marked
// helped, and what an assessment does to it.
//
// The module is plain TypeScript with no imports that run, so Node loads it
// directly (type stripping, Node 22.18 or later). On an older Node the tests
// are skipped.
//
//   cd server && node --test tests/proctor-ladder.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const CAN_LOAD_TS = !!process.features.typescript;
const MODULE = pathToFileURL(path.join(__dirname, '../../academy/web/src/lib/proctor-ladder.ts')).href;
const load = () => import(MODULE);
const opts = { skip: CAN_LOAD_TS ? false : 'this Node cannot load TypeScript directly' };

const HOUR = 60 * 60 * 1000;
const T0 = Date.parse('2026-12-15T15:00:00Z');
const RUBRIC = [
  { id: 'p701-s2-o1', description: 'Explain the dichotomy of control with a case of your own.' },
  { id: 'p701-s2-o2', description: 'Say why an impression is not yet a judgement.' },
];

test('the ladder runs in every Proctor course, and never in a capstone session', opts, async () => {
  const L = await load();
  for (const c of ['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-706', 'phil-707', 'phil-801']) {
    assert.equal(L.ladderEnabled(c), true, c);
  }
  assert.equal(L.ladderEnabled('phil-701', true), false);
  assert.equal(L.ladderEnabled('phil-705'), false);
  assert.equal(L.ladderEnabled(undefined), false);
});

test('a student who says they are stuck is heard; an answer with a doubt in it is not', opts, async () => {
  const L = await load();
  for (const said of [
    "I'm stuck.",
    'I am really stuck',
    'I don’t know',
    'honestly i dont know',
    'No idea.',
    'I have no clue where to start',
    'idk',
    'Can I get a hint?',
    'just tell me',
    "What's the right answer?",
    "I don't understand",
    'I give up',
  ]) assert.equal(L.saysStuck(said), true, said);
  for (const said of [
    'Because the judgement is mine and the event is not.',
    'Epictetus says some things are up to us.',
    'I know the answer: assent.',
    'Yes',
  ]) assert.equal(L.saysStuck(said), false, said);
  const long =
    "I don't know if this is right, but I think the point is that the insult only lands once I agree that " +
    'I have been harmed, and that agreement is the one thing in the whole exchange that belongs to me rather than to him.';
  assert.equal(L.saysStuck(long), false);
});

test('thin replies count in pairs', opts, async () => {
  const L = await load();
  assert.equal(L.stuckSignal(['A full sentence of real reasoning here.', 'Yes']), null);
  assert.equal(L.stuckSignal(['A full sentence of real reasoning here.', 'Yes', 'maybe']), 'thin');
  assert.equal(L.stuckSignal(['Yes', 'maybe', 'ok']), null);
  assert.equal(L.stuckSignal(['Yes', 'maybe', 'ok', 'sure']), 'thin');
  assert.equal(L.stuckSignal(['Yes', 'no idea']), 'said');
  assert.equal(L.stuckSignal(['A real answer with some reasoning in it.'], true), 'button');
  assert.equal(L.stuckSignal([]), null);
});

test('each sign of being stuck climbs one rung, and the fifth is the last', opts, async () => {
  const L = await load();
  let ladder = {};
  const status = {};
  const said = ['First real answer with reasoning in it.'];
  const rungs = [];
  for (let i = 0; i < 7; i++) {
    said.push("I'm stuck.");
    const turn = L.ladderTurn({ rubric: RUBRIC, status, ladder, studentMessages: said, now: T0 + i * 60000 });
    assert.equal(turn.directive.kind, 'rung');
    assert.equal(turn.directive.objective.id, 'p701-s2-o1');
    rungs.push(turn.directive.rung);
    ladder = { ...ladder, [turn.row.objective_id]: turn.row };
  }
  assert.deepEqual(rungs, [1, 2, 3, 4, 5, 5, 5]);
  const row = ladder['p701-s2-o1'];
  assert.equal(row.times_stuck, 1);
  assert.equal(row.highest_rung, 5);
  assert.ok(row.helped_at);
});

test('rungs one and two leave no mark; rung three marks the objective helped', opts, async () => {
  const L = await load();
  let row = L.climb(undefined, 'o', T0);
  assert.equal(row.rung, 1);
  assert.equal(L.isHelped(row), false);
  row = L.climb(row, 'o', T0 + 1000);
  assert.equal(row.rung, 2);
  assert.equal(L.isHelped(row), false);
  row = L.climb(row, 'o', T0 + 2000);
  assert.equal(row.rung, 3);
  assert.equal(L.isHelped(row), true);
});

test('a stuck episode does not carry over to a new sitting', opts, async () => {
  const L = await load();
  let row = L.climb(L.climb(undefined, 'o', T0), 'o', T0 + 1000);
  assert.equal(L.liveRung(row, T0 + HOUR), 2);
  assert.equal(L.liveRung(row, T0 + 7 * HOUR), 0);
  row = L.climb(row, 'o', T0 + 7 * HOUR);
  assert.equal(row.rung, 1);
  assert.equal(row.times_stuck, 2);
  assert.equal(row.highest_rung, 2);
});

test('the help goes to the objective being climbed, then the one asked about, then the least shown', opts, async () => {
  const L = await load();
  const status = { 'p701-s2-o1': { status: 'partial' }, 'p701-s2-o2': { status: 'not_demonstrated' } };
  assert.equal(L.focusObjective(RUBRIC, status, {}, T0).id, 'p701-s2-o2');
  assert.equal(L.focusObjective(RUBRIC, status, {}, T0, 'p701-s2-o1').id, 'p701-s2-o1');
  assert.equal(L.focusObjective(RUBRIC, status, {}, T0, null, 'p701-s2-o1').id, 'p701-s2-o1');
  const ladder = { 'p701-s2-o2': L.climb(undefined, 'p701-s2-o2', T0) };
  assert.equal(L.focusObjective(RUBRIC, status, ladder, T0 + 1000, 'p701-s2-o1').id, 'p701-s2-o2');
  const done = { 'p701-s2-o1': { status: 'demonstrated' }, 'p701-s2-o2': { status: 'demonstrated' } };
  assert.equal(L.focusObjective(RUBRIC, done, {}, T0), null);
  assert.equal(L.ladderTurn({ rubric: RUBRIC, status: done, ladder: {}, studentMessages: ["I'm stuck"], now: T0 }).directive, null);
});

test('an ordinary answer leaves the Proctor alone', opts, async () => {
  const L = await load();
  const turn = L.ladderTurn({
    rubric: RUBRIC, status: {}, ladder: {},
    studentMessages: ['The event is outside me, but what I make of it is mine to settle.'], now: T0,
  });
  assert.deepEqual(turn, { directive: null, row: null, signal: null });
});

test('after heavy help, the new case is posed at the next sitting and only once', opts, async () => {
  const L = await load();
  let row;
  for (let i = 0; i < 3; i++) row = L.climb(row, 'p701-s2-o1', T0 + i * 1000);
  const ladder = { 'p701-s2-o1': row };
  const answer = ['Here is a considered answer in my own words.'];
  const sameSitting = L.ladderTurn({ rubric: RUBRIC, status: {}, ladder, studentMessages: answer, now: T0 + HOUR });
  assert.equal(sameSitting.directive, null);
  const next = L.ladderTurn({ rubric: RUBRIC, status: {}, ladder, studentMessages: answer, now: T0 + 8 * HOUR });
  assert.equal(next.directive.kind, 'recheck');
  assert.deepEqual(L.markFor(next.directive), { objective: 'p701-s2-o1', recheck: true });
  assert.ok(next.row.recheck_asked_at);
  const again = L.ladderTurn({
    rubric: RUBRIC, status: {}, ladder: { 'p701-s2-o1': next.row }, studentMessages: answer, now: T0 + 9 * HOUR,
  });
  assert.equal(again.directive, null);
});

test('the Evaluator is told which objectives were helped and where the new case began', opts, async () => {
  const L = await load();
  let row;
  for (let i = 0; i < 3; i++) row = L.climb(row, 'p701-s2-o1', T0 + i * 1000);
  const plain = [
    { role: 'assistant', content: 'Q' },
    { role: 'user', content: 'A' },
  ];
  assert.deepEqual(L.helpedForEvaluation(RUBRIC, { 'p701-s2-o1': row }, plain), [
    { objective_id: 'p701-s2-o1', recheckFromTurn: null },
  ]);
  const withCase = [
    ...plain,
    { role: 'assistant', content: 'New case', ladder: { objective: 'p701-s2-o1', recheck: true } },
    { role: 'user', content: 'Worked alone' },
  ];
  const asked = { ...row, recheck_asked_at: new Date(T0 + 8 * HOUR).toISOString() };
  assert.deepEqual(L.helpedForEvaluation(RUBRIC, { 'p701-s2-o1': asked }, withCase), [
    { objective_id: 'p701-s2-o1', recheckFromTurn: 2 },
  ]);
  // The new case was posed before the part of the thread that is sent.
  assert.deepEqual(L.helpedForEvaluation(RUBRIC, { 'p701-s2-o1': asked }, plain), [
    { objective_id: 'p701-s2-o1', recheckFromTurn: 0 },
  ]);
  const passed = { ...asked, recheck_passed_at: new Date(T0 + 9 * HOUR).toISOString() };
  assert.deepEqual(L.helpedForEvaluation(RUBRIC, { 'p701-s2-o1': passed }, withCase), []);
});

test('an assessment that finds the objective shown ends the episode and settles the helped mark', opts, async () => {
  const L = await load();
  let row;
  for (let i = 0; i < 3; i++) row = L.climb(row, 'p701-s2-o1', T0 + i * 1000);
  row = { ...row, recheck_asked_at: new Date(T0 + 8 * HOUR).toISOString() };
  const [saved] = L.ladderAfterAssessment({
    rubric: RUBRIC,
    prior: { 'p701-s2-o1': { status: 'partial' } },
    result: { 'p701-s2-o1': { status: 'demonstrated' }, 'p701-s2-o2': { status: 'not_demonstrated' } },
    ladder: { 'p701-s2-o1': row },
    messages: [],
    now: T0 + 9 * HOUR,
  });
  assert.equal(saved.rung, 0);
  assert.ok(saved.recheck_passed_at);
  assert.equal(L.isHelped(saved), false);
  assert.equal(L.helpedLabel(saved, 'demonstrated'), null);
});

test('two assessments running with a direct question unanswered raise the help one rung', opts, async () => {
  const L = await load();
  const asked = at => [{ role: 'assistant', content: 'Direct question', timestamp: at, ladder: { objective: 'p701-s2-o2', target: true } }];
  const open = { 'p701-s2-o1': { status: 'not_demonstrated' }, 'p701-s2-o2': { status: 'not_demonstrated' } };
  let ladder = {};
  let changed = L.ladderAfterAssessment({ rubric: RUBRIC, prior: open, result: open, ladder, messages: asked(T0 + 1000), now: T0 + 2000 });
  assert.equal(changed.length, 1);
  assert.equal(changed[0].objective_id, 'p701-s2-o2');
  assert.equal(changed[0].open_assessments, 1);
  assert.equal(changed[0].rung, 0);
  ladder = { 'p701-s2-o2': changed[0] };
  // Asked about before the last assessment only: nothing new to count.
  assert.deepEqual(
    L.ladderAfterAssessment({ rubric: RUBRIC, prior: open, result: open, ladder, messages: asked(T0 + 1000), now: T0 + 3000 }),
    [],
  );
  changed = L.ladderAfterAssessment({ rubric: RUBRIC, prior: open, result: open, ladder, messages: asked(T0 + 4000), now: T0 + 5000 });
  assert.equal(changed[0].rung, 1);
  assert.equal(changed[0].rung_pending, true);
  assert.equal(changed[0].open_assessments, 0);
  ladder = { 'p701-s2-o2': changed[0] };
  // The raised rung is used by the next reply, whatever the student wrote.
  const turn = L.ladderTurn({
    rubric: RUBRIC, status: open, ladder,
    studentMessages: ['A longer reply that is not a sign of being stuck at all.'], now: T0 + 6000,
  });
  assert.equal(turn.signal, 'assessment');
  assert.equal(turn.directive.rung, 1);
  assert.equal(turn.directive.objective.id, 'p701-s2-o2');
  assert.equal(turn.row.rung_pending, false);
  // And it is not skipped when the student also says they are stuck.
  const stuck = L.ladderTurn({ rubric: RUBRIC, status: open, ladder, studentMessages: ["I'm stuck"], now: T0 + 6000 });
  assert.equal(stuck.directive.rung, 1);
});

test('an objective that moves up ends its stuck episode', opts, async () => {
  const L = await load();
  const row = L.climb(L.climb(undefined, 'p701-s2-o1', T0), 'p701-s2-o1', T0 + 1000);
  const [saved] = L.ladderAfterAssessment({
    rubric: RUBRIC,
    prior: { 'p701-s2-o1': { status: 'not_demonstrated' } },
    result: { 'p701-s2-o1': { status: 'partial' } },
    ladder: { 'p701-s2-o1': row },
    messages: [],
    now: T0 + 2000,
  });
  assert.equal(saved.rung, 0);
  assert.equal(saved.highest_rung, 2);
});

test('no rung tells the Proctor to give the answer, and each names its objective', opts, async () => {
  const L = await load();
  const objective = RUBRIC[0];
  const pointers = { parts: ['Part 2: What Is Up to Us'], readings: ['Epictetus, Enchiridion 1'] };
  for (let rung = 1; rung <= 5; rung++) {
    const text = L.ladderParagraph({ kind: 'rung', rung, objective, note: 'Gave no case.' }, pointers);
    assert.ok(text.includes(objective.description), `rung ${rung} names the objective`);
    assert.ok(text.includes('Gave no case.'), `rung ${rung} carries the assessment's note`);
    assert.ok(!/\b(tell|give|state|reveal) (them|the student) the answer\b/i.test(text), `rung ${rung} never says to tell`);
    assert.ok(text.includes('Do not mention steps of help'), `rung ${rung} stays quiet about the ladder`);
  }
  const two = L.ladderParagraph({ kind: 'rung', rung: 2, objective }, pointers);
  assert.ok(two.includes('Part 2: What Is Up to Us'));
  assert.ok(two.includes('Epictetus, Enchiridion 1'));
  const three = L.ladderParagraph({ kind: 'rung', rung: 3, objective }, pointers);
  assert.ok(three.includes('different case'));
  assert.ok(three.includes('Do not draw the conclusion for the original question'));
  const four = L.ladderParagraph({ kind: 'rung', rung: 4, objective }, pointers);
  assert.ok(four.includes('exactly two answers'));
  const five = L.ladderParagraph({ kind: 'rung', rung: 5, objective }, pointers);
  assert.ok(five.includes('Do not give the answer here either'));
  assert.ok(five.includes('Part 2: What Is Up to Us'));
  assert.ok(!five.includes('Epictetus, Enchiridion 1'));
  const recheck = L.ladderParagraph({ kind: 'recheck', objective });
  assert.ok(recheck.includes('one new concrete case'));
  assert.ok(recheck.includes('Give no hint'));
});

test('the student sees what a helped objective still needs', opts, async () => {
  const L = await load();
  let row;
  for (let i = 0; i < 3; i++) row = L.climb(row, 'o', T0 + i * 1000);
  assert.match(L.helpedLabel(row, 'partial'), /next sitting/);
  assert.match(L.helpedLabel({ ...row, recheck_asked_at: new Date(T0).toISOString() }, 'partial'), /new case is open/);
  assert.equal(L.helpedLabel(L.climb(undefined, 'o', T0), 'partial'), null);
  assert.equal(L.helpedLabel(undefined, 'partial'), null);
});

test('a helped objective counts only on what the student said after the new case', opts, async () => {
  const L = await load();
  const norm = s => s.toLowerCase().replace(/[.,;:!?"'()-]/g, ' ').replace(/\s+/g, ' ').trim();
  const transcript = [
    { role: 'assistant', content: 'Worked case, then the original question handed back.' },
    { role: 'user', content: 'The insult harms me only if I agree that it does.' },
    { role: 'assistant', content: 'A new case: your train is cancelled.' },
    { role: 'user', content: 'The cancellation is not mine to settle, but whether I call it a disaster is.' },
  ];
  const early = ['The insult harms me only if I agree that it does.'];
  const late = ['whether I call it a disaster is'];
  assert.equal(L.shownAfterHelp(early, transcript, null, norm), false, 'no new case posed');
  assert.equal(L.shownAfterHelp(early, transcript, 2, norm), false, 'quote is from before the new case');
  assert.equal(L.shownAfterHelp(late, transcript, 2, norm), true);
  assert.equal(L.shownAfterHelp([...early, ...late], transcript, 2, norm), true);
  assert.equal(L.shownAfterHelp(late, transcript, 3, norm), false, 'nothing said after the last turn');
  assert.equal(L.shownAfterHelp(['is'], transcript, 2, norm), false, 'a quote too short to mean anything');
});
