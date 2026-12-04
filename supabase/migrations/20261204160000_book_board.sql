-- The book board: a book's notes and connections laid out as cards that the
-- reader can move around and gather into named groups (web book page,
-- /focus/book). Positions are per book: a connection shows on both of its
-- books' pages, and each page keeps its own place for it, so a card's place is
-- keyed by (book_key, note or connection), not stored on the note itself.
--
-- A card with no row here has never been moved; the page lays it out by kind.

create table if not exists public.book_board_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_key text not null,
  name text not null default 'Group',
  color text not null default 'gold'
    check (color in ('gold', 'sage', 'blue', 'rose', 'slate')),
  x real not null default 0,
  y real not null default 0,
  w real not null default 360 check (w > 0),
  h real not null default 260 check (h > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists book_board_groups_user_book_idx
  on public.book_board_groups (user_id, book_key);

alter table public.book_board_groups enable row level security;

create policy "Users read own book board groups"
  on public.book_board_groups for select
  using (auth.uid() = user_id);

create policy "Users insert own book board groups"
  on public.book_board_groups for insert
  with check (auth.uid() = user_id);

create policy "Users update own book board groups"
  on public.book_board_groups for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete own book board groups"
  on public.book_board_groups for delete
  using (auth.uid() = user_id);

-- One row per card that has been placed on a book's board. Exactly one of
-- note_id and connection_id is set. Deleting the note or connection removes
-- its place; deleting a group leaves its cards where they are, ungrouped.

create table if not exists public.book_board_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_key text not null,
  note_id uuid references public.book_notes(id) on delete cascade,
  connection_id uuid references public.book_connections(id) on delete cascade,
  group_id uuid references public.book_board_groups(id) on delete set null,
  x real not null default 0,
  y real not null default 0,
  updated_at timestamptz not null default now(),
  check (num_nonnulls(note_id, connection_id) = 1),
  constraint book_board_items_note_key unique (user_id, book_key, note_id),
  constraint book_board_items_connection_key unique (user_id, book_key, connection_id)
);

create index if not exists book_board_items_group_idx
  on public.book_board_items (group_id);

create index if not exists book_board_items_connection_idx
  on public.book_board_items (connection_id);

alter table public.book_board_items enable row level security;

create policy "Users read own book board items"
  on public.book_board_items for select
  using (auth.uid() = user_id);

create policy "Users insert own book board items"
  on public.book_board_items for insert
  with check (
    auth.uid() = user_id
    and (
      note_id is null
      or exists (
        select 1 from public.book_notes n
        where n.id = note_id and n.user_id = auth.uid()
      )
    )
    and (
      connection_id is null
      or exists (
        select 1 from public.book_connections c
        where c.id = connection_id and c.user_id = auth.uid()
      )
    )
    and (
      group_id is null
      or exists (
        select 1 from public.book_board_groups g
        where g.id = group_id and g.user_id = auth.uid() and g.book_key = book_board_items.book_key
      )
    )
  );

create policy "Users update own book board items"
  on public.book_board_items for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      note_id is null
      or exists (
        select 1 from public.book_notes n
        where n.id = note_id and n.user_id = auth.uid()
      )
    )
    and (
      connection_id is null
      or exists (
        select 1 from public.book_connections c
        where c.id = connection_id and c.user_id = auth.uid()
      )
    )
    and (
      group_id is null
      or exists (
        select 1 from public.book_board_groups g
        where g.id = group_id and g.user_id = auth.uid() and g.book_key = book_board_items.book_key
      )
    )
  );

create policy "Users delete own book board items"
  on public.book_board_items for delete
  using (auth.uid() = user_id);
