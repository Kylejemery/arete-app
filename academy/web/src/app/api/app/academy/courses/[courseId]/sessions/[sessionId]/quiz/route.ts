import { appCaller, appError, type AppCaller } from '@/lib/app-academy-auth';
import { canOpenCourse } from '@/lib/app-academy';
import {
  checkAnswers,
  gradeChoices,
  heldReveal,
  publicQuestions,
  reveal,
  scorePercent,
  sessionQuiz,
  type SessionQuiz,
} from '@/lib/app-quiz';
import { bearerOf, isSeminarCourse, seminarErrorResponse, seminarQuiz, seminarUnit } from '@/lib/app-seminar';
import { gradeOpenAnswers, GradingError } from '@/lib/proctor-grading';
import type { GradeResult } from '@/lib/quiz-scoring';
import { answersHeld, heldGrading } from '@/lib/quiz-hold';

// /api/app/academy/courses/<courseId>/sessions/<n>/quiz — the session quiz
// for the Arete app's native quiz screen. Bearer-authenticated (see
// lib/app-academy-auth.ts); session_progress is read and written as the
// member, under row-level security, exactly as the web quiz writes it.
// Seminar Track units (sem-NNN) take their questions from the Railway
// server, as the web classroom's StudentQuiz does.
//
//   GET     the questions (no answers) and the saved attempt. A graded
//           Proctor attempt also returns its grading and what it reveals.
//           In a course that holds its answers until the quiz is passed
//           (lib/quiz-hold.ts, PHIL 701), a failed attempt reveals only the
//           student's own right picks, and `held` is true.
//   POST    { answers } grades an attempt and records it. Proctor quizzes
//           grade open answers with the Proctor (lib/proctor-grading.ts);
//           drill quizzes keep the best score.
//   DELETE  clears a graded Proctor attempt so the student can retake it,
//           as the web quiz's Retake button does.

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const NO_STORE = { 'Cache-Control': 'private, no-store' };

type Params = { params: Promise<{ courseId: string; sessionId: string }> };

interface SavedRow {
  status: string;
  score: number | null;
  submitted_answers: unknown;
  grading: unknown;
  admin_notes: string | null;
}

async function resolve(request: Request, { params }: Params): Promise<
  { caller: AppCaller; courseId: string; n: number; quiz: SessionQuiz } | Response
> {
  const caller = await appCaller(request);
  const { courseId, sessionId } = await params;
  const n = Number(sessionId);
  if (!Number.isInteger(n) || n < 1) return Response.json({ error: 'No such session.' }, { status: 404 });
  let quiz: SessionQuiz | null;
  if (isSeminarCourse(courseId)) {
    // A Seminar Track unit: its approved questions, as the server shows them
    // to this member (published, within their standing).
    quiz = seminarQuiz(courseId, (await seminarUnit(bearerOf(request), courseId, n)).detail.questions);
  } else {
    if (!canOpenCourse(courseId, caller)) {
      return Response.json({ error: 'This course is part of Arete Premium.', upgrade: true }, { status: 403 });
    }
    quiz = sessionQuiz(courseId, n);
  }
  if (!quiz) return Response.json({ error: 'This session has no quiz.' }, { status: 404 });
  return { caller, courseId, n, quiz };
}

async function savedRow(caller: AppCaller, courseId: string, n: number): Promise<SavedRow | null> {
  const { data, error } = await caller.db
    .from('session_progress')
    .select('status, score, submitted_answers, grading, admin_notes')
    .eq('user_id', caller.userId)
    .eq('course_id', courseId)
    .eq('session_id', n)
    .maybeSingle();
  if (error) throw error;
  return data ? { ...data, score: data.score === null ? null : Number(data.score) } as SavedRow : null;
}

const isGraded = (status: string | undefined) => status === 'passed' || status === 'failed';

