import type { SupabaseClient } from '@supabase/supabase-js';
import { emptyLadderRow, type LadderMap, type LadderPointers, type LadderRow } from '@/lib/proctor-ladder';

// Where the stuck student ladder (lib/proctor-ladder.ts) is kept: one row per
// member and objective in `proctor_ladder`, read and written as the member
// under row-level security, by the web course page (the browser client) and
// by the Arete app's Proctor route (the member's client on the server).
//
// The ladder is an aid to the dialogue, never a condition of it. If the
// table cannot be read or written (the migration has not been applied, or
// the network failed), these return quietly and the dialogue goes on: the
// web page keeps the ladder in memory for the visit, and the app's route,
// which has no memory between turns, leaves the ladder off.

const TABLE = 'proctor_ladder';
const COLUMNS =
  'objective_id, rung, rung_at, rung_pending, highest_rung, times_stuck, open_assessments, assessed_at, helped_at, recheck_asked_at, recheck_passed_at';

type Db = Pick<SupabaseClient, 'from'>;

const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
const iso = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

function toRow(r: Record<string, unknown>): LadderRow {
  return {
    ...emptyLadderRow(String(r.objective_id)),
    rung: int(r.rung),
    rung_at: iso(r.rung_at),
    rung_pending: r.rung_pending === true,
    highest_rung: int(r.highest_rung),
    times_stuck: int(r.times_stuck),
    open_assessments: int(r.open_assessments),
    assessed_at: iso(r.assessed_at),
    helped_at: iso(r.helped_at),
    recheck_asked_at: iso(r.recheck_asked_at),
    recheck_passed_at: iso(r.recheck_passed_at),
  };
}

/** The member's ladder rows for these objectives, or null when they could not be read. */
export async function loadLadder(db: Db, userId: string, objectiveIds: string[]): Promise<LadderMap | null> {
  const map: LadderMap = {};
  if (objectiveIds.length === 0) return map;
  try {
    const { data, error } = await db.from(TABLE).select(COLUMNS).eq('user_id', userId).in('objective_id', objectiveIds);
    if (error) throw error;
    for (const r of (data ?? []) as unknown as Record<string, unknown>[]) {
      const row = toRow(r);
      map[row.objective_id] = row;
    }
  } catch (e) {
    console.warn('[proctor-ladder] could not read the ladder; going on without it', e);
    return null;
  }
  return map;
}

/** Saves ladder rows for the member. Returns false, without throwing, when the write failed. */
export async function saveLadderRows(
  db: Db,
  userId: string,
  courseId: string,
  sessionId: number,
  rows: LadderRow[],
): Promise<boolean> {
  if (rows.length === 0) return true;
  try {
    const now = new Date().toISOString();
    const { error } = await db.from(TABLE).upsert(
      rows.map(r => ({ ...r, user_id: userId, course_id: courseId, session_id: sessionId, updated_at: now })),
      { onConflict: 'user_id,objective_id' },
    );
    if (error) throw error;
    return true;
  } catch (e) {
    console.warn('[proctor-ladder] could not save the ladder', e);
    return false;
  }
}

/** A session's lesson parts and required reading, as the ladder's second and last rungs name them. */
export function ladderPointers(session?: {
  parts?: { title: string }[];
  preSeminarBriefing?: { requiredReading?: { source: string; passage: string }[] };
} | null): LadderPointers {
  return {
    parts: (session?.parts ?? []).map(p => p.title).filter(Boolean),
    readings: (session?.preSeminarBriefing?.requiredReading ?? [])
      .map(r => [r.source, r.passage].filter(Boolean).join(', '))
      .filter(Boolean),
  };
}
