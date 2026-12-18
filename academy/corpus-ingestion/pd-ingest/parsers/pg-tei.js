// pd-ingest/parsers/pg-tei.js — a Project Gutenberg TEI file (the older
// "PGTEI" TEI.2 dialect Gutenberg's DP team produced around 2010 to 2012):
// unnumbered <div>s, each opened by a <head>, holding <p>, <quote>, <lg> and
// <table> blocks, with <pb n="..."/> page breaks and <note place="foot">
// footnotes inline where they are called. Written for Haldane and Kemp's
// Schopenhauer, The World as Will and Idea (Gutenberg #38427, #40097,
// #40868), and read against those files.
//
// A PGTEI file has no citation markup, so the source says what each heading
// is. `options.headAction(headText, state)` returns one of:
//
//   { skip: true }                 drop everything up to the next heading
//   { stop: true }                 drop the rest of the file
//   { unit: '3.21', key, label,    start a citable division: cite prefix,
//     sectionMarker?, keepFrom?,   a key for the parent, a label, and
//     keepThrough? }               optionally a pattern that opens numbered
//                                  sections inside it (Schopenhauer's "§ 1.")
//                                  or a pair of patterns that keep only the
//                                  blocks between them
//   { context: 'label prefix' }    a heading above the units (a Book, the
//                                  Supplements to a Book): remembered and
//                                  handed to later headAction calls as state
//   { ignore: true }               a heading that is neither text nor a
//                                  division (a sub-title under a Book)
//   { subhead: true }              a heading inside a unit ("Note On What Has
//                                  Been Said About Bichat"): kept as a
//                                  paragraph of the unit's text
//
// A heading headAction does not recognise refuses the source, so a file whose
// structure is not what the source entry expects never stages.
//
// What it does with the text:
//   - each paragraph is a section, cited "<unit>.<n>" (or, in a unit with
//     a sectionMarker, "<unit>.<section>.<n>", parent the numbered section),
//     so a chunk never crosses a section, chapter or preface;
//   - a paragraph over `splitOver` words (default 600) is cut at sentence ends
//     into parts of about `partWords` (default 420). The parts are sections of
//     their own, marked `cont`, and the chunker joins a part to the one before
//     it with a space, not a paragraph break, so a chunk reads as printed;
//   - a footnote stays with the author's text, because in this book the notes
//     are Schopenhauer's own: it leaves the sentence that calls it and follows
//     the paragraph as a section of its own, "[Note: …]", in the same unit, so
//     the chunker keeps it beside its paragraph. A note on a chapter heading ("This chapter
//     is connected with § 54 …") opens the chapter as "[…]";
//   - <q> is printed with quotation marks (the TEI drops the printed marks),
//     verse lines are joined with " / ", a table row is a line of cells joined
//     with " | ", and a figure is "[Figure: <its description>]";
//   - each section carries the printed pages it runs over, from <pb>;
//   - `fixes` ([pattern, replacement, label]) are applied to the raw XML
//     first. Each must match, or the source is refused. For a work in several
//     files, `fixes` may be an object keyed by volume number.
//
// The volume (from the title, "(Vol. 2 of 3)") is carried in each section's
// parent ("v2|ch18"), so a source's locatorOf can name it.

const { htmlToText, nfc, countWords } = require('../lib');
const { renderQuotes } = require('./perseus-tei');

const BLOCK = /<head\b[^>]*>([\s\S]*?)<\/head>|<p\b[^>]*>([\s\S]*?)<\/p>|<quote\b[^>]*>([\s\S]*?)<\/quote>|<lg\b[^>]*>([\s\S]*?)<\/lg>|<table\b[^>]*>([\s\S]*?)<\/table>|<pb\b[^>]*\bn=['"]([^'"]+)['"][^>]*\/>/g;
const NOTE_MARK = /\u0004(\d+)\u0004/g;
const PAGE_MARK = /\u0003([^\u0003]+)\u0003/g;

