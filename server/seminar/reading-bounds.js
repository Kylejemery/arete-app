// ---------------------------------------------------------------------------
// Where a seminar reading begins and ends inside its stitched text.
//
// The corpus was cut into overlapping retrieval windows, not into sections. A
// window's section_label says which sections it touches: "On Providence 2"
// lies wholly inside section 2, "On Providence 1–On Providence 2" begins
// inside section 1 and holds the opening of section 2. A reading built from
// the windows whose label names its sections therefore leaves out the window
// that holds the section's opening line and the window that holds its close,
// and starts and stops in the middle of a sentence.
//
// A reading now carries text_spans: for each continuous piece, the words it
// opens with (`from`, kept) and the words that open what follows it (`until`,
// left out; null runs to the end of its last chunk). The classroom pane cuts
// the stitched text to those spans. Phrases, not offsets, so a change to how
// the overlap is stitched cannot shift a reading off its first word.
//
// sectionMarker() knows how each work in the corpus marks a section heading,
// so the syllabus builder can find the spans for a new reading itself. A work
// it does not know gets no spans, and the builder says so.
// ---------------------------------------------------------------------------

const ROMAN = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

function toRoman(n) {
  let out = '';
  for (const [v, s] of ROMAN) while (n >= v) { out += s; n -= v; }
  return out;
}

const RANGE_DASH = /\s*[–—-]\s*(?=\D*\d)/;

// "On Providence 1–On Providence 2" → ['On Providence 1', 'On Providence 2'].
// A single label comes back alone. Only a dash that is followed by another
// numbered label splits, so "Life of Thales, V–VII" stays whole.
function labelParts(label) {
  const s = String(label || '').trim();
  if (!s) return [];
  const parts = s.split(RANGE_DASH).map(p => p.trim()).filter(Boolean);
  return parts.length === 2 ? parts : [s];
}

// The number a label ends with: "On Clemency 1.2" → { prefix: 'On Clemency ',
// book: 1, chapter: 2 }, "Letters 5"/"5" → { book: null, chapter: 5 }.
function parseLabel(label) {
  const m = String(label || '').trim().match(/^(.*?)(?:(\d+)\.)?(\d+)$/);
  if (!m) return null;
  return { prefix: m[1], book: m[2] ? Number(m[2]) : null, chapter: Number(m[3]) };
}

function nextLabel(label) {
  const p = parseLabel(label);
  if (!p) return null;
  return `${p.prefix}${p.book !== null ? `${p.book}.` : ''}${p.chapter + 1}`;
}

// The first and last section a reading covers, from the labels of the chunks
// it was built from. A range label at the front means the reading is meant to
// start at the section the range opens into ("2–3 to 3–4" is letter 3); a
// range label at the back means it ends with the section the range closes.
// Two cases take the whole range instead: labels at both ends that span more
// than two sections ("2.150–2.153 to 2.158–2.161" is a run of short
// sections, not a seam), and a reading whose inner bounds cross (one window
// "1.1–1.2" read for a passage near the seam), where both are read whole.
function coveredSections(firstLabel, lastLabel) {
  const a = labelParts(firstLabel);
  const b = labelParts(lastLabel);
  if (!a.length || !b.length) return null;
  const inner = { first: a[a.length - 1], last: b[0] };
  const outer = { first: a[0], last: b[b.length - 1] };
  const wide = parts => {
    if (parts.length !== 2) return false;
    const x = parseLabel(parts[0]), y = parseLabel(parts[1]);
    return !!(x && y && x.book === y.book && y.chapter - x.chapter > 1);
  };
  if (wide(a) && wide(b)) return outer;
  const f = parseLabel(inner.first), l = parseLabel(inner.last);
  if (f && l && f.book === l.book && f.chapter > l.chapter) return outer;
  return inner;
}

