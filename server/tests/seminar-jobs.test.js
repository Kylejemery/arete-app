// Seminar Builder runs that survive a restart (server/seminar/jobs.js), on
// an in-memory database and a hand-wound clock: one run per key, the lease,
// a stale run taken over by another server from its checkpoint, and the
// Generate all plan.
//
//   cd server && node --test tests/seminar-jobs.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const { createJobStore, planGenerateAll } = require('../seminar/jobs');
const { fakeDb } = require('./helpers/fake-supabase');

const quiet = { log() {}, warn() {}, error() {} };

function clock(start = Date.parse('2026-12-10T19:46:00Z')) {
  let t = start;
  return { now: () => t, tick: ms => { t += ms; } };
}

function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}

function store(tables, runners, extra = {}) {
  const db = fakeDb(tables);
  return createJobStore({ db: () => db, runners, resumable: ['generate'], log: quiet, heartbeatMs: 1e9, ...extra });
}

test('a run is kept in the table and its result is what the builder polls', async () => {
  const tables = { seminar_jobs: [] };
  const c = clock();
  const s = store(tables, { generate: async ctl => ({ status: 'saved', version: 1, questions: 5, unit: ctl.params.unitId }) }, { now: c.now, owner: 'A' });
  const out = await s.start('u1', 'generate', { unitId: 'u1' });
  assert.equal(out.busy, false);
  assert.equal(out.job.status, 'running');
  await out.done;
  const job = s.view(await s.get('u1'));
  assert.equal(job.status, 'saved');
  assert.equal(job.version, 1);
  assert.equal(job.questions, 5);
  assert.equal(job.unit, 'u1');
  assert.equal(tables.seminar_jobs.length, 1);
});

test('a second start while a run is going is refused; once it ends, a new run starts with a new run id', async () => {
  const tables = { seminar_jobs: [] };
  const gate = deferred();
  const s = store(tables, { generate: () => gate.promise.then(() => ({ status: 'saved' })) }, { owner: 'A' });
  const first = await s.start('u1', 'generate', {});
  const second = await s.start('u1', 'generate', {});
  assert.equal(second.busy, true);
  const runId = tables.seminar_jobs[0].run_id;
  gate.resolve();
  await first.done;
  const third = await s.start('u1', 'generate', {});
  assert.equal(third.busy, false);
  assert.notEqual(tables.seminar_jobs[0].run_id, runId);
  await third.done;
});

test('a failed run is recorded as an error', async () => {
  const tables = { seminar_jobs: [] };
  const s = store(tables, { generate: async () => { throw new Error('model overloaded'); } }, { owner: 'A' });
  await (await s.start('u1', 'generate', {})).done;
  const job = s.view(await s.get('u1'));
  assert.equal(job.status, 'error');
  assert.equal(job.error, 'model overloaded');
});

test('a running job whose heartbeat is fresh is left to its server', async () => {
  const tables = { seminar_jobs: [] };
  const c = clock();
  const a = store(tables, { generate: () => new Promise(() => {}) }, { now: c.now, owner: 'A' });
  await a.start('u1', 'generate', {});
  const ran = [];
  const b = store(tables, { generate: async ctl => { ran.push(ctl); return {}; } }, { now: c.now, owner: 'B' });
  c.tick(30_000);
  assert.deepEqual(await b.sweep(), []);
  assert.equal(ran.length, 0);
  assert.equal(tables.seminar_jobs[0].owner, 'A');
});

