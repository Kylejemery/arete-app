-- Seneca, On Anger (tr. Aubrey Stewart): give 45 passages their own chapter
-- labels in section_label and locator.
--
-- STATUS: this statement was run against production on 2026-12-15 at about
-- 21:14 UTC with execute_sql, after Kyle's yes, and returned updated = 45,
-- intended = 45. It was not run through the migration tool, so it is not in
-- the migration history yet. It is safe to run again: every row is matched on
-- its old label, so a second run updates nothing.
--
-- WHAT WAS WRONG
--
-- label-passages.ts labels On Anger by counting the chapter numerals "1.",
-- "2.", "3." in order. In the scanned text, chapter 11 of Book 1 and chapter
-- 11 of Book 2 are printed as two lowercase letter l's ("ll."). The counter
-- never saw an 11, so it stopped at 10 and every later passage in those two
-- books kept the label 1.10 or 2.10:
--
--   chunks 11 to 25   said 1.10       hold chapters 1.10 to 1.21
--   chunk  26         said 1.10–2.1   holds 1.21 to 2.1
--   chunks 36 to 63   said 2.10       hold chapters 2.10 to 2.36
--   chunk  64         said 2.10–3.1   holds 2.36 to 3.1
--
-- Book 3 has all 43 numerals and was right. Chunk 35 really is 2.10 and is
-- not touched.
--
-- HOW THE NEW LABELS WERE WORKED OUT
--
-- From the chapter numerals inside each passage's own text, reading "ll." as
-- 11, in the script's own form: the chapter in force where the passage starts,
-- then the last chapter that begins inside it. The same reading reproduces the
-- existing label on every other live On Anger row except chunk 31 (2.5–2.7,
-- which ends on the bare numeral 7 with none of chapter 7's text). Chunk 31 is
-- left as it is.
--
-- The chapter openings were compared with two online copies of Stewart's 1889
-- Bohn translation (Standard Ebooks for Book 1 and Book 2 to chapter 35,
-- Wikisource for the end of Book 2 and the order of Book 3). They agree. The
-- printed pages and the Latin were not consulted. PHIL 706's source files had
-- already corrected 19 of these by hand and all 19 match.
--
-- WHAT THIS DOES NOT TOUCH
--
-- chunk_text and embedding are unchanged. The embedding is computed from the
-- chunk text alone, so nothing needs re-embedding. No trigger on rag_corpus
-- fires on these two columns.
--
-- TO UNDO
--
-- Run the same statement with the two label columns of the list swapped, so
-- that each row is matched on its new label and set back to its old one.

with v(ci, id8, old_label, new_label) as (values
(11,'6c000772','1.10','1.10–1.11'),(12,'353386bd','1.10','1.11'),(13,'8409264a','1.10','1.11–1.12'),(14,'f74cfae0','1.10','1.12–1.13'),(15,'da30c62c','1.10','1.13–1.14'),(16,'fad8fb56','1.10','1.14–1.15'),(17,'62023340','1.10','1.15–1.16'),(18,'336ac147','1.10','1.16'),(19,'34821268','1.10','1.16–1.17'),(20,'d4f98a17','1.10','1.17–1.18'),(21,'6e752e9a','1.10','1.18'),(22,'1c2a6563','1.10','1.18–1.19'),(23,'2e6e0b0b','1.10','1.19–1.20'),(24,'42a85546','1.10','1.20'),(25,'1dfdcee4','1.10','1.20–1.21'),(26,'2935087f','1.10–2.1','1.21–2.1'),
(36,'1cdcd90e','2.10','2.10–2.11'),(37,'7b3258ce','2.10','2.11–2.12'),(38,'c96fa2af','2.10','2.12'),(39,'a4d70450','2.10','2.12–2.14'),(40,'c8d3568c','2.10','2.13–2.15'),(41,'b6a9a6c9','2.10','2.15–2.16'),(42,'1a20f6ab','2.10','2.16–2.18'),(43,'fb6d5f73','2.10','2.18–2.19'),(44,'73e43a2c','2.10','2.19–2.20'),(45,'fae30608','2.10','2.20–2.21'),(46,'c5e61413','2.10','2.21'),(47,'c274c456','2.10','2.21–2.23'),(48,'0f993363','2.10','2.23–2.24'),(49,'0a2c613d','2.10','2.24–2.25'),(50,'8529735e','2.10','2.25–2.26'),(51,'9d141fd7','2.10','2.26–2.28'),(52,'28dea1d4','2.10','2.27–2.28'),(53,'cd45c908','2.10','2.28'),(54,'4523a053','2.10','2.28–2.29'),(55,'802f9b3b','2.10','2.29–2.30'),(56,'f36ceb40','2.10','2.30–2.31'),(57,'11501340','2.10','2.31'),(58,'5d0b96fc','2.10','2.31–2.33'),(59,'3ad2193b','2.10','2.33'),(60,'05ce3dad','2.10','2.33–2.34'),(61,'e664de7c','2.10','2.34–2.35'),(62,'d1bb422e','2.10','2.35'),(63,'cff108cd','2.10','2.35–2.36'),(64,'dfa7b1f4','2.10–3.1','2.36–3.1')),
upd as (
  update public.rag_corpus r set section_label = v.new_label, locator = v.new_label
  from v
  where r.author='Seneca' and r.work='On Anger' and r.translator='Aubrey Stewart' and not r.deprecated
    and r.chunk_index = v.ci and left(r.id::text,8) = v.id8
    and r.section_label = v.old_label and r.locator = v.old_label
  returning r.id, r.chunk_index, r.section_label)
select count(*) updated, (select count(*) from v) intended from upd;
