import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { ACADEMY_ORIGIN } from '@/lib/academyResume';
import type { AcademyCourseGroup } from '@/lib/academyGroups';
import type { TrackedWork } from '@/lib/seminarBook';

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
  /** link: where the reading opens (absent on older Academy deploys). */
  readings: { source: string; passage: string | null; note: string | null; link?: AcademyReadingLink | null }[];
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

/** groups is absent on older Academy deploys; the app then uses its own. */
export interface AcademyCatalog { standing: AcademyStanding; courses: AcademyCourse[]; groups?: AcademyCourseGroup[] }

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
  /**
   * A failed attempt in a course that keeps its answers until the quiz is
   * passed: grading and reveal then carry only the student's own right picks
   * and no reference answers. Absent from older Academy deploys.
   */
  held?: boolean;
}

export interface AcademyQuizResult {
  attempt: { status: 'passed' | 'failed'; score: number; grading: AcademyQuizGrade[] };
  best: { status: string; score: number };
  reveal: AcademyQuizReveal[];
  /** As AcademyQuiz.held. */
  held?: boolean;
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

// ── The Socratic Proctor ─────────────────────────────────────────────────────
// The same thread and objective standing as the Academy page, so a seminar
// started on the web goes on in the app and the other way round. The site
// builds the Proctor's prompt and runs the assessment; the app keeps only the
// small state the web page keeps between turns.

export type ObjectiveStatus = 'not_demonstrated' | 'partial' | 'demonstrated';

export interface ProctorObjective { id: string; description: string; status: ObjectiveStatus; note: string | null }

export interface ProctorMessage { role: 'user' | 'assistant'; content: string }

export interface ProctorState {
  targetId: string | null;
  lastTargetId: string | null;
  stagnation: Record<string, number>;
  suggestedRemediate: boolean;
  lastEvalTurn: number;
}

export const EMPTY_PROCTOR_STATE: ProctorState = {
  targetId: null,
  lastTargetId: null,
  stagnation: {},
  suggestedRemediate: false,
  lastEvalTurn: 0,
};

export interface AcademyProctor {
  proctor: { name: string; tagline: string };
  session: { title: string; prompt: string | null; capstone: boolean };
  messages: ProctorMessage[];
  objectives: ProctorObjective[];
}

export interface ProctorReply { reply: string; assessNudge: boolean; assessDue: boolean; targetUsed: string | null }

export interface ProctorAssessment { objectives: ProctorObjective[]; state: ProctorState }

// The courses whose Proctor runs in the app. PHIL 705 and the language courses
// keep their own chat on the Academy page.
export const NATIVE_PROCTOR_COURSES = new Set([
  'phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-706', 'phil-707', 'phil-801',
]);

const proctorPath = (courseId: string, sessionId: number) =>
  `/courses/${encodeURIComponent(courseId)}/sessions/${sessionId}/proctor`;

export function getAcademyProctor(courseId: string, sessionId: number): Promise<AcademyProctor> {
  return academyGet<AcademyProctor>(proctorPath(courseId, sessionId));
}

export function sendProctorMessage(
  courseId: string, sessionId: number, message: string, state: ProctorState,
): Promise<ProctorReply> {
  return academyRequest<ProctorReply>(proctorPath(courseId, sessionId), { method: 'POST', body: { message, state } });
}

export function assessProctor(courseId: string, sessionId: number, state: ProctorState): Promise<ProctorAssessment> {
  return academyRequest<ProctorAssessment>(proctorPath(courseId, sessionId), { method: 'POST', body: { action: 'assess', state } });
}

// The between-turn state, kept on this device so that reopening a seminar
// does not run an assessment the student already had.
const proctorStateKey = (userId: string, courseId: string, sessionId: number) =>
  `academy:native:proctor-state:${userId}:${courseId}:${sessionId}`;

export async function loadProctorState(courseId: string, sessionId: number): Promise<ProctorState> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return EMPTY_PROCTOR_STATE;
  try {
    const raw = await AsyncStorage.getItem(proctorStateKey(session.user.id, courseId, sessionId));
    const parsed = raw ? (JSON.parse(raw) as Partial<ProctorState>) : null;
    return parsed && typeof parsed === 'object' ? { ...EMPTY_PROCTOR_STATE, ...parsed } : EMPTY_PROCTOR_STATE;
  } catch {
    return EMPTY_PROCTOR_STATE;
  }
}

export async function saveProctorState(courseId: string, sessionId: number, state: ProctorState): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;
  try {
    await AsyncStorage.setItem(proctorStateKey(session.user.id, courseId, sessionId), JSON.stringify(state));
  } catch {}
}

// ── The Lexicon ──────────────────────────────────────────────────────────────

export interface LexiconTerm {
  id: string;
  greek: string;
  transliteration: string;
  pronunciation: string;
  partOfSpeech: string;
  literalMeaning: string;
  stoicMeaning: string;
  translationNote: string | null;
  relatedTerms: string[];
}

// The lexicon changes only with a site deploy, so one copy per app session.
let lexiconCache: Promise<Record<string, LexiconTerm>> | null = null;

export function getAcademyLexicon(): Promise<Record<string, LexiconTerm>> {
  if (!lexiconCache) {
    lexiconCache = academyGet<{ terms: LexiconTerm[] }>('/lexicon')
      .then(({ terms }) => Object.fromEntries(terms.map(t => [t.id, t])))
      .catch(err => { lexiconCache = null; throw err; });
  }
  return lexiconCache;
}

