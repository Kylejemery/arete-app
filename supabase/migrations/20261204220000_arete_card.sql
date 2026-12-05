-- The Arete card: a year's goals on a 5 by 5 card with A R E T E across the
-- top, in the manner of a New Year's bingo card (Goals tab, phone and web).
-- One row per square a reader has written or marked; a square with no row is
-- blank. Squares are numbered 0 to 24 across the rows, so the center is 12.
--
-- The center starts as a free square reading "Live according to nature". The
-- reader may rewrite it and keep it free (it counts as marked), or set
-- is_free false to make it a 25th goal like the others. is_free is only ever
-- true at the center.
--
-- A square is marked when completed_at is set (or when it is the free
-- center). Any full row, column or diagonal is an "Arete!"; all 25 marked is
-- the full card. Lines are worked out by the apps, not stored.

create table if not exists public.arete_card_squares (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  year smallint not null check (year between 2000 and 2100),
  position smallint not null check (position between 0 and 24),
  body text not null default '' check (char_length(body) <= 280),
  is_free boolean not null default false check (not is_free or position = 12),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint arete_card_squares_square_key unique (user_id, year, position)
);

alter table public.arete_card_squares enable row level security;

create policy "Users read own arete card squares"
  on public.arete_card_squares for select
  using (auth.uid() = user_id);

create policy "Users insert own arete card squares"
  on public.arete_card_squares for insert
  with check (auth.uid() = user_id);

create policy "Users update own arete card squares"
  on public.arete_card_squares for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete own arete card squares"
  on public.arete_card_squares for delete
  using (auth.uid() = user_id);
