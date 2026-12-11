-- The translator's notes after each essay in Plutarch's Morals, out of passage search.
--
-- Follow-up to 20261211150000_deprecate_endnotes_catalogue_bibliography.sql.
-- In this Gutenberg edition the notes follow each essay instead of the end
-- of the volume, so they sit between the essays as
-- runs of "[551] Homer, Odyssey, xiv. 463-465. [552] Ibid. 466." with the
-- translator's own remarks. They still came up for searches full of names and
-- citations (a test for "Euripides Homer Odyssey quotation" returned five of
-- these windows in its top seven).
--
-- 27 live rows, found by splitting each window at its note markers and
-- counting the words in notes against the words of Plutarch's text:
--
--   25, 26, 78, 79, 80, 81, 97, 157, 158, 175, 224, 225, 226, 227, 228, 229,
--   242, 243, 269, 270, 286, 302, 326, 352, 373, 411, 412
--
-- Rule for a window that holds both: deprecated when the notes are well over
-- half of it (58 per cent or more here); kept when it is close to even or
-- mostly Plutarch. The windows overlap by about 50 words, so only the prose
-- beyond that overlap is lost. These lines go dark with the row until the
-- work is re-chunked (about 770 words in all):
--
--   #25   last lines of "On education" (about 25 words)
--   #81   opening of "Conjugal precepts", the greeting to Pollianus and
--         Eurydice (about 65 words)
--   #175  opening of "How one may discern a flatterer from a friend"
--         (about 85 words)
--   #224  last lines of the same essay (about 70 words)
--   #242  last lines of "How a man may be benefited by his enemies" (about 40)
--   #243  opening of "On talkativeness" (about 65 words)
--   #270  opening of "On curiosity" (about 40 words)
--   #286  opening of "On shyness" (about 25 words)
--   #302  last lines of "On shyness" (about 80 words)
--   #326  last lines of the dialogue between Sylla and Fundanus on anger
--         (about 120 words)
--   #373  opening of "On those who are punished by the Deity late"
--         (about 70 words)
--   #411  last lines of the same essay, the end of the Thespesius story
--         (about 85 words)
--
-- Kept live on purpose (Plutarch's text is close to half or more): 34, 35,
-- 77, 96, 98, 106, 107, 109, 110, 135, 136, 156, 159, 162, 163, 166, 174,
-- 230, 268, 285, 303, 351, 353, 356, 357, 372, 413, 421, 426, 427, 443, 444,
-- 449.
--
-- Deprecated, never deleted (CLAUDE.md), so this is reversible by setting
-- deprecated = false on the same rows. Every retrieval path filters on
-- deprecated = false. Nothing is re-embedded. chunk_index is unique among the
-- live rows of this work (checked 2026-12-11); the guard refuses to run if the
-- count has moved.

do $$
declare
  n integer;
begin
  with targets as (
    select r.id
    from public.rag_corpus r
    where r.author = 'Plutarch'
      and r.work = 'Plutarch''s Morals'
      and r.deprecated = false
      and r.chunk_index = any (array[
        25, 26, 78, 79, 80, 81, 97, 157, 158, 175, 224, 225, 226, 227, 228,
        229, 242, 243, 269, 270, 286, 302, 326, 352, 373, 411, 412
      ])
  ),
  done as (
    update public.rag_corpus r
    set deprecated = true
    from targets t
    where r.id = t.id
    returning r.id
  )
  select count(*) into n from done;

  if n <> 27 then
    raise exception 'expected to deprecate 27 Morals note rows, matched %', n;
  end if;
end
$$;
