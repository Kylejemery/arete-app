# Re-ingest: Epictetus, *Enchiridion*, tr. Thomas Wentworth Higginson (1890), 2026-12-10

Kyle asked for Higginson's *Enchiridion* to be re-ingested one chapter per
row ("Re-ingest it", 2026-12-10). The live rows were 400-word windows cut on
2026-06-03 from Gutenberg 45109, the 1948 Liberal Arts Press reprint: windows
that cross chapters, locators such as "24–25", no `source_url` or
`edition_year`, and (until PR 509 deprecated them) the reprint's bibliography,
footnotes, publisher's catalogue and licence. Source slug
`epictetus-enchiridion-higginson-1890`, batch `enchiridion-higginson-2026-12`
(`pd-ingest/sources.js`, parser `pd-ingest/parsers/perseus-tei.js`).

| Step | State |
| --- | --- |
| Text read and parsed | Done: 53 chapters, 6,635 words, 6 notes (`pd-ingest/test/perseus-tei.test.js`) |
| Staged | **No.** `stage.js --sql` builds the rows; nothing is written until Kyle says yes |
| Promoted into `rag_corpus` | **No.** Kyle approves at review and runs promote |

## The source

The Perseus Digital Library's TEI of Higginson, from
**PerseusDL/canonical-greekLit** at the same pinned commit as Long's:

- file `data/tlg0557/tlg002/tlg0557.tlg002.perseus-eng4.xml`
  (`urn:cts:greekLit:tlg0557.tlg002.perseus-eng4`)
- commit `8eaad8b8140c96ff6dbbb3aa750af81b88e46807`
- sha256 `8e100b32130bbd3053a0ad5264fc01152859621aaa3e62b30a792d108c071aa2`,
  46,204 bytes, committed under `data/raw/epictetus-enchiridion-higginson-1890/`

The TEI header names the printed source: *The Works of Epictetus, His
Discourses, in Four Books, the Enchiridion, and Fragments*, tr. Thomas
Wentworth Higginson, New York: Thomas Nelson and Sons, 1890. Higginson's
translation first appeared in 1865; `edition_year` is 1890, the printing
transcribed.

Why this file and not the Gutenberg text already in the repo: the 1890
edition has the standard chapter numbering (1 to 53, chapter for chapter with
Long's), and none of the 1948 reprint's apparatus. The reprint's L and LI each
hold two standard chapters, and its XXIX prints the text of *Discourses* 3.15
where the 1890 edition prints only Higginson's note (the reprint's heading
reads "XXIX[2]", which the old chunker did not recognise, so its rows ran 28
and 29 together).

## License

Published in 1890 (first in 1865), before 1931: public domain in the United
States. `license_status = 'public_domain_us'`, `quotable_on_air = true`.
Perseus's encoding is CC BY-SA; the evidence credits Perseus.

## Extraction

- **One chunk per chapter**, `locator` "1" to "53", `section_label`
  "Chapter N". Chapter 33 (the longest) is 665 words and kept whole.
- **Chapter 29.** The 1890 edition prints only Higginson's note that the
  chapter "is the same with the fifteenth of the third book of the
  Discourses". It is kept as printed, as the body of chapter 29, so the
  Library shows why the chapter is short. It can be dropped instead with one
  more fix if Kyle prefers.
- **Notes.** Carter's note on 27 and Higginson's on 32 are `<note>`s in the
  TEI. The sources of the four maxims in 53 (Cleanthes, Euripides, *Crito*,
  *Apology*) are inline `<bibl>`s with a stray "-H." after each; in print they
  were footnotes, and the reprint keeps them as notes 8 to 11. They become
  notes on 53. Six note chunks in all; on promotion they are author
  `Thomas Wentworth Higginson`, work `Notes to Enchiridion`, `scholarship`.
- **Transcription slips corrected** (`parse.fixes`, each must still match):
  "be .nobody" (24), "he. has them" (25), "his- correction" (30), "ever}"
  for "every" (31), and "-" for a dash after a comma in 16, 32, 33 and 34
  ("itself,—for another", "trembling,—but", "drink,—the vulgar topics",
  "time,—that in which"). They were found by comparing the built text word
  by word with the 1948 reprint of the same translation
  (`texts/epictetus-enchiridion.txt`). Every other difference is the
  reprint's modernised spelling ("toward", "anyone", "travelers"), its
  chapter 29, or a reading where the 1890 text is the better one
  ("effected", not "affected", in 31). The printed 1890 page was not
  checked: archive.org was refused by the session's egress proxy. Higginson's note signatures are
  normalised to "—H." as Carter's reads "—C.", and the two prose quotations
  in 53 get their quotation marks.

## What it replaces

`supersedes: { author: 'Epictetus', work: 'Enchiridion', translator: 'Thomas
Wentworth Higginson' }`. On promotion, after the new rows are in, promote.js
deprecates every live row of that work and translator: the 22 window rows
(`chunk_index` 7 to 28) live on 2026-12-10. The work name stays
`Enchiridion`, so the Library keeps its entry. New rows take `chunk_index`
41 onward (after the old rows' 40), so the unique key does not collide.

`ingest.js` no longer lists `epictetus-enchiridion.txt`: running it would
upsert window or chapter rows over `chunk_index` values the new rows hold.
For the same reason the failed nightly-queue job for Gutenberg 45109
(`corpus_ingestion_queue` 9ecfa997, "fetch failed" on 2026-06-29) is set to
`skipped` on Kyle's word (migration
`*_skip_failed_higginson_enchiridion_queue_job.sql`): a retry would have
upserted paragraph windows over the new rows.

Two `concept_passage_map` rows point at old Higginson rows (one off topic,
one on a row already deprecated); neither is approved, and nothing else
references them.

## The eight tests (ACQUISITION_PLAN Part 4)

The work is already admitted; these are rerun for the new edition.

1. **Provenance.** Pass. Higginson's translation, Thomas Nelson and Sons,
   1890, transcribed by the Perseus Digital Library at Tufts.
2. **Argues or asserts.** Pass, as a primary text.
3. **Question map cell.** Registered through Long's translation (Q04, Q05,
   Q07, Q14). The same work in a second translation is not registered twice.
4. **Does the corpus need it.** Pass. It replaces a damaged ingest of a text
   the corpus already relies on.
5. **Chunks well.** Pass. One precept per chunk.
6. **Legal form.** Public domain, verbatim.
7. **Commitment that will leak.** None beyond Stoic doctrine.
8. **Still true in ten years.** Not empirical; no `review_by`.

## What going live involves (waits on Kyle)

1. Stage: run the SQL from `node pd-ingest/stage.js --slug
   epictetus-enchiridion-higginson-1890 --sql <file>` through the Supabase
   connector. It writes one `corpus_staging_sources` row and 59
   `corpus_staging_chunks` rows (53 chapters, 6 notes), and nothing in
   `rag_corpus`.
2. Approve: Kyle sets the staging status to `approved`.
3. Promote: `node pd-ingest/promote.js --slug
   epictetus-enchiridion-higginson-1890` from a machine with `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY`. It embeds 59 chunks with
   `text-embedding-3-small` (about 9,000 tokens, well under a cent), inserts
   53 rows as `Enchiridion` and 6 note rows, then deprecates the 22 old rows.
