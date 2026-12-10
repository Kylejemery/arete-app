// server/seminar/jobs.js
//
// Seminar Builder agent runs, kept in the database (seminar_jobs) so a run
// outlives the server process that started it. Before this, jobs lived in a
// Map in memory: on Dec 10 a redeploy at 2:48 PM ET removed the container
// and all ten SEM 801 Generate runs died with nothing saved.
//
// How a run survives a restart:
//
//   lease       The server running a job owns its row (owner) and writes
//               heartbeat_at every HEARTBEAT_MS. Every write it makes is
//               conditional on still owning the row, so a server that has
//               lost the row stops at its next write instead of saving.
//   checkpoint  The runner saves what it has paid for (the outline, each
//               draft and its problems, the passing draft) into the row as
//               it goes. A resumed run starts from the checkpoint, so only
//               the model call that was in flight at the restart is repeated.
//   run_id      A fresh id per start. The rows a run saves (the transcript,
//               the questions) carry it, so a resumed run finds what an
//               earlier life of the same run already saved and never saves
//               it twice.
//   sweep       Every SWEEP_MS each server looks for running jobs whose
//               heartbeat is older than STALE_MS and claims them with an
//               update matched on the owner and heartbeat it saw, so only
//               one server wins. During a Railway redeploy the old container
//               keeps its heartbeat until it is stopped, and the new one
//               takes the run over once that heartbeat goes stale.
//
// A run resumes at most MAX_RESUMES times; after that, or for a kind that
// does not resume (the syllabus proposal, one long call), it is marked
// interrupted and the builder says to press the button again.
//
// The store takes the Supabase client and a clock as options, so the tests
// run on fakes.

const crypto = require('crypto');
const os = require('os');

const TABLE = 'seminar_jobs';
const HEARTBEAT_MS = 15_000;
const STALE_MS = 90_000;
const SWEEP_MS = 30_000;
const MAX_RESUMES = 3;

class LeaseLost extends Error {
  constructor(key) {
    super(`job ${key} is now held by another server`);
    this.name = 'LeaseLost';
  }
}

const defaultOwner = () =>
  `${process.env.RAILWAY_DEPLOYMENT_ID || os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`;

// What the builder polls: the same shape the in-memory jobs had, where a
// finished run's result is merged in (status saved / failed_verification).
function view(row) {
  if (!row) return null;
  const base = {
    key: row.key,
    kind: row.kind,
    stage: row.stage,
    started_at: row.started_at,
    finished_at: row.finished_at || undefined,
    resumes: row.resumes || 0,
  };
  if (row.status === 'done') return { ...base, ...(row.result || {}), status: row.result?.status || 'done' };
  if (row.status === 'error' || row.status === 'interrupted') return { ...base, status: row.status, error: row.error };
  return { ...base, status: 'running' };
}

/**
 * @param {object} o
 * @param {() => object} o.db                 Supabase client (a function, so it can be lazy)
 * @param {Record<string, (ctl) => Promise<object>>} o.runners  by job kind
 * @param {string[]} [o.resumable]            kinds that resume after a restart
 * @param {string} [o.owner]                  this server's lease name
 * @param {() => number} [o.now]
 */
