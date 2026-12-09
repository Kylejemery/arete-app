import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

// The Focus timer on the lock screen and in the Dynamic Island (an iOS Live
// Activity). The card itself is drawn by the AreteWidget extension
// (targets/widget/index.swift); this is the app side, through the local
// native module in modules/arete-live-activity.
//
// The clock on the card ticks by itself from the dates sent here, so the app
// only calls in when the timer changes state: start, pause, resume, stop.
//
// The module only exists in builds made with it (1.4.6 on), so every call is
// a no-op on older builds, on Android and on web, and when the member has
// turned Live Activities off for Arete. Errors never reach the timer.

export type TimerActivityKind = 'reading' | 'pomodoro';

export type TimerActivityState = {
  mode: 'focus' | 'break' | 'reading';
  /** The focus subject ("Work", "Meeting" ...), "Break" or the book's title. */
  title: string;
  /** A short second line, such as "from p. 42". */
  detail?: string;
  /** Reading: when the clock reads 0:00 (start plus time paused). Countdown: when this run started. */
  startMs: number;
  /** Countdown only: when it reaches 0:00. */
  endMs?: number;
  /** While paused: the seconds the clock shows, frozen. */
  pausedSeconds?: number;
};

type NativeModule = {
  areActivitiesEnabled(): boolean;
  show(kind: string, state: Record<string, unknown>): Promise<void>;
  end(kind: string): Promise<void>;
  endAll(): Promise<void>;
};

let cached: NativeModule | null | undefined;
function nativeModule(): NativeModule | null {
  if (cached !== undefined) return cached;
  cached = Platform.OS === 'ios'
    ? requireOptionalNativeModule<NativeModule>('AreteLiveActivity')
    : null;
  return cached;
}

// Calls run one at a time, in the order the member acted: a pause tapped
// while the start is still being requested updates the card after it
// exists, never before.
let queue: Promise<unknown> = Promise.resolve();
function enqueue(op: (mod: NativeModule) => Promise<unknown>): Promise<void> {
  const mod = nativeModule();
  if (!mod) return Promise.resolve();
  const run = queue.then(() => op(mod)).catch(() => {});
  queue = run;
  return run.then(() => {});
}

/** Shows the timer on the lock screen, or updates the card already there. */
export function showTimerActivity(kind: TimerActivityKind, state: TimerActivityState): Promise<void> {
  const payload: Record<string, unknown> = {
    mode: state.mode,
    title: state.title,
    detail: state.detail ?? '',
    startMs: state.startMs,
  };
  if (state.endMs != null) payload.endMs = state.endMs;
  if (state.pausedSeconds != null) payload.pausedSeconds = Math.max(0, Math.floor(state.pausedSeconds));
  return enqueue(mod => mod.show(kind, payload));
}

/** Takes the timer's card off the lock screen. */
export function endTimerActivity(kind: TimerActivityKind): Promise<void> {
  return enqueue(mod => mod.end(kind));
}

/**
 * Takes every timer card down. Called at launch: a timer only lives in the
 * running app, so a card left from before the app was closed shows a timer
 * that no longer exists.
 */
export function endAllTimerActivities(): Promise<void> {
  return enqueue(mod => mod.endAll());
}