test('after a restart the new server takes the run over from its checkpoint, and the old server stops at its next write', async () => {
  const tables = { seminar_jobs: [] };
  const c = clock();
  // Server A: pays for the outline and one draft, then is stopped mid-call.
  const hang = deferred();
  const a = store(tables, {
    generate: async ctl => {
      await ctl.save({ transcript: { outline: 'O', attempts: 1, previous: { problems: ['dash'] } } });
      await hang.promise;
      await ctl.guard();
      throw new Error('should not reach a save');
    },
  }, { now: c.now, owner: 'A' });
  const aRun = await a.start('u1', 'generate', { unitId: 'u1', notes: 'n' });

  // Server B boots; once A's heartbeat is older than 90 seconds it claims the run.
  c.tick(95_000);
  const seen = [];
  const b = store(tables, {
    generate: async ctl => {
      seen.push({ checkpoint: ctl.checkpoint, params: ctl.params, runId: ctl.runId, resumes: ctl.resumes });
      return { status: 'saved', version: 1 };
    },
  }, { now: c.now, owner: 'B' });
  const resumed = await b.sweep();
  assert.equal(resumed.length, 1);
  await resumed[0].done;

  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].checkpoint, { transcript: { outline: 'O', attempts: 1, previous: { problems: ['dash'] } } });
  assert.deepEqual(seen[0].params, { unitId: 'u1', notes: 'n' });
  assert.equal(seen[0].runId, tables.seminar_jobs[0].run_id, 'the same run id, so saved rows are recognised');
  assert.equal(seen[0].resumes, 1);
  assert.equal(b.view(await b.get('u1')).status, 'saved');

  // A wakes up (it was never really stopped): its lease check fails and it records nothing.
  hang.resolve();
  await aRun.done;
  const row = tables.seminar_jobs[0];
  assert.equal(row.owner, 'B');
  assert.equal(row.status, 'done');
  assert.equal(row.result.status, 'saved');
});

test('two servers sweeping the same stale run: only one takes it', async () => {
  const tables = { seminar_jobs: [] };
  const c = clock();
  const a = store(tables, { generate: () => new Promise(() => {}) }, { now: c.now, owner: 'A' });
  await a.start('u1', 'generate', {});
  c.tick(120_000);
  let runs = 0;
  const runner = { generate: () => { runs++; return new Promise(() => {}); } };
  const b = store(tables, runner, { now: c.now, owner: 'B' });
  const d = store(tables, runner, { now: c.now, owner: 'D' });
  const [rb, rd] = [await b.sweep(), await d.sweep()];
  assert.equal(rb.length + rd.length, 1);
  assert.equal(runs, 1);
  assert.equal(tables.seminar_jobs[0].owner, 'B');
});

test('a kind that does not resume, or a run that keeps dying, is marked interrupted', async () => {
  const tables = { seminar_jobs: [] };
  const c = clock();
  const a = store(tables, { syllabus: () => new Promise(() => {}), generate: () => new Promise(() => {}) }, { now: c.now, owner: 'A' });
  await a.start('course:sem-801', 'syllabus', { courseId: 'sem-801' });
  await a.start('u9', 'generate', {});
  tables.seminar_jobs.find(r => r.key === 'u9').resumes = 3;
  c.tick(100_000);
  let runs = 0;
  const b = store(tables, { syllabus: async () => { runs++; }, generate: async () => { runs++; } }, { now: c.now, owner: 'B' });
  assert.deepEqual(await b.sweep(), []);
  assert.equal(runs, 0);
  const syl = b.view(await b.get('course:sem-801'));
  assert.equal(syl.status, 'interrupted');
  assert.match(syl.error, /Press the button again/);
  const gen = b.view(await b.get('u9'));
  assert.equal(gen.status, 'interrupted');
  assert.match(gen.error, /restarted 3 times/);
  // An interrupted unit can be started again.
  assert.equal((await b.start('u9', 'generate', {})).busy, false);
});

test('Generate all plans a run for each unit with nothing approved and no draft waiting', () => {
  const units = [
    { id: 'u3', unit_number: 3 }, { id: 'u1', unit_number: 1 }, { id: 'u2', unit_number: 2 },
    { id: 'u4', unit_number: 4 }, { id: 'u5', unit_number: 5 },
  ];
  const transcripts = [
    { unit_id: 'u1', review_status: 'approved' }, { unit_id: 'u1', review_status: 'rejected' },
    { unit_id: 'u2', review_status: 'draft' },
    { unit_id: 'u4', review_status: 'rejected' },
  ];
  const plan = planGenerateAll(units, transcripts, ['u5']);
  assert.deepEqual(plan.start.map(u => u.id), ['u3', 'u4']);
  assert.deepEqual(plan.skipped.map(s => [s.unit_number, s.reason]), [
    [1, 'has an approved transcript'],
    [2, 'has a draft waiting for review'],
    [5, 'already running'],
  ]);
});
