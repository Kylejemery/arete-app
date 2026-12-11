// lib/courses.js
//
// The courses the tool can rewrite. Each shares the PHIL 702 session shape
// (briefing string + titled parts of paragraphs). PHIL 702 is the sample Kyle
// approved; the others are added here once he says to run them.

const COURSES = {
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
};

module.exports = { COURSES };
