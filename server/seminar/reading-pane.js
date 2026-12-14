// ---------------------------------------------------------------------------
// The printed text of a full_text_corpus reading in the seminar classroom.
//
// A reading's rag_chunk_ids are retrieval chunks, not reading text:
// consecutive chunks overlap by a few hundred characters and carry no
// paragraph breaks. Printed raw, a Seneca letter cut into three chunks shows
// its seams twice over and runs as one unbroken block, which on a phone is an
// endless scroll. This joins a reading's passages the way the Library reader
// joins a folio (server/library.js): each passage loses the opening it
// repeats from the passage before it, the transcription markup is scrubbed,
// and the text is set in paragraphs. A passage the overlap swallows whole is
// dropped. Each passage keeps its chunk id and label, so the classroom can
// still link it to its place in the Library.
//
// A reading's text_spans (server/seminar/reading-bounds.js) cut the stitched
// text to where the reading begins and ends: the first chunk usually starts
// in the section before, and the last runs into the section after. A passage
// the spans leave out entirely is dropped, and a boundary passage whose label
// is a range ("On Providence 1–On Providence 2") is labelled with the section
// it now shows. Without spans the whole text is kept, as before.
//
// Only full_text_corpus readings pass through here. Own-copy readings carry
// corpus summaries, which are not cut from a continuous text.
// ---------------------------------------------------------------------------
const { stitch, formatReadable } = require('../library');
const { keptIntervals, labelParts } = require('./reading-bounds');

// The label a boundary passage shows once the spans have cut it: a range
// label names both sections, the passage now shows only one of them.
function boundaryLabel(label, cutStart, cutEnd) {
  const parts = labelParts(label);
  if (parts.length !== 2) return label;
  if (cutStart) return parts[1];
  if (cutEnd) return parts[0];
  return label;
}

function readablePassages(passages, spans = null) {
  const list = (passages || []).filter(p => p && typeof p.text === 'string');
  if (!list.length) return [];
  const { text, starts } = stitch(list.map(p => p.text));
  const kept = keptIntervals(text, spans);
  const trimmed = Array.isArray(spans) && spans.length > 0;
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const start = starts[i];
    if (start === null || start === undefined) continue;
    let end = text.length;
    for (let j = i + 1; j < starts.length; j++) {
      if (starts[j] !== null && starts[j] !== undefined) { end = starts[j]; break; }
    }
    const pieces = [];
    let cutStart = false, cutEnd = false;
    for (const [a, b] of kept) {
      const s = Math.max(start, a), e = Math.min(end, b);
      if (e <= s) continue;
      if (s > start) cutStart = cutStart || pieces.length === 0;
      if (e < end) cutEnd = true;
      const piece = formatReadable(text.slice(s, e).trim()).trim();
      if (piece) pieces.push(piece);
    }
    const body = pieces.join('\n\n');
    if (!body) continue;
    const p = { ...list[i], text: body };
    if (trimmed && p.section_label) p.section_label = boundaryLabel(p.section_label, cutStart, cutEnd);
    out.push(p);
  }
  return out;
}

module.exports = { readablePassages };
