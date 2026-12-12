-- Keep the App Review demo account (demo@pursuearete.com) on the free plan
-- while 1.4.6 is in review, so the reviewer reaches the In-App Purchase
-- paywall.
--
-- Kyle's Dec 12 test purchase on TestFlight build 110 (Sandbox,
-- arete_monthly, original transaction 2000001278641246) was made with his
-- own Apple ID, so the sandbox auto-renew can't be turned off from the
-- device. TestFlight renews about daily, and each DID_RENEW notification (or
-- a restore through /api/apple/verify) would set the row active again and
-- put Premium back on the demo account.
--
-- syncAppleSubscription (web/src/lib/appleIap.ts) treats a transaction that
-- expires before the row's current_period_end as stale: it leaves the row as
-- it is and only re-derives the profile, which stays free because the row is
-- canceled. Moving this one row's period end to 2027-03-01 makes every
-- renewal of this test transaction stale until then. No code change, no
-- deploy, nothing deleted.
--
-- A purchase the reviewer makes with their own sandbox account has a
-- different original transaction, gets its own row, and unlocks Premium as
-- intended. To undo after review, set current_period_end back to
-- '2026-12-13 14:37:18+00'.

update public.subscriptions
   set current_period_end = '2027-03-01 00:00:00+00',
       updated_at = now()
 where user_id = 'e9ff164e-279e-4cfa-ad40-b3f805d58a25'
   and billing_source = 'apple'
   and apple_original_transaction_id = '2000001278641246'
   and status = 'canceled';
