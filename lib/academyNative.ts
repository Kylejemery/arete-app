import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { ACADEMY_ORIGIN } from '@/lib/academyResume';

// ─── The Academy, native ─────────────────────────────────────────────────────
// The course catalog and lesson reader screens (app/courses/*) read the
// Academy's text from the Academy site's app API (academy/web, route
// /api/app/academy/*, shaped by academy/web/src/lib/app-academy.ts), so the
// web course page and the app show the same lessons. Progress is the
// Academy's own session_progress table, read here with the member's session;
// the quiz and the Proctor stay on the web page for now (opened in-app via
// app/academy.tsx with a path).

export interface AcademyTable { title: string; headers: string[]; rows: string[][] }

export interface AcademyLessonPart {
  heading: string;
  paragraphs: string[];
  tables: AcademyTable[];
  callout: { label: string | null; text: string } | null;
}

export interface AcademyLesson {
  courseId: string;
  courseCode: string;
  sessionId: number;
  title: string;
  subtitle: string | null;
  block: string | null;
  milestone: boolean;
  quote: { text: string; source: string } | null;
  videoUrl: string | null;
  briefing: { problem: string | null; whyItMatters: string | null; watchFor: string[]; yourTask: string | null } | null;
  objectives: string[];
  targetText: string | null;
  parts: AcademyLessonPart[];
  vocabulary: { term: string; pronunciation: string | null; english: string }[];
  exercises: { label: string; prompt: string; answer: string | null }[];
  readings: { source: string; passage: string | null; note: string | null }[];
  prompt: string | null;
  practice: { coreIdea: string; assignment: string; duration: string; terms: string | null } | null;
  quiz: { count: number; kinds: ('open' | 'mc' | 'msq')[] };
  preparing: boolean;
  webPath: string;
}

export interface AcademyCourse {
  id: string;
  code: string;
  title: string;
  description: string;
  term: string;
  track: 'core' | 'logic' | 'language' | 'seminar';
  openAccess: boolean;
  gated: boolean;
  native: boolean;
  canOpen: boolean;
  sessions: { id: number; title: string; hasQuiz: boolean; block: string | null }[];
}

export interface AcademyStanding { tier: 'free' | 'premium' | 'pro'; isPremium: boolean; isAdmin: boolean }

export interface AcademyCatalog { standing: AcademyStanding; courses: AcademyCourse[] }

export class AcademyError extends Error {
  status: number;
  upgrade: boolean;
  constructor(message: string, status: number, upgrade = false) {
    super(message);
    this.status = status;
    this.upgrade = upgrade;
  }
}

async function academyRequest<T>(path: string, init?: { method: 'POST' | 'DELETE'; body?: unknown }): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new AcademyError('Sign in to open the Academy.', 401);
  let res: Response;
  try {
    res = await fetch(`${ACADEMY_ORIGIN}/api/app/academy${path}`, {
      method: init?.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        Accept: 'application/json',
        ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new AcademyError('The Academy could not be reached. Check your connection.', 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AcademyError(
      typeof body?.error === 'string' ? body.error : 'The Academy could not be reached.',
      res.status,
      body?.upgrade === true,
    );
  }
  return body as T;
}

const academyGet = <T,>(path: string) => academyRequest<T>(path);

// The catalog changes only with a site deploy, so one copy per app session
// is enough; a pull to refresh asks again.
let catalogCache: AcademyCatalog | null = null;

export async function getAcademyCatalog(fresh = false): Promise<AcademyCatalog> {
  if (catalogCache && !fresh) return catalogCache;
  catalogCache = await academyGet<AcademyCatalog>('/catalog');
  return catalogCache;
}

export function cachedAcademyCourse(courseId: string): AcademyCourse | null {
  return catalogCache?.courses.find(c => c.id === courseId) ?? null;
}

const lessonCache = new Map<string, AcademyLesson>();

export async function getAcademyLesson(courseId: string, sessionId: number): Promise<AcademyLesson> {
  const key = `${courseId}#${sessionId}`;
  const hit = lessonCache.get(key);
  if (hit) return hit;
  const { lesson } = await academyGet<{ lesson: AcademyLesson }>(
    `/courses/${encodeURIComponent(courseId)}/sessions/${sessionId}`,
  );
  lessonCache.set(key, lesson);
  return lesson;
}

// ─── Quizzes ─────────────────────────────────────────────────────────────────
// The session quiz is graded on the Academy site (route .../quiz, shaped by
// academy/web/src/lib/app-quiz.ts): choice questions there, written answers
// by the Proctor. Answers reach the app only once an attempt is graded.

export type QuizAnswer = string | number | number[] | null;
export type QuizVerdict = 'correct' | 'partial' | 'incorrect';

export interface AcademyQuizQuestion { type: 'open' | 'mc' | 'msq'; question: string; options: string[] }
export interface AcademyQuizGrade { index: number; verdict: QuizVerdict; feedback: string }
export interface AcademyQuizReveal { index: number; correct: number[]; answer: string | null }

export interface AcademyQuiz {
  quiz: { style: 'proctor' | 'drill'; passMark: number; questions: AcademyQuizQuestion[] };
  saved: {
    status: string;
    score: number | null;
    answers: QuizAnswer[] | null;
    grading: AcademyQuizGrade[] | null;
    adminNotes: string | null;
  } | null;
  reveal: AcademyQuizReveal[] | null;
}

export interface AcademyQuizResult {
  attempt: { status: 'passed' | 'failed'; score: number; grading: AcademyQuizGrade[] };
  best: { status: string; score: number };
  reveal: AcademyQuizReveal[];
}

const quizPath = (courseId: string, sessionId: number) =>
  `/courses/${encodeURIComponent(courseId)}/sessions/${sessionId}/quiz`;

export function getAcademyQuiz(courseId: string, sessionId: number): Promise<AcademyQuiz> {
  return academyGet<AcademyQuiz>(quizPath(courseId, sessionId));
}

export function submitAcademyQuiz(courseId: string, sessionId: number, answers: QuizAnswer[]): Promise<AcademyQuizResult> {
  return academyRequest<AcademyQuizResult>(quizPath(courseId, sessionId), { method: 'POST', body: { answers } });
}

/** Clears a graded Proctor attempt so it can be taken again (the web Retake). */
export function retakeAcademyQuiz(courseId: string, sessionId: number): Promise<{ ok: true }> {
  return academyRequest<{ ok: true }>(quizPath(courseId, sessionId), { method: 'DELETE' });
}

// A quiz in progress, kept on this device like the web quiz's draft.
const draftKey = (userId: string, courseId: string, sessionId: number) =>
  `academy:native:quiz-draft:${userId}:${courseId}:${sessionId}`;

export async function loadQuizDraft(courseId: string, sessionId: number, count: number): Promise<QuizAnswer[] | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return null;
  try {
    const raw = await AsyncStorage.getItem(draftKey(session.user.id, courseId, sessionId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) && parsed.length === count ? (parsed as QuizAnswer[]) : null;
  } catch {
    return null;
  }
}

export async function saveQuizDraft(courseId: string, sessionId: number, answers: QuizAnswer[] | null): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;
  const key = draftKey(session.user.id, courseId, sessionId);
  try {
    if (answers) await AsyncStorage.setItem(key, JSON.stringify(answers));
    else await AsyncStorage.removeItem(key);
  } catch {}
}

// ─── Progress ────────────────────────────────────────────────────────────────

export interface SessionStanding { status: string; score: number | null }

/** session_progress for one course, by session number. */
export async function getCourseProgress(courseId: string): Promise<Record<number, SessionStanding>> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return {};
  const { data } = await supabase
    .from('session_progress')
    .select('session_id, status, score')
    .eq('user_id', user.id)
    .eq('course_id', courseId);
  const map: Record<number, SessionStanding> = {};
  for (const row of data ?? []) {
    map[row.session_id as number] = { status: row.status as string, score: row.score === null ? null : Number(row.score) };
  }
  return map;
}

