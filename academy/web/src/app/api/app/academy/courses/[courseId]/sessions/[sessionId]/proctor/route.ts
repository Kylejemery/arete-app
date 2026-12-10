import { appCaller, appError, type AppCaller } from '@/lib/app-academy-auth';
import { canOpenCourse } from '@/lib/app-academy';
import {
  ACADEMY_TIER,
  appendToThread,
  getOrCreateThread,
  objectiveStatus,
  practicumRecent,
  proctorSession,
  SEMINAR_BACKEND,
  visibleThread,
  type ProctorSession,
  type StatusMap,
  type StoredMessage,
} from '@/lib/app-proctor';
import { withOpener } from '@/lib/proctor-openers';
import { bearerOf, isSeminarCourse, seminarErrorResponse, seminarUnit, type SeminarUnitView } from '@/lib/app-seminar';
import { seminarAssignedText, seminarProctorContext } from '@/lib/seminar-track';
import { evaluateDialogue, EvaluatorUnavailable, type Status } from '@/lib/proctor-evaluator';
import {
  evaluationDue,
  pickTarget,
  proctorBasePrompt,
  proctorContext,
  SENDS_TO_ASSESSMENT,
} from '@/lib/proctor-prompt';

// /api/app/academy/courses/<courseId>/sessions/<n>/proctor — the Socratic
// Proctor for the Arete app. Bearer-authenticated (lib/app-academy-auth.ts);
// the thread and the objective standing are read and written as the member,
// under row-level security, in the same rows the web course page uses, so a
// conversation started on one continues on the other.
//
//   GET   the thread, the session's objectives and the member's standing.
//   POST  { message, state } sends one turn. The prompt is built here with
//         the web page's own builder (lib/proctor-prompt.ts) and answered by
//         the same Railway endpoint, model and corpus retrieval.
//   POST  { action: 'assess', state } runs the Evaluator over the thread
//         (lib/proctor-evaluator.ts) and saves the standing, as the web's
//         "Assess my understanding" does.
//
// `state` is what the web page keeps in memory between turns: the objective
// to ask about directly, the last one asked about, how many evaluations each
// open objective has gone without progress, and the turn of the last one.
//
// Seminar Track units (sem-NNN) have the web classroom's Proctor: the unit's
// readings and brief as context (lib/seminar-track.ts), no objectives and no
// assessment.

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const MAX_MESSAGE = 8000;

type Params = { params: Promise<{ courseId: string; sessionId: string }> };

interface ClientState {
  targetId?: string | null;
  lastTargetId?: string | null;
  stagnation?: Record<string, number>;
  suggestedRemediate?: boolean;
  lastEvalTurn?: number;
}

type Resolved =
  | { kind: 'course'; caller: AppCaller; seminar: ProctorSession }
  | { kind: 'track'; caller: AppCaller; track: SeminarUnitView };

async function resolve(request: Request, { params }: Params): Promise<Resolved | Response> {
  const caller = await appCaller(request);
  const { courseId, sessionId } = await params;
  const n = Number(sessionId);
  if (!Number.isInteger(n) || n < 1) return Response.json({ error: 'No such session.' }, { status: 404 });
  if (isSeminarCourse(courseId)) {
    // A Seminar Track unit, read as the web classroom reads it.
    return { kind: 'track', caller, track: await seminarUnit(bearerOf(request), courseId, n) };
  }
  if (!canOpenCourse(courseId, caller)) {
    return Response.json({ error: 'This course is part of Arete Premium.', upgrade: true }, { status: 403 });
  }
  const seminar = proctorSession(courseId, n);
  if (!seminar) return Response.json({ error: 'The Proctor for this session is on the Academy site.' }, { status: 404 });
  return { kind: 'course', caller, seminar };
}

function objectivesOut(seminar: ProctorSession, status: StatusMap) {
  return seminar.rubric.map(o => ({
    id: o.id,
    description: o.description,
    status: (status[o.id]?.status ?? 'not_demonstrated') as Status,
    note: status[o.id]?.note ?? null,
  }));
}

