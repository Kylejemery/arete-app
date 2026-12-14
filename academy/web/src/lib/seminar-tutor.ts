// The seminar dialogue as a conversation the member can join.
//
// Every Seminar Track unit has a written dialogue between the Tutor and a
// Student (seminar_transcripts.turns). A member can reply under any line;
// the reply sits in the dialogue as a third voice and the Tutor answers it,
// in character, on the Proctor's model route (Railway /api/academy/seminar),
// with the member's own token. Shared by the replies route
// (app/api/app/academy/seminars/[courseId]/units/[unit]/replies) and both
// readers: the web classroom (components/seminar-track/SeminarTrackCourse.tsx)
// and the phone (app/seminars/[courseId]/[unit].tsx, through the route).
//
// Copyright: the modern books in a seminar (read from the member's own copy)
// are references only. The Tutor gets the Academy's own dialogue, the reading
// list and corpus summaries, never a private full text, and is told to keep
// quotation from a modern book to a few words.

import {
  seminarProctorContext,
  type SeminarCourse,
  type SeminarTranscript,
  type SeminarUnit,
  type SeminarUnitDetail,
} from '@/lib/seminar-track';

/** The longest reply a member can send. */
export const REPLY_MAX = 2000;

/** How much of the dialogue the Tutor reads around the line replied to. */
const DIALOGUE_CHARS = 16000;

/** A member's reply under one line, and the Tutor's answer, as the readers show it. */
export interface DialogueReply {
  id: string;
  afterTurn: number;
  body: string;
  tutorReply: string | null;
  createdAt: string;
}

export interface DialogueReplyRow {
  id: string;
  after_turn: number;
  body: string;
  tutor_reply: string | null;
  created_at: string;
}

export const toDialogueReply = (r: DialogueReplyRow): DialogueReply => ({
  id: r.id,
  afterTurn: r.after_turn,
  body: r.body,
  tutorReply: r.tutor_reply,
  createdAt: r.created_at,
});

export function speakerName(transcript: Pick<SeminarTranscript, 'speakers'>, key: string): string {
  return transcript.speakers?.find(s => s.key === key)?.display ?? (key === 'tutor' ? 'Tutor' : 'Student');
}

/**
 * The dialogue as the Tutor reads it: the line replied to marked, with what
 * led up to it and a few lines after, cut to a budget from the far end so the
 * line itself is always there.
 */
export function dialogueWindow(transcript: SeminarTranscript, afterTurn: number, budget = DIALOGUE_CHARS): string {
  const turns = transcript.turns;
  const at = turns.findIndex(t => t.n === afterTurn);
  if (at < 0) return '';
  const line = (i: number) => {
    const t = turns[i];
    const mark = i === at ? '>>> ' : '';
    return `${mark}${speakerName(transcript, t.speaker)}: ${t.text}`;
  };
  const after: string[] = [];
  for (let i = at + 1; i < Math.min(turns.length, at + 3); i++) after.push(line(i));
  const before: string[] = [];
  let used = line(at).length + after.reduce((n, l) => n + l.length, 0);
  for (let i = at - 1; i >= 0; i--) {
    const l = line(i);
    if (used + l.length > budget) break;
    before.unshift(l);
    used += l.length;
  }
  const cutStart = before.length < at;
  return [
    cutStart ? '[earlier lines of the dialogue left out]' : null,
    ...before,
    line(at),
    ...after,
    at + 3 < turns.length ? '[the dialogue goes on]' : null,
  ].filter(Boolean).join('\n\n');
}

