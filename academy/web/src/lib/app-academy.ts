// The Academy for the Arete phone app's native screens.
//
// The course text lives in src/data/*, written for the web course page, and
// each course has its own session shape. This module turns those shapes into
// one plain lesson the app can render (AppLesson), and lists the catalog with
// the per-session quiz flags the app needs to apply the completion gate. The
// web page and the app therefore read the same text: an edit to a data file
// reaches the app with the next site deploy, no app update needed.
//
// Served by /api/app/academy/* (bearer-authenticated, see app-academy-auth).
// Quiz answers are never included: phase one sends only how many questions a
// session has and their kinds, and the quiz itself is taken on the web page.

import { PHIL_CURRICULUM, PARALLEL_CURRICULUM, OPEN_ACCESS_COURSES, type CurriculumCourse } from '@/data/curriculum';
import { COURSE_CONTENT } from '@/data/courseLanding';
import { CATALOG_COURSES } from '@/data/catalog';
import { courseTrack, type CourseTrack } from '@/data/course-groups';
import { SEMINARS } from '@/data/seminars';
import { GREK_101_SESSIONS, type LanguageSession } from '@/data/grek101';
import { GREK_201_SESSIONS } from '@/data/grek201';
import { LATN_101_SESSIONS, type LatinSession } from '@/data/latn101';
import { LATN_201_SESSIONS } from '@/data/latn201';
import { PHIL_701_SESSIONS, phil701ToLesson } from '@/data/phil701';
import { PHIL_702_SESSIONS, phil702ToLesson, type Phil702Session } from '@/data/phil702';
import { PHIL_703_SESSIONS } from '@/data/phil703';
import { PHIL_704_SESSIONS } from '@/data/phil704';
import { PHIL_705_SESSIONS, PHIL_705_BLOCKS, phil705ToLesson } from '@/data/phil705';
import { PHIL_706_SESSIONS } from '@/data/phil706';
import { PHIL_707_SESSIONS } from '@/data/phil707';
import { PHIL_801_SESSIONS, type Phil801Session } from '@/data/phil801';
import { PHIL702_READING, type ReadingItem } from '@/data/phil702_reading';
import { PHIL703_READING } from '@/data/phil703_reading';
import { PHIL704_READING } from '@/data/phil704_reading';
import { PHIL706_READING } from '@/data/phil706_reading';
import { PHIL707_READING } from '@/data/phil707_reading';
import { PHIL801_READING } from '@/data/phil801_reading';
import { readingLink, type ReadingLink } from '@/data/reading-links';
import { workedCase } from '@/data/worked-cases';

// ── Shapes sent to the app ───────────────────────────────────────────────────

export interface AppTable { title: string; headers: string[]; rows: string[][] }

export interface AppLessonPart {
  heading: string;
  /** Paragraphs, in order. */
  paragraphs: string[];
  tables: AppTable[];
  callout: { label: string | null; text: string } | null;
}

export interface AppLesson {
  courseId: string;
  courseCode: string;
  sessionId: number;
  title: string;
  subtitle: string | null;
  /** A block heading, for courses that group sessions (PHIL 705). */
  block: string | null;
  milestone: boolean;
  quote: { text: string; source: string } | null;
  videoUrl: string | null;
  briefing: {
    problem: string | null;
    whyItMatters: string | null;
    watchFor: string[];
    yourTask: string | null;
  } | null;
  objectives: string[];
  /** A passage in Greek or Latin the session builds toward. */
  targetText: string | null;
  parts: AppLessonPart[];
  vocabulary: { term: string; pronunciation: string | null; english: string }[];
  exercises: { label: string; prompt: string; answer: string | null }[];
  /**
   * link: where the reading opens. A corpus text opens in the app's Library
   * reader at the passage; scholarship opens its publisher or DOI page. Absent
   * for readings the Academy cannot open (books outside the corpus, the
   * student's own work). Older app builds ignore it.
   */
  readings: { source: string; passage: string | null; note: string | null; link: ReadingLink | null }[];
  /**
   * The corpus passages a session's prose cites, for sessions rewritten from
   * the corpus (academy/course-deepening). Each opens in the Library reader.
   * Empty for hand-written sessions; older app builds ignore it.
   */
  sources: { label: string; link: ReadingLink }[];
  prompt: string | null;
  practice: { coreIdea: string; assignment: string; duration: string; terms: string | null } | null;
  quiz: { count: number; kinds: ('open' | 'mc' | 'msq')[] };
  /** A session still awaiting its source document. */
  preparing: boolean;
  /** The same session on the Academy site, for the quiz and the Proctor. */
  webPath: string;
}

