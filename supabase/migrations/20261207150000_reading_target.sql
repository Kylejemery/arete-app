-- Daily reading target for the Focus tab, on the phone and the web.
-- One target per reader, kept beside the sessions it is measured against:
-- {"unit": "pages" | "minutes", "amount": <positive integer>}, or null for
-- no target. Progress and the streak are computed from reading_sessions on
-- the device in the reader's own time zone, so nothing else is stored.
alter table reading_data
  add column if not exists reading_target jsonb;

comment on column reading_data.reading_target is
  'Daily reading target: {"unit": "pages" | "minutes", "amount": int}. Null means no target. Streaks are computed from reading_sessions.';