function cleanState(raw: unknown): ClientState {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const stagnation: Record<string, number> = {};
  if (s.stagnation && typeof s.stagnation === 'object') {
    for (const [k, v] of Object.entries(s.stagnation as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) stagnation[k] = Math.max(0, Math.min(50, Math.floor(v)));
    }
  }
  return {
    targetId: typeof s.targetId === 'string' ? s.targetId : null,
    lastTargetId: typeof s.lastTargetId === 'string' ? s.lastTargetId : null,
    stagnation,
    suggestedRemediate: s.suggestedRemediate === true,
    lastEvalTurn: typeof s.lastEvalTurn === 'number' && s.lastEvalTurn >= 0 ? Math.floor(s.lastEvalTurn) : 0,
  };
}

export async function GET(request: Request, ctx: Params) {
  try {
    const r = await resolve(request, ctx);
    if (r instanceof Response) return r;
    if (r.kind === 'track') {
      const { caller, track } = r;
      const thread = await getOrCreateThread(caller.db, caller.userId, track.course.id, track.unit.unit_number);
      // The web classroom's Proctor panel: no discussion prompt and no
      // objective assessment, only the conversation about the readings.
      return Response.json({
        proctor: { name: 'The Socratic Proctor', tagline: 'Bring the objection the seminar leaves standing.' },
        session: { title: track.unit.title, prompt: null, capstone: false },
        messages: visibleThread(thread).map(m => ({ role: m.role, content: m.content })),
        objectives: [],
      }, { headers: NO_STORE });
    }
    const { caller, seminar } = r;
    const [thread, status] = await Promise.all([
      getOrCreateThread(caller.db, caller.userId, seminar.courseId, seminar.sessionId),
      objectiveStatus(caller.db, caller.userId, seminar.rubric),
    ]);
    return Response.json({
      proctor: { name: 'The Socratic Proctor', tagline: 'I do not lecture. I question.' },
      session: { title: seminar.title, prompt: seminar.discussionPrompt, capstone: seminar.capstone },
      // An empty session opens on the Proctor's question (PHIL 701), as on
      // the web; it is saved with the member's first reply.
      messages: withOpener(visibleThread(thread), seminar.courseId, seminar.sessionId).messages
        .map(m => ({ role: m.role, content: m.content })),
      objectives: objectivesOut(seminar, status),
    }, { headers: NO_STORE });
  } catch (err) {
    return seminarErrorResponse(err) ?? appError(err);
  }
}

export async function POST(request: Request, ctx: Params) {
  try {
    const r = await resolve(request, ctx);
    if (r instanceof Response) return r;
    const body = await request.json().catch(() => null) as { message?: unknown; action?: unknown; state?: unknown } | null;
    if (!body) return Response.json({ error: 'Send a message.' }, { status: 400 });
    if (r.kind === 'track') {
      if (body.action === 'assess') {
        return Response.json({ error: 'This seminar has no objectives to assess.' }, { status: 400 });
      }
      return sendTrack(r.caller, r.track, body.message);
    }
    const { caller, seminar } = r;
    const state = cleanState(body.state);
    if (body.action === 'assess') return assess(caller, seminar, state);
    return send(caller, seminar, state, body.message);
  } catch (err) {
    return seminarErrorResponse(err) ?? appError(err);
  }
}

/**
 * One turn with the Proctor on the Railway seminar endpoint (the web's model
 * and corpus retrieval). As on the web, the thread is written only once the
 * exchange succeeded. Returns the reply, or null when there was none.
 */
