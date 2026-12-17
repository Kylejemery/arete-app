'use client';

// Session quiz — three question types, graded by the Proctor.
//
// Question types:
//   open  — free-text answer, graded by Claude against the reference answer
//           via POST /api/academy/grade (verdict: correct | partial | incorrect)
//   mc    — multiple choice (one answer), graded locally
//   msq   — select-all-that-apply, graded locally (exact match = correct;
//           a correct-only subset = partial credit)
//
// Reference answers are never shown before submission. In a course that
// holds its answers until the quiz is passed (lib/quiz-hold.ts, PHIL 701),
// a failed attempt shows the score, the verdicts and feedback, but not the
// reference answers or the right options. On submit, everything
// is graded, the score is computed (correct 1.0 / partial 0.5 / incorrect 0),
// and >= the pass mark (passThresholdFor) marks the session 'passed' — which unlocks the next
// session via the course page's completion gate. Below threshold marks
// 'failed' and the student may retake.
//
// Spaced review (lib/spaced-review.ts, PHIL 701 to 704, 706, 707 and 801): when the page passes
// `review`, the quiz also carries two questions from the quizzes of earlier
// sessions the student has passed. They are answered and graded with the
// rest and shown with their answers, but they are not part of the score, so
// they cannot change whether the session is passed. Their verdicts set when
// each comes back (the member's `spaced_review` rows). They are shown while
// the quiz is being taken and straight after it is graded; a later visit to
// a graded quiz shows the session's own questions alone.

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import {
  answerIsValid,
  emptyAnswer,
  gradeChoice,
  isOpenQuestion as isOpen,
  passThresholdFor,
  scorePercent,
  type AnswerValue,
  type GradeResult,
  type QuizQuestion,
  type Verdict,
} from '@/lib/quiz-scoring';
import { answersHeld, HELD_ANSWER_LINE, heldGrading, holdsQuizAnswers } from '@/lib/quiz-hold';
import { dueQuestions, reviewAfterQuiz, type ReviewMap, type ReviewQuestionRef } from '@/lib/spaced-review';
import { loadReview, saveReviewRows } from '@/lib/spaced-review-store';

// The question types and scoring live in lib/quiz-scoring.ts, shared with the
// Arete app's quiz API. Re-exported here for the pages that import them from
// this component.
export type { QuizQuestion, Verdict };

interface Props {
  courseId: string;
  sessionId: number;
  questions: QuizQuestion[];
  onSubmitted?: () => void;
  /**
   * Spaced review: set where this quiz carries earlier questions. `quizFor`
   * gives an earlier session's quiz.
   */
  review?: { quizFor: (session: number) => QuizQuestion[] };
}

/** An earlier question carried by this quiz. */
interface ReviewQuestion { item: ReviewQuestionRef; q: QuizQuestion }

type SubmissionStatus = 'not_started' | 'completed' | 'passed' | 'failed';

// ── Verdict badge ─────────────────────────────────────────────────────────────

const VERDICT_STYLE: Record<Verdict, { label: string; cls: string }> = {
  correct:   { label: 'Correct',        cls: 'border-green-500/50 bg-green-500/10 text-green-400' },
  partial:   { label: 'Partial Credit', cls: 'border-academy-gold/50 bg-academy-gold/10 text-academy-gold' },
  incorrect: { label: 'Incorrect',      cls: 'border-red-500/50 bg-red-500/10 text-red-400' },
};

