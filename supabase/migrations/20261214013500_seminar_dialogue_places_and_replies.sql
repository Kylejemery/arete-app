-- Seminar dialogues: keeping a member's place, and letting them chime in.
--
-- Each Seminar Track unit (sem-NNN) has a written dialogue between the Tutor
-- and a Student (seminar_transcripts.turns, each turn numbered n). Two things
-- a member keeps on it, both their own rows under row-level security:
--
-- seminar_dialogue_places: where they are in each unit's dialogue, so the
-- unit can offer "Pick up where you left off" on the phone and the web.
-- last_turn is the number (n) of the line they were reading when they stopped;
-- furthest_turn is how many lines in they have reached (1 is the first line),
-- which over turn_count gives how far through the dialogue they are. transcript_version says which version of the
-- dialogue the numbers belong to (a corrected version can renumber turns).
--
-- seminar_dialogue_replies: the member's replies to a line of the dialogue,
-- shown under that line as a third voice, and the Tutor's answer to each.
-- after_turn is the turn the reply answers; several replies under one turn
-- make a short exchange, read back to the Tutor in order. anchor_speaker and
-- anchor_excerpt keep the line replied to, so a reply still reads right if a
-- later version of the dialogue renumbers it. tutor_reply is written by the
-- Academy site's replies route (academy/web/src/app/api/app/academy/seminars/
-- [courseId]/units/[unit]/replies), acting as the member with their own token,
-- after the model answers; it stays null when the answer has not come yet.

create table if not exists public.seminar_dialogue_places (
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null check (course_id ~ '^sem-[0-9]+$'),
  unit_number integer not null check (unit_number > 0),
  transcript_version integer,
  last_turn integer not null check (last_turn >= 0),
  furthest_turn integer not null check (furthest_turn >= 0),
  turn_count integer not null check (turn_count > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id, unit_number)
);

alter table public.seminar_dialogue_places enable row level security;

create policy "Users read own seminar places"
  on public.seminar_dialogue_places for select
  using (auth.uid() = user_id);

create policy "Users insert own seminar places"
  on public.seminar_dialogue_places for insert
  with check (auth.uid() = user_id);

create policy "Users update own seminar places"
  on public.seminar_dialogue_places for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete own seminar places"
  on public.seminar_dialogue_places for delete
  using (auth.uid() = user_id);

create table if not exists public.seminar_dialogue_replies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null check (course_id ~ '^sem-[0-9]+$'),
  unit_number integer not null check (unit_number > 0),
  transcript_version integer,
  after_turn integer not null check (after_turn >= 0),
  anchor_speaker text,
  anchor_excerpt text check (anchor_excerpt is null or length(anchor_excerpt) <= 400),
  body text not null check (length(btrim(body)) > 0 and length(body) <= 4000),
  tutor_reply text,
  tutor_replied_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists seminar_dialogue_replies_unit_idx
  on public.seminar_dialogue_replies (user_id, course_id, unit_number, after_turn, created_at);

alter table public.seminar_dialogue_replies enable row level security;

create policy "Users read own seminar replies"
  on public.seminar_dialogue_replies for select
  using (auth.uid() = user_id);

create policy "Users insert own seminar replies"
  on public.seminar_dialogue_replies for insert
  with check (auth.uid() = user_id);

create policy "Users update own seminar replies"
  on public.seminar_dialogue_replies for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete own seminar replies"
  on public.seminar_dialogue_replies for delete
  using (auth.uid() = user_id);
