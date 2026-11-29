-- ----------------------------------------------------------------
-- Second brain, phase 1 (docs/second-brain.md).
--
-- The G2 glasses listen in Brain mode; the wearer's own words become
-- memories. Three tables, all private to their owner:
--
--   brain_sessions    one per stretch of Brain mode
--   brain_utterances  the wearer's own transcribed words, kept 7 days, then
--                     deleted by the pg_cron job below. speaker = 'other'
--                     rows may exist only inside a consented_save session.
--                     Audio is never stored anywhere.
--   user_memories     what the extractor keeps: insights, decisions,
--                     commitments, questions, people, facts, feelings, each
--                     with a verbatim quote from the wearer's own words.
--
-- These are user data, not the corpus: they never enter rag_corpus and no
-- corpus fence or retrieval function reads them. A user's delete is a real
-- delete (deprecate-never-delete is a corpus rule, not a rule for a
-- person's own memories).
--
-- RLS: the owner selects and deletes their rows; only the service role
-- (server/routes/brain.js) inserts and updates. match_user_memories is
-- executable by the service role only, so no client can query another
-- user's memories through it.
-- ----------------------------------------------------------------

CREATE TABLE IF NOT EXISTS brain_sessions (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  started_at       timestamptz NOT NULL DEFAULT now(),
  ended_at         timestamptz,
  counselor        text,
  consented_save   boolean     NOT NULL DEFAULT false,
  consent_note     text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS brain_sessions_user_idx ON brain_sessions (user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS brain_utterances (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id       uuid        NOT NULL REFERENCES brain_sessions(id) ON DELETE CASCADE,
  spoken_at        timestamptz NOT NULL,
  speaker          text        NOT NULL DEFAULT 'me' CHECK (speaker IN ('me', 'other')),
  text             text        NOT NULL CHECK (char_length(text) BETWEEN 1 AND 4000),
  extracted_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS brain_utterances_user_idx ON brain_utterances (user_id, spoken_at DESC);
CREATE INDEX IF NOT EXISTS brain_utterances_pending_idx ON brain_utterances (session_id) WHERE extracted_at IS NULL;

CREATE TABLE IF NOT EXISTS user_memories (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind             text        NOT NULL
                   CHECK (kind IN ('insight', 'decision', 'commitment', 'question', 'person', 'fact', 'feeling')),
  text             text        NOT NULL CHECK (char_length(text) BETWEEN 1 AND 400),
  quote            text        NOT NULL CHECK (char_length(quote) BETWEEN 1 AND 300),
  occurred_at      timestamptz NOT NULL,
  session_id       uuid        REFERENCES brain_sessions(id) ON DELETE SET NULL,
  source           text        NOT NULL DEFAULT 'g2' CHECK (source IN ('g2', 'cabinet', 'manual')),
  importance       smallint    NOT NULL DEFAULT 2 CHECK (importance BETWEEN 1 AND 5),
  sensitive        boolean     NOT NULL DEFAULT false,
  people           text[]      NOT NULL DEFAULT '{}',
  tags             text[]      NOT NULL DEFAULT '{}',
  due_at           timestamptz,
  status           text        CHECK (status IS NULL OR status IN ('open', 'done')),
  embedding        vector(1536),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_memories_user_idx ON user_memories (user_id, occurred_at DESC);

ALTER TABLE brain_sessions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE brain_utterances ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_memories    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own brain sessions" ON brain_sessions;
CREATE POLICY "Users read own brain sessions" ON brain_sessions
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users delete own brain sessions" ON brain_sessions;
CREATE POLICY "Users delete own brain sessions" ON brain_sessions
  FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own utterances" ON brain_utterances;
CREATE POLICY "Users read own utterances" ON brain_utterances
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users delete own utterances" ON brain_utterances;
CREATE POLICY "Users delete own utterances" ON brain_utterances
  FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own memories" ON user_memories;
CREATE POLICY "Users read own memories" ON user_memories
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users delete own memories" ON user_memories;
CREATE POLICY "Users delete own memories" ON user_memories
  FOR DELETE USING (auth.uid() = user_id);

COMMENT ON TABLE brain_sessions IS
  'Second brain: one row per stretch of G2 Brain mode (docs/second-brain.md). Owner selects/deletes; service role writes.';
COMMENT ON TABLE brain_utterances IS
  'Second brain: the wearer''s own transcribed words, kept 7 days then deleted by pg_cron (purge-brain-utterances). Never audio. speaker = other only inside a consented_save session.';
COMMENT ON TABLE user_memories IS
  'Second brain: memories extracted from the wearer''s own words, each with a verbatim quote. Private user data; never part of rag_corpus. Owner selects/deletes; service role writes.';

-- Recall: the caller's memories nearest an embedding, optionally since a time.
-- Exact scan within one user's rows (a few thousand at most), so no vector
-- index. Service role only.
CREATE OR REPLACE FUNCTION public.match_user_memories(
  p_user_id   uuid,
  p_embedding vector(1536),
  p_k         int DEFAULT 8,
  p_since     timestamptz DEFAULT NULL
)
RETURNS TABLE (
  id uuid, kind text, text text, quote text, occurred_at timestamptz,
  importance smallint, sensitive boolean, people text[], tags text[],
  due_at timestamptz, status text, similarity double precision
)
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT m.id, m.kind, m.text, m.quote, m.occurred_at, m.importance, m.sensitive,
         m.people, m.tags, m.due_at, m.status,
         1 - (m.embedding <=> p_embedding) AS similarity
  FROM user_memories m
  WHERE m.user_id = p_user_id
    AND m.embedding IS NOT NULL
    AND (p_since IS NULL OR m.occurred_at >= p_since)
  ORDER BY m.embedding <=> p_embedding
  LIMIT greatest(1, least(p_k, 50));
$$;
REVOKE ALL ON FUNCTION public.match_user_memories(uuid, vector, int, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_user_memories(uuid, vector, int, timestamptz) TO service_role;

-- Seven-day life for utterances. cron.schedule with an existing job name
-- replaces that job, so this is safe to re-run.
SELECT cron.schedule(
  'purge-brain-utterances',
  '17 4 * * *',
  $$DELETE FROM public.brain_utterances WHERE spoken_at < now() - interval '7 days'$$
);
