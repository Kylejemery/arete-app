-- ============================================================
-- The Stoic playground front door: one catalog, and the next steps.
--
-- Two things, both for the public Playground index on the Academy
-- (/playground) and the Garden in the apps, which now read the same list.
--
-- 1. The exhibits table becomes the only catalog. Five Academy pieces are
--    already public by direct link (RELEASED_PLAYGROUND in
--    academy/web/src/lib/playground-share.ts) but had no row, so the apps
--    could not show them. Each gets a gallery row here, as a web_embed of
--    its Academy page, like Zeno's Hand and the rest.
--
-- 2. exhibit_next_steps: where an exhibit hands a visitor on. One Academy
--    session that teaches the idea, and one question for the Cabinet.
--
--    A table of its own, and not new columns on exhibits, on purpose. The
--    apps already installed read an exhibit through exhibit_by_slug(),
--    which returns the whole row, and then refuse any key they do not know
--    (assertNoUserContent in lib/exhibits.ts). A new column on exhibits
--    would make every exhibit page throw on build 107 and on the web app
--    until both are updated. A side table leaves the row they read exactly
--    as it is. For the same reason the old academy_path column is left
--    empty: those builds show it as "The Academy is forthcoming", which is
--    no longer true.
--
--    Only editorial content, written by hand: no user column, no write
--    path but the service role, as for exhibits.
--
-- Sessions are matched on the course text, not guessed from titles. An
-- exhibit with no session that teaches it closely gets no session (The
-- Long Filter, Kosmopolis, Who Lived What They Taught?, the Scale of
-- Happiness); it still gets its Cabinet question.
--
-- Sources for the new rows were checked in rag_corpus on 2026-12-11:
-- Meditations 9.30 and 4.4 (George Long), Seneca, Letters 20.2 and 42.1
-- (Gummere), Plato, Protagoras 358c to d (Jowett). Each passage below is
-- verbatim from those rows.
-- ============================================================

-- ── 1. the five public pieces that had no row ────────────────────────────

insert into public.exhibits
  (slug, title, summary, branch, thinkers, concepts, source_citation, source_passage,
   agora_prompt, kind, embed_url, status, sort_order)
values
  (
    'view-from-above',
    'The View from Above',
    $t$Compress the universe into a year and the Earth into a day, then set the hand to your own age and see how brief, and how astonishing, your place in it is.$t$,
    'physics',
    array['Marcus Aurelius'],
    array['the view from above', 'cosmic perspective', 'time'],
    'Marcus Aurelius, Meditations 9.30',
    $t$Look down from above on the countless herds of men and their countless solemnities, and the infinitely varied voyagings in storms and calms, and the differences among those who are born, who live together, and die.$t$,
    $t$What looks smaller to you from above, and what, if anything, looks larger?$t$,
    'web_embed',
    'https://academy.pursuearete.com/playground/view-from-above',
    'gallery',
    20
  ),
  (
    'no-one-errs-willingly',
    'No One Errs Willingly',
    $t$Socrates denied that anyone acts against their better judgement. Restate your own lapse the way he would, and see whether the claim survives it.$t$,
    'ethics',
    array['Socrates', 'Plato', 'Epictetus'],
    array['akrasia', 'error', 'assent', 'knowledge'],
    'Plato, Protagoras 358c to d',
    $t$To prefer evil to good is not in human nature$t$,
    $t$Think of a time you did what you knew was wrong. Did you know it at the moment you did it?$t$,
    'web_embed',
    'https://academy.pursuearete.com/playground/no-one-errs-willingly',
    'gallery',
    30
  ),
  (
    'stoic-qca',
    'Who Lived What They Taught?',
    $t$Eighteen Stoics, from Zeno to Marcus Aurelius, scored on how their lives matched their teaching. Rescore a life and watch the paths to consistency move.$t$,
    'ethics',
    array['Zeno of Citium', 'Seneca', 'Marcus Aurelius'],
    array['consistency', 'the sage', 'progress'],
    'Seneca, Letters 20.2',
    $t$it exacts of every man that he should live according to his own standards, that his life should not be out of harmony with his words$t$,
    $t$Which Stoic lived closest to what they taught, and what does your answer say about how you would judge a life?$t$,
    'web_embed',
    'https://academy.pursuearete.com/playground/stoic-qca',
    'gallery',
    40
  ),
  (
    'kosmopolis',
    'Kosmopolis',
    $t$A living world whose physics reward virtue. Seed souls, watch them grow, and see what a city of the wise would take.$t$,
    'ethics',
    array['Zeno of Citium', 'Marcus Aurelius'],
    array['cosmopolitanism', 'virtue', 'the city of the wise'],
    'Marcus Aurelius, Meditations 4.4',
    $t$if this is so, we are fellow-citizens; if this is so, we are members of some political community; if this is so, the world is in a manner a state.$t$,
    $t$If the world is in a manner a state, what do you owe a citizen you will never meet?$t$,
    'web_embed',
    'https://academy.pursuearete.com/playground/kosmopolis',
    'gallery',
    50
  ),
  (
    'the-long-filter',
    'The Long Filter',
    $t$A civilization that can end itself eventually will. Weigh malice and error against how fast we learn, and see whether the sky is quietly crowded or empty.$t$,
    'ethics',
    array['Seneca'],
    array['virtue', 'the sage', 'existential risk'],
    'Seneca, Letters 42.1',
    $t$For one of the first class perhaps springs into existence, like the phoenix, only once in five hundred years.$t$,
    $t$If only a civilization of the wise survives deep time, what would ours have to learn first?$t$,
    'web_embed',
    'https://academy.pursuearete.com/playground/the-long-filter',
    'gallery',
    60
  )
