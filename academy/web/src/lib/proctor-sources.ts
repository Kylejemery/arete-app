import { PHIL_701_SESSIONS } from '@/data/phil701';
import { workedCaseSituations } from '@/data/worked-cases';
import { appLesson, PHIL_702_SHAPE } from '@/lib/app-academy';
import { ladderPointers } from '@/lib/proctor-ladder-store';
import type { LadderPointers } from '@/lib/proctor-ladder';
import type { PracticeAssignment } from '@/lib/proctor-methods';

// What the Socratic Proctor's teaching methods read from a session's lesson,
// for every course with a Proctor thread, in one place for the web course
// page and the Arete app's Proctor route.

/** The lesson parts and required reading the stuck student ladder may send the student to. */
export function sessionPointers(courseId: string, sessionId: number): LadderPointers {
  if (courseId === 'phil-701') return ladderPointers(PHIL_701_SESSIONS.find(s => s.id === sessionId));
  const shared = PHIL_702_SHAPE[courseId];
  const s = shared?.sessions.find(x => x.id === sessionId);
  if (!shared || !s) return { parts: [], readings: [] };
  return ladderPointers({ parts: s.parts, preSeminarBriefing: { requiredReading: shared.reading[sessionId] ?? [] } });
}

/** The practice assignment that ended a session, or null when it has none. */
export function sessionPractice(courseId: string, sessionId: number): PracticeAssignment | null {
  if (sessionId < 1) return null;
  const practice = appLesson(courseId, sessionId)?.practice;
  return practice ? { coreIdea: practice.coreIdea, assignment: practice.assignment } : null;
}

/** The cases a session's lesson works in full. */
export function sessionWorkedCases(courseId: string, sessionId: number): string[] {
  return workedCaseSituations(courseId, sessionId);
}
