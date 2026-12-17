// Two teaching methods for the Socratic Proctor, from the teaching proposal
// that also gave the stuck student ladder (lib/proctor-ladder.ts) and spaced
// review (lib/spaced-review.ts):
//
// 1. Teach it back. Once an objective is partly shown, the Proctor stops
//    questioning about it and plays a sceptical newcomer, and the student has
//    to teach the point. A few replies in role, then the Proctor steps out and
//    says what in the teaching would and would not have convinced.
//
// 2. Practice follow up. Every session ends with a practice assignment. The
//    next session opens by asking what happened when the student tried it,
//    and the Proctor's reply responds to that before the session's own
//    opening question.
//
// Both live in the thread and the prompt only: a mark on the Proctor's reply
// says what it was doing, so the next turn (on the web or in the app) knows
// where it stands. No table, no migration.
//
// No imports that run, so the tests load this file directly.

/** The courses where the Socratic Proctor keeps a saved, assessed thread. */
export const METHOD_COURSES = new Set(['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-706', 'phil-707', 'phil-801']);

export interface MethodObjective { id: string; description: string }
export type MethodStatusMap = Record<string, { status: string; note?: string }>;

/** Set on a Proctor reply that was part of a teach back. */
export interface TeachBackMark { objective: string; step: number }
/** Set on the Proctor message that asked how last session's practice went. */
export interface PracticeMark { session: number }

export interface MethodMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: number;
  teachBack?: TeachBackMark;
  practice?: PracticeMark;
}

// ── 1. Teach it back ────────────────────────────────────────────────────────

/** Teach back runs in the Proctor courses' ordinary sessions, not in a capstone. */
export function teachBackEnabled(courseId: string, capstone = false): boolean {
  return !capstone && METHOD_COURSES.has(courseId);
}

/**
 * How many Proctor replies a teach back lasts: the first asks to be taught,
 * the middle ones stay in role, the last steps out of it.
 */
export const TEACH_BACK_REPLIES = 3;

export type TeachBackStage = 'start' | 'continue' | 'close';

export interface TeachBackDirective {
  stage: TeachBackStage;
  step: number;
  objective: MethodObjective;
  note?: string;
}

export interface TeachBackInput {
  rubric: MethodObjective[];
  status: MethodStatusMap;
  /** The thread before the student's new message. */
  thread: MethodMessage[];
  /** The objective the Proctor is due to ask about directly, after an assessment. */
  targetId: string | null;
}

const lastAssistant = (thread: MethodMessage[]): MethodMessage | undefined => {
  for (let i = thread.length - 1; i >= 0; i--) if (thread[i].role === 'assistant') return thread[i];
  return undefined;
};

/**
 * What teach back does with the reply now due, or null.
 *
 * - A teach back under way goes on: the last Proctor reply carried its mark,
 *   the objective is still open, and it has replies left.
 * - Otherwise one starts in place of the direct question, when the objective
 *   due for it is partly shown and this thread has not yet had a teach back
 *   on it. An objective not shown at all is left to the direct question and
 *   the ladder: there is nothing yet to teach.
 *
 * The caller lets the ladder go first: a student who is stuck mid teach back
 * gets the ladder's help, and the teach back ends there.
 */
export function teachBackTurn(input: TeachBackInput): TeachBackDirective | null {
  const { rubric, status, thread, targetId } = input;
  const isOpen = (id: string) => status[id]?.status !== 'demonstrated';

  const last = lastAssistant(thread)?.teachBack;
  if (last && last.step < TEACH_BACK_REPLIES && isOpen(last.objective)) {
    const objective = rubric.find(o => o.id === last.objective);
    if (objective) {
      const step = last.step + 1;
      return { stage: step >= TEACH_BACK_REPLIES ? 'close' : 'continue', step, objective, note: status[objective.id]?.note };
    }
  }

  if (!targetId || status[targetId]?.status !== 'partial') return null;
  const objective = rubric.find(o => o.id === targetId);
  if (!objective) return null;
  const done = thread.some(m => m.role === 'assistant' && m.teachBack?.objective === targetId);
  if (done) return null;
  return { stage: 'start', step: 1, objective, note: status[targetId]?.note };
}

/** The mark to save on the reply that carried this directive. */
export function teachBackMark(d: TeachBackDirective): TeachBackMark {
  return { objective: d.objective.id, step: d.step };
}

