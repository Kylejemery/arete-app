// Spaced review for the Academy (PHIL 701 to 707 and 801).
//
// Until now a session a student had passed was never asked about again. With
// spaced review, material from earlier sessions comes back after it has had
// time to fade, which is when being asked for it does the most good:
//
//   1. A new session's dialogue opens with one question on an objective from
//      an earlier session the student has passed. The student answers from
//      memory, the Proctor answers briefly, then asks the session's own
//      opening question. The Evaluator judges that one answer at the next
//      assessment (lib/proctor-evaluator.ts).
//   2. A session's quiz carries two questions from earlier sessions' quizzes.
//      They are graded like the others and shown with their answers, but they
//      are not part of the score.
//
// Each item (an objective, or one earlier quiz question) has a due date in
// the member's `spaced_review` rows. The first review falls due a day after
// the session was passed; after that the gaps grow or shrink by the rule the
// vocabulary drill uses (lib/srs.ts), which `schedule` below repeats so this
// file has no imports that run.
//
// What a review never does: change whether a session is passed, change an
// objective's standing, or hold a student back. A miss only brings the item
// back sooner.
//
// Everything here is plain logic with no imports that run, so the tests can
// load it directly (server/tests/spaced-review.test.js). Reading and saving
// rows is in lib/spaced-review-store.ts.

/**
 * Courses with spaced review. PHIL 701 was the pilot; later courses followed.
 * PHIL 705 has the quiz half only (2 below): it has its own course page, with
 * a multiple choice quiz graded in the browser (QuizSection), no written
 * session objectives and a plain Proctor chat, so no review question opens
 * its dialogue.
 */
export const REVIEW_COURSES = new Set(['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-705', 'phil-706', 'phil-707', 'phil-801']);

/** Review runs in these courses, and never in a seminar (capstone) session. */
export function reviewEnabled(courseId: string, capstone = false): boolean {
  return REVIEW_COURSES.has(courseId) && !capstone;
}

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** A passed session's material first falls due this long after the pass. */
export const FIRST_GAP_MS = DAY;
/** How many earlier questions a quiz carries. */
export const QUIZ_REVIEW_COUNT = 2;

// ── The schedule ────────────────────────────────────────────────────────────

/** How a review went. (The vocabulary drill's fourth grade, easy, is not used.) */
export type ReviewGrade = 'again' | 'hard' | 'good';
export type ReviewKind = 'objective' | 'question';

/** One row of `spaced_review`: the member's schedule for one item. */
export interface ReviewRow {
  item_id: string;
  kind: ReviewKind;
  /** The session the item belongs to. */
  source_session: number;
  ease: number;
  interval_days: number;
  reps: number;
  lapses: number;
  due_at: string | null;
  /** When the item was last put to the student. */
  asked_at: string | null;
  /** When an answer to it was last judged. */
  reviewed_at: string | null;
  last_grade: string | null;
}
export type ReviewMap = Record<string, ReviewRow>;

export function emptyReviewRow(itemId: string, kind: ReviewKind, sourceSession: number): ReviewRow {
  return {
    item_id: itemId, kind, source_session: sourceSession,
    ease: 2.5, interval_days: 0, reps: 0, lapses: 0,
    due_at: null, asked_at: null, reviewed_at: null, last_grade: null,
  };
}

const ms = (iso: string | null | undefined): number => {
  if (!iso) return NaN;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : NaN;
};

/**
 * The row after a judged review. The same rule as the vocabulary drill
 * (lib/srs.ts, `review`): a miss comes back in ten minutes, which here means
 * at the next dialogue or quiz; otherwise the gap is a day at first and then
 * grows by the item's ease, more slowly after a hard answer.
 */
