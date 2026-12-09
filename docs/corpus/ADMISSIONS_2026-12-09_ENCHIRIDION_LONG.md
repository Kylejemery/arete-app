# Admission: Epictetus, *Encheiridion*, tr. George Long (1890 printing), 2026-12-09

Kyle asked for George Long's translation of the *Enchiridion* to be added to
the corpus. The reason is the "How Stoic is your week?" quiz: its approved
decisions say quotes are in Long's translation, and the corpus held the
*Enchiridion* only in Higginson's. Source slug
`epictetus-enchiridion-long-1890`, batch `enchiridion-long-2026-12`
(`pd-ingest/sources.js`, parser `pd-ingest/parsers/perseus-tei.js`).

| Step | State |
| --- | --- |
| Text read and parsed | Done: 53 chapters, 8,154 words, 41 of Long's notes. Every word of the TEI body is in the built chunks, in order (checked word by word in `pd-ingest/test/perseus-tei.test.js`) |
| Staged | **No.** `stage.js --sql` builds the staging rows (53 body chunks, 41 note chunks); they are not written to `corpus_staging_*` until Kyle says yes |
| Promoted into `rag_corpus` | **No.** Kyle approves at review |

Higginson's *Enchiridion* stays live as it is. This is a second translation
beside it, so the source supersedes nothing.

## The source

Project Gutenberg was the first choice and the session's egress proxy refused
it. The text comes, as Perrin's *Cato the Younger* did, from the Perseus
Digital Library's source repository, **PerseusDL/canonical-greekLit**:

- file `data/tlg0557/tlg002/tlg0557.tlg002.perseus-eng3.xml`
  (`urn:cts:greekLit:tlg0557.tlg002.perseus-eng3`)
- pinned at commit `8eaad8b8140c96ff6dbbb3aa750af81b88e46807` (2026-12-08)
- sha256 `bb8befcde4dab99b2326c3d4d5510bb3bd3391cfbd1d595023e1eb9b656b0fe4`,
  61,575 bytes, committed under `data/raw/epictetus-enchiridion-long-1890/`
  with a manifest

The TEI header names its source: *The Discourses of Epictetus, with the
Encheridion and Fragments*, tr. George Long, London: George Bell and Sons,
1890. The repository's catalogue file gives 1887 for the same edition; the
TEI header, which describes the printed copy transcribed, is followed. Long's
translation first appeared in 1877, which is the `edition_year` the corpus
holds for his *Discourses*. `edition_year` here is 1890, the printing the text
was taken from, and `edition` records both dates.

## License

Published in 1890 (first in 1877), before 1931: public domain in the United
States. `license_status = 'public_domain_us'`, `quotable_on_air = true`. The
TEI header licenses Perseus's encoding under CC BY-SA; the evidence says so and
credits Perseus.

## Extraction

- **One chunk per chapter**, cited by Long's chapter number (`locator` "1" to
  "53"), `section_label` "Chapter N". The Perseus TEI has chapters and no
  sections, so the parser now treats a chapter with no section divisions as
  its own citation. Chapter 33 has 794 words and is kept whole (the chunker
  never splits a citation).
- **Notes.** Long's 41 footnotes leave the body and are staged as note chunks
  linked to their chapter. On promotion they become author `George Long`, work
  `Notes to Enchiridion (tr. Long)`, `scholarship`, never quotable. The note
  on the title sits in the `<head>` and is dropped with it.
- **Transcription slips corrected** (`parse.fixes`; each must still match or
  the source is refused). None is Long's wording; none was checked against the
  printed page, because archive.org could not be reached:
  stray full stops in 9 ("add this. reflection"), 15 ("so. called"), 16
  ("a. child", "do not. lament"), 26 ("child. or wife") and 52 ("about. it");
  words broken across a line or page in 5 ("ill- instructed"), 22 ("philo-
  sopher") and 33 ("asso- siates"); "out" for "but" in 52 ("we lie; but the
  demonstration"); and φ for θ in θεωρήματα (52).
- Long's own parenthetical glosses and Greek words, such as "aversion
  (ἔκκλισις, turning from a thing)", are kept as printed.

## Chapter numbering against Higginson

Long's numbering is the standard one, 1 to 53, and it matches Perseus's
Higginson (53 chapters) chapter for chapter. The Higginson **in the corpus** is
different. It is the 1948 Liberal Arts Press reprint (Gutenberg 45109), whose
chapters run:

- 1 to 28 as standard;
- no chapter 29. Higginson leaves it out, since it is nearly the same as
  *Discourses* 3.15; Long translates it (542 words);
- 30 to 49 as standard;
- its L holds standard 50 and 51, and its LI holds standard 52 and 53.

The live Higginson rows are 400 word windows, not chapters (locators such as
"24–25"), and their first and last rows carry the 1948 edition's bibliography
and the publisher's catalogue. Their `source_url` and `edition_year` are null,
and `chunker.js` labels the file `George Long`. That is a separate clean up and
not part of this admission.

## The eight tests (ACQUISITION_PLAN Part 4)

1. **Provenance.** Pass. Long's translation, George Bell and Sons, 1890,
   transcribed by the Perseus Digital Library at Tufts.
2. **Argues or asserts.** Pass, as a primary text: a handbook of precepts
   whose arguments are given in brief and at length in the *Discourses* the
   corpus already holds in Long.
3. **Question map cell.** Pass. Registered (on promotion) as Q04 defends
   (1, 48), Q05 defends (5, 16), Q07 states (8, 53) and Q14 defends
   (46, 49, 52). The corpus had no Epictetus registration at all.
4. **Does the corpus need it.** Pass. The corpus holds the work only in
   Higginson's 1948 reprint, without a chapter for 29 and with merged
   chapters 50 to 53. Long's text is the quiz's chosen translation, matches
   the translator of the corpus's *Discourses*, so the two cross reference in
   one voice, and cites cleanly by chapter.
5. **Chunks well.** Pass. The chapters are self-contained precepts; one chunk
   per chapter is the natural unit.
6. **Legal form.** Public domain, verbatim.
7. **Commitment that will leak.** None beyond Stoic doctrine itself; Long's
   glosses are translator's text, not a frame.
8. **Still true in ten years.** Not empirical; no `review_by`.

## What going live involves (waits on Kyle)

1. Stage: run the SQL from `node pd-ingest/stage.js --slug
   epictetus-enchiridion-long-1890 --sql <file>` through the Supabase
   connector. It writes one `corpus_staging_sources` row and 94
   `corpus_staging_chunks` rows, and nothing in `rag_corpus`.
2. Approve: Kyle sets the staging status to `approved` after reading the text.
3. Promote: `node pd-ingest/promote.js --slug epictetus-enchiridion-long-1890`
   from a machine with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and
   `OPENAI_API_KEY`. It embeds 94 chunks with `text-embedding-3-small`
   (about 12,000 tokens, well under a cent), inserts 53 rows as `Enchiridion
   (tr. Long)` and 41 note rows, writes the four question registrations, and
   probes `match_rag_corpus` for one of its own rows. Nothing is deprecated.

The quiz's quotes do not depend on these steps: they are fixed text in
`academy/web/src/lib/stoic-week/results.ts`, checked word for word against
the committed TEI by the quiz smoke script.
