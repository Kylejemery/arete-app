// The door on the Academy's Opus routes (server/lib/academy-guard.js): no
// token, a bad token and a locked account are refused; a member's turns are
// counted per UTC day by standing; an opening Proctor turn gets a stage
// direction in front of it for the Messages API.
//
//   cd server && node --test tests/academy-guard.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ACADEMY_DAILY_LIMITS,
  OPENING_STAGE_DIRECTION,
  createAcademyGuard,
  withLeadingUserTurn,
} = require('../lib/academy-guard');

const TOKENS = { 'good-free': 'u-free', 'good-premium': 'u-premium', 'good-locked': 'u-locked' };
const STANDING = {
  'u-free': { tier: 'free', locked: false },
  'u-premium': { tier: 'premium', locked: false },
  'u-locked': { tier: 'free', locked: true },
};

function guard(extra = {}) {
  let t = Date.parse('2026-12-10T20:00:00Z');
  const clock = { now: () => t, tick: ms => { t += ms; } };
  const g = createAcademyGuard({
    verifyToken: async token => TOKENS[token] ?? null,
    lookupStanding: async id => STANDING[id],
    now: clock.now,
    ...extra,
  });
  return { g, clock };
}

const req = token => ({ headers: token ? { authorization: `Bearer ${token}` } : {} });

test('no bearer token is refused with 401', async () => {
  const { g } = guard();
  const r = await g.check(req(null));
  assert.equal(r.ok, false);
  assert.equal(r.status, 401);
  assert.equal(r.body.reason, 'missing_bearer_token');
});

test('a user id in the body does not stand in for a token', async () => {
  const { g } = guard();
  const r = await g.check({ headers: {}, body: { userId: 'u-premium', user_id: 'u-premium' } });
  assert.equal(r.status, 401);
});

test('a token Supabase does not recognise is refused with 401', async () => {
  const { g } = guard();
  const r = await g.check(req('forged'));
  assert.equal(r.status, 401);
  assert.equal(r.body.reason, 'invalid_token');
});

test('a token check that throws is a refusal, not a pass', async () => {
  const { g } = guard({ verifyToken: async () => { throw new Error('network'); } });
  const r = await g.check(req('good-free'));
  assert.equal(r.status, 401);
});

test('a locked account is refused with 403', async () => {
  const { g } = guard();
  const r = await g.check(req('good-locked'));
  assert.equal(r.status, 403);
  assert.equal(r.body.error, 'account_locked');
});

test('a signed-in member passes with their verified id and standing', async () => {
  const { g } = guard();
  const r = await g.check(req('good-premium'));
  assert.deepEqual(r, { ok: true, userId: 'u-premium', tier: 'premium' });
});

test('free members are capped at the free limit, then refused with 429', async () => {
  const { g } = guard();
  const limit = ACADEMY_DAILY_LIMITS.free;
  for (let i = 0; i < limit; i++) assert.equal((await g.check(req('good-free'))).ok, true);
  const over = await g.check(req('good-free'));
  assert.equal(over.status, 429);
  assert.equal(over.body.error, 'academy_daily_limit');
  assert.equal(over.body.limit, limit);
});

test('premium members get the larger limit', async () => {
  const { g } = guard();
  for (let i = 0; i < ACADEMY_DAILY_LIMITS.free + 1; i++) {
    assert.equal((await g.check(req('good-premium'))).ok, true);
  }
});

test('the count starts again on the next UTC day', async () => {
  const { g, clock } = guard({ limits: { free: 2, premium: 2, pro: null } });
  await g.check(req('good-free'));
  await g.check(req('good-free'));
  assert.equal((await g.check(req('good-free'))).status, 429);
  clock.tick(4 * 60 * 60 * 1000); // 8 PM UTC + 4 h = past midnight UTC
  assert.equal((await g.check(req('good-free'))).ok, true);
});

test('count: false checks the member without spending a turn', async () => {
  const { g } = guard({ limits: { free: 1, premium: 1, pro: null } });
  for (let i = 0; i < 5; i++) assert.equal((await g.check(req('good-free'), { count: false })).ok, true);
  assert.equal((await g.check(req('good-free'))).ok, true);
  assert.equal((await g.check(req('good-free'))).status, 429);
});

test('a failed profile read counts as free standing', async () => {
  const { g } = guard({ lookupStanding: async () => { throw new Error('db'); } });
  const r = await g.check(req('good-premium'));
  assert.deepEqual(r, { ok: true, userId: 'u-premium', tier: 'free' });
});

test('an opening Proctor turn gets a user stage direction in front of it', () => {
  const thread = [
    { role: 'assistant', content: 'What brought you to Stoicism?' },
    { role: 'user', content: 'A bad year.' },
  ];
  const out = withLeadingUserTurn(thread);
  assert.equal(out.length, 3);
  assert.deepEqual(out[0], { role: 'user', content: OPENING_STAGE_DIRECTION });
  assert.deepEqual(out.slice(1), thread);
});

test('a thread that starts with the student is sent unchanged', () => {
  const thread = [{ role: 'user', content: 'Hello' }];
  assert.equal(withLeadingUserTurn(thread), thread);
  assert.deepEqual(withLeadingUserTurn([]), []);
});
