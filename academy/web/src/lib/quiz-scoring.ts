import { isDoctoralCourse } from '@/lib/doctoral';

// Quiz scoring shared by the web quiz (components/StudentQuiz.tsx) and the
// Arete app's quiz API (app/api/app/academy/.../quiz). One copy, so a pass
// mark or a partial-credit rule can't drift between the two.

// Open questions may omit `type`: all pre-existing course data is open-text.
export type QuizQuestion =
  | { type?: 'open'; question: string; answer: string }
  | { type: 'mc'; question: string; options: string[]; correct: number; explanation?: string }
  | { type: 'msq'; question: string; options: string[]; correct: number[]; explanation?: string };

export type AnswerValue = string | number | number[] | null;

export type Verdict = 'correct' | 'partial' | 'incorrect';

export interface GradeResult {
  index: number;
  verdict: Verdict;
  feedback: string;
}

// Doctoral research seminars (phil-8xx, sem-8xx) require 80%; every other course 70%.
export const passThresholdFor = (courseId: string) => (isDoctoralCourse(courseId) ? 80 : 70);

export const VERDICT_SCORE: Record<Verdict, number> = { correct: 1, partial: 0.5, incorrect: 0 };

export function isOpenQuestion(q: QuizQuestion): q is { type?: 'open'; question: string; answer: string } {
  return q.type === undefined || q.type === 'open';
}

export function emptyAnswer(q: QuizQuestion): AnswerValue {
  if (isOpenQuestion(q)) return '';
  if (q.type === 'mc') return null;
  return [];
}

export function answerIsValid(q: QuizQuestion, a: AnswerValue): boolean {
  if (isOpenQuestion(q)) return typeof a === 'string' && a.trim().length >= 10;
  if (q.type === 'mc') return typeof a === 'number';
  return Array.isArray(a) && a.length > 0;
}

// Deterministic grading for choice questions. MSQ: exact set = correct;
// a non-empty subset of the correct set = partial; any wrong pick = incorrect.
export function gradeChoice(q: QuizQuestion, a: AnswerValue, index: number): GradeResult {
  if (q.type === 'mc') {
    const ok = a === q.correct;
    return {
      index,
      verdict: ok ? 'correct' : 'incorrect',
      feedback: q.explanation ?? '',
    };
  }
  // msq
  const sel = Array.isArray(a) ? [...a].sort() : [];
  const cor = [...(q as { correct: number[] }).correct].sort();
  const exact = sel.length === cor.length && sel.every((v, i) => v === cor[i]);
  const subset = sel.length > 0 && sel.every(v => cor.includes(v));
  return {
    index,
    verdict: exact ? 'correct' : subset ? 'partial' : 'incorrect',
    feedback: (q as { explanation?: string }).explanation ?? '',
  };
}

/** Percentage score from graded results: correct 1, partial 0.5, incorrect 0. */
export function scorePercent(results: GradeResult[], questionCount: number): number {
  return Math.round((results.reduce((n, r) => n + VERDICT_SCORE[r.verdict], 0) / questionCount) * 100);
}
