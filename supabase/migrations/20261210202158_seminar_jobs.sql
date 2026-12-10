-- Seminar Builder agent runs, kept in the database so a run outlives the
-- server process that started it (server/seminar/jobs.js). Until now the
-- runs lived in memory on the Railway server; a redeploy on 2026-12-10 cut
-- off all ten SEM 801 Generate runs and nothing they paid for was saved.
--
-- One row per unit id (Generate, Revise) or 'course:<id>' (the syllabus
-- proposal). The server holding a run owns the row and writes heartbeat_at
-- every 15 seconds; another server takes over a running row whose heartbeat
-- is more than 90 seconds old, from the checkpoint. run_id is new on every
-- start and is copied into what the run saves (seminar_transcripts.checks
-- ->> 'job_run', seminar_questions.rubric ->> 'job_run'), so a resumed run
-- never saves twice.
--
-- Service role only: RLS on, no policies. The builder reads runs through
-- the server's admin routes.

create table public.seminar_jobs (
  key           text primary key,
  kind          text not null check (kind in ('generate', 'revise', 'syllabus')),
  params        jsonb not null default '{}'::jsonb,
  status        text not null default 'running' check (status in ('running', 'done', 'error', 'interrupted')),
  stage         text,
  checkpoint    jsonb not null default '{}'::jsonb,
  result        jsonb,
  error         text,
  run_id        uuid not null,
  owner         text,
  heartbeat_at  timestamptz not null default now(),
  resumes       integer not null default 0,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  started_by    uuid
);

create index seminar_jobs_running_idx on public.seminar_jobs (heartbeat_at) where status = 'running';

alter table public.seminar_jobs enable row level security;
revoke all on public.seminar_jobs from anon, authenticated;

comment on table public.seminar_jobs is
  'Seminar Builder agent runs (Generate, Revise, syllabus proposal). Survive a server restart: leased by owner + heartbeat_at, resumed from checkpoint. Service role only.';
