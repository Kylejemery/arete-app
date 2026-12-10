// The door on the Academy's model routes (/api/academy/seminar and
// /api/academy/agent).
//
// Both routes call Opus. Until December 2026 neither asked who was calling:
// the seminar route took any system prompt and message list from any caller
// and ran it on Opus with no limit, and the agent route counted messages only
// when the body carried a user id. The server's address ships in the phone
// app, so anyone who read it could run up the Anthropic bill.
//
// The guard asks for a signed-in member (a Supabase access token as a bearer
// header, checked with Supabase, never a user id from the body) and, on the
// seminar route, a per-member daily cap by standing. The cap is abuse
// control, not billing: a long PHIL 701 seminar runs 20 to 30 turns, and the
// free cap leaves room for one of those a day with plenty to spare. Counted
// in memory by UTC day, like consumeDailyUserCap in index.js, so a restart
// forgets the day's count and errs on the generous side.

const ACADEMY_DAILY_LIMITS = { free: 40, premium: 150, pro: 400 };

function utcDay(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function bearerToken(req) {
  const header = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  return typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

/**
 * verifyToken(token)  -> Promise<userId | null>
 * lookupStanding(id)  -> Promise<{ tier: 'free'|'premium'|'pro', locked: boolean }>
 * now()               -> ms since epoch (a hand-wound clock in tests)
 *
 * check(req, { count }) resolves to { ok: true, userId, tier } or
 * { ok: false, status, body } for the route to send as it is.
 */
function createAcademyGuard({ verifyToken, lookupStanding, now = Date.now, limits = ACADEMY_DAILY_LIMITS, maxKeys = 10000 }) {
  const hits = new Map(); // `${userId}:${YYYY-MM-DD}` -> count

  async function check(req, { count = true } = {}) {
    const token = bearerToken(req);
    if (!token) {
      return { ok: false, status: 401, body: { error: 'unauthorized', reason: 'missing_bearer_token' } };
    }
    let userId = null;
    try {
      userId = await verifyToken(token);
    } catch {
      userId = null;
    }
    if (!userId) {
      return { ok: false, status: 401, body: { error: 'unauthorized', reason: 'invalid_token' } };
    }

    let standing = { tier: 'free', locked: false };
    try {
      standing = (await lookupStanding(userId)) || standing;
    } catch {
      // A failed profile read counts as free standing rather than refusing.
    }
    if (standing.locked) {
      return { ok: false, status: 403, body: { error: 'account_locked' } };
    }
    const tier = Object.prototype.hasOwnProperty.call(limits, standing.tier) ? standing.tier : 'free';

    if (count) {
      const limit = limits[tier];
      const day = utcDay(now());
      const key = `${userId}:${day}`;
      const used = hits.get(key) || 0;
      if (limit != null && used >= limit) {
        return { ok: false, status: 429, body: { error: 'academy_daily_limit', tier, limit, resets: 'midnight_utc' } };
      }
      hits.set(key, used + 1);
      if (hits.size > maxKeys) {
        for (const k of hits.keys()) if (!k.endsWith(day)) hits.delete(k);
      }
    }
    return { ok: true, userId, tier };
  }

  return { check, _hits: hits };
}

// The Proctor may open a session itself (lib/proctor-openers.ts on the web),
// so a thread can begin with an assistant turn. The Messages API wants the
// first turn to be the user's, so a short stage direction stands in front of
// the opener. It is never stored and the student never sees it.
const OPENING_STAGE_DIRECTION = '(The student has opened the session.)';

function withLeadingUserTurn(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return messages;
  if (messages[0] && messages[0].role === 'assistant') {
    return [{ role: 'user', content: OPENING_STAGE_DIRECTION }, ...messages];
  }
  return messages;
}

module.exports = {
  ACADEMY_DAILY_LIMITS,
  OPENING_STAGE_DIRECTION,
  bearerToken,
  createAcademyGuard,
  withLeadingUserTurn,
};
