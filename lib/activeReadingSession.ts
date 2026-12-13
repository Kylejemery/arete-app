import AsyncStorage from '@react-native-async-storage/async-storage';

// The reading session in progress on the Focus tab, kept outside the screen.
//
// The root layout renders routes with <Slot />, so opening a book's notes
// (/book/[key]) or All notes (/notes) unmounts the whole tab bar, the Focus
// screen with it. Its timer lived only in component state, so coming back to
// add a note or a quote showed 0:00 and a stopped timer, and the lock screen
// card was taken down on the way out. The session is kept here instead (in
// memory for a remount, in AsyncStorage for a relaunch) and the screen picks
// it up again when it mounts.
//
// The clock is worked out from dates, never counted up: elapsed seconds are
// (pausedAt, or now) minus startedAt minus the time spent paused before.

const KEY = 'arete.activeReadingSession.v1';

export type ActiveReading = {
  /** The book being read, as it was in current_books when the session started. */
  book: { id: string; title?: string; author?: string; [k: string]: unknown };
  startPage: number;
  /** When the session started (ms). */
  startedAt: number;
  /** Time spent paused before the current pause (ms). */
  pausedMs: number;
  /** When the current pause began (ms), or null while the clock runs. */
  pausedAt: number | null;
};

// undefined: not read yet this launch. null: no session in progress.
let cache: ActiveReading | null | undefined;

function isActiveReading(v: any): v is ActiveReading {
  return !!v && typeof v === 'object'
    && v.book && typeof v.book.id === 'string'
    && typeof v.startPage === 'number'
    && typeof v.startedAt === 'number' && v.startedAt > 0
    && typeof v.pausedMs === 'number'
    && (v.pausedAt === null || typeof v.pausedAt === 'number');
}

/** The session already known this launch, without waiting: undefined if not read yet. */
export function peekActiveReading(): ActiveReading | null | undefined {
  return cache;
}

/** The session in progress, if any (from memory, else from storage). */
export async function loadActiveReading(): Promise<ActiveReading | null> {
  if (cache !== undefined) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    // A save or clear that ran while storage was being read wins.
    if (cache === undefined) cache = isActiveReading(parsed) ? parsed : null;
  } catch {
    if (cache === undefined) cache = null;
  }
  return cache;
}

export function saveActiveReading(session: ActiveReading): void {
  cache = session;
  AsyncStorage.setItem(KEY, JSON.stringify(session)).catch(() => {});
}

export function clearActiveReading(): void {
  cache = null;
  AsyncStorage.removeItem(KEY).catch(() => {});
}

/** Seconds on the clock for this session at `now`. */
export function activeReadingSeconds(session: ActiveReading, now = Date.now()): number {
  const end = session.pausedAt ?? now;
  return Math.max(0, Math.floor((end - session.startedAt - session.pausedMs) / 1000));
}