// Abbreviations after which a full stop does not end a sentence.
const ABBREV = new Set(('mr mrs dr st sts cf vol vols ch chap chaps p pp ed eds edit no nos sect sects disp lib art arts fol op cit viz etc ib ibid id seq sq l ll v vv ver vs epist ep tusc metaph trans tr fig cap lect comp comm prof rev esq diog laert plut arist eth nat hist phys rep enn sen ep epp bk bks ii iii iv vi vii viii ix xi xii xiii xiv xv xvi xvii xviii xix xx').split(' '));

// Words with a letter or digit, so the " / " between verse lines is not one.
const wordsIn = (t) => String(t).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

function pageLabel(n) {
  const s = String(n).trim();
  return /^\d+$/.test(s) ? String(Number(s)) : s;
}

// Inline markup out, without leaving a space of its own.
function inline(html) {
  return renderQuotes(String(html))
    .replace(/<figure\b[\s\S]*?<\/figure>/g, (f) => {
      const one = (re) => ((f.match(re) || [])[1] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      const head = one(/<head>([\s\S]*?)<\/head>/) || 'Figure';
      const desc = one(/<figDesc>([\s\S]*?)<\/figDesc>/).replace(/^Illustration:?\s*/, '');
      return ` [${desc ? `${head}: ${desc}` : head}] `;
    })
    .replace(/<anchor\b[^>]*\/>|<index\b[^>]*\/>/g, '')
    .replace(/<\/?(foreign|gloss|title|bibl|hi|emph|name|ref|sic|corr)\b[^>]*>/g, '')
    .replace(/<\/l>\s*<l\b[^>]*>/g, ' / ')
    .replace(/<\/?(l|lg|quote)\b[^>]*>/g, ' ');
}

function tableRows(html) {
  return [...html.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((r) => [...r[1].matchAll(/<cell\b[^>]*>([\s\S]*?)<\/cell>/g)]
    .map((c) => inline(c[1]).replace(/\s+/g, ' ').trim()).join(' | '));
}

// Paragraph text from a block: tags out, page breaks and note calls kept as
// sentinels, whitespace collapsed. Several paragraphs if the block holds them.
function blockParagraphs(html) {
  const withPages = String(html).replace(/<pb\b[^>]*\bn=['"]([^'"]+)['"][^>]*\/>/g, (_m, p) => `\u0003${pageLabel(p)}\u0003`);
  return htmlToText(inline(withPages)).split(/\n{2,}/).map((p) => tidy(p)).filter((p) => p.replace(PAGE_MARK, '').replace(NOTE_MARK, '').trim());
}

function tidy(s) {
  return nfc(s).replace(/[ \t\r\f\v\n]+/g, ' ').replace(/\s+([,.;:!?\])])/g, '$1').trim();
}

