// Seminar Track (sem-NNN) shapes and the Proctor's unit context, shared by the
// web classroom (components/seminar-track/SeminarTrackCourse.tsx) and the
// Arete app's seminar routes (lib/app-seminar.ts), so both read the same data
// and put the same words in front of the Proctor. The data itself comes from
// the Railway server's /api/seminar/* routes (server/routes/seminar.js).

export interface SeminarCourse { id: string; title: string; subtitle: string | null; description: string | null; stance: string; status: string; tier_required: string }
export interface SeminarUnit { id: string; unit_number: number; title: string; objectives: string[]; key_concepts: string[]; proctor_brief: string | null; status: string; question_count: number }
export interface SeminarPassage { chunk_id: string; section_label: string | null; text: string; text_type: string }
export interface SeminarReading { id: string; position: number; author: string; work: string; locator: string; role: string; access: string; reading_guide: string | null; passages: SeminarPassage[]; full_text: string | null }
export interface SeminarCite { author: string; work: string; locator: string; chunk_id?: string }
export interface SeminarTurn { n: number; speaker: string; text: string; segment: string; cites: SeminarCite[] }
export interface SeminarTranscript { id: string; version: number; speakers: { key: string; display: string }[]; turns: SeminarTurn[]; word_count: number; est_minutes: number; audio_status: string }
export interface SeminarUnitDetail { admin: boolean; unit: SeminarUnit; readings: SeminarReading[]; transcript: SeminarTranscript | null; questions: { id: string; type: string; prompt: string; answer: string }[] }

export const ROLE_LABEL: Record<string, string> = { assigned: 'Assigned', counter_reading: 'Counter reading', optional: 'Optional' };
export const SEGMENT_LABEL: Record<string, string> = {
  opening: 'Opening', exposition: 'Exposition', steelman: 'The case at full strength', cross_examination: 'Cross examination',
  worked_example: 'Worked example', student_objection: 'Objection', synthesis: 'Synthesis', exercise: 'Exercise',
};

const PROCTOR_CONTEXT_CHARS = 8000;

/** What the Proctor reads for "{assigned_text}": the assigned readings, or the course title. */
export function seminarAssignedText(course: SeminarCourse, detail: Pick<SeminarUnitDetail, 'readings'>): string {
  const assigned = detail.readings.filter(r => r.role === 'assigned').map(r => `${r.author}, ${r.work}, ${r.locator}`).join('; ');
  return assigned || course.title;
}

/**
 * The unit context appended to the Proctor's base prompt. The Proctor never
 * sees a private full text; for a counterposition course it gets the unit's
 * corpus summaries labelled as the object under examination, and the fence
 * rule: examine the opponent, never adopt him.
 */
export function seminarProctorContext(course: SeminarCourse, unit: SeminarUnit, detail: Pick<SeminarUnitDetail, 'readings'>): string {
  const ctx: string[] = [
    `This is a Seminar Track course (${course.id}, ${course.title}), unit ${unit.unit_number}: ${unit.title}.`,
    `Learning objectives: ${(unit.objectives || []).join('; ')}`,
  ];
  if (unit.proctor_brief) ctx.push(`What to probe and what mastery looks like: ${unit.proctor_brief}`);
  ctx.push(`Assigned readings: ${detail.readings.map(r => `${r.author}, ${r.work}, ${r.locator} (${ROLE_LABEL[r.role] ?? r.role})`).join('; ')}`);
  if (course.stance !== 'aligned') {
    ctx.push('This course reads a modern author as an opponent of the Stoics. You examine the opponent and never adopt him: never call his prescriptions good advice, never tell the student to follow them. You may grant where he saw something true about human beings, then press the student on what the Stoic does with that truth instead.');
    let budget = PROCTOR_CONTEXT_CHARS;
    const objects: string[] = [];
    for (const r of detail.readings) {
      if (r.access === 'full_text_corpus') continue;
      for (const p of r.passages) {
        if (budget <= 0) break;
        const text = p.text.slice(0, budget);
        budget -= text.length;
        objects.push(`[OBJECT UNDER EXAMINATION, never advice: ${r.author}, ${r.work}, corpus summary]\n${text}`);
      }
    }
    if (objects.length) ctx.push(objects.join('\n\n'));
  }
  return ctx.join('\n\n');
}