export interface AppCatalogCourse {
  id: string;
  code: string;
  title: string;
  description: string;
  term: string;
  track: CourseTrack;
  /** Free members may open it. */
  openAccess: boolean;
  /** Sessions gate on the previous quiz (the PHIL sequence and PHIL 705). */
  gated: boolean;
  /** False for courses the app cannot show natively yet (the Seminar Track). */
  native: boolean;
  sessions: { id: number; title: string; hasQuiz: boolean; block: string | null }[];
}

// ── Catalog ──────────────────────────────────────────────────────────────────

export function appCatalog(): AppCatalogCourse[] {
  const curriculum = new Map<string, CurriculumCourse>([...PHIL_CURRICULUM, ...PARALLEL_CURRICULUM].map(c => [c.id, c]));
  // Program order and catalog copy come from the web Course Catalog's list;
  // sessions and quiz flags from the curriculum manifest.
  return CATALOG_COURSES.flatMap(course => {
    const c = curriculum.get(course.id);
    if (!c) return [];
    const blocks = c.id === 'phil-705'
      ? new Map(PHIL_705_SESSIONS.map(s => [s.id, PHIL_705_BLOCKS[s.block] ?? s.block]))
      : null;
    return [{
      id: c.id,
      code: course.code,
      title: course.title,
      description: course.description,
      term: course.term,
      track: courseTrack(c.id),
      openAccess: OPEN_ACCESS_COURSES.has(c.id),
      // The language tracks are open within a course; every PHIL course,
      // 705 included, opens session N once N-1's quiz is passed.
      gated: courseTrack(c.id) !== 'language',
      native: true,
      sessions: c.sessions.map(s => ({ id: s.id, title: s.title, hasQuiz: s.hasQuiz, block: blocks?.get(s.id) ?? null })),
    }];
  });
}

/** Courses a member at this standing may open. */
export function canOpenCourse(courseId: string, standing: { isPremium: boolean; isAdmin: boolean }): boolean {
  return standing.isAdmin || standing.isPremium || OPEN_ACCESS_COURSES.has(courseId);
}

// ── Lessons ──────────────────────────────────────────────────────────────────

type QuizLike = { type?: string };

function quizSummary(quiz: ReadonlyArray<QuizLike> | undefined): AppLesson['quiz'] {
  const list = quiz ?? [];
  const kinds = new Set<'open' | 'mc' | 'msq'>();
  for (const q of list) kinds.add(q.type === 'mc' ? 'mc' : q.type === 'msq' ? 'msq' : 'open');
  return { count: list.length, kinds: [...kinds] };
}

const paras = (body: string) => body.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);

function fromLessonParts(parts: Omit<LanguageSession, 'vocabulary'>['parts']): AppLessonPart[] {
  return parts.map(p => ({
    heading: p.heading,
    paragraphs: paras(p.body),
    tables: (p.paradigms ?? []).map(t => ({ title: t.title, headers: t.headers, rows: t.rows })),
    callout: p.callout ? { label: p.callout.label ?? null, text: p.callout.text } : null,
  }));
}

function readingsOf(items: ReadonlyArray<ReadingItem> | undefined): AppLesson['readings'] {
  return (items ?? []).map(r => ({ source: r.source, passage: r.passage || null, note: r.note || null, link: readingLink(r) }));
}

function practiceOf(pa: { coreIdea: string; assignment: string; duration: string; greekTerms?: string } | undefined): AppLesson['practice'] {
  return pa ? { coreIdea: pa.coreIdea, assignment: pa.assignment, duration: pa.duration, terms: pa.greekTerms ?? null } : null;
}

/**
 * A session's worked case (data/worked-cases.ts) in the shape the app already
 * shows, so it reaches the phone with no app update: the worked case as one
 * more lesson part, the half done case as an exercise whose answer is the
 * model completion, and the student's own case as an exercise with none.
 */
function addWorkedCase(lesson: AppLesson): void {
  const wc = workedCase(lesson.courseId, lesson.sessionId);
  if (!wc) return;
  const stepLines = (texts: string[], from = 0) => texts.map((t, i) => `${from + i + 1}. ${wc.steps[from + i]}: ${t}`);
  lesson.parts.push({
    heading: 'Worked case',
    paragraphs: [wc.worked.situation, ...stepLines(wc.worked.steps)],
    tables: [],
    callout: { label: 'The method', text: wc.method },
  });
  const from = wc.faded.given.length;
  lesson.exercises.push({
    label: 'Half done',
    prompt: [
      wc.faded.situation,
      ...stepLines(wc.faded.given),
      `Finish it: ${wc.steps.slice(from).map((st, i) => `${from + i + 1}. ${st}`).join('; ')}.`,
    ].join('\n'),
    answer: stepLines(wc.faded.answer, from).join('\n'),
  });
  lesson.exercises.push({
    label: 'Your own case',
    prompt: `${wc.own}\nSteps: ${wc.steps.map((st, i) => `${i + 1}. ${st}`).join('; ')}.`,
    answer: null,
  });
}

