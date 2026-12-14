// server/lib/member-app-context.js
//
// What the Cabinet sees of a member's use of the whole app, built server side
// so every client (the phone on any build, and the web) gets the same view.
//
// The client already sends its own block (services/claudeService.ts and
// web/src/lib/claudeService.ts, gatherAppContext): routines, the Stoic
// journal, recent reflections, beliefs, quotes, current books, reading
// sessions and books finished. This block adds what the client never sent:
//
//   - The Academy: courses in progress (session_progress), readings marked
//     read (reading_checkoffs), the program enrollment, and Book Seminars
//     (seminar_dialogue_places, seminar_dialogue_replies).
//   - Reading: the daily reading target, book notes, word lists, and timed
//     Focus sessions with their subjects (focus_sessions).
//   - Goals: the goals list and the year's Arete card.
//   - The Garden: which exhibits they opened (product_events
//     'exhibit_opened'), their Circles of Concern (concern_circles), and
//     their Stoic Week quiz result.
//
// Privacy. Every read here is the member's own data, and the server reads it
// with the service role, so row-level security does not apply: the caller
// must pass only a JWT-verified id (req.areteVerifiedUserId), never an id
// from the request body. The route also leaves this block out of shared
// sessions, where a partner reads the replies.
//
// Size. It rides on every Cabinet turn, so each part is capped and the whole
// block is cut at MAX_CHARS. It is cached per member for CACHE_MS.
//
// The second export, the exhibit guide, is public: the Garden's gallery
// exhibits with a line each, so a counselor can recommend one when it fits.
// parseExhibitMarker turns the closing voice's [[EXHIBIT|slug]] into a card.

const CACHE_MS = 5 * 60 * 1000;
const GUIDE_CACHE_MS = 30 * 60 * 1000;
const CATALOG_CACHE_MS = 60 * 60 * 1000;
const MAX_CHARS = 4000;
const DAY_MS = 24 * 60 * 60 * 1000;

const ACADEMY_ORIGIN = process.env.ACADEMY_ORIGIN || 'https://academy.pursuearete.com';
const WEB_APP_ORIGIN = 'https://app.pursuearete.com';

const RING_NAMES = {
  1: 'Household',
  2: 'Kin',
  3: 'Neighbours',
  4: 'Fellow citizens',
  5: 'Countrymen',
  6: 'The human race',
};

// ── small formatting helpers ────────────────────────────────────────────────

function clip(text, n) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

function courseCode(id) {
  return String(id || '').toUpperCase().replace('-', ' ');
}

