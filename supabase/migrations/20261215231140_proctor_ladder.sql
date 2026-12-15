-- The stuck student ladder for the Socratic Proctor (PHIL 701 pilot).
-- academy/web/src/lib/proctor-ladder.ts holds the logic; this table holds
-- what it remembers for one member and one objective: how far up the five
-- rungs of help the current stuck episode has gone, and whether the
-- objective was helped heavily enough (rung 3 and up) that it needs one new
-- case answered without help before it counts as demonstrated.
--
-- Read and written as the member, like objective_status. The site and the
-- app both work without this table (the ladder then lasts for one visit to
-- the web page and is off in the app), so the code can ship before it.

create table public.proctor_ladder (
  user_id uuid not null references auth.users(id) on delete cascade,
  objective_id text not null,            -- as in objective_status
  course_id text not null,
  session_id integer not null,
  rung integer not null default 0 check (rung between 0 and 5),
  rung_at timestamptz,                   -- when the rung last rose
  rung_pending boolean not null default false,  -- raised by an assessment, not yet used in a reply
  highest_rung integer not null default 0 check (highest_rung between 0 and 5),
  times_stuck integer not null default 0,
  open_assessments integer not null default 0,  -- assessments running with a direct question unanswered
  assessed_at timestamptz,
  helped_at timestamptz,                 -- rung 3 or higher was used
  recheck_asked_at timestamptz,          -- the new case was posed
  recheck_passed_at timestamptz,         -- and answered without help
  updated_at timestamptz not null default now(),
  primary key (user_id, objective_id)
);
create index proctor_ladder_course_idx on public.proctor_ladder (course_id, session_id);

alter table public.proctor_ladder enable row level security;
create policy "own proctor ladder select" on public.proctor_ladder for select using (auth.uid() = user_id);
create policy "own proctor ladder insert" on public.proctor_ladder for insert with check (auth.uid() = user_id);
create policy "own proctor ladder update" on public.proctor_ladder for update using (auth.uid() = user_id);