// Character offsets in `text` where a new sentence may begin.
function sentenceStarts(text) {
  const out = [];
  const re = /([.!?])([”’"')\]]*)\s+(?=[“‘"'(\[]?[A-Z])/g;
  for (const m of text.matchAll(re)) {
    const before = text.slice(0, m.index);
    const word = (before.match(/([A-Za-z]+)$/) || [])[1] || '';
    if (m[1] === '.' && (ABBREV.has(word.toLowerCase()) || word.length === 1)) continue;
    out.push(m.index + m[0].length);
  }
  return out;
}

// Cut a paragraph into parts at sentence starts, each near `partWords`.
function splitParagraph(text, { splitOver, partWords }) {
  const plain = (t) => t.replace(PAGE_MARK, ' ').replace(NOTE_MARK, '');
  const total = countWords(plain(text));
  if (total <= splitOver) return [text];
  const n = Math.ceil(total / partWords);
  const starts = sentenceStarts(text);
  if (!starts.length) return [text];
  const wordsAt = (i) => countWords(plain(text.slice(0, i)));
  const cuts = [];
  for (let k = 1; k < n; k++) {
    const want = (total * k) / n;
    let best = null;
    for (const s of starts) {
      if (cuts.length && s <= cuts[cuts.length - 1]) continue;
      const d = Math.abs(wordsAt(s) - want);
      if (best == null || d < best.d) best = { s, d };
    }
    if (best && best.d < partWords / 2) cuts.push(best.s);
  }
  const parts = [];
  let at = 0;
  for (const c of cuts) { parts.push(text.slice(at, c).trim()); at = c; }
  parts.push(text.slice(at).trim());
  return parts.filter(Boolean);
}

function parse(xml, options = {}) {
  const reasons = [];
  const warnings = [];
  const splitOver = options.splitOver || 600;
  const partWords = options.partWords || 420;
  const headAction = options.headAction || (() => ({ unknown: true }));
  let src = String(xml);

  const title = (src.match(/<title\b[^>]*>([\s\S]*?)<\/title>/) || [])[1] || '';
  const volume = (title.match(/\(Vol\.\s*(\d+)\s+of/i) || [])[1] || '1';
  const fixes = Array.isArray(options.fixes) ? options.fixes : ((options.fixes || {})[volume] || []);

  for (const [re, to, label] of fixes) {
    const n = (src.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`)) || []).length;
    if (!n) reasons.push(`fix no longer matches: ${label}`);
    else warnings.push(`fix: ${label} (${n}×)`);
    src = src.replace(re, to);
  }

  const bodyAt = src.search(/<body\b/);
  const bodyEnd = src.lastIndexOf('</body>');
  if (bodyAt < 0 || bodyEnd < 0) return { front: '', sections: [], notes: [], reasons: ['no <body> in the TEI'], warnings, rawText: htmlToText(src) };

  // Footnotes out first: some hold paragraphs of their own.
  const notes = [];
  const body = src.slice(bodyAt, bodyEnd).replace(/<note\b[^>]*>([\s\S]*?)<\/note>/g, (_m, inner) => {
    notes.push(htmlToText(inline(inner)).split(/\n{2,}/).map(tidy).filter(Boolean).join(' '));
    return `\u0004${notes.length - 1}\u0004`;
  });
  const noteText = (i) => notes[Number(i)];

  const sections = [];
  const state = { context: null, volume };
  let unit = null;
  let mode = 'front'; // front (before the first unit), unit, skip, stop
  let page = null;
  let skippedWords = 0;
  let pending = []; // blocks met in a numbered unit before its first section
  const markersSeen = [];

  const parentOf = (u, n) => `v${volume}|${u.sectionMarker ? `${u.key}${n}` : u.key}`;
  const citeOf = (u) => (u.sectionMarker ? `${u.unit}.${u.section}.${++u.k}` : `${u.unit}.${++u.k}`);

  function emitParagraph(text) {
    const label = unit.sectionMarker ? `${unit.label}, § ${unit.section}` : unit.label;
    const called = [...text.matchAll(NOTE_MARK)].map((m) => m[1]);
    const clean = (t) => tidy(t.replace(NOTE_MARK, ''));
    const push = (part, cont) => {
      const pages = page ? [page] : [];
      const body = clean(part.replace(PAGE_MARK, (_m, p) => { page = p; if (!pages.includes(p)) pages.push(p); return ' '; }));
      sections.push({ cite: citeOf(unit), parent: parentOf(unit, unit.section), label, pages, text: body, cont, notes: [] });
    };
    splitParagraph(text, { splitOver, partWords }).forEach((part, i) => push(part, i > 0));
    // Each note it calls follows as a section of its own, so a long note
    // neither swells the paragraph past the chunk maximum nor is cut from it.
    for (const id of called) {
      splitParagraph(`[Note: ${noteText(id)}]`, { splitOver, partWords }).forEach((part, i) => push(part, i > 0));
    }
  }

  for (const m of body.matchAll(BLOCK)) {
    if (mode === 'stop') break;
    if (m[6] != null) { page = pageLabel(m[6]); continue; }

    if (m[1] != null) {
      const headNotes = [...m[1].matchAll(NOTE_MARK)].map((x) => noteText(x[1]));
      const headText = tidy(htmlToText(inline(m[1].replace(NOTE_MARK, ''))));
      const a = headAction(headText, state) || { unknown: true };
      if (a.unknown) { reasons.push(`heading not recognised: "${headText}"`); mode = 'skip'; continue; }
      if (a.stop) { mode = 'stop'; continue; }
      if (a.ignore) continue;
      if (a.skip) { mode = 'skip'; unit = null; continue; }
      if (a.context != null) { state.context = a.context; continue; }
      if (a.subhead) {
        if (mode === 'unit' && unit && (!unit.sectionMarker || unit.section != null)) emitParagraph(headText);
        else if (mode === 'unit') reasons.push(`sub-heading "${headText}" before the first numbered section`);
        continue;
      }
      if (a.unit != null) {
        if (pending.length) reasons.push(`${pending.length} block(s) before the first numbered section of "${unit && unit.label}"`);
        pending = [];
        unit = { ...a, k: 0, section: null, keeping: !a.keepFrom };
        mode = 'unit';
        for (const n of headNotes) {
          if (unit.sectionMarker) { reasons.push(`a note on the heading "${headText}" of a numbered unit`); continue; }
          sections.push({ cite: citeOf(unit), parent: parentOf(unit), label: unit.label, pages: page ? [page] : [], text: `[${n}]`, cont: false, notes: [] });
        }
        continue;
      }
      reasons.push(`headAction returned nothing usable for "${headText}"`);
      continue;
    }

    const paras = m[5] != null ? tableRows(m[5]) : blockParagraphs(m[2] ?? m[3] ?? m[4]);
    if (mode !== 'unit') {
      skippedWords += paras.reduce((n, p) => n + wordsIn(p.replace(PAGE_MARK, ' ').replace(NOTE_MARK, ' ')), 0);
      // A page break inside skipped text still moves the page on.
      for (const p of paras) for (const x of p.matchAll(PAGE_MARK)) page = x[1];
      continue;
    }

    for (const p of paras) {
      const plain = tidy(p.replace(PAGE_MARK, ' ').replace(NOTE_MARK, ''));
      if (unit.keepFrom || unit.keepThrough) {
        if (!unit.keeping && unit.keepFrom && unit.keepFrom.test(plain)) unit.keeping = true;
        if (!unit.keeping || unit.done) {
          skippedWords += wordsIn(plain);
          for (const x of p.matchAll(PAGE_MARK)) page = x[1];
          continue;
        }
        if (unit.keepThrough && unit.keepThrough.test(plain)) unit.done = true;
      }
      if (unit.sectionMarker) {
        const mk = plain.match(unit.sectionMarker);
        const n = mk ? mk[1] : null;
        if (n != null) {
          unit.section = n;
          unit.k = 0;
          markersSeen.push(Number(n));
          for (const q of pending) emitParagraph(q);
          pending = [];
        } else if (unit.section == null) {
          pending.push(p);
          continue;
        }
      }
      emitParagraph(p);
    }
  }

  if (skippedWords) warnings.push(`vol. ${volume}: ${skippedWords} words outside the cited divisions left out (front matter, translators' matter, index)`);

  return {
    front: '', sections, notes: [], reasons, warnings,
    licenseEvidence: [], rawText: htmlToText(src),
    volume, markersSeen,
  };
}

function inspect(xml) {
  const src = String(xml);
  return {
    heads: [...src.matchAll(/<head\b[^>]*>([\s\S]*?)<\/head>/g)].map((m) => tidy(htmlToText(m[1].replace(/<note\b[\s\S]*?<\/note>/g, '')))),
  };
}

module.exports = { parse, inspect, splitParagraph, sentenceStarts };