// "today", "yesterday", "3 days ago", "on Nov 2"
function when(iso, now) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const days = Math.floor((now - t) / DAY_MS);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  return `on ${new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

function minutes(seconds) {
  const m = Math.round((Number(seconds) || 0) / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

function newestFirst(rows, key = 'updated_at') {
  return [...(rows || [])].sort((a, b) => String(b[key] || '').localeCompare(String(a[key] || '')));
}

// ── the member block (pure, so it can be tested without a database) ─────────

/**
 * Turns what loadMemberData read into the context block. Every input is
 * optional; a part with nothing in it is left out. Returns '' when there is
 * nothing at all, so a new member costs no tokens.
 *
 * catalog: Map of course id -> { title, sessions: Map(session id -> title) }.
 */
function formatMemberContext(data, { now = Date.now(), catalog = null } = {}) {
  const d = data || {};
  const parts = [];

  // The Academy: courses.
  {
    const lines = [];
    const byCourse = new Map();
    for (const r of newestFirst(d.sessionProgress)) {
      if (!r || !r.course_id) continue;
      if (!byCourse.has(r.course_id)) byCourse.set(r.course_id, []);
      byCourse.get(r.course_id).push(r);
    }
    const readsByCourse = new Map();
    for (const r of d.readingCheckoffs || []) {
      if (!r || !r.course_id || r.done === false) continue;
      readsByCourse.set(r.course_id, (readsByCourse.get(r.course_id) || 0) + 1);
    }
    const courseIds = [...new Set([...byCourse.keys(), ...readsByCourse.keys()])]
      .filter(id => !String(id).startsWith('sem-'));
    for (const id of courseIds.slice(0, 6)) {
      const rows = byCourse.get(id) || [];
      const meta = catalog && catalog.get(id);
      const name = meta && meta.title ? `${courseCode(id)}, ${meta.title}` : courseCode(id);
      // session_progress.status: not_started | completed | passed | failed.
      const done = rows.filter(r => r.status === 'completed' || r.status === 'passed').length;
      const failed = rows.filter(r => r.status === 'failed').length;
      const latest = rows.find(r => r.status !== 'not_started') || rows[0];
      let line = `- ${name}: ${done} session${done === 1 ? '' : 's'} completed`;
      if (failed) line += ` (${failed} examination${failed === 1 ? '' : 's'} not yet passed)`;
      if (latest) {
        const title = meta && meta.sessions && meta.sessions.get(Number(latest.session_id));
        line += `; last worked on session ${latest.session_id}${title ? ` ("${clip(title, 70)}")` : ''} ${when(latest.updated_at, now)}`;
      }
      const reads = readsByCourse.get(id);
      if (reads) line += `; ${reads} reading${reads === 1 ? '' : 's'} marked read`;
      lines.push(line);
    }
    const enrolled = d.enrollment && d.enrollment.current_course;
    if (lines.length || enrolled) {
      parts.push(['ACADEMY COURSES:',
        ...(enrolled ? [`- Enrolled; current course ${courseCode(enrolled)}.`] : []),
        ...lines].join('\n'));
    }
  }

  // The Academy: Book Seminars.
  {
    const titles = new Map((d.seminarCourses || []).map(c => [c.id, c.title]));
    const units = new Map();
    const touch = (course, unit, at) => {
      if (!course) return;
      const e = units.get(course) || { units: new Set(), reads: 0, last: '', place: null, replies: 0 };
      if (unit) e.units.add(Number(unit));
      if (at && String(at) > e.last) e.last = String(at);
      units.set(course, e);
      return e;
    };
    for (const p of d.seminarPlaces || []) {
      const e = touch(p.course_id, p.unit_number, p.updated_at);
      if (e && (!e.place || String(p.updated_at) > String(e.place.updated_at))) e.place = p;
    }
    for (const r of d.readingCheckoffs || []) {
      if (!String(r.course_id || '').startsWith('sem-') || r.done === false) continue;
      const e = touch(r.course_id, r.session_id, r.updated_at);
      if (e) e.reads += 1;
    }
    for (const r of d.seminarReplies || []) {
      const e = touch(r.course_id, r.unit_number, r.created_at);
      if (e) e.replies += 1;
    }
    const lines = [];
    for (const [id, e] of [...units.entries()].sort((a, b) => b[1].last.localeCompare(a[1].last)).slice(0, 4)) {
      const name = titles.get(id) ? `${courseCode(id)}, ${titles.get(id)}` : courseCode(id);
      let line = `- ${name}:`;
      const bits = [];
      if (e.place) {
        const pct = e.place.turn_count ? Math.round((Number(e.place.furthest_turn) / Number(e.place.turn_count)) * 100) : null;
        bits.push(`in unit ${e.place.unit_number}'s classroom dialogue${pct !== null ? ` (${Math.min(pct, 100)}% through)` : ''}`);
      }
      if (e.reads) bits.push(`${e.reads} unit reading${e.reads === 1 ? '' : 's'} marked read`);
      if (e.replies) bits.push(`${e.replies} repl${e.replies === 1 ? 'y' : 'ies'} written in the dialogue`);
      if (e.last) bits.push(`last active ${when(e.last, now)}`);
      line += ` ${bits.join('; ')}`;
      lines.push(line);
    }
    const latestReply = newestFirst(d.seminarReplies, 'created_at')[0];
    if (latestReply && latestReply.body) {
      lines.push(`- Their latest thought in a seminar (${courseCode(latestReply.course_id)}, unit ${latestReply.unit_number}): "${clip(latestReply.body, 180)}"`);
    }
    if (lines.length) parts.push(['BOOK SEMINARS:', ...lines].join('\n'));
  }

  // Reading: target, notes, word lists, timed Focus.
  {
    const lines = [];
    const target = d.readingTarget;
    if (target && Number(target.amount) > 0 && (target.unit === 'pages' || target.unit === 'minutes')) {
      lines.push(`- Daily reading target: ${target.amount} ${target.unit}.`);
    }
    const notes = newestFirst(d.bookNotes);
    if (notes.length) {
      const perBook = new Map();
      for (const n of notes) perBook.set(n.book_title, (perBook.get(n.book_title) || 0) + 1);
      lines.push(`- Book notes: ${[...perBook.entries()].slice(0, 5).map(([t, c]) => `${clip(t, 50)} (${c})`).join(', ')}.`);
      for (const n of notes.filter(x => x.body && String(x.body).trim()).slice(0, 3)) {
        const kind = n.kind === 'quote' ? 'quote' : n.kind === 'page' ? 'page note' : 'idea';
        lines.push(`  ${kind}${n.page ? `, p. ${n.page}` : ''}, ${clip(n.book_title, 40)}: "${clip(n.body, 140)}"`);
      }
    }
    const words = newestFirst(d.bookWords, 'created_at');
    if (words.length) {
      lines.push(`- Words they looked up while reading: ${words.slice(0, 8).map(w => `${clip(w.word, 30)} (${clip(w.book_title, 30)})`).join(', ')}.`);
    }
    const focus = (d.focusSessions || []).filter(f => Date.parse(f.started_at) >= now - 7 * DAY_MS);
    if (focus.length) {
      const bySubject = new Map();
      for (const f of focus) { const k = String(f.subject || '').trim() || 'no subject'; bySubject.set(k, (bySubject.get(k) || 0) + (Number(f.duration_seconds) || 0)); }
      const total = focus.reduce((s, f) => s + (Number(f.duration_seconds) || 0), 0);
      lines.push(`- Timed Focus sessions, past 7 days: ${focus.length}, ${minutes(total)} in all (${[...bySubject.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s, sec]) => `${clip(s, 30)} ${minutes(sec)}`).join(', ')}).`);
    }
    if (lines.length) parts.push(['READING AND FOCUS (beyond the books listed above):', ...lines].join('\n'));
  }

  // Goals and the Arete card.
  {
    const lines = [];
    const goals = (d.goals || []).filter(g => !g.archived);
    const open = goals.filter(g => !g.completed).slice(0, 8);
    for (const g of open) {
      lines.push(`- Open: ${clip(g.title, 90)}${g.target_date ? ` (by ${g.target_date})` : ''}`);
    }
    const recentDone = goals.filter(g => g.completed && g.completed_at && Date.parse(g.completed_at) >= now - 30 * DAY_MS).slice(0, 3);
    for (const g of recentDone) lines.push(`- Done ${when(g.completed_at, now)}: ${clip(g.title, 90)}`);
    const squares = (d.cardSquares || []).filter(s => !s.is_free && String(s.body || '').trim());
    if (squares.length) {
      const year = Math.max(...squares.map(s => Number(s.year) || 0));
      const ofYear = squares.filter(s => Number(s.year) === year);
      const done = ofYear.filter(s => s.completed_at);
      const notDone = ofYear.filter(s => !s.completed_at).sort((a, b) => (a.position || 0) - (b.position || 0));
      lines.push(`- ${year} Arete card: ${done.length} of ${ofYear.length} goals done.${notDone.length ? ` Still open: ${notDone.slice(0, 8).map(s => clip(s.body, 50)).join('; ')}${notDone.length > 8 ? '; and more' : ''}.` : ''}`);
    }
    if (lines.length) parts.push(['GOALS:', ...lines].join('\n'));
  }

  // The Garden.
  {
    const lines = [];
    const titles = new Map((d.exhibits || []).map(e => [e.slug, e.title]));
    const opened = new Map();
    for (const ev of newestFirst(d.exhibitEvents, 'created_at')) {
      const slug = ev && ev.props && typeof ev.props.slug === 'string' ? ev.props.slug : null;
      if (!slug) continue;
      const e = opened.get(slug) || { count: 0, last: ev.created_at };
      e.count += 1;
      opened.set(slug, e);
    }
    if (opened.size) {
      lines.push(`- Exhibits opened: ${[...opened.entries()].slice(0, 8).map(([slug, e]) => `${titles.get(slug) || slug} (${e.count > 1 ? `${e.count} times, ` : ''}last ${when(e.last, now)})`).join(', ')}.`);
    }
    const circles = d.circles;
    const people = Array.isArray(circles && circles.people) ? circles.people : [];
    if (people.length) {
      const byRing = new Map();
      for (const p of people) {
        const ring = Number(p && p.ring);
        const name = clip(p && p.name, 40);
        if (!RING_NAMES[ring] || !name) continue;
        if (!byRing.has(ring)) byRing.set(ring, []);
        byRing.get(ring).push(name);
      }
      lines.push('- Their Circles of Concern (the people they placed in each of Hierocles\' rings, their own work):');
      let shown = 0;
      for (const ring of [1, 2, 3, 4, 5, 6]) {
        const names = byRing.get(ring);
        if (!names || shown >= 40) continue;
        const take = names.slice(0, Math.min(12, 40 - shown));
        shown += take.length;
        lines.push(`  ${RING_NAMES[ring]}: ${take.join(', ')}${names.length > take.length ? `, and ${names.length - take.length} more` : ''}`);
      }
      const drawings = newestFirst(circles.drawings, 'at').slice(0, 3);
      for (const dr of drawings) {
        if (!dr || !RING_NAMES[Number(dr.from)] || !RING_NAMES[Number(dr.to)]) continue;
        lines.push(`  Drew ${clip(dr.name, 40)} inward from ${RING_NAMES[Number(dr.from)]} to ${RING_NAMES[Number(dr.to)]} ${when(dr.at, now)}${dr.intention ? `, meaning to: "${clip(dr.intention, 120)}"` : ''}`);
      }
    }
    const quiz = newestFirst(d.stoicWeekResults, 'created_at')[0];
    if (quiz) {
      lines.push(`- Stoic Week quiz (${when(quiz.created_at, now)}): overall ${quiz.overall}${quiz.band ? `, "${clip(quiz.band, 40)}"` : ''}; desire ${quiz.desire_pct}, action ${quiz.action_pct}, assent ${quiz.assent_pct}${quiz.profile ? `; profile "${clip(quiz.profile, 60)}"` : ''}.`);
    }
    if (lines.length) parts.push(['THE GARDEN:', ...lines].join('\n'));
  }

  if (parts.length === 0) return '';
  let body = parts.join('\n\n');
  if (body.length > MAX_CHARS) body = `${body.slice(0, MAX_CHARS - 1).trimEnd()}…`;
  return `\n\n[THIS PERSON ACROSS THE APP — their Academy courses and seminars, reading, goals and Garden, read from their account]
Use this the way a teacher who knows them would: connect what they bring today to what they are studying, reading and working on, by name, when it genuinely bears on it. Do not recite it, do not list it back, and do not mention a part that is not relevant. The names in their circles are real people in their life: treat them with care, bring one up only when the conversation is about that person or that relationship, and never read the list back.
${body}
[END THIS PERSON ACROSS THE APP]`;
}

