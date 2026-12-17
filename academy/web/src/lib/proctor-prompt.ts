import { SYSTEM_PROMPTS } from '@/lib/agents';
import type { Objective } from '@/data/objectives';
import { getLibraryForSession } from '@/data/library';
import { ladderParagraph, type LadderDirective, type LadderMark, type LadderPointers } from '@/lib/proctor-ladder';
import { reviewParagraph, type ReviewMark } from '@/lib/spaced-review';
import {
  practiceParagraph,
  teachBackParagraph,
  type PracticeAssignment,
  type PracticeMark,
  type TeachBackDirective,
  type TeachBackMark,
} from '@/lib/proctor-methods';

// The Socratic Proctor's system prompt for one seminar session: the agent's
// base prompt, then the session context (the discussion prompt and the open
// objectives fed back from the Evaluator). Shared by the web course page and
// the Arete app's Proctor route, so both put the same words in front of the
// model.

export interface ProctorTarget { description: string; note?: string }

export interface ProctorContextInput {
  courseId: string;
  sessionId: number;
  sessionTitle?: string;
  discussionPrompt?: string | null;
  rubric: Objective[];
  objectiveStatus: Record<string, { status: string; note?: string }>;
  /** An objective still open after an evaluation, to be asked about directly. */
  target: ProctorTarget | null;
  suggestedRemediate: boolean;
  capstone: boolean;
  /** PHIL 706: recent practicum log entries, one line each. */
  practicumRecent: string | null;
  /**
   * The stuck student ladder (lib/proctor-ladder.ts): what this one reply is
   * told to do for a student who is stuck, or the new case owed after heavy
   * help. When set it takes the place of the direct question and of the
   * change of approach, so the reply has one instruction to follow.
   */
  ladder?: { directive: LadderDirective; pointers: LadderPointers } | null;
  /**
   * Spaced review (lib/spaced-review.ts): set for the one reply that follows
   * the student's answer to the opening review question. The reply responds
   * to that answer and then asks the session's own opening question, so it
   * takes the place of the direct question and of the ladder for this turn.
   */
  review?: { description: string; todaysOpener: string | null } | null;
  /**
   * Practice follow up (lib/proctor-methods.ts): set for the one reply that
   * follows the student's report on the previous session's practice. Like a
   * review answer, it takes the place of the ladder and the direct question
   * for this turn, and goes on to the session's own opening question.
   */
  practice?: { assignment: PracticeAssignment; todaysOpener: string | null } | null;
  /**
   * Teach it back (lib/proctor-methods.ts): the Proctor plays a sceptical
   * newcomer and the student teaches a partly shown objective. Set only when
   * the ladder has nothing for this reply; it takes the place of the direct
   * question and of the change of approach.
   */
  teachBack?: TeachBackDirective | null;
  /**
   * The cases the session's lesson works in full (data/worked-cases.ts), so
   * the Proctor does not offer one of them as a new case.
   */
  workedCases?: string[];
}

/** The agent's base prompt with the course placeholders filled in. */
export function proctorBasePrompt(courseId: string, assignedText: string, tier: string): string {
  return SYSTEM_PROMPTS['socratic-proctor']
    .replace('{course_id}', courseId)
    .replace('{assigned_text}', assignedText)
    .replace('{tier}', tier);
}

/**
 * The free papers listed as further reading for this session, as the Proctor
 * may use them: the citation, a summary of the argument in our words, and the
 * link (data/library.ts, the `proctor` field). The Proctor holds no text of
 * these papers, so it is told to go no further than the summary. Null when
 * the session has none.
 */
export function furtherReadingContext(courseId: string, sessionId: number): string | null {
  const papers = getLibraryForSession(courseId, sessionId).filter(i => i.proctor);
  if (papers.length === 0) return null;
  return (
    'Further reading listed for this session: free papers the student can open from the session page. ' +
    'You know them only from the summaries below, not from their text, so never quote them or claim more detail than the summary gives. ' +
    'When the student asks for more to read, or is working on exactly the question one of these papers takes up, you may name it, say in a sentence or two what it argues, and give its link. ' +
    'Point to at most one paper in a reply, and never let a paper stand in for the student doing the thinking.\n' +
    papers.map(p => `- ${p.proctor!.citation} ${p.proctor!.argument} Link: ${p.url}`).join('\n')
  );
}

