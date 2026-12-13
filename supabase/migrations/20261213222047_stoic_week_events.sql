-- "How Stoic is your week?": an anonymous count of who opens, starts and
-- finishes the quiz, and who goes on to sign up from it.
--
-- The public quiz (academy /stoic-week) saves no answers, so until now a take
-- without an account left no trace. This table keeps one row per step a
-- browser reaches, so the funnel can be counted.
--
-- What a row holds, and nothing more:
--   visitor_id  a random id made in the visitor's own browser and kept there
--               (localStorage). It is not linked to an account, an email or a
--               device, and clearing the browser makes a new one.
--   event       view          opened the quiz page
--               start         pressed Begin
--               finish        reached the free result
--               signup_click  pressed the button for the full result
--               signup        created an account on the sign-up page that the
--                             quiz opens (counted when the form succeeds, so an
--                             account not yet confirmed by email counts too)
--               member_finish a signed-in member finished the full quiz
--   take        the take's random seed, so a retake counts as a new start and
--               finish while a reload of the same take does not (0 for steps
--               that are not about one take)
--   source      where the visitor first came from: the referring site's host
--               (linkedin.com, lnkd.in, google.com) or a utm_source tag, cut
--               to 64 characters. Never a full address.
--   version     'free' or 'full'
--
-- No names, emails, IP addresses or answers are stored. Rows are written only
-- by the Academy site's server (POST /api/stoic-week/event, service role) and
-- read only by the service role and SQL: RLS is on with no policies.

create table if not exists public.stoic_week_events (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null,
  event text not null check (event in ('view', 'start', 'finish', 'signup_click', 'signup', 'member_finish')),
  take bigint not null default 0,
  source text check (source is null or char_length(source) <= 64),
  version text check (version is null or version in ('free', 'full')),
  created_at timestamptz not null default now()
);

-- One row per browser, step and take: a reload or a double press is not
-- counted twice.
create unique index if not exists stoic_week_events_once_idx
  on public.stoic_week_events (visitor_id, event, take);

create index if not exists stoic_week_events_event_created_idx
  on public.stoic_week_events (event, created_at);

alter table public.stoic_week_events enable row level security;
-- No policies: service role only.

comment on table public.stoic_week_events is
  'Anonymous funnel for the Stoic week quiz: one row per browser, step and take. Random browser id only; no account, email, IP or answers. Written by the Academy server.';

-- Per day (Eastern time), how many browsers reached each step.
create or replace view public.stoic_week_daily
  with (security_invoker = true) as
select
  (created_at at time zone 'America/New_York')::date as day,
  count(distinct visitor_id) filter (where event = 'view')          as opened,
  count(distinct visitor_id) filter (where event = 'start')         as started,
  count(distinct visitor_id) filter (where event = 'finish')        as finished,
  count(distinct visitor_id) filter (where event = 'signup_click')  as asked_for_full,
  count(distinct visitor_id) filter (where event = 'signup')        as signed_up,
  count(distinct visitor_id) filter (where event = 'member_finish') as member_finished,
  count(*) filter (where event = 'finish')                          as free_takes_finished
from public.stoic_week_events
group by 1
order by 1 desc;

-- Where people came from, all time.
create or replace view public.stoic_week_sources
  with (security_invoker = true) as
select
  coalesce(source, 'direct or unknown') as source,
  count(distinct visitor_id) filter (where event = 'view')   as opened,
  count(distinct visitor_id) filter (where event = 'start')  as started,
  count(distinct visitor_id) filter (where event = 'finish') as finished,
  count(distinct visitor_id) filter (where event = 'signup') as signed_up
from public.stoic_week_events
group by 1
order by opened desc, started desc;

revoke all on public.stoic_week_events from anon, authenticated;
revoke all on public.stoic_week_daily from anon, authenticated;
revoke all on public.stoic_week_sources from anon, authenticated;
