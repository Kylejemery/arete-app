// Weekly reading recap for the Focus tab. The web twin is
// web/src/lib/weeklyRecap.ts and must stay identical apart from this line.
//
// Nothing here is stored. A week is Monday to Sunday in the reader's own
// time zone, and every figure is worked out from what Focus already keeps:
// the saved sessions (pages and time, by the local day each was saved, the
// same rule the daily target uses), the finished books list, and the notes
// on each book's page.

import { sessionTime } from './readingSessions';
import { dailyTotals, dayKey, type ReadingTarget } from './readingTarget';

export type RecapSession = {
  id?: string | number | null;
  date?: string | null;
  pagesRead?: number | null;
  duration?: number | null; // seconds
  bookTitle?: string | null;
  bookAuthor?: string | null;
};

export type RecapNote = {
  id?: string;
  book_key?: string;
  book_title?: string | null;
  kind?: string | null;
  body?: string | null;
  page?: number | null;
  created_at?: string | null;
};

export type RecapFinishedBook = {
  title?: string | null;
  author?: string | null;
  dateFinished?: string | null;
};

export interface RecapDay {
  key: string;
  /** M, T, W ... S, Monday first. */
  label: string;
  pages: number;
  seconds: number;
  /** Whether the daily target was met; null with no target or a day still to come. */
  met: boolean | null;
  isToday: boolean;
  isFuture: boolean;
}

export interface RecapBook {
  title: string;
  author: string | null;
  pages: number;
  seconds: number;
  sessions: number;
}

export interface WeeklyRecap {
  /** Monday, local midnight. */
  start: Date;
  /** "Nov 30 to Dec 6". */
  label: string;
  /** The week holding today. */
  isCurrent: boolean;
  pages: number;
  seconds: number;
  sessions: number;
  /** Days with at least one saved session. */
  daysRead: number;
  days: RecapDay[];
  /** Books read this week, most time first. */
  books: RecapBook[];
  /** Books marked finished this week. */
  finished: { title: string; author: string | null }[];
  notes: {
    total: number;
    quotes: number;
    ideas: number;
    pages: number;
    /** Newest first, at most three, quotes and ideas before bare page marks. */
    highlights: RecapNote[];
  };
  /**
   * The daily target as it is set now, applied to this week. daysCounted is
   * the days of the week so far, today only once met (seven for a past week). The streak is the
   * run of met days at the week's end: for this week, the live streak.
   */
  target: { unit: ReadingTarget['unit']; amount: number; daysMet: number; daysCounted: number; streak: number } | null;
  /** The week before, for a comparison line. */
  previous: { pages: number; seconds: number };
  /** False when nothing at all was read or noted this week. */
  hasActivity: boolean;
}

const LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

/** Monday at local midnight of the week holding d. */
export function weekStartOf(d: Date): Date {
  const back = (d.getDay() + 6) % 7; // Monday 0 ... Sunday 6
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back);
}

export function shiftWeeks(start: Date, weeks: number): Date {
  return addDays(start, weeks * 7);
}

export function sameWeek(a: Date, b: Date): boolean {
  return weekStartOf(a).getTime() === weekStartOf(b).getTime();
}

/** Sunday, the day the recap is brought forward. */
export function isRecapDay(now: Date = new Date()): boolean {
  return now.getDay() === 0;
}

export function weekLabel(start: Date): string {
  const end = addDays(start, 6);
  const left = `${MONTHS[start.getMonth()]} ${start.getDate()}`;
  const right = start.getMonth() === end.getMonth() ? `${end.getDate()}` : `${MONTHS[end.getMonth()]} ${end.getDate()}`;
  const year = end.getFullYear() !== new Date().getFullYear() ? `, ${end.getFullYear()}` : '';
  return `${left} to ${right}${year}`;
}

