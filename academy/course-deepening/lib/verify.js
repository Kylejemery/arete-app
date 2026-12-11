// lib/verify.js
//
// Checks one submitted session against the rules the prose has to keep, so the
// model gets a precise list back and fixes it before anything is saved. Pure
// functions: the caller passes the submission and the chunks the model has
// actually seen in this session (by id), and gets a list of problems.
//
// Rules:
//   citations  every cited id is a chunk the model fetched in this session;
//              a paragraph that quotes must cite the chunk it quotes from
//   quotation  a quoted run of QUOTE_MIN_WORDS or more must appear word for
//              word in a cited chunk, and that chunk must be verbatim
//              public-domain text (primary or scholarship). Summaries of
//              copyrighted work (paper_summary) are paraphrased and cited,
//              never quoted. No single quotation runs past QUOTE_MAX_WORDS.
//   locators   "Meditations 4.3" (or any cited work followed by a number)
//              must match the locator of a cited chunk of that work
//   voice      no em or en dashes; no {{term}} markup (glossary ids are
//              checked elsewhere and the model cannot see them)
//   length     the briefing and the main session fall inside the targets

const QUOTE_MIN_WORDS = 6;
const QUOTE_MAX_WORDS = 60;
const QUOTABLE_TEXT_TYPES = new Set(['primary', 'scholarship']);

const TARGETS = {
  briefingWords: [300, 750],
  sessionWords: [2400, 4600],
  parts: [3, 5],
  minDistinctCites: 8,
};

const words = s => (s.trim().match(/\S+/g) || []).length;

// Lower-case, curly quotes and apostrophes straightened, punctuation and
// brackets dropped, whitespace collapsed, so a quotation matches its source
// across the translator's commas and the model's typography.
function norm(s) {
  return s
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Quoted runs in a paragraph: text inside straight or curly double quotes.
function quotations(text) {
  const out = [];
  const re = /“([^”]+)”|"([^"]+)"/g;
  let m;
  while ((m = re.exec(text)) !== null) out.push(m[1] ?? m[2]);
  return out;
}