on conflict (slug) do nothing;

-- ── 2. the next steps ────────────────────────────────────────────────────

create table if not exists public.exhibit_next_steps (
  exhibit_slug text primary key
    references public.exhibits (slug) on update cascade on delete cascade,
  course_id text,              -- an Academy course id, e.g. phil-701
  session_id int,              -- the session within it that teaches the idea
  session_title text,          -- shown beside the link, so no lookup is needed
  cabinet_question text not null,
  cabinet_counselor text not null default 'marcus',
  updated_at timestamptz not null default now(),
  constraint exhibit_next_steps_session_whole check (
    (course_id is null and session_id is null and session_title is null)
    or (course_id is not null and session_id is not null and session_title is not null)
  ),
  constraint exhibit_next_steps_question_short check (
    char_length(btrim(cabinet_question)) between 1 and 200
  )
);

drop trigger if exists exhibit_next_steps_touch_updated_at on public.exhibit_next_steps;
create trigger exhibit_next_steps_touch_updated_at
  before update on public.exhibit_next_steps
  for each row execute function public.exhibits_touch_updated_at();

alter table public.exhibit_next_steps enable row level security;

-- Readable exactly when the exhibit is: the subquery runs under the
-- exhibits policy, so only gallery exhibits match and the workshop set
-- cannot be enumerated through this table.
drop policy if exists "public reads next steps of gallery exhibits" on public.exhibit_next_steps;
create policy "public reads next steps of gallery exhibits"
  on public.exhibit_next_steps for select
  using (exists (select 1 from public.exhibits e where e.slug = exhibit_slug));

-- The workshop counterpart of exhibit_by_slug(): one exact slug, at most one
-- row, whatever the exhibit's status, so an unlisted exhibit page can still
-- show its next steps.
create or replace function public.exhibit_next_step_by_slug(p_slug text)
returns setof public.exhibit_next_steps
language sql
stable
security definer
set search_path = public
as $$
  select * from public.exhibit_next_steps where exhibit_slug = p_slug limit 1;
$$;

revoke all on function public.exhibit_next_step_by_slug(text) from public;
grant execute on function public.exhibit_next_step_by_slug(text) to anon, authenticated;

insert into public.exhibit_next_steps
  (exhibit_slug, course_id, session_id, session_title, cabinet_question)
values
  ('zenos-hand', 'phil-705', 5, 'Impressions II: The Cognitive Impression',
   $t$What is one thing you assented to this week before your hand had closed on it?$t$),
  ('stoic-logic', 'phil-705', 11, 'The Five Indemonstrables',
   $t$Which argument do you lean on most in your own life, and would it pass as valid?$t$),
  ('the-impression', 'phil-705', 4, 'Impressions I: Phantasia',
   $t$Which impression pressed hardest on you this week, and what did you add to it?$t$),
  ('view-from-above', 'phil-702', 6, 'The View from Above: Marcus and Cosmic Perspective',
   $t$What worried you this week that looks small from above?$t$),
  ('chrysippus-cylinder', 'phil-701', 8, 'Fate, Providence, and Amor Fati',
   $t$Something pushed you this week. How did your own shape decide the way you rolled?$t$),
  ('circles-of-concern', 'phil-701', 5, 'The Discipline of Action: Living Among Others',
   $t$Who could you draw one circle closer this week, and what would that look like?$t$),
  ('no-one-errs-willingly', 'phil-706', 1, 'No One Does Wrong Willingly: The Socratic Foundation',
   $t$Think of someone who wronged you. What did they believe was good when they did it?$t$),
  ('stoic-qca', null, null, null,
   $t$Where does your life fall short of what you say you believe?$t$),
  ('kosmopolis', null, null, null,
   $t$What would change in your week if you treated strangers as fellow citizens?$t$),
  ('the-long-filter', null, null, null,
   $t$What is one habit of yours that would not survive a thousand years of repetition?$t$),
  ('scale-of-happiness', null, null, null,
   $t$Where would you put yourself on the scale today, and what moved you there?$t$)
on conflict (exhibit_slug) do nothing;

comment on table public.exhibit_next_steps is
  'Where an exhibit hands a visitor on: one Academy session and one Cabinet question. Editorial, service-role writes only. A side table so the exhibits row the installed apps read stays unchanged.';
