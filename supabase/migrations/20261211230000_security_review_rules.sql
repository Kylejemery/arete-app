-- Security review, Dec 2026: tighten four database rules.
--
-- Drafted for review; NOT applied. Every write below is one that the server
-- already makes with the service role (which bypasses these rules), so the
-- apps and sites keep working. Check the notes before applying.

-- 1. Corpus: anyone with the public key could add rows to rag_corpus.
--    The policy is named for the service role but applies to everyone. The
--    corpus agents write with the service role, which needs no policy. Reading
--    stays open.
DROP POLICY IF EXISTS "Service role can insert corpus" ON public.rag_corpus;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES ON public.rag_corpus FROM anon, authenticated;

-- 2. Daily message limit: a member could reset their own count, because the
--    two count columns were open to their own updates and the counting
--    function could be called by anyone for any member.
--    The server is the only caller of try_increment_message_count (service
--    role). The phone app also writes these columns itself after a
--    message; that write will now fail quietly and is not checked, and the
--    server keeps counting, so nothing changes for members.
REVOKE UPDATE (daily_message_count, message_count_date) ON public.profiles FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.try_increment_message_count(uuid, text, integer) FROM PUBLIC, anon, authenticated;

-- 3. Oracle and Observatory rate limits: the table of caller addresses was
--    readable and writable by anyone, so anyone could read the addresses or
--    reset a count. Only the server reads and writes these, with the service
--    role, through the two upsert functions.
DROP POLICY IF EXISTS "Rate limit by IP — select" ON public.oracle_rate_limits;
DROP POLICY IF EXISTS "Rate limit by IP — insert" ON public.oracle_rate_limits;
DROP POLICY IF EXISTS "Rate limit by IP — update" ON public.oracle_rate_limits;
REVOKE ALL ON public.oracle_rate_limits FROM anon, authenticated;
REVOKE ALL ON public.observatory_rate_limits FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.upsert_oracle_rate_limit(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.upsert_observatory_rate_limit(text) FROM PUBLIC, anon, authenticated;

-- 4. Courtyard: anyone, even signed out, could post a reply as The Stoa,
--    because the insert rule let any row through when is_stoa was true. Stoa
--    replies are written by the server (/api/courtyard/stoa) with the service
--    role, so members only ever need to post their own replies.
DROP POLICY IF EXISTS "Users can insert own replies" ON public.courtyard_replies;
CREATE POLICY "Users can insert own replies"
  ON public.courtyard_replies FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id AND is_stoa IS NOT TRUE);
