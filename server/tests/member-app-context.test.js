// Tests for server/lib/member-app-context.js: the member block the Cabinet
// gets about a member's use of the whole app, the Garden exhibit guide, and
// the [[EXHIBIT|slug]] marker.
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createMemberAppContext,
  formatMemberContext,
  formatExhibitGuide,
  parseExhibitMarker,
  MAX_CHARS,
} = require('../lib/member-app-context');

const NOW = Date.parse('2026-12-14T15:00:00Z');
const daysAgo = (n) => new Date(NOW - n * 24 * 60 * 60 * 1000).toISOString();

const EXHIBITS = [
  { slug: 'zenos-hand', title: "Zeno's Hand", branch: 'logic', summary: 'Zeno taught the whole of Stoic epistemology with one gesture.' },
  { slug: 'circles-of-concern', title: 'The Circles of Concern', branch: 'ethics', summary: 'Hierocles drew the self at the centre of widening circles.' },
];

test('an empty member costs nothing', () => {
  assert.equal(formatMemberContext({}), '');
  assert.equal(formatMemberContext(null), '');
});

test('courses show progress, the last session with its title, and readings marked read', () => {
  const catalog = new Map([['phil-701', { title: 'Stoic Ethics', sessions: new Map([[5, 'Oikeiosis']]) }]]);
  const block = formatMemberContext({
    sessionProgress: [
      { course_id: 'phil-701', session_id: 4, status: 'completed', updated_at: daysAgo(5) },
      { course_id: 'phil-701', session_id: 5, status: 'in_progress', updated_at: daysAgo(1) },
    ],
    readingCheckoffs: [{ course_id: 'phil-701', session_id: 5, done: true, updated_at: daysAgo(1) }],
    enrollment: { current_course: 'phil-701' },
  }, { now: NOW, catalog });
  assert.match(block, /ACADEMY COURSES:/);
  assert.match(block, /PHIL 701, Stoic Ethics: 1 session completed; last worked on session 5 \("Oikeiosis"\) yesterday; 1 reading marked read/);
  assert.match(block, /current course PHIL 701/);
});

test('courses without the catalog fall back to their codes', () => {
  const block = formatMemberContext({
    sessionProgress: [{ course_id: 'phil-702', session_id: 2, status: 'completed', updated_at: daysAgo(3) }],
  }, { now: NOW });
  assert.match(block, /- PHIL 702: 1 session completed; last worked on session 2 3 days ago/);
});