// A sentence end, allowing for a footnote number ("nobody.498 XIII") and the
// transcriptions' note and page marks ("cannot help it.[8] {397} XII.").
const SENT = String.raw`(?<=(?:^|[.!?…:;]["'”’)\]]*\d{0,3})(?:\s*(?:\[\d+\]|\{\d+\}))*\s)`;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A RegExp that matches the heading of `label` in the work's text, or null
// when the corpus does not say how that work marks its sections.
function sectionMarker(author, work, label) {
  const p = parseLabel(label);
  if (!p) return null;
  const a = String(author || '').toLowerCase();
  const w = String(work || '').toLowerCase();
  const n = p.chapter;
  const r = toRoman(n);
  if (a.includes('seneca') && /letters|epistul/.test(w)) {
    return new RegExp(`LETTER ${n}\\.`);
  }
  if (a.includes('seneca') && /anger/.test(w)) {
    // Book.chapter, chapters numbered in arabic: "2. Whither, say you…"
    return new RegExp(`${SENT}${n}\\. (?=["“‘'(]?[A-Z])`);
  }
  if (a.includes('seneca')) {
    // The dialogues number chapters in roman after a sentence end:
    // "II. Why do many things…". Chapter I follows the work's title.
    return new RegExp(`${SENT}${r}\\. (?=["“‘'(]?[A-Z])`);
  }
  if (a.includes('epictetus') && /discourses/.test(w)) {
    // "XI Certain Miscellaneous Matters". Chapter I comes after "Book II".
    if (n === 1) return new RegExp(`Book ${toRoman(p.book || 1)} I (?=[A-Z])`);
    return new RegExp(`${SENT}${r} (?=[A-Z][a-z])`);
  }
  if (a.includes('cicero') && /paradox/.test(w)) return new RegExp(`SECTION ${n}\\.`);
  if (a.includes('diogenes') && /book vii/.test(w)) return new RegExp(`SECTION ${n}\\.`);
  if (a.includes('cicero') && /de fato|on fate/.test(w)) return new RegExp(`CHAPTER ${n}\\.`);
  if (a.includes('cicero') && /natura deorum|nature of the gods/.test(w)) {
    return new RegExp(`SECTION ${p.book !== null ? `${p.book}\\.` : ''}${n}\\.`);
  }
  return null;
}

// Index in `text` where the heading of `label` begins, searching from `from`.
function findSection(text, author, work, label, from = 0) {
  const re = sectionMarker(author, work, label);
  if (!re) return -1;
  const g = new RegExp(re.source, 'g');
  g.lastIndex = from;
  const m = g.exec(text);
  return m ? m.index : -1;
}

// Words of `text` from `at`, enough to find that place again unambiguously.
function phraseAt(text, at, words = 7) {
  const rest = text.slice(at).replace(/\s+/g, ' ').trim();
  const out = rest.split(' ').slice(0, words).join(' ');
  return out;
}

// Spans for a reading over sections first..last of one work, given the
// stitched text of every chunk the reading draws on. Returns
// { spans, start, end } or null when the opening heading is not in the text.
// A missing close (the reading runs to the end of the work, or the next
// heading is beyond the chunks given) leaves `until` null.
function spanForSections(text, author, work, first, last) {
  const start = findSection(text, author, work, first);
  if (start < 0) return null;
  const after = nextLabel(last);
  const end = after ? findSection(text, author, work, after, start + 1) : -1;
  return {
    start,
    end: end < 0 ? text.length : end,
    spans: [{ from: phraseAt(text, start), until: end < 0 ? null : phraseAt(text, end) }],
  };
}

