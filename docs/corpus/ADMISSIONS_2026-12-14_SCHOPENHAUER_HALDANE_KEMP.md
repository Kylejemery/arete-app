# Admission: Schopenhauer, *The World as Will and Idea*, tr. R. B. Haldane and J. Kemp (1909), 2026-12-14

Kyle asked for a 2020 study of Schopenhauer to be added. It is under
copyright, so it can enter only as a Mode 2 summary; Kyle chose Schopenhauer's
own book instead ("Add Schopenhauer instead"). This is that book, complete, in
the translation the acquisition plan already lists in Tier C. Source slug
`schopenhauer-world-as-will-haldane-kemp-1909`, batch
`schopenhauer-haldane-kemp-2026-12` (`pd-ingest/sources.js`, parser
`pd-ingest/parsers/pg-tei.js`, new).

| Step | State |
| --- | --- |
| Text read and parsed | Done: 3 volumes; the prefaces to the first, second and third editions, the four Books (§ 1 to 71), the Criticism of the Kantian Philosophy, and the fifty chapters of Supplements. About 518,000 words in 2,135 sections. Checked in `pd-ingest/test/schopenhauer-haldane-kemp.test.js` |
| Staged | **No.** `stage.js --sql` builds the staging rows (1,581 body chunks, no note chunks); they are not written to `corpus_staging_*` until Kyle says yes |
| Promoted into `rag_corpus` | **No.** Kyle approves at review |

The corpus holds no Schopenhauer (checked 2026-12-14: no `rag_corpus` row and
no staging source with that author), so the source supersedes nothing.

## The source

Arthur Schopenhauer, *The World as Will and Idea*, translated from the German
by R. B. Haldane and J. Kemp, 3 vols. London: Kegan Paul, Trench, Trübner &
Co., 1909. Vol. 1 is the seventh edition, vols. 2 and 3 the sixth; the
translation first appeared in 1883 to 1886. It is the work now usually called
*The World as Will and Representation*; Haldane and Kemp render *Vorstellung*
as "idea" and *Idee* as "Idea" with a capital.

Read from **Project Gutenberg eBooks #38427, #40097 and #40868**, in
Gutenberg's own TEI files, taken from shallow git clones of the GITenberg
mirror at pinned commits (the manifest records each URL, commit, sha256 and
size):

| File | eBook | Printing | sha256 |
| --- | --- | --- | --- |
| `38427-tei.tei` | #38427, vol. 1 | Seventh edition, 1909 | `f836be1f7776718cee25e12e7a227b9439766207394a162544771551d0695b87` |
| `40097-tei.tei` | #40097, vol. 2 | Sixth edition, 1909 | `fcabacad927f05f04778795104c771fdbe29cc1d299ef06e0910e2c017fd68fb` |
| `40868-tei.tei` | #40868, vol. 3 | Sixth edition, 1909 | `5536c8bed03977a3f54a104f9e874d444a5800e302ca9cd8ed9faf917cd45ffa` |

The session's egress proxy refused www.gutenberg.org and archive.org, so
`fetch.js` was not used and the files are read through `localFiles`, as the
Perseus files were. The files are Gutenberg's proofread transcriptions, with
the printed page numbers as `<pb>` markers. They have not been compared with
page images.

## License

Published in 1909, before 1931: public domain in the United States.
`license_status = 'public_domain_us'`, `quotable_on_air = true`. Project
Gutenberg's license covers its eBook files and trademark, not the public
domain text, and nothing of Gutenberg's (header, footer, transcriber's notes)
is kept.

## Extraction

- **New parser, `pg-tei.js`.** Gutenberg's older TEI has no citation markup,
  only `<div>`s opened by `<head>`s, so the source entry names every heading
  (`schopenhauerHead` in `sources.js`): a unit to keep, a sub-heading inside
  one, a Book sub-title to ignore, or matter to skip. A heading it does not
  name refuses the whole source, so a changed file can never stage silently.