const webPathFor = (courseId: string, sessionId: number) => `/dashboard/courses/${courseId}?session=${sessionId}`;

function base(courseId: string, sessionId: number, title: string): AppLesson {
  const code = [...PHIL_CURRICULUM, ...PARALLEL_CURRICULUM].find(c => c.id === courseId)?.code ?? courseId.toUpperCase();
  return {
    courseId, courseCode: code, sessionId, title,
    subtitle: null, block: null, milestone: false, quote: null, videoUrl: null, briefing: null,
    objectives: [], targetText: null, parts: [], vocabulary: [], exercises: [], readings: [], sources: [],
    prompt: null, practice: null, quiz: { count: 0, kinds: [] }, preparing: false,
    webPath: webPathFor(courseId, sessionId),
  };
}

// PHIL 701 Session 1: the landing card plus its seminar briefing. The lecture
// video is the one the web course page embeds for this session.
const PHIL_701_S1_VIDEO = 'https://www.youtube.com/watch?v=yF-C2DBB5Jg';

function phil701Session1(): AppLesson {
  const landing = COURSE_CONTENT['phil-701'].sessions[1];
  const brief = SEMINARS['phil-701']?.[0];
  const title = PHIL_CURRICULUM.find(c => c.id === 'phil-701')?.sessions.find(x => x.id === 1)?.title ?? 'What is Philosophy For?';
  const lesson = base('phil-701', 1, title);
  lesson.quote = { text: landing.quote, source: landing.quoteSource.replace(/^[—–-]\s*/, '') };
  lesson.videoUrl = PHIL_701_S1_VIDEO;
  lesson.briefing = brief ? {
    problem: brief.problem, whyItMatters: brief.whyItMatters, watchFor: brief.watchFor, yourTask: brief.yourTask,
  } : null;
  lesson.parts = [{ heading: 'Introduction', paragraphs: landing.intro, tables: [], callout: null }];
  lesson.readings = readingsOf(brief?.requiredReading);
  lesson.prompt = landing.prompt;
  lesson.practice = practiceOf(landing.practiceAssignment);
  return lesson;
}

// PHIL 702, 703, 704, 706, 707 and 801 share the Phil702Session shape.
export const PHIL_702_SHAPE: Record<string, { sessions: ReadonlyArray<Phil702Session>; reading: Record<number, ReadingItem[]> }> = {
  'phil-702': { sessions: PHIL_702_SESSIONS, reading: PHIL702_READING },
  'phil-703': { sessions: PHIL_703_SESSIONS, reading: PHIL703_READING },
  'phil-704': { sessions: PHIL_704_SESSIONS, reading: PHIL704_READING },
  'phil-706': { sessions: PHIL_706_SESSIONS, reading: PHIL706_READING },
  'phil-707': { sessions: PHIL_707_SESSIONS, reading: PHIL707_READING },
  'phil-801': { sessions: PHIL_801_SESSIONS, reading: PHIL801_READING },
};

export const LANGUAGE_SESSIONS: Record<string, ReadonlyArray<LanguageSession | LatinSession>> = {
  'grek-101': GREK_101_SESSIONS,
  'grek-201': GREK_201_SESSIONS,
  'latn-101': LATN_101_SESSIONS,
  'latn-201': LATN_201_SESSIONS,
};

