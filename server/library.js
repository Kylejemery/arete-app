// ---------------------------------------------------------------------------
// The Library of Arete — presentation helpers for the public reading rooms.
// Pure functions only (no I/O); the route handlers in index.js inject supabase
// and the RAG helpers. Keeps the corpus Stoic-focused while still surfacing
// every primary text for reading and discussion.
// ---------------------------------------------------------------------------

// Authors whose works form the Stoic foreground. Everything else in rag_corpus
// is still fully readable, but lives on the "wider tradition" shelf.
const STOIC_AUTHORS = new Set([
  'Marcus Aurelius',
  'Epictetus',
  'Seneca',
  'Zeno of Citium',  // founder of Stoicism
  'Cleanthes',
  'Cicero',
  'Diogenes Laërtius',
  'Musonius Rufus',  // Roman Stoic, Epictetus's teacher
  'E. Vernon Arnold',                 // Roman Stoicism (1911)
  'St. George William Joseph Stock',  // A Guide to Stoicism (1908)
  // Malformed duplicates of the two above, deprecated in the 2026-09 identity
  // remediation; kept so any stale link still shelves on the Stoic side.
  'Arnold',
  'Stock',
]);

// 'stoic' leads the rooms; 'wider' is the broader tradition; 'synthesis' is the
// corpus reflecting on itself.
function tradition(author, textType) {
  if (textType === 'synthesis') return 'synthesis';
  return STOIC_AUTHORS.has(author) ? 'stoic' : 'wider';
}

// Book-spine colors, drawn from the design's house palette.
const SPINES = {
  'Marcus Aurelius': '#2d1b4e',
  'Epictetus': '#0f2744',
  'Seneca': '#3a2415',
  'Zeno of Citium': '#0f2e1a',
  'Cleanthes': '#13324f',
  'Cicero': '#42321a',
  'Diogenes Laërtius': '#1d2c4a',
  'Musonius Rufus': '#16304a',
  'Arnold': '#0f2e1a',
  'E. Vernon Arnold': '#0f2e1a',
  'Stock': '#24304a',
  'St. George William Joseph Stock': '#24304a',
  'Adam Smith': '#33301c',
  'Aesop': '#244a3a',
  'Confucius': '#4a221a',
  'Laozi': '#1a3a3a',
  'Michel de Montaigne': '#3a1a2a',
  'Sun Tzu': '#4a1a1a',
  'Xenophon': '#2a2a4a',
  'Arete Synthesis': '#5a4a8a',
};
function spine(author) {
  return SPINES[author] || '#24304a';
}

// Cleaner display titles for terse / Latinate work names in the corpus.
// A work keeps the title it is known by. Where that title is Latin or Greek,
// an English gloss follows it after a middot, so the shelf reads to someone
// who has not read the language and still names the work a scholar would look
// for. Dashes are not used in interface copy; the middot is the separator.
const WORK_TITLES = {
  'Definibus': 'De Finibus · On the Ends of Good and Evil',
  'De Finibus': 'De Finibus · On the Ends of Good and Evil',
  'De Officiis': 'De Officiis · On Duties',
  'De Natura Deorum': 'De Natura Deorum · On the Nature of the Gods',
  'De Fato': 'De Fato · On Fate',
  'Academica': 'Academica · On Academic Scepticism',
  'Paradoxa Stoicorum': 'Paradoxa Stoicorum · Stoic Paradoxes',
  'Tusculan Disputations': 'Tusculan Disputations',
  'Lives of Eminent Philosophers, Book VII': 'Lives of the Eminent Philosophers · Book VII',
  'Shortness': 'On the Shortness of Life',
  'Morals': 'Minor Dialogues & Moral Essays',
  'Clemency': 'On Clemency',
  'On Benefits': 'On Benefits',
  'Apocolocyntosis': 'Apocolocyntosis · The Pumpkinification of Claudius',
  'Letters': 'Letters to Lucilius',
  'Discourses': 'Discourses',
  'Enchiridion': 'Enchiridion · The Handbook',
  'Golden Sayings': 'The Golden Sayings',
  'Hymn To Zeus': 'Hymn to Zeus',
  'Meditations': 'Meditations',
  'Roman': 'Roman Stoicism',
  'Guide': 'A Guide to Stoicism',
  'Memorabilia': 'Memorabilia of Socrates',
  'Fables': 'Fables',
  'The Analects': 'The Analects',
  'Tao Te Ching': 'Tao Te Ching',
  'Essays': 'Essays',
  'The Art of War': 'The Art of War',
  'The Theory of Moral Sentiments': 'The Theory of Moral Sentiments',
};
function workTitle(work) {
  return WORK_TITLES[work] || work;
}

