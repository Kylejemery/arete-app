'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { getEnrollment, getOrCreateSession, appendSeminarMessage } from '@/lib/db';
import { AGENT_MAP, SYSTEM_PROMPTS } from '@/lib/agents';
import { cleanThread, evaluationDue, pickTarget, practicumLine, proctorContext, SENDS_TO_ASSESSMENT } from '@/lib/proctor-prompt';
import { helpedForEvaluation, helpedLabel, ladderAfterAssessment, ladderEnabled, ladderTurn, markFor, type LadderMap, type LadderRow } from '@/lib/proctor-ladder';
import { loadLadder, saveLadderRows } from '@/lib/proctor-ladder-store';
import { AgentSelector } from '@/components/seminar/AgentSelector';
import { backendHeaders } from '@/lib/backend-auth';
import { proctorOpener, withOpener } from '@/lib/proctor-openers';
import { reviewObjectives } from '@/data/review-prompts';
import { dueObjective, dueQuestions, emptyReviewRow, markAsked, reviewAfterAssessment, reviewAfterQuiz, reviewBeingAnswered, reviewEnabled, reviewForEvaluation, reviewOpenerText, type ReviewMap, type ReviewQuestionRef } from '@/lib/spaced-review';
import { loadReview, saveReviewRows, type ReviewState } from '@/lib/spaced-review-store';
import {
  practiceBeingAnswered,
  practiceDue,
  practiceEnabled,
  practiceOpenerText,
  teachBackEnabled,
  teachBackMark,
  teachBackTurn,
} from '@/lib/proctor-methods';
import { sessionPointers, sessionPractice, sessionWorkedCases } from '@/lib/proctor-sources';
import WorkedCaseBlock from '@/components/WorkedCaseBlock';
import { workedCase } from '@/data/worked-cases';
import { ChatMessage, TypingIndicator } from '@/components/seminar/ChatMessage';
import PreSeminarBriefing from '@/components/PreSeminarBriefing';
import LessonParagraph from '@/components/LessonParagraph';
import ZenosHand from '@/components/playground/ZenosHand';
import { toRoman } from '@/lib/roman';
import { SEMINARS } from '@/data/seminars';
import { COURSE_CONTENT, type SessionContent as LandingContent } from '@/data/courseLanding';
import { GREK_101_SESSIONS, type LanguageSession } from '@/data/grek101';
import { LATN_101_SESSIONS } from '@/data/latn101';
import { GREK_201_SESSIONS } from '@/data/grek201';
import { LATN_201_SESSIONS } from '@/data/latn201';
import { PHIL_705_SESSIONS, PHIL_705_BLOCKS, phil705ToLesson, type Phil705Session } from '@/data/phil705';
import { PHIL_701_SESSIONS, phil701ToLesson, type Phil701Session } from '@/data/phil701';
import { PHIL_702_SESSIONS, phil702ToLesson, type Phil702Session } from '@/data/phil702';
import { PHIL702_READING } from '@/data/phil702_reading';
import { libraryHref } from '@/data/reading-links';
import type { DeepenedSource } from '@/data/deepened';
import { PHIL_703_SESSIONS, type Phil703Session } from '@/data/phil703';
import { PHIL703_READING } from '@/data/phil703_reading';
import { PHIL_704_SESSIONS, type Phil704Session } from '@/data/phil704';
import { PHIL704_READING } from '@/data/phil704_reading';
import { PHIL_706_SESSIONS, type Phil706Session } from '@/data/phil706';
import { PHIL706_READING } from '@/data/phil706_reading';
import { PHIL_707_SESSIONS, type Phil707Session } from '@/data/phil707';
import { PHIL707_READING } from '@/data/phil707_reading';
import { PHIL_801_SESSIONS, type Phil801Session } from '@/data/phil801';
import { PHIL801_READING } from '@/data/phil801_reading';
import { getSeminarObjectives } from '@/data/objectives';
import { objectivesView, standingOf, STANDING_LABEL } from '@/lib/objective-view';
import SessionObjectives from '@/components/SessionObjectives';
import StudentQuiz, { type QuizQuestion } from '@/components/StudentQuiz';
import SeminarTrackCourse from '@/components/seminar-track/SeminarTrackCourse';
import { ReadingControls, useReadingView } from '@/components/ReadingView';
import { Phil801PartFigures } from '@/components/phil801';
import { getProfile } from '@/lib/db';
import { COURSE_PAGE_FRAME, COURSE_PAGE_HEIGHT, MobilePaneTabs, paneClass, paneWidth, type MobilePane } from '@/components/MobilePanes';
import type { AgentId, Enrollment, SeminarSession, SeminarMessage, Tier } from '@/types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '';

// ── Course data ───────────────────────────────────────────────────────────────

interface SessionItem {
  id: number;
  title: string;
  locked: boolean;
  lockReason?: 'completion-gate' | 'fast-gate' | null;
  videoUrl?: string;
}

// The sidebar session list.
//
// Titles are derived from the course data files, so the sidebar can never
// disagree with the lesson the student actually opens. data/curriculum.ts
// takes the same approach for the advisor. Hand-copied titles drifted here
// once already: the PHIL 701 list described a different course from session 3
// onward, advertising a discipline-of-assent session at 5 that taught roles
// and appropriate action.
//
// `locked` is only the initial value. The real lock is the completion gate
// computed per render, which reads session_progress.
//
// PHIL 701 Session 1 is stated by hand because it has no entry in
// PHIL_701_SESSIONS: its content is the landing card in COURSE_CONTENT below,
// its readings live in seminars.ts, and it carries the one lecture video.
const sidebarFromData = (
  sessions: ReadonlyArray<{ id: number; title: string }>
): SessionItem[] => sessions.map(s => ({ id: s.id, title: s.title, locked: s.id !== 1 }));

const COURSE_SESSIONS: Record<string, SessionItem[]> = {
  'phil-701': [
    {
      id: 1,
      title: 'What is Philosophy For? — Hadot as Entry',
      locked: false,
      videoUrl: 'https://www.youtube.com/embed/yF-C2DBB5Jg',
    },
    ...sidebarFromData(PHIL_701_SESSIONS),
  ],
  'phil-702': sidebarFromData(PHIL_702_SESSIONS),
  'phil-703': sidebarFromData(PHIL_703_SESSIONS),
  'phil-704': sidebarFromData(PHIL_704_SESSIONS),
  'phil-706': sidebarFromData(PHIL_706_SESSIONS),
  'phil-707': sidebarFromData(PHIL_707_SESSIONS),
  'phil-801': sidebarFromData(PHIL_801_SESSIONS),
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function LockIcon() {
  return (
    <svg className="w-3.5 h-3.5 text-academy-muted/40 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
    </svg>
  );
}

// Shown in place of the session number once session_progress says 'passed'.
function PassedCheck({ score }: { score?: number | null }) {
  const label = typeof score === 'number' ? `Passed · ${score}%` : 'Passed';
  return (
    <svg className="w-3.5 h-3.5 text-green-400 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" role="img" aria-label={label}>
      <title>{label}</title>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
    </svg>
  );
}

// The "n of N complete" line at the top of a session list.
function CompletionCount({ done, total }: { done: number; total: number }) {
  if (total === 0) return null;
  return (
    <p className={`text-[11px] mb-3 ${done === total ? 'text-green-400' : 'text-academy-muted'}`}>
      {done} of {total} complete
    </p>
  );
}

function PreparedNotice({ sessionId, sessions }: { sessionId: number; sessions: SessionItem[] }) {
  const s = sessions.find(x => x.id === sessionId);
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="w-14 h-14 rounded-full border border-academy-border flex items-center justify-center mb-6">
        <svg className="w-6 h-6 text-academy-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.247m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.247" />
        </svg>
      </div>
      <h2 className="font-serif text-2xl text-academy-text mb-2">{s?.title}</h2>
      <p className="text-academy-muted text-sm">
        The seminar text for this session is being prepared and will appear here once published.
      </p>
    </div>
  );
}

// ── Completion-gate lock notice ────────────────────────────────────────────────

function CompletionGateLock({ sessionId, sessions }: { sessionId: number; sessions: SessionItem[] }) {
  const s = sessions.find(x => x.id === sessionId);
  const fastGate = s?.lockReason === 'fast-gate';
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center px-8">
      <div className="w-14 h-14 rounded-full border border-academy-border flex items-center justify-center mb-6">
        <svg className="w-5 h-5 text-academy-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
        </svg>
      </div>
      <h2 className="font-serif text-xl text-academy-text mb-3">{s?.title ?? `Session ${toRoman(sessionId)}`}</h2>
      <p className="text-academy-muted text-sm max-w-xs leading-relaxed">
        {fastGate
          ? 'The capstone convenes only when the fast has run. Schedule, execute, and review your fasting protocol in the Practicum — trained assent is proven in the field, not in dialogue.'
          : 'Pass the quiz for the previous session to unlock this one.'}
      </p>
      {fastGate && (
        <a href="/dashboard/practicum" className="text-academy-gold text-xs font-semibold mt-4">
          Open the Practicum &rarr;
        </a>
      )}
    </div>
  );
}

// ── Quiz helpers ──────────────────────────────────────────────────────────────

function hasQuizData(courseId: string, sessionId: number): boolean {
  if (courseId === 'phil-701') {
    const s = PHIL_701_SESSIONS.find(x => x.id === sessionId);
    return (s?.quiz?.length ?? 0) > 0;
  }
  if (courseId === 'phil-702') {
    const s = PHIL_702_SESSIONS.find(x => x.id === sessionId);
    return (s?.quiz?.length ?? 0) > 0;
  }
  if (courseId === 'phil-703') {
    const s = PHIL_703_SESSIONS.find(x => x.id === sessionId);
    return (s?.quiz?.length ?? 0) > 0;
  }
  if (courseId === 'phil-704') {
    const s = PHIL_704_SESSIONS.find(x => x.id === sessionId);
    return (s?.quiz?.length ?? 0) > 0;
  }
  if (courseId === 'phil-705') {
    const s = PHIL_705_SESSIONS.find(x => x.id === sessionId);
    return (s?.quiz?.length ?? 0) > 0;
  }
  if (courseId === 'phil-706') {
    const s = PHIL_706_SESSIONS.find(x => x.id === sessionId);
    return (s?.quiz?.length ?? 0) > 0;
  }
  if (courseId === 'phil-707') {
    const s = PHIL_707_SESSIONS.find(x => x.id === sessionId);
    return (s?.quiz?.length ?? 0) > 0;
  }
  if (courseId === 'phil-801') {
    const s = PHIL_801_SESSIONS.find(x => x.id === sessionId);
    return (s?.quiz?.length ?? 0) > 0;
  }
  return false;
}

function getQuizQuestions(courseId: string, sessionId: number): QuizQuestion[] {
  if (courseId === 'phil-701') {
    return PHIL_701_SESSIONS.find(s => s.id === sessionId)?.quiz ?? [];
  }
  if (courseId === 'phil-702') {
    return PHIL_702_SESSIONS.find(s => s.id === sessionId)?.quiz ?? [];
  }
  if (courseId === 'phil-703') {
    return PHIL_703_SESSIONS.find(s => s.id === sessionId)?.quiz ?? [];
  }
  if (courseId === 'phil-704') {
    return PHIL_704_SESSIONS.find(s => s.id === sessionId)?.quiz ?? [];
  }
  if (courseId === 'phil-706') {
    return PHIL_706_SESSIONS.find(s => s.id === sessionId)?.quiz ?? [];
  }
  if (courseId === 'phil-707') {
    return PHIL_707_SESSIONS.find(s => s.id === sessionId)?.quiz ?? [];
  }
  if (courseId === 'phil-801') {
    return PHIL_801_SESSIONS.find(s => s.id === sessionId)?.quiz ?? [];
  }
  return [];
}

// ── SessionContent ────────────────────────────────────────────────────────────

