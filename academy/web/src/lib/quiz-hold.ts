import type { AnswerValue, GradeResult, QuizQuestion } from '@/lib/quiz-scoring';

// Holding a quiz's answers back until the quiz is passed.
//
// A graded attempt used to show every reference answer and every right
// option, pass or fail, and a retake asks the same questions. So a student
// who failed could pass the retake from the answer sheet. In the courses
// listed here a failed attempt shows the score, each verdict and feedback
// that does not give the answer; the reference answers and right options
// open when the quiz is passed.
//
// Started with the stuck student ladder (lib/proctor-ladder.ts) in PHIL
// 701, and runs in the same courses as the ladder. No imports that run, so
// the tests load this file directly.
//
// What this does not do: on the web the questions and their answers are part
// of the page's own data, so a student who goes looking in the browser can
// still find them. The Arete app never receives a held answer.

export const HOLD_COURSES = new Set(['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-706', 'phil-707', 'phil-801']);

/** Whether this course's quiz keeps its answers back until the quiz is passed. */
export function holdsQuizAnswers(courseId: string | undefined): boolean {
  return !!courseId && HOLD_COURSES.has(courseId);
}

/** Whether this graded attempt keeps its answers back: a failed attempt in a course that holds them. */
export function answersHeld(courseId: string | undefined, status: string | null | undefined): boolean {
  return holdsQuizAnswers(courseId) && status === 'failed';
}

const isOpen = (q: QuizQuestion) => q.type === undefined || q.type === 'open';

/** The student's picks on a choice question that are right; the only options a held attempt marks. */
export function rightPicks(q: QuizQuestion, a: AnswerValue): number[] {
  if (q.type === 'mc') return typeof a === 'number' && a === q.correct ? [a] : [];
  if (q.type === 'msq') return Array.isArray(a) ? a.filter(v => q.correct.includes(v)) : [];
  return [];
}

/**
 * A held attempt's grading as it may be shown. A choice question's feedback
 * is its explanation, which says which option is right, so it is kept only
 * where the student already answered correctly. Feedback on written answers
 * comes from the grader, which is told not to give the answer (below).
 */
export function heldGrading(questions: QuizQuestion[], grading: GradeResult[]): GradeResult[] {
  return grading.map(g => {
    const q = questions[g.index];
    return q && !isOpen(q) && g.verdict !== 'correct' ? { ...g, feedback: '' } : g;
  });
}

/** Shown in place of a held reference answer. */
export const HELD_ANSWER_LINE = 'The reference answer opens once you pass the quiz.';

/** Added to the quiz grader's instructions in a course that holds its answers. */
export const GRADER_HOLD_APPENDIX = `

This course keeps its reference answers closed until the student passes the quiz, and a student who has not passed retakes the same questions. So for any answer you grade "partial" or "incorrect", the feedback must not give the answer away: do not state the reference answer, do not quote or paraphrase the element that was missing, and do not name the term, distinction or example the student needed. Say what kind of thing is missing or mistaken (a step in the argument, a definition, the application to the case, a confusion between two ideas) and, where you can, which part of the session to reread, so the student can work it out and try again. Feedback on an answer you grade "correct" is as described above.`;