// Short era / provenance line per work, shown in the reader header.
const ERAS = {
  'Marcus Aurelius|Meditations': 'Rome · c. 170–180 AD',
  'Epictetus|Discourses': 'Nicopolis · c. 108 AD',
  'Epictetus|Enchiridion': 'The Handbook · c. 125 AD',
  'Epictetus|Golden Sayings': 'Nicopolis · 2nd century AD',
  'Zeno of Citium|Letter to King Antigonus': 'Athens · 3rd century BC',
  'Seneca|Letters': 'Rome · c. 65 AD',
  'Seneca|Shortness': 'Rome · c. 49 AD',
  'Seneca|Clemency': 'Rome · c. 55–56 AD',
  'Seneca|On Benefits': 'Rome · c. 60 AD',
  'Seneca|Morals': 'Rome · 1st century AD',
  'Seneca|Apocolocyntosis': 'Rome · c. 54 AD',
  'Cleanthes|Hymn To Zeus': 'Athens · 3rd century BC',
  'Cicero|Definibus': 'Rome · 45 BC',
  'Cicero|De Finibus': 'Rome · 45 BC',
  'Plato|Timaeus': 'Athens · c. 360 BC',
  'Cicero|Tusculan Disputations': 'Rome · 45 BC',
  'Diogenes Laërtius|Lives of Eminent Philosophers, Book VII': 'c. 3rd century AD',
};
function era(author, work) {
  return ERAS[`${author}|${work}`] || '';
}

// --- Project Gutenberg cleaning ------------------------------------------------
// Most public-domain works carry a license header and footer. When a fetched
// page contains the START/END markers we trim everything outside them.
const GUT_START = /\*\*\*\s*START OF TH(?:E|IS) PROJECT GUTENBERG[^*]*\*\*\*/i;
const GUT_END = /\*\*\*\s*END OF TH(?:E|IS) PROJECT GUTENBERG[^*]*\*\*\*/i;

function stripGutenberg(text) {
  let t = text || '';
  const s = t.match(GUT_START);
  if (s) t = t.slice(s.index + s[0].length);
  const e = t.match(GUT_END);
  if (e) t = t.slice(0, e.index);
  return t.trim();
}

// --- Reader assembly ------------------------------------------------------
// rag_corpus chunks were cut for retrieval, not reading: consecutive chunks
// overlap by a few hundred characters, carry no paragraph breaks, and keep
// the source transcription's markup (_emphasis_, [12] footnote refs,
// [Sidenote: …]). These helpers turn a run of chunks back into a readable
// text: dedupe the overlaps, scrub the artifacts, and re-paragraph.

// Drop the prefix of `next` that repeats the tail of `prev` (the RAG overlap
// window). Probe with the first characters of `next`; if that probe appears
// in prev's tail and the full suffix/prefix match verifies, cut it.
const OVERLAP_PROBE = 32;
function dedupeOverlap(prev, next) {
  if (!prev || next.length < OVERLAP_PROBE) return next;
  const tail = prev.slice(-1600);
  const p = tail.lastIndexOf(next.slice(0, OVERLAP_PROBE));
  if (p === -1) return next;
  const overlap = tail.length - p;
  if (overlap >= next.length) return tail.endsWith(next) ? '' : next;
  return tail.endsWith(next.slice(0, overlap)) ? next.slice(overlap) : next;
}

