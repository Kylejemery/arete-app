-- ============================================================
-- The Agora: alert the editor when a report comes in.
--
-- Until now a report only showed on the editor's review desk and, after a
-- day, in the nightly audit. The API server now looks every two minutes for
-- reports it has not yet alerted on, emails the editor and pushes to the
-- editor's phone, and stamps alerted_at (server/lib/agora-report-alerts.js).
--
-- alerted_at  When the server sent the alert. NULL means not yet sent. The
--             server claims a row by setting it only where it is still NULL,
--             so a report is alerted on once even if two servers run.
--
-- The guard trigger is replaced to keep alerted_at the server's: a reader
-- cannot pre-set it on insert, and the editor's updates leave it alone.
-- Reports that already exist are stamped so the first run sends nothing old.
-- ============================================================

ALTER TABLE agora_reports ADD COLUMN IF NOT EXISTS alerted_at timestamptz;

COMMENT ON COLUMN agora_reports.alerted_at IS
  'When the API server emailed and pushed the editor about this report. NULL until sent.';

UPDATE agora_reports SET alerted_at = created_at WHERE alerted_at IS NULL;

CREATE INDEX IF NOT EXISTS agora_reports_unalerted_idx
  ON agora_reports (created_at) WHERE alerted_at IS NULL;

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
    -- A reader can never mark their own report as already alerted.
    NEW.alerted_at := NULL;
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
    -- alerted_at is the server's (service role, no auth.uid()); the editor
    -- resolving a report from the review desk cannot change it.
    IF auth.uid() IS NOT NULL THEN
      NEW.alerted_at := OLD.alerted_at;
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
