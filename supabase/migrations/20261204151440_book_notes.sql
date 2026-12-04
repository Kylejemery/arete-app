-- Book notes: a commonplace book (hypomnemata) attached to each book a reader
-- keeps in Focus. Books themselves live as JSON in reading_data.current_books
-- and reading_data.books_read, not in a table, so a note names its book by
-- book_key: the book's own id where it has one, otherwise "t:" plus its
-- normalised title and author (older finished books carry no id). See
-- lib/bookNotes.ts bookKey(). Title and author are kept beside the key so a
-- note still reads correctly if the book is later removed from reading_data.
--
-- Notes are the reader's own writing, so they can be edited and deleted.

create table if not exists public.book_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_key text not null,
  book_title text not null,
  book_author text,
  kind text not null check (kind in ('quote', 'idea', 'page')),
  body text not null default '',
  page integer check (page is null or page >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists book_notes_user_book_idx
  on public.book_notes (user_id, book_key, created_at desc);

alter table public.book_notes enable row level security;

create policy "Users read own book notes"
  on public.book_notes for select
  using (auth.uid() = user_id);

create policy "Users insert own book notes"
  on public.book_notes for insert
  with check (auth.uid() = user_id);

create policy "Users update own book notes"
  on public.book_notes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete own book notes"
  on public.book_notes for delete
  using (auth.uid() = user_id);

-- Connections between two of a reader's books. One row serves both books:
-- each book's page reads the rows where it is on either side. A connection
-- may hang from a note (note_id), in which case it goes when the note goes.

create table if not exists public.book_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  from_book_key text not null,
  from_book_title text not null,
  to_book_key text not null,
  to_book_title text not null,
  note_id uuid references public.book_notes(id) on delete cascade,
  comment text,
  created_at timestamptz not null default now(),
  check (from_book_key <> to_book_key)
);

create index if not exists book_connections_user_from_idx
  on public.book_connections (user_id, from_book_key);

create index if not exists book_connections_user_to_idx
  on public.book_connections (user_id, to_book_key);

create index if not exists book_connections_note_idx
  on public.book_connections (note_id);

alter table public.book_connections enable row level security;

create policy "Users read own book connections"
  on public.book_connections for select
  using (auth.uid() = user_id);

create policy "Users insert own book connections"
  on public.book_connections for insert
  with check (
    auth.uid() = user_id
    and (
      note_id is null
      or exists (
        select 1 from public.book_notes n
        where n.id = note_id and n.user_id = auth.uid()
      )
    )
  );

create policy "Users update own book connections"
  on public.book_connections for update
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
  );

create policy "Users delete own book connections"
  on public.book_connections for delete
  using (auth.uid() = user_id);