// Every place the prose names a work by a chunk's work title and follows it
// with a numeric locator, e.g. "Meditations 4.3" or "Letters 65.2".
function locatorMentions(text, works) {
  const out = [];
  for (const work of works) {
    const esc = work.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${esc},?\\s+((?:\\d+)(?:\\.\\d+)*)`, 'g');
    let m;
    while ((m = re.exec(text)) !== null) out.push({ work, locator: m[1] });
  }
  return out;
}

function locatorMatches(mention, chunk) {
  const locs = [chunk.locator, chunk.section_label].filter(Boolean).map(String);
  return locs.some(l => l === mention || l.startsWith(`${mention}.`) || mention.startsWith(`${l}.`) || l.split(/[-–,]/)[0].trim() === mention);
}

/**
 * @param submission {briefing: [{text, cites}], parts: [{title, paragraphs: [{text, cites}]}]}
 * @param seen Map<chunkId, {id, author, work, text_type, chunk_text, locator, section_label}>
 * @returns {problems: string[], stats}
 */
function verifySession(submission, seen, targets = TARGETS) {
  const problems = [];
  const paragraphs = [];
  if (!submission || !Array.isArray(submission.briefing) || !Array.isArray(submission.parts)) {
    return { problems: ['The submission needs a briefing array and a parts array.'], stats: null };
  }
  submission.briefing.forEach((p, i) => paragraphs.push({ where: `briefing paragraph ${i + 1}`, p }));
  submission.parts.forEach((part, pi) => {
    if (!part || typeof part.title !== 'string' || !part.title.trim()) problems.push(`Part ${pi + 1} needs a title.`);
    else if (/[–—]/.test(part.title)) problems.push(`Part ${pi + 1} title uses a dash; rephrase without em or en dashes.`);
    (part?.paragraphs ?? []).forEach((p, i) => paragraphs.push({ where: `part ${pi + 1} paragraph ${i + 1}`, p, part: pi }));
    if (!part?.paragraphs?.length) problems.push(`Part ${pi + 1} has no paragraphs.`);
  });

  const distinct = new Set();
  const perPart = submission.parts.map(() => new Set());
  for (const { where, p, part } of paragraphs) {
    if (!p || typeof p.text !== 'string' || !p.text.trim()) { problems.push(`${where} is empty.`); continue; }
    const cites = Array.isArray(p.cites) ? p.cites : [];
    const text = p.text;
    if (/[–—]/.test(text)) problems.push(`${where} uses an em or en dash; rephrase without dashes.`);
    if (/\{\{/.test(text)) problems.push(`${where} uses {{term}} markup; write the Greek term in plain text instead.`);
    const cited = [];
    for (const id of cites) {
      const c = seen.get(id);
      if (!c) problems.push(`${where} cites ${id}, which is not a passage you retrieved in this session. Cite only ids returned by search_corpus or read_passage.`);
      else { cited.push(c); distinct.add(id); if (part !== undefined) perPart[part].add(id); }
    }
    for (const q of quotations(text)) {
      const n = words(q);
      if (n < QUOTE_MIN_WORDS) continue;
      if (n > QUOTE_MAX_WORDS) problems.push(`${where} quotes ${n} words; keep any one quotation to ${QUOTE_MAX_WORDS} words or fewer.`);
      const nq = norm(q);
      const source = cited.find(c => norm(c.chunk_text).includes(nq));
      if (!source) {
        const elsewhere = [...seen.values()].find(c => norm(c.chunk_text).includes(nq));
        problems.push(elsewhere
          ? `${where} quotes "${q.slice(0, 80)}" from ${elsewhere.id} but does not cite it; add it to this paragraph's cites.`
          : `${where} quotes "${q.slice(0, 80)}", which does not appear word for word in any cited passage. Quote the corpus text exactly or paraphrase without quotation marks.`);
      } else if (!QUOTABLE_TEXT_TYPES.has(source.text_type)) {
        problems.push(`${where} quotes a ${source.text_type} passage (${source.id}). That text summarizes copyrighted work: paraphrase it and cite it, without quotation marks.`);
      }
    }
    const works = [...new Set(cited.map(c => c.work))];
    for (const m of locatorMentions(text, works)) {
      const ok = cited.some(c => c.work === m.work && locatorMatches(m.locator, c));
      if (!ok) problems.push(`${where} names ${m.work} ${m.locator}, but no cited ${m.work} passage has that locator. Cite the passage you mean or correct the reference.`);
    }
  }

  const briefingWords = submission.briefing.reduce((n, p) => n + words(p?.text ?? ''), 0);
  const sessionWords = submission.parts.reduce((n, part) => n + (part?.paragraphs ?? []).reduce((m, p) => m + words(p?.text ?? ''), 0), 0);
  const [bMin, bMax] = targets.briefingWords;
  const [sMin, sMax] = targets.sessionWords;
  const [pMin, pMax] = targets.parts;
  if (briefingWords < bMin || briefingWords > bMax) problems.push(`The briefing runs ${briefingWords} words; aim for ${bMin} to ${bMax}.`);
  if (sessionWords < sMin || sessionWords > sMax) problems.push(`The main session runs ${sessionWords} words; aim for ${sMin} to ${sMax}.`);
  if (submission.parts.length < pMin || submission.parts.length > pMax) problems.push(`The session has ${submission.parts.length} parts; use ${pMin} to ${pMax}.`);
  if (distinct.size < targets.minDistinctCites) problems.push(`Only ${distinct.size} distinct passages are cited; ground the session in at least ${targets.minDistinctCites}.`);
  perPart.forEach((s, i) => { if (s.size === 0) problems.push(`Part ${i + 1} cites no passage; ground it in the texts.`); });

  return { problems, stats: { briefingWords, sessionWords, parts: submission.parts.length, distinctCites: distinct.size } };
}

module.exports = { verifySession, quotations, norm, locatorMentions, TARGETS, QUOTE_MIN_WORDS, QUOTE_MAX_WORDS };
