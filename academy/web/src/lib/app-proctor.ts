import type { SupabaseClient } from '@supabase/supabase-js';
import { PHIL_CURRICULUM } from '@/data/curriculum';
import { COURSE_CONTENT } from '@/data/courseLanding';
import { PHIL_701_SESSIONS } from '@/data/phil701';
import { getSeminarObjectives, type Objective } from '@/data/objectives';
import { PHIL_702_SHAPE } from '@/lib/app-academy';
import { cleanThread, practicumLine, type ThreadMessage } from '@/lib/proctor-prompt';
import { sessionPointers } from '@/lib/proctor-sources';
import type { LadderPointers } from '@/lib/proctor-ladder';
import type { AreteTier } from '@/lib/tier';

// The Socratic Proctor for the Arete app: what the web course page knows
// about a session's seminar (its discussion prompt, its objectives, the
// assigned text), resolved on the server, plus the thread helpers the web
// page runs in the browser (lib/db.ts), here run as the member under RLS.
//
// The courses here are the ones whose web page keeps a saved, assessed
// Proctor thread. PHIL 705 and the language courses use a different chat
// on the web that keeps no thread, so the app sends those to the web.

export const PROCTOR_COURSES = new Set(['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-706', 'phil-707', 'phil-801']);

const AGENT_ID = 'socratic-proctor';

export interface ProctorSession {
  courseId: string;
  sessionId: number;
  title: string;
  discussionPrompt: string | null;
  rubric: Objective[];
  capstone: boolean;
  assignedText: string;
  /** Lesson parts and required reading the stuck student ladder may send the student to. */
  pointers: LadderPointers;
}

/** The seminar for one session, or null where the app has no Proctor for it. */
export function proctorSession(courseId: string, sessionId: number): ProctorSession | null {
  if (!PROCTOR_COURSES.has(courseId)) return null;
  const course = PHIL_CURRICULUM.find(c => c.id === courseId);
  const meta = course?.sessions.find(s => s.id === sessionId);
  const landing = COURSE_CONTENT[courseId];
  if (!course || !meta || !landing) return null;

  // The same order of sources the web course page uses for the prompt.
  const p701 = courseId === 'phil-701' ? PHIL_701_SESSIONS.find(s => s.id === sessionId) : undefined;
  const shaped = PHIL_702_SHAPE[courseId]?.sessions.find(s => s.id === sessionId);
  const discussionPrompt =
    landing.sessions[sessionId]?.prompt ??
    p701?.preSeminarBriefing.problem ??
    shaped?.briefing ??
    null;
  const isSeminar = !!(p701 ?? shaped)?.isSeminar;
  const { objectives, capstone } = getSeminarObjectives(courseId, sessionId, isSeminar);
  return {
    courseId,
    sessionId,
    title: meta.title,
    discussionPrompt,
    rubric: objectives,
    capstone,
    assignedText: landing.assignedText,
    pointers: sessionPointers(courseId, sessionId),
  };
}

/** The Academy's historical tier names, which the Proctor's prompt carries. */
export const ACADEMY_TIER: Record<AreteTier, string> = { free: 'auditor', premium: 'scholar', pro: 'fellow' };

export interface StoredMessage extends ThreadMessage { timestamp: number }
export interface ProctorThread { id: string; messages: StoredMessage[] }

/**
 * One persistent thread per (course, agent, course session), as the web page
 * keeps it. A legacy thread with no session number is adopted, as lib/db.ts
 * does, so the app and the web always open the same conversation.
 */
export async function getOrCreateThread(db: SupabaseClient, userId: string, courseId: string, sessionId: number): Promise<ProctorThread> {
  const base = () => db.from('academy_sessions').select('id, messages')
    .eq('user_id', userId).eq('course_id', courseId).eq('agent_id', AGENT_ID);

  const { data: existing, error } = await base()
    .eq('session_number', sessionId)
    .order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (existing) return existing as ProctorThread;

  const { data: legacy } = await base()
    .is('session_number', null)
    .order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (legacy) {
    const { data: adopted } = await db.from('academy_sessions')
      .update({ session_number: sessionId }).eq('id', legacy.id)
      .select('id, messages').single();
    return (adopted ?? legacy) as ProctorThread;
  }

  const { data: created, error: insertError } = await db.from('academy_sessions')
    .insert({ user_id: userId, course_id: courseId, agent_id: AGENT_ID, session_number: sessionId, messages: [] })
    .select('id, messages').single();
  if (insertError || !created) throw insertError ?? new Error('Could not open the Proctor thread');
  return created as ProctorThread;
}

/** Appends the exchange to the stored thread, reading it fresh first. */
export async function appendToThread(db: SupabaseClient, threadId: string, add: StoredMessage[]): Promise<void> {
  const { data, error } = await db.from('academy_sessions').select('messages').eq('id', threadId).single();
  if (error || !data) throw error ?? new Error('Proctor thread not found');
  const { error: updateError } = await db.from('academy_sessions')
    .update({ messages: [...(data.messages as StoredMessage[]), ...add], updated_at: new Date().toISOString() })
    .eq('id', threadId);
  if (updateError) throw updateError;
}

export const visibleThread = (t: ProctorThread) => cleanThread(t.messages ?? []);

export type StatusMap = Record<string, { status: string; note?: string }>;

/** The member's saved standing on each of the session's objectives. */
export async function objectiveStatus(db: SupabaseClient, userId: string, rubric: Objective[]): Promise<StatusMap> {
  if (rubric.length === 0) return {};
  const { data, error } = await db.from('objective_status')
    .select('objective_id, status, assessment_note')
    .eq('user_id', userId)
    .in('objective_id', rubric.map(o => o.id));
  if (error) throw error;
  const map: StatusMap = {};
  for (const r of data ?? []) map[r.objective_id as string] = { status: r.status as string, note: (r.assessment_note as string) ?? undefined };
  return map;
}

/** PHIL 706: the member's recent practicum entries, as the web page reads them. */
export async function practicumRecent(db: SupabaseClient, userId: string, courseId: string): Promise<string | null> {
  if (courseId !== 'phil-706') return null;
  const { data } = await db.from('practicum_logs')
    .select('episode, created_at')
    .eq('user_id', userId)
    .eq('course_id', 'phil-706')
    .order('created_at', { ascending: false })
    .limit(8);
  if (!data || data.length === 0) return null;
  return data.map(r => practicumLine(r.episode as Record<string, unknown>, r.created_at as string)).join('\n');
}

/** The Railway seminar endpoint the web page calls (it adds the corpus passages). */
export const SEMINAR_BACKEND = process.env.RAILWAY_BACKEND_URL || process.env.NEXT_PUBLIC_API_BASE_URL || '';