async function askProctor(
  caller: AppCaller,
  courseId: string,
  sessionNumber: number,
  threadId: string,
  systemPrompt: string,
  newMessages: { role: string; content: string }[],
  toSave: StoredMessage[],
): Promise<string | null> {
  let reply: string | undefined;
  try {
    const res = await fetch(`${SEMINAR_BACKEND}/api/academy/seminar`, {
      method: 'POST',
      // The seminar route answers signed-in members only, so the member's own
      // token goes with the turn (server/lib/academy-guard.js).
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${caller.token}` },
      body: JSON.stringify({
        courseId,
        agentId: 'socratic-proctor',
        sessionId: threadId,
        systemPrompt,
        userId: caller.userId,
        sessionNumber,
        messages: newMessages.map(m => ({ role: m.role, content: m.content })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    reply = res.ok ? (data.content?.[0]?.text ?? data.response) : undefined;
  } catch (e) {
    console.error('[api/app/academy/proctor] seminar', e);
  }
  if (!reply) return null;
  const assistantMsg: StoredMessage = { role: 'assistant', content: reply, timestamp: Date.now() };
  await appendToThread(caller.db, threadId, [...toSave, assistantMsg]);
  return reply;
}

function checkMessage(raw: unknown): string | Response {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return Response.json({ error: 'Write something to send.' }, { status: 400 });
  if (text.length > MAX_MESSAGE) return Response.json({ error: 'That message is too long to send.' }, { status: 400 });
  if (!SEMINAR_BACKEND) return Response.json({ error: 'The seminar room is not configured.' }, { status: 503 });
  return text;
}

/** A turn in a Seminar Track unit, with the web classroom's prompt. */
async function sendTrack(caller: AppCaller, track: SeminarUnitView, raw: unknown): Promise<Response> {
  const text = checkMessage(raw);
  if (text instanceof Response) return text;
  const { course, unit, detail } = track;
  const thread = await getOrCreateThread(caller.db, caller.userId, course.id, unit.unit_number);
  const userMsg: StoredMessage = { role: 'user', content: text, timestamp: Date.now() };
  const newMessages = [...visibleThread(thread), userMsg];
  const systemPrompt = proctorBasePrompt(course.id, seminarAssignedText(course, detail), ACADEMY_TIER[caller.tier]) +
    '\n\n' + seminarProctorContext(course, unit, detail);
  const reply = await askProctor(caller, course.id, unit.unit_number, thread.id, systemPrompt, newMessages, [userMsg]);
  if (!reply) {
    return Response.json({ error: 'The Proctor could not answer just now. Send your message again.' }, { status: 502 });
  }
  return Response.json({ reply, assessNudge: false, assessDue: false, targetUsed: null }, { headers: NO_STORE });
}

async function send(caller: AppCaller, seminar: ProctorSession, state: ClientState, raw: unknown): Promise<Response> {
  const text = checkMessage(raw);
  if (text instanceof Response) return text;

  const [thread, status, practicum] = await Promise.all([
    getOrCreateThread(caller.db, caller.userId, seminar.courseId, seminar.sessionId),
    objectiveStatus(caller.db, caller.userId, seminar.rubric),
    practicumRecent(caller.db, caller.userId, seminar.courseId),
  ]);
  // The first reply in an empty session answers the Proctor's opener, so the
  // opener goes into the thread ahead of it.
  const { messages: history, unsaved: opener } = withOpener(visibleThread(thread), seminar.courseId, seminar.sessionId);
  const userMsg: StoredMessage = { role: 'user', content: text, timestamp: Date.now() };
  const newMessages = [...history, userMsg];

  const targetObjective = state.targetId ? seminar.rubric.find(o => o.id === state.targetId) : undefined;
  const target = targetObjective && status[targetObjective.id]?.status !== 'demonstrated'
    ? { description: targetObjective.description, note: status[targetObjective.id]?.note }
    : null;

  const systemPrompt = proctorBasePrompt(seminar.courseId, seminar.assignedText, ACADEMY_TIER[caller.tier]) + '\n\n' +
    proctorContext({
      courseId: seminar.courseId,
      sessionId: seminar.sessionId,
      sessionTitle: seminar.title,
      discussionPrompt: seminar.discussionPrompt,
      rubric: seminar.rubric,
      objectiveStatus: status,
      target,
      suggestedRemediate: !!state.suggestedRemediate,
      capstone: seminar.capstone,
      practicumRecent: practicum,
    }).join('\n\n');

  const reply = await askProctor(caller, seminar.courseId, seminar.sessionId, thread.id, systemPrompt, newMessages, opener ? [opener, userMsg] : [userMsg]);
  if (!reply) {
    return Response.json({ error: 'The Proctor could not answer just now. Send your message again.' }, { status: 502 });
  }

  const studentTurns = newMessages.filter(m => m.role === 'user').length;
  return Response.json({
    reply,
    // The Proctor sent the student to "Assess my understanding".
    assessNudge: SENDS_TO_ASSESSMENT.test(reply),
    // The web's cadence: every 5 student turns, or when the student asks.
    assessDue: seminar.rubric.length > 0 && evaluationDue(studentTurns, state.lastEvalTurn ?? 0, text),
    // The direct question has been asked; the next evaluation picks again.
    targetUsed: target ? state.targetId : null,
  }, { headers: NO_STORE });
}

async function assess(caller: AppCaller, seminar: ProctorSession, state: ClientState): Promise<Response> {
  if (seminar.rubric.length === 0) return Response.json({ error: 'This session has no objectives to assess.' }, { status: 400 });
  const [thread, prior] = await Promise.all([
    getOrCreateThread(caller.db, caller.userId, seminar.courseId, seminar.sessionId),
    objectiveStatus(caller.db, caller.userId, seminar.rubric),
  ]);
  const msgs = visibleThread(thread);
  if (!msgs.some(m => m.role === 'user')) {
    return Response.json({ error: 'Answer the Proctor first, then ask to be assessed.' }, { status: 400 });
  }

  let result;
  try {
    result = await evaluateDialogue({
      courseId: seminar.courseId,
      sessionId: seminar.sessionId,
      userId: caller.userId,
      capstone: seminar.capstone,
      turnCount: msgs.length,
      objectives: seminar.rubric.map(o => ({ id: o.id, description: o.description })),
      transcript: msgs.slice(-40).map(m => ({ role: m.role, content: m.content })),
      priorStatus: seminar.rubric.map(o => ({
        objective_id: o.id,
        status: (prior[o.id]?.status ?? 'not_demonstrated') as Status,
        stagnation: state.stagnation?.[o.id] ?? 0,
      })),
    });
  } catch (e) {
    if (e instanceof EvaluatorUnavailable) {
      return Response.json({ error: 'The assessment could not run just now. Try again.' }, { status: 502 });
    }
    throw e;
  }

  // Persist the standing and the raw evaluation, as the web page does.
  const now = new Date().toISOString();
  const { error: upsertError } = await caller.db.from('objective_status').upsert(
    result.objectives.map(o => ({
      user_id: caller.userId,
      objective_id: o.objective_id,
      status: o.status,
      evidence: o.evidence,
      assessment_note: o.assessment_note,
      misconceptions: o.misconceptions,
      updated_at: now,
    })),
    { onConflict: 'user_id,objective_id' },
  );
  if (upsertError) throw upsertError;
  await caller.db.from('evaluations').insert({
    user_id: caller.userId,
    course_id: seminar.courseId,
    session_id: seminar.sessionId,
    raw_response: result,
    turn_count: msgs.length,
  });

  const map: StatusMap = {};
  const stagnation: Record<string, number> = {};
  for (const o of result.objectives) {
    map[o.objective_id] = { status: o.status, note: o.assessment_note };
    stagnation[o.objective_id] = o.status === 'not_demonstrated' ? (state.stagnation?.[o.objective_id] ?? 0) + 1 : 0;
  }
  const next = pickTarget(seminar.rubric, map, state.lastTargetId ?? null);
  return Response.json({
    objectives: objectivesOut(seminar, map),
    state: {
      targetId: next?.id ?? null,
      lastTargetId: state.lastTargetId ?? null,
      stagnation,
      suggestedRemediate: result.session_recommendation === 'remediate',
      lastEvalTurn: msgs.filter(m => m.role === 'user').length,
    },
  }, { headers: NO_STORE });
}
