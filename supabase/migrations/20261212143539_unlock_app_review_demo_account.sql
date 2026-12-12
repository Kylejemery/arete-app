-- Unlock the App Review demo account (demo@pursuearete.com) so the 1.4.6
-- reviewer can sign in and reach the new In-App Purchase paywall.
--
-- On 2026-09-28 the account answered the age question with under_13, which
-- locked it (profiles.locked_at) and queued it for deletion. It is Kyle's
-- internal review account, not a child's. It also carried a permanent
-- manual Pro grant, so Settings showed Manage Subscription and the paywall
-- could never open for a reviewer.
--
-- Nothing is deleted. The deletion queue row is cancelled, and the manual
-- grant is cancelled with its period end left null, so expire_manual_grants
-- (which only sweeps rows with a period end) leaves it in place as a record.
-- Setting the band from under_13 to 18_plus does not start the free Premium
-- week: that trigger fires only when the old band is null.

update public.profiles
   set age_band = '18_plus',
       age_band_set_at = now(),
       locked_at = null,
       locked_reason = null,
       tier = 'free',
       is_premium = false,
       updated_at = now()
 where id = 'e9ff164e-279e-4cfa-ad40-b3f805d58a25';

update public.account_deletion_queue
   set status = 'cancelled'
 where user_id = 'e9ff164e-279e-4cfa-ad40-b3f805d58a25'
   and status = 'pending_review';

update public.subscriptions
   set status = 'canceled'
 where user_id = 'e9ff164e-279e-4cfa-ad40-b3f805d58a25'
   and billing_source = 'manual'
   and current_period_end is null
   and status = 'active';