/** The session context paragraphs appended to the base prompt. */
export function proctorContext(input: ProctorContextInput): string[] {
  const {
    courseId, sessionId: activeSessionId, sessionTitle, discussionPrompt, rubric, objectiveStatus,
    target, suggestedRemediate, capstone, practicumRecent,
  } = input;
  const review = input.review ?? null;
  // The reply after a review answer, or after a report on the practice, has
  // its own instruction; the ladder, teach back and the direct question wait
  // for the next turn.
  const practice = review ? null : input.practice ?? null;
  const answering = !!(review || practice);
  const ladder = answering ? null : input.ladder ?? null;
  const teachBack = answering || ladder ? null : input.teachBack ?? null;
  const sessionMeta = sessionTitle ? { title: sessionTitle } : undefined;
  const ctx: string[] = [
    `Current seminar session: Session ${activeSessionId}${sessionMeta ? ` — ${sessionMeta.title}` : ''}.`,
  ];
  if (discussionPrompt) ctx.push(`Session briefing / discussion prompt: ${discussionPrompt}`);
  const reading = furtherReadingContext(courseId, activeSessionId);
  if (reading) ctx.push(reading);
  if (rubric.length > 0) {
    const open = rubric.filter(o => objectiveStatus[o.id]?.status !== 'demonstrated');
    if (open.length === 0) {
      ctx.push(
        'Every learning objective for this session has been demonstrated by the student. Conclude the seminar: deliver a closing synthesis naming what the student established in their own words, note one thing worth deepening, and direct them to the session quiz. This closing message may end without a question.'
      );
    } else {
      ctx.push(
        `Objectives still open for this session — steer the dialogue toward these without announcing you are doing so:\n${open.map(o => `- ${o.description}`).join('\n')}`
      );
      ctx.push(
        'Demand application, not recitation: press the student to apply concepts to cases and generate their own examples. Do not supply answers; scaffolded answers do not count as mastery.'
      );
      ctx.push(
        'Do not conclude or close the seminar while any of these objectives is open: do not say the session is over, deliver a closing synthesis, or send the student away. Whether an objective is met is decided by a separate assessment, not by you. If you judge that the student has now done what the open objectives require, say so plainly and tell them to press "Assess my understanding" in the objectives panel (or to ask "am I done"); otherwise keep questioning.'
      );
      if (target && !ladder && !answering && !teachBack) {
        ctx.push(
          `This objective is still open after an assessment of the dialogue so far:\n- ${target.description}` +
          (target.note ? `\nWhat the assessment found missing: ${target.note}` : '') +
          '\nIn this reply, stop steering toward it indirectly. Respond briefly to what the student just said, then end with one direct question that asks the student to do exactly what this objective requires, in their own words and applied to a case. Do not name the objective, mention an assessment, or supply any part of the answer: no definitions, distinctions or examples the student could simply agree with.'
        );
      }
    }
    if (suggestedRemediate && !ladder && !answering && !teachBack) {
      ctx.push(
        'The student has repeatedly failed to demonstrate one or more of the open objectives. Change your approach: replace abstract questioning with one concrete everyday scenario, or suggest the student revisit the session material before continuing.'
      );
    }
    const worked = input.workedCases ?? [];
    if (worked.length > 0 && !capstone) {
      ctx.push(
        `The lesson for this session works these cases through in full, and the student may have done them: ${worked.join('; ')}. ` +
        'You may refer to them, but when you pose a new case, choose a different one.'
      );
    }
    if (capstone) {
      ctx.push(
        'This is the course capstone dialogue: pose novel scenarios not covered verbatim in the course material and require transfer of the doctrines to them.'
      );
    }
    // PHIL 706: ground the dialogue in the student's own practicum data.
    if (courseId === 'phil-706' && practicumRecent) {
      ctx.push(
        `Recent entries from the student's anger practicum log (most recent first). Use them to ground the dialogue in the student's actual episodes rather than hypotheticals; in the capstone, examine the student on this data — their most frequent constituting judgment and the standing belief beneath it:\n${practicumRecent}`
      );
    }
    // Last, so it is the nearest instruction to the reply it governs.
    if (ladder && rubric.some(o => o.id === ladder.directive.objective.id && objectiveStatus[o.id]?.status !== 'demonstrated')) {
      ctx.push(ladderParagraph(ladder.directive, ladder.pointers));
    }
    if (teachBack && rubric.some(o => o.id === teachBack.objective.id && objectiveStatus[o.id]?.status !== 'demonstrated')) {
      ctx.push(teachBackParagraph(teachBack));
    }
  }
  if (review) ctx.push(reviewParagraph(review, review.todaysOpener));
  if (practice) ctx.push(practiceParagraph(practice.assignment, practice.todaysOpener));
  return ctx;
}