- **Citations.** 0.1 and 0.2: the prefaces to the first and second editions.
  1.<§>.<paragraph>: the four Books, by Schopenhauer's own sections, § 1 to 71.
  2.<paragraph>: the Criticism of the Kantian Philosophy (the appendix to the
  first volume of the German, printed in H&K vol. 2). 3.<chapter>.<paragraph>:
  the Supplements, chapters 1 to 50. 4.<paragraph>: the preface to the third
  edition (1859), which H&K printed at the head of their corrigenda at the end
  of vol. 3, to be inserted at vol. 1, p. xxxii.
- **Chunks.** 1,581, from 60 to 623 words. Chunks never cross a §, a chapter,
  the Kant appendix or a preface. Each is cited by part, H&K volume and
  printed pages, "§ 54 (vol. 1, pp. 350–352)" or "Supplements, ch. 41 (vol.
  3, pp. 249–251)", and labelled "Fourth Book: The World as Will, § 54" or
  "Supplements to the Fourth Book, ch. 41: On Death And Its Relation To The
  Indestructibility Of Our True Nature".
- **Long paragraphs.** Schopenhauer writes paragraphs of up to 2,000 words.
  A paragraph over 600 words is cut at sentence ends into parts of about 420
  words (422 cuts; none falls after an abbreviation or mid-sentence, checked
  in the test). `chunk.js` now joins such a part to the one before it with a
  space, not a paragraph break, so a chunk reads as printed. No other source
  marks a part this way, and every other source builds to the same chunks
  before and after the change (checked by hash).
