-- ============================================================
-- Garden: list The Circles of Concern under Ethics.
--
-- It entered as workshop (20261210204600_exhibit_circles_of_concern.sql)
-- because the phone builds then installed did not carry the native
-- component. Build 110 of 1.4.6 does, and Apple approved it on 2026-12-13,
-- so the piece moves to the gallery. The phone and web Garden read the
-- list live, so no app update is needed for it to appear. A phone still on
-- 1.4.5 lists it with the usual "update the app" note.
-- ============================================================

update public.exhibits set status = 'gallery' where slug = 'circles-of-concern';
