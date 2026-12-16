'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getEnrollment, getProfile } from '@/lib/db';
import { supabase } from '@/lib/supabase';
import { Card, CardLabel } from '@/components/ui/Card';
import Topbar from '@/components/navigation/Topbar';
import type { Course, Tier } from '@/types';
import { CATALOG_COURSES } from '@/data/catalog';
import { OPEN_ACCESS_COURSES } from '@/data/curriculum';
import { groupCourses, seminarTerm } from '@/data/course-groups';

const COURSES: Course[] = CATALOG_COURSES;

const TIER_RANK: Record<Tier, number> = { auditor: 0, scholar: 1, fellow: 2 };

// Courses open to the free standing. Everything else — PHIL 702–707, the
// logic and language tracks — is Arete Premium (tier 'scholar' and up, see
// lib/entitlement) unless the admin bypass is active.
const OPEN_ACCESS = OPEN_ACCESS_COURSES;

// Track badge by course id. PHIL 701–704 show no track badge (unchanged).
const TRACK_BADGE: Record<string, { label: string; color: string }> = {
  'phil-705': { label: 'Logic', color: '#C9A84C' },
  'phil-801': { label: 'Logic · Research', color: '#8a6a1c' },
  'grek-101': { label: 'Language', color: '#1a5c38' },
  'latn-101': { label: 'Language', color: '#4a2060' },
  'grek-201': { label: 'Language', color: '#1a5c38' },
  'latn-201': { label: 'Language', color: '#4a2060' },
};

// Seminar Track courses (sem-NNN), the book seminars, live in the database.
// RLS returns a member the published ones within their standing, and the
// admin every course. The catalog lists them under "Reading deeply", apart
// from the Stoic courses (data/course-groups).
interface SeminarCourseRow { id: string; title: string; subtitle: string | null; description: string | null; tier_required: Tier; status: string; source_works: { author: string; work: string }[] }

export default function CoursesPage() {
  const [tier, setTier] = useState<Tier>('auditor');
  const [seminars, setSeminars] = useState<SeminarCourseRow[]>([]);
  const [currentCourse, setCurrentCourse] = useState('phil-701');
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    getEnrollment().then(e => {
      if (e) { setTier(e.tier); setCurrentCourse(e.current_course); }
    });
    getProfile().then(p => setIsAdmin(p?.is_admin === true));
    supabase.from('seminar_courses').select('id, title, subtitle, description, tier_required, status, source_works').order('id')
      .then(({ data }) => setSeminars((data ?? []) as SeminarCourseRow[]));
  }, []);

  const adminBypass = isAdmin;

  // Admin bypass overrides every tier/prerequisite lock. Otherwise PHIL 701 is
  // always available and every other course requires Premium (Scholar+).
  const canAccess = (course: Course) => {
    if (adminBypass) return true;
    if (OPEN_ACCESS.has(course.id)) return true;
    const seminar = seminars.find(x => x.id === course.id);
    if (seminar) return TIER_RANK[tier] >= TIER_RANK[seminar.tier_required];
    return TIER_RANK[tier] >= 1;
  };

  const seminarCourses: Course[] = seminars.map(x => ({
    id: x.id,
    code: x.id.toUpperCase().replace('-', ' '),
    title: x.subtitle ? `${x.title}: ${x.subtitle}` : x.title,
    description: x.description ?? '',
    term: seminarTerm(x.status),
    assignedTexts: (x.source_works ?? []).map(w => ({ title: w.work, author: w.author, sourceSlug: '' })),
  }));

  return (
    <div>
      <Topbar
        title="Course Catalog"
        subtitle="Advanced Study in Stoic Philosophy — the full curriculum"
        action={isAdmin ? (
          <span className="text-[10px] font-bold tracking-widest uppercase text-academy-gold border border-academy-gold/50 rounded-full px-2.5 py-1 leading-none">
            Admin
          </span>
        ) : undefined}
      />

      <div className="space-y-12">
        {groupCourses([...COURSES, ...seminarCourses]).map(({ group, sections }, groupIndex) => (
          <section key={group.id} className={groupIndex > 0 ? 'border-t border-academy-border pt-10' : ''}>
            <h2 className="font-serif text-2xl text-academy-text">{group.title}</h2>
            <p className="text-academy-muted text-sm mt-1 mb-6 max-w-2xl">{group.note}</p>
            <div className="space-y-8">
              {sections.map((section) => (
                <div key={section.title || group.id}>
                  {section.title && (
                    <div className="flex items-center gap-4 mb-3">
                      <CardLabel>{section.title}</CardLabel>
                      <div className="flex-1 h-px bg-academy-border" />
                    </div>
                  )}
                  <div className="space-y-5">
                    {section.courses.map((course) => {
                      const accessible = canAccess(course);
                      const isCurrent = course.id === currentCourse;
                      const track = TRACK_BADGE[course.id];
                      return (
                        <Card key={course.id} gold={isCurrent} className={accessible ? '' : 'opacity-60'}>
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-2">
                                <CardLabel>{course.code}</CardLabel>
                                {isCurrent && (
                                  <span className="text-xs bg-academy-gold/20 text-academy-gold px-2 py-0.5 rounded-full border border-academy-gold/30">
                                    Current
                                  </span>
                                )}
                                {track && (
                                  <span
                                    className="text-[10px] font-bold tracking-wider uppercase text-white rounded-full px-2 py-0.5 leading-none"
                                    style={{ background: track.color }}
                                  >
                                    {track.label}
                                  </span>
                                )}
                                <span className="text-xs text-academy-muted">{course.term}</span>
                              </div>
                              <h3 className="font-serif text-xl text-academy-text mb-2">{course.title}</h3>
                              <p className="text-academy-muted text-sm leading-relaxed mb-3">{course.description}</p>
                              <div className="flex flex-wrap gap-2">
                                {course.assignedTexts.map(t => (
                                  <span key={t.title} className="text-xs border border-academy-border rounded px-2 py-1 text-academy-muted">
                                    📜 {t.title} — {t.author}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <div className="flex-shrink-0 self-start">
                              {accessible ? (
                                <Link
                                  href={`/dashboard/courses/${course.id}`}
                                  className="bg-academy-gold text-academy-bg font-semibold px-5 py-2.5 rounded-lg text-sm hover:opacity-90 transition-opacity whitespace-nowrap block"
                                >
                                  {isCurrent ? 'Enter Seminar →' : 'Open Course →'}
                                </Link>
                              ) : (
                                <div className="border border-academy-border rounded-lg px-5 py-2.5 text-sm text-academy-muted whitespace-nowrap">
                                  Scholar+ required
                                </div>
                              )}
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
