'use client';

// ─── "How Stoic is your week?": the anonymous step count ─────────────────────
// Each step a browser reaches (opened, began, finished, asked for the full
// result, signed up) is sent once to /api/stoic-week/event, which keeps a row
// in stoic_week_events. What goes with it: a random id made here and kept in
// this browser, the take's seed, where the visitor first came from (a site's
// host or a utm_source tag, never a full address) and the quiz version.
// No account, email, answers or scores. A failed send is dropped silently;
// counting must never get in the way of the quiz.

export type QuizStep = 'view' | 'start' | 'finish' | 'signup_click' | 'signup' | 'member_finish';

const VISITOR_KEY = 'arete.stoicWeek.visitor.v1';
const SOURCE_KEY = 'arete.stoicWeek.source.v1';

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Old browsers: a v4-shaped id from Math.random, good enough for a count.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function visitorId(): string {
  try {
    const kept = window.localStorage.getItem(VISITOR_KEY);
    if (kept) return kept;
    const made = randomId();
    window.localStorage.setItem(VISITOR_KEY, made);
    return made;
  } catch {
    // Private mode: one id for this page view only.
    return randomId();
  }
}

/** Where this visitor first came from, worked out once and kept. */
function firstSource(): string | null {
  try {
    const kept = window.localStorage.getItem(SOURCE_KEY);
    if (kept !== null) return kept || null;
    let source = '';
    const tag = new URLSearchParams(window.location.search).get('utm_source');
    if (tag) {
      source = tag.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 64);
    } else if (document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^www\./, '').toLowerCase();
      if (host && host !== window.location.hostname.replace(/^www\./, '')) source = host.slice(0, 64);
    }
    window.localStorage.setItem(SOURCE_KEY, source);
    return source || null;
  } catch {
    return null;
  }
}

export function trackQuizStep(event: QuizStep, opts: { take?: number; version?: 'free' | 'full' } = {}): void {
  if (typeof window === 'undefined') return;
  try {
    const body = JSON.stringify({
      visitorId: visitorId(),
      event,
      take: opts.take ?? 0,
      source: firstSource(),
      version: opts.version ?? null,
    });
    // keepalive lets the count go out even when the next line leaves the page.
    void fetch('/api/stoic-week/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => { /* dropped */ });
  } catch { /* dropped */ }
}
