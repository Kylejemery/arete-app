-- Premium first week: a new adult member gets seven days of Premium, with no
-- card, the moment they answer the age question.
--
-- The week rides on the manual grant machinery that already exists: a
-- subscriptions row with billing_source 'manual' and a current_period_end.
-- subscriptions_sync_profile_upgrade lifts profiles.tier and is_premium when
-- the row lands, and the expire-manual-premium-grants cron (every 30 minutes)
-- deletes it and drops the member back to free when the week is over. So
-- every client and the server read the week as ordinary Premium, build 101
-- included, with no change to how entitlement is computed.
--
-- price_id 'free_week' marks the row, so the Costs page counts it as a trial
-- and not a comp. profiles.free_week_ends_at keeps the record after the cron
-- deletes the row: it is what stops a second free week, what the banner
-- reads, and what checkout uses to line the Stripe trial up with the week.
--
-- Who gets it: age band answered 18_plus for the first time, on an account
-- made in the last 24 hours, with nothing already entitling it. Teens never
-- get it (Run B, Part B5). Members who joined before this migration never
-- get it: their accounts are older than a day. The grant runs in its own
-- block, so a failure here never stops set_my_age_band.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS free_week_ends_at timestamptz;

COMMENT ON COLUMN public.profiles.free_week_ends_at IS
  'When the member''s free Premium week ends (or ended). Null means they never had one. Written only by grant_free_week; never client-writable.';

CREATE OR REPLACE FUNCTION public.grant_free_week()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_end timestamptz;
BEGIN
  IF NEW.age_band IS DISTINCT FROM '18_plus'
     OR OLD.age_band IS NOT NULL
     OR NEW.free_week_ends_at IS NOT NULL
     OR NEW.created_at IS NULL
     OR NEW.created_at < now() - interval '24 hours'
     OR coalesce(NEW.tier, 'free') <> 'free'
     OR NEW.is_premium IS TRUE
     OR EXISTS (
       SELECT 1 FROM public.subscriptions s
       WHERE s.user_id = NEW.id
         AND public.subscription_is_entitling(s.billing_source, s.status, s.current_period_end)
     )
  THEN
    RETURN NULL;
  END IF;

  BEGIN
    v_end := now() + interval '7 days';

    INSERT INTO public.subscriptions (user_id, billing_source, tier, status, current_period_end, price_id)
    VALUES (NEW.id, 'manual', 'premium', 'active', v_end, 'free_week');

    UPDATE public.profiles
       SET free_week_ends_at = v_end,
           tier = 'premium',
           is_premium = true,
           updated_at = now()
     WHERE id = NEW.id;

    INSERT INTO public.product_events (user_id, event, props, platform)
    VALUES (NEW.id, 'free_week_started', jsonb_build_object('ends_at', v_end), 'server');
  EXCEPTION WHEN others THEN
    RAISE WARNING 'grant_free_week failed for %: %', NEW.id, SQLERRM;
  END;

  RETURN NULL;
END
$function$;

REVOKE ALL ON FUNCTION public.grant_free_week() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_grant_free_week ON public.profiles;
CREATE TRIGGER profiles_grant_free_week
  AFTER UPDATE OF age_band ON public.profiles
  FOR EACH ROW
  WHEN (OLD.age_band IS NULL AND NEW.age_band = '18_plus')
  EXECUTE FUNCTION public.grant_free_week();
