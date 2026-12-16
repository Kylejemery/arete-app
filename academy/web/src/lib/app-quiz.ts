import { PHIL_701_SESSIONS } from '@/data/phil701';
import { PHIL_705_SESSIONS } from '@/data/phil705';
import { LANGUAGE_SESSIONS, PHIL_702_SHAPE } from '@/lib/app-academy';
import {
  answerIsValid,
  gradeChoice,
  isOpenQuestion,
  passThresholdFor,
  scorePercent,
  type AnswerValue,
  type GradeResult,
  type QuizQuestion,
} from '@/lib/quiz-scoring';
import { rightPicks } from '@/lib/quiz-hold';

// ─── Session quizzes for the Arete app ───────────────────────────────────────
// The quiz behind the app's native quiz screen, read from the same course data
// the web course page uses. Two kinds, as on the web:
//
//   proctor  PHIL 701 to 704, 706, 707 and 801 (components/StudentQuiz.tsx):
//            open, multiple choice and select-all questions; the Proctor
//            grades the open answers; one graded attempt stands until the
//            student retakes; 70% passes (80% for 8xx courses).
//   drill    PHIL 705 and the language tracks (QuizSection on the course
//            page): multiple choice only, graded on the spot, best score
//            kept, 70% passes.
//
// Unlike the web page, which holds every answer in the browser, the app never
// receives an answer until a graded attempt shows it.

export type QuizStyle = 'proctor' | 'drill';

export interface SessionQuiz {
  style: QuizStyle;
  passMark: number;
  questions: QuizQuestion[];
}

const LETTER_TO_INDEX: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };

export function sessionQuiz(courseId: string, sessionId: number): SessionQuiz | null {
  const proctor = (questions: QuizQuestion[] | undefined): SessionQuiz | null =>
    questions && questions.length > 0
      ? { style: 'proctor', passMark: passThresholdFor(courseId), questions }
      : null;
  const drill = (questions: QuizQuestion[]): SessionQuiz | null =>
    questions.length > 0 ? { style: 'drill', passMark: 70, questions } : null;

  if (courseId === 'phil-701') {
    return proctor(PHIL_701_SESSIONS.find(s => s.id === sessionId)?.quiz);
  }
  const shaped = PHIL_702_SHAPE[courseId];
  if (shaped) {
    return proctor(shaped.sessions.find(s => s.id === sessionId)?.quiz);
  }
  if (courseId === 'phil-705') {
    const s = PHIL_705_SESSIONS.find(x => x.id === sessionId);
    if (!s) return null;
    return drill(s.quiz.map(q => ({
      type: 'mc' as const,
      question: q.question,
      options: q.options,
      correct: LETTER_TO_INDEX[q.correct] ?? 0,
    })));
  }
  const lang = LANGUAGE_SESSIONS[courseId];
  if (lang) {
    const s = lang.find(x => x.id === sessionId);
    if (!s) return null;
    return drill(s.quiz.map(q => ({ type: 'mc' as const, question: q.question, options: q.options, correct: q.correct })));
  }
  return null;
}

/** What the app shows before an attempt is graded: no answers. */
export interface AppQuizQuestion {
  type: 'open' | 'mc' | 'msq';
  question: string;
  options: string[];
}

export function publicQuestions(quiz: SessionQuiz): AppQuizQuestion[] {
  return quiz.questions.map(q =>
    isOpenQuestion(q)
      ? { type: 'open', question: q.question, options: [] }
      : { type: q.type, question: q.question, options: q.options }
  );
}

/** What a graded attempt reveals: the right options, or the reference answer. */
export interface AppQuizReveal {
  index: number;
  correct: number[];
  answer: string | null;
}

export function reveal(quiz: SessionQuiz): AppQuizReveal[] {
  return quiz.questions.map((q, index) =>
    isOpenQuestion(q)
      ? { index, correct: [], answer: q.answer }
      : { index, correct: q.type === 'mc' ? [q.correct] : [...q.correct], answer: null }
  );
}

/**
 * What a failed attempt reveals in a course that holds its answers until the
 * quiz is passed (lib/quiz-hold.ts): the student's own right picks, and no
 * reference answer. The same shape as `reveal`, so the app shows it as is.
 */
export function heldReveal(quiz: SessionQuiz, answers: unknown[]): AppQuizReveal[] {
  return quiz.questions.map((q, index) => ({
    index,
    correct: rightPicks(q, (answers[index] ?? null) as AnswerValue),
    answer: null,
  }));
}

/**
 * Checks a submitted answer list against the quiz. Returns the answers in the
 * shapes the scorer expects, or a message saying what is wrong.
 */
export function checkAnswers(quiz: SessionQuiz, raw: unknown): { answers: AnswerValue[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length !== quiz.questions.length) {
    return { error: 'Answer every question before you submit.' };
  }
  const answers: AnswerValue[] = [];
  for (let i = 0; i < quiz.questions.length; i++) {
    const q = quiz.questions[i];
    const a = raw[i];
    let value: AnswerValue = null;
    if (isOpenQuestion(q)) {
      if (typeof a === 'string' && a.length <= 8000) value = a;
    } else if (q.type === 'mc') {
      if (Number.isInteger(a) && a >= 0 && a < q.options.length) value = a as number;
    } else if (
      Array.isArray(a) &&
      a.every(v => Number.isInteger(v) && v >= 0 && v < q.options.length)
    ) {
      value = [...new Set(a as number[])];
    }
    if (!answerIsValid(q, value)) {
      return {
        error: isOpenQuestion(q)
          ? `Question ${i + 1} needs a written answer of at least 10 characters.`
          : `Question ${i + 1} needs an answer.`,
      };
    }
    answers.push(value);
  }
  return { answers };
}

/** Grades the choice questions; returns them and the open items for the Proctor. */
export function gradeChoices(quiz: SessionQuiz, answers: AnswerValue[]) {
  const results: GradeResult[] = [];
  const open: { index: number; question: string; referenceAnswer: string; studentAnswer: string }[] = [];
  quiz.questions.forEach((q, i) => {
    if (isOpenQuestion(q)) {
      open.push({ index: i, question: q.question, referenceAnswer: q.answer, studentAnswer: String(answers[i] ?? '') });
    } else {
      results.push(gradeChoice(q, answers[i], i));
    }
  });
  return { results, open };
}

export { scorePercent };