export function schedule(row: ReviewRow, grade: ReviewGrade, now: number): ReviewRow {
  let { ease, reps } = row;
  const { lapses } = row;
  let intervalDays = row.interval_days;
  const stamp = new Date(now).toISOString();
  if (grade === 'again') {
    return {
      ...row,
      ease: Math.max(1.3, ease - 0.2),
      interval_days: 0,
      reps: 0,
      lapses: lapses + 1,
      due_at: new Date(now + 10 * MINUTE).toISOString(),
      reviewed_at: stamp,
      last_grade: grade,
    };
  }
  if (grade === 'hard') {
    ease = Math.max(1.3, ease - 0.15);
    intervalDays = reps === 0 ? 1 : Math.max(1, intervalDays * 1.2);
  } else {
    intervalDays = reps === 0 ? 1 : Math.max(1, intervalDays * ease);
  }
  reps += 1;
  intervalDays = Math.round(intervalDays * 10) / 10;
  return {
    ...row,
    ease: Math.round(ease * 100) / 100,
    interval_days: intervalDays,
    reps,
    lapses,
    due_at: new Date(now + intervalDays * DAY).toISOString(),
    reviewed_at: stamp,
    last_grade: grade,
  };
}

/** The Evaluator's standing for a review answer, as a grade. */
export function gradeFromStatus(status: string): ReviewGrade {
  return status === 'demonstrated' ? 'good' : status === 'partial' ? 'hard' : 'again';
}

/** A quiz verdict on a review question, as a grade. */
export function gradeFromVerdict(verdict: string): ReviewGrade {
  return verdict === 'correct' ? 'good' : verdict === 'partial' ? 'hard' : 'again';
}

// ── Which sessions feed review ──────────────────────────────────────────────

/** A `session_progress` row, as far as review reads it. */
export interface ProgressRow {
  session_id: number;
  status: string;
  submitted_at?: string | null;
  updated_at?: string | null;
  grading?: unknown;
}

export interface PassedSession {
  session: number;
  /** When it was passed (ms). */
  passedAt: number;
  /** Quiz questions (by position) not answered correctly on the passing attempt. */
  missed: number[];
}

/**
 * The sessions before `currentSession` that the student has passed, oldest
 * session first. Only these feed review: a session still being worked on is
 * not review material.
 */
export function passedSessions(progress: ProgressRow[], currentSession: number): PassedSession[] {
  const out: PassedSession[] = [];
  for (const p of progress) {
    if (!p || p.status !== 'passed' || !Number.isInteger(p.session_id)) continue;
    if (p.session_id >= currentSession) continue;
    const at = ms(p.submitted_at);
    const passedAt = Number.isFinite(at) ? at : ms(p.updated_at);
    if (!Number.isFinite(passedAt)) continue;
    const missed: number[] = [];
    if (Array.isArray(p.grading)) {
      for (const g of p.grading as { index?: unknown; verdict?: unknown }[]) {
        if (g && typeof g.index === 'number' && g.verdict !== 'correct') missed.push(g.index);
      }
    }
    out.push({ session: p.session_id, passedAt, missed });
  }
  return out.sort((a, b) => a.session - b.session);
}

/** When an item falls due (ms): its row's date, or a day after its session was passed. */
function dueTime(row: ReviewRow | undefined, passedAt: number): number {
  const due = ms(row?.due_at);
  return Number.isFinite(due) ? due : passedAt + FIRST_GAP_MS;
}

// ── 1. The question that opens a dialogue ───────────────────────────────────

/** An objective that can be reviewed: it has a question written for it. */
export interface ReviewObjective {
  id: string;
  session: number;
  /** The question put to the student (data/review-prompts.ts). */
  prompt: string;
  /** The objective as the Evaluator reads it (data/objectives.ts). */
  description: string;
}

/**
 * The objective a new dialogue opens on: the one longest overdue among the
 * objectives of earlier passed sessions, or null when none is due. An
 * objective already asked and not yet judged waits behind the others, so one
 * unanswered question is not put again and again.
 */