function SessionContent({ content, sessionId, sessions }: { content: LandingContent; sessionId: number; sessions: SessionItem[] }) {
  const session = sessions.find(s => s.id === sessionId);
  return (
    <article>
      <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest mb-2">Session {toRoman(sessionId)}</p>
      <h1 className="font-serif text-3xl text-academy-text mb-8 leading-tight">
        {session?.title ?? 'Introduction'}
      </h1>

      <blockquote className="border-l-4 border-academy-gold pl-6 py-1 mb-10">
        <p className="font-serif text-academy-text text-lg leading-relaxed italic whitespace-pre-line">
          {content.quote}
        </p>
        <footer className="mt-3 text-academy-muted text-sm not-italic">{content.quoteSource}</footer>
      </blockquote>

      <section className="mb-10">
        <h2 className="font-serif text-xl text-academy-text mb-5">Seminar Introduction</h2>
        <div className="space-y-4 text-academy-muted text-sm leading-relaxed">
          {content.intro.map((p, i) => <p key={i}>{p}</p>)}
        </div>
      </section>

      {content.readings.length > 0 && (
        <>
          <div className="border-t border-academy-gold/20 my-8" />

          <section className="mb-10">
            <h2 className="font-serif text-xl text-academy-text mb-4">Required Reading</h2>
            <ul className="space-y-3">
              {content.readings.map(r => (
                <li key={r} className="flex items-start gap-3 text-academy-muted text-sm">
                  <span className="text-academy-gold font-semibold leading-none mt-0.5">&rsaquo;</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <div className="border-t border-academy-gold/20 my-8" />

      <section>
        <h2 className="font-serif text-xl text-academy-text mb-4">Discussion Prompt</h2>
        <div className="bg-academy-card border border-academy-gold/20 rounded-xl p-6">
          <p className="font-serif text-academy-text leading-relaxed italic">{content.prompt}</p>
          <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest mt-5">
            Bring your response to the Socratic Proctor &rarr;
          </p>
        </div>
      </section>
      {content.practiceAssignment && (
        <PracticeAssignmentBlock pa={content.practiceAssignment} />
      )}
    </article>
  );
}

// ── Lecture Video Block ───────────────────────────────────────────────────────

// Renders only when a session actually has a lecture video — sessions
// without one show no placeholder (the lesson text is the lecture).
function LectureVideoBlock({ videoUrl }: { sessionId?: number; videoUrl?: string }) {
  if (!videoUrl) return null;
  return (
    <div
      className="w-full mb-8 rounded-xl overflow-hidden"
      style={{ aspectRatio: '16/9', border: '1px solid rgba(201,168,76,0.2)' }}
    >
      <iframe
        src={videoUrl}
        className="w-full h-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
}

// ── Resizable Drag Handle ─────────────────────────────────────────────────────

function DragHandle({ onDelta, onDragEnd }: { onDelta: (d: number) => void; onDragEnd: () => void }) {
  const startXRef = useRef(0);
  const [hovered, setHovered] = useState(false);
  const [active, setActive] = useState(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    startXRef.current = e.clientX;
    setActive(true);
    const onMove = (ev: MouseEvent) => {
      onDelta(ev.clientX - startXRef.current);
      startXRef.current = ev.clientX;
    };
    const onUp = () => {
      setActive(false);
      onDragEnd();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    setActive(true);
    const onMove = (ev: TouchEvent) => {
      onDelta(ev.touches[0].clientX - startXRef.current);
      startXRef.current = ev.touches[0].clientX;
    };
    const onEnd = () => {
      setActive(false);
      onDragEnd();
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
    window.addEventListener('touchmove', onMove);
    window.addEventListener('touchend', onEnd);
  };

  return (
    <div
      className="hidden lg:block flex-shrink-0 h-full"
      style={{
        width: 4,
        cursor: 'col-resize',
        background: (hovered || active) ? 'rgba(201,168,76,0.5)' : 'rgba(201,168,76,0.15)',
        transition: 'background 0.15s',
      }}
      onMouseDown={handleMouseDown}
      onTouchStart={handleTouchStart}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    />
  );
}

// ── Language Course Registry ──────────────────────────────────────────────────

// The language layout never renders the `vocabulary` field, so the registry
// is typed without it — letting GREK ({greek,...}) and LATN ({latin,...})
// session arrays share one shape.
type LessonSession = Omit<LanguageSession, 'vocabulary'>;

interface LanguageCourseMeta {
  code: string;
  shortTitle: string; // \n-separated for two-line display
  sessions: LessonSession[];
  badge: { label: string; color: string };
}

const LANGUAGE_COURSES: Record<string, LanguageCourseMeta> = {
  'grek-101': {
    code: 'GREK 101',
    shortTitle: 'Ancient Greek\nfor Philosophers',
    sessions: GREK_101_SESSIONS,
    badge: { label: 'GK', color: '#1a5c38' },
  },
  'latn-101': {
    code: 'LATN 101',
    shortTitle: 'Latin\nfor Philosophers',
    sessions: LATN_101_SESSIONS,
    badge: { label: 'LA', color: '#4a2060' },
  },
  'grek-201': {
    code: 'GREK 201',
    shortTitle: 'Reading the Stoics\nin Greek',
    sessions: GREK_201_SESSIONS,
    badge: { label: 'GK2', color: '#1a5c38' },
  },
  'latn-201': {
    code: 'LATN 201',
    shortTitle: 'Reading\nSeneca',
    sessions: LATN_201_SESSIONS,
    badge: { label: 'LA2', color: '#4a2060' },
  },
};

// ── Language Course Components ────────────────────────────────────────────────

const GREEK_RE = /[Ͱ-Ͽἀ-῿]/;
const DM_MONO = 'DM Mono, monospace';

function GoldStar() {
  return (
    <svg className="w-3.5 h-3.5 text-academy-gold flex-shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
      <path d="M10 1.5l2.6 5.27 5.82.846-4.21 4.105.994 5.796L10 14.85l-5.204 2.736.994-5.796L1.58 7.616l5.82-.846L10 1.5z" />
    </svg>
  );
}

function ParadigmTable({ paradigm, mono = false }: { paradigm: NonNullable<LanguageSession['parts'][number]['paradigms']>[number]; mono?: boolean }) {
  return (
    <div className="my-6">
      <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest mb-2">{paradigm.title}</p>
      <div className="overflow-x-auto rounded-lg border border-academy-border">
        <table className="w-full text-sm border-collapse min-w-[480px]">
          <thead>
            <tr style={{ background: '#0C1420' }}>
              {paradigm.headers.map((h, i) => (
                <th key={i} className="text-left text-white font-semibold px-3 py-2 border-b border-academy-border whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paradigm.rows.map((row, ri) => (
              <tr key={ri} style={{ background: ri % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'transparent' }}>
                {row.map((cell, ci) => (
                  <td
                    key={ci}
                    className="px-3 py-2 border-b border-academy-border/40 text-academy-text align-top"
                    style={(mono || GREEK_RE.test(cell)) ? { fontFamily: DM_MONO } : undefined}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ExerciseCard({ ex }: { ex: LanguageSession['exercises'][number] }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="bg-academy-card border border-academy-border rounded-xl p-5 mb-3">
      <div className="flex items-start gap-3">
        <span className="text-academy-gold text-xs font-mono font-semibold mt-0.5 flex-shrink-0">{ex.number}</span>
        <p className="text-academy-text text-sm leading-relaxed flex-1 whitespace-pre-line">{ex.prompt}</p>
      </div>
      {ex.answer && (
        <div className="mt-3 pl-8">
          <button
            onClick={() => setShown(s => !s)}
            className="text-academy-gold text-xs font-semibold uppercase tracking-widest hover:opacity-80 transition-opacity"
          >
            {shown ? '▲ Hide Answer' : '▼ Show Answer'}
          </button>
          {shown && (
            <p className="mt-2 text-academy-muted text-sm leading-relaxed border-l-2 border-academy-gold/40 pl-3 whitespace-pre-line">
              {ex.answer}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// When courseId/sessionId are provided, quiz results are recorded to
// session_progress (best score kept; >= 70% marks the session 'passed').
// Language tracks stay open-access — recording is for the advisor's
// standing, not for gating.
//
// Spaced review (lib/spaced-review.ts): where the page passes `review` (PHIL
// 705), the quiz also carries up to two questions from the quizzes of
// earlier sessions the student has passed, chosen and scheduled exactly as
// StudentQuiz does for the other PHIL courses. They are answered with the
// rest and marked right or wrong, but they are not part of the score, so
// they cannot change whether the session is passed. Each one's result sets
// when it comes back (the member's `spaced_review` rows). Where the schedule
// cannot be read there are none, and the quiz is as it was.
type DrillQuestion = LanguageSession['quiz'][number];
interface DrillReviewQuestion { item: ReviewQuestionRef; q: DrillQuestion }

function QuizSection({ quiz, courseId, sessionId, onRecorded, review }: {
  quiz: LanguageSession['quiz'];
  courseId?: string;
  sessionId?: number;
  // Fires when a result is written to session_progress, so a host page whose
  // sidebar gates on progress can refresh without a reload.
  onRecorded?: () => void;
  // Spaced review: set where this quiz carries earlier questions. `quizFor`
  // gives an earlier session's quiz. Keep it a stable reference.
  review?: { quizFor: (session: number) => LanguageSession['quiz'] };
}) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [best, setBest] = useState<{ score: number; status: string } | null>(null);
  const score = quiz.reduce((acc, q, i) => acc + (answers[i] === q.correct ? 1 : 0), 0);
  // Spaced review: the earlier questions carried, the answers to them (by
  // item), and the schedule they were picked from.
  const [reviewQs, setReviewQs] = useState<DrillReviewQuestion[]>([]);
  const [reviewAnswers, setReviewAnswers] = useState<Record<string, number>>({});
  const [reviewRows, setReviewRows] = useState<ReviewMap>({});
  const [reviewRound, setReviewRound] = useState(0);
  const quizFor = review?.quizFor;

  useEffect(() => {
    setReviewQs([]);
    setReviewAnswers({});
    if (!quizFor || !courseId || sessionId == null) return;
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
        .filter((r): r is DrillReviewQuestion => !!r.q);
      setReviewRows(state.reviews);
      setReviewQs(picked);
    })();
    return () => { cancelled = true; };
  }, [quizFor, courseId, sessionId, reviewRound]);

  // Each carried question's result sets when it comes back.
  const recordReview = async () => {
    if (!courseId || reviewQs.length === 0) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const now = Date.now();
    const rows = reviewQs.map(r =>
      reviewAfterQuiz(r.item, reviewRows[r.item.item_id], reviewAnswers[r.item.item_id] === r.q.correct ? 'correct' : 'incorrect', now));
    void saveReviewRows(supabase, user.id, courseId, rows);
  };

  useEffect(() => {
    if (!courseId || sessionId == null) return;
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const { data } = await supabase
        .from('session_progress')
        .select('score, status')
        .eq('user_id', user.id)
        .eq('course_id', courseId)
        .eq('session_id', sessionId)
        .maybeSingle();
      if (!cancelled && data && typeof data.score === 'number') {
        setBest({ score: data.score, status: data.status as string });
      }
    })();
    return () => { cancelled = true; };
  }, [courseId, sessionId]);

  const recordResult = async (correct: number) => {
    if (!courseId || sessionId == null) return;
    const pct = Math.round((correct / quiz.length) * 100);
    if (best && best.score >= pct) return; // keep the best attempt
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const status = pct >= 70 ? 'passed' : 'failed';
    const { error } = await supabase
      .from('session_progress')
      .upsert(
        {
          user_id: user.id,
          course_id: courseId,
          session_id: sessionId,
          status,
          score: pct,
          submitted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,course_id,session_id' }
      );
    if (!error) { setBest({ score: pct, status }); onRecorded?.(); }
  };

  return (
    <section className="mt-10">
      <h2 className="font-serif text-xl text-academy-text mb-1">Session Quiz</h2>
      <p className="text-academy-muted text-xs mb-5">
        {quiz.length} questions · select one answer each
        {best && (
          <span className={`ml-3 font-semibold ${best.status === 'passed' ? 'text-green-400' : 'text-academy-gold'}`}>
            Best recorded: {best.score}%{best.status === 'passed' ? ' · Passed' : ''}
          </span>
        )}
      </p>
      <div className="space-y-5">
        {quiz.map((q, qi) => (
          <div key={qi}>
            <p className="text-academy-text text-sm font-medium mb-2">
              <span className="text-academy-gold font-mono mr-2">{qi + 1}.</span>
              {q.question}
            </p>
            <div className="space-y-1.5 pl-6">
              {q.options.map((opt, oi) => {
                const chosen = answers[qi] === oi;
                const isCorrect = oi === q.correct;
                let cls = 'border-academy-border text-academy-muted';
                if (submitted && isCorrect) cls = 'border-green-500/60 bg-green-500/10 text-green-300';
                else if (submitted && chosen && !isCorrect) cls = 'border-red-500/50 bg-red-500/10 text-red-300';
                else if (chosen) cls = 'border-academy-gold/50 text-academy-text';
                return (
                  <label
                    key={oi}
                    className={`flex items-start gap-2.5 px-3 py-2 rounded-lg border text-sm cursor-pointer transition-colors ${cls}`}
                  >
                    <input
                      type="radio"
                      name={`q-${qi}`}
                      checked={chosen}
                      disabled={submitted}
                      onChange={() => setAnswers(a => ({ ...a, [qi]: oi }))}
                      className="mt-0.5 accent-academy-gold"
                    />
                    <span style={GREEK_RE.test(opt) ? { fontFamily: DM_MONO } : undefined}>{opt}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {reviewQs.length > 0 && (
        <div className="mt-8 border-t border-academy-border pt-6">
          <h3 className="font-serif text-lg text-academy-text mb-1">From earlier sessions</h3>
          <p className="text-academy-muted text-xs mb-5">
            Review: not counted in your score. A miss brings the question back sooner.
          </p>
          <div className="space-y-5">
            {reviewQs.map(({ item, q }, k) => (
              <div key={item.item_id}>
                <p className="text-academy-text text-sm font-medium mb-2">
                  <span className="text-academy-gold font-mono mr-2">R{k + 1}.</span>
                  <span className="text-academy-muted text-xs font-mono mr-2">Session {item.session}</span>
                  {q.question}
                </p>
                <div className="space-y-1.5 pl-6">
                  {q.options.map((opt, oi) => {
                    const chosen = reviewAnswers[item.item_id] === oi;
                    const isCorrect = oi === q.correct;
                    let cls = 'border-academy-border text-academy-muted';
                    if (submitted && isCorrect) cls = 'border-green-500/60 bg-green-500/10 text-green-300';
                    else if (submitted && chosen && !isCorrect) cls = 'border-red-500/50 bg-red-500/10 text-red-300';
                    else if (chosen) cls = 'border-academy-gold/50 text-academy-text';
                    return (
                      <label
                        key={oi}
                        className={`flex items-start gap-2.5 px-3 py-2 rounded-lg border text-sm cursor-pointer transition-colors ${cls}`}
                      >
                        <input
                          type="radio"
                          name={`review-${item.item_id}`}
                          checked={chosen}
                          disabled={submitted}
                          onChange={() => setReviewAnswers(a => ({ ...a, [item.item_id]: oi }))}
                          className="mt-0.5 accent-academy-gold"
                        />
                        <span style={GREEK_RE.test(opt) ? { fontFamily: DM_MONO } : undefined}>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="mt-6 flex items-center gap-4">
        {!submitted ? (
          <button
            onClick={() => { setSubmitted(true); recordResult(score); void recordReview(); }}
            disabled={Object.keys(answers).length < quiz.length || reviewQs.some(r => reviewAnswers[r.item.item_id] === undefined)}
            className="bg-academy-gold text-navy font-semibold rounded-lg px-5 py-2.5 text-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Submit Quiz
          </button>
        ) : (
          <>
            <p className="text-academy-text text-sm font-semibold">
              Score: <span className="text-academy-gold">{score} / {quiz.length}</span>
            </p>
            <button
              onClick={() => { setSubmitted(false); setAnswers({}); setReviewRound(n => n + 1); }}
              className="text-academy-muted text-xs underline hover:text-academy-text"
            >
              Retake
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function LanguageLessonContent({ session, mono = false, courseId, onQuizRecorded, afterPart, quizReview }: { session: LessonSession; mono?: boolean; courseId?: string; onQuizRecorded?: () => void; afterPart?: (heading: string) => React.ReactNode; quizReview?: { quizFor: (session: number) => LanguageSession['quiz'] } }) {
  return (
    <article>
      <div className="flex items-center gap-2 mb-2">
        <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest">
          Session {session.id}
        </p>
        {session.isMilestone && (
          <span className="flex items-center gap-1 text-academy-gold text-xs font-semibold uppercase tracking-widest">
            <GoldStar /> Milestone
          </span>
        )}
      </div>
      <h1 className="font-serif text-3xl text-academy-text mb-1 leading-tight">{session.title}</h1>
      {session.subtitle && <p className="text-academy-muted text-sm italic mb-8">{session.subtitle}</p>}

      {/* Learning objectives — teal callout box */}
      {session.objectives.length > 0 && (
        <div
          className="rounded-xl p-5 mb-10"
          style={{ background: 'rgba(45,156,142,0.08)', border: '1px solid rgba(45,156,142,0.3)' }}
        >
          <p className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: '#2D9C8E' }}>
            Learning Objectives
          </p>
          <ol className="space-y-2">
            {session.objectives.map((o, i) => (
              <li key={i} className="flex items-start gap-3 text-academy-text text-sm leading-relaxed">
                <span className="font-mono text-xs mt-0.5 flex-shrink-0" style={{ color: '#2D9C8E' }}>
                  {i + 1}.
                </span>
                <span>{o}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Lesson parts */}
      {session.parts.map((part, pi) => (
        <section key={pi} className="mb-10">
          <h2 className="font-serif text-xl text-academy-text mb-3">{part.heading}</h2>
          <LessonParagraph text={part.body} className="text-academy-muted text-sm leading-relaxed whitespace-pre-line" />
          {part.paradigms?.map((p, idx) => <ParadigmTable key={idx} paradigm={p} mono={mono} />)}
          {part.callout && (
            <div
              className="rounded-xl p-5 mt-5"
              style={{ background: 'rgba(201,168,76,0.07)', border: '1px solid rgba(201,168,76,0.25)' }}
            >
              {part.callout.label && (
                <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest mb-2">
                  {part.callout.label}
                </p>
              )}
              <p
                className="text-academy-text text-sm leading-relaxed italic"
                style={GREEK_RE.test(part.callout.text) ? { fontFamily: DM_MONO } : undefined}
              >
                {part.callout.text}
              </p>
            </div>
          )}
          {afterPart?.(part.heading)}
        </section>
      ))}

      {/* Exercises */}
      <section className="mb-4">
        <h2 className="font-serif text-xl text-academy-text mb-1">Exercises</h2>
        <p className="text-academy-muted text-xs mb-5 italic">
          Attempt each before revealing the answer.
        </p>
        {session.exercises.map(ex => <ExerciseCard key={ex.number} ex={ex} />)}
      </section>

      {/* Quiz */}
      {session.quiz.length > 0 && (
        <QuizSection quiz={session.quiz} courseId={courseId} sessionId={session.id} onRecorded={onQuizRecorded} review={quizReview} />
      )}
    </article>
  );
}

// ── Practice Assignment block ─────────────────────────────────────────────────

// When courseId/sessionId are provided, the block includes the practice log:
// one check-in per day per assignment, recorded to practice_log. Streaks are
// surfaced by the advisor ("count the days" — Discourses II.18).
function PracticeAssignmentBlock({ pa, courseId, sessionId }: {
  pa: { coreIdea: string; assignment: string; duration: string; greekTerms?: string };
  courseId?: string;
  sessionId?: number;
}) {
  const [loggedDays, setLoggedDays] = useState<number | null>(null);
  const [loggedToday, setLoggedToday] = useState(false);
  const [logging, setLogging] = useState(false);

  useEffect(() => {
    if (!courseId || sessionId == null) return;
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const { data } = await supabase
        .from('practice_log')
        .select('log_date')
        .eq('user_id', user.id)
        .eq('course_id', courseId)
        .eq('session_id', sessionId);
      if (cancelled) return;
      const dates = (data ?? []).map(r => r.log_date as string);
      setLoggedDays(dates.length);
      const today = new Date().toISOString().slice(0, 10);
      setLoggedToday(dates.includes(today));
    })();
    return () => { cancelled = true; };
  }, [courseId, sessionId]);

  const logToday = async () => {
    if (!courseId || sessionId == null || logging || loggedToday) return;
    setLogging(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase.from('practice_log').insert({
        user_id: user.id,
        course_id: courseId,
        session_id: sessionId,
        log_date: new Date().toISOString().slice(0, 10),
      });
      if (!error) {
        setLoggedToday(true);
        setLoggedDays(d => (d ?? 0) + 1);
      }
    } finally {
      setLogging(false);
    }
  };

  return (
    <div className="mt-8" style={{ borderLeft: '2px solid #C9A84C', paddingLeft: '1rem' }}>
      <p
        className="mb-2"
        style={{ fontFamily: 'DM Mono, monospace', fontSize: 11, color: '#C9A84C', textTransform: 'uppercase', letterSpacing: '0.1em' }}
      >
        Practice assignment
      </p>
      <p className="text-academy-muted text-sm italic leading-relaxed">{pa.coreIdea}</p>
      <p className="text-academy-text leading-relaxed mt-2" style={{ fontSize: 15, lineHeight: 1.7 }}>
        {pa.assignment}
      </p>
      <div className="flex items-center gap-1.5 mt-3">
        <svg className="w-3 h-3 text-academy-muted flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l2.5 2.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span
          className="text-academy-muted rounded-full px-2 py-0.5"
          style={{ fontFamily: 'DM Mono, monospace', fontSize: 12, background: 'rgba(255,255,255,0.05)' }}
        >
          Time: {pa.duration}
        </span>
      </div>
      {pa.greekTerms && (
        <p className="text-academy-muted mt-2" style={{ fontFamily: 'DM Mono, monospace', fontSize: 12 }}>
          Key terms: {pa.greekTerms}
        </p>
      )}
      {courseId && sessionId != null && loggedDays !== null && (
        <div className="mt-4 flex items-center gap-3">
          {loggedToday ? (
            <span className="text-green-400 text-xs font-semibold">✓ Practice logged today</span>
          ) : (
            <button
              onClick={logToday}
              disabled={logging}
              className="border border-academy-gold/50 text-academy-gold rounded-lg px-3.5 py-1.5 text-xs font-semibold hover:bg-academy-gold/10 disabled:opacity-40 transition-colors"
            >
              {logging ? 'Logging…' : 'Log today’s practice'}
            </button>
          )}
          <span className="text-academy-muted text-xs font-mono">
            {loggedDays} day{loggedDays === 1 ? '' : 's'} logged
          </span>
        </div>
      )}
    </div>
  );
}

// ── Qualifying Examination CTA (seminar sessions) ─────────────────────────────

function VivaCta({ courseId }: { courseId?: string }) {
  if (!courseId) return null;
  return (
    <section className="mt-10 border-t border-academy-gold/20 pt-6">
      <h2 className="font-serif text-xl text-academy-text mb-1">The Qualifying Examination</h2>
      <p className="text-academy-muted text-sm mb-4 leading-relaxed">
        This course closes with an assessed oral examination: six questions from the Examiner,
        one at a time, across the whole course. No evaluation until it ends — then a verdict
        and a written assessment, on your record. Recitation does not pass a viva.
      </p>
      <Link
        href={`/dashboard/viva/${courseId}`}
        className="inline-flex items-center gap-2 bg-academy-gold text-navy font-semibold rounded-lg px-5 py-2.5 text-sm hover:opacity-90 transition-opacity"
      >
        Sit the Examination &rarr;
      </Link>
    </section>
  );
}

// Quiz call-to-action shown at the end of a lesson. The questions and answers
// are deliberately NOT rendered in the lesson — the examination lives on the
// Quiz tab, where the Proctor grades submissions.
function QuizCta({ count, onQuizClick }: { count: number; onQuizClick?: () => void }) {
  if (!onQuizClick) return null;
  return (
    <section className="mt-10 border-t border-academy-gold/20 pt-6">
      <h2 className="font-serif text-xl text-academy-text mb-1">Session Examination</h2>
      <p className="text-academy-muted text-sm mb-4 leading-relaxed">
        {count} questions on this session. Your written answers are graded by the Proctor
        against the course material — you&rsquo;ll receive your score, the correct answers,
        and feedback immediately. Pass to unlock the next session.
      </p>
      <button
        onClick={onQuizClick}
        className="inline-flex items-center gap-2 bg-academy-gold text-navy font-semibold rounded-lg px-5 py-2.5 text-sm hover:opacity-90 transition-opacity"
      >
        Take the Quiz &rarr;
      </button>
    </section>
  );
}

// Interactive blocks belonging to a specific PHIL 701 session, keyed by
// session id. Zeno's hand is the gesture for the chain Session 3 teaches —
// impression, assent, grasp, knowledge — so it sits directly under that
// lesson. Moving it is a one-line change here.
//
// Session ids follow data/phil701.ts, the same source the sidebar reads.
const PHIL_701_INTERACTIVES: Record<number, () => React.ReactElement> = {
  3: () => <ZenosHand embedded />,
};

// PHIL 701 sessions 2–14: the language renderer covers briefing-free lesson
// content (parts + exercises). The quiz is not shown in the lesson — the CTA
// switches to the Quiz tab where the Proctor grades the submission. The
// qualifying conversation (session 14, `isViva`) offers the Examination; the
// seminars at 11 and 13 are milestones but do not, since the viva closes the
// course and sits after the final seminar.
function Phil701SessionContent({ session, courseId, onQuizClick }: { session: Phil701Session; courseId?: string; onQuizClick?: () => void }) {
  const interactive = PHIL_701_INTERACTIVES[session.id];
  return (
    <>
      <LanguageLessonContent session={phil701ToLesson(session)} />
      {session.sources && session.sources.length > 0 && <SessionSources sources={session.sources} />}
      <SessionWorkedCase courseId={courseId ?? 'phil-701'} sessionId={session.id} />
      {interactive?.()}
      {session.practiceAssignment && (
        <PracticeAssignmentBlock pa={session.practiceAssignment} courseId={courseId} sessionId={session.id} />
      )}
      {session.quiz.length > 0 && <QuizCta count={session.quiz.length} onQuizClick={onQuizClick} />}
      {session.isViva && <VivaCta courseId={courseId} />}
    </>
  );
}

// A worked case with fading help (data/worked-cases.ts), where the session has one.
function SessionWorkedCase({ courseId, sessionId }: { courseId: string; sessionId: number }) {
  const wc = workedCase(courseId, sessionId);
  return wc ? <WorkedCaseBlock wc={wc} courseId={courseId} sessionId={sessionId} /> : null;
}

// The corpus passages a rewritten session cites, each opening in the Library.
function SessionSources({ sources }: { sources: DeepenedSource[] }) {
  return (
    <div className="mt-8 border-t border-academy-border pt-5">
      <p className="font-mono text-academy-gold text-xs uppercase tracking-widest mb-3">Sources cited</p>
      <ol className="space-y-1.5 list-decimal list-inside">
        {sources.map(s => (
          <li key={s.chunk} className="text-sm text-academy-muted leading-relaxed">
            <a
              href={libraryHref({ author: s.author, work: s.work, chunk: s.chunk, quote: null })}
              target="_blank"
              rel="noopener noreferrer"
              title="Read this passage in the Library"
              className="text-academy-gold hover:underline"
            >
              {s.label} <span aria-hidden>&rarr;</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}

// PHIL 702, 703, and 704 (shared shape): same rendering contract as PHIL 701.
function Phil702SessionContent({ session, courseId, onQuizClick }: { session: Phil702Session; courseId?: string; onQuizClick?: () => void }) {
  return (
    <>
      <LanguageLessonContent
        session={phil702ToLesson(session)}
        afterPart={courseId === 'phil-801' ? heading => <Phil801PartFigures sessionId={session.id} partTitle={heading} /> : undefined}
      />
      {session.sources && session.sources.length > 0 && <SessionSources sources={session.sources} />}
      {courseId && <SessionWorkedCase courseId={courseId} sessionId={session.id} />}
      {session.practiceAssignment && (
        <PracticeAssignmentBlock pa={session.practiceAssignment} courseId={courseId} sessionId={session.id} />
      )}
      {session.quiz.length > 0 && <QuizCta count={session.quiz.length} onQuizClick={onQuizClick} />}
      {session.isSeminar && <VivaCta courseId={courseId} />}
    </>
  );
}

interface DrillMsg { role: 'user' | 'assistant'; content: string }

function DrillChatPanel({ courseId, width, paneClassName }: { courseId: string; width: number; paneClassName: string }) {
  const [messages, setMessages] = useState<DrillMsg[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [messages]);

  const send = async () => {
    if (!input.trim() || isLoading) return;
    const next: DrillMsg[] = [...messages, { role: 'user', content: input.trim() }];
    setMessages(next);
    setInput('');
    setIsLoading(true);
    try {
      let userId: string | undefined;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        userId = user?.id;
      } catch {}
      const res = await fetch(`${API_BASE}/api/academy/agent`, {
        method: 'POST',
        headers: await backendHeaders(),
        body: JSON.stringify({
          agent_type: 'language-drills',
          course_id: courseId,
          user_id: userId,
          messages: next.map(m => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      const text =
        (typeof data.content === 'string' ? data.content : data.content?.[0]?.text) ??
        data.response ??
        'The drill room is temporarily unavailable.';
      setMessages(prev => [...prev, { role: 'assistant', content: text }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'The drill room is temporarily unavailable. Please try again.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={`${paneClassName} flex-col flex-1 min-h-0 overflow-y-auto lg:flex-none lg:flex-shrink-0 lg:w-[var(--pane-w)]`}
      style={paneWidth(width)}
    >
      <div className="flex-shrink-0 px-5 py-4 border-b border-academy-border bg-academy-card">
        <div className="flex items-center gap-2.5 mb-0.5">
          <span className="text-academy-gold font-serif text-base leading-none">Δ</span>
          <h3 className="font-serif text-academy-text text-base">The Drill Agent</h3>
        </div>
        <p className="text-academy-muted text-xs italic">Rigorous, patient. Attempt the exercise first.</p>
      </div>

      <div className="flex-1 min-h-[8rem] overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && !isLoading && (
          <div className="flex flex-col items-center justify-center h-full min-h-[200px] text-center px-6">
            <p className="text-4xl mb-4">⚱️</p>
            <p className="text-academy-muted text-xs leading-relaxed italic max-w-[220px]">
              Bring a paradigm to drill, an exercise to check, or a grammar question. I correct — I do not give answers before you attempt.
            </p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-academy-gold/15 text-academy-text border border-academy-gold/25'
                  : 'bg-academy-card text-academy-muted border border-academy-border'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-academy-card border border-academy-border rounded-xl px-4 py-2.5 text-academy-muted text-sm italic">
              The Drill Agent is considering…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex-shrink-0 border-t border-academy-border p-4 flex gap-2.5">
        <textarea
          className="flex-1 bg-navy border border-academy-border rounded-lg px-4 py-3 text-academy-text placeholder-academy-muted focus:border-academy-gold focus:outline-none text-base lg:text-sm resize-none"
          rows={2}
          placeholder="Submit an attempt or ask a grammar question…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
        />
        <button
          onClick={send}
          disabled={isLoading || !input.trim()}
          className="self-end bg-academy-gold text-navy font-semibold rounded-lg px-4 py-2.5 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-sm"
        >
          Send
        </button>
      </div>
    </div>
  );
}

function LanguageCoursePage({ courseId }: { courseId: string }) {
  const router = useRouter();
  const meta = LANGUAGE_COURSES[courseId];
  // The parallel language track (the other unlocked language course).
  const parallelId = Object.keys(LANGUAGE_COURSES).find(id => id !== courseId);
  const parallel = parallelId ? LANGUAGE_COURSES[parallelId] : null;
  const [activeSessionId, setActiveSessionId] = useState(1);
  // Deep link: ?session=N, as the PHIL seminar page reads it (the app's
  // native lesson reader opens the quiz and the Proctor here).
  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get('session'));
    if (Number.isInteger(n) && meta.sessions.some(s => s.id === n)) setActiveSessionId(n);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [leftWidth, setLeftWidth] = useState(220);
  const [rightWidth, setRightWidth] = useState(380);
  const view = useReadingView();
  const [mobilePane, setMobilePane] = useState<MobilePane>('lesson');
  // Full page shows the lesson alone, at every width.
  const pane: MobilePane = view.fullPage ? 'lesson' : mobilePane;
  const [initializing, setInitializing] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  // Quiz results (session_progress), for the completion markers only: language
  // sessions are open-access and never gated on them.
  const [progress, setProgress] = useState<Record<number, { status: string; score: number | null }>>({});
  const widthsRef = useRef({ leftWidth, rightWidth });
  widthsRef.current = { leftWidth, rightWidth };

  const refreshProgress = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from('session_progress')
      .select('session_id, status, score')
      .eq('user_id', user.id)
      .eq('course_id', courseId);
    const map: Record<number, { status: string; score: number | null }> = {};
    for (const row of data ?? []) map[row.session_id as number] = { status: row.status as string, score: row.score === null ? null : Number(row.score) };
    setProgress(map);
  }, [courseId]);

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }
      const profile = await getProfile();
      setIsAdmin(profile?.is_admin === true);
      await refreshProgress();
      setInitializing(false);
    }
    init();
  }, [router, refreshProgress]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('academy-panel-widths');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.leftWidth) setLeftWidth(Math.min(320, Math.max(160, parsed.leftWidth)));
        if (parsed.rightWidth) setRightWidth(Math.min(560, Math.max(300, parsed.rightWidth)));
      }
    } catch {}
  }, []);

  // Language sessions are open-access: every session is reachable without a
  // passing quiz score gating progression. Admins bypass unconditionally as a
  // safety net — and since no prerequisite lock remains, this applies to every
  // current and future session (including Sessions 11–20).
  const sessionItems = meta.sessions.map(s => ({
    id: s.id,
    title: s.title,
    locked: isAdmin ? false : false,
    isMilestone: !!s.isMilestone,
    passed: progress[s.id]?.status === 'passed',
    score: progress[s.id]?.score ?? null,
  }));
  const passedCount = sessionItems.filter(s => s.passed).length;
  const activeSession = meta.sessions.find(s => s.id === activeSessionId) ?? meta.sessions[0];

  if (initializing) {
    return (
      <div className="min-h-screen bg-navy flex items-center justify-center">
        <p className="font-serif text-academy-muted italic text-sm">Preparing the lesson…</p>
      </div>
    );
  }

  return (
    <div className={`flex flex-col bg-navy ${COURSE_PAGE_HEIGHT} ${COURSE_PAGE_FRAME}`}>
      <header className="flex-shrink-0 h-14 flex items-center justify-between px-4 sm:px-6 border-b border-academy-border bg-academy-card">
        <div className="flex items-center gap-4">
          <Link href="/dashboard/courses" className="text-academy-muted hover:text-academy-gold text-sm transition-colors">
            ← Courses
          </Link>
          <span className="text-academy-border text-xs select-none">|</span>
          <span className="text-academy-gold font-serif text-sm hidden sm:inline">Arete Academy</span>
          {isAdmin && (
            <span className="text-[10px] font-bold tracking-widest uppercase text-academy-gold border border-academy-gold/50 rounded-full px-2 py-0.5 leading-none">
              Admin
            </span>
          )}
        </div>
        <Link href="/dashboard/papers" className="text-xs border border-academy-border text-academy-muted px-3 py-1.5 rounded hover:border-academy-gold hover:text-academy-text transition-all">
          ✎ Submit Paper
        </Link>
      </header>
      {!view.fullPage && <MobilePaneTabs active={pane} onChange={setMobilePane} agentLabel="Drill" />}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden overflow-clip">
        <div className={view.fullPage ? 'hidden' : 'contents'}>
        {/* LEFT: Session list */}
        <aside
          className={`${paneClass('sessions', pane, 'block')} flex-1 min-h-0 overflow-y-auto lg:flex-none lg:flex-shrink-0 lg:w-[var(--pane-w)] bg-academy-card`}
          style={paneWidth(leftWidth)}
        >
          <div className="p-5">
            <div className="hidden lg:block mb-5">
              <div className="flex items-center gap-2 mb-1">
                <span
                  className="text-[10px] font-bold tracking-wider text-white rounded px-1.5 py-0.5 leading-none"
                  style={{ background: meta.badge.color }}
                >
                  {meta.badge.label}
                </span>
                <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest">
                  {meta.code} · Language Track
                </p>
              </div>
              <h2 className="font-serif text-academy-text text-base leading-snug whitespace-pre-line">
                {meta.shortTitle}
              </h2>
            </div>
            <p className="lg:hidden text-academy-gold text-xs font-semibold uppercase tracking-widest mb-3 flex items-center gap-2">
              <span
                className="text-[10px] font-bold tracking-wider text-white rounded px-1.5 py-0.5 leading-none"
                style={{ background: meta.badge.color }}
              >
                {meta.badge.label}
              </span>
              {meta.code} — Sessions
            </p>
            <CompletionCount done={passedCount} total={sessionItems.length} />
            <nav className="space-y-0.5">
              {sessionItems.map(s => (
                <button
                  key={s.id}
                  onClick={() => { if (!s.locked) { setActiveSessionId(s.id); setMobilePane('lesson'); } }}
                  disabled={s.locked}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm flex items-start gap-2.5 transition-all ${
                    s.id === activeSessionId
                      ? 'bg-academy-gold/10 text-academy-gold border border-academy-gold/20'
                      : s.locked
                      ? 'text-academy-muted/40 cursor-not-allowed'
                      : 'text-academy-muted hover:text-academy-text hover:bg-navy/50'
                  }`}
                >
                  <span className="flex-shrink-0 w-5 mt-0.5 flex items-center">
                    {s.passed ? (
                      <PassedCheck score={s.score} />
                    ) : s.isMilestone ? (
                      <GoldStar />
                    ) : (
                      <span className={`text-xs font-mono leading-none ${s.id === activeSessionId ? 'text-academy-gold' : 'text-academy-muted'}`}>
                        {s.id}
                      </span>
                    )}
                  </span>
                  <span className="leading-snug">{s.title}</span>
                </button>
              ))}
            </nav>
            {parallel && parallelId && (
              <div className="mt-5 pt-4 border-t border-academy-border">
                <Link
                  href={`/dashboard/courses/${parallelId}`}
                  className="text-academy-muted text-xs hover:text-academy-text transition-colors"
                >
                  Parallel track: {parallel.code} &rarr;
                </Link>
              </div>
            )}
          </div>
        </aside>

        <DragHandle
          onDelta={(d) => setLeftWidth(w => Math.min(320, Math.max(160, w + d)))}
          onDragEnd={() => localStorage.setItem('academy-panel-widths', JSON.stringify(widthsRef.current))}
        />
        </div>

        {/* CENTER: Lesson */}
        <div className={`${paneClass('lesson', pane, 'block')} relative flex-1 min-h-0 overflow-y-auto`}>
          <ReadingControls view={view} />
          <div className="max-w-2xl mx-auto px-6 py-10" style={view.contentStyle}>
            <LanguageLessonContent session={activeSession} mono={courseId === 'latn-101'} courseId={courseId} onQuizRecorded={refreshProgress} />
          </div>
        </div>

        {/* Hidden, not unmounted, in full page so the drill keeps its thread. */}
        <div className={view.fullPage ? 'hidden' : 'contents'}>
        <DragHandle
          onDelta={(d) => setRightWidth(w => Math.min(560, Math.max(300, w - d)))}
          onDragEnd={() => localStorage.setItem('academy-panel-widths', JSON.stringify(widthsRef.current))}
        />

        {/* RIGHT: Drill agent */}
        <DrillChatPanel courseId={courseId} width={rightWidth} paneClassName={paneClass('agent', pane, 'flex')} />
        </div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function CoursePage() {
  const params = useParams();
  const courseId = params.courseId as string;
  // Seminar Track courses (sem-NNN) are defined in the database.
  if (courseId.startsWith('sem-')) {
    return <SeminarTrackCourse courseId={courseId} />;
  }
  if (courseId === 'phil-705') {
    return <Phil705CoursePage />;
  }
  if (LANGUAGE_COURSES[courseId]) {
    return <LanguageCoursePage courseId={courseId} />;
  }
  return <SeminarPage />;
}

function SeminarPage() {
  const params = useParams();
  const router = useRouter();
  const courseId = params.courseId as string;

  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [session, setSession] = useState<SeminarSession | null>(null);
  const [messages, setMessages] = useState<SeminarMessage[]>([]);
  const [agentId, setAgentId] = useState<AgentId>('socratic-proctor');
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [activeSessionId, setActiveSessionId] = useState(1);
  const [isAdmin, setIsAdmin] = useState(false);
  const [paperExpanded, setPaperExpanded] = useState(false);
  const view = useReadingView();
  const [mobilePane, setMobilePane] = useState<MobilePane>('lesson');
  // Full page shows the lesson alone, at every width.
  const pane: MobilePane = view.fullPage ? 'lesson' : mobilePane;
  const [briefingComplete, setBriefingComplete] = useState(false);
  // PHIL 707 capstone gate (the fast must have run and been reviewed) and
  // PHIL 706 practicum context for the Proctor.
  const [fastCompleted, setFastCompleted] = useState(false);
  const [practicumRecent, setPracticumRecent] = useState<string | null>(null);
  const [leftWidth, setLeftWidth] = useState(220);
  const [rightWidth, setRightWidth] = useState(380);
  const [sessionProgress, setSessionProgress] = useState<Record<number, string>>({});
  const [activeTab, setActiveTab] = useState<'lesson' | 'quiz'>('lesson');
  // ── Evaluator state (two-role architecture: the Proctor teaches, the
  // Evaluator judges; code gates completion) ──
  const [objectiveStatus, setObjectiveStatus] = useState<Record<string, { status: string; note?: string }>>({});
  // Whether the saved marks for this session have been read. The lesson and
  // quiz tabs show no marks until they have, so a student is never told
  // "nothing assessed" before that is known.
  const [objectiveMarks, setObjectiveMarks] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [stagnation, setStagnation] = useState<Record<string, number>>({});
  const [suggestedRemediate, setSuggestedRemediate] = useState(false);
  // An objective still open after an evaluation: the Proctor's next reply asks
  // about it directly instead of steering toward it unannounced. Cleared once
  // that reply is sent; the next evaluation picks again.
  const [directTarget, setDirectTarget] = useState<{ id: string; description: string; note?: string } | null>(null);
  const lastTargetRef = useRef<string | null>(null);
  // The stuck student ladder (lib/proctor-ladder.ts, PHIL 701): rising help
  // for a student who cannot answer, one row per objective. Saved to the
  // database and held here too, so a failed save costs nothing during the
  // visit. The ref is what the next turn and the next assessment read, since
  // an assessment starts in the same tick as the turn that changed a row.
  const [ladder, setLadder] = useState<LadderMap>({});
  const ladderRef = useRef<LadderMap>({});
  const applyLadder = (rows: LadderRow[]) => {
    const next = { ...ladderRef.current };
    for (const r of rows) next[r.objective_id] = r;
    ladderRef.current = next;
    setLadder(next);
  };
  // Spaced review (lib/spaced-review.ts, the courses in REVIEW_COURSES): which earlier sessions
  // are passed and the member's review schedule, read when the session opens.
  // Null where review does not run or could not be read; the session then
  // opens and is assessed as it did before.
  const reviewRef = useRef<ReviewState | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [lastEvalTurn, setLastEvalTurn] = useState(0);
  const [objectivesOpen, setObjectivesOpen] = useState(true);
  // On a phone the open objectives push the conversation off screen; start
  // them folded there.
  useEffect(() => {
    if (window.matchMedia('(max-width: 1023px)').matches) setObjectivesOpen(false);
  }, []);
  // Set when a Proctor reply sends the student to "Assess my understanding";
  // the button glows until it is pressed.
  const [assessNudge, setAssessNudge] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pendingOpenerRef = useRef<SeminarMessage | null>(null);

  // Deep link: /dashboard/courses/<id>?session=N (used by the dashboard
  // advisor). Read from window.location to avoid a useSearchParams Suspense
  // boundary; runs once on mount.
  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get('session'));
    if (Number.isInteger(n) && n >= 1 && n <= (COURSE_SESSIONS[courseId]?.length ?? 0)) {
      setActiveSessionId(n);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Keep a ref to latest widths so onDragEnd closures always save the current value
  const widthsRef = useRef({ leftWidth, rightWidth });
  widthsRef.current = { leftWidth, rightWidth };

  // Completion-gate locking: session N unlocks when session N-1 is 'passed'.
  // Sessions without quiz data are treated as auto-passed for gating purposes
  // so that content-less sessions never become permanent blockers.
  // Admins and session 1 bypass unconditionally.
  const baseSessions = COURSE_SESSIONS[courseId] ?? COURSE_SESSIONS['phil-701'];
  const sessions: SessionItem[] = baseSessions.map(s => {
    if (isAdmin || s.id === 1) return { ...s, locked: false, lockReason: null };
    const prevHasQuiz = hasQuizData(courseId, s.id - 1);
    const prevEffectiveStatus = prevHasQuiz
      ? (sessionProgress[s.id - 1] ?? 'not_started')
      : 'passed';
    const locked = prevEffectiveStatus !== 'passed';
    // PHIL 707 capstone additionally requires the completed, logged fast —
    // the first session in the Academy gated on lived time.
    if (courseId === 'phil-707' && s.id === 9 && !locked && !fastCompleted) {
      return { ...s, locked: true, lockReason: 'fast-gate' as const };
    }
    return { ...s, locked, lockReason: locked ? ('completion-gate' as const) : null };
  });
  const courseContent = COURSE_CONTENT[courseId] ?? COURSE_CONTENT['phil-701'];
  const sessionContent = courseContent.sessions[activeSessionId];
  // PHIL 701 sessions 2–11 carry full transcribed content (briefing + parts +
  // exercises + quiz); session 1 stays the landing-card content above.
  const phil701Session = courseId === 'phil-701'
    ? PHIL_701_SESSIONS.find(s => s.id === activeSessionId)
    : undefined;
  // PHIL 702 carries full transcribed content (briefing + parts + quiz +
  // practice assignment) for all 11 sessions — same contract as PHIL 701.
  const phil702Session = courseId === 'phil-702'
    ? PHIL_702_SESSIONS.find(s => s.id === activeSessionId)
    : undefined;
  // PHIL 703 shares the Phil702Session shape and rendering contract.
  const phil703Session: Phil703Session | undefined = courseId === 'phil-703'
    ? PHIL_703_SESSIONS.find(s => s.id === activeSessionId)
    : undefined;
  // PHIL 704 shares the same shape and contract.
  const phil704Session: Phil704Session | undefined = courseId === 'phil-704'
    ? PHIL_704_SESSIONS.find(s => s.id === activeSessionId)
    : undefined;
  // PHIL 706 and 707 (Year 2) share the same shape and contract.
  const phil706Session: Phil706Session | undefined = courseId === 'phil-706'
    ? PHIL_706_SESSIONS.find(s => s.id === activeSessionId)
    : undefined;
  const phil707Session: Phil707Session | undefined = courseId === 'phil-707'
    ? PHIL_707_SESSIONS.find(s => s.id === activeSessionId)
    : undefined;
  // PHIL 801 (doctoral research seminar) extends the shape with the briefing
  // fields the renderer shows (watchFor, yourTask); same rendering contract.
  const phil801Session: Phil801Session | undefined = courseId === 'phil-801'
    ? PHIL_801_SESSIONS.find(s => s.id === activeSessionId)
    : undefined;
  const agent = AGENT_MAP[agentId];
  const tier = (enrollment?.tier ?? 'auditor') as Tier;
  const briefingData = SEMINARS[courseId]?.[activeSessionId - 1] ?? null;
  const briefingCompleteKey = `briefing-complete-${courseId}-${activeSessionId}`;

  // The rubric for this seminar: session objectives, or the capstone rubric
  // on final (seminar) sessions.
  const activePhilSession = phil701Session ?? phil702Session ?? phil703Session ?? phil704Session ?? phil706Session ?? phil707Session ?? phil801Session;
  const isSeminarSession = !!activePhilSession?.isSeminar;
  const { objectives: rubric, capstone } = useMemo(
    () => getSeminarObjectives(courseId, activeSessionId, isSeminarSession),
    [courseId, activeSessionId, isSeminarSession]
  );
  // The stuck student ladder runs with the Socratic Proctor in PHIL 701's
  // ordinary sessions (not its capstone seminars).
  const ladderOn = agentId === 'socratic-proctor' && rubric.length > 0 && ladderEnabled(courseId, capstone);
  // Spaced review: the objectives of earlier sessions that can come back.
  const reviewItems = useMemo(
    () => (reviewEnabled(courseId, capstone) ? reviewObjectives(courseId, activeSessionId) : []),
    [courseId, activeSessionId, capstone]
  );
  // The review question a new dialogue opens on, or null when none is due.
  const openingReview = (state: ReviewState | null) => {
    if (!state) return null;
    const o = dueObjective({ objectives: reviewItems, passed: state.passed, reviews: state.reviews, now: Date.now() });
    return o ? { objective: o.id, text: reviewOpenerText(o) } : null;
  };
  // Teach it back: a partly shown objective is taught back to a sceptical
  // newcomer before the Proctor questions on it again.
  const teachBackOn = agentId === 'socratic-proctor' && rubric.length > 0 && teachBackEnabled(courseId, capstone);
  // Practice follow up: the question about the last session's practice, when
  // one is due. It reads the passed sessions spaced review loads.
  const openingPractice = (state: ReviewState | null) => {
    if (!state || !practiceEnabled(courseId, capstone)) return null;
    const p = practiceDue({
      session: activeSessionId,
      passed: state.passed,
      previous: sessionPractice(courseId, activeSessionId - 1),
      now: Date.now(),
    });
    return p ? { session: p.session, text: practiceOpenerText(p) } : null;
  };
  // The quiz carries two earlier questions where review runs.
  const quizReview = useMemo(
    () => (reviewEnabled(courseId, capstone) ? { quizFor: (n: number) => getQuizQuestions(courseId, n) } : undefined),
    [courseId, capstone]
  );
  const demonstratedCount = rubric.filter(o => objectiveStatus[o.id]?.status === 'demonstrated').length;
  const allObjectivesDemonstrated = rubric.length > 0 && demonstratedCount === rubric.length;

  // Load persisted objective statuses when the rubric changes; reset the
  // per-session evaluation bookkeeping.
  useEffect(() => {
    setSuggestedRemediate(false);
    setLastEvalTurn(0);
    setStagnation({});
    ladderRef.current = {};
    setLadder({});
    if (rubric.length === 0) { setObjectiveStatus({}); setObjectiveMarks('ready'); return; }
    setObjectiveMarks('loading');
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const { data, error } = await supabase
        .from('objective_status')
        .select('objective_id, status, assessment_note')
        .eq('user_id', user.id)
        .in('objective_id', rubric.map(o => o.id));
      if (cancelled) return;
      const map: Record<string, { status: string; note?: string }> = {};
      for (const r of data ?? []) map[r.objective_id as string] = { status: r.status as string, note: (r.assessment_note as string) ?? undefined };
      setObjectiveStatus(map);
      setObjectiveMarks(error ? 'failed' : 'ready');
      if (ladderEnabled(courseId, capstone)) {
        const saved = await loadLadder(supabase, user.id, rubric.map(o => o.id));
        if (cancelled) return;
        // Rows changed in this visit before the read came back stay as they are.
        ladderRef.current = { ...(saved ?? {}), ...ladderRef.current };
        setLadder(ladderRef.current);
      }
    })();
    return () => { cancelled = true; };
  }, [rubric, courseId, capstone]);

  // Year 2 practicum data: the PHIL 707 fast-gate check, and recent PHIL 706
  // practicum entries for the Proctor's context.
  useEffect(() => {
    if (courseId !== 'phil-706' && courseId !== 'phil-707') return;
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      if (courseId === 'phil-707') {
        const { data } = await supabase
          .from('practicum_logs')
          .select('id')
          .eq('user_id', user.id)
          .eq('course_id', 'phil-707')
          .contains('episode', { type: 'fast_review' })
          .limit(1);
        if (!cancelled) setFastCompleted((data?.length ?? 0) > 0);
      } else {
        const { data } = await supabase
          .from('practicum_logs')
          .select('episode, created_at')
          .eq('user_id', user.id)
          .eq('course_id', 'phil-706')
          .order('created_at', { ascending: false })
          .limit(8);
        if (cancelled || !data || data.length === 0) return;
        const lines = data.map(r => practicumLine(r.episode as Record<string, unknown>, r.created_at as string));
        setPracticumRecent(lines.join('\n'));
      }
    })();
    return () => { cancelled = true; };
  }, [courseId]);

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }
      const enroll = await getEnrollment();
      setEnrollment(enroll);
      const profile = await getProfile();
      setIsAdmin(profile?.is_admin === true);
      // Fetch quiz completion progress for this course
      const { data: progressRows } = await supabase
        .from('session_progress')
        .select('session_id, status')
        .eq('user_id', user.id)
        .eq('course_id', courseId);
      const progress: Record<number, string> = {};
      for (const row of progressRows ?? []) {
        progress[row.session_id as number] = row.status as string;
      }
      setSessionProgress(progress);
      const sess = await getOrCreateSession(courseId, agentId, activeSessionId);
      // Spaced review is read before the thread is shown, because a session
      // with no thread yet may open on a review question.
      reviewRef.current = reviewEnabled(courseId, capstone)
        ? await loadReview(supabase, user.id, courseId, activeSessionId)
        : null;
      if (sess) { setSession(sess); showThread(cleanThread(sess.messages), agentId, openingReview(reviewRef.current), openingPractice(reviewRef.current)); }
      setInitializing(false);
    }
    init();
  }, [courseId, agentId, activeSessionId, router]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages]);

  useEffect(() => {
    const stored = localStorage.getItem(briefingCompleteKey);
    setBriefingComplete(stored === 'true');
  }, [briefingCompleteKey]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('academy-panel-widths');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.leftWidth) setLeftWidth(Math.min(320, Math.max(160, parsed.leftWidth)));
        if (parsed.rightWidth) setRightWidth(Math.min(560, Math.max(300, parsed.rightWidth)));
      }
    } catch {}
  }, []);

  // A session with no thread yet opens on the Proctor's question (PHIL 701).
  // The opener is saved only with the student's first reply, so leaving the
  // page without answering writes nothing.
  // When a spaced review is due, the opener is the review question; when
  // only a practice follow up is due, it is the question about the practice.
  const showThread = (
    thread: SeminarMessage[],
    forAgent: AgentId,
    review: { objective: string; text: string } | null = null,
    practice: { session: number; text: string } | null = null,
  ) => {
    const { messages: shown, unsaved } = withOpener(thread, courseId, activeSessionId, forAgent, Date.now(), review, practice);
    pendingOpenerRef.current = unsaved;
    setMessages(shown);
  };

  const handleAgentChange = async (newAgentId: AgentId) => {
    setAgentId(newAgentId);
    setMessages([]);
    setSession(null);
    setInitializing(true);
    const sess = await getOrCreateSession(courseId, newAgentId, activeSessionId);
    if (sess) { setSession(sess); showThread(cleanThread(sess.messages), newAgentId, openingReview(reviewRef.current), openingPractice(reviewRef.current)); }
    setInitializing(false);
  };

  // Re-fetches session_progress after a quiz is submitted so the sidebar
  // and locking logic immediately reflect the new 'completed' status.
  const refreshProgress = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: progressRows } = await supabase
      .from('session_progress')
      .select('session_id, status')
      .eq('user_id', user.id)
      .eq('course_id', courseId);
    const progress: Record<number, string> = {};
    for (const row of progressRows ?? []) {
      progress[row.session_id as number] = row.status as string;
    }
    setSessionProgress(progress);
  };

  // Reset to Lesson tab whenever the student navigates to a different session.
  useEffect(() => { setActiveTab('lesson'); }, [activeSessionId]);

  // Run the Evaluator over the dialogue: separate call, structured JSON,
  // validated server-side. Persists objective_status + the raw evaluation,
  // then feeds suggested_focus back into the Proctor's next prompt.
  const runEvaluation = async (msgs: SeminarMessage[]) => {
    if (rubric.length === 0 || evaluating) return;
    setEvaluating(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const priorStatus = rubric.map(o => ({
        objective_id: o.id,
        status: (objectiveStatus[o.id]?.status ?? 'not_demonstrated') as 'not_demonstrated' | 'partial' | 'demonstrated',
        stagnation: stagnation[o.id] ?? 0,
      }));
      // Objectives the Proctor gave heavy help with count only on a new case
      // answered alone; the Evaluator is told which they are.
      const sentMsgs = msgs.slice(-40);
      const helped = ladderOn ? helpedForEvaluation(rubric, ladderRef.current, sentMsgs) : [];
      // A dialogue that opened on a review question has that answer judged
      // too, once; the verdict sets the item's next date and nothing else.
      const review = reviewRef.current ? reviewForEvaluation(sentMsgs, reviewRef.current.reviews, reviewItems) : null;
      const res = await fetch('/api/academy/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId,
          sessionId: activeSessionId,
          userId: user.id,
          capstone,
          turnCount: msgs.length,
          objectives: rubric.map(o => ({ id: o.id, description: o.description })),
          transcript: sentMsgs.map(m => ({ role: m.role, content: m.content })),
          priorStatus,
          ...(helped.length > 0 ? { helped } : {}),
          ...(review ? { review } : {}),
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data.objectives)) return;

      // Persist statuses + the raw evaluation (audit trail)
      const rows = data.objectives.map((o: { objective_id: string; status: string; evidence: unknown; assessment_note: string; misconceptions: unknown }) => ({
        user_id: user.id,
        objective_id: o.objective_id,
        status: o.status,
        evidence: o.evidence,
        assessment_note: o.assessment_note,
        misconceptions: o.misconceptions,
        updated_at: new Date().toISOString(),
      }));
      await supabase.from('objective_status').upsert(rows, { onConflict: 'user_id,objective_id' });
      await supabase.from('evaluations').insert({
        user_id: user.id,
        course_id: courseId,
        session_id: activeSessionId,
        raw_response: data,
        turn_count: msgs.length,
      });

      const verdict = data.review as { objective_id?: string; status?: string } | null | undefined;
      const reviewedItem = verdict ? reviewItems.find(o => o.id === verdict.objective_id) : undefined;
      if (reviewedItem && reviewRef.current && typeof verdict?.status === 'string') {
        const row = reviewAfterAssessment(reviewedItem, reviewRef.current.reviews[reviewedItem.id], verdict.status, Date.now());
        reviewRef.current = { ...reviewRef.current, reviews: { ...reviewRef.current.reviews, [row.item_id]: row } };
        void saveReviewRows(supabase, user.id, courseId, [row]);
      }

      const map: Record<string, { status: string; note?: string }> = {};
      const stag: Record<string, number> = {};
      for (const o of data.objectives as { objective_id: string; status: string; assessment_note?: string }[]) {
        map[o.objective_id] = { status: o.status, note: o.assessment_note };
        stag[o.objective_id] = o.status === 'not_demonstrated' ? (stagnation[o.objective_id] ?? 0) + 1 : 0;
      }
      setObjectiveStatus(map);
      setObjectiveMarks('ready');
      setStagnation(stag);
      // With the ladder on, an objective that stays open raises the help a
      // rung at a time; that takes the place of the change of approach.
      if (ladderOn) {
        const changed = ladderAfterAssessment({
          rubric, prior: objectiveStatus, result: map, ladder: ladderRef.current, messages: msgs, now: Date.now(),
        });
        if (changed.length > 0) {
          applyLadder(changed);
          void saveLadderRows(supabase, user.id, courseId, activeSessionId, changed);
        }
      }
      setSuggestedRemediate(!ladderOn && data.session_recommendation === 'remediate');
      setLastEvalTurn(msgs.filter(m => m.role === 'user').length);

      // The objective the Proctor asks about directly next (lib/proctor-prompt.ts).
      setDirectTarget(pickTarget(rubric, map, lastTargetRef.current));
    } catch {
      // Evaluation is advisory; a failed run never blocks the dialogue.
    } finally {
      setEvaluating(false);
    }
  };

  // Trigger cadence: every 5 student turns, on "am I done"-style requests,
  // or manually from the objectives panel.
  const maybeEvaluate = (msgs: SeminarMessage[], lastStudentText: string) => {
    if (agentId !== 'socratic-proctor' || rubric.length === 0) return;
    const studentTurns = msgs.filter(m => m.role === 'user').length;
    if (evaluationDue(studentTurns, lastEvalTurn, lastStudentText)) runEvaluation(msgs);
  };

  // `override` sends a set message in place of the box's text: the "I'm
  // stuck" button, which leaves whatever the student has typed where it is.
  const handleSend = async (override?: string, stuckButton = false) => {
    const text = (override ?? input).trim();
    if (!text || isLoading || !session) return;
    // Mark briefing complete on first message sent in this session
    if (!briefingComplete && messages.filter(m => m.role === 'user').length === 0) {
      localStorage.setItem(briefingCompleteKey, 'true');
      setBriefingComplete(true);
    }
    const userMsg: SeminarMessage = { role: 'user', content: text, timestamp: Date.now() };
    const newMessages = [...messages, userMsg];
    const target = agentId === 'socratic-proctor' && directTarget && objectiveStatus[directTarget.id]?.status !== 'demonstrated'
      ? directTarget : null;
    // The stuck student ladder: a sign that the student is stuck raises the
    // help one rung for this reply; a new case owed after heavy help is posed.
    // Spaced review: the first reply in a dialogue that opened on a review
    // question answers that question. It is not an answer about this session,
    // so the ladder does not read it and the direct question waits.
    const answered = agentId === 'socratic-proctor' ? reviewBeingAnswered(messages) : null;
    const reviewed = answered ? reviewItems.find(o => o.id === answered.objective) ?? null : null;
    // When a practice follow up is due too, the reply to the review answer
    // asks about the practice in place of the session's opener.
    const practiceNext = reviewed ? openingPractice(reviewRef.current) : null;
    // Practice follow up: this message reports on the last session's
    // practice. Like a review answer, the ladder does not read it.
    const reported = agentId === 'socratic-proctor' ? practiceBeingAnswered(messages) : null;
    const practiceReport = reported ? sessionPractice(courseId, reported.session) : null;
    const answering = !!(reviewed || practiceReport);
    const turn = ladderOn && !answering
      ? ladderTurn({
          rubric,
          status: objectiveStatus,
          ladder: ladderRef.current,
          studentMessages: newMessages.filter(m => m.role === 'user').map(m => m.content),
          button: stuckButton,
          targetId: target?.id ?? null,
          lastTargetId: lastTargetRef.current,
          now: userMsg.timestamp,
        })
      : null;
    const directive = turn?.directive ?? null;
    // Teach it back, when the ladder has nothing for this reply.
    const teach = teachBackOn && !answering && !directive
      ? teachBackTurn({ rubric, status: objectiveStatus, thread: messages, targetId: target?.id ?? null })
      : null;
    // The direct question is asked in this reply, as itself or as the start of a teach back.
    const askingTarget = !!target && !directive && !answering && (!teach || (teach.stage === 'start' && teach.objective.id === target.id));
    setMessages(newMessages);
    if (override === undefined) setInput('');
    setSendError(null);
    setIsLoading(true);
    try {
      let systemPrompt = SYSTEM_PROMPTS[agentId]
        .replace('{course_id}', courseId)
        .replace('{assigned_text}', courseContent.assignedText)
        .replace('{tier}', enrollment?.tier ?? 'auditor');

      // Session-aware Proctor: current session, its discussion prompt, and
      // the open objectives (fed back from the Evaluator, invisibly).
      if (agentId === 'socratic-proctor') {
        const sessionMeta = sessions.find(s => s.id === activeSessionId);
        const discussionPrompt =
          sessionContent?.prompt ??
          phil701Session?.preSeminarBriefing.problem ??
          (phil702Session ?? phil703Session ?? phil704Session ?? phil706Session ?? phil707Session ?? phil801Session)?.briefing;
        const ctx = proctorContext({
          courseId,
          sessionId: activeSessionId,
          sessionTitle: sessionMeta?.title,
          discussionPrompt: discussionPrompt ?? null,
          rubric,
          objectiveStatus,
          target,
          suggestedRemediate: ladderOn ? false : suggestedRemediate,
          capstone,
          practicumRecent,
          ladder: directive ? { directive, pointers: sessionPointers(courseId, activeSessionId) } : null,
          review: reviewed
            ? { description: reviewed.description, todaysOpener: practiceNext?.text ?? proctorOpener(courseId, activeSessionId) }
            : null,
          practice: practiceReport
            ? { assignment: practiceReport, todaysOpener: proctorOpener(courseId, activeSessionId) }
            : null,
          teachBack: teach,
          workedCases: sessionWorkedCases(courseId, activeSessionId),
        });
        systemPrompt += `\n\n${ctx.join('\n\n')}`;
      }
      // userId + sessionNumber ride along so retrieval logging can be joined
      // to Evaluator outcomes (learning system Phase A).
      let userId: string | undefined;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        userId = user?.id;
      } catch {}
      const res = await fetch(`${API_BASE}/api/academy/seminar`, {
        method: 'POST',
        headers: await backendHeaders(),
        body: JSON.stringify({ courseId, agentId, sessionId: session.id, systemPrompt,
          userId, sessionNumber: activeSessionId,
          messages: newMessages.map(m => ({ role: m.role, content: m.content })) }),
      });
      const data = await res.json().catch(() => ({}));
      const responseText: string | undefined = res.ok ? (data.content?.[0]?.text ?? data.response) : undefined;
      if (!responseText) throw new Error(`seminar ${res.status}`);
      // A reply that asked about one objective carries a mark in the thread,
      // so an assessment can tell what was asked and what help was given.
      const mark = directive
        ? markFor(directive)
        : ladderOn && target && askingTarget ? { objective: target.id, target: true as const } : null;
      const assistantMsg: SeminarMessage = {
        role: 'assistant', content: responseText, timestamp: Date.now(),
        ...(mark ? { ladder: mark } : {}),
        ...(teach ? { teachBack: teachBackMark(teach) } : {}),
        ...(practiceNext ? { practice: { session: practiceNext.session } } : {}),
      };
      setMessages(prev => [...prev, assistantMsg]);
      if (agentId === 'socratic-proctor' && SENDS_TO_ASSESSMENT.test(responseText)) {
        setAssessNudge(true);
        setObjectivesOpen(true);
      }
      // The thread is written only once the exchange succeeded (the server no
      // longer writes it), so a failed send leaves no half-turn behind.
      const opener = pendingOpenerRef.current;
      if (opener) {
        await appendSeminarMessage(session.id, opener).catch(console.error);
        pendingOpenerRef.current = null;
      }
      await appendSeminarMessage(session.id, userMsg).catch(console.error);
      await appendSeminarMessage(session.id, assistantMsg).catch(console.error);
      if (turn?.row) {
        applyLadder([turn.row]);
        if (userId) void saveLadderRows(supabase, userId, courseId, activeSessionId, [turn.row]);
      }
      // The review question has now been put and answered; the next
      // assessment judges the answer.
      if (reviewed && reviewRef.current) {
        const row = markAsked(
          reviewRef.current.reviews[reviewed.id] ?? emptyReviewRow(reviewed.id, 'objective', reviewed.session),
          userMsg.timestamp,
        );
        reviewRef.current = { ...reviewRef.current, reviews: { ...reviewRef.current.reviews, [row.item_id]: row } };
        if (userId) void saveReviewRows(supabase, userId, courseId, [row]);
      }
      // A reply the ladder, a review, a practice report or a teach back under
      // way took did not ask the direct question; it stays due.
      if (target && askingTarget) { lastTargetRef.current = target.id; setDirectTarget(null); }
      // Evaluator cadence — fires in the background; never blocks the dialogue.
      maybeEvaluate([...newMessages, assistantMsg], userMsg.content);
    } catch {
      // Nothing was saved: take the message back into the box to resend.
      setMessages(messages);
      if (override === undefined) {
        setInput(userMsg.content);
        setSendError('The Proctor could not answer just now. Your message is still in the box; send it again.');
      } else {
        setSendError('The Proctor could not answer just now. Press the button again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (initializing) {
    return (
      <div className="min-h-screen bg-navy flex items-center justify-center">
        <p className="font-serif text-academy-muted italic text-sm">Preparing the seminar room...</p>
      </div>
    );
  }

  return (
    <div className={`flex flex-col bg-navy ${COURSE_PAGE_HEIGHT} ${COURSE_PAGE_FRAME}`}>

      {/* ── HEADER ── */}
      <header className="flex-shrink-0 h-14 flex items-center justify-between px-4 sm:px-6 border-b border-academy-border bg-academy-card">
        <div className="flex items-center gap-4">
          <Link href="/dashboard/courses" className="text-academy-muted hover:text-academy-gold text-sm transition-colors">
            &larr; Courses
          </Link>
          <span className="text-academy-border text-xs select-none">|</span>
          <span className="text-academy-gold font-serif text-sm hidden sm:inline">Arete Academy</span>
          {isAdmin && (
            <span className="text-[10px] font-bold tracking-widest uppercase text-academy-gold border border-academy-gold/50 rounded-full px-2 py-0.5 leading-none">
              Admin
            </span>
          )}
        </div>
        <Link href="/dashboard/papers" className="text-xs border border-academy-border text-academy-muted px-3 py-1.5 rounded hover:border-academy-gold hover:text-academy-text transition-all">
          &#9998; Submit Paper
        </Link>
      </header>
      {!view.fullPage && <MobilePaneTabs active={pane} onChange={setMobilePane} agentLabel="Dialogue" />}

      {/* ── THREE COLUMNS ── */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden overflow-clip">

        <div className={view.fullPage ? 'hidden' : 'contents'}>
        {/* LEFT: Course Navigation */}
        <aside
          className={`${paneClass('sessions', pane, 'block')} flex-1 min-h-0 overflow-y-auto lg:flex-none lg:flex-shrink-0 lg:w-[var(--pane-w)] bg-academy-card`}
          style={paneWidth(leftWidth)}
        >
          <div className="p-5">
            <div className="hidden lg:block mb-5">
              <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest mb-1">
                {courseContent.code} &middot; Seminar
              </p>
              <h2 className="font-serif text-academy-text text-base leading-snug whitespace-pre-line">
                {courseContent.shortTitle}
              </h2>
            </div>
            <p className="lg:hidden text-academy-gold text-xs font-semibold uppercase tracking-widest mb-3">
              {courseContent.code} &mdash; Sessions
            </p>
            <CompletionCount done={sessions.filter(s => sessionProgress[s.id] === 'passed').length} total={sessions.length} />
            <nav className="space-y-0.5">
              {sessions.map(s => (
                <button
                  key={s.id}
                  onClick={() => { if (!s.locked) { setActiveSessionId(s.id); setMobilePane('lesson'); } }}
                  disabled={s.locked}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm flex items-start gap-2.5 transition-all ${
                    s.id === activeSessionId
                      ? 'bg-academy-gold/10 text-academy-gold border border-academy-gold/20'
                      : s.locked
                      ? 'text-academy-muted/40 cursor-not-allowed'
                      : 'text-academy-muted hover:text-academy-text hover:bg-navy/50'
                  }`}
                >
                  <span className="flex-shrink-0 w-5 mt-0.5">
                    {s.locked ? (
                      <LockIcon />
                    ) : sessionProgress[s.id] === 'passed' ? (
                      <PassedCheck />
                    ) : (
                      <span className={`text-xs font-mono leading-none ${s.id === activeSessionId ? 'text-academy-gold' : 'text-academy-muted'}`}>
                        {toRoman(s.id)}
                      </span>
                    )}
                  </span>
                  <span className="leading-snug">{s.title}</span>
                </button>
              ))}
            </nav>
          </div>
        </aside>

        <DragHandle
          onDelta={(d) => setLeftWidth(w => Math.min(320, Math.max(160, w + d)))}
          onDragEnd={() => localStorage.setItem('academy-panel-widths', JSON.stringify(widthsRef.current))}
        />
        </div>

        {/* CENTER: Session Content */}
        {(() => {
          const currentSession = sessions.find(s => s.id === activeSessionId);
          const isLocked = currentSession?.locked ?? false;
          const quizQs = getQuizQuestions(courseId, activeSessionId);
          const showQuizTab = !isLocked && quizQs.length > 0;
          // The session's objectives with the student's marks, on the lesson
          // and quiz tabs. It shows and decides nothing: the quiz alone
          // passes a session, and the card says so.
          const objectivesCard = (compact: boolean) => rubric.length === 0 ? null : (
            <SessionObjectives
              view={objectivesView({
                objectives: rubric,
                status: objectiveStatus,
                quiz: quizQs.length === 0 ? 'none' : sessionProgress[activeSessionId] === 'passed' ? 'passed' : 'open',
              })}
              capstone={capstone}
              marks={objectiveMarks}
              compact={compact}
              helped={ladderEnabled(courseId, capstone)
                ? Object.fromEntries(rubric.map(o => [o.id, helpedLabel(ladder[o.id], objectiveStatus[o.id]?.status)]))
                : undefined}
              onOpenDialogue={view.fullPage ? undefined : () => setMobilePane('agent')}
            />
          );
          return (
            <div className={`${paneClass('lesson', pane, 'flex')} flex-1 min-h-0 flex-col overflow-hidden`}>
              {/* Tab bar — Lesson / Quiz */}
              {showQuizTab && (
                <div className="flex-shrink-0 border-b border-academy-border bg-academy-card">
                  <div className="max-w-2xl mx-auto px-6 flex">
                    {(['lesson', 'quiz'] as const).map(tab => (
                      <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest border-b-2 transition-colors ${
                          activeTab === tab
                            ? 'border-academy-gold text-academy-gold'
                            : 'border-transparent text-academy-muted hover:text-academy-text'
                        }`}
                      >
                        {tab === 'lesson' ? 'Lesson' : 'Quiz'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Scrollable content area. relative: absolutely positioned
                  content inside the lesson scrolls and clips with it. */}
              <div className="relative flex-1 overflow-y-auto">
                <ReadingControls view={view} />
                <div className="max-w-2xl mx-auto px-6 py-10" style={view.contentStyle}>
                  {isLocked ? (
                    <CompletionGateLock sessionId={activeSessionId} sessions={sessions} />
                  ) : activeTab === 'quiz' && quizQs.length > 0 ? (
                    <>
                      {objectivesCard(true)}
                      <StudentQuiz
                        courseId={courseId}
                        sessionId={activeSessionId}
                        questions={quizQs}
                        onSubmitted={refreshProgress}
                        review={quizReview}
                      />
                    </>
                  ) : (
                    <>
                      <LectureVideoBlock
                        sessionId={activeSessionId}
                        videoUrl={currentSession?.videoUrl}
                      />
                      {objectivesCard(false)}
                      {phil701Session ? (
                        <>
                          <PreSeminarBriefing
                            key={`phil-701-${activeSessionId}`}
                            courseId="phil-701"
                            session={activeSessionId}
                            title={phil701Session.title}
                            problem={phil701Session.preSeminarBriefing.problem}
                            whyItMatters={phil701Session.preSeminarBriefing.whyItMatters}
                            watchFor={phil701Session.preSeminarBriefing.whatToWatchFor.split('\n\n').filter(Boolean)}
                            yourTask={phil701Session.preSeminarBriefing.yourTask}
                            requiredReading={phil701Session.preSeminarBriefing.requiredReading}
                          />
                          <Phil701SessionContent
                            session={phil701Session}
                            courseId="phil-701"
                            onQuizClick={quizQs.length > 0 ? () => setActiveTab('quiz') : undefined}
                          />
                        </>
                      ) : phil702Session ? (
                        <>
                          <PreSeminarBriefing
                            key={`phil-702-${activeSessionId}`}
                            courseId="phil-702"
                            session={activeSessionId}
                            title={phil702Session.title}
                            problem={phil702Session.briefing}
                            whyItMatters=""
                            watchFor={[]}
                            yourTask=""
                            requiredReading={PHIL702_READING[activeSessionId]}
                          />
                          <Phil702SessionContent
                            session={phil702Session}
                            courseId="phil-702"
                            onQuizClick={quizQs.length > 0 ? () => setActiveTab('quiz') : undefined}
                          />
                        </>
                      ) : phil703Session ? (
                        <>
                          <PreSeminarBriefing
                            key={`phil-703-${activeSessionId}`}
                            courseId="phil-703"
                            session={activeSessionId}
                            title={phil703Session.title}
                            problem={phil703Session.briefing}
                            whyItMatters=""
                            watchFor={[]}
                            yourTask=""
                            requiredReading={PHIL703_READING[activeSessionId]}
                          />
                          <Phil702SessionContent
                            session={phil703Session}
                            courseId="phil-703"
                            onQuizClick={quizQs.length > 0 ? () => setActiveTab('quiz') : undefined}
                          />
                        </>
                      ) : phil704Session ? (
                        <>
                          <PreSeminarBriefing
                            key={`phil-704-${activeSessionId}`}
                            courseId="phil-704"
                            session={activeSessionId}
                            title={phil704Session.title}
                            problem={phil704Session.briefing}
                            whyItMatters=""
                            watchFor={[]}
                            yourTask=""
                            requiredReading={PHIL704_READING[activeSessionId]}
                          />
                          <Phil702SessionContent
                            session={phil704Session}
                            courseId="phil-704"
                            onQuizClick={quizQs.length > 0 ? () => setActiveTab('quiz') : undefined}
                          />
                        </>
                      ) : phil706Session ? (
                        <>
                          <PreSeminarBriefing
                            key={`phil-706-${activeSessionId}`}
                            courseId="phil-706"
                            session={activeSessionId}
                            title={phil706Session.title}
                            problem={phil706Session.briefing}
                            whyItMatters=""
                            watchFor={[]}
                            yourTask=""
                            requiredReading={PHIL706_READING[activeSessionId]}
                          />
                          <Phil702SessionContent
                            session={phil706Session}
                            courseId="phil-706"
                            onQuizClick={quizQs.length > 0 ? () => setActiveTab('quiz') : undefined}
                          />
                        </>
                      ) : phil707Session ? (
                        <>
                          <PreSeminarBriefing
                            key={`phil-707-${activeSessionId}`}
                            courseId="phil-707"
                            session={activeSessionId}
                            title={phil707Session.title}
                            problem={phil707Session.briefing}
                            whyItMatters=""
                            watchFor={[]}
                            yourTask=""
                            requiredReading={PHIL707_READING[activeSessionId]}
                          />
                          <Phil702SessionContent
                            session={phil707Session}
                            courseId="phil-707"
                            onQuizClick={quizQs.length > 0 ? () => setActiveTab('quiz') : undefined}
                          />
                        </>
                      ) : phil801Session ? (
                        <>
                          <PreSeminarBriefing
                            key={`phil-801-${activeSessionId}`}
                            courseId="phil-801"
                            session={activeSessionId}
                            title={phil801Session.title}
                            problem={phil801Session.briefing}
                            whyItMatters=""
                            watchFor={phil801Session.watchFor}
                            yourTask={phil801Session.yourTask}
                            requiredReading={PHIL801_READING[activeSessionId]}
                          />
                          <Phil702SessionContent
                            session={phil801Session}
                            courseId="phil-801"
                            onQuizClick={quizQs.length > 0 ? () => setActiveTab('quiz') : undefined}
                          />
                        </>
                      ) : (
                        <>
                          {briefingData && (
                            <PreSeminarBriefing
                              key={`${courseId}-${activeSessionId}`}
                              courseId={courseId}
                              {...briefingData}
                              isComplete={briefingComplete}
                            />
                          )}
                          {sessionContent ? (
                            <SessionContent content={sessionContent} sessionId={activeSessionId} sessions={sessions} />
                          ) : (
                            <PreparedNotice sessionId={activeSessionId} sessions={sessions} />
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Hidden, not unmounted, in full page so the dialogue stays put. */}
        <div className={view.fullPage ? 'hidden' : 'contents'}>
        <DragHandle
          onDelta={(d) => setRightWidth(w => Math.min(560, Math.max(300, w - d)))}
          onDragEnd={() => localStorage.setItem('academy-panel-widths', JSON.stringify(widthsRef.current))}
        />

        {/* RIGHT: Proctor Chat */}
        <div
          className={`${paneClass('agent', pane, 'flex')} flex-col flex-1 min-h-0 overflow-y-auto lg:flex-none lg:flex-shrink-0 lg:w-[var(--pane-w)]`}
          style={paneWidth(rightWidth)}
        >

          {/* Proctor header */}
          <div className="flex-shrink-0 px-5 py-4 border-b border-academy-border bg-academy-card">
            <div className="flex items-center gap-2.5 mb-0.5">
              <span className="text-academy-gold font-serif text-base leading-none">&Phi;</span>
              <h3 className="font-serif text-academy-text text-base">
                {agentId === 'socratic-proctor' ? 'The Socratic Proctor' : (agent?.name ?? 'The Proctor')}
              </h3>
            </div>
            <p className="text-academy-muted text-xs italic mb-3">
              {agentId === 'socratic-proctor' ? 'I do not lecture. I question.' : (agent?.role ?? '')}
            </p>
            <AgentSelector selectedId={agentId} tier={tier} onChange={handleAgentChange} />
          </div>

          {/* Objectives panel — the Evaluator's scoreboard for this session */}
          {agentId === 'socratic-proctor' && rubric.length > 0 && (
            <div className="flex-shrink-0 border-b border-academy-border bg-navy/40 px-5 py-3">
              <button
                onClick={() => setObjectivesOpen(o => !o)}
                className="w-full flex items-center justify-between"
              >
                <span className="text-academy-gold text-[10px] font-semibold uppercase tracking-widest">
                  {capstone ? 'Capstone Objectives' : 'Session Objectives'} · {demonstratedCount}/{rubric.length}
                  {evaluating && (
                    <span className="text-academy-muted normal-case tracking-normal ml-2 italic">assessing…</span>
                  )}
                </span>
                <span className="text-academy-muted text-xs">{objectivesOpen ? '▾' : '▸'}</span>
              </button>
              {objectivesOpen && (
                <>
                  <ul className="mt-2.5 space-y-1.5">
                    {rubric.map(o => {
                      const st = objectiveStatus[o.id]?.status ?? 'not_demonstrated';
                      const helped = ladderOn ? helpedLabel(ladder[o.id], st) : null;
                      return (
                        <li
                          key={o.id}
                          className="flex items-start gap-2 text-xs leading-snug"
                          title={objectiveStatus[o.id]?.note}
                        >
                          <span aria-hidden title={STANDING_LABEL[standingOf(st)]} className={`mt-px flex-shrink-0 ${
                            st === 'demonstrated' ? 'text-green-400' : st === 'partial' ? 'text-academy-gold' : 'text-academy-muted/50'
                          }`}>
                            {st === 'demonstrated' ? '●' : st === 'partial' ? '◐' : '○'}
                          </span>
                          <span className="sr-only">{STANDING_LABEL[standingOf(st)]}:</span>
                          <span className={st === 'demonstrated' ? 'text-academy-muted/70' : 'text-academy-muted'}>
                            {o.description}
                            {helped && (
                              <span className="block mt-0.5 text-academy-gold/80 text-[10px] italic">{helped}</span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {allObjectivesDemonstrated ? (
                    <p className="mt-2.5 text-green-400 text-xs font-semibold">
                      ✓ All objectives shown. The Proctor will conclude the seminar. The quiz is what decides the pass.
                    </p>
                  ) : (
                    <>
                      <p className="mt-2.5 text-academy-muted text-[11px] leading-snug">
                        A separate assessment marks these, not the Proctor. When you think you have met them, press the button below or type &ldquo;am I done&rdquo;.
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <button
                          onClick={() => { setAssessNudge(false); runEvaluation(messages); }}
                          disabled={evaluating || messages.filter(m => m.role === 'user').length === 0}
                          className={`border border-academy-gold text-academy-gold text-xs font-semibold rounded-md px-3 py-1.5 hover:bg-academy-gold hover:text-navy transition-colors disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-academy-gold ${
                            assessNudge ? 'bg-academy-gold/15 ring-2 ring-academy-gold/60 animate-pulse' : ''
                          }`}
                        >
                          {evaluating ? 'Assessing…' : 'Assess my understanding'}
                        </button>
                        {suggestedRemediate && (
                          <span className="text-academy-gold/80 text-[10px] italic">
                            The Proctor is changing approach — consider revisiting the lesson.
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 min-h-[8rem] overflow-y-auto p-4 space-y-4">
            {messages.length === 0 && !isLoading && (
              <div className="flex flex-col items-center justify-center h-full min-h-[200px] text-center px-6">
                <p className="text-4xl mb-4">&#127981;</p>
                <p className="text-academy-muted text-xs leading-relaxed italic max-w-[220px]">
                  The Proctor awaits. Bring your response to the discussion prompt, and the examination will commence.
                </p>
                {rubric.length > 0 && (
                  <p className="text-academy-muted/80 text-[11px] leading-relaxed mt-3 max-w-[240px]">
                    When you think you have met the session objectives above, press <span className="text-academy-gold">Assess my understanding</span> or type &ldquo;am I done&rdquo;.
                  </p>
                )}
              </div>
            )}
            {messages.map((msg, i) => (
              <ChatMessage key={i} message={msg} agentName={agent?.name ?? 'Proctor'} />
            ))}
            {isLoading && <TypingIndicator agentName={agent?.name ?? 'Proctor'} />}
            <div ref={messagesEndRef} />
          </div>

          {sendError && (
            <p role="alert" className="flex-shrink-0 px-4 pt-3 text-xs text-amber-300">{sendError}</p>
          )}

          {/* Input */}
          <div className="flex-shrink-0 border-t border-academy-border p-4">
          <div className="flex gap-2.5">
            <textarea
              className="flex-1 bg-navy border border-academy-border rounded-lg px-4 py-3 text-academy-text placeholder-academy-muted focus:border-academy-gold focus:outline-none text-base lg:text-sm resize-none"
              rows={2}
              placeholder="Respond to the Proctor..."
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            />
            <button
              onClick={() => handleSend()}
              disabled={isLoading || !input.trim() || !session}
              className="self-end bg-academy-gold text-navy font-semibold rounded-lg px-4 py-2.5 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-sm"
            >
              Submit
            </button>
          </div>
          {/* The stuck student ladder (PHIL 701): help that rises a step at a time */}
          {ladderOn && !allObjectivesDemonstrated && (
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
              <button
                onClick={() => handleSend("I'm stuck.", true)}
                disabled={isLoading || !session || messages.length === 0}
                className="border border-academy-border text-academy-muted text-xs rounded-md px-2.5 py-1 hover:border-academy-gold hover:text-academy-gold transition-colors disabled:opacity-40 disabled:hover:border-academy-border disabled:hover:text-academy-muted"
              >
                I&rsquo;m stuck
              </button>
              <span className="text-academy-muted/80 text-[11px] leading-snug">
                The Proctor helps a step at a time and never hands you the answer.
              </span>
            </div>
          )}
          </div>

          {/* Paper Requirements */}
          <div className="flex-shrink-0 border-t border-academy-border">
            <button
              onClick={() => setPaperExpanded(x => !x)}
              className="w-full px-5 py-3 flex items-center justify-between text-academy-muted hover:text-academy-text transition-colors"
            >
              <span className="text-xs uppercase tracking-widest font-semibold">Paper Requirements</span>
              <span className="text-xs">{paperExpanded ? '▲' : '▼'}</span>
            </button>
            {paperExpanded && (
              <div className="px-5 pb-5 space-y-2">
                <p className="text-academy-text text-sm font-semibold">Seminar Paper &mdash; 5,000&ndash;7,000 words</p>
                <p className="text-academy-gold text-xs font-semibold">Due: End of Session {toRoman(sessions.length - 2)}</p>
                <p className="text-academy-muted text-xs leading-relaxed">
                  Your paper must make an original argument engaging at least two primary sources and two secondary sources. The Writing Supervisor will evaluate your draft before final submission.
                </p>
              </div>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

// ── PHIL 705 — Stoic Logic & Epistemology ─────────────────────────────────────
// Seminar course that reuses the language renderer (LanguageLessonContent) for
// multi-part session content, with the Socratic Proctor in the right column.

const PHIL_705_BLOCK_ORDER = ['Introduction', 'Block A', 'Block B', 'Block C', 'Block D', 'Block E', 'Block F', 'Block G', 'Block H'];

// Spaced review in PHIL 705 is the quiz half only: a session's quiz carries
// earlier sessions' multiple choice questions (QuizSection). The course has no
// written session objectives (data/objectives.ts) and its Proctor panel is a
// plain chat, so there is no opening review question in the dialogue.
const PHIL_705_QUIZ_REVIEW = {
  quizFor: (n: number) => {
    const s = PHIL_705_SESSIONS.find(x => x.id === n);
    return s ? phil705ToLesson(s).quiz : [];
  },
};

function Phil705SessionPill({ kind }: { kind: 'seminar' | 'exam' }) {
  return (
    <span className="text-[9px] font-bold tracking-widest uppercase text-academy-gold border border-academy-gold/50 rounded-full px-1.5 py-0.5 leading-none">
      {kind === 'seminar' ? 'Seminar' : 'Exam'}
    </span>
  );
}

function ProctorChatPanel({ session, width, paneClassName }: { session: Phil705Session; width: number; paneClassName: string }) {
  const [messages, setMessages] = useState<DrillMsg[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [messages]);

  const send = async () => {
    if (!input.trim() || isLoading) return;
    const next: DrillMsg[] = [...messages, { role: 'user', content: input.trim() }];
    setMessages(next);
    setInput('');
    setIsLoading(true);
    try {
      let userId: string | undefined;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        userId = user?.id;
      } catch {}
      const res = await fetch(`${API_BASE}/api/academy/agent`, {
        method: 'POST',
        headers: await backendHeaders(),
        body: JSON.stringify({
          agent_type: 'socratic-proctor',
          course_id: 'phil-705',
          user_id: userId,
          session_id: session.id,
          course_context: session.primarySources || session.keyConcepts
            ? `Session ${session.id}: ${session.title}. Primary sources: ${session.primarySources}. Key concepts: ${session.keyConcepts}.`
            : undefined,
          messages: next.map(m => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      const text =
        (typeof data.content === 'string' ? data.content : data.content?.[0]?.text) ??
        data.response ??
        'The seminar room is temporarily unavailable.';
      setMessages(prev => [...prev, { role: 'assistant', content: text }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'The seminar room is temporarily unavailable. Please try again.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={`${paneClassName} flex-col flex-1 min-h-0 overflow-y-auto lg:flex-none lg:flex-shrink-0 lg:w-[var(--pane-w)]`}
      style={paneWidth(width)}
    >
      <div className="flex-shrink-0 px-5 py-4 border-b border-academy-border bg-academy-card">
        <div className="flex items-center gap-2.5 mb-0.5">
          <span className="text-academy-gold font-serif text-base leading-none">&Phi;</span>
          <h3 className="font-serif text-academy-text text-base">The Socratic Proctor</h3>
        </div>
        <p className="text-academy-muted text-xs italic">I do not lecture. I question.</p>
      </div>

      <div className="flex-1 min-h-[8rem] overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && !isLoading && (
          <div className="flex flex-col items-center justify-center h-full min-h-[200px] text-center px-6">
            <p className="text-4xl mb-4">&#127981;</p>
            <p className="text-academy-muted text-xs leading-relaxed italic max-w-[220px]">
              The Proctor awaits. Bring your response to the session&rsquo;s task, and the examination will commence.
            </p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-academy-gold/15 text-academy-text border border-academy-gold/25'
                  : 'bg-academy-card text-academy-muted border border-academy-border'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-academy-card border border-academy-border rounded-xl px-4 py-2.5 text-academy-muted text-sm italic">
              The Proctor is considering&hellip;
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex-shrink-0 border-t border-academy-border p-4 flex gap-2.5">
        <textarea
          className="flex-1 bg-navy border border-academy-border rounded-lg px-4 py-3 text-academy-text placeholder-academy-muted focus:border-academy-gold focus:outline-none text-base lg:text-sm resize-none"
          rows={2}
          placeholder="Respond to the Proctor..."
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
        />
        <button
          onClick={send}
          disabled={isLoading || !input.trim()}
          className="self-end bg-academy-gold text-navy font-semibold rounded-lg px-4 py-2.5 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-sm"
        >
          Submit
        </button>
      </div>
    </div>
  );
}

function Phil705StubContent({ session }: { session: Phil705Session }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="w-14 h-14 rounded-full border border-academy-border flex items-center justify-center mb-6">
        <svg className="w-6 h-6 text-academy-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.247m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.247" />
        </svg>
      </div>
      <h2 className="font-serif text-2xl text-academy-text mb-2">{session.title}</h2>
      <p className="text-academy-muted text-sm max-w-md">
        The source material for this session is being prepared and will be published here once available.
      </p>
    </div>
  );
}

function Phil705ExamContent({ session }: { session: Phil705Session }) {
  const sections = session.examFormat ?? [];
  return (
    <article>
      <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest mb-2">
        Session {session.id}
      </p>
      <h1 className="font-serif text-3xl text-academy-text mb-1 leading-tight">{session.title}</h1>
      {session.primarySources && (
        <p className="text-academy-muted text-sm italic mb-8">{session.primarySources}</p>
      )}
      {sections.map((sec, i) => (
        <section key={i} className="mb-8">
          <h2 className="font-serif text-xl text-academy-text mb-3">{sec.title}</h2>
          <div className="space-y-3 text-academy-muted text-sm leading-relaxed">
            {sec.body.map((p, j) => <p key={j} className="whitespace-pre-line">{p}</p>)}
          </div>
        </section>
      ))}
    </article>
  );
}

function Phil705CoursePage() {
  const router = useRouter();
  const [activeSessionId, setActiveSessionId] = useState(1);
  // Deep link: ?session=N, as the PHIL seminar page reads it (the app's
  // native lesson reader opens the quiz and the Proctor here).
  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get('session'));
    if (Number.isInteger(n) && PHIL_705_SESSIONS.some(s => s.id === n)) setActiveSessionId(n);
  }, []);
  const [isAdmin, setIsAdmin] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [sessionProgress, setSessionProgress] = useState<Record<number, string>>({});
  const view = useReadingView();
  const [mobilePane, setMobilePane] = useState<MobilePane>('lesson');
  // Full page shows the lesson alone, at every width.
  const pane: MobilePane = view.fullPage ? 'lesson' : mobilePane;
  const [leftWidth, setLeftWidth] = useState(240);
  const [rightWidth, setRightWidth] = useState(380);
  const widthsRef = useRef({ leftWidth, rightWidth });
  widthsRef.current = { leftWidth, rightWidth };

  // Reads session_progress for this course so the sidebar can gate on it.
  const refreshProgress = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from('session_progress')
      .select('session_id, status')
      .eq('user_id', user.id)
      .eq('course_id', 'phil-705');
    if (data) {
      const map: Record<number, string> = {};
      for (const row of data) map[row.session_id as number] = row.status as string;
      setSessionProgress(map);
    }
  }, []);

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }
      const profile = await getProfile();
      setIsAdmin(profile?.is_admin === true);
      await refreshProgress();
      setInitializing(false);
    }
    init();
  }, [router, refreshProgress]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('academy-panel-widths');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.leftWidth) setLeftWidth(Math.min(340, Math.max(180, parsed.leftWidth)));
        if (parsed.rightWidth) setRightWidth(Math.min(560, Math.max(300, parsed.rightWidth)));
      }
    } catch {}
  }, []);

  const adminBypass = isAdmin;
  const activeSession = PHIL_705_SESSIONS.find(s => s.id === activeSessionId) ?? PHIL_705_SESSIONS[0];
  // Completion gate, the same contract the other PHIL courses use: session N
  // opens once session N-1 is 'passed' (70% on its quiz). Sessions carrying no
  // quiz — a stub awaiting its source document, or the final examination —
  // count as passed so they can never become permanent blockers. Session 1 and
  // admins bypass unconditionally.
  //
  // This replaces a stricter rule that opened session 1 only, on the
  // assumption that the course catalog gated PHIL 705 behind a prerequisite.
  // The catalog gates on tier alone, so that rule stranded every paying
  // student after the first session.
  const isLocked = (s: Phil705Session) => {
    if (adminBypass || s.id === 1) return false;
    const prevHasQuiz = hasQuizData('phil-705', s.id - 1);
    const prevStatus = prevHasQuiz ? (sessionProgress[s.id - 1] ?? 'not_started') : 'passed';
    return prevStatus !== 'passed';
  };

  if (initializing) {
    return (
      <div className="min-h-screen bg-navy flex items-center justify-center">
        <p className="font-serif text-academy-muted italic text-sm">Preparing the seminar room&hellip;</p>
      </div>
    );
  }

  // Group sessions by block, preserving block order, for the sidebar.
  const grouped: { block: string; sessions: Phil705Session[] }[] = [];
  for (const blk of PHIL_705_BLOCK_ORDER) {
    const inBlock = PHIL_705_SESSIONS.filter(s => s.block === blk);
    if (inBlock.length > 0) grouped.push({ block: blk, sessions: inBlock });
  }

  return (
    <div className={`flex flex-col bg-navy ${COURSE_PAGE_HEIGHT} ${COURSE_PAGE_FRAME}`}>
      <header className="flex-shrink-0 h-14 flex items-center justify-between px-4 sm:px-6 border-b border-academy-border bg-academy-card">
        <div className="flex items-center gap-4">
          <Link href="/dashboard/courses" className="text-academy-muted hover:text-academy-gold text-sm transition-colors">
            &larr; Courses
          </Link>
          <span className="text-academy-border text-xs select-none">|</span>
          <span className="text-academy-gold font-serif text-sm hidden sm:inline">Arete Academy</span>
          {isAdmin && (
            <span className="text-[10px] font-bold tracking-widest uppercase text-academy-gold border border-academy-gold/50 rounded-full px-2 py-0.5 leading-none">
              Admin
            </span>
          )}
        </div>
        <Link href="/dashboard/papers" className="text-xs border border-academy-border text-academy-muted px-3 py-1.5 rounded hover:border-academy-gold hover:text-academy-text transition-all">
          &#9998; Submit Paper
        </Link>
      </header>
      {!view.fullPage && <MobilePaneTabs active={pane} onChange={setMobilePane} agentLabel="Proctor" />}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden overflow-clip">
        <div className={view.fullPage ? 'hidden' : 'contents'}>
        {/* LEFT: Block-grouped session list */}
        <aside
          className={`${paneClass('sessions', pane, 'block')} flex-1 min-h-0 overflow-y-auto lg:flex-none lg:flex-shrink-0 lg:w-[var(--pane-w)] bg-academy-card`}
          style={paneWidth(leftWidth)}
        >
          <div className="p-5">
            <div className="hidden lg:block mb-5">
              <p className="text-academy-gold text-xs font-semibold uppercase tracking-widest mb-1">
                PHIL 705 &middot; Logic Track
              </p>
              <h2 className="font-serif text-academy-text text-base leading-snug">
                The Logic of Clear Seeing
              </h2>
            </div>
            <p className="lg:hidden text-academy-gold text-xs font-semibold uppercase tracking-widest mb-3">
              PHIL 705 &mdash; Sessions
            </p>
            <CompletionCount done={PHIL_705_SESSIONS.filter(s => sessionProgress[s.id] === 'passed').length} total={PHIL_705_SESSIONS.length} />
            <nav className="space-y-3">
              {grouped.map(group => (
                <div key={group.block}>
                  <p
                    className="text-academy-muted uppercase mb-1.5 px-1"
                    style={{ fontFamily: 'DM Mono, monospace', fontSize: 11, letterSpacing: '0.12em' }}
                  >
                    {PHIL_705_BLOCKS[group.block] ?? group.block}
                  </p>
                  <div className="space-y-0.5">
                    {group.sessions.map(s => {
                      const locked = isLocked(s);
                      return (
                        <button
                          key={s.id}
                          onClick={() => { if (!locked) { setActiveSessionId(s.id); setMobilePane('lesson'); } }}
                          disabled={locked}
                          className={`w-full text-left px-3 py-2.5 rounded-lg text-sm flex items-start gap-2.5 transition-all ${
                            s.id === activeSessionId
                              ? 'bg-academy-gold/10 text-academy-gold border border-academy-gold/20'
                              : locked
                              ? 'text-academy-muted/40 cursor-not-allowed'
                              : 'text-academy-muted hover:text-academy-text hover:bg-navy/50'
                          }`}
                        >
                          <span className="flex-shrink-0 w-5 mt-0.5 flex items-center">
                            {locked ? (
                              <LockIcon />
                            ) : sessionProgress[s.id] === 'passed' ? (
                              <PassedCheck />
                            ) : (
                              <span className={`text-xs font-mono leading-none ${s.id === activeSessionId ? 'text-academy-gold' : 'text-academy-muted'}`}>
                                {s.id}
                              </span>
                            )}
                          </span>
                          <span className="leading-snug flex-1">
                            {s.title}
                            {(s.isSeminar || s.isFinalExam) && (
                              <span className="ml-2 inline-block align-middle">
                                <Phil705SessionPill kind={s.isFinalExam ? 'exam' : 'seminar'} />
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </div>
        </aside>

        <DragHandle
          onDelta={(d) => setLeftWidth(w => Math.min(340, Math.max(180, w + d)))}
          onDragEnd={() => localStorage.setItem('academy-panel-widths', JSON.stringify(widthsRef.current))}
        />
        </div>

        {/* CENTER: Briefing + session content */}
        <div className={`${paneClass('lesson', pane, 'block')} relative flex-1 min-h-0 overflow-y-auto`}>
          <ReadingControls view={view} />
          <div className="max-w-2xl mx-auto px-6 py-10" style={view.contentStyle}>
            <LectureVideoBlock sessionId={activeSession.id} />
            {!activeSession.stub && !activeSession.isFinalExam && (
              <PreSeminarBriefing
                key={`phil-705-${activeSession.id}`}
                courseId="phil-705"
                session={activeSession.id}
                title={activeSession.title}
                problem={activeSession.preSeminarBriefing.problem}
                whyItMatters={activeSession.preSeminarBriefing.whyItMatters}
                watchFor={(activeSession.preSeminarBriefing.whatToWatchFor ?? '').split('\n\n').filter(Boolean)}
                yourTask={activeSession.preSeminarBriefing.yourTask}
              />
            )}
            {activeSession.stub ? (
              <Phil705StubContent session={activeSession} />
            ) : activeSession.isFinalExam ? (
              <Phil705ExamContent session={activeSession} />
            ) : (
              <>
                <LanguageLessonContent
                  session={phil705ToLesson(activeSession)}
                  courseId="phil-705"
                  onQuizRecorded={refreshProgress}
                  quizReview={reviewEnabled('phil-705') ? PHIL_705_QUIZ_REVIEW : undefined}
                />
                {activeSession.sources && activeSession.sources.length > 0 && <SessionSources sources={activeSession.sources} />}
              </>
            )}
          </div>
        </div>

        {/* Hidden, not unmounted, in full page so the Proctor keeps its thread. */}
        <div className={view.fullPage ? 'hidden' : 'contents'}>
        <DragHandle
          onDelta={(d) => setRightWidth(w => Math.min(560, Math.max(300, w - d)))}
          onDragEnd={() => localStorage.setItem('academy-panel-widths', JSON.stringify(widthsRef.current))}
        />

        {/* RIGHT: Socratic Proctor */}
        <ProctorChatPanel session={activeSession} width={rightWidth} paneClassName={paneClass('agent', pane, 'flex')} />
        </div>
      </div>
    </div>
  );
}
