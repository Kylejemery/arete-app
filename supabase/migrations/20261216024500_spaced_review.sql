-- Spaced review for the Academy (PHIL 701 pilot).
-- academy/web/src/lib/spaced-review.ts holds the logic; this table holds one
-- member's schedule for one item that comes back after the session it
-- belongs to has been passed. An item is either an objective (asked as the
-- opening question of a later dialogue) or one earlier quiz question
-- (carried by a later quiz). The scheduling columns are the ones the
-- vocabulary drill keeps in vocab_progress.
--
-- Read and written as the member, like objective_status and proctor_ladder.
-- The site and the app both work without this table (review is then off),
-- so the code can ship before it.

create table public.spaced_review (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null,                 -- an objective id, or '<course>:s<session>:q<position>'
  kind text not null check (kind in ('objective', 'question')),
  course_id text not null,
  source_session integer not null,       -- the session the item belongs to
  ease numeric not null default 2.5,
  interval_days numeric not null default 0,
  reps integer not null default 0,
  lapses integer not null default 0,
  due_at timestamptz,                    -- null until first reviewed: due a day after the session was passed
  asked_at timestamptz,                  -- last put to the student
  reviewed_at timestamptz,               -- an answer was last judged
  last_grade text check (last_grade in ('again', 'hard', 'good')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
create index spaced_review_course_idx on public.spaced_review (user_id, course_id);

alter table public.spaced_review enable row level security;
create policy "own spaced review select" on public.spaced_review for select using (auth.uid() = user_id);
create policy "own spaced review insert" on public.spaced_review for insert with check (auth.uid() = user_id);
create policy "own spaced review update" on public.spaced_review for update using (auth.uid() = user_id);
