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
};

const LEAD = String.raw`^\s*(?:(?:hey|ok(?:ay)?|so|and|well|oh)[\s,]+)?`;

export interface Address {
  counselor: CounselorSlug;
  /** What was said after the name; empty when the name stood alone. */
  rest: string;
}

export function addressedTo(text: string): Address | null {
  for (const slug of Object.keys(NAMES) as CounselorSlug[]) {
    const m = new RegExp(`${LEAD}${NAMES[slug]}\\b[\\s,.:;!?-]*(.*)$`, 'is').exec(text);
    if (m) return { counselor: slug, rest: m[1].trim() };
  }
  return null;
}
