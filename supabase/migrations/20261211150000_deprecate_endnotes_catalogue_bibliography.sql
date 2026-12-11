-- Endnotes, a publisher's catalogue and a bibliography out of passage search.
--
-- Follow-up to 20261210233000_deprecate_index_and_contents_pages.sql, which
-- hid the index and contents pages. Three more kinds of back matter came in
-- with the 400-word windows over whole files and read to search as if they
-- were the philosopher: the translators' endnotes at the back of the Plutarch
-- volumes (runs of "Il. XII. 327. Eurip. Phoeniss. 558." with some editor's
-- commentary), the Cambridge University Press catalogue bound in after
-- Pearson's Index Verborum, and the list of editions and translations that
-- closes J. A. Smith's introduction to the Nicomachean Ethics.
--
-- 35 live rows in six works, found by reading each window:
--
--   Plutarch, Essays and Miscellanies Vol. 1   510-517 end of volume notes
--   Plutarch, Essays and Miscellanies Vol. 2   482-485 end of volume notes
--   Plutarch, Essays and Miscellanies Vol. 3   475-476 end of volume notes
--   Plutarch, Essays and Miscellanies Vol. 5   485-488 end of volume notes
--   A.C. Pearson, Fragments of Zeno and
--     Cleanthes                                625-638 publisher's catalogue and
--                                              the library slip at the end of the scan
--   Aristotle, Nicomachean Ethics              21-23 list of editions, translations
--                                              and studies after the introduction
--
-- Same boundary rule as before: a window is deprecated when the list is more
-- than half of it and kept when the prose is half or more. The windows
-- overlap by about 50 words, so most of the prose in a deprecated boundary
-- window is also in its live neighbour. Where it is not, these lines go dark
-- with the row until the volume is re-chunked:
--
--   Plutarch Vol. 1 #510   last lines of the second oration on the fortune or
--                          virtue of Alexander
--                          (Alexander and the arrow: "how shall I believe you
--                          to be contemners of death")
--   Aristotle #21          last lines of J. A. Smith's introduction (why the
--                          Ethics is still worth reading), not Aristotle's text
--
-- Plutarch Vol. 5 #485 opens with prose that is all in #484, so nothing goes
-- dark there. Aristotle #23 ends with the first words of Book I, which are
-- also at the start of the live #24.
--
-- Kept live on purpose (prose is half or more): Plutarch Vol. 2 #481 (the
-- close of "Conjugal precepts", 199 of 400 words, almost none of it in #480),
-- Vol. 3 #474, Vol. 5 #484, Aristotle #24.
--
-- Deprecated, never deleted (CLAUDE.md), so this is reversible by setting
-- deprecated = false on the same rows. Every retrieval path filters on
-- deprecated = false. Nothing is re-embedded. chunk_index is unique among the
-- live rows of each of these works (checked 2026-12-11); the guard refuses to
-- run if the count has moved.

do $$
declare
  n integer;
begin
  with ranges(author, work, lo, hi) as (values
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 1 (of 5)', 510, 517),
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 2 (of 5)', 482, 485),
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 3 (of 5)', 475, 476),
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 5 (of 5)', 485, 488),
    ('A.C. Pearson', 'Fragments of Zeno and Cleanthes', 625, 638),
    ('Aristotle', 'Nicomachean Ethics', 21, 23)
  ),
  targets as (
    select r.id
    from public.rag_corpus r
    join ranges g
      on r.author = g.author and r.work = g.work
     and r.chunk_index between g.lo and g.hi
    where r.deprecated = false
  ),
  done as (
    update public.rag_corpus r
    set deprecated = true
    from targets t
    where r.id = t.id
    returning r.id
  )
  select count(*) into n from done;

  if n <> 35 then
    raise exception 'expected to deprecate 35 endnote, catalogue and bibliography rows, matched %', n;
  end if;
end
$$;
