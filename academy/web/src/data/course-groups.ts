// How the Academy's courses are grouped wherever they are listed: the web
// Course Catalog (app/dashboard/courses), the dashboard, and the Arete app's
// Courses screen, which receives these groups from /api/app/academy/catalog.
//
// Two groups. "Stoic courses" is the program itself: the PHIL sequence, logic,
// and Greek and Latin. "Reading deeply" holds the book seminars, each built
// around one book the member reads from their own copy. They sit a little
// apart from the Stoic program.
//
// A course's place follows from its track, and its track follows from its id,
// so nothing here names a book seminar: every Seminar Track course (sem-NNN,
// a row in seminar_courses) is in "Reading deeply" the moment it is published.
// To rename a group or move a track, edit this file only; the app picks the
// change up with the next site deploy.

export type CourseTrack = 'core' | 'logic' | 'language' | 'seminar';

export interface CourseSection {
  /** A sub-heading inside the group. Empty when the group needs none. */
  title: string;
  tracks: CourseTrack[];
}

export interface CourseGroup {
  id: 'stoic' | 'reading-deeply';
  title: string;
  /** One line under the heading saying what the group is. */
  note: string;
  sections: CourseSection[];
}

export const COURSE_GROUPS: CourseGroup[] = [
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

/** The label a book seminar carries on a course card. */
export const BOOK_SEMINAR_LABEL = 'Book seminar';

const LANGUAGE = new Set(['grek-101', 'latn-101', 'grek-201', 'latn-201']);
const LOGIC = new Set(['phil-705', 'phil-801']);

export const isSeminarTrackId = (courseId: string) => /^sem-\d+$/.test(courseId);

/** The track of a course, from its id. */
export function courseTrack(courseId: string): CourseTrack {
  if (isSeminarTrackId(courseId)) return 'seminar';
  if (LANGUAGE.has(courseId)) return 'language';
  if (LOGIC.has(courseId)) return 'logic';
  return 'core';
}

/** The term line of a Seminar Track course: the admin also sees drafts. */
export const seminarTerm = (status: string) =>
  status === 'published' ? BOOK_SEMINAR_LABEL : `${BOOK_SEMINAR_LABEL} · ${status}`;

export interface GroupedSection<T> { title: string; courses: T[] }
export interface GroupedCourses<T> { group: CourseGroup; sections: GroupedSection<T>[] }

/**
 * Courses sorted into the groups above, each list keeping the order it came
 * in. Empty sections and empty groups are left out, so a member who cannot
 * see any book seminar sees no "Reading deeply" heading.
 */
export function groupCourses<T extends { id: string }>(courses: T[]): GroupedCourses<T>[] {
  return COURSE_GROUPS
    .map(group => ({
      group,
      sections: group.sections
        .map(section => ({
          title: section.title,
          courses: courses.filter(c => section.tracks.includes(courseTrack(c.id))),
        }))
        .filter(section => section.courses.length > 0),
    }))
    .filter(g => g.sections.length > 0);
}