/** The Tutor's system prompt for a reply under one line of a unit's dialogue. */
export function tutorSystemPrompt(
  course: SeminarCourse,
  unit: SeminarUnit,
  detail: Pick<SeminarUnitDetail, 'readings' | 'transcript'>,
  afterTurn: number,
): string {
  const transcript = detail.transcript;
  if (!transcript) throw new Error('This unit has no dialogue yet.');
  const tutor = speakerName(transcript, 'tutor');
  const student = speakerName(transcript, 'student');
  const anchor = transcript.turns.find(t => t.n === afterTurn);
  const anchorWho = anchor ? speakerName(transcript, anchor.speaker) : tutor;
  const ownCopy = detail.readings.filter(r => r.access !== 'full_text_corpus').map(r => `${r.author}, ${r.work}`);
  const books = [...new Set(ownCopy)];

  return [
    `You are ${tutor}, the Tutor in a seminar of the Arete Academy. A member is reading the written dialogue below between you and ${student}. They stopped at the line marked >>> (spoken by ${anchorWho}) and wrote a reply to it. Answer the member as the Tutor, in the same voice as the dialogue: you know the material cold, you take their point seriously, you answer what they actually said, and where it helps you end with one question that sends them back into the reading.`,
    `Speak to the member directly, as "you". Never speak as ${student} and never continue the written dialogue. If they are replying to something ${student} said, you may say where you agree or disagree with ${student} too.`,
    'Keep it short: 60 to 180 words of plain prose, written to be read on a phone. No headings, no lists, no bold. Never use an em dash or an en dash; use commas, colons, semicolons or parentheses.',
    'Ground what you say in this unit: the dialogue, the readings listed below, and any source texts given to you. Do not invent what a book says at a page or chapter; if you are not sure, say so and send the member to the reading.',
    books.length
      ? `Quotation: the member reads ${books.join('; ')} in their own copy. Those books are references only. Never quote more than about ten consecutive words from them; paraphrase in your own words and name the chapter instead. Public domain ancient texts may be quoted briefly, always attributed.`
      : 'Quotation: quote the ancient texts briefly and always attributed; never quote more than about ten consecutive words of any modern book.',
    'If the member asks about something outside this unit, answer briefly and bring them back to the reading.',
    seminarProctorContext(course, unit, detail),
    `THE DIALOGUE (unit ${unit.unit_number}):\n\n${dialogueWindow(transcript, afterTurn)}`,
  ].join('\n\n');
}

/**
 * The conversation the Tutor answers: earlier replies under the same line
 * that were answered, oldest first, then the new one.
 */
export function tutorMessages(earlier: DialogueReply[], body: string): { role: 'user' | 'assistant'; content: string }[] {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const r of earlier) {
    if (!r.tutorReply) continue;
    out.push({ role: 'user', content: r.body }, { role: 'assistant', content: r.tutorReply });
  }
  out.push({ role: 'user', content: body });
  return out;
}

/** The anchor line kept with a reply, so it still reads right if a later version renumbers the dialogue. */
export function anchorOf(transcript: SeminarTranscript, afterTurn: number): { speaker: string; excerpt: string } | null {
  const t = transcript.turns.find(x => x.n === afterTurn);
  if (!t) return null;
  return { speaker: t.speaker, excerpt: t.text.slice(0, 400) };
}

// ── Keeping the member's place ──────────────────────────────────────────────

/**
 * A member's place in one unit's dialogue (seminar_dialogue_places).
 * lastTurn is the number (n) of the line they were reading; furthestTurn is
 * how many lines in they have reached, 1 being the first line.
 */
export interface DialoguePlace {
  unitNumber: number;
  lastTurn: number;
  furthestTurn: number;
  turnCount: number;
  transcriptVersion: number | null;
}

/** How far through the dialogue, 0 to 100. */
export function placePercent(place: Pick<DialoguePlace, 'furthestTurn' | 'turnCount'>): number {
  if (place.turnCount <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((place.furthestTurn / place.turnCount) * 100)));
}

/** The words under a unit for its dialogue: "Seminar 40% read", "Seminar read". */
export function placeLabel(place: Pick<DialoguePlace, 'furthestTurn' | 'turnCount'> | undefined): string | null {
  if (!place) return null;
  const pct = placePercent(place);
  if (pct >= 100) return 'Seminar read';
  if (pct <= 0) return null;
  return `Seminar ${pct}% read`;
}

/**
 * The place to save when the reader is at the line at position `current`
 * (0-based) of a dialogue of `turnNumbers` and has seen down to `reached`.
 * The furthest point never goes back, unless the dialogue changed version.
 */
export function nextPlace(
  prev: Pick<DialoguePlace, 'furthestTurn' | 'transcriptVersion'> | null | undefined,
  turnNumbers: number[],
  current: number,
  reached: number,
  version: number | null,
): { lastTurn: number; furthestTurn: number; turnCount: number; transcriptVersion: number | null } | null {
  const count = turnNumbers.length;
  if (!count || current < 0 || current >= count) return null;
  const sameVersion = !!prev && (prev.transcriptVersion ?? null) === (version ?? null);
  const seen = Math.min(count, Math.max(current, reached) + 1);
  const furthest = Math.max(seen, sameVersion ? Math.min(prev!.furthestTurn, count) : 0);
  return { lastTurn: turnNumbers[current], furthestTurn: furthest, turnCount: count, transcriptVersion: version };
}
