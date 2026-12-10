# Admission: Hierocles, *Ethical Fragments*, tr. Thomas Taylor (1822), 2026-12-10

Kyle asked for Thomas Taylor's translation of Hierocles to be added to the
corpus ("Add Taylor's Hierocles"). The reason is the Circles of Concern
exhibit in the Garden: it shipped with every Hierocles line in our own words,
because no translation of the circles passage was in the corpus to check a
quotation against. With Taylor transcribed and tested, the exhibit now quotes
him word for word. Source slug `hierocles-ethical-fragments-taylor-1822`,
batch `hierocles-taylor-2026-12` (`pd-ingest/sources.js`, parser
`pd-ingest/parsers/perseus-tei.js`).

| Step | State |
| --- | --- |
| Text read and parsed | Done: 7 fragments, 22 printed paragraphs, 7,320 words, Taylor's footnotes 36 to 53. Every word of the transcription's body is in the built chunks, in order (checked word by word in `pd-ingest/test/hierocles-taylor.test.js`) |
| Staged | **No.** `stage.js --sql` builds the staging rows (20 body chunks, 18 note chunks); they are not written to `corpus_staging_*` until Kyle says yes |
| Promoted into `rag_corpus` | **No.** Kyle approves at review |

The corpus holds no Hierocles, so the source supersedes nothing.

## The source

Thomas Taylor, tr., *Political Fragments of Archytas, Charondas, Zaleucus,
and other Ancient Pythagoreans, Preserved by Stobæus; and also, Ethical
Fragments of Hierocles, the Celebrated Commentator on the Golden Pythagoric
Verses, Preserved by the Same Author*. Chiswick: printed by C. Whittingham for
the translator, 1822. The Hierocles section is pp. 75 to 115, with Taylor's
footnotes 36 to 53.

It was read from **Project Gutenberg eBook #75184** (released 2025-01-23),
which the Online Distributed Proofreading Team produced from Internet Archive
page images. The eBook's header gives the 1822 Chiswick imprint and Taylor as
translator, and its page numbers are the printed book's.

The session's egress proxy refused downloads from gutenberg.org, archive.org,
Wikisource and HathiTrust. The text was therefore read in a browser, on
Gutenberg's own HTML page for the eBook, and typed out by hand into TEI:
`data/raw/hierocles-ethical-fragments-taylor-1822/hierocles-ethical-fragments-taylor-1822.xml`,
sha256 `7cc1a40244b193c19dcb1af1b472cb587c15f5cd4ac9c8735658649e80037270`,
58,850 bytes, with a manifest that says how it was made. `fetch.js` was not
used; the file is read through `localFiles`.

What that means for trust. The text Gutenberg publishes is a proofread
transcription, not raw OCR, and no correction of ours was needed or made.
The risk is in the hand transcription itself. It is checked three ways: the
word by word test proves that the chunks hold every word of the TEI body and
nothing else; the exhibit test proves that every quotation on the page is in
the transcription; and the structure check confirms seven fragments, page
breaks in order and notes 36 to 53 each once. None of these would catch a word
mistyped in the transcription itself. The page has not been compared with the 1822
page images.

## License

Published in 1822, before 1931: public domain in the United States.
`license_status = 'public_domain_us'`, `quotable_on_air = true`. Project
Gutenberg's own license terms cover its eBook files and trademark, not the
public domain text, and nothing of Gutenberg's (header, footer, transcriber's
note) is kept.

## Extraction

- **Encoding.** Each fragment is a chapter (1 to 7) and each printed paragraph
  a section, numbered by us. `<pb n="..."/>` marks where each printed page
  begins. Italics are kept as `<hi rend="italic">`. Verse is
  `<quote><l>...</l></quote>`, and its lines are joined with " / ".
  "THE END." is dropped.
- **Two new parser options**, both opt in, so no other source changes (every
  existing source builds to the same chunks before and after, checked by hash):
  - `pages: true` turns `<pb>` into printed pages, so each chunk carries the
    pages it runs over. A page break at the very start of a paragraph belongs
    to that paragraph, not to the one before (`splitMarked`'s new
    `leadingPages`).
  - `noteNumbers: true` keeps each note under the number Taylor printed
    ("Note 51"), instead of counting from 1.
- One small change to every source's text tidy: a space before a closing `)`
  or `]` is removed, as one before a comma already was. It arose where a
  footnote sat just inside Taylor's editorial brackets. No other source's
  chunks change.
