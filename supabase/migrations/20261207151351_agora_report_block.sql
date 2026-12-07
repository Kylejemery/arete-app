-- ============================================================
-- The Agora: reporting and blocking.
--
-- Apple's user-generated content guideline (1.2) expects an app where
-- people post publicly to let a reader report objectionable content and
-- block an abusive user. Essays are already read by the editor before
-- they appear; comments are not. This adds the two affordances.
--
-- agora_reports  A reader flags an essay or a comment with a reason. The
--                row snapshots who wrote it and what it said, so the report
--                still reads after the content is taken down. Readers see
--                only their own reports; the editor (profiles.is_admin)
--                sees and resolves all of them. Open reports show on the
--                editor's review desk, and the nightly quality audit
--                (library.agora_reports) names any left open past a day.
--
-- agora_blocks   A reader stops seeing someone. The hiding is done in RLS,
--                by a restrictive SELECT policy on essays and comments, so
--                every surface (phone, web, anything later) honours it
--                without client code. The editor is exempt, so a block can
--                never hide an essay from the review queue, and the editor
--                cannot be blocked (that would hide every editorial essay).
--                Unblocking is deleting your own row.
-- ============================================================

-- ------------------------------------------------------------
-- Blocks
-- ------------------------------------------------------------

CREATE TABLE agora_blocks (
  blocker_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_name  text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

COMMENT ON TABLE agora_blocks IS
  'A reader has blocked another: the blocked person''s essays and comments are hidden from the blocker by RLS.';

CREATE OR REPLACE FUNCTION public.agora_blocks_guard()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to block someone';
  END IF;
  NEW.blocker_id := auth.uid();
  NEW.created_at := now();
  IF NEW.blocked_id = NEW.blocker_id THEN
    RAISE EXCEPTION 'You cannot block yourself';
  END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = NEW.blocked_id AND is_admin = true) THEN
    RAISE EXCEPTION 'The editor cannot be blocked';
  END IF;
  NEW.blocked_name := public.agora_display_name(NEW.blocked_id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER agora_blocks_guard
  BEFORE INSERT ON agora_blocks
  FOR EACH ROW EXECUTE FUNCTION public.agora_blocks_guard();

ALTER TABLE agora_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Readers see their own blocks"
  ON agora_blocks FOR SELECT
  USING (blocker_id = auth.uid());

CREATE POLICY "Readers block for themselves"
  ON agora_blocks FOR INSERT
  WITH CHECK (blocker_id = auth.uid());

CREATE POLICY "Readers unblock for themselves"
  ON agora_blocks FOR DELETE
  USING (blocker_id = auth.uid());

-- Everyone the caller has blocked, or nobody for the editor (the review
-- queue must never lose an essay to a block). SECURITY DEFINER and granted
-- to anon so the hiding policies below never depend on the caller's
-- privileges on agora_blocks or profiles; for anon it is simply empty.
CREATE OR REPLACE FUNCTION public.agora_blocked_ids()
RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(b.blocked_id), '{}'::uuid[])
  FROM agora_blocks b
  WHERE b.blocker_id = auth.uid()
    AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true);
$$;

REVOKE ALL ON FUNCTION public.agora_blocked_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.agora_blocked_ids() TO anon, authenticated, service_role;

-- Restrictive, so these sit on top of the existing read policies and change
-- nothing for anyone who has blocked no one. The call is wrapped in a scalar
-- subquery so Postgres evaluates it once per statement, not once per row.
DROP POLICY IF EXISTS "Blocked authors are hidden" ON agora_essays;
CREATE POLICY "Blocked authors are hidden" ON agora_essays AS RESTRICTIVE
  FOR SELECT
  USING (NOT (author_id = ANY (COALESCE((SELECT public.agora_blocked_ids()), '{}'::uuid[]))));

DROP POLICY IF EXISTS "Blocked authors are hidden" ON agora_comments;
CREATE POLICY "Blocked authors are hidden" ON agora_comments AS RESTRICTIVE
  FOR SELECT
  USING (NOT (user_id = ANY (COALESCE((SELECT public.agora_blocked_ids()), '{}'::uuid[]))));

-- ------------------------------------------------------------
-- Reports
-- ------------------------------------------------------------

CREATE TABLE agora_reports (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id       uuid REFERENCES profiles(id) ON DELETE SET NULL,
  target            text NOT NULL CHECK (target IN ('essay', 'comment')),
  essay_id          uuid REFERENCES agora_essays(id) ON DELETE SET NULL,
  comment_id        uuid REFERENCES agora_comments(id) ON DELETE SET NULL,
  -- Snapshotted at report time so the report survives a takedown.
  reported_user_id  uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reported_name     text,
  essay_title       text,
  excerpt           text,
  reason            text NOT NULL CHECK (reason IN (
                      'spam', 'harassment', 'hate', 'sexual', 'violence', 'self_harm', 'other')),
  details           text CHECK (details IS NULL OR char_length(details) <= 1000),
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'removed', 'dismissed')),
  resolution_note   text,
  reviewed_by       uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE agora_reports IS
  'A reader''s report of an Agora essay or comment. The editor reviews open reports on the review desk; status records what was done.';

