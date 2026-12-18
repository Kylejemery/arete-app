// What a student is shown about a session's objectives on the lesson and quiz
// tabs (components/SessionObjectives.tsx).
//
// The marks are the Evaluator's (objective_status, written by the course page
// after each assessment). This module only words them. It decides nothing:
// a session is passed on its quiz alone (lib/quiz-scoring.ts), and what opens
// the next session is unchanged. The sentences here say so, so that a student
// who has not shown every objective knows it does not hold them back.
//
// Plain TypeScript with no imports that run, so Node loads it directly for
// server/tests/objective-view.test.js.

export type Standing = 'demonstrated' | 'partial' | 'not_demonstrated';

/** The same words the Arete app's Proctor screen uses for the three marks. */
export const STANDING_LABEL: Record<Standing, string> = {
  demonstrated: 'Shown',
  partial: 'Partly shown',
  not_demonstrated: 'Not yet',
};

/** A missing or unknown status reads as not yet shown. */
export function standingOf(status: string | undefined | null): Standing {
  return status === 'demonstrated' || status === 'partial' ? status : 'not_demonstrated';
}

/**
 * Where the session's quiz stands: the session has none, it is not yet
 * passed, or it is passed.
 */
export type QuizStanding = 'none' | 'open' | 'passed';

export interface ObjectiveRow {
  id: string;
  description: string;
  standing: Standing;
  label: string;
}

export interface ObjectivesView {
  rows: ObjectiveRow[];
  total: number;
  shown: number;
  partial: number;
  /** False until the Evaluator has marked at least one of these objectives. */
  assessed: boolean;
  /** "2 of 3 shown", or "Not yet assessed". */
  count: string;
  /** Where the student stands, in a sentence or two. */
  progress: string;
  /** What decides the pass, so the marks are never read as a gate. */
  quizLine: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function objectivesView(input: {
  objectives: { id: string; description: string }[];
  /** Saved marks by objective id; an objective with no entry has not been assessed. */
  status: Record<string, { status: string } | undefined>;
  quiz: QuizStanding;
}): ObjectivesView {
  const { objectives, status, quiz } = input;
  const rows: ObjectiveRow[] = objectives.map(o => {
    const standing = standingOf(status[o.id]?.status);
    return { id: o.id, description: o.description, standing, label: STANDING_LABEL[standing] };
  });
  const total = rows.length;
  const shown = rows.filter(r => r.standing === 'demonstrated').length;
  const partial = rows.filter(r => r.standing === 'partial').length;
  const assessed = objectives.some(o => !!status[o.id]);
  const all = total > 0 && shown === total;

  let progress: string;
  if (!assessed) {
    progress = 'Nothing has been assessed yet. Work through the discussion prompt with the Socratic Proctor, then ask to be assessed. Your marks will appear here.';
  } else if (all) {
    progress = total === 1
      ? 'You have shown the objective for this session.'
      : `You have shown all ${total} objectives for this session.`;
  } else if (shown === 0 && partial === 0) {
    progress = 'None shown yet, which is a normal place to start. Keep working with the Proctor, and ask to be assessed again when you are ready.';
  } else if (shown === 0) {
    progress = `You are partway there on ${plural(partial, 'objective')}. An objective counts as shown once you put it in your own words and apply it to a case.`;
  } else {
    const partway = partial > 0 ? ` You are partway there on ${partial} more.` : '';
    progress = `You have shown ${shown} of ${total}.${partway} The Proctor will keep working with you on the rest.`;
  }

  let quizLine: string;
  if (quiz === 'open') {
    quizLine = 'The quiz alone decides whether you pass this session. These marks show where your understanding stands, and they do not hold you back.';
  } else if (quiz === 'passed') {
    quizLine = all || !assessed
      ? 'You have passed this session on the quiz. These marks are for your own picture of where you stand.'
      : 'You have passed this session on the quiz. These marks are for your own picture of where you stand, and you can come back to the Proctor on the rest at any time.';
  } else {
    quizLine = 'This session has no quiz. These marks show where your understanding stands, and they do not hold you back.';
  }

  return {
    rows,
    total,
    shown,
    partial,
    assessed,
    count: assessed ? `${shown} of ${total} shown` : 'Not yet assessed',
    progress,
    quizLine,
  };
}
