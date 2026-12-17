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
import { proctorOpener, withOpener } from '@/lib/proctor-openers';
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
import {
  helpedForEvaluation,
  helpedLabel,
  ladderAfterAssessment,
  ladderEnabled,
  ladderTurn,
  markFor,
  type LadderMap,
  type LadderMark,
} from '@/lib/proctor-ladder';
import { loadLadder, saveLadderRows } from '@/lib/proctor-ladder-store';
import { reviewObjectives } from '@/data/review-prompts';
import {
  dueObjective,
  emptyReviewRow,
  markAsked,
  reviewAfterAssessment,
  reviewBeingAnswered,
  reviewEnabled,
  reviewForEvaluation,
  reviewOpenerText,
} from '@/lib/spaced-review';
import { loadReview, saveReviewRows, type ReviewState } from '@/lib/spaced-review-store';
import {
  practiceBeingAnswered,
  practiceDue,
  practiceEnabled,
  practiceOpenerText,
  teachBackEnabled,
  teachBackMark,
  teachBackTurn,
} from '@/lib/proctor-methods';
import { sessionPractice, sessionWorkedCases } from '@/lib/proctor-sources';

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
// The stuck student ladder (lib/proctor-ladder.ts, PHIL 701) is not part of
// `state`: it is read from and saved to the member's `proctor_ladder` rows on
// every turn, so a student who types "I'm stuck" in the app gets the same
// rising help as on the web with no change to the app. Where those rows
// cannot be read, the ladder is off and the turn goes on as before.
//
// Spaced review (lib/spaced-review.ts, the courses in REVIEW_COURSES) is not part of `state`
// either. A session with no thread yet opens on one question from an earlier
// session the member has passed, when one is due; the reply to the member's
// answer responds to it and then asks the session's own opening question; and
// the next assessment judges that answer and sets the item's next date in the
// member's `spaced_review` rows. All of it is in the thread and the prompt,
// so the app needs no change. Where those rows cannot be read, review is off.
//
// Teach it back and practice follow up (lib/proctor-methods.ts) are not part
// of `state` either: each lives in a mark on the Proctor's reply in the
// thread, so the next turn reads where it stands from the thread alone, on
// the app or the web.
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

/** The member's ladder rows for this seminar, or null where the ladder does not run. */
async function ladderFor(caller: AppCaller, seminar: ProctorSession): Promise<LadderMap | null> {
  if (seminar.rubric.length === 0 || !ladderEnabled(seminar.courseId, seminar.capstone)) return null;
  return loadLadder(caller.db, caller.userId, seminar.rubric.map(o => o.id));
}

/** What spaced review knows of the member here, or null where review does not run. */
async function reviewFor(caller: AppCaller, seminar: ProctorSession): Promise<ReviewState | null> {
  if (!reviewEnabled(seminar.courseId, seminar.capstone)) return null;
  return loadReview(caller.db, caller.userId, seminar.courseId, seminar.sessionId);
}

/** The review question a new dialogue opens on, or null when none is due. */
function openingReview(seminar: ProctorSession, review: ReviewState | null, now: number) {
  if (!review) return null;
  const o = dueObjective({
    objectives: reviewObjectives(seminar.courseId, seminar.sessionId),
    passed: review.passed,
    reviews: review.reviews,
    now,
  });
  return o ? { objective: o.id, text: reviewOpenerText(o) } : null;
}

/** The question about the last session's practice a new dialogue asks, or null when none is due. */
function openingPractice(seminar: ProctorSession, review: ReviewState | null, now: number) {
  if (!review || !practiceEnabled(seminar.courseId, seminar.capstone)) return null;
  const p = practiceDue({
    session: seminar.sessionId,
    passed: review.passed,
    previous: sessionPractice(seminar.courseId, seminar.sessionId - 1),
    now,
  });
  return p ? { session: p.session, text: practiceOpenerText(p) } : null;
}