// ── the exhibit guide (public) ──────────────────────────────────────────────

const BRANCH_LABEL = { logic: 'Logic', physics: 'Physics', ethics: 'Ethics' };

/**
 * The Garden's gallery exhibits, a line each, with the instruction for
 * recommending one. withMarker: the client can show an exhibit card, so the
 * counselor closes with [[EXHIBIT|slug]] on its own line.
 */
function formatExhibitGuide(exhibits, { withMarker = false } = {}) {
  const rows = (exhibits || []).filter(e => e && e.slug && e.title);
  if (rows.length === 0) return '';
  const list = rows.map(e => `- ${e.title} [${e.slug}] (${BRANCH_LABEL[e.branch] || e.branch}): ${clip(e.summary, 150)}`).join('\n');
  const how = withMarker
    ? `If you recommend one, name it in a sentence in your own voice saying why it fits, then put on its own final line exactly:\n[[EXHIBIT|<slug>]]\nusing a slug from the brackets above. It becomes a button that opens the exhibit; they will not see the brackets.`
    : `If you recommend one, name it by its title, say in a sentence why it fits, and say it is in the Garden (in the app's menu, or ${WEB_APP_ORIGIN}/garden on the web).`;
  return `\n\n[THE GARDEN — EXHIBITS YOU MAY RECOMMEND]
The Garden holds interactive exhibits, each built on one Stoic idea from a primary text. Recommend one only when it would genuinely help with what this person is working through right now: at most one, and in most replies none. Prefer one they have not opened (their Garden use is in their app data, if present); suggest returning to one they have used only when the conversation calls for it. Never recommend an exhibit just to mention the Garden.
${list}
${how}
[END THE GARDEN]`;
}