/** The instruction for the reply, put last in the Proctor's context. */
export function teachBackParagraph(d: TeachBackDirective): string {
  const head = `- ${d.objective.description}` + (d.note ? `\nWhat the assessment found missing: ${d.note}` : '');
  const never =
    'Do not explain the point yourself, correct the student outright, or hint at the answer, and do not name the objective or mention an assessment.';
  if (d.stage === 'start') {
    return (
      'Teach it back. The student has shown part of this objective but not all of it:\n' + head + '\n' +
      'In this reply, stop questioning about it as the Proctor. Respond briefly to what the student just said, then say in one sentence that for the next few exchanges you will play a newcomer who has never read the Stoics, and ask the student to teach you this point. ' +
      'Speak as that newcomer: intelligent, honest and sceptical. Voice one doubt or confusion such a person would really have about exactly this point, ideally the part the assessment found missing, and end by asking the student to explain it to you. ' +
      never
    );
  }
  if (d.stage === 'continue') {
    return (
      'Teach it back, continued. You are playing a sceptical newcomer who has never read the Stoics, and the student is teaching you this point:\n' + head + '\n' +
      "The student's message is their attempt to teach you. Stay in the role. Say plainly, as the newcomer, what you now follow. Then press on the one part that still would not convince you or that you would misunderstand, " +
      'with a concrete case where their explanation seems to give the wrong answer if there is one, and ask them to explain that part. ' +
      never
    );
  }
  return (
    'Teach it back, last reply. You have been playing a sceptical newcomer while the student taught you this point:\n' + head + '\n' +
    "First respond to the student's latest explanation in the newcomer's voice, in one sentence. Then step out of the role and speak as the Proctor again: " +
    'in two or three sentences, tell the student which part of their teaching would have convinced a newcomer and which part was still thin, without supplying the missing part yourself. ' +
    'End with one question that asks them to put the thin part in their own words, applied to a case. If nothing was thin, say so and ask them to press "Assess my understanding". ' +
    'Do not name the objective or mention an assessment except to send them to that button.'
  );
}

// ── 2. Practice follow up ───────────────────────────────────────────────────

/**
 * The courses whose sessions open by asking about the last practice. PHIL 706
 * is not among them: its Proctor already reads the student's practicum log
 * and asks about it in the dialogue.
 */
export const PRACTICE_COURSES = new Set(['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-707', 'phil-801']);

/** Practice follow up runs in those courses, not in a capstone. */
export function practiceEnabled(courseId: string, capstone = false): boolean {
  return !capstone && PRACTICE_COURSES.has(courseId);
}

/**
 * The least time between passing a session and being asked how its practice
 * went: a night. A student who goes straight on to the next session has not
 * had the chance to try it, so the session opens as it did before.
 */
export const PRACTICE_GAP_MS = 12 * 60 * 60 * 1000;

export interface PracticeAssignment { coreIdea: string; assignment: string }

export interface PracticeDue extends PracticeAssignment { session: number }

/**
 * The practice the session opens by asking about, or null. It is the
 * previous session's, when that session has one and the student passed it at
 * least PRACTICE_GAP_MS ago.
 */
export function practiceDue(input: {
  session: number;
  passed: { session: number; passedAt: number }[];
  /** The previous session's practice assignment, or null when it has none. */
  previous: PracticeAssignment | null;
  now: number;
}): PracticeDue | null {
  const { session, passed, previous, now } = input;
  const prev = session - 1;
  if (prev < 1 || !previous || !previous.assignment.trim()) return null;
  const p = passed.find(x => x.session === prev);
  if (!p || now - p.passedAt < PRACTICE_GAP_MS) return null;
  return { session: prev, coreIdea: previous.coreIdea, assignment: previous.assignment };
}

/** The opening sentences of an assignment: enough to recognise it, at most two sentences. */
export function assignmentGist(assignment: string): string {
  // No lookbehind in the pattern: older Safari cannot parse one.
  const sentences = (assignment.trim().match(/[^.?!]+(?:[.?!]+['"’”)]*|$)/g) ?? []).map(s => s.trim()).filter(Boolean);
  let out = sentences[0] ?? '';
  if (out.length < 60 && sentences[1]) out = `${out} ${sentences[1]}`;
  return out;
}

/** The words a dialogue opens with when a practice follow up is due. */
export function practiceOpenerText(p: PracticeDue): string {
  return (
    `Before today's question: session ${p.session} ended with a practice to try. "${assignmentGist(p.assignment)}"\n\n` +
    'What happened when you tried it? Tell me about one moment, even one that went badly. If you did not get to it, say so.'
  );
}

/**
 * The practice the student's new message reports on: set when the last
 * message in the thread is the Proctor's question about it.
 */
export function practiceBeingAnswered(thread: MethodMessage[]): PracticeMark | null {
  const last = thread[thread.length - 1];
  return last && last.role === 'assistant' && last.practice ? last.practice : null;
}

/**
 * The instruction for the one reply that follows the student's report on
 * the practice. `todaysOpener` is the session's own opening question, which
 * that reply goes on to ask.
 */
export function practiceParagraph(p: PracticeAssignment, todaysOpener: string | null): string {
  return (
    "The Proctor's last message asked the student what happened when they tried the previous session's practice:\n" +
    `- The idea behind it: ${p.coreIdea}\n- The practice: ${p.assignment}\n` +
    "The student's message reports on it. In this reply, first respond to the report in two or three sentences: take it seriously, " +
    'name one thing in it worth keeping, and if it shows the practice was misunderstood, say plainly how. ' +
    'If they did not try it, do not scold: say in one sentence why it is worth trying and move on. Do not grade the report or lecture. ' +
    (todaysOpener
      ? `Then turn to today's session and ask its opening question, in these words or close to them: "${todaysOpener}" `
      : "Then turn to today's session and ask one opening question the student can answer from their own experience. ") +
    'Do not start on the objectives of this session until the student has answered the opening question.'
  );
}