/** The lesson for one session, or null when the course or session does not exist. */
export function appLesson(courseId: string, sessionId: number): AppLesson | null {
  if (courseId === 'phil-701') {
    if (sessionId === 1) return phil701Session1();
    const s = PHIL_701_SESSIONS.find(x => x.id === sessionId);
    if (!s) return null;
    const l = phil701ToLesson(s);
    const lesson = base(courseId, s.id, s.title);
    lesson.subtitle = s.subtitle || null;
    lesson.milestone = !!s.isSeminar;
    lesson.briefing = {
      problem: s.preSeminarBriefing.problem,
      whyItMatters: s.preSeminarBriefing.whyItMatters,
      watchFor: s.preSeminarBriefing.whatToWatchFor.split('\n\n').filter(Boolean),
      yourTask: s.preSeminarBriefing.yourTask,
    };
    lesson.parts = fromLessonParts(l.parts);
    lesson.sources = (s.sources ?? []).map(src => ({
      label: src.label,
      link: { kind: 'library' as const, author: src.author, work: src.work, chunk: src.chunk, quote: null },
    }));
    lesson.exercises = l.exercises.map(e => ({ label: e.number, prompt: e.prompt, answer: e.answer ?? null }));
    lesson.readings = readingsOf(s.preSeminarBriefing.requiredReading);
    lesson.practice = practiceOf(s.practiceAssignment);
    lesson.quiz = quizSummary(s.quiz);
    addWorkedCase(lesson);
    return lesson;
  }

  const shared = PHIL_702_SHAPE[courseId];
  if (shared) {
    const s = shared.sessions.find(x => x.id === sessionId);
    if (!s) return null;
    const l = phil702ToLesson(s);
    const lesson = base(courseId, s.id, s.title);
    lesson.milestone = !!s.isSeminar;
    const doctoral = courseId === 'phil-801' ? (s as Phil801Session) : null;
    lesson.briefing = {
      problem: s.briefing || null,
      whyItMatters: null,
      watchFor: doctoral?.watchFor ?? [],
      yourTask: doctoral?.yourTask ?? null,
    };
    lesson.parts = fromLessonParts(l.parts);
    lesson.readings = readingsOf(shared.reading[sessionId]);
    lesson.sources = (s.sources ?? []).map(src => ({
      label: src.label,
      link: { kind: 'library' as const, author: src.author, work: src.work, chunk: src.chunk, quote: null },
    }));
    lesson.practice = practiceOf(s.practiceAssignment);
    lesson.quiz = quizSummary(s.quiz);
    addWorkedCase(lesson);
    return lesson;
  }

  if (courseId === 'phil-705') {
    const s = PHIL_705_SESSIONS.find(x => x.id === sessionId);
    if (!s) return null;
    const lesson = base(courseId, s.id, s.title);
    lesson.block = PHIL_705_BLOCKS[s.block] ?? s.block;
    lesson.milestone = !!(s.isSeminar || s.isFinalExam);
    if (s.stub) {
      lesson.preparing = true;
      return lesson;
    }
    if (s.isFinalExam) {
      lesson.parts = (s.examFormat ?? []).map(f => ({ heading: f.title, paragraphs: f.body, tables: [], callout: null }));
      return lesson;
    }
    const l = phil705ToLesson(s);
    lesson.subtitle = l.subtitle || null;
    lesson.objectives = l.objectives;
    lesson.briefing = {
      problem: s.preSeminarBriefing.problem,
      whyItMatters: s.preSeminarBriefing.whyItMatters,
      watchFor: (s.preSeminarBriefing.whatToWatchFor ?? '').split('\n\n').filter(Boolean),
      yourTask: s.preSeminarBriefing.yourTask,
    };
    lesson.parts = fromLessonParts(l.parts);
    lesson.sources = (s.sources ?? []).map(src => ({
      label: src.label,
      link: { kind: 'library' as const, author: src.author, work: src.work, chunk: src.chunk, quote: null },
    }));
    lesson.exercises = l.exercises.map(e => ({ label: e.number, prompt: e.prompt, answer: e.answer ?? null }));
    // PHIL 705 quizzes are multiple choice (A to D).
    lesson.quiz = { count: s.quiz.length, kinds: s.quiz.length > 0 ? ['mc'] : [] };
    return lesson;
  }

  const lang = LANGUAGE_SESSIONS[courseId];
  if (lang) {
    const s = lang.find(x => x.id === sessionId);
    if (!s) return null;
    const lesson = base(courseId, s.id, s.title);
    lesson.subtitle = s.subtitle || null;
    lesson.milestone = !!s.isMilestone;
    lesson.objectives = s.objectives;
    lesson.targetText = s.targetText ?? null;
    lesson.parts = fromLessonParts(s.parts);
    lesson.vocabulary = s.vocabulary.map(v =>
      'latin' in v
        ? { term: v.latin, pronunciation: v.pronunciation || null, english: v.english }
        : { term: v.greek, pronunciation: v.transliteration || null, english: v.english }
    );
    lesson.exercises = s.exercises.map(e => ({ label: e.number, prompt: e.prompt, answer: e.answer ?? null }));
    lesson.quiz = { count: s.quiz.length, kinds: s.quiz.length > 0 ? ['mc'] : [] };
    return lesson;
  }

  return null;
}
