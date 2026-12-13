// The reading session in progress on /focus, kept outside the page.
//
// Opening a book's notes (/focus/book) or All notes (/focus/notes) is a new
// page, so the Focus page unmounts and its timer, which lived only in
// component state, came back at 0:00. The session is kept in this browser's
// localStorage instead and the page picks it up again when it mounts. Same
// idea as the phone app's lib/activeReadingSession.ts.
//
// The clock is worked out from dates, never counted up: elapsed seconds are
// (pausedAt, or now) minus startedAt minus the time spent paused before.

const KEY = 'arete.activeReadingSession.v1';

export type ActiveReading<B extends { id: string } = { id: string; title?: string; author?: string }> = {
  /** The book being read, as it was in current_books when the session started. */
  book: B;
  startPage: number;
  /** When the session started (ms). */
  startedAt: number;
  /** Time spent paused before the current pause (ms). */
  pausedMs: number;
  /** When the current pause began (ms), or null while the clock runs. */
  pausedAt: number | null;
};

function isActiveReading(v: unknown): v is ActiveReading {
  const s = v as ActiveReading | null;
  return !!s && typeof s === 'object'
    && !!s.book && typeof s.book.id === 'string'
    && typeof s.startPage === 'number'
    && typeof s.startedAt === 'number' && s.startedAt > 0
    && typeof s.pausedMs === 'number'
    && (s.pausedAt === null || typeof s.pausedAt === 'number');
}

export function loadActiveReading<B extends { id: string }>(): ActiveReading<B> | null {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isActiveReading(parsed) ? (parsed as unknown as ActiveReading<B>) : null;
  } catch {
    return null;
  }
}

export function saveActiveReading<B extends { id: string }>(session: ActiveReading<B>): void {
  try { localStorage.setItem(KEY, JSON.stringify(session)); } catch { /* ignore */ }
}

export function clearActiveReading(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** Seconds on the clock for this session at `now`. */
export function activeReadingSeconds(
  session: Pick<ActiveReading, 'startedAt' | 'pausedMs' | 'pausedAt'>,
  now = Date.now(),
): number {
  const end = session.pausedAt ?? now;
  return Math.max(0, Math.floor((end - session.startedAt - session.pausedMs) / 1000));
}
