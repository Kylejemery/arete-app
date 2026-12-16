import { appCaller, appError } from '@/lib/app-academy-auth';
import { appCatalog, canOpenCourse, type AppCatalogCourse } from '@/lib/app-academy';
import { COURSE_GROUPS, seminarTerm } from '@/data/course-groups';
import type { Tier } from '@/types';

// GET /api/app/academy/catalog — the course list for the app's native
// Academy, with the member's standing. Bearer-authenticated (see
// lib/app-academy-auth.ts).

export const dynamic = 'force-dynamic';

const TIER_RANK: Record<Tier, number> = { auditor: 0, scholar: 1, fellow: 2 };

interface SeminarCourseRow {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  tier_required: Tier;
  status: string;
}

export async function GET(request: Request) {
  try {
    const caller = await appCaller(request);
    // Admins open everything; otherwise the fixed courses follow the web
    // catalog's rule (PHIL 701 free, the rest Premium) and a seminar its own
    // tier_required.
    const standingRank = caller.isAdmin ? 2 : caller.tier === 'pro' ? 2 : caller.tier === 'premium' ? 1 : 0;
    const courses = appCatalog().map(c => ({
      ...c,
      canOpen: canOpenCourse(c.id, caller),
    }));

    // Seminar Track courses, the book seminars, live in the database; RLS
    // returns the published ones within the member's standing (and every
    // course to the admin). Their track stays 'seminar': the app routes on it
    // and the Cabinet's context (server/lib/member-app-context.js) filters on
    // it. The app lists them under "Reading deeply" (data/course-groups).
    const { data } = await caller.db
      .from('seminar_courses')
      .select('id, title, subtitle, description, tier_required, status')
      .order('id');
    const seminars = ((data ?? []) as SeminarCourseRow[])
      .filter(s => caller.isAdmin || s.status === 'published')
      .map((s): AppCatalogCourse & { canOpen: boolean } => {
        const rank = TIER_RANK[s.tier_required] ?? 1;
        return {
          id: s.id,
          code: s.id.toUpperCase().replace('-', ' '),
          title: s.subtitle ? `${s.title}: ${s.subtitle}` : s.title,
          description: s.description ?? '',
          term: seminarTerm(s.status),
          track: 'seminar',
          openAccess: rank === 0,
          gated: false,
          native: false,
          sessions: [],
          canOpen: caller.isAdmin || rank <= standingRank,
        };
      });

    return Response.json({
      standing: { tier: caller.tier, isPremium: caller.isPremium, isAdmin: caller.isAdmin },
      courses: [...courses, ...seminars],
      // How to group the list: headings, notes and which tracks sit under
      // each. Older app builds ignore this and use their built-in sections.
      groups: COURSE_GROUPS,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    return appError(err);
  }
}
