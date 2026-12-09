-- "How Stoic is your week?": a member's finished results.
--
-- The public quiz (academy /stoic-week, 18 questions) saves nothing: a visitor
-- without an account keeps their answers in their own browser. A signed-in
-- member takes the full 27 (academy /dashboard/stoic-week, also opened from
-- the phone app), and each finished run is kept here so a retake 30 days on
-- shows last time's scores beside the new ones.
--
-- responses holds question number to answer id ('a' to 'd', or 'skip' for
-- "Doesn't apply to me" on questions 7 and 12). The scores are stored as
-- computed at the time (academy/web/src/lib/stoic-week/scoring.ts), so a
-- later change to the scoring does not rewrite anyone's history.
--
-- Rows are the member's own record: they can read and delete them. No
-- update, since a result is what it was on the day.

create table if not exists public.stoic_week_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  version text not null default 'full' check (version in ('free', 'full')),
  responses jsonb not null,
  desire_pct smallint not null check (desire_pct between 0 and 100),
  action_pct smallint not null check (action_pct between 0 and 100),
  assent_pct smallint not null check (assent_pct between 0 and 100),
  overall smallint not null check (overall between 0 and 100),
  band text not null check (band in ('Starting out', 'Practicing', 'Steady', 'Well trained')),
  profile text not null check (profile in ('desire', 'action', 'assent', 'steady')),
  top_tag text check (top_tag in ('D1', 'D2', 'D3', 'A1', 'A2', 'A3', 'A4', 'S1', 'S2', 'S3', 'S4', 'C')),
  cold_flag boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists stoic_week_results_user_created_idx
  on public.stoic_week_results (user_id, created_at desc);

alter table public.stoic_week_results enable row level security;

create policy "Users read own stoic week results"
  on public.stoic_week_results for select
  using (auth.uid() = user_id);

create policy "Users insert own stoic week results"
  on public.stoic_week_results for insert
  with check (auth.uid() = user_id);

create policy "Users delete own stoic week results"
  on public.stoic_week_results for delete
  using (auth.uid() = user_id);

comment on table public.stoic_week_results is
  'Finished runs of the "How Stoic is your week?" assessment, one row per run, for the 30 day retake comparison. Scores as computed at the time.';