/** "5h 10m", "45m", "0m". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** The Monday of the earliest week with a session or a note, so paging back stops there. */
export function earliestWeekStart(sessions: RecapSession[] | null | undefined, notes: RecapNote[] | null | undefined): Date | null {
  let first = Infinity;
  for (const s of sessions ?? []) {
    const t = sessionTime(s);
    if (t > 0 && t < first) first = t;
  }
  for (const n of notes ?? []) {
    const t = n.created_at ? Date.parse(n.created_at) : NaN;
    if (Number.isFinite(t) && t < first) first = t;
  }
  return Number.isFinite(first) ? weekStartOf(new Date(first)) : null;
}

function streakEndingAt(met: (d: Date) => boolean, day: Date): number {
  let n = 0;
  for (let d = day; met(d); d = addDays(d, -1)) n++;
  return n;
}

export function computeWeeklyRecap(args: {
  sessions: RecapSession[] | null | undefined;
  notes?: RecapNote[] | null;
  finished?: RecapFinishedBook[] | null;
  target?: ReadingTarget | null;
  /** Any day in the week to sum; the current week when left out. */
  week?: Date;
  now?: Date;
}): WeeklyRecap {
  const now = args.now ?? new Date();
  const start = weekStartOf(args.week ?? now);
  const end = addDays(start, 7);
  const prevStart = addDays(start, -7);
  const todayKey = dayKey(now);
  const isCurrent = start.getTime() === weekStartOf(now).getTime();
  const inRange = (t: number, a: Date, b: Date) => t >= a.getTime() && t < b.getTime();

  const pagesByDay = dailyTotals(args.sessions, 'pages');
  const secondsByDay = dailyTotals(args.sessions, 'minutes');

  const goal = args.target ? (args.target.unit === 'pages' ? args.target.amount : args.target.amount * 60) : null;
  const totals = args.target?.unit === 'minutes' ? secondsByDay : pagesByDay;
  const metOn = (d: Date) => goal != null && (totals.get(dayKey(d)) ?? 0) >= goal;

  const days: RecapDay[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i);
    const key = dayKey(d);
    const isFuture = d.getTime() > now.getTime() && key !== todayKey;
    days.push({
      key,
      label: LABELS[i],
      pages: pagesByDay.get(key) ?? 0,
      seconds: secondsByDay.get(key) ?? 0,
      met: goal == null || isFuture ? null : metOn(d),
      isToday: key === todayKey,
      isFuture,
    });
  }

  let sessions = 0;
  let prevPages = 0;
  let prevSeconds = 0;
  const books = new Map<string, RecapBook>();
  for (const s of args.sessions ?? []) {
    const t = sessionTime(s);
    if (!t) continue;
    const pages = Math.max(0, Number(s.pagesRead) || 0);
    const secs = Math.max(0, Number(s.duration) || 0);
    if (inRange(t, prevStart, start)) {
      prevPages += pages;
      prevSeconds += secs;
      continue;
    }
    if (!inRange(t, start, end)) continue;
    sessions++;
    const title = String(s.bookTitle ?? '').trim() || 'Untitled';
    const key = `${norm(title)}|${norm(s.bookAuthor)}`;
    const b = books.get(key) ?? { title, author: s.bookAuthor?.trim() || null, pages: 0, seconds: 0, sessions: 0 };
    b.pages += pages;
    b.seconds += secs;
    b.sessions++;
    books.set(key, b);
  }

  const finished: WeeklyRecap['finished'] = [];
  for (const b of args.finished ?? []) {
    const t = b.dateFinished ? Date.parse(b.dateFinished) : NaN;
    if (Number.isFinite(t) && inRange(t, start, end)) {
      finished.push({ title: String(b.title ?? '').trim() || 'Untitled', author: b.author?.trim() || null });
    }
  }

  const weekNotes = (args.notes ?? [])
    .filter(n => {
      const t = n.created_at ? Date.parse(n.created_at) : NaN;
      return Number.isFinite(t) && inRange(t, start, end);
    })
    .sort((a, b) => Date.parse(b.created_at as string) - Date.parse(a.created_at as string));
  const withWords = weekNotes.filter(n => (n.kind === 'quote' || n.kind === 'idea') && String(n.body ?? '').trim());
  const highlights = [...withWords, ...weekNotes.filter(n => !withWords.includes(n) && String(n.body ?? '').trim())].slice(0, 3);

  const pages = days.reduce((sum, d) => sum + d.pages, 0);
  const seconds = days.reduce((sum, d) => sum + d.seconds, 0);

  let target: WeeklyRecap['target'] = null;
  if (args.target && goal != null) {
    // Today counts once it is met, so a morning doesn't read as a missed day.
    const counted = days.filter(d => !d.isFuture && (!d.isToday || d.met));
    // This week: the live streak (today if met, otherwise up to yesterday).
    // A past week: the run that was standing on its Sunday.
    let streak: number;
    if (isCurrent) {
      streak = streakEndingAt(metOn, metOn(now) ? now : addDays(now, -1));
    } else {
      streak = streakEndingAt(metOn, addDays(start, 6));
    }
    target = {
      unit: args.target.unit,
      amount: args.target.amount,
      daysMet: counted.filter(d => d.met).length,
      daysCounted: counted.length,
      streak,
    };
  }

  return {
    start,
    label: weekLabel(start),
    isCurrent,
    pages,
    seconds,
    sessions,
    daysRead: days.filter(d => d.pages > 0 || d.seconds > 0).length,
    days,
    books: [...books.values()].sort((a, b) => b.seconds - a.seconds || b.pages - a.pages),
    finished,
    notes: {
      total: weekNotes.length,
      quotes: weekNotes.filter(n => n.kind === 'quote').length,
      ideas: weekNotes.filter(n => n.kind === 'idea').length,
      pages: weekNotes.filter(n => n.kind === 'page').length,
      highlights,
    },
    target,
    previous: { pages: prevPages, seconds: prevSeconds },
    hasActivity: sessions > 0 || weekNotes.length > 0 || finished.length > 0,
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "142 pages · 5h 10m · 5 days", or a quiet line for an empty week. */
export function recapHeadline(r: WeeklyRecap): string {
  if (r.sessions === 0) return r.isCurrent ? 'No reading saved yet this week' : 'No reading saved that week';
  return `${plural(r.pages, 'page', 'pages')} · ${formatDuration(r.seconds)} · ${plural(r.daysRead, 'day', 'days')}`;
}

/** "38 more pages than the week before", or null when there is nothing to compare. */
export function comparisonLine(r: WeeklyRecap): string | null {
  if (r.sessions === 0 || (r.previous.pages === 0 && r.previous.seconds === 0)) return null;
  const diff = r.pages - r.previous.pages;
  if (r.pages > 0 || r.previous.pages > 0) {
    if (diff === 0) return 'Same pages as the week before';
    return `${plural(Math.abs(diff), 'page', 'pages')} ${diff > 0 ? 'more' : 'fewer'} than the week before`;
  }
  const mins = Math.round((r.seconds - r.previous.seconds) / 60);
  if (mins === 0) return 'Same time as the week before';
  return `${formatDuration(Math.abs(mins) * 60)} ${mins > 0 ? 'more' : 'less'} than the week before`;
}

/** "Target met 5 of 7 days · 9 day streak". */
export function targetLine(r: WeeklyRecap): string | null {
  const t = r.target;
  if (!t) return null;
  const met = `Target met ${t.daysMet} of ${plural(t.daysCounted, 'day', 'days')}`;
  return t.streak > 0 ? `${met} · ${t.streak} day streak` : met;
}

/** "3 notes: 2 quotes, 1 idea". */
export function notesLine(r: WeeklyRecap): string | null {
  const n = r.notes;
  if (n.total === 0) return null;
  const parts = [
    n.quotes ? plural(n.quotes, 'quote', 'quotes') : '',
    n.ideas ? plural(n.ideas, 'idea', 'ideas') : '',
    n.pages ? plural(n.pages, 'page mark', 'page marks') : '',
  ].filter(Boolean);
  return `${plural(n.total, 'note', 'notes')}${parts.length ? `: ${parts.join(', ')}` : ''}`;
}
