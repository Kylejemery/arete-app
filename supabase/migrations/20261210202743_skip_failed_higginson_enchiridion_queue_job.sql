-- The nightly queue's failed Higginson Enchiridion job (Gutenberg 45109,
-- "fetch failed" on 2026-06-29) is superseded by the pd-ingest source
-- epictetus-enchiridion-higginson-1890. A retry would run the old
-- ingest.js path and upsert over the new chapter rows, so the job is set to
-- 'skipped' (kept for the record, never picked up again) on Kyle's word,
-- 2026-12-10. Only that one row matches.
update public.corpus_ingestion_queue
set status = 'skipped',
    error_message = 'Superseded: Higginson''s Enchiridion is ingested by pd-ingest (epictetus-enchiridion-higginson-1890); a retry would upsert over its rows. Skipped on Kyle''s word, 2026-12-10. Was: fetch failed.'
where author = 'Epictetus'
  and work = 'Enchiridion'
  and status = 'failed'
  and source_url = 'https://www.gutenberg.org/cache/epub/45109/pg45109.txt';
