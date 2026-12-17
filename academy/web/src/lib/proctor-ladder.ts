// The stuck student ladder: what the Socratic Proctor does when a student has
// no idea how to answer, short of telling them.
//
// Five rungs of rising help, one rung per sign that the student is stuck:
//
//   1  narrow the question to its smallest first piece
//   2  send the student to the lesson part and passage that work it out
//   3  work a different case of the same shape in full, then hand the
//      original question back
//   4  offer two answers and require the reason the other one fails
//   5  stop, and send the student back to the lesson
//
// No rung states the answer as the answer. Rungs 1 and 2 are ordinary
// teaching. From rung 3 the objective is marked helped: it cannot count as
// demonstrated until the student handles one new case with no help, and that
// case is posed at a later sitting (see evaluator: `helped`).
//
// This file is the whole of the logic and has no imports that run, so the
// web course page, the Arete app's Proctor route and the tests all use the
// same code. What is saved per student and objective lives in the
// `proctor_ladder` table (lib/proctor-ladder-store.ts); each Proctor reply
// that used the ladder carries a `ladder` mark in the saved thread.
//
// It ran as a pilot in PHIL 701 from December 2026 and now runs in every
// course whose Proctor keeps a saved, assessed thread (the PROCTOR_COURSES of
// lib/app-proctor.ts), never in a capstone session, where transfer without
// help is the thing being examined.

export interface LadderObjective { id: string; description: string }
export type LadderStatusMap = Record<string, { status: string; note?: string }>;

export const LADDER_COURSES = new Set(['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-706', 'phil-707', 'phil-801']);

/** Whether the ladder runs in this course's seminar. */
export function ladderEnabled(courseId: string, capstone = false): boolean {
  return LADDER_COURSES.has(courseId) && !capstone;
}

export const TOP_RUNG = 5;
/** From this rung up the help is heavy enough that the objective is marked helped. */
export const HELPED_FROM_RUNG = 3;
/** A gap this long between turns starts a new sitting. */
export const SITTING_GAP_MS = 6 * 60 * 60 * 1000;
/** Assessments running, after a direct question, with the objective still open. */
export const OPEN_ASSESSMENTS_TO_CLIMB = 2;

/** What is saved for one student and one objective. */
export interface LadderRow {
  objective_id: string;
  /** The rung of the current stuck episode; 0 when there is none. */
  rung: number;
  rung_at: string | null;
  /** The rung was raised by an assessment and no reply has used it yet. */
  rung_pending: boolean;
  highest_rung: number;
  times_stuck: number;
  open_assessments: number;
  assessed_at: string | null;
  helped_at: string | null;
  recheck_asked_at: string | null;
  recheck_passed_at: string | null;
}

export type LadderMap = Record<string, LadderRow>;

export function emptyLadderRow(objectiveId: string): LadderRow {
  return {
    objective_id: objectiveId,
    rung: 0,
    rung_at: null,
    rung_pending: false,
    highest_rung: 0,
    times_stuck: 0,
    open_assessments: 0,
    assessed_at: null,
    helped_at: null,
    recheck_asked_at: null,
    recheck_passed_at: null,
  };
}

/** The mark a Proctor reply carries in the saved thread when it asked about one objective. */
export interface LadderMark {
  objective: string;
  /** The rung this reply was told to use. */
  rung?: number;
  /** This reply posed the new case that follows heavy help. */
  recheck?: true;
  /** This reply asked the direct question that follows an assessment. */
  target?: true;
}

export interface LadderMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: number;
  ladder?: LadderMark;
}

const ms = (iso: string | null): number => (iso ? Date.parse(iso) : 0);
const words = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;

// ── Signs that the student is stuck ─────────────────────────────────────────

const STUCK_PHRASE = new RegExp(
  [
    "\\bi(?:'m| am)? (?:really |honestly |just |still |so |totally |completely )*(?:stuck|lost|stumped)\\b",
    "\\bi (?:really |honestly |just |still )*(?:do not|don'?t|dont) (?:really |even )?(?:know|understand|get (?:it|this|that))\\b",
    "\\b(?:i have |i've got |i got )?no (?:idea|clue)\\b",
    "\\bnot (?:a clue|sure (?:how|what|where|why))\\b",
    "\\bi (?:give up|can'?t (?:answer|figure|work|see))\\b",
    "\\b(?:give me|can i (?:have|get)|i need) a hint\\b",
    "\\bjust tell me\\b",
    "\\bwhat(?:'s| is) the (?:right |correct )?answer\\b",
    "\\bidk\\b",
  ].join('|'),
  'i',
);

