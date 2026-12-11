-- App Store In-App Purchase (Apple Guideline 3.1.1, 1.4.6 rejected Dec 10
-- and Dec 11 2026): Premium and Pro are now also sold as App Store
-- auto-renewable subscriptions, and an App Store purchase unlocks the same
-- Premium a Stripe one does.
--
-- subscriptions already accepts billing_source 'apple', and every rule that
-- decides entitlement (subscription_is_entitling, the upgrade trigger,
-- expire_manual_grants, the Costs page) already reads Apple rows with the
-- Stripe status vocabulary. What was missing is a stable key for an App Store
-- subscription: Apple's original transaction id, the same across a purchase,
-- its restores and every renewal. web/src/lib/appleIap.ts writes it.
--
-- apple_notifications is an audit log of App Store Server Notifications V2
-- (web/src/app/api/apple/notifications), for review and support. IDs and
-- types only, no receipts. Service role only.

begin;

alter table public.subscriptions
  add column if not exists apple_original_transaction_id text,
  add column if not exists apple_environment text;

alter table public.subscriptions
  drop constraint if exists subscriptions_apple_environment_check;
alter table public.subscriptions
  add constraint subscriptions_apple_environment_check
  check (apple_environment is null or apple_environment in ('Production', 'Sandbox'));

-- One row per App Store subscription; the verify route and the notification
-- route both look rows up by it.
create unique index if not exists subscriptions_apple_original_tx_unique
  on public.subscriptions (apple_original_transaction_id)
  where apple_original_transaction_id is not null;

comment on column public.subscriptions.apple_original_transaction_id is
  'App Store originalTransactionId for billing_source = apple. Stable across purchase, restore and renewals.';
comment on column public.subscriptions.apple_environment is
  'App Store environment the subscription was bought in: Production, or Sandbox (TestFlight and App Review).';

create table if not exists public.apple_notifications (
  notification_uuid text primary key,
  notification_type text,
  subtype text,
  environment text,
  original_transaction_id text,
  product_id text,
  user_id uuid references auth.users(id) on delete set null,
  result text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists apple_notifications_original_tx_idx
  on public.apple_notifications (original_transaction_id);

alter table public.apple_notifications enable row level security;
-- No policies: written and read by the service role only.
revoke all on public.apple_notifications from anon, authenticated;

commit;