- **Chunks.** 20 body chunks, cited by fragment and printed pages
  ("Fragment 6, pp. 106–107") and labelled with Taylor's fragment heading
  ("How we ought to conduct ourselves towards our [other] kindred"). Chunks
  never cross a fragment. Two paragraphs, 3.1 (739 words) and 5.6 (762
  words), are over the soft limit and kept whole, since the chunker never
  splits a paragraph.
- **Notes.** Taylor's 18 footnotes leave the body and are staged as note
  chunks linked to their chunk. On promotion they become author `Thomas
  Taylor`, work `Notes to Ethical Fragments (tr. Taylor)`, `scholarship`,
  never quotable. Note 51 (696 words, mostly Pope's *Essay on Man*) is the
  longest.
- **Departures from the printed page**: only Project Gutenberg's three
  corrections, recorded in the TEI header: "separated" for "seperated"
  (p. 81), "affairs" for a line broken "af-affairs" (p. 98), and "th'" for
  "the'" in note 51.
- Taylor's own square brackets, which mark words he supplied where the Greek
  is defective, are kept as printed.

## The eight tests (ACQUISITION_PLAN Part 4)

1. **Provenance.** Pass. Taylor's translation, Chiswick, 1822, from
   Gutenberg's proofread transcription of the printed book.
2. **Argues or asserts.** Pass, as a primary text: Hierocles gives reasons
   for each duty (the country as a "secondary god", marriage as according
   with nature, the circles as a measure of what we owe).
3. **Question map cell.** Pass. Registered (on promotion) as Q08 defends
   (the circles, Fragment 6), Q06 defends (nature, reason and marriage,
   Fragment 5), Q10 defends (country and its laws, Fragments 2 and 5) and Q01
   defends (the gods never cause evil, Fragment 1).
4. **Does the corpus need it.** Pass. The corpus holds no Hierocles at all,
   and the circles passage is the standard ancient statement of how concern
   widens from the self to humankind (Q08). ACQUISITION_PLAN lists Hierocles'
   *Elements of Ethics* as wanted and not available; that is the papyrus
   work, which still has no public domain English. These are the other
   surviving Hierocles, the excerpts Stobaeus kept, and they hold the circles.
5. **Chunks well.** Pass. Taylor's paragraphs are argued units; the circles
   passage is one paragraph and one chunk.
6. **Legal form.** Public domain, verbatim.
7. **Commitment that will leak.** Three to know about.
   - Taylor was a Neoplatonist, and his notes say so: the gods as Proclus
     describes them (notes 37, 38, 43), and a remark on the "recent customs"
     of the fifth century that means Christianity (note 44). The notes are
     staged as Taylor's scholarship, never as Hierocles, and never quotable.
   - The fragments on marriage and the household (5 and 7) assign roles by
     sex as their age did, and Taylor translates them plainly. They are
     primary text, held as Hierocles' position, not the corpus's.
   - Attribution. Taylor gives the fragments to Hierocles of Alexandria, the
     fifth century Platonist who wrote on the Golden Verses. They are now
     generally given to Hierocles the Stoic, of the second century. The
     author is held as `Hierocles`, which the corpus agents already map to
     the Stoics, and `cleaning_note` records both views.
8. **Still true in ten years.** Not empirical; no `review_by`.

## What going live involves (waits on Kyle)

1. Stage: run the SQL from `node pd-ingest/stage.js --slug
   hierocles-ethical-fragments-taylor-1822 --sql <file>` through the Supabase
   connector. It writes one `corpus_staging_sources` row and 38
   `corpus_staging_chunks` rows, and nothing in `rag_corpus`.
2. Approve: Kyle sets the staging status to `approved` after reading the text.
3. Promote: `node pd-ingest/promote.js --slug
   hierocles-ethical-fragments-taylor-1822` from a machine with
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY`. It embeds
   38 chunks with `text-embedding-3-small` (about 12,000 tokens, well under a
   cent), inserts 20 rows as `Ethical Fragments (tr. Taylor)` and 18 note
   rows, writes the four question registrations, and probes
   `match_rag_corpus` for one of its own rows. Nothing is deprecated.

The exhibit's quotations do not depend on these steps: they are fixed text in
`lib/circles.ts` and `web/src/lib/circles.ts`, and
`pd-ingest/test/hierocles-taylor.test.js` checks each one word for word
against the committed transcription.