/** The longest message that still reads as "I'm stuck" and not as an answer with a doubt in it. */
const STUCK_MAX_WORDS = 30;
/** A reply this short carries no reasoning to work with. */
const THIN_MAX_WORDS = 4;

/** The student says they do not know how to go on. */
export function saysStuck(text: string): boolean {
  const t = text.replace(/[‘’]/g, "'");
  return words(t) <= STUCK_MAX_WORDS && STUCK_PHRASE.test(t);
}

/** A reply too short to hold any reasoning. */
export function isThinReply(text: string): boolean {
  return words(text) <= THIN_MAX_WORDS;
}

export type StuckSignal = 'button' | 'said' | 'thin';

/**
 * Whether the student's newest message is a sign of being stuck.
 * `studentMessages` is every student message in the thread, oldest first,
 * the new one last. Thin replies count in pairs, so a run of one-word
 * answers raises the help every second reply, not every reply.
 */
export function stuckSignal(studentMessages: string[], button = false): StuckSignal | null {
  if (button) return 'button';
  const last = studentMessages[studentMessages.length - 1];
  if (last === undefined) return null;
  if (saysStuck(last)) return 'said';
  let thinRun = 0;
  for (let i = studentMessages.length - 1; i >= 0; i--) {
    if (!isThinReply(studentMessages[i]) || saysStuck(studentMessages[i])) break;
    thinRun++;
  }
  return thinRun > 0 && thinRun % 2 === 0 ? 'thin' : null;
}

// ── The rung ────────────────────────────────────────────────────────────────

/** The rung in force now: a stuck episode does not carry over to a new sitting. */
export function liveRung(row: LadderRow | undefined, now: number): number {
  if (!row || row.rung <= 0) return 0;
  return now - ms(row.rung_at) > SITTING_GAP_MS ? 0 : Math.min(row.rung, TOP_RUNG);
}

/** One rung up for this objective. From rung 3 the objective is marked helped. */
export function climb(row: LadderRow | undefined, objectiveId: string, now: number, pending = false): LadderRow {
  const base = row ?? emptyLadderRow(objectiveId);
  const from = liveRung(base, now);
  const rung = Math.min(from + 1, TOP_RUNG);
  const iso = new Date(now).toISOString();
  const next: LadderRow = {
    ...base,
    rung,
    rung_at: iso,
    rung_pending: pending,
    highest_rung: Math.max(base.highest_rung, rung),
    times_stuck: base.times_stuck + (from === 0 ? 1 : 0),
  };
  if (rung >= HELPED_FROM_RUNG) {
    // Heavy help starts the honest-pass clock again: a new case, later.
    next.helped_at = iso;
    next.recheck_asked_at = null;
    next.recheck_passed_at = null;
  }
  return next;
}

const isOpen = (status: LadderStatusMap, id: string) => status[id]?.status !== 'demonstrated';

/**
 * The objective a sign of being stuck is about. The student does not name
 * one, so: the objective whose ladder is already being climbed; else the one
 * the Proctor is asking about directly; else the last one it asked about;
 * else the least demonstrated, in the session's order.
 */
export function focusObjective(
  rubric: LadderObjective[],
  status: LadderStatusMap,
  ladder: LadderMap,
  now: number,
  targetId: string | null = null,
  lastTargetId: string | null = null,
): LadderObjective | null {
  const open = rubric.filter(o => isOpen(status, o.id));
  if (open.length === 0) return null;
  const climbing = open
    .filter(o => liveRung(ladder[o.id], now) > 0)
    .sort((a, b) => liveRung(ladder[b.id], now) - liveRung(ladder[a.id], now))[0];
  if (climbing) return climbing;
  const byId = (id: string | null) => (id ? open.find(o => o.id === id) : undefined);
  return (
    byId(targetId) ??
    byId(lastTargetId) ??
    open.find(o => (status[o.id]?.status ?? 'not_demonstrated') === 'not_demonstrated') ??
    open[0]
  );
}