// Spans and chunks for a reading, one piece per run of consecutive chunks.
// `segments` are the reading's chunks grouped into runs, each sorted by
// chunk_index; `neighbour(i)` returns the chunk at index i of the same work
// (or null), so a piece can reach into the window before or after it for its
// opening or closing heading. Returns { spans, chunks } with the chunks the
// spans actually touch, or null when any piece's opening heading cannot be
// found (the caller keeps the reading as it was and says so).
function boundsForSegments(author, work, segments, neighbour, reach = 3) {
  const { stitch } = require('../library');
  const spans = [];
  const chunks = [];
  for (const seg of segments) {
    if (!seg.length) continue;
    const sec = coveredSections(seg[0].section_label, seg[seg.length - 1].section_label);
    if (!sec || !sectionMarker(author, work, sec.first)) return null;
    let lo = seg[0].chunk_index, hi = seg[seg.length - 1].chunk_index;
    let found = null, win = null, starts = null;
    for (let k = 0; k <= reach; k++) {
      win = [];
      for (let i = lo - 1 - k; i <= hi + 1 + k; i++) {
        const c = (i >= lo && i <= hi) ? seg.find(x => x.chunk_index === i) : neighbour(i);
        if (c) win.push(c);
      }
      const st = stitch(win.map(c => c.chunk_text));
      const r = spanForSections(st.text, author, work, sec.first, sec.last);
      starts = st.starts;
      if (r && r.spans[0].until) { found = { ...r, text: st.text }; break; }
      if (r) found = { ...r, text: st.text };
    }
    if (!found) return null;
    spans.push(found.spans[0]);
    win.forEach((c, k) => {
      const s0 = starts[k];
      if (s0 === null || s0 === undefined) return;
      let e0 = found.text.length;
      for (let j = k + 1; j < starts.length; j++) if (starts[j] !== null && starts[j] !== undefined) { e0 = starts[j]; break; }
      if (s0 < found.end && e0 > found.start && !chunks.includes(c)) chunks.push(c);
    });
  }
  return { spans, chunks };
}

// Fold text for matching: case, quote style and spacing do not count.
// Returns the folded string and, for each of its characters, the index in
// `s` it came from, so a match maps back to the original text.
function fold(s) {
  const src = String(s || '');
  let out = '';
  const map = [];
  for (let i = 0; i < src.length; i++) {
    let ch = src[i];
    if (/\s/.test(ch)) {
      if (out.endsWith(' ')) continue;
      ch = ' ';
    } else if (/[‘’`]/.test(ch)) ch = "'";
    else if (/[“”]/.test(ch)) ch = '"';
    else if (/[–—]/.test(ch)) ch = '-';
    out += ch.toLowerCase();
    map.push(i);
  }
  return { out, map };
}

// Index of `phrase` in `text` at or after `from`, exact first, then folded
// (phrases are stored with their spacing collapsed, see phraseAt).
function locate(text, phrase, from = 0) {
  if (!phrase) return -1;
  const exact = text.indexOf(phrase, from);
  if (exact >= 0) return exact;
  const t = fold(text);
  const want = fold(phrase).out.trim();
  if (!want) return -1;
  let k = t.map.findIndex(i => i >= from);
  if (k < 0) return -1;
  const hit = t.out.indexOf(want, k);
  return hit < 0 ? -1 : t.map[hit];
}

// The [start, end) intervals of `text` a reading keeps. Null or empty spans
// keep everything. A span whose `from` cannot be found is skipped; if none can
// be found the whole text is kept, so a bad span never blanks a reading.
function keptIntervals(text, spans) {
  if (!Array.isArray(spans) || !spans.length) return [[0, text.length]];
  const out = [];
  let cursor = 0;
  for (const s of spans) {
    if (!s || !s.from) continue;
    const a = locate(text, s.from, cursor);
    if (a < 0) continue;
    let b = s.until ? locate(text, s.until, a + 1) : -1;
    if (b < 0) b = text.length;
    out.push([a, b]);
    cursor = b;
  }
  return out.length ? out : [[0, text.length]];
}

module.exports = {
  toRoman,
  labelParts,
  parseLabel,
  nextLabel,
  coveredSections,
  sectionMarker,
  findSection,
  phraseAt,
  spanForSections,
  boundsForSegments,
  locate,
  keptIntervals,
};
