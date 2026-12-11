# App Store In-App Purchase

Apple rejected 1.4.6 twice under Guideline 3.1.1 (builds 108 and 109, Dec 10
and 11, 2026): Premium unlocked content in the app but could only be bought on
the web. Premium and Pro are now also sold as App Store auto-renewable
subscriptions. An App Store purchase and a Stripe purchase unlock the same
Premium.

## How it works

1. The paywall (`app/paywall.tsx`) loads the App Store products and their
   local prices through expo-iap (StoreKit 2). Plans the App Store does not
   return are hidden; if none load, the paywall falls back to the web
   checkout as before.
2. The purchase carries the member's user id as `appAccountToken`.
3. The app posts the signed transaction to `POST /api/apple/verify` on the
   web app (Bearer JWT). The route checks Apple's signature
   (`@apple/app-store-server-library`, root certificate pinned by SHA-256),
   then writes a `subscriptions` row with `billing_source = 'apple'` and
   `profiles.tier` + `is_premium`, the same columns the Stripe webhook
   writes. Only then does the app finish the transaction.
4. `POST /api/apple/notifications` takes App Store Server Notifications V2
   (renewals, billing retry and grace period, expiry, refunds) and keeps the
   row and the profile in line.
5. Statuses use the Stripe vocabulary, so `subscription_is_entitling()`, the
   upgrade trigger, `expire_manual_grants` and the Costs page read Apple rows
   unchanged: trialing / active / past_due (grace period) entitle; unpaid /
   expired / canceled do not.
6. Losing an Apple or Stripe subscription recomputes the profile from every
   row the member has (`recomputeProfileEntitlement`), so a free week, a
   manual grant or the other store's subscription keeps Premium.
7. One Apple subscription unlocks one Arete account. Restoring on a different
   account is refused with a message.
8. Manage Subscription opens the App Store's subscriptions page for an App
   Store plan, and the web page for a Stripe plan.
9. On the US storefront the paywall keeps "Or subscribe on the web" as a
   second way to pay, opened in Safari.

## Product ids

Must match `lib/appleIapTypes.ts` and `web/src/lib/appleIap.ts`.

| Product id | Plan | Duration | Price |
|---|---|---|---|
| `com.kylejemery.areteapp.arete_monthly` | Arete (Premium) | 1 month | $9.99 |
| `com.kylejemery.areteapp.arete_yearly` | Arete Annual (Premium) | 1 year | $79.99 |
| `com.kylejemery.areteapp.arete_pro_monthly` | Arete Pro | 1 month | $19.99 |

These are the subscriptions Apple approved in August 2026 for the earlier
RevenueCat build, in the "Arete Premium" group (id 22062959): Pro at level 1,
monthly at level 2, yearly at level 3. They were taken off sale when billing
moved to web checkout, and were put back on sale for 1.4.6 rather than making
new ones (product ids can never be reused, and new ones would need review).

## Setup in App Store Connect

1. Finish the Paid Apps Agreement (bank and tax). Subscriptions do not load,
   even in the sandbox, until it is active.
2. The group and the three subscriptions above already exist and are
   approved. Each needs availability turned back on and a description that
   matches the paywall. An introductory offer (for example 1 week free) is optional; the
   paywall reads it from the App Store and words the button and note to match.
3. On the 1.4.6 version page, add the three subscriptions under In-App
   Purchases and Subscriptions. First subscriptions go to review with a build.
4. App Information > App Store Server Notifications: Version 2, with
   `https://app.pursuearete.com/api/apple/notifications` as both the
   Production and the Sandbox URL.
5. App Privacy: add Purchases (purchase history), linked to the user, used
   for app functionality.

## Deploy order

1. Apply `supabase/migrations/20261211212914_apple_in_app_purchase.sql` (applied to production Dec 11 2026).
2. Merge, so Vercel deploys `/api/apple/verify` and `/api/apple/notifications`.
3. A new build: expo-iap is a native module, so this cannot ship as an OTA
   (the fingerprint runtime changes, so no OTA reaches older builds).
4. In TestFlight, with a Sandbox Apple account, on an iPhone and an iPad: buy
   each plan, see Premium unlock, delete and reinstall, Restore Purchases.

## Sandbox

App Review and TestFlight purchase in the sandbox against the production
server, so sandbox purchases unlock Premium by default (recorded with
`apple_environment = 'Sandbox'`). Set `APPLE_IAP_ALLOW_SANDBOX=false` on the
web project to stop that after review.