/** Heavy help was given and the new case that settles it has not been passed. */
export function isHelped(row: LadderRow | undefined): boolean {
  return !!row && !!row.helped_at && !row.recheck_passed_at;
}

/** The new case is owed now: heavy help at an earlier sitting, not yet followed up. */
export function recheckDue(row: LadderRow | undefined, now: number): boolean {
  return (
    isHelped(row) &&
    !row!.recheck_asked_at &&
    now - ms(row!.helped_at) > SITTING_GAP_MS
  );
}

// ── One turn ────────────────────────────────────────────────────────────────

export type LadderDirective =
  | { kind: 'rung'; rung: number; objective: LadderObjective; note?: string }
  | { kind: 'recheck'; objective: LadderObjective };

export interface LadderTurnInput {
  rubric: LadderObjective[];
  status: LadderStatusMap;
  ladder: LadderMap;
  /** Every student message in the thread, oldest first, the new one last. */
  studentMessages: string[];
  /** The student pressed "I'm stuck". */
  button?: boolean;
  targetId?: string | null;
  lastTargetId?: string | null;
  now: number;
}

export interface LadderTurn {
  /** What the Proctor's next reply is told to do; null leaves the reply as it was. */
  directive: LadderDirective | null;
  /** The row to save once the reply has been given. */
  row: LadderRow | null;
  signal: StuckSignal | 'assessment' | null;
}

/**
 * Decides what the ladder does with the student's newest message. In order:
 * a sign of being stuck climbs one rung on the objective it is about; a rung
 * an assessment raised is used; a new case that is owed is posed.
 */
export function ladderTurn(input: LadderTurnInput): LadderTurn {
  const { rubric, status, ladder, now } = input;
  const none: LadderTurn = { directive: null, row: null, signal: null };
  if (rubric.length === 0) return none;

  const pendingOf = () =>
    rubric.find(o => isOpen(status, o.id) && ladder[o.id]?.rung_pending && liveRung(ladder[o.id], now) > 0);

  const signal = stuckSignal(input.studentMessages, !!input.button);
  if (signal) {
    const objective = focusObjective(rubric, status, ladder, now, input.targetId ?? null, input.lastTargetId ?? null);
    if (!objective) return none;
    const current = ladder[objective.id];
    // A rung already raised by an assessment and not yet used is the rung
    // for this reply; the student has not seen it, so it is not skipped.
    const row = current?.rung_pending && liveRung(current, now) > 0
      ? { ...current, rung_pending: false }
      : climb(current, objective.id, now);
    return {
      directive: { kind: 'rung', rung: row.rung, objective, note: status[objective.id]?.note },
      row,
      signal,
    };
  }

  const pending = pendingOf();
  if (pending) {
    const row = { ...ladder[pending.id], rung_pending: false };
    return {
      directive: { kind: 'rung', rung: row.rung, objective: pending, note: status[pending.id]?.note },
      row,
      signal: 'assessment',
    };
  }

  const owed = rubric.find(o => isOpen(status, o.id) && recheckDue(ladder[o.id], now));
  if (owed) {
    return {
      directive: { kind: 'recheck', objective: owed },
      row: { ...ladder[owed.id], recheck_asked_at: new Date(now).toISOString() },
      signal: null,
    };
  }
  return none;
}

/** The mark to save on the Proctor reply that carried this directive. */
export function markFor(directive: LadderDirective): LadderMark {
  return directive.kind === 'rung'
    ? { objective: directive.objective.id, rung: directive.rung }
    : { objective: directive.objective.id, recheck: true };
}

// ── The words put in front of the Proctor ───────────────────────────────────

/** Where the session works a question out: its lesson parts and required reading. */
export interface LadderPointers { parts: string[]; readings: string[] }

const SILENT = 'Do not mention steps of help, an assessment, or the objective by name.';

function pointerLists(p: LadderPointers, withReadings: boolean): string {
  const lines: string[] = [];
  if (p.parts.length > 0) lines.push(`Lesson parts for this session:\n${p.parts.map(t => `- ${t}`).join('\n')}`);
  if (withReadings && p.readings.length > 0) lines.push(`Required reading for this session:\n${p.readings.map(t => `- ${t}`).join('\n')}`);
  return lines.length > 0 ? `\n${lines.join('\n')}` : '';
}

