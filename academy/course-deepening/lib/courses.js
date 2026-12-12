// lib/courses.js
//
// The courses the tool can rewrite. Each shares the PHIL 702 session shape
// (briefing string + titled parts of paragraphs). PHIL 702 is the sample Kyle
// approved; the others are added here once he says to run them.

const COURSES = {
  // PHIL 701 keeps its four-part briefing and its required reading table:
  // hand-written sessions say which field each briefing paragraph belongs
  // to, and apply.js writes them as briefingFields. Written by hand only.
  'phil-701': {
    code: 'PHIL 701',
    title: 'Foundations of Stoic Ethics',
    file: 'phil701.ts',
    sessionsExport: 'PHIL_701_SESSIONS_SOURCE',
    outFile: 'phil701_deepened.ts',
    outExport: 'PHIL701_DEEPENED',
  },
  'phil-702': {
    code: 'PHIL 702',
    title: 'Living the Practice: Marcus Aurelius',
    file: 'phil702.ts',
    sessionsExport: 'PHIL_702_SESSIONS_SOURCE',
    readingFile: 'phil702_reading.ts',
    readingExport: 'PHIL702_READING',
    outFile: 'phil702_deepened.ts',
    outExport: 'PHIL702_DEEPENED',
  },
  'phil-703': {
    code: 'PHIL 703',
    title: 'The School of Epictetus',
    file: 'phil703.ts',
    sessionsExport: 'PHIL_703_SESSIONS_SOURCE',
    readingFile: 'phil703_reading.ts',
    readingExport: 'PHIL703_READING',
    outFile: 'phil703_deepened.ts',
    outExport: 'PHIL703_DEEPENED',
  },
  'phil-704': {
    code: 'PHIL 704',
    title: 'The Examined Correspondence: Seneca',
    file: 'phil704.ts',
    sessionsExport: 'PHIL_704_SESSIONS_SOURCE',
    readingFile: 'phil704_reading.ts',
    readingExport: 'PHIL704_READING',
    outFile: 'phil704_deepened.ts',
    outExport: 'PHIL704_DEEPENED',
  },
  // PHIL 705 keeps its four-part briefing (problem, why it matters, what to
  // watch for, your task): hand-written sessions say which field each briefing
  // paragraph belongs to, and apply.js writes them as briefingFields. It has
  // no reading file, so deepen.js cannot run it; sessions are written by hand.
  'phil-705': {
    code: 'PHIL 705',
    title: 'Stoic Logic & Epistemology',
    file: 'phil705.ts',
    sessionsExport: 'PHIL_705_SESSIONS_SOURCE',
    outFile: 'phil705_deepened.ts',
    outExport: 'PHIL705_DEEPENED',
  },
  // PHIL 706 shares the PHIL 702 shape (one briefing string, three parts).
  // Written by hand only, from the corpus, with no model API calls.
  'phil-706': {
    code: 'PHIL 706',
    title: 'The Impossibility of Willing Evil',
    file: 'phil706.ts',
    sessionsExport: 'PHIL_706_SESSIONS_SOURCE',
    readingFile: 'phil706_reading.ts',
    readingExport: 'PHIL706_READING',
    outFile: 'phil706_deepened.ts',
    outExport: 'PHIL706_DEEPENED',
  },
  // PHIL 707 shares the PHIL 702 shape (one briefing string, three parts).
  // Written by hand only, from the corpus, with no model API calls.
  'phil-707': {
    code: 'PHIL 707',
    title: 'The Prokopton in the Digital Age',
    file: 'phil707.ts',
    sessionsExport: 'PHIL_707_SESSIONS_SOURCE',
    readingFile: 'phil707_reading.ts',
    readingExport: 'PHIL707_READING',
    outFile: 'phil707_deepened.ts',
    outExport: 'PHIL707_DEEPENED',
  },
  'phil-801': {
    code: 'PHIL 801',
    title: "Chrysippus' Syllogistic: Reconstruction, Evidence, Proof",
    file: 'phil801.ts',
    sessionsExport: 'PHIL_801_SESSIONS_SOURCE',
    readingFile: 'phil801_reading.ts',
    readingExport: 'PHIL801_READING',
    outFile: 'phil801_deepened.ts',
    outExport: 'PHIL801_DEEPENED',
  },
};

module.exports = { COURSES };