// ── Thread and evaluation helpers, shared with the app route ────────────────

export interface ThreadMessage {
  role: 'user' | 'assistant';
  content: string;
  /** Set on a Proctor reply that asked about one objective (the stuck student ladder). */
  ladder?: LadderMark;
  /** Set on the opening message when it asked a spaced review question. */
  review?: ReviewMark;
  /** Set on a Proctor reply that was part of a teach back. */
  teachBack?: TeachBackMark;
  /** Set on the Proctor message that asked how the last session's practice went. */
  practice?: PracticeMark;
}

// Threads saved before October 2026 can hold each Proctor reply twice (the
// server and the page both wrote it) and "temporarily unavailable" notices
// saved as replies. Read past both so neither is shown, sent back to the
// model, or assessed; the stored rows are left as they are.
const UNAVAILABLE = /^The seminar room is temporarily unavailable\./;
export function cleanThread<T extends ThreadMessage>(msgs: T[]): T[] {
  const out: T[] = [];
  for (const m of msgs) {
    if (m.role === 'assistant' && UNAVAILABLE.test(m.content)) continue;
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role && prev.content === m.content) continue;
    out.push(m);
  }
  return out;
}

/** One PHIL 706 practicum log entry as a line of Proctor context. */
export function practicumLine(episode: Record<string, unknown>, createdAt: string): string {
  const e = episode;
  const day = new Date(createdAt).toISOString().slice(0, 10);
  if (e.type === 'episode') {
    return `- [${day}] episode (assent: ${e.assent}): flash: ${e.flash}; judgment: "${e.judgment}"; offender's good: ${e.offenders_good}; corrected response: ${e.corrected_response}`;
  }
  return `- [${day}] evening review: cured: ${e.habit_cured || '—'}; resisted: ${e.fault_resisted || '—'}; better: ${e.respect_better || '—'}`;
}

/** A student message that asks to be assessed. */
export const ASKS_FOR_ASSESSMENT = /am i done|check my understanding|how am i doing|assess (me|my)|have i (demonstrated|passed)/i;

/** The Evaluator runs every 5 student turns, or when the student asks. */
export function evaluationDue(studentTurns: number, lastEvalTurn: number, lastStudentText: string): boolean {
  return ASKS_FOR_ASSESSMENT.test(lastStudentText) || studentTurns - lastEvalTurn >= 5;
}

/** A Proctor reply that sends the student to "Assess my understanding". */
export const SENDS_TO_ASSESSMENT = /assess my understanding/i;

/**
 * The objective the Proctor asks about directly next: the least demonstrated
 * one, rotating away from the last target when another is equally open, so
 * one objective does not monopolise the dialogue.
 */
export function pickTarget(
  rubric: Objective[],
  status: Record<string, { status: string; note?: string }>,
  lastTargetId: string | null,
): (Objective & { note?: string }) | null {
  const rank: Record<string, number> = { not_demonstrated: 0, partial: 1 };
  const open = rubric
    .filter(o => status[o.id] && status[o.id].status !== 'demonstrated')
    .sort((a, b) => rank[status[a.id].status] - rank[status[b.id].status]);
  const pick = open.find(o => o.id !== lastTargetId && rank[status[o.id].status] === rank[status[open[0].id].status]) ?? open[0];
  return pick ? { id: pick.id, description: pick.description, note: status[pick.id].note } : null;
}