function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const v = VERDICT_STYLE[verdict];
  return (
    <span className={`inline-block text-[10px] font-mono font-semibold uppercase tracking-widest rounded-full border px-2 py-0.5 ${v.cls}`}>
      {v.label}
    </span>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function StudentQuiz({ courseId, sessionId, questions, onSubmitted, review }: Props) {
  const storageKey = `quiz-v2-${courseId}-${sessionId}`;
  const reviewStorageKey = `${storageKey}-review`;

  const [answers, setAnswers] = useState<AnswerValue[]>(() => questions.map(emptyAnswer));
  const [status, setStatus] = useState<SubmissionStatus | null>(null);
  const [grading, setGrading] = useState<GradeResult[] | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [adminNotes, setAdminNotes] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  // Spaced review: the earlier questions this quiz carries, the answers to
  // them (by item), and their verdicts once graded in this visit.
  const [reviewQs, setReviewQs] = useState<ReviewQuestion[]>([]);
  const [reviewAnswers, setReviewAnswers] = useState<Record<string, AnswerValue>>({});
  const [reviewGrading, setReviewGrading] = useState<Record<string, GradeResult> | null>(null);
  const [reviewRows, setReviewRows] = useState<ReviewMap>({});
  const [reviewRound, setReviewRound] = useState(0);
  const reviewOn = !!review;
  const quizFor = review?.quizFor;

  // Restore localStorage draft on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length === questions.length) {
          setAnswers(parsed as AnswerValue[]);
        }
      }
    } catch {}
  }, [storageKey, questions.length]);

  // Fetch existing Supabase progress
  useEffect(() => {
    let cancelled = false;
    async function fetchProgress() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) { setLoadingStatus(false); return; }

      const { data } = await supabase
        .from('session_progress')
        .select('status, submitted_answers, admin_notes, grading, score')
        .eq('user_id', user.id)
        .eq('course_id', courseId)
        .eq('session_id', sessionId)
        .maybeSingle();

      if (cancelled) return;

      if (data) {
        setStatus(data.status as SubmissionStatus);
        setAdminNotes(data.admin_notes ?? null);
        if (Array.isArray(data.grading)) setGrading(data.grading as GradeResult[]);
        if (typeof data.score === 'number') setScore(data.score);
        if (Array.isArray(data.submitted_answers) && data.submitted_answers.length === questions.length) {
          setAnswers(data.submitted_answers as AnswerValue[]);
        }
      } else {
        setStatus('not_started');
      }
      setLoadingStatus(false);
    }
    fetchProgress();
    return () => { cancelled = true; };
  }, [courseId, sessionId, questions.length]);

  // Spaced review: pick the earlier questions that are due. Where the
  // schedule cannot be read there are none, and the quiz is as it was.
  useEffect(() => {
    if (!reviewOn || !quizFor) { setReviewQs([]); return; }
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const state = await loadReview(supabase, user.id, courseId, sessionId);
      if (cancelled || !state) return;
      const quizSizes: Record<number, number> = {};
      for (const p of state.passed) quizSizes[p.session] = quizFor(p.session).length;
      const picked = dueQuestions({ courseId, quizSizes, passed: state.passed, reviews: state.reviews, now: Date.now() })
        .map(item => ({ item, q: quizFor(item.session)[item.index] }))
        .filter((r): r is ReviewQuestion => !!r.q);
      let saved: Record<string, AnswerValue> = {};
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(reviewStorageKey) ?? '{}');
        if (stored && typeof stored === 'object' && !Array.isArray(stored)) saved = stored as Record<string, AnswerValue>;
      } catch {}
      setReviewRows(state.reviews);
      setReviewQs(picked);
      setReviewAnswers(Object.fromEntries(picked.map(r => [r.item.item_id, saved[r.item.item_id] ?? emptyAnswer(r.q)])));
      setReviewGrading(null);
    })();
    return () => { cancelled = true; };
  }, [reviewOn, quizFor, courseId, sessionId, reviewStorageKey, reviewRound]);

  const setReviewAnswer = (itemId: string, value: AnswerValue) => {
    setReviewAnswers(prev => {
      const next = { ...prev, [itemId]: value };
      try { localStorage.setItem(reviewStorageKey, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const saveToLocalStorage = useCallback((next: AnswerValue[]) => {
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
  }, [storageKey]);

  const setAnswer = (i: number, value: AnswerValue) => {
    setAnswers(prev => {
      const next = [...prev];
      next[i] = value;
      saveToLocalStorage(next);
      return next;
    });
  };

  const toggleMsq = (i: number, option: number) => {
    setAnswers(prev => {
      const cur = Array.isArray(prev[i]) ? (prev[i] as number[]) : [];
      const next = [...prev];
      next[i] = cur.includes(option) ? cur.filter(o => o !== option) : [...cur, option];
      saveToLocalStorage(next);
      return next;
    });
  };

  const isGraded = status === 'passed' || status === 'failed';
  const isLegacySubmitted = status === 'completed'; // pre-grading submissions awaiting manual review
  // The earlier questions are part of the quiz while it is being taken.
  const reviewOpen = reviewQs.length > 0 && !isGraded && !isLegacySubmitted;
  const allValid = questions.every((q, i) => answerIsValid(q, answers[i])) &&
    (!reviewOpen || reviewQs.every(r => answerIsValid(r.q, reviewAnswers[r.item.item_id] ?? null)));

  const handleSubmit = async () => {
    if (!allValid || submitting) return;
    setSubmitting(true);
    setGradeError(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // 1. Grade choice questions locally
      const results: GradeResult[] = [];
      const openItems: { index: number; question: string; referenceAnswer: string; studentAnswer: string }[] = [];
      questions.forEach((q, i) => {
        if (isOpen(q)) {
          openItems.push({
            index: i,
            question: q.question,
            referenceAnswer: q.answer,
            studentAnswer: String(answers[i] ?? ''),
          });
        } else {
          results.push(gradeChoice(q, answers[i], i));
        }
      });
      // Spaced review: the earlier questions are graded in the same pass,
      // numbered after the session's own so the two can be told apart.
      const carried = reviewOpen ? reviewQs : [];
      carried.forEach((r, k) => {
        const i = questions.length + k;
        const a = reviewAnswers[r.item.item_id] ?? null;
        if (isOpen(r.q)) {
          openItems.push({ index: i, question: r.q.question, referenceAnswer: r.q.answer, studentAnswer: String(a ?? '') });
        } else {
          results.push(gradeChoice(r.q, a, i));
        }
      });

      // 2. Send open-text answers to the Proctor for grading
      if (openItems.length > 0) {
        const res = await fetch('/api/academy/grade', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ courseId, sessionId, items: openItems }),
        });
        if (!res.ok) throw new Error(`Grading failed (${res.status})`);
        const data = await res.json();
        if (!Array.isArray(data.results) || data.results.length !== openItems.length) {
          throw new Error('Grading returned an unexpected result');
        }
        for (const r of data.results as GradeResult[]) {
          results.push({ index: r.index, verdict: r.verdict, feedback: r.feedback ?? '' });
        }
      }

      // The earlier questions leave the results here: the score and the
      // saved submission are the session's own questions alone.
      const carriedResults = results.filter(r => r.index >= questions.length);
      results.splice(0, results.length, ...results.filter(r => r.index < questions.length));
      results.sort((a, b) => a.index - b.index);

      // 3. Score and persist
      const pct = scorePercent(results, questions.length);
      const newStatus: SubmissionStatus = pct >= passThresholdFor(courseId) ? 'passed' : 'failed';

      const { error } = await supabase
        .from('session_progress')
        .upsert(
          {
            user_id: user.id,
            course_id: courseId,
            session_id: sessionId,
            status: newStatus,
            submitted_answers: answers,
            grading: results,
            score: pct,
            submitted_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,course_id,session_id' }
        );

      if (!error) {
        // Spaced review: each verdict sets when that question comes back.
        if (carried.length > 0) {
          const now = Date.now();
          const graded: Record<string, GradeResult> = {};
          const rows = [];
          for (const [k, r] of carried.entries()) {
            const res = carriedResults.find(x => x.index === questions.length + k);
            if (!res) continue;
            graded[r.item.item_id] = res;
            rows.push(reviewAfterQuiz(r.item, reviewRows[r.item.item_id], res.verdict, now));
          }
          setReviewGrading(graded);
          void saveReviewRows(supabase, user.id, courseId, rows);
          try { localStorage.removeItem(reviewStorageKey); } catch {}
        }
        setGrading(results);
        setScore(pct);
        setStatus(newStatus);
        onSubmitted?.();
      } else {
        throw new Error(error.message);
      }
    } catch (e) {
      setGradeError(e instanceof Error ? e.message : 'Grading failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetake = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from('session_progress')
      .upsert(
        {
          user_id: user.id,
          course_id: courseId,
          session_id: sessionId,
          status: 'not_started',
          submitted_answers: null,
          grading: null,
          score: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,course_id,session_id' }
      );
    try { localStorage.removeItem(storageKey); } catch {}
    // A retake carries whichever earlier questions are due now.
    setReviewGrading(null);
    setReviewQs([]);
    setReviewRound(n => n + 1);
    setAnswers(questions.map(emptyAnswer));
    setGrading(null);
    setScore(null);
    setStatus('not_started');
    onSubmitted?.();
  };

  // ── Loading ─────────────────────────────────────────────────────────────────

  if (loadingStatus) {
    return (
      <div className="py-24 text-center">
        <p className="font-serif text-academy-muted italic text-sm">Loading quiz…</p>
      </div>
    );
  }

  // A failed attempt in a course that holds its answers until the quiz is
  // passed: nothing below may show a reference answer or a right option the
  // student did not pick.
  const held = answersHeld(courseId, status);
  const shownGrading = held ? heldGrading(questions, grading ?? []) : (grading ?? []);
  const gradingByIndex = new Map(shownGrading.map(g => [g.index, g]));

  // One question, as it is asked and as it is shown once graded. Used for the
  // session's own questions and for the earlier ones spaced review adds.
  const renderQuestion = (p: {
    key: string;
    label: string;
    q: QuizQuestion;
    answer: AnswerValue;
    setValue: (value: AnswerValue) => void;
    toggle: (option: number) => void;
    result: GradeResult | undefined;
    graded: boolean;
    held: boolean;
  }) => {
    const { key, label, q, answer, setValue, toggle, result, graded, held } = p;
    const locked = graded || isLegacySubmitted;
    return (
      <div key={key}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <p className="text-academy-text text-sm font-medium leading-relaxed">
            <span className="text-academy-gold font-mono mr-2">{label}</span>
            {q.question}
            {q.type === 'msq' && (
              <span className="text-academy-muted text-xs italic ml-2">(select all that apply)</span>
            )}
          </p>
          {result && <VerdictBadge verdict={result.verdict} />}
        </div>

        {/* ── Open text ── */}
        {isOpen(q) && (
          <>
            <textarea
              className="w-full bg-navy border border-academy-border rounded-lg px-4 py-3 text-academy-text placeholder-academy-muted focus:border-academy-gold focus:outline-none text-sm resize-none leading-relaxed disabled:opacity-60 disabled:cursor-not-allowed"
              rows={4}
              placeholder="Write your answer here…"
              value={typeof answer === 'string' ? answer : ''}
              disabled={locked}
              onChange={e => setValue(e.target.value)}
            />
            {!locked && typeof answer === 'string' &&
              answer.trim().length > 0 && answer.trim().length < 10 && (
              <p className="text-academy-muted text-xs mt-1">
                {10 - answer.trim().length} more characters required
              </p>
            )}
          </>
        )}

        {/* ── Multiple choice / select-all ── */}
        {!isOpen(q) && (
          <div className="space-y-1.5">
            {q.options.map((opt, oi) => {
              const chosen = q.type === 'mc'
                ? answer === oi
                : Array.isArray(answer) && answer.includes(oi);
              const isCorrectOption = q.type === 'mc'
                ? oi === q.correct
                : (q.correct as number[]).includes(oi);
              let cls = 'border-academy-border text-academy-muted';
              if (graded && isCorrectOption && (!held || chosen)) cls = 'border-green-500/60 bg-green-500/10 text-green-300';
              else if (graded && chosen && !isCorrectOption) cls = 'border-red-500/50 bg-red-500/10 text-red-300';
              else if (chosen) cls = 'border-academy-gold/50 text-academy-text';
              return (
                <label
                  key={oi}
                  className={`flex items-start gap-2.5 px-3 py-2 rounded-lg border text-sm transition-colors ${cls} ${
                    locked ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type={q.type === 'mc' ? 'radio' : 'checkbox'}
                    name={`q-${courseId}-${sessionId}-${key}`}
                    checked={chosen}
                    disabled={locked}
                    onChange={() => q.type === 'mc' ? setValue(oi) : toggle(oi)}
                    className="mt-0.5 accent-academy-gold"
                  />
                  <span>{opt}</span>
                </label>
              );
            })}
          </div>
        )}

        {/* ── Graded feedback ── */}
        {result && (
          <div className="mt-3 border-l-2 border-academy-gold/40 pl-4 space-y-2">
            {result.feedback && (
              <p className="text-academy-muted text-sm leading-relaxed">
                <span className="text-academy-gold text-xs font-semibold uppercase tracking-widest mr-2">Proctor</span>
                {result.feedback}
              </p>
            )}
            {isOpen(q) && (
              <p className="text-academy-muted text-sm leading-relaxed">
                <span className="text-academy-gold text-xs font-semibold uppercase tracking-widest mr-2">Reference Answer</span>
                {held ? <span className="italic">{HELD_ANSWER_LINE}</span> : q.answer}
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest mb-1">
          Session Quiz
        </p>
        <h2 className="font-serif text-2xl text-academy-text">Session Examination</h2>
        {!isGraded && !isLegacySubmitted && (
          <p className="text-academy-muted text-sm mt-2 leading-relaxed">
            Answer every question, then submit. The Proctor grades your written answers against
            the course material; {passThresholdFor(courseId)}% or better passes and unlocks the next session.
          </p>
        )}
      </div>

      {/* Result banner */}
      {isGraded && score !== null && (
        <div className={`mb-8 rounded-xl px-6 py-5 border ${
          status === 'passed'
            ? 'border-green-500/40 bg-green-500/10'
            : 'border-red-500/40 bg-red-500/10'
        }`}>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className={`font-mono text-xs uppercase tracking-widest font-semibold mb-1 ${
                status === 'passed' ? 'text-green-400' : 'text-red-400'
              }`}>
                {status === 'passed' ? 'Passed' : 'Not Passed — Retake Required'}
              </p>
              <p className="text-academy-text text-sm leading-relaxed">
                Score: <span className="font-semibold">{score}%</span>
                {' '}({passThresholdFor(courseId)}% required to pass{status === 'passed' ? ' — the next session is unlocked' : ''})
              </p>
            </div>
            {status === 'failed' && (
              <button
                onClick={handleRetake}
                className="flex-shrink-0 border border-academy-border text-academy-text rounded-lg px-4 py-2 text-sm hover:border-academy-gold transition-colors"
              >
                Retake Quiz
              </button>
            )}
          </div>
          {held && (
            <p className="text-academy-muted text-sm leading-relaxed mt-3">
              The reference answers stay closed until you pass. Use the feedback below to see where to
              return to the lesson, or work the question through with the Proctor, then retake the quiz.
            </p>
          )}
          {adminNotes && (
            <p className="text-academy-text text-sm leading-relaxed mt-3 whitespace-pre-line border-t border-academy-border/40 pt-3">
              {adminNotes}
            </p>
          )}
        </div>
      )}

      {/* Legacy submitted-awaiting-review banner */}
      {isLegacySubmitted && (
        <div className="mb-8 rounded-xl px-6 py-5 border border-academy-gold/30 bg-academy-gold/5">
          <p className="font-mono text-xs uppercase tracking-widest font-semibold mb-1 text-academy-gold">
            Submitted — Awaiting Review
          </p>
          {adminNotes && (
            <p className="text-academy-text text-sm leading-relaxed mt-1 whitespace-pre-line">{adminNotes}</p>
          )}
        </div>
      )}

      {/* Questions */}
      <div className="space-y-8">
        {questions.map((q, i) => renderQuestion({
          key: `q-${i}`,
          label: `${i + 1}.`,
          q,
          answer: answers[i],
          setValue: value => setAnswer(i, value),
          toggle: option => toggleMsq(i, option),
          result: isGraded ? gradingByIndex.get(i) : undefined,
          graded: isGraded,
          held,
        }))}
      </div>

      {/* Spaced review: two questions from earlier sessions */}
      {reviewQs.length > 0 && (reviewOpen || reviewGrading) && (
        <div className="mt-12 border-t border-academy-gold/20 pt-8">
          <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest mb-1">
            From Earlier Sessions
          </p>
          <p className="text-academy-muted text-sm leading-relaxed mb-6">
            {reviewQs.length === 1 ? 'One question' : `${reviewQs.length} questions`} from sessions you have
            already passed, to answer from memory. {reviewQs.length === 1 ? 'It is' : 'They are'} graded with
            the rest but {reviewQs.length === 1 ? 'does' : 'do'} not count toward your score.
          </p>
          <div className="space-y-8">
            {reviewQs.map(r => renderQuestion({
              key: r.item.item_id,
              label: `Session ${r.item.session}.`,
              q: r.q,
              answer: reviewAnswers[r.item.item_id] ?? null,
              setValue: value => setReviewAnswer(r.item.item_id, value),
              toggle: option => {
                const cur = reviewAnswers[r.item.item_id];
                const picked = Array.isArray(cur) ? cur : [];
                setReviewAnswer(r.item.item_id, picked.includes(option) ? picked.filter(o => o !== option) : [...picked, option]);
              },
              result: reviewGrading?.[r.item.item_id],
              graded: !!reviewGrading,
              // These sessions are passed, so their answers are open.
              held: false,
            }))}
          </div>
        </div>
      )}

      {/* Submit */}
      {!isGraded && !isLegacySubmitted && (
        <div className="mt-10 border-t border-academy-gold/20 pt-6">
          <button
            onClick={handleSubmit}
            disabled={!allValid || submitting}
            className="bg-academy-gold text-navy font-semibold rounded-lg px-6 py-3 text-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? 'The Proctor is grading…' : 'Submit for Grading'}
          </button>
          {gradeError && (
            <p className="text-red-400 text-xs mt-3">{gradeError}</p>
          )}
          <p className="text-academy-muted text-xs mt-3 leading-relaxed">
            Written answers are graded by the Proctor against the course material.
            {holdsQuizAnswers(courseId)
              ? ' You will receive your score and feedback immediately. The correct answers open once you pass.'
              : ' You will receive your score, the correct answers, and feedback immediately.'}
          </p>
        </div>
      )}
    </div>
  );
}