const EXHIBIT_MARKER = /\[\[EXHIBIT\|([a-z0-9-]{1,80})\]\]/i;
const ANY_EXHIBIT_MARKER = /\n?[ \t]*\[\[EXHIBIT\|[^\]]*\]\][ \t]*/gi;

/**
 * Strips every exhibit marker from a reply. Returns the clean text and the
 * first exhibit whose slug is in `exhibits` (an unknown slug is dropped).
 */
function parseExhibitMarker(text, exhibits) {
  if (typeof text !== 'string') return { text, exhibit: null };
  // Untouched when there is no marker, so text blocks keep their spacing.
  if (!/\[\[EXHIBIT\|/i.test(text)) return { text, exhibit: null };
  const m = text.match(EXHIBIT_MARKER);
  const clean = text.replace(ANY_EXHIBIT_MARKER, '').replace(/\s+$/, '');
  if (!m) return { text: clean, exhibit: null };
  const slug = m[1].toLowerCase();
  const row = (exhibits || []).find(e => e && e.slug === slug);
  if (!row) return { text: clean, exhibit: null };
  return {
    text: clean,
    exhibit: { slug: row.slug, title: row.title, branch: row.branch || null, summary: clip(row.summary, 200) },
  };
}

// ── loading ─────────────────────────────────────────────────────────────────

function createMemberAppContext({ supabase, fetchImpl = (...a) => fetch(...a), academyOrigin = ACADEMY_ORIGIN } = {}) {
  const memberCache = new Map(); // userId -> { block, expires }
  let guideCache = null;         // { exhibits, expires }
  let catalogCache = null;       // { catalog: Map, expires }

  const rows = (p) => Promise.resolve(p).then(r => (r && !r.error && Array.isArray(r.data) ? r.data : []), () => []);
  const row = (p) => Promise.resolve(p).then(r => (r && !r.error ? r.data || null : null), () => null);

  async function galleryExhibits() {
    if (guideCache && guideCache.expires > Date.now()) return guideCache.exhibits;
    const exhibits = await rows(supabase
      .from('exhibits')
      .select('slug, title, summary, branch')
      .eq('status', 'gallery')
      .order('sort_order', { ascending: true })
      .order('title', { ascending: true }));
    // Keep a stale list rather than none when a read fails.
    if (exhibits.length || !guideCache) guideCache = { exhibits, expires: Date.now() + GUIDE_CACHE_MS };
    return guideCache.exhibits;
  }

  // Course and session titles from the Academy's app catalog. The fixed
  // courses are the same for everyone, so one fetch serves every member for
  // an hour; seminars (which vary by standing) are dropped from the cache and
  // read from seminar_courses instead. The member's own bearer only
  // authenticates the fetch. Never blocks a turn for long: a slow or failed
  // fetch leaves course codes without titles.
  async function academyCatalog(bearer) {
    if (catalogCache && catalogCache.expires > Date.now()) return catalogCache.catalog;
    if (!bearer) return catalogCache ? catalogCache.catalog : null;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1500);
      const res = await fetchImpl(`${academyOrigin}/api/app/academy/catalog`, {
        headers: { Authorization: `Bearer ${bearer}` },
        signal: ctrl.signal,
      }).finally(() => clearTimeout(timer));
      if (!res.ok) throw new Error(`catalog ${res.status}`);
      const body = await res.json();
      const catalog = new Map();
      for (const c of Array.isArray(body && body.courses) ? body.courses : []) {
        if (!c || !c.id || c.track === 'seminar') continue;
        catalog.set(c.id, {
          title: typeof c.title === 'string' ? c.title : null,
          sessions: new Map((Array.isArray(c.sessions) ? c.sessions : []).map(s => [Number(s.id), String(s.title || '')])),
        });
      }
      catalogCache = { catalog, expires: Date.now() + CATALOG_CACHE_MS };
      return catalog;
    } catch {
      // Try again in ten minutes, not on every turn.
      catalogCache = { catalog: catalogCache ? catalogCache.catalog : null, expires: Date.now() + 10 * 60 * 1000 };
      return catalogCache.catalog;
    }
  }

  async function loadMemberData(userId) {
    const since = (days) => new Date(Date.now() - days * DAY_MS).toISOString();
    const [
      sessionProgress, readingCheckoffs, enrollment, seminarPlaces, seminarReplies,
      readingData, bookNotes, bookWords, focusSessions, goals, cardSquares,
      exhibitEvents, circles, stoicWeekResults, exhibits,
    ] = await Promise.all([
      rows(supabase.from('session_progress').select('course_id, session_id, status, updated_at')
        .eq('user_id', userId).order('updated_at', { ascending: false }).limit(200)),
      rows(supabase.from('reading_checkoffs').select('course_id, session_id, done, updated_at')
        .eq('user_id', userId).eq('done', true).order('updated_at', { ascending: false }).limit(300)),
      row(supabase.from('academy_enrollments').select('current_course, enrolled_at')
        .eq('user_id', userId).order('enrolled_at', { ascending: false }).limit(1).maybeSingle()),
      rows(supabase.from('seminar_dialogue_places').select('course_id, unit_number, furthest_turn, turn_count, updated_at')
        .eq('user_id', userId).order('updated_at', { ascending: false }).limit(50)),
      rows(supabase.from('seminar_dialogue_replies').select('course_id, unit_number, body, created_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(30)),
      row(supabase.from('reading_data').select('reading_target').eq('user_id', userId).maybeSingle()),
      rows(supabase.from('book_notes').select('book_title, kind, body, page, updated_at')
        .eq('user_id', userId).order('updated_at', { ascending: false }).limit(60)),
      rows(supabase.from('book_words').select('book_title, word, created_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(20)),
      rows(supabase.from('focus_sessions').select('subject, duration_seconds, started_at')
        .eq('user_id', userId).gte('started_at', since(7)).order('started_at', { ascending: false }).limit(200)),
      rows(supabase.from('goals').select('title, target_date, completed, completed_at, archived, updated_at')
        .eq('user_id', userId).order('updated_at', { ascending: false }).limit(40)),
      rows(supabase.from('arete_card_squares').select('year, position, body, is_free, completed_at')
        .eq('user_id', userId).order('year', { ascending: false }).limit(60)),
      rows(supabase.from('product_events').select('props, created_at')
        .eq('user_id', userId).eq('event', 'exhibit_opened').gte('created_at', since(90))
        .order('created_at', { ascending: false }).limit(100)),
      // The member's own circles: read for this verified member only.
      row(supabase.from('concern_circles').select('people, drawings').eq('user_id', userId).maybeSingle()),
      rows(supabase.from('stoic_week_results').select('overall, band, profile, desire_pct, action_pct, assent_pct, created_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(1)),
      galleryExhibits(),
    ]);
    const semIds = [...new Set([
      ...seminarPlaces.map(p => p.course_id),
      ...seminarReplies.map(r => r.course_id),
      ...readingCheckoffs.map(r => r.course_id).filter(id => String(id).startsWith('sem-')),
    ])];
    const seminarCourses = semIds.length
      ? await rows(supabase.from('seminar_courses').select('id, title').in('id', semIds))
      : [];
    return {
      sessionProgress, readingCheckoffs, enrollment, seminarPlaces, seminarReplies, seminarCourses,
      readingTarget: readingData && readingData.reading_target,
      bookNotes, bookWords, focusSessions, goals, cardSquares,
      exhibitEvents, circles, stoicWeekResults, exhibits,
    };
  }

  /**
   * The member block for a JWT-verified member, or '' for none. Pass
   * req.areteVerifiedUserId, never a body id. Never throws.
   */
  async function memberBlock(verifiedUserId, { bearer = null } = {}) {
    if (!verifiedUserId) return '';
    const cached = memberCache.get(verifiedUserId);
    if (cached && cached.expires > Date.now()) return cached.block;
    let block = '';
    try {
      const [data, catalog] = await Promise.all([loadMemberData(verifiedUserId), academyCatalog(bearer)]);
      block = formatMemberContext(data, { catalog });
    } catch (err) {
      console.error('[member-app-context] load failed:', err && err.message ? err.message : err);
      block = '';
    }
    memberCache.set(verifiedUserId, { block, expires: Date.now() + CACHE_MS });
    if (memberCache.size > 5000) {
      for (const [k, v] of memberCache) if (v.expires <= Date.now()) memberCache.delete(k);
    }
    return block;
  }

  /** The exhibit guide and the list it names (for parseExhibitMarker). Never throws. */
  async function exhibitGuide({ withMarker = false } = {}) {
    try {
      const exhibits = await galleryExhibits();
      return { block: formatExhibitGuide(exhibits, { withMarker }), exhibits };
    } catch {
      return { block: '', exhibits: [] };
    }
  }

  return { memberBlock, exhibitGuide, galleryExhibits };
}

module.exports = {
  createMemberAppContext,
  formatMemberContext,
  formatExhibitGuide,
  parseExhibitMarker,
  MAX_CHARS,
};