function objectivesOut(seminar: ProctorSession, status: StatusMap, ladder: LadderMap | null = null) {
  return seminar.rubric.map(o => {
    const st = (status[o.id]?.status ?? 'not_demonstrated') as Status;
    // The app shows `note` under the objective, so what a helped objective
    // still needs goes in front of it; `helped` carries it alone.
    const helped = ladder ? helpedLabel(ladder[o.id], st) : null;
    const note = status[o.id]?.note ?? null;
    return {
      id: o.id,
      description: o.description,
      status: st,
      note: helped ? (note ? `${helped} ${note}` : helped) : note,
      helped,
    };
  });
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
    const [thread, status, ladder] = await Promise.all([
      getOrCreateThread(caller.db, caller.userId, seminar.courseId, seminar.sessionId),
      objectiveStatus(caller.db, caller.userId, seminar.rubric),
      ladderFor(caller, seminar),
    ]);
    // A session with no thread yet may open on a review question.
    const saved = visibleThread(thread);
    const now = Date.now();
    const reviewState = saved.length === 0 ? await reviewFor(caller, seminar) : null;
    const review = openingReview(seminar, reviewState, now);
    const practice = review ? null : openingPractice(seminar, reviewState, now);
    return Response.json({
      proctor: { name: 'The Socratic Proctor', tagline: 'I do not lecture. I question.' },
      session: { title: seminar.title, prompt: seminar.discussionPrompt, capstone: seminar.capstone },
      // An empty session opens on the Proctor's question (PHIL 701), as on
      // the web; it is saved with the member's first reply.
      messages: withOpener(saved, seminar.courseId, seminar.sessionId, 'socratic-proctor', now, review, practice).messages
        .map(m => ({ role: m.role, content: m.content })),
      objectives: objectivesOut(seminar, status, ladder),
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
  marks: Partial<Pick<StoredMessage, 'ladder' | 'teachBack' | 'practice'>> = {},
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
  const assistantMsg: StoredMessage = { role: 'assistant', content: reply, timestamp: Date.now(), ...marks };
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

  const [thread, status, practicum, ladder] = await Promise.all([
    getOrCreateThread(caller.db, caller.userId, seminar.courseId, seminar.sessionId),
    objectiveStatus(caller.db, caller.userId, seminar.rubric),
    practicumRecent(caller.db, caller.userId, seminar.courseId),
    ladderFor(caller, seminar),
  ]);
  // The first reply in an empty session answers the Proctor's opener, so the
  // opener goes into the thread ahead of it.
  // When a review is due, the opener is the review question (as GET showed
  // it), and this first reply is the member's answer to it.
  const saved = visibleThread(thread);
  const sentAt = Date.now();
  const reviewState = saved.length === 0 ? await reviewFor(caller, seminar) : null;
  const opening = openingReview(seminar, reviewState, sentAt);
  // With a review due too, the practice question comes in the reply to the
  // review answer rather than as the opener.
  const practiceOpening = openingPractice(seminar, reviewState, sentAt);
  const { messages: history, unsaved: opener } = withOpener(
    saved, seminar.courseId, seminar.sessionId, 'socratic-proctor', sentAt, opening, opening ? null : practiceOpening,
  );
  const userMsg: StoredMessage = { role: 'user', content: text, timestamp: sentAt };
  const newMessages = [...history, userMsg];
  const answered = reviewBeingAnswered(history);
  const reviewed = answered
    ? reviewObjectives(seminar.courseId, seminar.sessionId).find(o => o.id === answered.objective) ?? null
    : null;
  // The reply to a review answer asks about the practice, when one is due.
  const practiceNext = reviewed ? practiceOpening : null;
  // This message reports on the last session's practice.
  const reported = practiceBeingAnswered(history);
  const practiceReport = reported ? sessionPractice(seminar.courseId, reported.session) : null;
  const answering = !!(reviewed || practiceReport);

  const targetObjective = state.targetId ? seminar.rubric.find(o => o.id === state.targetId) : undefined;
  const target = targetObjective && status[targetObjective.id]?.status !== 'demonstrated'
    ? { description: targetObjective.description, note: status[targetObjective.id]?.note }
    : null;

  // The stuck student ladder: a sign that the student is stuck raises the
  // help one rung for this reply; a new case owed after heavy help is posed.
  // The answer to a review question is not an answer about this session, so
  // the ladder does not read it.
  const turn = ladder && !answering
    ? ladderTurn({
        rubric: seminar.rubric,
        status,
        ladder,
        studentMessages: newMessages.filter(m => m.role === 'user').map(m => m.content),
        targetId: target ? state.targetId : null,
        lastTargetId: state.lastTargetId,
        now: userMsg.timestamp,
      })
    : null;
  const directive = turn?.directive ?? null;
  // Teach it back, when the ladder has nothing for this reply.
  const teach = seminar.rubric.length > 0 && teachBackEnabled(seminar.courseId, seminar.capstone) && !answering && !directive
    ? teachBackTurn({ rubric: seminar.rubric, status, thread: history, targetId: target ? state.targetId ?? null : null })
    : null;
  // The direct question is asked in this reply, as itself or as the start of a teach back.
  const askingTarget = !!target && !!targetObjective && !directive && !answering &&
    (!teach || (teach.stage === 'start' && teach.objective.id === targetObjective.id));
  const mark: LadderMark | null = directive
    ? markFor(directive)
    : ladder && targetObjective && askingTarget ? { objective: targetObjective.id, target: true } : null;

  const systemPrompt = proctorBasePrompt(seminar.courseId, seminar.assignedText, ACADEMY_TIER[caller.tier]) + '\n\n' +
    proctorContext({
      courseId: seminar.courseId,
      sessionId: seminar.sessionId,
      sessionTitle: seminar.title,
      discussionPrompt: seminar.discussionPrompt,
      rubric: seminar.rubric,
      objectiveStatus: status,
      target,
      suggestedRemediate: ladder ? false : !!state.suggestedRemediate,
      capstone: seminar.capstone,
      practicumRecent: practicum,
      ladder: directive ? { directive, pointers: seminar.pointers } : null,
      review: reviewed
        ? { description: reviewed.description, todaysOpener: practiceNext?.text ?? proctorOpener(seminar.courseId, seminar.sessionId) }
        : null,
      practice: practiceReport
        ? { assignment: practiceReport, todaysOpener: proctorOpener(seminar.courseId, seminar.sessionId) }
        : null,
      teachBack: teach,
      workedCases: sessionWorkedCases(seminar.courseId, seminar.sessionId),
    }).join('\n\n');

  const reply = await askProctor(caller, seminar.courseId, seminar.sessionId, thread.id, systemPrompt, newMessages, opener ? [opener, userMsg] : [userMsg], {
    ...(mark ? { ladder: mark } : {}),
    ...(teach ? { teachBack: teachBackMark(teach) } : {}),
    ...(practiceNext ? { practice: { session: practiceNext.session } } : {}),
  });
  if (!reply) {
    return Response.json({ error: 'The Proctor could not answer just now. Send your message again.' }, { status: 502 });
  }
  if (turn?.row) await saveLadderRows(caller.db, caller.userId, seminar.courseId, seminar.sessionId, [turn.row]);
  // The review question has now been put and answered; the next assessment judges it.
  if (reviewed && reviewState) {
    const row = reviewState.reviews[reviewed.id] ?? emptyReviewRow(reviewed.id, 'objective', reviewed.session);
    await saveReviewRows(caller.db, caller.userId, seminar.courseId, [markAsked(row, sentAt)]);
  }

  const studentTurns = newMessages.filter(m => m.role === 'user').length;
  return Response.json({
    reply,
    // The Proctor sent the student to "Assess my understanding".
    assessNudge: SENDS_TO_ASSESSMENT.test(reply),
    // The web's cadence: every 5 student turns, or when the student asks.
    assessDue: seminar.rubric.length > 0 && evaluationDue(studentTurns, state.lastEvalTurn ?? 0, text),
    // The direct question has been asked; the next evaluation picks again.
    // (A reply the ladder, a review, a practice report or a teach back under
    // way took did not ask it.)
    targetUsed: askingTarget ? state.targetId : null,
  }, { headers: NO_STORE });
}

async function assess(caller: AppCaller, seminar: ProctorSession, state: ClientState): Promise<Response> {
  if (seminar.rubric.length === 0) return Response.json({ error: 'This session has no objectives to assess.' }, { status: 400 });
  const [thread, prior, ladder] = await Promise.all([
    getOrCreateThread(caller.db, caller.userId, seminar.courseId, seminar.sessionId),
    objectiveStatus(caller.db, caller.userId, seminar.rubric),
    ladderFor(caller, seminar),
  ]);
  const msgs = visibleThread(thread);
  if (!msgs.some(m => m.role === 'user')) {
    return Response.json({ error: 'Answer the Proctor first, then ask to be assessed.' }, { status: 400 });
  }

  // Objectives the Proctor gave heavy help with count only on a new case
  // answered alone; the Evaluator is told which they are.
  const sent = msgs.slice(-40);
  const helped = ladder ? helpedForEvaluation(seminar.rubric, ladder, sent) : [];
  // A dialogue that opened on a review question has that answer judged too,
  // once; the verdict sets the item's next date and nothing else.
  const reviewState = sent[0]?.review ? await reviewFor(caller, seminar) : null;
  const reviewItems = reviewState ? reviewObjectives(seminar.courseId, seminar.sessionId) : [];
  const review = reviewState ? reviewForEvaluation(sent, reviewState.reviews, reviewItems) : null;

  let result;
  try {
    result = await evaluateDialogue({
      courseId: seminar.courseId,
      sessionId: seminar.sessionId,
      userId: caller.userId,
      capstone: seminar.capstone,
      turnCount: msgs.length,
      objectives: seminar.rubric.map(o => ({ id: o.id, description: o.description })),
      transcript: sent.map(m => ({ role: m.role, content: m.content })),
      helped,
      review,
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

  if (result.review && reviewState) {
    const item = reviewItems.find(o => o.id === result.review!.objective_id);
    if (item) {
      await saveReviewRows(caller.db, caller.userId, seminar.courseId, [
        reviewAfterAssessment(item, reviewState.reviews[item.id], result.review.status, Date.now()),
      ]);
    }
  }

  const map: StatusMap = {};
  const stagnation: Record<string, number> = {};
  for (const o of result.objectives) {
    map[o.objective_id] = { status: o.status, note: o.assessment_note };
    stagnation[o.objective_id] = o.status === 'not_demonstrated' ? (state.stagnation?.[o.objective_id] ?? 0) + 1 : 0;
  }
  // With the ladder on, an objective that stays open raises the help a rung
  // at a time; that takes the place of the change of approach.
  let ladderNow = ladder;
  if (ladder) {
    const changed = ladderAfterAssessment({
      rubric: seminar.rubric, prior, result: map, ladder, messages: msgs, now: Date.now(),
    });
    if (changed.length > 0) {
      await saveLadderRows(caller.db, caller.userId, seminar.courseId, seminar.sessionId, changed);
      ladderNow = { ...ladder, ...Object.fromEntries(changed.map(r => [r.objective_id, r])) };
    }
  }
  const next = pickTarget(seminar.rubric, map, state.lastTargetId ?? null);
  return Response.json({
    objectives: objectivesOut(seminar, map, ladderNow),
    state: {
      targetId: next?.id ?? null,
      lastTargetId: state.lastTargetId ?? null,
      stagnation,
      suggestedRemediate: !ladder && result.session_recommendation === 'remediate',
      lastEvalTurn: msgs.filter(m => m.role === 'user').length,
    },
  }, { headers: NO_STORE });
}
