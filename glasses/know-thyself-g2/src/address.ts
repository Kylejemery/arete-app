// Listen mode: is the wearer talking to a counselor by name?
//
// Transcription spells the names loosely ("Epictetus", "Epic Tetus",
// "Epictitus"; "Marcus", "Aurelius", "Aurelias"), so each counselor has a
// forgiving pattern. A name at the start of an utterance ("Epictetus, what
// is in my control?") or a vocative after a greeting ("Hey Marcus, ...") is
// an address; the name in the middle of a sentence about him ("I was reading
// Epictetus last night") is not.

import type { CounselorSlug } from './api';

const NAMES: Record<CounselorSlug, string> = {
  'marcus-aurelius': String.raw`(?:marcus(?:\s+aure?l[iy][au]s)?|aure?l[iy][au]s)`,
  epictetus: String.raw`(?:epic\s?t[aei]t[aeiu]s)`,
  library: String.raw`(?:the\s+)?library`,
};

const LEAD = String.raw`^\s*(?:(?:hey|ok(?:ay)?|so|and|well|oh)[\s,]+)?`;

export interface Address {
  counselor: CounselorSlug;
  /** What was said after the name; empty when the name stood alone. */
  rest: string;
}

// Listen mode answers any question at the next pause, name or not. The
// transcriber usually punctuates, so a '?' settles it; without one, a
// sentence that opens like a question (or asks to be told something) counts.
const OPENERS = String.raw`what|why|how|when|where|who|whom|whose|which|should|shall|is|are|am|was|were|can|could|would|will|do|does|did|has|have|may|might|must|ought|isn't|aren't|don't|doesn't|didn't|can't|won't|shouldn't`;
const ASKS = String.raw`tell me|explain|help me (?:understand|see|think)|what do you think`;
const QUESTION_OPENING = new RegExp(String.raw`^(?:(?:so|and|but|okay|ok|well|hey|then)[\s,]+)*(?:${OPENERS}|${ASKS})\b`, 'i');
const MIN_QUESTION_WORDS = 3;

/** Is this utterance a question worth answering on its own? */
export function isQuestion(text: string): boolean {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.split(' ').filter(Boolean).length < MIN_QUESTION_WORDS) return false;
  if (t.includes('?')) return true;
  // Only the final sentence: "I read Meditations. How do I begin?" asks;
  // "What a day. I'm tired." doesn't.
  const last = t.split(/(?<=[.!;])\s+/).filter(Boolean).pop() ?? t;
  return last.split(' ').length >= MIN_QUESTION_WORDS && QUESTION_OPENING.test(last) && !/^what an? /i.test(last);
}

export function addressedTo(text: string): Address | null {
  for (const slug of Object.keys(NAMES) as CounselorSlug[]) {
    const m = new RegExp(`${LEAD}${NAMES[slug]}\\b[\\s,.:;!?-]*(.*)$`, 'is').exec(text);
    if (m) return { counselor: slug, rest: m[1].trim() };
  }
  return null;
}
