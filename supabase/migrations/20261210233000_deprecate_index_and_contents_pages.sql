-- Index pages, contents pages and bookmark lists out of passage search.
--
-- Cabinet sources kept quoting back-of-book indexes as if they were the
-- philosopher speaking. An index page is a dense run of names and topics,
-- each with page numbers, so a query like "providence, punishment, delay"
-- matches it on almost every word: in a 24-question test of the live text
-- search (match_rag_corpus_text), 6 of the 7 sources for that question were
-- Plutarch index pages, and an old-age question came back with a Plutarch
-- contents page first. These rows were ingested as 400-word windows over whole
-- Gutenberg files, so the apparatus at the front and back of each volume came
-- in with the text and none of the existing auditor signals caught its shape.
--
-- 365 live rows in ten works, found by reading and by entry density
-- (name, page-number entries per hundred words):
--
--   Plutarch, Essays and Miscellanies Vol. 1   22-31 contents and analysis, 518-560 general index
--   Plutarch, Essays and Miscellanies Vol. 2   0-16 title page and contents, 486-529 general index
--   Plutarch, Essays and Miscellanies Vol. 3   0-14 title page and contents, 477-519 general index
--   Plutarch, Essays and Miscellanies Vol. 5   0-16 title page and contents, 489-531 general index
--   Plutarch, Morals                           450-458 index
--   Cicero, De Officiis                        294-325 index of names
--   Seneca, Clemency                           426-430 index (430 runs into the Gutenberg licence)
--   A.C. Pearson, Fragments of Zeno and
--     Cleanthes                                609-624 Index Fontium and Index Verborum
--   Eduard Zeller, The Stoics, Epicureans and
--     Sceptics                                 0-4 title page and contents
--   Montaigne, Essays (Cotton/Hazlitt)         66 rows: each volume of the Gutenberg file ends
--                                              with an "etext editor's bookmarks" phrase list and
--                                              the next opens with its table of contents
--
-- Rule for a window that straddles the boundary: deprecated when the list
-- (index, contents, bookmarks, citation-only notes, title page, transcriber's
-- note) is more than half of it; kept when the author's prose, a preface or
-- commentary is half or more. The windows overlap by about 50 words, so most
-- of the prose in a deprecated boundary window is also in its live
-- neighbour. Where it is not, these lines go dark with the row until the
-- volume is re-chunked:
--
--   Plutarch Vol. 1 #22   last lines of the translator's preface
--   Plutarch Vol. 3 #14   first lines of "Whether 'twere rightly said, live concealed"
--   Plutarch Vol. 5 #16   first lines of "Of eating of flesh"
--   Cicero #294           last lines of Book III ("Farewell, my dear Cicero")
--   Zeller #4             first lines of the introduction
--   Montaigne #3, 108, 162, 214, 267, 418, 419, 467, 525, 810, 811, 885,
--     1104, 1240, 1315, 1396, 1468   the first or last lines of an essay beside
--                                    a bookmark list or a contents page
--
-- Kept live on purpose (prose is half or more): Plutarch Vol. 1 #32,
-- Vol. 2 #17, Morals #449, Seneca Clemency #425, and Montaigne #0, 4, 58,
-- 59, 107, 160, 213, 347, 350, 466, 526, 882, 950, 952, 1034, 1037, 1102,
-- 1176, 1179, 1238, 1313, 1394, 1467.
--
-- Deprecated, never deleted (CLAUDE.md), so this is reversible by setting
-- deprecated = false on the same rows. Every retrieval path filters on
-- deprecated = false, the live text search and the embedding search alike.
-- Nothing is re-embedded. chunk_index is unique among the live rows of each of
-- these works (checked 2026-12-10), so the ranges below name exactly the rows
-- that were read; the guard refuses to run if the count has moved.

do $$
declare
  n integer;
begin
  with ranges(author, work, lo, hi) as (values
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 1 (of 5)', 22, 31),
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 1 (of 5)', 518, 560),
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 2 (of 5)', 0, 16),
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 2 (of 5)', 486, 529),
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 3 (of 5)', 0, 14),
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 3 (of 5)', 477, 519),
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 5 (of 5)', 0, 16),
    ('Plutarch', 'Plutarch''s essays and miscellanies, Vol. 5 (of 5)', 489, 531),
    ('Plutarch', 'Plutarch''s Morals', 450, 458),
    ('Cicero', 'De Officiis', 294, 325),
    ('Seneca', 'Clemency', 426, 430),
    ('A.C. Pearson', 'Fragments of Zeno and Cleanthes', 609, 624),
    ('Eduard Zeller', 'The Stoics, Epicureans and Sceptics', 0, 4),
    ('Michel de Montaigne', 'Essays', 1468, 1502)
  ),
  montaigne(chunk_index) as (
    select unnest(array[
      3, 108, 161, 162, 214, 267, 268, 348, 349, 418, 419, 467, 525,
      810, 811, 883, 884, 885, 951, 1035, 1036, 1103, 1104, 1177, 1178,
      1239, 1240, 1314, 1315, 1395, 1396
    ])
  ),
  targets as (
    select r.id
    from public.rag_corpus r
    join ranges g
      on r.author = g.author and r.work = g.work
     and r.chunk_index between g.lo and g.hi
    where r.deprecated = false
    union
    select r.id
    from public.rag_corpus r
    join montaigne m on r.chunk_index = m.chunk_index
    where r.author = 'Michel de Montaigne'
      and r.work = 'Essays'
      and r.deprecated = false
  ),
  done as (
    update public.rag_corpus r
    set deprecated = true
    from targets t
    where r.id = t.id
    returning r.id
  )
  select count(*) into n from done;

  if n <> 365 then
    raise exception 'expected to deprecate 365 index and contents rows, matched %', n;
  end if;
end
$$;
