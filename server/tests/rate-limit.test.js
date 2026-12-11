'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimiter, clientIp, clampMaxTokens } = require('../lib/rate-limit');

test('allows up to the limit, then refuses until the window ends', () => {
  let t = 0;
  const rl = createRateLimiter({ windowMs: 1000, now: () => t });
  assert.equal(rl.take('ip:a', 2).allowed, true);
  assert.equal(rl.take('ip:a', 2).allowed, true);
  const refused = rl.take('ip:a', 2);
  assert.equal(refused.allowed, false);
  assert.equal(refused.retryAfterSeconds, 1);
  assert.equal(rl.take('ip:b', 2).allowed, true, 'keys are counted apart');
  t = 1000;
  assert.equal(rl.take('ip:a', 2).allowed, true, 'a new window starts fresh');
});

test('refund gives a hit back', () => {
  const rl = createRateLimiter({ windowMs: 1000, now: () => 0 });
  rl.take('k', 1);
  assert.equal(rl.take('k', 1).allowed, false);
  rl.refund('k');
  assert.equal(rl.take('k', 1).allowed, true);
});

test('old keys are pruned once the map is large', () => {
  let t = 0;
  const rl = createRateLimiter({ windowMs: 10, now: () => t, maxKeys: 3 });
  rl.take('a', 1); rl.take('b', 1); rl.take('c', 1);
  t = 20;
  rl.take('d', 1);
  assert.equal(rl.size(), 1);
});

test('clientIp prefers X-Real-IP, then the last forwarded entry', () => {
  assert.equal(clientIp({ headers: { 'x-real-ip': '9.9.9.9', 'x-forwarded-for': '1.1.1.1' } }), '9.9.9.9');
  assert.equal(clientIp({ headers: { 'x-forwarded-for': 'spoofed, 2.2.2.2' } }), '2.2.2.2');
  assert.equal(clientIp({ headers: {}, ip: '3.3.3.3' }), '3.3.3.3');
  assert.equal(clientIp({ headers: {} }), 'unknown');
});

test('clampMaxTokens keeps values in range', () => {
  assert.equal(clampMaxTokens(100000, { max: 8000, fallback: 1500 }), 8000);
  assert.equal(clampMaxTokens(undefined, { max: 8000, fallback: 1500 }), 1500);
  assert.equal(clampMaxTokens(-5, { max: 8000, fallback: 1500 }), 1500);
  assert.equal(clampMaxTokens(200, { min: 1500, max: 8000, fallback: 1500 }), 1500);
});
