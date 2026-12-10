-- Higginson's Enchiridion (Gutenberg 45109, the 1948 Liberal Arts Press
-- reprint) was ingested as 400 word windows over the whole Gutenberg file.
-- Four live windows past the last chapter hold no Epictetus at all: the
-- publisher's "Library of Liberal Arts" catalogue (chunk_index 29, 30, 31)
-- and the start of the Project Gutenberg licence (32). Rows 0-6 (introduction,
-- bibliography) and 33-40 (licence) were deprecated earlier.
--
-- Deprecated, never deleted (CLAUDE.md). match_rag_corpus, the Library and
-- the other retrieval functions filter on deprecated = false.
--
-- Rows 7 and 28 still mix text and apparatus (7 opens with the end of the
-- bibliography before chapter 1; 28 holds the last lines of chapter 53, the
-- footnotes and the start of the catalogue). They are the only copy of the
-- opening of chapter 1 and the last line of chapter 53, so they stay live
-- until a chapter-by-chapter re-ingest replaces the whole set.

update public.rag_corpus
set deprecated = true
where author = 'Epictetus'
  and work = 'Enchiridion'
  and translator = 'Thomas Wentworth Higginson'
  and deprecated = false
  and id in (
    '1b09303c-9d87-4c96-afcc-4e627b955875',  -- 29: catalogue
    '87ae53fe-b72f-4f57-8ec4-c28733a3e89a',  -- 30: catalogue
    '26554b0e-3322-4d52-80a3-0f91735187d9',  -- 31: catalogue, publisher's address, Gutenberg end line
    '4969258b-2799-41b9-b2f3-c1ba5234d1e0'   -- 32: Gutenberg licence
  );
