// Shared shape of lib/appleIap (iOS) and its stub (every other platform).

/** The paywall's plan keys, the same ones it already used for the web link. */
export type ApplePlanKey = 'premium_monthly' | 'premium_yearly' | 'pro_monthly';

// App Store product ids. They must match the auto-renewable subscriptions in
// App Store Connect (one subscription group) and APPLE_PRODUCTS in
// web/src/lib/appleIap.ts, which turns a verified purchase into a tier. There
// is no package shared by both builds, so change both files together.
export const APPLE_PRODUCT_IDS: Record<ApplePlanKey, string> = {
  premium_monthly: 'com.kylejemery.areteapp.arete_monthly',
  premium_yearly: 'com.kylejemery.areteapp.arete_yearly',
  pro_monthly: 'com.kylejemery.areteapp.arete_pro_monthly',
};

/** What the App Store says a plan costs, in the member's own currency. */
export interface AppleProductPrice {
  plan: ApplePlanKey;
  productId: string;
  displayPrice: string;
  /** e.g. "1 week free", when the member is offered an introductory trial. */
  introOffer: string | null;
}

export type ApplePurchaseOutcome =
  | { kind: 'unlocked'; tier: 'premium' | 'pro' | 'free' }
  | { kind: 'cancelled' }
  | { kind: 'pending' } // Ask to Buy, or a payment awaiting approval
  | { kind: 'linked_to_other_account' }
  | { kind: 'unavailable' }
  | { kind: 'error'; message: string };

export type AppleRestoreOutcome =
  | { kind: 'restored'; tier: 'premium' | 'pro' | 'free' }
  | { kind: 'nothing_to_restore' }
  | { kind: 'linked_to_other_account' }
  | { kind: 'unavailable' }
  | { kind: 'error'; message: string };