function createJobStore({
  db,
  runners,
  resumable = [],
  owner = defaultOwner(),
  now = () => Date.now(),
  log = console,
  heartbeatMs = HEARTBEAT_MS,
  staleMs = STALE_MS,
  sweepMs = SWEEP_MS,
  maxResumes = MAX_RESUMES,
} = {}) {
  const live = new Map();
  const iso = () => new Date(now()).toISOString();
  let sweeper = null;

  async function q(promise, what) {
    const { data, error } = await promise;
    if (error) throw new Error(`${what}: ${error.message}`);
    return data;
  }

  async function get(key) {
    const rows = await q(db().from(TABLE).select('*').eq('key', key).limit(1), 'read job');
    return rows[0] || null;
  }

  // Run a claimed row on this server until it finishes or its lease is lost.
  function run(row) {
    const { key, run_id: runId } = row;
    let checkpoint = row.checkpoint || {};
    let lost = false;

    async function write(patch) {
      if (lost) throw new LeaseLost(key);
      const rows = await q(
        db().from(TABLE).update({ ...patch, heartbeat_at: iso() })
          .eq('key', key).eq('run_id', runId).eq('owner', owner).eq('status', 'running')
          .select('key'),
        'write job'
      );
      if (!rows.length) { lost = true; throw new LeaseLost(key); }
    }

    const ctl = {
      key,
      runId,
      params: row.params || {},
      resumes: row.resumes || 0,
      get checkpoint() { return checkpoint; },
      // Progress only; a failed stage write never stops the run.
      stage: s => { write({ stage: s }).catch(() => {}); },
      // Record paid-for work; throws LeaseLost if another server has the run.
      save: async patch => { checkpoint = { ...checkpoint, ...patch }; await write({ checkpoint }); },
      // Call right before saving anything outside the job row.
      guard: () => write({}),
    };

    const timer = setInterval(() => {
      write({}).catch(err => {
        if (!(err instanceof LeaseLost)) log.warn(`[seminar] heartbeat for ${key}:`, err.message);
      });
    }, heartbeatMs);
    if (timer.unref) timer.unref();
    live.set(key, runId);

    const finish = patch => q(
      db().from(TABLE).update({ ...patch, heartbeat_at: iso(), finished_at: iso() })
        .eq('key', key).eq('run_id', runId).eq('owner', owner).eq('status', 'running')
        .select('key'),
      'finish job'
    );

    return Promise.resolve()
      .then(() => runners[row.kind](ctl))
      .then(result => finish({ status: 'done', stage: 'done', result: result || {} }))
      .catch(err => {
        if (lost || err instanceof LeaseLost) {
          log.warn(`[seminar] job ${key}: another server took the run over; this one stopped`);
          return null;
        }
        log.error(`[seminar] job ${key} failed:`, err.message);
        return finish({ status: 'error', stage: 'error', error: err.message });
      })
      .catch(err => log.error(`[seminar] job ${key}: could not record the outcome:`, err.message))
      .finally(() => {
        clearInterval(timer);
        if (live.get(key) === runId) live.delete(key);
      });
  }

  /**
   * Start a run under key, unless one is already running.
   * @returns {Promise<{busy: boolean, job: object, done?: Promise}>}
   */
  async function start(key, kind, params = {}, { startedBy = null } = {}) {
    if (!runners[kind]) throw new Error(`no runner for ${kind}`);
    const row = {
      key, kind, params,
      status: 'running', stage: 'starting',
      checkpoint: {}, result: null, error: null,
      run_id: crypto.randomUUID(),
      owner, heartbeat_at: iso(), resumes: 0,
      started_at: iso(), finished_at: null, started_by: startedBy,
    };
    const existing = await get(key);
    let claimed = null;
    if (!existing) {
      const { data, error } = await db().from(TABLE).insert(row).select();
      if (error) {
        if (/duplicate|unique/i.test(error.message)) return { busy: true, job: view(await get(key)) };
        throw new Error(`start job: ${error.message}`);
      }
      claimed = data[0];
    } else {
      if (existing.status === 'running') return { busy: true, job: view(existing) };
      // Conditional, so two clicks at once start one run.
      const data = await q(
        db().from(TABLE).update(row).eq('key', key).eq('run_id', existing.run_id).neq('status', 'running').select(),
        'start job'
      );
      if (!data.length) return { busy: true, job: view(await get(key)) };
      claimed = data[0];
    }
    const done = run(claimed);
    return { busy: false, job: view(claimed), done };
  }

  async function busy(key) {
    return (await get(key))?.status === 'running';
  }

  // Take over runs whose server stopped heartbeating.
  async function sweep() {
    const cutoff = new Date(now() - staleMs).toISOString();
    const stale = await q(
      db().from(TABLE).select('*').eq('status', 'running').lt('heartbeat_at', cutoff),
      'stale jobs'
    );
    const resumed = [];
    for (const row of stale) {
      if (live.has(row.key)) continue;
      const seen = db().from(TABLE);
      const match = qb => qb.eq('key', row.key).eq('run_id', row.run_id).eq('owner', row.owner)
        .eq('heartbeat_at', row.heartbeat_at).eq('status', 'running');
      if (!resumable.includes(row.kind) || !runners[row.kind] || (row.resumes || 0) >= maxResumes) {
        const why = resumable.includes(row.kind)
          ? `The server restarted ${row.resumes || 0} times during this run, so it was stopped. Press the button again.`
          : 'The server restarted during this run. Press the button again.';
        await q(match(seen.update({ status: 'interrupted', stage: 'interrupted', error: why, finished_at: iso() })).select('key'), 'mark interrupted');
        log.warn(`[seminar] job ${row.key} interrupted by a restart`);
        continue;
      }
      const won = await q(
        match(seen.update({ owner, heartbeat_at: iso(), resumes: (row.resumes || 0) + 1, stage: 'resuming' })).select(),
        'claim job'
      );
      if (!won.length) continue;
      log.log(`[seminar] resuming job ${row.key} (${row.kind}) after a restart`);
      resumed.push({ key: row.key, done: run(won[0]) });
    }
    return resumed;
  }

  function startSweeper() {
    if (sweeper) return;
    const tick = () => sweep().catch(err => log.warn('[seminar] job sweep:', err.message));
    const first = setTimeout(tick, 5_000);
    if (first.unref) first.unref();
    sweeper = setInterval(tick, sweepMs);
    if (sweeper.unref) sweeper.unref();
  }

  function stopSweeper() {
    if (sweeper) clearInterval(sweeper);
    sweeper = null;
  }

  return { start, get, view, busy, sweep, startSweeper, stopSweeper, owner };
}

// Generate all: which units of a course get a run. A unit with an approved
// transcript, or a draft still waiting for Kyle's review, is left alone so
// nothing is paid for twice; so is a unit already running.
function planGenerateAll(units, transcripts, runningKeys) {
  const byUnit = new Map();
  for (const t of transcripts) {
    const s = byUnit.get(t.unit_id) || new Set();
    s.add(t.review_status);
    byUnit.set(t.unit_id, s);
  }
  const running = new Set(runningKeys);
  const start = [];
  const skipped = [];
  for (const u of [...units].sort((a, b) => a.unit_number - b.unit_number)) {
    const s = byUnit.get(u.id) || new Set();
    if (running.has(u.id)) skipped.push({ unit_id: u.id, unit_number: u.unit_number, reason: 'already running' });
    else if (s.has('approved')) skipped.push({ unit_id: u.id, unit_number: u.unit_number, reason: 'has an approved transcript' });
    else if (s.has('draft')) skipped.push({ unit_id: u.id, unit_number: u.unit_number, reason: 'has a draft waiting for review' });
    else start.push(u);
  }
  return { start, skipped };
}

module.exports = { createJobStore, planGenerateAll, view, LeaseLost, HEARTBEAT_MS, STALE_MS, SWEEP_MS, MAX_RESUMES };
