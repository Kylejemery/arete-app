import { SEMINAR_BACKEND } from '@/lib/app-proctor';
import type { SessionQuiz } from '@/lib/app-quiz';
import { passThresholdFor } from '@/lib/quiz-scoring';
import {
  ROLE_LABEL,
  SEGMENT_LABEL,
  type SeminarCourse,
  type SeminarUnit,
  type SeminarUnitDetail,
} from '@/lib/seminar-track';
import { trackedWork } from '@/lib/seminarBook';
import { ownCopyBookUrl } from '@/data/reading-links';

// ─── Seminar Track courses for the Arete app ─────────────────────────────────
// Seminar courses (sem-NNN) live in the database and reach the web classroom
// through the Railway server's /api/seminar/* routes, which decide who may see
// what (published, within the member's standing, licence of each reading).
// The app routes ask the same routes with the member's own token, so the app
// sees exactly what the web classroom sees, and then reshape it for the phone.

export const isSeminarCourse = (courseId: string) => /^sem-\d+$/.test(courseId);

/** The member's bearer token, already checked by appCaller. */
export function bearerOf(request: Request): string {
  const header = request.headers.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

export class SeminarError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function seminarGet<T>(token: string, path: string): Promise<T> {
  if (!SEMINAR_BACKEND) throw new SeminarError(503, 'The seminar room is not configured.');
  let res: Response;
  try {
    res = await fetch(`${SEMINAR_BACKEND}/api/seminar/${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
  } catch (e) {
    console.error('[app-seminar] upstream', e);
    throw new SeminarError(502, 'The seminar room could not be reached.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 403) throw new SeminarError(403, 'This seminar is not open to you yet.');
    if (res.status === 404) throw new SeminarError(404, 'No such seminar.');
    if (res.status === 401) throw new SeminarError(401, 'Sign in to open the Academy.');
    throw new SeminarError(502, 'The seminar room could not be reached.');
  }
  return data as T;
}

export interface SeminarCourseView { admin: boolean; course: SeminarCourse; units: SeminarUnit[] }

export function seminarCourse(token: string, courseId: string): Promise<SeminarCourseView> {
  return seminarGet<SeminarCourseView>(token, `courses/${encodeURIComponent(courseId)}`);
}

export interface SeminarUnitView { admin: boolean; course: SeminarCourse; units: SeminarUnit[]; unit: SeminarUnit; detail: SeminarUnitDetail }

/** One unit by its number, as the classroom opens it. */
export async function seminarUnit(token: string, courseId: string, n: number): Promise<SeminarUnitView> {
  const view = await seminarCourse(token, courseId);
  const unit = view.units.find(u => u.unit_number === n);
  if (!unit) throw new SeminarError(404, 'No such unit.');
  const detail = await seminarGet<SeminarUnitDetail>(token, `units/${encodeURIComponent(unit.id)}`);
  return { ...view, unit, detail };
}

export const seminarCode = (courseId: string) => courseId.toUpperCase().replace('-', ' ');

// ── Shapes for the app ───────────────────────────────────────────────────────

export function appSeminarCourse(view: SeminarCourseView) {
  const { course, units, admin } = view;
  return {
    admin,
    course: {
      id: course.id,
      code: seminarCode(course.id),
      title: course.title,
      subtitle: course.subtitle,
      description: course.description,
      counterposition: course.stance !== 'aligned',
      draft: course.status !== 'published',
      // The book the units follow, for the phone's "Your copy" (lib/seminarBook.ts).
      book: trackedWork(course.source_works),
    },
    units: units.map(u => ({
      number: u.unit_number,
      title: u.title,
      objectives: u.objectives ?? [],
      questionCount: u.question_count ?? 0,
      draft: u.status !== 'published',
    })),
  };
}

/**
 * One unit for the app's reader. The admin's private full text of an own-copy
 * reading stays on the web classroom; the app never carries it.
 */
export function appSeminarUnit(view: SeminarUnitView) {
  const { unit, detail } = view;
  const t = detail.transcript;
  const name = (k: string) => t?.speakers?.find(s => s.key === k)?.display ?? (k === 'tutor' ? 'Tutor' : 'Student');
  return {
    unit: {
      number: unit.unit_number,
      title: unit.title,
      objectives: unit.objectives ?? [],
      keyConcepts: unit.key_concepts ?? [],
    },
    readings: detail.readings.map(r => ({
      id: r.id,
      role: ROLE_LABEL[r.role] ?? r.role,
      author: r.author,
      work: r.work,
      locator: r.locator,
      // full: the public domain text is printed; own: read from your own copy,
      // with the corpus summary to hand.
      access: r.access === 'full_text_corpus' ? 'full' as const : 'own' as const,
      // The publisher's page for a book read from your own copy.
      bookUrl: r.access === 'own_copy' ? ownCopyBookUrl(r) : null,
      guide: r.reading_guide,
      passages: r.passages.map(p => ({ id: p.chunk_id, label: p.section_label, text: p.text })),
    })),
    transcript: t
      ? {
          // Which version of the dialogue the turn numbers belong to, for the
          // member's place (seminar_dialogue_places).
          version: t.version ?? null,
          wordCount: t.word_count,
          minutes: t.est_minutes,
          turns: t.turns.map(x => ({
            n: x.n,
            speaker: name(x.speaker),
            tutor: x.speaker === 'tutor',
            segment: SEGMENT_LABEL[x.segment] ?? x.segment,
            text: x.text,
            cites: (x.cites ?? []).map(c => `${c.author}, ${c.work}${c.locator ? `, ${c.locator}` : ''}`),
          })),
        }
      : null,
    quiz: { count: detail.questions.length },
  };
}

export function seminarErrorResponse(e: unknown): Response | null {
  if (e instanceof SeminarError) return Response.json({ error: e.message }, { status: e.status });
  return null;
}

/** A unit's quiz as the app quiz route grades it: written answers, graded by the Proctor, as StudentQuiz does on the web. */
export function seminarQuiz(courseId: string, questions: SeminarUnitDetail['questions']): SessionQuiz | null {
  if (questions.length === 0) return null;
  return {
    style: 'proctor',
    passMark: passThresholdFor(courseId),
    questions: questions.map(q => ({ question: q.prompt, answer: q.answer })),
  };
}
