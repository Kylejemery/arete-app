-- ============================================================
-- Garden: The Circles of Concern cites Stobaeus by the modern numbering.
--
-- The row went in citing Anthology 4.84.23, the older numbering of the
-- Florilegium. The standard reference now is Wachsmuth and Hense's,
-- Anthology 4.27.23, which is how the scholarship cites the passage. The
-- phone and web Garden read the citation from this row live, so no app
-- update is needed for the change to show.
--
-- Guarded on the old value so it changes nothing if the row was already
-- edited by hand.
-- ============================================================

update public.exhibits
   set source_citation = 'Hierocles, in Stobaeus, Anthology 4.27.23'
 where slug = 'circles-of-concern'
   and source_citation = 'Hierocles, in Stobaeus, Anthology 4.84.23';