- **Footnotes.** The notes in this book are Schopenhauer's own, so they are
  not staged as translator's notes (which promote as the translator's
  scholarship). Each follows the paragraph that calls it as a section of its
  own, "[Note: …]", in the same unit, so it stays beside its paragraph and a
  long note does not push a chunk past the limit. A note on a chapter heading
  ("This chapter, along with the one which follows it, is connected with § 8
  and 9 of the first book") opens the chapter in brackets.
- **Other markup.** `<q>` is printed with quotation marks; verse lines are
  joined with " / "; Book epigraphs open the Book's first section; the table
  in Supplements ch. 4 is one line per row, cells joined with " | "; a figure
  is "[Figure 1: Alkalis and Metals overlapping circles]" from its
  description.
- **Left out**, as the translators' own matter: their preface (vol. 1), their
  abstract of *On the Fourfold Root* in the appendix to vol. 3 (third person,
  their words), the index, and the corrigenda list. About 15,200 words in
  all. A word count test confirms that everything else in the three bodies
  reaches the sections.

### The translators' corrigenda

H&K's "Corrigenda and Addenda in Vol. I." (vol. 3, pp. 508–510) lists about
sixty corrections to vol. 1. Gutenberg's text carries a few of them already
and most not. Forty-three are applied as `parse.fixes` (each anchored on its
printed context; one that stops matching refuses the source), among them the
missing heading "§ 25" at p. 166, "Euclid chose the former way" (p. 91),
"Great wits are sure to madness near allied" (p. 247), "desire to aversion"
(p. 531), and the Greek misprints they name. Left as Gutenberg has them:

- Already correct in Gutenberg's text: "philosopher" (p. 119), "causality"
  (pp. 157, 172, 205, 222–224), "ψυχης" (p. 117), "Εστιν" (p. 141),
  "principium" (p. 455), "become" (p. 146).
- Not located with confidence from the line given: "insert unanimous" (p. xx),
  "insert in this case" (p. xxii), "for this read thus" (p. 184, two
  candidates on the line).
- p. 99, "for 42 read 32": the sum as transcribed, (7 + 9 × 8 − 2)/3, is meant
  to give 42, so the correction would make it wrong; the printed formula may
  differ from the transcription. Left at 42.
- p. 220, "for ειδη read ειδη": the entry reads the same on both sides
  (an accent lost in transcription); the text has ειδῆ.
- p. 453, line 5: only the "παρ" → "πας" correction on line 4 is applied.
- p. 247: the translators' added remark that the lines are Dryden's, not
  Pope's, is their note, not Schopenhauer's text, and is not added.
- p. 114: the corrigenda print "ενδαιμονειν"; the evident correction, joining
  the broken word, is applied as "ευδαιμονειν".
- p. 50: "after function insert the construction of the concept" is applied
  with commas: "one function, the construction of the concept;".

Greek is as Gutenberg transcribed it, mostly without accents or breathings.

## The eight tests (ACQUISITION_PLAN Part 4)

1. **Provenance.** Pass. The standard English translation of the period,
   in its 1909 printings, from Gutenberg's proofread transcriptions.
2. **Argues or asserts.** Pass, as a primary text: a systematic argument from
   Kant's idealism to the will as thing in itself, through art, to ethics and
   the denial of the will.
3. **Question map cell.** Pass. Registered (on promotion) as Q05 complicates
   (Stoicism as reason's attempt to free us from suffering, admired and judged
   a contradiction, § 16 and Supplements ch. 16), Q09 complicates (satisfaction
   only the end of a want; life between pain and ennui, §§ 56–59), Q11
   complicates (death ends the individual, not the will, § 54 and ch. 41), Q01
   attacks (a blind, aimless will, § 29; the worst of possible worlds, ch. 46), and
   Q07 complicates (strict necessity of action from unalterable character, with
   responsibility placed in the being, §§ 55 and 70, chs. 47 and 48).
4. **Does the corpus need it.** Pass. The corpus holds no Schopenhauer. He is
   the sharpest critic of Stoic ethics from inside the tradition that took it
   seriously (§ 16 is one of the best short accounts of Stoicism in modern
   philosophy), the source of the pessimism the counselor will meet in users,
   and the bridge from Kant to Nietzsche, whom the corpus already wants.
   Listed in Tier C.
5. **Chunks well.** Pass, with the paragraph cutting described above.
   Schopenhauer's sections and chapters are argued units and chunks never
   cross them.
6. **Legal form.** Public domain, verbatim.
7. **Commitment that will leak.** Several, all to be held as Schopenhauer's
   position, never the corpus's.
   - Pessimism: life is essentially suffering, and non-existence would be
     better (Fourth Book, §§ 56–59; Supplements chs. 41–49). A counselor agent that
     retrieves it should present it as a position to weigh. § 69 discusses
     suicide at length (he argues it affirms the will rather than denying it);
     those chunks will reach the counselor fence, since `primary` is not
     fenced off.
   - Sexual love and women: the Metaphysics of the Love of the Sexes (ch. 44),
     with its passage on pederasty, and remarks on women of his time.
   - Period language and judgments about race and religion, including
     disparagement of Judaism as an optimistic theism (§ 70; Supplements chs. 17, 38, 41, 46, 48).
   - Indian thought as Europeans of 1819 to 1859 knew it, at second hand.
8. **Still true in ten years.** Not empirical; no `review_by`. The science in
   the Supplements (physiology, Bichat, Flourens) is dated and is held as
   Schopenhauer's use of it, not as fact.

## What going live involves (waits on Kyle)

1. Stage: run the SQL from `node pd-ingest/stage.js --slug
   schopenhauer-world-as-will-haldane-kemp-1909 --sql <file>` through the
   Supabase connector. It writes one `corpus_staging_sources` row and 1,581
   `corpus_staging_chunks` rows, and nothing in `rag_corpus`. The file is
   about 3.4 MB, so it goes in several calls.
2. Approve: Kyle sets the staging status to `approved` after reading the text.
3. Promote: `node pd-ingest/promote.js --slug
   schopenhauer-world-as-will-haldane-kemp-1909` from a machine with
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY`. It embeds
   1,581 chunks with `text-embedding-3-small` (about 700,000 tokens, about
   $0.01), inserts them as `The World as Will and Idea`, writes the five
   question registrations, and probes `match_rag_corpus` for one of its own
   rows. Nothing is deprecated. Schopenhauer has more than 1,200 rows, so
   `match_rag_corpus` leaves an author-filtered search to the planner rather
   than the exact author path (CLAUDE.md, retrieval notes).