/** The paragraph added to the Proctor's prompt for one reply. */
export function ladderParagraph(directive: LadderDirective, pointers: LadderPointers = { parts: [], readings: [] }): string {
  const o = directive.objective;
  if (directive.kind === 'recheck') {
    return (
      `At an earlier sitting the student needed heavy help with this objective (a worked case, or a choice between two answers):\n- ${o.description}\n` +
      'It counts only once they handle a new case alone. In this reply, respond briefly to what the student just said, then pose one new concrete case that neither this dialogue nor the lesson has used, and ask the student to work it through in their own words. ' +
      'Give no hint, no worked step and no choice of answers, and do not say that this is a check. ' + SILENT
    );
  }
  const head =
    `The student is stuck on this open objective:\n- ${o.description}` +
    (directive.note ? `\nWhat the last assessment found missing: ${directive.note}` : '') + '\n';
  const hasPlace = pointers.parts.length > 0 || pointers.readings.length > 0;
  switch (directive.rung) {
    case 1:
      return (
        head +
        'This is the first step of help: narrow the question. Do not repeat the question that stalled them and do not explain anything. ' +
        'Find the smallest first piece of what the objective asks, something the student can answer from their own experience or from one sentence of the reading, and ask only that, in one short question. ' +
        'Supply no definition, distinction or example that contains the answer. ' + SILENT
      );
    case 2:
      return (
        head +
        'This is the second step of help: send them to the text. Say nothing of what it concludes. ' +
        (hasPlace
          ? 'Name the lesson part by its title, and the passage of the required reading where one fits, choosing from the lists below. Name nothing that is not on those lists or in the corpus passages you were given. '
          : 'Name the place in the session lesson or the assigned reading where this is worked out, and only a place you can see in the corpus passages you were given or in the session briefing. If you cannot name one with confidence, send them to the session lesson as a whole. ') +
        'Ask the student to read it now and then tell you, in their own words, what it says about the question. ' + SILENT +
        pointerLists(pointers, true)
      );
    case 3:
      return (
        head +
        'This is the third step of help, and for this reply only the rule against explaining is lifted. Work one different case all the way through: a case with the same shape as the question the student is stuck on, but about something else. ' +
        'Never use the case the objective names, the case the student was asked about, or an example from the lesson. Show each step of the reasoning plainly, in three to five sentences. ' +
        'Do not draw the conclusion for the original question, and do not state what the objective asks the student to explain. Then hand the original question back: ask the student to take the same steps with it themselves. ' + SILENT
      );
    case 4:
      return (
        head +
        'This is the fourth step of help: a choice. Offer exactly two answers to the question the student is stuck on, labelled A and B: one that is right, and one that a thoughtful beginner would find tempting. ' +
        'Make them the same length and give no sign of which is right. Ask the student to choose one and to say why the other fails. ' +
        'Do not confirm or correct a choice until the student has given a reason; if they choose without one, ask for the reason. ' + SILENT
      );
    default:
      return (
        head +
        'This is the last step of help: stop. The student has had every kind of help short of being told, and more questions now will not teach them. Do not give the answer here either. ' +
        'Say plainly and kindly that this one needs the lesson again' +
        (pointers.parts.length > 0 ? ', name the lesson part to reread, choosing from the list below,' : '') +
        ' and ask them to come back and take the question up again once they have. This reply may end without a question. ' + SILENT +
        pointerLists(pointers, false)
      );
  }
}

// ── The honest pass ─────────────────────────────────────────────────────────

/** A helped objective, as the Evaluator is told about it. */
export interface HelpedObjective {
  objective_id: string;
  /**
   * Position in the transcript sent to the Evaluator of the Proctor reply
   * that posed the new case (0-based); null when no new case has been posed.
   */
  recheckFromTurn: number | null;
}

/**
 * The helped objectives for an assessment of `transcript` (the same slice
 * that is sent to the Evaluator). A new case posed before the slice begins
 * counts from the start of the slice.
 */