// Join consecutive chunks into one flowing text, cutting each chunk's
// duplicated overlap against the chunk before it. `context` is the chunk just
// before the first one shown (the previous page's last chunk): it is used to
// trim the first chunk's leading overlap but is not itself included.
// Returns the text and, for each chunk, the offset in it where that chunk's
// kept content begins — null for a chunk the overlap swallowed whole. The
// outline needs to know where a chunk starts; stitching is the only place
// that still knows.
function stitch(chunks, context = null) {
  let out = '';
  let prev = (context || '').trim();
  const starts = [];
  for (const raw of chunks) {
    const t = (raw || '').trim();
    if (!t) { starts.push(null); continue; }
    const add = dedupeOverlap(prev, t).trim();
    prev = t;
    if (!add) { starts.push(null); continue; }
    starts.push(out ? out.length + 1 : 0);   // +1 for the joining space
    out = out ? `${out} ${add}` : add;
  }
  return { text: out, starts };
}

function stitchChunks(chunks, context = null) {
  return stitch(chunks, context).text;
}

// Common abbreviations that end with a period mid-sentence; never treat them
// as sentence boundaries when re-paragraphing.
const ABBREVS = new Set([
  'mr', 'mrs', 'dr', 'st', 'jr', 'sr', 'prof', 'rev', 'hon',
  'etc', 'viz', 'cf', 'vs', 'ib', 'ibid', 'seq', 'al',
  'i.e', 'e.g', 'chap', 'ch', 'sec', 'vol', 'no', 'nos', 'p', 'pp', 'fl',
]);

