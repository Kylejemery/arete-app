// The Focus log: every focus session, of any subject, newest first. The web
// twin is web/src/lib/focusLog.ts and must stay identical apart from this line.
//
// Work blocks are rows in focus_sessions, each with the subject the member
// gave it. Reading is a kind of focus session too, but reading sessions stay
// in reading_data.reading_sessions (the daily target, the streak and the
// recap read them there), so the log merges them in here under the subject
// "Reading". Nothing in this file is stored.

import { sessionTime } from './readingSessions';

export const READING_SUBJECT = 'Reading';
export const MAX_SUBJECT_LENGTH = 60;
/** Offered before a member has subjects of their own. */
export const SUGGESTED_SUBJECTS = ['Work', 'Meeting', 'Writing', 'Study'];

export interface FocusSessionRow {
  id: string;
  subject: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  planned_seconds: number | null;
  source?: string | null;
}

export type ReadingSessionLike = {
  id?: string | number | null;
  date?: string | null;
  duration?: number | null;
  bookTitle?: string | null;
  bookAuthor?: string | null;
  startPage?: number | null;
  endPage?: number | null;
  pagesRead?: number | null;
};

export interface LogEntry {
  /** Unique across both kinds, for list keys. */
  key: string;
  kind: 'focus' | 'reading';
  subject: string;
  seconds: number;
  /** When the session ended (ms). */
  at: number;
  /** Local day, YYYY-MM-DD. */
  day: string;
  focus?: FocusSessionRow;
  reading?: ReadingSessionLike;
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Trimmed, single spaced and capped, or null when nothing is left. */
export function cleanSubject(raw: string | null | undefined): string | null {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_SUBJECT_LENGTH).trim();
  return s ? s : null;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Every focus and reading session, newest first. */
export function buildFocusLog(
  focus: FocusSessionRow[] | null | undefined,
  reading: ReadingSessionLike[] | null | undefined,
): LogEntry[] {
  const entries: LogEntry[] = [];
  for (const f of focus ?? []) {
    const at = Date.parse(f.ended_at);
    if (!Number.isFinite(at)) continue;
    entries.push({
      key: `f:${f.id}`,
      kind: 'focus',
      subject: cleanSubject(f.subject) ?? 'Focus',
      seconds: Math.max(0, Number(f.duration_seconds) || 0),
      at,
      day: dayKey(new Date(at)),
      focus: f,
    });
  }
  for (const r of reading ?? []) {
    const at = sessionTime(r);
    if (!at) continue;
    entries.push({
      key: `r:${r.id ?? at}`,
      kind: 'reading',
      subject: READING_SUBJECT,
      seconds: Math.max(0, Number(r.duration) || 0),
      at,
      day: dayKey(new Date(at)),
      reading: r,
    });
  }
  return entries.sort((a, b) => b.at - a.at);
}

/** Seconds per subject since a time, biggest first. Subjects match without regard to case. */
export function totalsBySubject(log: LogEntry[], sinceMs = 0): { subject: string; seconds: number }[] {
  const totals: { subject: string; seconds: number }[] = [];
  for (const e of log) {
    if (e.at < sinceMs) continue;
    const found = totals.find(t => same(t.subject, e.subject));
    if (found) found.seconds += e.seconds;
    else totals.push({ subject: e.subject, seconds: e.seconds });
  }
  return totals.sort((a, b) => b.seconds - a.seconds);
}

/** Midnight today, local time, minus a number of days. */
export function startOfDay(daysAgo = 0, now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime();
}

/** All focus time today, reading included. */
export function todayFocusSeconds(log: LogEntry[], now = new Date()): number {
  const today = dayKey(now);
  return log.reduce((sum, e) => (e.day === today ? sum + e.seconds : sum), 0);
}

/**
 * Subjects to offer on the timer: the member's own, most recent first, then
 * the suggestions they haven't used. Reading is left out, since reading is
 * logged by the reading timer.
 */
export function subjectChoices(focus: FocusSessionRow[] | null | undefined, max = 8): string[] {
  const out: string[] = [];
  const recent = [...(focus ?? [])].sort((a, b) => Date.parse(b.ended_at) - Date.parse(a.ended_at));
  for (const f of recent) {
    const s = cleanSubject(f.subject);
    if (s && !same(s, READING_SUBJECT) && !out.some(o => same(o, s))) out.push(s);
    if (out.length >= max) return out;
  }
  for (const s of SUGGESTED_SUBJECTS) {
    if (!out.some(o => same(o, s))) out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

/** "1h 5m", "25m", or "under 1m". */
export function formatFocusTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return seconds > 0 ? 'under 1m' : '0m';
}
