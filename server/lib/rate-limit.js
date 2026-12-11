'use strict';

// Small in-memory rate limiter for the routes that call a model.
//
// Fixed windows per key ("user:<id>", "ip:<addr>", "anon:<route>"). It lives in
// one process, so a restart forgets the counts and two server instances would
// each keep their own; that errs on the generous side, which is the right
// failure for a limit whose job is to stop runaway use of the model key, not to
// meter members. No new dependency.

function createRateLimiter({ windowMs, now = () => Date.now(), maxKeys = 20000 } = {}) {
  if (!Number.isFinite(windowMs) || windowMs <= 0) throw new Error('windowMs must be a positive number');
  const hits = new Map(); // key -> { start, count }

  function prune(t) {
    for (const [k, v] of hits) if (t - v.start >= windowMs) hits.delete(k);
  }

  // Takes one hit for key if it is under limit. Returns { allowed, remaining,
  // retryAfterSeconds }.
  function take(key, limit) {
    const t = now();
    let entry = hits.get(key);
    if (!entry || t - entry.start >= windowMs) {
      entry = { start: t, count: 0 };
      hits.set(key, entry);
    }
    if (entry.count >= limit) {
      return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((entry.start + windowMs - t) / 1000)) };
    }
    entry.count += 1;
    if (hits.size > maxKeys) prune(t);
    return { allowed: true, remaining: limit - entry.count, retryAfterSeconds: 0 };
  }

  // Gives a hit back, for a request that was counted but then refused by a
  // later check, so a refusal never costs the caller.
  function refund(key) {
    const entry = hits.get(key);
    if (entry && entry.count > 0) entry.count -= 1;
  }

  return { take, refund, size: () => hits.size };
}

// The caller's address. Railway's edge sets X-Real-IP; X-Forwarded-For is used
// only as a fallback, and its last entry (the one the nearest proxy added) is
// taken, because a client can put anything in the first entries.
function clientIp(req) {
  const real = req?.headers?.['x-real-ip'];
  if (typeof real === 'string' && real.trim()) return real.trim();
  const fwd = req?.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    const parts = fwd.split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return req?.ip || req?.socket?.remoteAddress || 'unknown';
}

// Keeps a caller-supplied max_tokens inside [min, max]; a missing or invalid
// value becomes fallback (itself kept inside the range).
function clampMaxTokens(value, { min = 1, max, fallback }) {
  const n = Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
  return Math.min(Math.max(n, min), max);
}

module.exports = { createRateLimiter, clientIp, clampMaxTokens };
