// App Store purchases exist only on iOS; lib/appleIap.ios.ts is the real
// implementation. On web and Android the paywall keeps its web checkout.
import type {
  ApplePlanKey,
  AppleProductPrice,
  ApplePurchaseOutcome,
  AppleRestoreOutcome,
} from '@/lib/appleIapTypes';

export { APPLE_PRODUCT_IDS } from '@/lib/appleIapTypes';
export type { ApplePlanKey, AppleProductPrice, ApplePurchaseOutcome, AppleRestoreOutcome };

export function isAppleIapAvailable(): boolean {
  return false;
}

export async function startAppleIap(): Promise<boolean> {
  return false;
}

export async function getApplePrices(): Promise<AppleProductPrice[]> {
  return [];
}

export async function buyAppleSubscription(_plan: ApplePlanKey): Promise<ApplePurchaseOutcome> {
  return { kind: 'unavailable' };
}

export async function restoreAppleSubscriptions(): Promise<AppleRestoreOutcome> {
  return { kind: 'unavailable' };
}

export async function openAppleSubscriptionSettings(): Promise<void> {}

/** Whether the member's paid plan is billed by the App Store. */
export async function hasAppleBilledPlan(): Promise<boolean> {
  return false;
}
