-- Passage search over rag_corpus that needs no query embedding.
--
-- match_rag_corpus takes a query embedding, and the server makes that with
-- OpenAI. With OpenAI unavailable every Cabinet turn went out without
-- passages (retrieval_log has no rows after 2026-12-01). This function takes
-- search words instead (the server has Haiku turn the user's message into
-- words in the vocabulary of the older translations, server/lib/corpus-search.js)
-- and returns the same columns as match_rag_corpus, so callers swap one RPC
-- for the other.
--
-- How it ranks:
--   1. Each search word is matched through the full-text GIN index
--      (rag_corpus_chunk_text_fts_idx, to_tsvector('english', chunk_text)).
--      A word is weighted by how rare it is (BM25-style idf); words in a
--      fifth of the corpus or more carry no signal and are dropped. A row's
--      score is the sum of its words' weights, eased for long rows.
--   2. The mean of the stored embeddings of the top three keyword rows is a
--      stand-in for a query embedding. Its nearest rows come from
--      match_rag_corpus, so the HNSW routing by author applies unchanged.
--   3. The two lists (top 20 each) are merged by reciprocal rank (k = 60).
--
-- similarity is the cosine similarity to that stand-in vector, not to the
-- user's words. It runs higher than a real query's similarity, so the 0.4
-- floors in the server pass almost every row: on this path the server's
-- keyword step, which returns no words for a turn with nothing to look up,
-- is what keeps passages off small talk.
--
-- Measured 2026-12-10 against the eval harness (20 judged questions, top 7):
-- mean relevance 0.89 against 1.05 for match_rag_corpus with a real query
-- embedding, about 240 ms per call. The same filters as match_rag_corpus:
-- language, embedding present, deprecated = false, exclude_text_types and an
-- optional author.

create or replace function public.match_rag_corpus_text(
  query_text text,
  match_count integer default 5,
  filter_author text default null,
  filter_language text default 'english',
  exclude_text_types text[] default '{}'::text[]
)
returns table (
  id uuid,
  chunk_text text,
  author text,
  work text,
  language text,
  course_relevance text,
  section_label text,
  text_type text,
  source_url text,
  similarity double precision
)
language sql
stable
as $$
  with terms as (
    select distinct t.lexeme
    from unnest(tsvector_to_array(to_tsvector('english', coalesce(query_text, '')))) as t(lexeme)
  ),
  corpus as (
    select count(*)::double precision as n
    from public.rag_corpus r
    where r.language = filter_language
      and r.embedding is not null
      and r.deprecated = false
  ),
  hits as (
    select t.lexeme, r.id, r.word_count, r.author, r.text_type
    from terms t
    join public.rag_corpus r
      on to_tsvector('english', r.chunk_text) @@ to_tsquery('simple', quote_literal(t.lexeme))
    where r.language = filter_language
      and r.embedding is not null
      and r.deprecated = false
  ),
  weights as (
    select h.lexeme, ln(1 + (c.n - count(*) + 0.5) / (count(*) + 0.5)) as idf
    from hits h
    cross join corpus c
    group by h.lexeme, c.n
    having count(*) < 0.2 * c.n
  ),
  text_ranked as (
    select h.id,
           row_number() over (
             order by sum(w.idf) / power(greatest(coalesce(h.word_count, 200), 60) / 200.0, 0.25) desc, h.id
           ) as rk
    from hits h
    join weights w on w.lexeme = h.lexeme
    where (filter_author is null or h.author = filter_author)
      and not (h.text_type = any (coalesce(exclude_text_types, '{}'::text[])))
    group by h.id, h.word_count
  ),
  centroid as (
    select avg(r.embedding) as e
    from text_ranked t
    join public.rag_corpus r on r.id = t.id
    where t.rk <= 3
  ),
  neighbors as (
    select m.id, row_number() over (order by m.similarity desc, m.id) as rk
    from centroid c
    cross join lateral public.match_rag_corpus(c.e, 20, filter_author, filter_language, exclude_text_types) m
    where c.e is not null
  ),
  fused as (
    select u.id, sum(1.0 / (60 + u.rk)) as score
    from (
      select tr.id, tr.rk from text_ranked tr where tr.rk <= 20
      union all
      select nb.id, nb.rk from neighbors nb
    ) u
    group by u.id
  )
  select r.id, r.chunk_text, r.author, r.work, r.language, r.course_relevance,
         r.section_label, r.text_type, r.source_url,
         1 - (r.embedding <=> c.e) as similarity
  from fused f
  join public.rag_corpus r on r.id = f.id
  cross join centroid c
  order by f.score desc, r.id
  limit greatest(coalesce(match_count, 5), 0);
$$;

comment on function public.match_rag_corpus_text(text, integer, text, text, text[]) is
  'Keyword search over rag_corpus with no query embedding: idf-weighted full-text match, then the nearest rows to the mean embedding of the top three, merged by reciprocal rank. Same columns as match_rag_corpus; similarity is to that mean vector. See server/lib/corpus-search.js.';
