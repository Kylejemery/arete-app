// How the Courses screen groups the Academy's catalog.
//
// Two groups: the Stoic courses (the sequence, logic, the languages) and, a
// little apart, "Reading deeply", the book seminars. The Academy site sends
// the groups with the catalog (academy/web/src/data/course-groups.ts), so a
// group can be renamed or a track moved with a site deploy and no app update.
// The copy below is what the app falls back on; server/tests/
// course-groups.test.js fails if the two drift apart.
//
// No imports that run: the tests load this file directly.

export type AcademyTrack = 'core' | 'logic' | 'language' | 'seminar';

export interface AcademyCourseGroup {
  id: string;
  title: string;
  /** One line under the heading saying what the group is. */
  note: string;
  /** A sub-heading (empty for none) and the tracks listed under it. */
  sections: { title: string; tracks: AcademyTrack[] }[];
}

export const DEFAULT_COURSE_GROUPS: AcademyCourseGroup[] = [
  {
    id: 'stoic',
    title: 'Stoic courses',
    note: 'The Stoic program in the primary texts, with logic and the two languages beside it.',
    sections: [
      { title: 'The doctoral sequence', tracks: ['core'] },
      { title: 'Logic', tracks: ['logic'] },
      { title: 'Languages', tracks: ['language'] },
    ],
  },
  {
    id: 'reading-deeply',
    title: 'Reading deeply',
    note: 'One book at a time, read slowly from your own copy and argued through unit by unit, with the Stoics beside it.',
    sections: [
      { title: '', tracks: ['seminar'] },
    ],
  },
];

const TRACKS: AcademyTrack[] = ['core', 'logic', 'language', 'seminar'];

export interface AcademyGroupedCourses<T> {
  id: string;
  title: string;
  note: string;
  sections: { title: string; courses: T[] }[];
}

function wellFormed(groups: unknown): groups is AcademyCourseGroup[] {
  return Array.isArray(groups) && groups.length > 0 && groups.every(g =>
    g && typeof g.id === 'string' && typeof g.title === 'string' && Array.isArray(g.sections)
    && g.sections.every((sec: unknown) => {
      const s = sec as { title?: unknown; tracks?: unknown } | null;
      return !!s && typeof s.title === 'string' && Array.isArray(s.tracks);
    }));
}

/**
 * The catalog sorted into its groups, each list in catalog order, with empty
 * sections and groups left out. Uses the site's groups when they are well
 * formed and cover every track, else the built-in ones, so a course can
 * never drop off the screen because of a missing or partial grouping.
 */
export function groupAcademyCourses<T extends { track: AcademyTrack }>(
  courses: T[],
  sent?: unknown,
): AcademyGroupedCourses<T>[] {
  const covered = new Set<string>(wellFormed(sent) ? sent.flatMap(g => g.sections.flatMap(sec => sec.tracks)) : []);
  const groups = wellFormed(sent) && TRACKS.every(t => covered.has(t)) ? sent : DEFAULT_COURSE_GROUPS;
  return groups
    .map(g => ({
      id: g.id,
      title: g.title,
      note: typeof g.note === 'string' ? g.note : '',
      sections: g.sections
        .map(sec => ({ title: sec.title, courses: courses.filter(c => sec.tracks.includes(c.track)) }))
        .filter(sec => sec.courses.length > 0),
    }))
    .filter(g => g.sections.length > 0);
}
