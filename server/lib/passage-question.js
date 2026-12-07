// server/lib/passage-question.js
//
// Passage to keep (Focus): a reader keeps a line from a book as a quote note,
// and one member of their Cabinet asks one question about it. The route is
// POST /api/book-notes/:id/question in server/index.js; this module holds the
// prompt and the parsing so they can be tested without the server.

const PASSAGE_QUESTION_MAX_WORDS = 40;
const PASSAGE_MAX_CHARS = 2000;

/**
 * The system prompt. `voices` are roster entries ({ id, name }) the model may
 * speak as; it names one of them on the first line of its reply.
 */
function buildPassageQuestionSystem({ name, voices, goals }) {
  const who = name || 'the reader';
  const goalLine = goals
    ? `\n${who} has said these are their goals, which you may draw on if the passage bears on them: ${goals}`
    : '';
  return `You speak for ${who}'s Cabinet, a council of thinkers ${who} keeps for counsel. Its members are: ${voices.map(c => c.name).join('; ')}.
${who} has just kept a passage from a book they are reading. Choose the one member whose thought bears most on this passage, and write, in that member's voice, exactly one question for ${who} to carry into their own life.
The question must turn on the passage itself, ask about ${who}'s own conduct, judgments or circumstances rather than test their reading, and be answerable only by ${who}. At most ${PASSAGE_QUESTION_MAX_WORDS} words. No preamble, no quotation of the whole passage, no praise, no markdown, no dashes.${goalLine}
Reply with exactly two lines and nothing else:
Member: <the member's name, exactly as listed>
Question: <the question>`;
}

/** The user turn: where the passage comes from, then the passage. */
function passageUserMessage(note) {
  const source = `${note.book_title}${note.book_author ? ` by ${note.book_author}` : ''}${note.page != null ? `, page ${note.page}` : ''}`;
  const passage = String(note.body || '').trim().slice(0, PASSAGE_MAX_CHARS);
  return `From ${source}:\n\n"${passage}"`;
}

/**
 * Reads the model's two lines. Returns { question, asker } or null when no
 * question came back. The question is cleaned (no quotes, no dashes), held to
 * the word limit and always ends in a question mark. An unknown or missing
 * member name falls back to `fallback` (the chair).
 */
function parsePassageQuestion(text, voices, fallback) {
  const raw = String(text || '');
  const memberLine = ((raw.match(/^\s*Member:\s*(.+)$/im) || [])[1] || '').trim();
  let question = (raw.match(/^\s*Question:\s*([\s\S]+)$/im) || [])[1] || '';
  question = question
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["“]|["”]$/g, '')
    .replace(/\s*[—–]\s*/g, ', ')
    .trim();
  if (!question) return null;
  const words = question.split(' ');
  if (words.length > PASSAGE_QUESTION_MAX_WORDS + 10) {
    question = words.slice(0, PASSAGE_QUESTION_MAX_WORDS).join(' ').replace(/[,.;:]$/, '') + '?';
  }
  if (!question.endsWith('?')) question = question.replace(/[.!]$/, '') + '?';

  const wanted = memberLine.toLowerCase();
  const asker = voices.find(c => c.name.toLowerCase() === wanted)
    || voices.find(c => wanted && (c.name.toLowerCase().includes(wanted) || wanted.includes(c.name.toLowerCase())))
    || fallback;
  return { question, asker };
}

module.exports = {
  PASSAGE_QUESTION_MAX_WORDS,
  PASSAGE_MAX_CHARS,
  buildPassageQuestionSystem,
  passageUserMessage,
  parsePassageQuestion,
};