export function dueObjective(input: {
  objectives: ReviewObjective[];
  passed: PassedSession[];
  reviews: ReviewMap;
  now: number;
}): ReviewObjective | null {
  const { objectives, passed, reviews, now } = input;
  const passedAt = new Map(passed.map(p => [p.session, p.passedAt]));
  let best: { o: ReviewObjective; waiting: boolean; due: number } | null = null;
  for (const o of objectives) {
    const at = passedAt.get(o.session);
    if (at === undefined) continue;
    const row = reviews[o.id];
    const due = dueTime(row, at);
    if (due > now) continue;
    const waiting = awaitingVerdict(row);
    if (
      !best ||
      (best.waiting && !waiting) ||
      (best.waiting === waiting && (due < best.due || (due === best.due && o.id < best.o.id)))
    ) best = { o, waiting, due };
  }
  return best?.o ?? null;
}

/** Asked, and no answer judged since. */
function awaitingVerdict(row: ReviewRow | undefined): boolean {
  const asked = ms(row?.asked_at);
  if (!Number.isFinite(asked)) return false;
  const reviewed = ms(row?.reviewed_at);
  return !Number.isFinite(reviewed) || reviewed < asked;
}

/** Set on the saved opening message that asked a review question. */
export interface ReviewMark { objective: string }

export interface ReviewMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: number;
  review?: ReviewMark;
}

/** The words a dialogue opens with when a review is due. */
export function reviewOpenerText(o: ReviewObjective): string {
  return (
    `Before today's question, one from session ${o.session}. Answer from memory, in a few sentences of your own.\n\n` +
    o.prompt
  );
}

/**
 * The review the student's next message answers: set when the thread so far
 * is the opening review question alone. After that one reply the dialogue
 * belongs to the session.
 */
export function reviewBeingAnswered(thread: ReviewMessage[]): ReviewMark | null {
  if (thread.length !== 1) return null;
  const first = thread[0];
  return first.role === 'assistant' && first.review?.objective ? first.review : null;
}

/** The row once its question has been put to the student. */
export function markAsked(row: ReviewRow, now: number): ReviewRow {
  return { ...row, asked_at: new Date(now).toISOString() };
}

/**
 * The instruction for the one reply that follows the student's answer to the
 * opening review question. `todaysOpener` is the session's own opening
 * question, which that reply goes on to ask.
 */
export function reviewParagraph(o: { description: string }, todaysOpener: string | null): string {
  return (
    'The dialogue opened with a review question on an objective from an earlier session, which the student has already passed:\n' +
    `- ${o.description}\n` +
    "The student's message answers it from memory. In this reply, first respond to that answer in two or three sentences: " +
    'say what in it is right, and if something essential is missing or mistaken, say plainly what it is. ' +
    'This is review of material already taught, so here you may state the point outright; do not question the student further about it. ' +
    (todaysOpener
      ? `Then turn to today's session and ask its opening question, in these words or close to them: "${todaysOpener}" `
      : "Then turn to today's session and ask one opening question the student can answer from their own experience. ") +
    'Do not mention a review schedule, an assessment, or the objective by name, and do not start on the objectives of this session until the student has answered the opening question.'
  );
}

/** A pending review, as the Evaluator is told of it. */
export interface ReviewForEvaluation {
  objective_id: string;
  description: string;
  /** Position in the transcript sent to the Evaluator of the student's answer (0-based). */
  answerTurn: number;
}

/**
 * The review this assessment should judge: the thread opened with a review
 * question, the student answered it, and no verdict has been recorded since
 * it was asked. `transcript` is the slice sent to the Evaluator; when the
 * opening has already fallen out of that slice there is nothing to judge.
 */
export function reviewForEvaluation(
  transcript: ReviewMessage[],
  reviews: ReviewMap,
  objectives: ReviewObjective[],
): ReviewForEvaluation | null {
  const first = transcript[0];
  if (!first || first.role !== 'assistant' || !first.review?.objective) return null;
  const answer = transcript[1];
  if (!answer || answer.role !== 'user') return null;
  const o = objectives.find(x => x.id === first.review!.objective);
  if (!o) return null;
  const row = reviews[o.id];
  const reviewed = ms(row?.reviewed_at);
  // Already judged since this question was put (the opener is saved with the
  // answer, so its time is the time of asking).
  if (Number.isFinite(reviewed) && (first.timestamp === undefined || reviewed >= first.timestamp)) return null;
  return { objective_id: o.id, description: o.description, answerTurn: 1 };
}

