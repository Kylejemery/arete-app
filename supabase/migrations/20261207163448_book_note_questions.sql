-- Passage to keep: a line the reader keeps from Focus is a quote note in
-- book_notes, and the Cabinet asks one question about it. The question is
-- written by the server (POST /api/book-notes/:id/question, one model call)
-- and stored on the note, so it is asked once and read back for free.
--
-- question_counselor_id is the Cabinet roster id of the member who asked
-- (marcus, seneca, or a counselors.slug); the name is kept beside it so the
-- note still reads correctly if the reader's Cabinet changes.

alter table public.book_notes
  add column if not exists question text,
  add column if not exists question_counselor_id text,
  add column if not exists question_counselor_name text,
  add column if not exists question_at timestamptz;

-- Focus shows the newest kept passage that has a question.
create index if not exists book_notes_user_question_idx
  on public.book_notes (user_id, question_at desc)
  where question is not null;