// Split flowing prose into sentences, conservatively: break after .!?… (plus
// closing quotes/parens) followed by whitespace and a capital or opening
// quote — unless the word before the period is a known abbreviation or a
// single-letter initial ("M. Antoninus").
function splitSentences(text) {
  const out = [];
  const re = /[.!?…]["'”’)\]]*\s+(?=[“"'‘(\[]?[A-Z0-9])/g;
  let start = 0, m;
  while ((m = re.exec(text)) !== null) {
    const end = m.index + m[0].length;
    const before = text.slice(start, m.index);
    const lastWord = (before.match(/([A-Za-z.]+)$/) || [])[1] || '';
    const w = lastWord.replace(/\.+$/, '').toLowerCase();
    if (ABBREVS.has(w) || /^[a-z]$/.test(w)) continue;
    out.push(text.slice(start, end).trimEnd());
    start = end;
  }
  if (start < text.length) out.push(text.slice(start).trim());
  return out.filter(Boolean);
}

// Group sentences into paragraphs of a comfortable reading size.
const PARA_TARGET = 550;
function paragraphize(text) {
  if (text.length <= PARA_TARGET * 1.5) return [text];
  const sentences = splitSentences(text);
  const paras = [];
  let cur = '';
  for (const s of sentences) {
    cur = cur ? `${cur} ${s}` : s;
    if (cur.length >= PARA_TARGET) { paras.push(cur); cur = ''; }
  }
  if (cur) {
    // never leave a stub paragraph at the end
    if (cur.length < 140 && paras.length) paras[paras.length - 1] += ` ${cur}`;
    else paras.push(cur);
  }
  return paras;
}

// A work chunked one canonical section per row (the Meditations: one row per
// numbered entry, section_label "2.1") needs no overlap stitching, and the
// reader gains something the stitched path cannot offer: it knows which
// paragraph each row begins at. Format each row on its own, keeping any
// heading the ingest set off with a blank line ("THE SECOND BOOK"), and
// report the paragraph index every row starts at. The reader pairs those
// starts with an outline entry's `chunk` to land on the exact section.
function formatEntries(chunks) {
  const paras = [];
  const chunkStarts = [];
  for (const raw of chunks) {
    chunkStarts.push(paras.length);
    const blocks = String(raw || '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
    for (const b of blocks) {
      const formatted = formatReadable(b);
      if (formatted) paras.push(...formatted.split(/\n\n+/).filter(Boolean));
    }
  }
  return { body: paras.join('\n\n'), chunkStarts };
}

// True when every row of a page carries a single canonical locator as its
// label ("2.1", "3", "12.36"), which is how entry-chunked works are labelled.
// Range labels ("4.6–4.14") mean retrieval-sized chunks that overlap.
function isEntryChunked(rows) {
  return rows.length > 0 && rows.every(r => /^\d+(\.\d+)*$/.test(String(r.section_label || '').trim()));
}

// Make one stitched, flat text readable: scrub transcription artifacts, open
// paragraph breaks at the source's own section markers (CHAP. II., LETTER
// XLIV., numbered aphorisms, bare roman numerals), then split what remains
// into paragraph-sized groups of sentences.
function scrubArtifacts(text) {
  let t = text || '';
  t = t.replace(/\[Sidenote:[^\]]*\]/gi, ' ');
  t = t.replace(/\[Illustration[^\]]*\]/gi, ' ');
  t = t.replace(/\[\d+\]/g, '');
  t = t.replace(/\{\d+\}/g, '');
  // lettered note calls glued to the word before them ("Hamilcar.[BX]",
  // "laws,[CG]"). A bracketed capital that opens a word ("[I]t") is an
  // editor's restoration, not a note call, and stays.
  t = t.replace(/(?<=\S)\[[A-Z]{1,2}\](?![A-Za-z])/g, '');
  t = t.replace(/_([^_]{1,240}?)_/g, '$1'); // _emphasis_ → plain
  t = t.replace(/_/g, '');                  // stray unpaired underscores
  // Miller's De Officiis (Gutenberg) sets its marginal notes between hashes
  // ("#Moral rectitude and secret sin.#") and its section numbers between
  // asterisks ("*37*", now and then "*(55)*"). The notes go, as
  // [Sidenote: …] does; the numbers stay as section marks, since readings
  // are cited by them.
  t = t.replace(/(?<=^|\s)#[A-Za-z(§][^#]{0,240}?#(?=\s|$)/g, ' ');
  t = t.replace(/(?<=^|\s)\*\(?(\d{1,3})\)?\*(?=\s|$)/g, '§$1');
  // De Natura Deorum carries its source's metadata line before every section
  // ("Event Date: -50 LA SECTION 2.153.").
  t = t.replace(/\bEvent Date:\s*-?\d+\s+[A-Z]{2}\b/g, ' ');
  // Diogenes Laertius VII marks its sections "SECTION 121. ." with a stray
  // second stop.
  t = t.replace(/\b(SECTION\s+\d+(?:\.\d+)*)\.\s*\.(?!\.)/g, '$1.');
  // a Gutenberg double hyphen is a dash
  t = t.replace(/(?<=[^\s-])--(?=[^\s-])/g, '—').replace(/(?<=\S) -- (?=\S)/g, ' — ');
  return t.replace(/\s+/g, ' ').replace(/ ([,.;:!?])/g, '$1').trim();
}

function formatReadable(text) {
  // transcription artifacts
  let t = scrubArtifacts(text);

  // section markers → paragraph breaks. All require a sentence end just
  // before, so numbers and numerals inside running prose are left alone.
  const SENT_END = `(?<=[^\\d][.!?…]["'”’]*) `;
  t = t.replace(new RegExp(`${SENT_END}(CHAP\\.\\s+[IVXLCDM]+\\.)`, 'g'), '\n\n$1');
  t = t.replace(new RegExp(`${SENT_END}((?:CHAPTER|LETTER|BOOK|PART|SECTION)\\s+(?:THE\\s+)?(?:[IVXLCDM]+|\\d+(?:\\.\\d+)*)\\.?)(?= ?[A-Z“"'])`, 'g'), '\n\n$1');
  // all-caps source headings ("OF SENECA’S WRITINGS.") stand on their own line
  t = t.replace(new RegExp(`${SENT_END}([A-Z][A-Z’']+(?: [A-Z][A-Z’']+){1,5}\\.)(?= [“"']?[A-Z])`, 'g'), '\n\n$1\n\n');
  t = t.replace(new RegExp(`${SENT_END}(?<!(?:CHAP|CHAPTER|LETTER|BOOK|PART|SECTION)\\. )([IVXLCDM]{2,}\\.?)(?= [“"']?[A-Z])`, 'g'), '\n\n$1');
  // numbered aphorisms/verses: "29. As thou…", "10. 1. When…" — but not
  // numbers in citations ("v. 197.", "p. 12.", "vol. 3.")
  t = t.replace(new RegExp(`${SENT_END}(?<!\\b(?:v|p|pp|No|no|vol|Vol|ch|sec)\\. )(\\d{1,3}\\.(?: \\d{1,3}\\.)?)(?= [“"']?[A-Z])`, 'g'), '\n\n$1');
  // mixed-case markers ("Chapter I. Every art…") after a sentence end
  t = t.replace(new RegExp(`${SENT_END}((?:Chapter|Letter|Book|Part|Section)\\s+[IVXLCDM0-9]+\\.?)(?= [“"']?[A-Z])`, 'g'), '\n\n$1');

  // A chapter marker that opens a block is followed, in most transcriptions,
  // by its all-caps title running straight into the prose ("CHAPTER II OF
  // SORROW No man living…"). Lift the marker and the title onto their own
  // lines so the reader can set them as headings.
  const blocks = t.split(/\n\n+/).map(b => b.trim()).filter(Boolean).flatMap(b => {
    const m = b.match(HEADING_OPEN);
    if (!m) return [b];
    const marker = m[1].trim();
    const { title, spill } = splitTitle(m[2] || '');
    const rest = [spill, b.slice(m[0].length).trim()].filter(Boolean).join(' ');
    const out = [marker];
    if (title) out.push(title);
    if (rest) out.push(rest);
    return out;
  });

  // re-paragraph each block to reading size
  return blocks
    .flatMap(paragraphize)
    .join('\n\n');
}

// A block that opens with a section marker, optionally followed by a run of
// all-caps words (the chapter's title). The title stops at the first word
// with a lowercase letter, which is where the prose begins.
// The title run stops at the next marker word, so a contents page ("BOOK I
// BOOK II BOOK III …") reads as separate markers, not one long title.
const TITLE_RUN = `((?:(?!(?:BOOK|CHAPTER|CHAP\\.|LETTER|PART|SECTION)\\b)[A-Z][A-Z’'\\-,;:]*\\.?\\s+){0,16}(?!(?:BOOK|CHAPTER|CHAP\\.|LETTER|PART|SECTION)\\b)[A-Z][A-Z’'\\-,;:]*[.!?]?)`;
const HEADING_OPEN = new RegExp(`^((?:CHAP\\.|CHAPTER|BOOK|LETTER|PART|SECTION|Chapter|Book|Letter|Part|Section)\\s+(?:THE\\s+)?(?:[IVXLCDM]+|\\d+(?:\\.\\d+)*)\\.?)(?:\\s+${TITLE_RUN})?(?=\\s|$)`);

// The all-caps run can swallow the first word of the prose when that word is
// a single capital ("…WHERE THE TRUE ARE WANTING A gentleman", "SECTION
// 2.154. I am now to prove"). Drop trailing one-letter words, a leading
// numeral that repeats the marker's ("LETTER 14. XIV. ON THE REASONS…"), and
// refuse titles that are only one short word. The words a title gives up
// that belong to the prose come back as `spill`, so the prose keeps them.
function splitTitle(raw) {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1 && /^[IVXLCDM]+\.?$/.test(words[0])) words.shift();
  const spill = [];
  while (words.length > 1 && /^[A-Z][.!?]?$/.test(words[words.length - 1])) spill.unshift(words.pop());
  if (words.length === 1 && words[0].replace(/[.!?]/g, '').length < 3) {
    return { title: '', spill: [...words, ...spill].join(' ') };
  }
  return { title: words.join(' '), spill: spill.join(' ') };
}
function trimTitle(raw) {
  return splitTitle(raw).title;
}