/** The row after the Evaluator judged a review answer. */
export function reviewAfterAssessment(
  o: ReviewObjective,
  row: ReviewRow | undefined,
  status: string,
  now: number,
): ReviewRow {
  return schedule(row ?? emptyReviewRow(o.id, 'objective', o.session), gradeFromStatus(status), now);
}

// ── 2. The earlier questions a quiz carries ─────────────────────────────────

export interface ReviewQuestionRef {
  item_id: string;
  session: number;
  /** Position in that session's quiz. */
  index: number;
}

export function questionItemId(courseId: string, session: number, index: number): string {
  return `${courseId}:s${session}:q${index}`;
}

/**
 * The earlier questions a quiz carries, at most `limit`. Questions already
 * reviewed come back when their date arrives, the longest overdue first. The
 * rest of the room goes to questions not yet reviewed, from sessions passed
 * at least a day ago: first the ones missed on the passing attempt, then the
 * session with the fewest questions reviewed so far, so the review moves
 * across the course and does not sit on one session.
 */
export function dueQuestions(input: {
  courseId: string;
  /** How many questions each session's quiz has. */
  quizSizes: Record<number, number>;
  passed: PassedSession[];
  reviews: ReviewMap;
  now: number;
  limit?: number;
}): ReviewQuestionRef[] {
  const { courseId, quizSizes, passed, reviews, now } = input;
  const limit = input.limit ?? QUIZ_REVIEW_COUNT;
  const due: (ReviewQuestionRef & { at: number })[] = [];
  const fresh: (ReviewQuestionRef & { missed: boolean; seen: number; passedAt: number })[] = [];
  for (const p of passed) {
    const size = quizSizes[p.session] ?? 0;
    let seen = 0;
    for (let i = 0; i < size; i++) if (reviews[questionItemId(courseId, p.session, i)]) seen++;
    for (let i = 0; i < size; i++) {
      const item_id = questionItemId(courseId, p.session, i);
      const row = reviews[item_id];
      if (row) {
        const at = ms(row.due_at);
        if (Number.isFinite(at) && at <= now) due.push({ item_id, session: p.session, index: i, at });
      } else if (p.passedAt + FIRST_GAP_MS <= now) {
        fresh.push({ item_id, session: p.session, index: i, missed: p.missed.includes(i), seen, passedAt: p.passedAt });
      }
    }
  }
  due.sort((a, b) => a.at - b.at || a.session - b.session || a.index - b.index);
  fresh.sort((a, b) =>
    Number(b.missed) - Number(a.missed) || a.seen - b.seen || a.passedAt - b.passedAt ||
    a.session - b.session || a.index - b.index);

  const out: ReviewQuestionRef[] = [];
  const take = (q: ReviewQuestionRef) => out.push({ item_id: q.item_id, session: q.session, index: q.index });
  for (const q of due) if (out.length < limit) take(q);
  // New questions: one per session while another session has one to give.
  const held: typeof fresh = [];
  for (const q of fresh) {
    if (out.length >= limit) break;
    if (out.some(x => x.session === q.session)) held.push(q);
    else take(q);
  }
  for (const q of held) if (out.length < limit) take(q);
  return out;
}

/** The row after a review question was graded in a quiz. */
export function reviewAfterQuiz(
  q: ReviewQuestionRef,
  row: ReviewRow | undefined,
  verdict: string,
  now: number,
): ReviewRow {
  const base = row ?? emptyReviewRow(q.item_id, 'question', q.session);
  return schedule({ ...base, asked_at: new Date(now).toISOString() }, gradeFromVerdict(verdict), now);
}
