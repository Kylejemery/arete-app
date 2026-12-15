'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildAlertEmail, buildAlertPush, sweepAgoraReports } = require('../lib/agora-report-alerts');

// Just enough of the Supabase chain for the sweep: select/update with eq, is,
// in, order, limit. `.is(k, null)` matches NULL or missing.
function fakeDb(tables) {
  function query(table) {
    const filters = []; let op = 'select'; let payload = null; let lim = null; let order = null;
    const q = {
      select() { return q; },
      eq(k, v) { filters.push(r => r[k] === v); return q; },
      is(k, v) { filters.push(r => (r[k] ?? null) === v); return q; },
      in(k, vs) { filters.push(r => vs.includes(r[k])); return q; },
      order(k, { ascending }) { order = { k, ascending }; return q; },
      limit(n) { lim = n; return q; },
      update(row) { op = 'update'; payload = row; return q; },
      then(resolve) {
        const rows = tables[table] || [];
        let out = rows.filter(r => filters.every(f => f(r)));
        if (op === 'update') out.forEach(r => Object.assign(r, payload));
        if (order) out = [...out].sort((a, b) => (a[order.k] < b[order.k] ? -1 : 1) * (order.ascending ? 1 : -1));
        if (lim != null) out = out.slice(0, lim);
        resolve({ data: out.map(r => ({ ...r })), error: null });
      },
    };
    return q;
  }
  return { from: query };
}

const report = (over = {}) => ({
  id: 'r1', target: 'comment', reason: 'harassment', details: 'Personal attack',
  reported_name: 'Marcus', essay_title: 'On Anger', excerpt: 'You are a fool.',
  created_at: '2026-12-15T10:00:00Z', alerted_at: null, ...over,
});

function deps(tables, { sendFails = false } = {}) {
  const emails = []; const pushes = [];
  return {
    emails, pushes,
    supabase: fakeDb(tables),
    resend: { emails: { send: async m => { if (sendFails) throw new Error('down'); emails.push(m); } } },
    fromEmail: 'Arete <noreply@example.com>',
    toEmail: 'editor@example.com',
    reviewUrl: 'https://app.example.com/agora/review',
    expo: { sendPushNotificationsAsync: async msgs => { pushes.push(...msgs); } },
    isExpoPushToken: t => t.startsWith('ExponentPushToken['),
    now: () => new Date('2026-12-15T10:01:00Z'),
  };
}

test('email names the reason, writer, essay and links the review desk', () => {
  const e = buildAlertEmail(report(), { reviewUrl: 'https://x/agora/review' });
  assert.equal(e.subject, '[Arete] Agora comment reported: Harassment');
  assert.match(e.text, /Written by: Marcus/);
  assert.match(e.text, /On the essay: On Anger/);
  assert.match(e.text, /What the reader said:\nPersonal attack/);
  assert.match(e.text, /Review it: https:\/\/x\/agora\/review/);
});

test('push keeps the reported words off the lock screen', () => {
  const p = buildAlertPush(report({ target: 'essay', reason: 'self_harm' }));
  assert.equal(p.body, "A reader reported an essay: Self-harm. It's on the review desk.");
  assert.doesNotMatch(p.body, /fool|Marcus|Anger/);
  assert.equal(p.data.route, '/agora/review');
});

test('a new report is alerted once: email, push to editors, stamped', async () => {
  const tables = {
    agora_reports: [report(), report({ id: 'old', alerted_at: '2026-12-10T00:00:00Z' })],
    profiles: [{ id: 'kyle', is_admin: true }, { id: 'member', is_admin: false }],
    user_settings: [
      { user_id: 'kyle', expo_push_token: 'ExponentPushToken[abc]' },
      { user_id: 'member', expo_push_token: 'ExponentPushToken[zzz]' },
    ],
  };
  const d = deps(tables);
  const r = await sweepAgoraReports(d);
  assert.deepEqual(r, { found: 1, alerted: 1, emailed: 1, pushed: 1 });
  assert.equal(d.emails[0].to, 'editor@example.com');
  assert.deepEqual(d.pushes.map(p => p.to), ['ExponentPushToken[abc]'], 'only the editor is pushed');
  assert.equal(tables.agora_reports[0].alerted_at, '2026-12-15T10:01:00.000Z');

  const again = await sweepAgoraReports(d);
  assert.equal(again.found, 0, 'a second sweep sends nothing');
  assert.equal(d.emails.length, 1);
});

test('a failed email still stamps the report, so it never loops', async () => {
  const tables = { agora_reports: [report()], profiles: [], user_settings: [] };
  const d = deps(tables, { sendFails: true });
  const r = await sweepAgoraReports(d);
  assert.equal(r.alerted, 1);
  assert.equal(r.emailed, 0);
  assert.equal(r.pushed, 0, 'no editor token, no push');
  assert.ok(tables.agora_reports[0].alerted_at);
});

test('no Resend key: push still goes', async () => {
  const tables = {
    agora_reports: [report()],
    profiles: [{ id: 'kyle', is_admin: true }],
    user_settings: [{ user_id: 'kyle', expo_push_token: 'ExponentPushToken[abc]' }],
  };
  const d = { ...deps(tables), resend: null };
  const r = await sweepAgoraReports(d);
  assert.equal(r.emailed, 0);
  assert.equal(r.pushed, 1);
});
