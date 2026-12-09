-- Cicero, De Officiis: record translator, edition and edition_year.
--
-- The 326 rows of `Cicero / De Officiis` were ingested on 2026-06-29 from
-- Project Gutenberg ebook #47001 (source_url already on every row) with no
-- translator, edition or edition_year, so library citations and the SEM 801
-- pinned readings show no translation. 20260921133439 skipped the work
-- because it covered only rows that already carried a translator.
--
-- Evidence, from the ingested text itself (chunk_index 0, the title page):
--   "CICERO DE OFFICIIS WITH AN ENGLISH TRANSLATION BY WALTER MILLER
--    LONDON: WILLIAM HEINEMANN NEW YORK: THE MACMILLAN CO. MCMXIII"
-- MCMXIII is 1913. The Gutenberg header of the source file agrees
-- ("Translator: Walter Miller", fetched 2026-12-09). The text prints the
-- Latin and Miller's English section by section, which is why the chunks
-- interleave the two.
--
-- edition follows the imprint style of the other rows that carry one. The
-- copy names no series number, so none is recorded.
--
-- Only metadata changes. chunk_text, chunk_index and ids are untouched, so
-- embeddings, retrieval_log history and the SEM 801 chunk pins (224-226,
-- 275-276, 284-286) are unaffected.
--
-- Guarded: aborts unless exactly the 326 expected rows match, and updates
-- only rows whose translator and edition_year are still null.

do $$
declare
  n integer;
begin
  select count(*) into n from public.rag_corpus
   where author = 'Cicero' and work = 'De Officiis'
     and source_url = 'https://www.gutenberg.org/cache/epub/47001/pg47001.txt'
     and translator is null and edition_year is null;
  if n <> 326 then
    raise exception 'expected 326 De Officiis rows without translator, found %', n;
  end if;

  update public.rag_corpus
     set translator   = 'Walter Miller',
         edition_year = 1913,
         edition      = 'London: William Heinemann; New York: The Macmillan Co.'
   where author = 'Cicero' and work = 'De Officiis'
     and source_url = 'https://www.gutenberg.org/cache/epub/47001/pg47001.txt'
     and translator is null and edition_year is null;

  get diagnostics n = row_count;
  if n <> 326 then
    raise exception 'expected to update 326 rows, updated %', n;
  end if;
end $$;
