-- Book words: a word list for each book a reader keeps in Focus, shown on the
-- book's page beside its quotes. The reader adds a word they did not know; the
-- app looks it up in a free public dictionary (lib/bookWords.ts lookupWord:
-- the Free Dictionary API, then Wiktionary) and saves the definition here.
-- No Arete API and no key are involved.
--
-- Books are named by book_key exactly as book_notes names them (see
-- lib/bookNotes.ts bookKey()), with title and author kept beside the key.
--
-- definition is null when no dictionary had the word; the page then offers to
-- look again or to write one. source says where the saved definition came
-- from: 'free_dictionary', 'wiktionary', or 'reader' once the reader writes or
-- edits it. The words are the reader's own, so they can be edited and deleted.

create table if not exists public.book_words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_key text not null,
  book_title text not null,
  book_author text,
  word text not null check (length(btrim(word)) > 0 and length(word) <= 80),
  definition text,
  part_of_speech text,
  source text check (source is null or source in ('free_dictionary', 'wiktionary', 'reader')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One entry per word per book, whatever its case.
create unique index if not exists book_words_user_book_word_uniq
  on public.book_words (user_id, book_key, lower(word));

create index if not exists book_words_user_book_idx
  on public.book_words (user_id, book_key, created_at desc);

alter table public.book_words enable row level security;

create policy "Users read own book words"
  on public.book_words for select
  using (auth.uid() = user_id);

create policy "Users insert own book words"
  on public.book_words for insert
  with check (auth.uid() = user_id);

create policy "Users update own book words"
  on public.book_words for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete own book words"
  on public.book_words for delete
  using (auth.uid() = user_id);
