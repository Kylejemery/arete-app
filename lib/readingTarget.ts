// Daily reading target and streak for the Focus tab. The web twin is
// web/src/lib/readingTarget.ts and must stay identical.
//
// The target lives on reading_data.reading_target. Progress and the streak
// are not stored: they are worked out here from reading_sessions, by the
// local calendar day each session was saved on, so they follow the reader's
// own time zone and stay right when a session is edited or deleted.

import { sessionTime } from './readingSessions';

export type ReadingTargetUnit = 'pages' | 'minutes';
export interface ReadingTarget { unit: ReadingTargetUnit; amount: number }

export const MAX_TARGET: Record<ReadingTargetUnit, number> = { pages: 1000, minutes: 600 };
export const DEFAULT_TARGET: Record<ReadingTargetUnit, number> = { pages: 20, minutes: 30 };

type SessionLike = {
  id?: string | number | null;
  date?: string | null;
  pagesRead?: number | null;
  duration?: number | null; // seconds
};

/** A whole number from 1 to the unit's maximum, or null when unusable. */
export function parseTargetAmount(raw: string | number, unit: ReadingTargetUnit): number | null {
  const n = typeof raw === 'number' ? raw : parseInt(String(raw).trim(), 10);
  if (!Number.isFinite(n)) return null;
  const whole = Math.round(n);
  if (whole < 1 || whole > MAX_TARGET[unit]) return null;
  return whole;
}

/** The stored value as a target, or null for none or anything malformed. */
export function readReadingTarget(raw: unknown): ReadingTarget | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { unit?: unknown; amount?: unknown };
  if (r.unit !== 'pages' && r.unit !== 'minutes') return null;
  const amount = parseTargetAmount(r.amount as number, r.unit);
  return amount == null ? null : { unit: r.unit, amount };
}

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

/**
 * Pages, or seconds read, per local day. Minutes are kept as seconds so a
 * day is met only once the full target has been read.
 */
export function dailyTotals(sessions: SessionLike[] | null | undefined, unit: ReadingTargetUnit): Map<string, number> {
  const totals = new Map<string, number>();
  for (const s of sessions ?? []) {
    const t = sessionTime(s);
    if (!t) continue;
    const key = dayKey(new Date(t));
    const value = unit === 'pages' ? Math.max(0, Number(s.pagesRead) || 0) : Math.max(0, Number(s.duration) || 0);
    totals.set(key, (totals.get(key) ?? 0) + value);
  }
  return totals;
}

export interface TargetDay { key: string; label: string; met: boolean; isToday: boolean }

export interface TargetProgress {
  /** Today's amount in the target's unit (whole minutes for a minutes target). */
  today: number;
  target: number;
  unit: ReadingTargetUnit;
  /** 0 to 1, for a progress bar. */
  fraction: number;
  metToday: boolean;
  /** Consecutive days met, ending today if met, otherwise ending yesterday. */
  streak: number;
  /** True when the streak is still open: yesterday was met and today is not yet. */
  streakAtRisk: boolean;
  best: number;
  /** The last seven days, oldest first, ending today. */
  week: TargetDay[];
}

const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function computeTargetProgress(
  sessions: SessionLike[] | null | undefined,
  target: ReadingTarget,
  now: Date = new Date(),
): TargetProgress {
  const totals = dailyTotals(sessions, target.unit);
  const goal = target.unit === 'pages' ? target.amount : target.amount * 60;
  const met = (d: Date) => (totals.get(dayKey(d)) ?? 0) >= goal;

  const todayRaw = totals.get(dayKey(now)) ?? 0;
  const metToday = todayRaw >= goal;

  let streak = 0;
  for (let d = metToday ? now : shiftDays(now, -1); met(d); d = shiftDays(d, -1)) streak++;

  // Longest run across every day with reading on it.
  const metKeys = [...totals.entries()].filter(([, v]) => v >= goal).map(([k]) => k).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const key of metKeys) {
    const [y, m, d] = key.split('-').map(Number);
    const dayBefore = dayKey(new Date(y, m - 1, d - 1));
    run = prev === dayBefore ? run + 1 : 1;
    if (run > best) best = run;
    prev = key;
  }

  const week: TargetDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = shiftDays(now, -i);
    week.push({ key: dayKey(d), label: WEEKDAY[d.getDay()], met: met(d), isToday: i === 0 });
  }

  return {
    today: target.unit === 'pages' ? todayRaw : Math.floor(todayRaw / 60),
    target: target.amount,
    unit: target.unit,
    fraction: Math.min(1, goal > 0 ? todayRaw / goal : 0),
    metToday,
    streak,
    streakAtRisk: !metToday && streak > 0,
    best: Math.max(best, streak),
    week,
  };
}

/** "12 of 20 pages" / "18 of 30 minutes". */
export function progressLabel(p: TargetProgress): string {
  const noun = p.unit === 'pages' ? (p.target === 1 ? 'page' : 'pages') : (p.target === 1 ? 'minute' : 'minutes');
  return `${p.today} of ${p.target} ${noun}`;
}

/** The line under the bar, in the app's flat voice. */
export function streakLabel(p: TargetProgress): string {
  if (p.metToday) return p.streak === 1 ? 'Target met today' : `${p.streak} day streak`;
  if (p.streakAtRisk) return `${p.streak} day streak · read today to keep the chain`;
  return p.best > 0 ? `Best streak ${p.best} ${p.best === 1 ? 'day' : 'days'}` : 'Meet the target to start a streak';
}
