import type { SupabaseClient } from '@supabase/supabase-js';
import {
  emptyReviewRow,
  passedSessions,
  type PassedSession,
  type ProgressRow,
  type ReviewKind,
  type ReviewMap,
  type ReviewRow,
} from '@/lib/spaced-review';

// Where spaced review (lib/spaced-review.ts) is kept: one row per member and
// item in `spaced_review`, read and written as the member under row-level
// security, by the web course page and quiz (the browser client) and by the
// Arete app's Proctor route (the member's client on the server).
//
// Review is an addition to a session, never a condition of it. If the table
// cannot be read (the migration has not been applied, or the network
// failed), `loadReview` returns null and the session runs as it did before:
// no opening review question and no earlier questions in the quiz. A failed
// save is logged and dropped.

const TABLE = 'spaced_review';
const COLUMNS = 'item_id, kind, source_session, ease, interval_days, reps, lapses, due_at, asked_at, reviewed_at, last_grade';

type Db = Pick<SupabaseClient, 'from'>;

const num = (v: unknown, fallback: number): number => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
};
const iso = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

function toRow(r: Record<string, unknown>): ReviewRow {
  const kind: ReviewKind = r.kind === 'question' ? 'question' : 'objective';
  return {
    ...emptyReviewRow(String(r.item_id), kind, Math.floor(num(r.source_session, 0))),
    ease: num(r.ease, 2.5),
    interval_days: Math.max(0, num(r.interval_days, 0)),
    reps: Math.max(0, Math.floor(num(r.reps, 0))),
    lapses: Math.max(0, Math.floor(num(r.lapses, 0))),
    due_at: iso(r.due_at),
    asked_at: iso(r.asked_at),
    reviewed_at: iso(r.reviewed_at),
    last_grade: iso(r.last_grade),
  };
}

export interface ReviewState {
  /** Sessions before the current one that the member has passed. */
  passed: PassedSession[];
  reviews: ReviewMap;
}

/**
 * What review needs to know about the member in this course: which earlier
 * sessions are passed, and the schedule so far. Null when it could not be
 * read, in which case review is off for this visit.
 */
export async function loadReview(
  db: Db,
  userId: string,
  courseId: string,
  currentSession: number,
): Promise<ReviewState | null> {
  try {
    const [progress, rows] = await Promise.all([
      db.from('session_progress')
        .select('session_id, status, submitted_at, updated_at, grading')
        .eq('user_id', userId)
        .eq('course_id', courseId)
        .eq('status', 'passed')
        .lt('session_id', currentSession),
      db.from(TABLE).select(COLUMNS).eq('user_id', userId).eq('course_id', courseId),
    ]);
    if (progress.error) throw progress.error;
    if (rows.error) throw rows.error;
    const reviews: ReviewMap = {};
    for (const r of (rows.data ?? []) as unknown as Record<string, unknown>[]) {
      const row = toRow(r);
      reviews[row.item_id] = row;
    }
    return {
      passed: passedSessions((progress.data ?? []) as unknown as ProgressRow[], currentSession),
      reviews,
    };
  } catch (e) {
    console.warn('[spaced-review] could not read review; going on without it', e);
    return null;
  }
}

/** Saves review rows for the member. Returns false, without throwing, when the write failed. */
export async function saveReviewRows(db: Db, userId: string, courseId: string, rows: ReviewRow[]): Promise<boolean> {
  if (rows.length === 0) return true;
  try {
    const now = new Date().toISOString();
    const { error } = await db.from(TABLE).upsert(
      rows.map(r => ({ ...r, user_id: userId, course_id: courseId, updated_at: now })),
      { onConflict: 'user_id,item_id' },
    );
    if (error) throw error;
    return true;
  } catch (e) {
    console.warn('[spaced-review] could not save review', e);
    return false;
  }
}
