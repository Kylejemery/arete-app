import { hasAppleBilledPlan, openAppleSubscriptionSettings } from '@/lib/appleIap';
import { refreshTier } from '@/lib/useSubscription';
import { openWebSignedInExternal } from '@/lib/webHandoff';

/**
 * Manage Subscription, for a member who already pays. An App Store
 * subscription can only be changed or cancelled in the App Store, so it opens
 * Apple's subscriptions page; a web (Stripe) plan opens the web upgrade page
 * in Safari, as before (Guideline 3.1.1: never the in-app browser).
 * Re-reads entitlement afterwards either way.
 */
export async function openManageSubscription(): Promise<void> {
  try {
    if (await hasAppleBilledPlan()) {
      await openAppleSubscriptionSettings();
    } else {
      await openWebSignedInExternal('/upgrade');
    }
  } finally {
    refreshTier();
  }
}