// ── Seminar Track courses ────────────────────────────────────────────────────
// Seminars (sem-NNN) are built in the database, unit by unit. The Academy
// site reads them as the web classroom does; their quiz and Proctor use the
// course routes above, with the unit number as the session number.

export const isSeminarCourse = (courseId: string) => /^sem-\d+$/.test(courseId);

export interface AcademySeminarUnitSummary { number: number; title: string; objectives: string[]; questionCount: number; draft: boolean }

export interface AcademySeminar {
  admin: boolean;
  // book: the work the units follow, for "Your copy" (lib/seminarBook.ts); absent from older sites.
  course: { id: string; code: string; title: string; subtitle: string | null; description: string | null; counterposition: boolean; draft: boolean; book?: TrackedWork | null };
  units: AcademySeminarUnitSummary[];
}

/**
 * Where an assigned reading opens: a corpus passage in the Library reader
 * (the chunk it starts in and the cited words to land on), or a scholarship
 * page on the open web.
 */
export type AcademyReadingLink =
  | { kind: 'library'; author: string; work: string; chunk: string | null; quote: string | null }
  | { kind: 'web'; url: string };

/** The Library reader route for a corpus passage. */
export function libraryReaderRoute(l: { author?: string; work?: string; chunk?: string | null; quote?: string | null }) {
  const params: Record<string, string> = {};
  if (l.author) params.author = l.author;
  if (l.work) params.work = l.work;
  if (l.chunk) params.chunk = l.chunk;
  if (l.quote) params.q = l.quote;
  return { pathname: '/library/reader' as const, params };
}

export interface AcademySeminarReading {
  id: string;
  role: string;
  author: string;
  work: string;
  locator: string;
  access: 'full' | 'own';
  /** The publisher's page for a book read from your own copy (absent from older servers). */
  bookUrl?: string | null;
  guide: string | null;
  passages: { id: string; label: string | null; text: string }[];
}

export interface AcademySeminarTurn { n: number; speaker: string; tutor: boolean; segment: string; text: string; cites: string[] }

export interface AcademySeminarUnit {
  unit: { number: number; title: string; objectives: string[]; keyConcepts: string[] };
  readings: AcademySeminarReading[];
  // version: absent from older sites.
  transcript: { version?: number | null; wordCount: number; minutes: number; turns: AcademySeminarTurn[] } | null;
  quiz: { count: number };
}

export function getAcademySeminar(courseId: string): Promise<AcademySeminar> {
  return academyGet<AcademySeminar>(`/seminars/${encodeURIComponent(courseId)}`);
}

export function getAcademySeminarUnit(courseId: string, unit: number): Promise<AcademySeminarUnit> {
  return academyGet<AcademySeminarUnit>(`/seminars/${encodeURIComponent(courseId)}/units/${unit}`);
}

// ── Replies to the seminar dialogue ─────────────────────────────────────────
// A member's reply under a line of a unit's dialogue, and the Tutor's answer
// (seminar_dialogue_replies, through the Academy's replies route, which asks
// the Tutor on the Proctor's model route). The web classroom shows the same.

export interface SeminarDialogueReply { id: string; afterTurn: number; body: string; tutorReply: string | null; createdAt: string }

/** The longest reply the route takes. */
export const SEMINAR_REPLY_MAX = 2000;

const repliesPath = (courseId: string, unit: number) => `/seminars/${encodeURIComponent(courseId)}/units/${unit}/replies`;

export async function getSeminarReplies(courseId: string, unit: number): Promise<SeminarDialogueReply[]> {
  const r = await academyGet<{ replies?: SeminarDialogueReply[] }>(repliesPath(courseId, unit));
  return r.replies ?? [];
}

/**
 * Saves a reply under a line and waits for the Tutor. The route answers 502
 * with the saved reply when the Tutor could not answer: that comes back as
 * { reply, error } so the reply still shows, with a way to ask again.
 */
export async function sendSeminarReply(
  courseId: string, unit: number, body: { afterTurn: number; body: string } | { retryId: string },
): Promise<{ reply: SeminarDialogueReply | null; error: string | null }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { reply: null, error: 'Sign in to open the Academy.' };
  try {
    const res = await fetch(`${ACADEMY_ORIGIN}/api/app/academy${repliesPath(courseId, unit)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}`, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    const reply = data?.reply && typeof data.reply.id === 'string' ? data.reply as SeminarDialogueReply : null;
    const error = res.ok ? null : (typeof data?.error === 'string' ? data.error : 'Your reply could not be sent.');
    return { reply, error };
  } catch {
    return { reply: null, error: 'The Academy could not be reached. Check your connection.' };
  }
}

export async function removeSeminarReply(courseId: string, unit: number, id: string): Promise<void> {
  await academyRequest(`${repliesPath(courseId, unit)}?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** Unit N opens when unit N-1 is passed; a unit with no questions does not gate. The admin sees all. */
export function seminarUnitLocked(
  units: AcademySeminarUnitSummary[], n: number, progress: Record<number, SessionStanding>, admin: boolean,
): boolean {
  const i = units.findIndex(u => u.number === n);
  const prev = i > 0 ? units[i - 1] : null;
  return !admin && !!prev && prev.questionCount > 0 && progress[prev.number]?.status !== 'passed';
}

const ROMAN: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export function toRoman(n: number): string {
  let out = '';
  for (const [v, r] of ROMAN) while (n >= v) { out += r; n -= v; }
  return out;
}