CREATE INDEX agora_reports_open_idx ON agora_reports (created_at) WHERE status = 'open';
CREATE INDEX agora_reports_essay_idx ON agora_reports (essay_id);
CREATE INDEX agora_reports_comment_idx ON agora_reports (comment_id);
-- One open report per reader per thing. A second tap is not a second report.
CREATE UNIQUE INDEX agora_reports_one_open_essay
  ON agora_reports (reporter_id, essay_id)
  WHERE status = 'open' AND target = 'essay' AND essay_id IS NOT NULL;
CREATE UNIQUE INDEX agora_reports_one_open_comment
  ON agora_reports (reporter_id, comment_id)
  WHERE status = 'open' AND target = 'comment' AND comment_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.agora_reports_guard()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e agora_essays%ROWTYPE;
  c agora_comments%ROWTYPE;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Sign in to report';
    END IF;
    NEW.reporter_id := auth.uid();
    NEW.status := 'open';
    NEW.resolution_note := NULL;
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.created_at := now();
    NEW.details := NULLIF(trim(NEW.details), '');

    IF NEW.target = 'comment' THEN
      SELECT * INTO c FROM agora_comments WHERE id = NEW.comment_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'That comment is not in the Agora';
      END IF;
      SELECT * INTO e FROM agora_essays WHERE id = c.essay_id AND status = 'published';
      IF NOT FOUND THEN
        RAISE EXCEPTION 'That comment is not in the Agora';
      END IF;
      NEW.essay_id := c.essay_id;
      NEW.reported_user_id := c.user_id;
      NEW.reported_name := c.author_name;
      NEW.excerpt := left(c.body, 1000);
    ELSE
      SELECT * INTO e FROM agora_essays WHERE id = NEW.essay_id AND status = 'published';
      IF NOT FOUND THEN
        RAISE EXCEPTION 'That essay is not in the Agora';
      END IF;
      NEW.comment_id := NULL;
      NEW.reported_user_id := e.author_id;
      NEW.reported_name := e.author_name;
      NEW.excerpt := left(e.body, 1000);
    END IF;
    NEW.essay_title := e.title;

    IF NEW.reported_user_id = auth.uid() THEN
      RAISE EXCEPTION 'You cannot report your own writing';
    END IF;
  ELSE
    -- Only the editor updates (RLS). What was reported never changes; only
    -- the outcome does, and the trigger stamps who decided and when.
    NEW.id := OLD.id;
    NEW.reporter_id := OLD.reporter_id;
    NEW.target := OLD.target;
    NEW.reported_user_id := OLD.reported_user_id;
    NEW.reported_name := OLD.reported_name;
    NEW.essay_title := OLD.essay_title;
    NEW.excerpt := OLD.excerpt;
    NEW.reason := OLD.reason;
    NEW.details := OLD.details;
    NEW.created_at := OLD.created_at;
    -- essay_id / comment_id may only fall to NULL (the ON DELETE SET NULL
    -- cascade from a takedown); never repoint a report at something else.
    IF NEW.essay_id IS NOT NULL AND NEW.essay_id IS DISTINCT FROM OLD.essay_id THEN
      NEW.essay_id := OLD.essay_id;
    END IF;
    IF NEW.comment_id IS NOT NULL AND NEW.comment_id IS DISTINCT FROM OLD.comment_id THEN
      NEW.comment_id := OLD.comment_id;
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      NEW.reviewed_by := auth.uid();
      NEW.reviewed_at := now();
    ELSE
      NEW.reviewed_by := OLD.reviewed_by;
      NEW.reviewed_at := OLD.reviewed_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER agora_reports_guard
  BEFORE INSERT OR UPDATE ON agora_reports
  FOR EACH ROW EXECUTE FUNCTION public.agora_reports_guard();

ALTER TABLE agora_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Readers see their own reports, editor sees all"
  ON agora_reports FOR SELECT
  USING (reporter_id = auth.uid() OR public.agora_is_editor());

CREATE POLICY "Signed-in readers report"
  ON agora_reports FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND reporter_id = auth.uid());

CREATE POLICY "Editor resolves reports"
  ON agora_reports FOR UPDATE
  USING (public.agora_is_editor())
  WITH CHECK (public.agora_is_editor());

-- No DELETE policy: a report is resolved, never erased.
