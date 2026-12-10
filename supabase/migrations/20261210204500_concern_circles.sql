-- ============================================================
-- Circles of Concern: where a visitor keeps their own circles.
--
-- The Garden exhibit "The Circles of Concern" lets a visitor list who stands
-- in each of Hierocles' circles and draw one of them inward. That list is
-- theirs and nobody else's: the names of the people in their life. So it is
-- kept here, one row per visitor, under owner-only row-level security, and
-- never on the exhibit row (see the privacy note in lib/exhibits.ts).
--
-- Two jsonb columns rather than a table of people: the exhibit reads and
-- writes the whole value at once, the value is small (capped at 200 people
-- and 100 drawings by lib/circles.ts), and nothing queries into it. The
-- client cleans what it reads, so a malformed value draws as empty circles
-- rather than breaking the screen.
--
-- No service-role path reads this table, nothing aggregates it, and no model
-- is ever sent its contents.
-- ============================================================

create table if not exists public.concern_circles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  people     jsonb not null default '[]'::jsonb,
  drawings   jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint concern_circles_people_is_array   check (jsonb_typeof(people) = 'array'),
  constraint concern_circles_drawings_is_array check (jsonb_typeof(drawings) = 'array'),
  -- A backstop on size; the client caps far below this.
  constraint concern_circles_size check (pg_column_size(people) + pg_column_size(drawings) < 200000)
);

alter table public.concern_circles enable row level security;

create policy concern_circles_select_own on public.concern_circles
  for select to authenticated using (auth.uid() = user_id);

create policy concern_circles_insert_own on public.concern_circles
  for insert to authenticated with check (auth.uid() = user_id);

create policy concern_circles_update_own on public.concern_circles
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy concern_circles_delete_own on public.concern_circles
  for delete to authenticated using (auth.uid() = user_id);