// Where each chunk begins in the formatted folio, as a paragraph index.
//
// Stitching knows the offset of every chunk in the joined text, but the
// formatter rewrites that text — it scrubs transcription artifacts, opens
// paragraph breaks at section markers and re-groups sentences — so an offset
// cannot be carried through it. The words survive, though, so each chunk is
// found by probing the formatted paragraphs for the words it opens with.
//
// Folding to letters and digits makes the probe immune to the punctuation the
// formatter moves. The search runs forward only: a chunk is never looked for
// before the chunk ahead of it landed, which keeps repeated phrases from
// pulling a later chunk backwards. A chunk whose opening did not survive
// (front matter cut by stripGutenberg, an overlap that swallowed it) reports
// null rather than a guess.
const PROBE_LONG = 48;
const PROBE_SHORT = 20;
function foldForProbe(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
function locateChunks(stitched, starts, paras) {
  const folded = paras.map(foldForProbe);
  // A chunk that opens on a section marker straddles breaks the formatter put
  // in: a title block becomes several paragraphs of its own ("LETTER 1." /
  // "ON SAVING TIME" / "Greetings from Seneca…") before the prose resumes. A
  // probe may therefore run on into the paragraphs after the one it matches.
  // The chunk still begins at the first of them. Single paragraphs are tried
  // first, at every probe length, so the looser match is only a fallback.
  const SPAN = 3;
  const findWithin = probe => {
    for (let i = from; i < folded.length; i++) if (folded[i].includes(probe)) return i;
    return null;
  };
  const findSpanning = probe => {
    for (let i = from; i < folded.length; i++) {
      const window = folded.slice(i, i + SPAN).join(' ');
      const at = window.indexOf(probe);
      // the match has to BEGIN in this paragraph; one lying wholly in a later
      // one belongs to that one, and reporting this would be off by a section
      if (at >= 0 && at < folded[i].length) return i;
    }
    return null;
  };
  const out = [];
  let from = 0;
  for (const at of starts) {
    if (typeof at !== 'number') { out.push(null); continue; }
    const source = foldForProbe(scrubArtifacts(stitched.slice(at, at + PROBE_LONG * 6)));
    let hit = null;
    for (let len = PROBE_LONG; len >= PROBE_SHORT && hit === null; len -= 14) {
      const probe = source.slice(0, len);
      if (probe.length < PROBE_SHORT) break;
      hit = findWithin(probe);
      if (hit === null) hit = findSpanning(probe);
    }
    if (hit !== null) from = hit;
    out.push(hit);
  }
  return out;
}

// --- Outline extraction --------------------------------------------------------
// Headings found by scanning a raw chunk: [{ kind, numeral, title }]. Used by
// the outline endpoint for works whose rows carry no usable section labels.
// All-caps markers may follow a sentence end or another all-caps word
// ("ARISTOTLE'S ETHICS BOOK I"), never running prose ("as in BOOK VI");
// mixed-case ones ("Chapter IV.") must follow a sentence end, since "Book"
// and "Letter" are ordinary words in running prose.
const HEADING_SCAN = new RegExp(
  `(?:(?:^|[.!?…\\]"”’)]\\s+|[A-Z’'\\-]{2,}[.,:;]?\\s+)((?:CHAP\\.|CHAPTER|BOOK|LETTER|PART)\\s+(?:THE\\s+)?([IVXLCDM]+|\\d{1,3})\\.?)` +
  `|(?:^|[.!?…\\]"”’)]\\s+)((?:Chapter|Book|Letter|Part)\\s+([IVXLCDM]+|\\d{1,3})\\.?)(?=\\s+[A-Z“"'(]|$))(?:\\s+${TITLE_RUN})?(?=\\s|$)`, 'g');
function extractHeadings(text) {
  const out = [];
  const t = (text || '').replace(/_/g, '').replace(/\s+/g, ' ').trim();
  let m;
  HEADING_SCAN.lastIndex = 0;
  while ((m = HEADING_SCAN.exec(t)) !== null) {
    const marker = m[1] || m[3];
    const numeral = m[2] || m[4];
    const word = marker.split(/\s+/)[0].toUpperCase();
    const kind = word.startsWith('CHAP') ? 'CHAPTER' : word;
    out.push({ kind, numeral, title: trimTitle(m[5] || '') });
  }
  return out;
}

// "OF THE PUNISHMENT OF COWARDICE" → "Of the Punishment of Cowardice"
const SMALL_WORDS = new Set(['of', 'the', 'and', 'or', 'to', 'in', 'on', 'at', 'by', 'for', 'a', 'an', 'is', 'as', 'that', 'with', 'from', 'be', 'not', 'are', 'it', 'his', 'our', 'we', 'than', 'but', 'upon', 'into']);
function titleCase(s) {
  return s.toLowerCase().replace(/[.!?]+$/, '').split(' ').map((w, i) =>
    (i > 0 && SMALL_WORDS.has(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1)
  ).join(' ');
}

// Which word the outline uses for a top-level unit of a given work.
function outlineUnitName(work, kind) {
  if (kind) return kind.charAt(0) + kind.slice(1).toLowerCase();
  if (/letter/i.test(work)) return 'Letter';
  if (/essay/i.test(work)) return 'Essay';
  if (/lecture/i.test(work)) return 'Lecture';
  return 'Book';
}

const ROMAN_RE = /^[IVXLCDM]+$/;
// A Roman-numeral section label, with the part letter an edition gives a
// divided unit: Lutz numbers Musonius' Lectures I-XXI and splits two of them
// into XIIIA/XIIIB and XVIIIA/XVIIIB.
const ROMAN_LABEL_RE = /^([IVXLCDM]+)([A-Z])?$/;

// A two-level table of contents for one work, from its chunks in order
// ({ section_label, chunk_text }). Two sources, in order of preference:
//   1. section_label, when the ingest recorded one per chunk. Labels are chunk
//      ranges ("4.6–4.14", "15–16", "front matter"); the START of each range
//      is the unit the chunk opens in, and "book.chapter" splits into levels.
//      Roman-numeral labels ("III", "XIIIA") work too: the numeral is the
//      unit, and a part letter is its second level.
//   2. Otherwise the raw text, scanned for CHAPTER / BOOK / LETTER markers
//      (Montaigne, Plato, Aristotle carry no labels at all).
// Each entry: { level, label, page, key, marker? } where page is the reader
// folio (pageChunks rows each) and marker is the literal heading to scroll to.
function buildOutline(rows, work, pageChunks) {
  const pageOf = i => Math.floor(i / pageChunks);
  const sections = [];
  const labels = new Set(rows.map(r => (r.section_label || '').trim()).filter(Boolean));
  // A single label for the whole work ("Jowett", "Stoicism") is a catalogue
  // note, not a section; treat those works as unlabeled.
  const usableLabels = labels.size > 1 && [...labels].some(l => /^\d/.test(l) || ROMAN_LABEL_RE.test(l));
  let source = 'labels';

  if (usableLabels) {
    let lastTop = null, lastSub = null;
    rows.forEach((r, i) => {
      const raw = (r.section_label || '').trim();
      if (!raw) return;
      if (/front matter/i.test(raw)) {
        if (lastTop !== 'front') { sections.push({ level: 1, label: 'Front matter', page: pageOf(i), key: 'front' }); lastTop = 'front'; lastSub = null; }
        return;
      }
      const start = raw.split(/[–—-]/)[0].trim();          // start of the range
      const roman = start.match(ROMAN_LABEL_RE);
      const parts = start.split('.');
      const top = roman ? roman[1] : parts[0];
      const sub = roman ? (roman[2] ? start : null)
        : parts.length > 1 ? parts.slice(0, 2).join('.') : null;
      if (!roman && !/^\d+$/.test(top)) return;
      // `chunk` is the row's position in the work: with the text endpoint's
      // chunkStarts it lets the reader scroll into the folio rather than only
      // to its head. It is an approximation, though. A label is a range, and
      // the row whose range STARTS at a unit is the row that carries on into
      // it — the unit itself opened in the row before, the one whose range
      // ends at it. `marker` is the exact answer where the body prints a
      // heading: the reader matches it against the text and lands on the
      // heading itself, and falls back to the chunk when it finds none.
      if (top !== lastTop) {
        sections.push({
          level: 1, label: `${outlineUnitName(work)} ${top}`, page: pageOf(i), key: `t${top}`,
          chunk: i, marker: `${outlineUnitName(work)} ${top}`,
        });
        lastTop = top; lastSub = null;
      }
      if (sub && sub !== lastSub) {
        sections.push({ level: 2, label: sub, page: pageOf(i), key: `s${sub}`, chunk: i });
        lastSub = sub;
      }
    });
  }

  if (sections.length < 2) {
    // Scan the text. A chunk with a pile of markers is a table of contents
    // (Aristotle's chunk 0 lists BOOK I … BOOK X); skip it. The overlap
    // window repeats a heading across two neighbouring chunks; dedupe by
    // kind + numeral, and let a BOOK reset the chapter numbering.
    sections.length = 0;
    source = 'text';
    const seen = new Map(); // key → entry, so a later titled mention can replace a bare one
    let sawBook = false;
    let bookNo = '';
    rows.forEach((r, i) => {
      const heads = extractHeadings(r.chunk_text || '');
      if (heads.length >= 4) return;
      for (const h of heads) {
        if (!ROMAN_RE.test(h.numeral) && !/^\d+$/.test(h.numeral)) continue;
        if (h.kind === 'BOOK' || h.kind === 'PART') { sawBook = true; bookNo = h.numeral; }
        const key = `${h.kind}:${h.kind === 'CHAPTER' ? bookNo + '/' : ''}${h.numeral}`;
        const level = (h.kind === 'CHAPTER' && sawBook) ? 2 : 1;
        const unit = outlineUnitName(work, h.kind);
        const label = h.title ? `${unit} ${h.numeral} · ${titleCase(h.title)}` : `${unit} ${h.numeral}`;
        const entry = { level, label, page: pageOf(i), key, marker: `${h.kind} ${h.numeral}`, chunk: i, titled: !!h.title };
        const prior = seen.get(key);
        if (prior) {
          // A front-matter list names the chapter bare ("CHAPTER I"); the real
          // start carries its title. Prefer the titled one and its page.
          if (!prior.titled && entry.titled) Object.assign(prior, entry);
          continue;
        }
        seen.set(key, entry);
        sections.push(entry);
      }
    });
    sections.forEach(s => { delete s.titled; });
  }

  return { sections, source, totalPages: Math.max(1, Math.ceil(rows.length / pageChunks)) };
}

module.exports = {
  STOIC_AUTHORS,
  buildOutline,
  stitch,
  locateChunks,
  scrubArtifacts,
  tradition,
  spine,
  workTitle,
  era,
  stripGutenberg,
  stitchChunks,
  formatReadable,
  formatEntries,
  isEntryChunked,
  extractHeadings,
};
