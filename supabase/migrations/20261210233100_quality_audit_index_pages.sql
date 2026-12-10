-- corpus.apparatus: catch index pages, contents pages and bookmark lists.
--
-- Cabinet sources kept quoting Plutarch's general indexes and Montaigne's
-- etext bookmark lists as if they were passages (see
-- 20261210233000_deprecate_index_and_contents_pages.sql). None of the
-- existing signals sees that shape: 'table_of_contents' needs the word
-- Contents and five BOOK/CHAPTER headings, which a Gutenberg index never
-- has, and the footnote signals count bracketed markers, which an index
-- has none of. 365 such rows sat live under the philosopher's own name.
--
-- The new signal is density: index entries ("Socrates, 12, 40-44;") or bare
-- page numbers per hundred words. It comes after every existing signal in the
-- CASE, so a row already reported as a footnote run keeps its fingerprint.
--
-- It gets its own confidence bucket, 'index', rather than joining 'high'.
-- The 'high' action is "deprecate them", which is right for a pure index page
-- and wrong for the window where an index meets the last lines of a book:
-- that one is a reading decision (deprecate when the list is more than half
-- of it, keep it when the prose is), so the probe reports it as a warning to
-- read rather than a critical to act on blindly. After that deprecation
-- it still lists Aristotle's Nicomachean Ethics #21-23 (a bibliography;
-- #23 also opens Book I), which is the right kind of row to be shown.

create or replace function public.quality_audit_apparatus_candidates()
returns table(id uuid, author text, work text, chunk_index integer, text_type text, signal text, confidence text, opening text)
language sql
stable
as $function$
  with live as (
    select * from rag_corpus
    where deprecated = false
      and text_type in ('primary', 'scholarship', 'modern_primary')
  ),
  marked as (
    select l.*,
      length(l.chunk_text) as len,
      (select count(*) from regexp_matches(l.chunk_text, '\[[0-9]{1,4}\]', 'g')) as marks,
      (select count(*) from regexp_matches(left(l.chunk_text, 120), '\[[0-9]{1,4}\]', 'g')) as head_marks,
      -- Index entries: a name or topic, a comma, then a page number (with an
      -- optional volume numeral or "p." and an optional range), closed by a
      -- full stop, semicolon or comma. "Socrates, 12, 40-44;" counts two.
      regexp_count(l.chunk_text, '[A-Za-z_)\]]\s*,\s*([ivxlIVXL]{1,4}[.,]\s*)?(p\.\s*)?\d{1,4}(\s*[-–]\s*\d{1,4})?\s*[.;,]') as entries,
      -- Bare page numbers, for a contents page that sets each title against
      -- its page with no comma.
      regexp_count(l.chunk_text, '\d{1,4}\s*[.;]?(\s|$)') as numbers
    from live l
  ),
  counted as materialized (
    -- Splitting every chunk into words costs more than the rest of this
    -- function put together, so only the rows that could reach the index
    -- thresholds at the 150-word floor (6% of 150 is 9 entries, 18% is 27
    -- numbers) are counted. CASE evaluates lazily; the rest get null.
    -- Materialized, and narrowed to the columns used below (no embedding), so
    -- each count is computed once per row rather than once per reference.
    select m.id, m.author, m.work, m.chunk_index, m.text_type, m.chunk_text,
      m.len, m.marks, m.head_marks, m.entries, m.numbers,
      case when m.entries >= 9 or m.numbers >= 27
        then coalesce(array_length(regexp_split_to_array(btrim(m.chunk_text), '\s+'), 1), 0)
      end as words
    from marked m
  ),
  flagged as (
    select m.id, m.author, m.work, m.chunk_index, m.text_type, m.chunk_text, m.marks, m.head_marks, m.len,
      case
        -- Unambiguous digital-edition boilerplate, wherever it appears.
        when m.chunk_text ~ '(\*\*\*\s*(START|END) OF|The Project Gutenberg eBook of|Online Distributed Proofreading|Project Gutenberg Literary Archive)'
          then 'gutenberg'
        -- Producer and transcriber notes, anchored: unanchored matching is all
        -- false positives on ordinary prose.
        when m.chunk_text ~ '^\s*(Produced by |Transcriber|TRANSCRIBER|This etext was prepared by|A note from the digitizer|Full Text Archive)'
          then 'producer_note'
        -- Machine-readable front matter that was ingested as if it were text.
        when m.chunk_text ~ '^\s*---[\s\S]{0,8}title:'
          then 'yaml_front_matter'
        -- A table of contents: the word Contents plus a run of headings.
        when m.chunk_text ~ 'Contents'
          and (select count(*) from regexp_matches(m.chunk_text, '\m(BOOK|CHAPTER)\M', 'g')) >= 5
          then 'table_of_contents'
        -- The source site's running furniture: a web address inside a verbatim
        -- layer. \s* after www. and before the TLD because OCR splits them
        -- ("www. sophiaomni.org").
        when m.chunk_text ~* '(https?://|www\.\s*)[a-z0-9][a-z0-9.-]*\.\s*(org|com|net|edu)\M'
          then 'source_site_furniture'
        when m.marks >= 15 and m.marks::numeric / greatest(m.len, 1) > 0.015 and m.head_marks >= 2
          then 'footnote_run'
        when m.marks >= 10 and m.marks::numeric / greatest(m.len, 1) > 0.008 and m.head_marks >= 1
          then 'footnote_candidate'
        -- A back-of-book index, a page-numbered contents page or an etext
        -- editor's bookmark list. Calibrated on the live corpus 2026-12-10:
        -- the Plutarch, Cicero, Seneca and Pearson indexes run 6 to 27
        -- entries per hundred words and the most heavily cited prose
        -- (Hicks's and Brehier's scholarship) under 4; contents pages run 18
        -- or more bare numbers per hundred words, prose 14 at most. It flags
        -- 264 of the 365 rows deprecated in 20261210233000 (the rest sit
        -- just under the line or mix the list with prose, and were found by
        -- reading), so it is a guard for the next ingest, not a sweep. Under
        -- 150 words the ratios are noise (a short notes chunk of citations
        -- trips them), so short chunks are left to the footnote signals.
        when m.chunk_text ~ 'ETEXT EDITOR''S BOOKMARKS'
          or (m.words >= 150
              and (m.entries * 100.0 / m.words >= 6 or m.numbers * 100.0 / m.words >= 18))
          then 'index_pages'
        else null
      end as signal
    from counted m
  )
  select id, author, work, chunk_index, text_type, signal,
         case
           when signal = 'footnote_candidate' then 'candidate'
           when signal = 'source_site_furniture' then 'furniture'
           when signal = 'index_pages' then 'index'
           else 'high'
         end as confidence,
         regexp_replace(left(chunk_text, 140), '\s+', ' ', 'g') as opening
  from flagged
  where signal is not null
  order by confidence, signal, author, work, chunk_index
$function$;
