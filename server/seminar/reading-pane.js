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
// Only full_text_corpus readings pass through here. Own-copy readings carry
// corpus summaries, which are not cut from a continuous text.
// ---------------------------------------------------------------------------
const { stitch, formatReadable } = require('../library');

function readablePassages(passages) {
  const list = (passages || []).filter(p => p && typeof p.text === 'string');
  if (!list.length) return [];
  const { text, starts } = stitch(list.map(p => p.text));
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const start = starts[i];
    if (start === null || start === undefined) continue;
    let end = text.length;
    for (let j = i + 1; j < starts.length; j++) {
      if (starts[j] !== null && starts[j] !== undefined) { end = starts[j]; break; }
    }
    const body = formatReadable(text.slice(start, end).trim()).trim();
    if (!body) continue;
    out.push({ ...list[i], text: body });
  }
  return out;
}

module.exports = { readablePassages };
