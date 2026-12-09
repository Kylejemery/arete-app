-- Focus sessions: every work block a member finishes on the Focus timer,
-- with the subject they gave it ("Work", "A meeting", "Writing" ...), on the
-- phone and the web.
--
-- Reading is a kind of focus session too, but reading sessions stay where
-- they are, in reading_data.reading_sessions: the daily target, the streak,
-- the weekly recap and the Progress tab all read them there. The Focus log
-- merges the two when it is shown, with reading under the subject "Reading",
-- so nothing is stored twice. See lib/focusSessions.ts.
--
-- Rows are the member's own record, so they can be edited and deleted.

create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 1 and 60),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  -- Time actually spent focusing, which is less than planned when the block
  -- was ended early with Done.
  duration_seconds integer not null check (duration_seconds between 0 and 86400),
  -- The block's set length, or null.
  planned_seconds integer check (planned_seconds is null or planned_seconds between 0 and 86400),
  source text not null default 'phone' check (source in ('phone', 'web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_at >= started_at)
);

create index if not exists focus_sessions_user_ended_idx
  on public.focus_sessions (user_id, ended_at desc);

alter table public.focus_sessions enable row level security;

create policy "Users read own focus sessions"
  on public.focus_sessions for select
  using (auth.uid() = user_id);

create policy "Users insert own focus sessions"
  on public.focus_sessions for insert
  with check (auth.uid() = user_id);

create policy "Users update own focus sessions"
  on public.focus_sessions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete own focus sessions"
  on public.focus_sessions for delete
  using (auth.uid() = user_id);

comment on table public.focus_sessions is
  'Finished Focus timer work blocks with the member''s subject. Reading sessions stay in reading_data.reading_sessions and are merged in when the log is shown.';