test('seminars show the dialogue place, readings and the latest reply, and stay out of courses', () => {
  const block = formatMemberContext({
    seminarCourses: [{ id: 'sem-001', title: 'Meditations' }],
    seminarPlaces: [{ course_id: 'sem-001', unit_number: 3, furthest_turn: 5, turn_count: 10, updated_at: daysAgo(2) }],
    readingCheckoffs: [{ course_id: 'sem-001', session_id: 3, done: true, updated_at: daysAgo(2) }],
    seminarReplies: [{ course_id: 'sem-001', unit_number: 3, body: 'Marcus writes to himself, not to us.', created_at: daysAgo(2) }],
  }, { now: NOW });
  assert.doesNotMatch(block, /ACADEMY COURSES/);
  assert.match(block, /SEM 001, Meditations: in unit 3's classroom dialogue \(50% through\); 1 unit reading marked read; 1 reply written/);
  assert.match(block, /"Marcus writes to himself, not to us\."/);
});

test('reading: target, notes, words and focus by subject', () => {
  const block = formatMemberContext({
    readingTarget: { unit: 'pages', amount: 20 },
    bookNotes: [{ book_title: 'Letters', kind: 'quote', body: 'Hasten to live.', page: 12, updated_at: daysAgo(1) }],
    bookWords: [{ book_title: 'Letters', word: 'otium', created_at: daysAgo(1) }],
    focusSessions: [
      { subject: 'Greek', duration_seconds: 1500, started_at: daysAgo(1) },
      { subject: 'Greek', duration_seconds: 1500, started_at: daysAgo(2) },
      { subject: 'Old', duration_seconds: 600, started_at: daysAgo(30) },
    ],
  }, { now: NOW });
  assert.match(block, /Daily reading target: 20 pages/);
  assert.match(block, /Book notes: Letters \(1\)/);
  assert.match(block, /quote, p\. 12, Letters: "Hasten to live\."/);
  assert.match(block, /otium \(Letters\)/);
  assert.match(block, /past 7 days: 2, 50 min in all \(Greek 50 min\)/);
  assert.doesNotMatch(block, /Old/);
});

test('goals and the Arete card, archived goals left out', () => {
  const block = formatMemberContext({
    goals: [
      { title: 'Read Epictetus', completed: false, archived: false, target_date: '2027-01-31' },
      { title: 'Old goal', completed: false, archived: true },
      { title: 'Run a 10k', completed: true, completed_at: daysAgo(3), archived: false },
    ],
    cardSquares: [
      { year: 2027, position: 1, body: 'Learn Greek', is_free: false, completed_at: null },
      { year: 2027, position: 2, body: 'Write daily', is_free: false, completed_at: daysAgo(1) },
      { year: 2027, position: 12, body: 'Free', is_free: true, completed_at: null },
    ],
  }, { now: NOW });
  assert.match(block, /Open: Read Epictetus \(by 2027-01-31\)/);
  assert.doesNotMatch(block, /Old goal/);
  assert.match(block, /Done 3 days ago: Run a 10k/);
  assert.match(block, /2027 Arete card: 1 of 2 goals done\. Still open: Learn Greek\./);
});

test('the Garden: exhibits opened, circles by ring, drawings and the Stoic Week result', () => {
  const block = formatMemberContext({
    exhibits: EXHIBITS,
    exhibitEvents: [
      { props: { slug: 'circles-of-concern' }, created_at: daysAgo(1) },
      { props: { slug: 'circles-of-concern' }, created_at: daysAgo(4) },
      { props: {}, created_at: daysAgo(1) },
    ],
    circles: {
      people: [
        { id: 'a', name: 'Anna', ring: 1 },
        { id: 'b', name: 'Ben', ring: 3 },
        { id: 'c', name: 'Bad ring', ring: 9 },
      ],
      drawings: [{ id: 'd', personId: 'b', name: 'Ben', from: 4, to: 3, intention: 'Ask how his move went', at: daysAgo(2) }],
    },
    stoicWeekResults: [{ overall: 72, band: 'Practising', desire_pct: 60, action_pct: 80, assent_pct: 70, created_at: daysAgo(40) }],
  }, { now: NOW });
  assert.match(block, /Exhibits opened: The Circles of Concern \(2 times, last yesterday\)/);
  assert.match(block, /Household: Anna/);
  assert.match(block, /Neighbours: Ben/);
  assert.doesNotMatch(block, /Bad ring/);
  assert.match(block, /Drew Ben inward from Fellow citizens to Neighbours 2 days ago, meaning to: "Ask how his move went"/);
  assert.match(block, /Stoic Week quiz .*overall 72, "Practising"; desire 60, action 80, assent 70/);
  assert.match(block, /treat them with care/);
});

test('the block is capped', () => {
  const people = Array.from({ length: 200 }, (_, i) => ({ id: String(i), name: `Person number ${i} with a long name`, ring: (i % 6) + 1 }));
  const notes = Array.from({ length: 60 }, (_, i) => ({ book_title: `Book ${i} with a long title`, kind: 'idea', body: 'x'.repeat(300), updated_at: daysAgo(i) }));
  const block = formatMemberContext({ circles: { people, drawings: [] }, bookNotes: notes }, { now: NOW });
  const body = block.split('\n').slice(3, -1).join('\n');
  assert.ok(body.length <= MAX_CHARS + 50, `body ${body.length}`);
  assert.match(block, /and \d+ more/);
});

test('the exhibit guide lists exhibits and says when to recommend', () => {
  const plain = formatExhibitGuide(EXHIBITS);
  assert.match(plain, /The Circles of Concern \[circles-of-concern\] \(Ethics\)/);
  assert.match(plain, /at most one, and in most replies none/);
  assert.doesNotMatch(plain, /\[\[EXHIBIT/);
  assert.match(plain, /app\.pursuearete\.com\/garden/);
  const marker = formatExhibitGuide(EXHIBITS, { withMarker: true });
  assert.match(marker, /\[\[EXHIBIT\|<slug>\]\]/);
  assert.equal(formatExhibitGuide([]), '');
});

test('the exhibit marker is stripped and becomes a card only for a known slug', () => {
  const r = parseExhibitMarker("Try placing them yourself.\n[[EXHIBIT|circles-of-concern]]", EXHIBITS);
  assert.equal(r.text, 'Try placing them yourself.');
  assert.equal(r.exhibit.slug, 'circles-of-concern');
  assert.equal(r.exhibit.title, 'The Circles of Concern');

  const unknown = parseExhibitMarker('Text.\n[[EXHIBIT|made-up]]', EXHIBITS);
  assert.equal(unknown.text, 'Text.');
  assert.equal(unknown.exhibit, null);

  const none = parseExhibitMarker('Plain reply.  ', EXHIBITS);
  assert.equal(none.text, 'Plain reply.  ');
  assert.equal(none.exhibit, null);
});

test('an exhibit marker before a goal marker leaves the goal marker at the end', () => {
  const { parseGoalMarker } = require('../lib/cabinet-offers');
  const raw = 'Worth doing.\n[[EXHIBIT|zenos-hand]]\n[[GOAL|Read Epictetus daily|reading|2027-01-31]]';
  const ex = parseExhibitMarker(raw, EXHIBITS);
  assert.equal(ex.exhibit.slug, 'zenos-hand');
  const g = parseGoalMarker(ex.text, NOW);
  assert.equal(g.text, 'Worth doing.');
  assert.ok(g.goal);
});

// A fake supabase that records every query, to check that every member read
// is filtered by the verified user id.
function fakeSupabase(tables = {}) {
  const calls = [];
  const from = (table) => {
    const q = { table, filters: [] };
    calls.push(q);
    const result = () => {
      const data = tables[table];
      if (q.single) return { data: Array.isArray(data) ? data[0] || null : data || null, error: null };
      return { data: Array.isArray(data) ? data : [], error: null };
    };
    const chain = {
      select: () => chain,
      eq: (col, val) => { q.filters.push([col, val]); return chain; },
      gte: () => chain,
      in: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: () => { q.single = true; return Promise.resolve(result()); },
      then: (res, rej) => Promise.resolve(result()).then(res, rej),
    };
    return chain;
  };
  return { from, calls };
}

test('memberBlock reads nothing without a verified id', async () => {
  const sb = fakeSupabase();
  const ctx = createMemberAppContext({ supabase: sb, fetchImpl: async () => { throw new Error('no fetch'); } });
  assert.equal(await ctx.memberBlock(null), '');
  assert.equal(sb.calls.length, 0);
});

test('every member table is read for that member only, and the result is cached', async () => {
  const sb = fakeSupabase({
    exhibits: EXHIBITS,
    concern_circles: { people: [{ id: 'a', name: 'Anna', ring: 1 }], drawings: [] },
  });
  const ctx = createMemberAppContext({ supabase: sb, fetchImpl: async () => ({ ok: false }) });
  const block = await ctx.memberBlock('user-1', { bearer: 'token' });
  assert.match(block, /Household: Anna/);
  const memberReads = sb.calls.filter(c => c.table !== 'exhibits' && c.table !== 'seminar_courses');
  assert.ok(memberReads.length >= 14);
  for (const c of memberReads) {
    assert.ok(c.filters.some(([col, val]) => col === 'user_id' && val === 'user-1'), `${c.table} not filtered by user_id`);
  }
  const before = sb.calls.length;
  await ctx.memberBlock('user-1', { bearer: 'token' });
  assert.equal(sb.calls.length, before);
});

test('a failed catalog fetch leaves course codes', async () => {
  const sb = fakeSupabase({
    session_progress: [{ course_id: 'phil-705', session_id: 1, status: 'completed', updated_at: new Date().toISOString() }],
  });
  const ctx = createMemberAppContext({ supabase: sb, fetchImpl: async () => { throw new Error('down'); } });
  const block = await ctx.memberBlock('user-2', { bearer: 'token' });
  assert.match(block, /PHIL 705: 1 session completed/);
});

test('the catalog gives course and session titles', async () => {
  const sb = fakeSupabase({
    session_progress: [{ course_id: 'phil-705', session_id: 1, status: 'completed', updated_at: new Date().toISOString() }],
  });
  let auth = null;
  const ctx = createMemberAppContext({
    supabase: sb,
    fetchImpl: async (_url, opts) => {
      auth = opts.headers.Authorization;
      return { ok: true, json: async () => ({ courses: [{ id: 'phil-705', title: 'Stoic Logic', track: 'phil', sessions: [{ id: 1, title: 'Impressions' }] }] }) };
    },
  });
  const block = await ctx.memberBlock('user-3', { bearer: 'tok' });
  assert.equal(auth, 'Bearer tok');
  assert.match(block, /PHIL 705, Stoic Logic: 1 session completed; last worked on session 1 \("Impressions"\)/);
});