/** PHIL 707's capstone (session 9) also waits for the logged, reviewed fast. */
export async function hasCompletedFast(): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase
    .from('practicum_logs')
    .select('id')
    .eq('user_id', user.id)
    .eq('course_id', 'phil-707')
    .contains('episode', { type: 'fast_review' })
    .limit(1);
  return (data?.length ?? 0) > 0;
}

export type LockReason = 'previous-quiz' | 'fast' | null;

/**
 * The completion gate, as the web course page applies it: in a gated course,
 * session N opens once session N-1 is 'passed' (a session with no quiz counts
 * as passed). Session 1 and admins are never locked; the language tracks
 * never gate.
 */
export function lockReasonFor(
  course: AcademyCourse,
  sessionId: number,
  progress: Record<number, SessionStanding>,
  opts: { isAdmin: boolean; fastCompleted: boolean },
): LockReason {
  if (opts.isAdmin || !course.gated || sessionId === course.sessions[0]?.id) return null;
  const idx = course.sessions.findIndex(s => s.id === sessionId);
  const prev = idx > 0 ? course.sessions[idx - 1] : null;
  if (prev && prev.hasQuiz && progress[prev.id]?.status !== 'passed') return 'previous-quiz';
  if (course.id === 'phil-707' && sessionId === 9 && !opts.fastCompleted) return 'fast';
  return null;
}

/**
 * Where a gated course stands: the furthest session the gate has opened. For
 * an open (language) course, the first session whose quiz is not yet passed.
 */
export function furthestOpenSession(
  course: AcademyCourse,
  progress: Record<number, SessionStanding>,
  opts: { isAdmin: boolean; fastCompleted: boolean },
): number | null {
  if (course.sessions.length === 0) return null;
  if (!course.gated || opts.isAdmin) {
    return (course.sessions.find(s => s.hasQuiz && progress[s.id]?.status !== 'passed') ?? course.sessions[0]).id;
  }
  let furthest = course.sessions[0].id;
  for (const s of course.sessions) {
    if (lockReasonFor(course, s.id, progress, opts)) break;
    furthest = s.id;
  }
  return furthest;
}

// ─── The last lesson read ────────────────────────────────────────────────────
// Per member and on this device only, like the web view's resume place
// (lib/academyResume.ts). Nothing goes to the server.

export interface LastLesson { courseId: string; courseCode: string; sessionId: number; title: string; at: number }

const lastKey = (userId: string) => `academy:native:last-lesson:${userId}`;

export async function saveLastLesson(lesson: Omit<LastLesson, 'at'>): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await AsyncStorage.setItem(lastKey(user.id), JSON.stringify({ ...lesson, at: Date.now() }));
  } catch {
    // a lost bookmark is not worth an error
  }
}

export async function getLastLesson(): Promise<LastLesson | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const raw = await AsyncStorage.getItem(lastKey(user.id));
    if (!raw) return null;
    const v = JSON.parse(raw);
    return typeof v?.courseId === 'string' && Number.isInteger(v?.sessionId) ? (v as LastLesson) : null;
  } catch {
    return null;
  }
}
