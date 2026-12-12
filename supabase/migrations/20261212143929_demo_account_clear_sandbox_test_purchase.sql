-- Take Premium off the App Review demo account again after Kyle's sandbox
-- test purchase on build 110 (Dec 12 2026), so the 1.4.6 reviewer sees the
-- In-App Purchase paywall when they sign in.
--
-- The test bought com.kylejemery.areteapp.arete_monthly in the Sandbox
-- environment. The row is kept and marked canceled; the profile goes back to
-- free, as recomputeProfileEntitlement would derive it. A later sandbox
-- renewal notification for the same transaction would set the row active
-- again, so the sandbox subscription has to be turned off on the device.

update public.subscriptions
   set status = 'canceled',
       updated_at = now()
 where user_id = 'e9ff164e-279e-4cfa-ad40-b3f805d58a25'
   and billing_source = 'apple'
   and apple_environment = 'Sandbox'
   and status = 'active';

update public.profiles
   set tier = 'free',
       is_premium = false,
       updated_at = now()
 where id = 'e9ff164e-279e-4cfa-ad40-b3f805d58a25';