export function helpedForEvaluation(
  rubric: LadderObjective[],
  ladder: LadderMap,
  transcript: LadderMessage[],
): HelpedObjective[] {
  const out: HelpedObjective[] = [];
  for (const o of rubric) {
    const row = ladder[o.id];
    if (!isHelped(row)) continue;
    let at: number | null = null;
    if (row.recheck_asked_at) {
      // Only a case posed since the last heavy help counts; an older one in
      // the thread was answered before the student was helped again.
      const since = ms(row.recheck_asked_at);
      for (let i = transcript.length - 1; i >= 0; i--) {
        const m = transcript[i];
        if (m.role !== 'assistant' || !m.ladder?.recheck || m.ladder.objective !== o.id) continue;
        if (m.timestamp === undefined || m.timestamp >= since) { at = i; break; }
      }
      if (at === null) at = 0;
    }
    out.push({ objective_id: o.id, recheckFromTurn: at });
  }
  return out;
}

/**
 * Whether a helped objective has been shown on its new case: at least one of
 * the Evaluator's evidence quotes is something the student said after the
 * turn at which the case was posed. With no case posed, nothing counts.
 * `normalize` is the Evaluator's own quote matching.
 */
export function shownAfterHelp(
  evidenceQuotes: string[],
  transcript: { role: 'user' | 'assistant'; content: string }[],
  recheckFromTurn: number | null | undefined,
  normalize: (s: string) => string,
): boolean {
  if (recheckFromTurn === null || recheckFromTurn === undefined) return false;
  const after = normalize(
    transcript.filter((m, i) => m.role === 'user' && i > recheckFromTurn).map(m => m.content).join(' \n '),
  );
  if (after.length === 0) return false;
  return evidenceQuotes.some(quote => {
    const q = normalize(quote);
    return q.length >= 3 && after.includes(q);
  });
}

const RANK: Record<string, number> = { not_demonstrated: 0, partial: 1, demonstrated: 2 };
const rank = (s: string | undefined) => RANK[s ?? 'not_demonstrated'] ?? 0;

export interface AfterAssessmentInput {
  rubric: LadderObjective[];
  /** The standing before this assessment. */
  prior: LadderStatusMap;
  /** The standing this assessment returned. */
  result: LadderStatusMap;
  ladder: LadderMap;
  /** The thread that was assessed, with its marks and times. */
  messages: LadderMessage[];
  now: number;
}

/**
 * What an assessment changes in the ladder. Returns only the rows to save.
 *
 * - Demonstrated: the stuck episode ends; a helped objective has now passed
 *   its new case (the Evaluator does not return "demonstrated" for a helped
 *   objective otherwise).
 * - Moved up: the stuck episode ends.
 * - Still where it was after the Proctor asked about it directly: that is
 *   counted, and the second assessment running raises the help one rung for
 *   the next reply.
 */
export function ladderAfterAssessment(input: AfterAssessmentInput): LadderRow[] {
  const { rubric, prior, result, ladder, messages, now } = input;
  const iso = new Date(now).toISOString();
  const changed: LadderRow[] = [];
  for (const o of rubric) {
    const row = ladder[o.id];
    const was = prior[o.id]?.status;
    const is = result[o.id]?.status;
    if (is === undefined) continue;
    if (is === 'demonstrated') {
      if (!row) continue;
      changed.push({
        ...row,
        rung: 0,
        rung_pending: false,
        open_assessments: 0,
        assessed_at: iso,
        recheck_passed_at: isHelped(row) ? iso : row.recheck_passed_at,
      });
      continue;
    }
    if (rank(is) > rank(was)) {
      if (!row) continue;
      changed.push({ ...row, rung: 0, rung_pending: false, open_assessments: 0, assessed_at: iso });
      continue;
    }
    const since = ms(row?.assessed_at ?? null);
    const asked = messages.some(m =>
      m.role === 'assistant' && m.ladder?.objective === o.id && (m.timestamp ?? 0) > since
    );
    if (!asked) continue;
    const base = row ?? emptyLadderRow(o.id);
    const count = base.open_assessments + 1;
    if (count >= OPEN_ASSESSMENTS_TO_CLIMB) {
      changed.push({ ...climb(base, o.id, now, true), open_assessments: 0, assessed_at: iso });
    } else {
      changed.push({ ...base, open_assessments: count, assessed_at: iso });
    }
  }
  return changed;
}

/** The line shown to the student beside an objective, or null. */
export function helpedLabel(row: LadderRow | undefined, status: string | undefined): string | null {
  if (status === 'demonstrated' || !isHelped(row)) return null;
  return row!.recheck_asked_at
    ? 'Helped. A new case is open: answer it without help for this to count.'
    : 'Helped. A new case comes at your next sitting, and you answer it without help.';
}