export async function GET(request: Request, ctx: Params) {
  try {
    const r = await resolve(request, ctx);
    if (r instanceof Response) return r;
    const { caller, courseId, n, quiz } = r;
    const row = await savedRow(caller, courseId, n);

    // A Proctor attempt that has been graded shows its answers, grading and
    // the reference answers, as the web quiz does until the student retakes.
    const proctorGraded = quiz.style === 'proctor' && isGraded(row?.status);
    const answers =
      proctorGraded && Array.isArray(row?.submitted_answers) && row.submitted_answers.length === quiz.questions.length
        ? row.submitted_answers
        : null;
    const held = proctorGraded && answersHeld(courseId, row?.status);
    const savedGrading = proctorGraded && Array.isArray(row?.grading) ? row.grading as GradeResult[] : null;
    return Response.json(
      {
        quiz: { style: quiz.style, passMark: quiz.passMark, questions: publicQuestions(quiz) },
        saved: row
          ? {
              status: row.status,
              score: row.score,
              answers,
              grading: savedGrading && held ? heldGrading(quiz.questions, savedGrading) : savedGrading,
              adminNotes: row.admin_notes ?? null,
            }
          : null,
        reveal: proctorGraded ? (held ? heldReveal(quiz, answers ?? []) : reveal(quiz)) : null,
        held,
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    return seminarErrorResponse(err) ?? appError(err);
  }
}

export async function POST(request: Request, ctx: Params) {
  try {
    const r = await resolve(request, ctx);
    if (r instanceof Response) return r;
    const { caller, courseId, n, quiz } = r;

    let body: { answers?: unknown };
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: 'Invalid request.' }, { status: 400 });
    }
    const checked = checkAnswers(quiz, body.answers);
    if ('error' in checked) return Response.json({ error: checked.error }, { status: 400 });
    const { answers } = checked;

    const row = await savedRow(caller, courseId, n);
    if (quiz.style === 'proctor' && (isGraded(row?.status) || row?.status === 'completed')) {
      return Response.json({ error: 'This quiz has already been graded. Retake it to try again.' }, { status: 409 });
    }

    const { results, open } = gradeChoices(quiz, answers);
    if (open.length > 0) {
      try {
        results.push(...(await gradeOpenAnswers(courseId, n, open)));
      } catch (e) {
        if (e instanceof GradingError) {
          return Response.json({ error: 'The Proctor could not grade this just now. Your answers are kept; try again.' }, { status: 502 });
        }
        throw e;
      }
    }
    results.sort((a, b) => a.index - b.index);
    const grading: GradeResult[] = results.map(x => ({ index: x.index, verdict: x.verdict, feedback: x.feedback ?? '' }));
    const pct = scorePercent(grading, quiz.questions.length);
    const status = pct >= quiz.passMark ? 'passed' : 'failed';
    const now = new Date().toISOString();

    if (quiz.style === 'proctor') {
      const { error } = await caller.db.from('session_progress').upsert(
        {
          user_id: caller.userId,
          course_id: courseId,
          session_id: n,
          status,
          submitted_answers: answers,
          grading,
          score: pct,
          submitted_at: now,
          updated_at: now,
        },
        { onConflict: 'user_id,course_id,session_id' },
      );
      if (error) throw error;
      // The full grading is saved; a failed attempt in a course that holds
      // its answers is shown without what would give them away.
      const held = answersHeld(courseId, status);
      return Response.json(
        {
          attempt: { status, score: pct, grading: held ? heldGrading(quiz.questions, grading) : grading },
          best: { status, score: pct },
          reveal: held ? heldReveal(quiz, answers) : reveal(quiz),
          held,
        },
        { headers: NO_STORE },
      );
    }

    // Drill: the best attempt stands, as on the web page.
    let best = row && typeof row.score === 'number' ? { status: row.status, score: row.score } : null;
    if (!best || pct > best.score) {
      const { error } = await caller.db.from('session_progress').upsert(
        {
          user_id: caller.userId,
          course_id: courseId,
          session_id: n,
          status,
          score: pct,
          submitted_at: now,
          updated_at: now,
        },
        { onConflict: 'user_id,course_id,session_id' },
      );
      if (error) throw error;
      best = { status, score: pct };
    }
    return Response.json(
      { attempt: { status, score: pct, grading }, best, reveal: reveal(quiz) },
      { headers: NO_STORE },
    );
  } catch (err) {
    return seminarErrorResponse(err) ?? appError(err);
  }
}

export async function DELETE(request: Request, ctx: Params) {
  try {
    const r = await resolve(request, ctx);
    if (r instanceof Response) return r;
    const { caller, courseId, n, quiz } = r;
    if (quiz.style !== 'proctor') {
      return Response.json({ error: 'This quiz keeps your best score; just take it again.' }, { status: 400 });
    }
    const row = await savedRow(caller, courseId, n);
    if (!isGraded(row?.status)) return Response.json({ ok: true }, { headers: NO_STORE });
    const { error } = await caller.db.from('session_progress').upsert(
      {
        user_id: caller.userId,
        course_id: courseId,
        session_id: n,
        status: 'not_started',
        submitted_answers: null,
        grading: null,
        score: null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,course_id,session_id' },
    );
    if (error) throw error;
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    return seminarErrorResponse(err) ?? appError(err);
  }
}
