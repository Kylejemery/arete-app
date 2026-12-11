import { Linking } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type * as ExpoIap from 'expo-iap';
import { supabase } from '@/lib/supabase';
import { refreshTier } from '@/lib/useSubscription';
import { logEvent } from '@/lib/events';
import {
  APPLE_PRODUCT_IDS,
  type ApplePlanKey,
  type AppleProductPrice,
  type ApplePurchaseOutcome,
  type AppleRestoreOutcome,
} from '@/lib/appleIapTypes';

export { APPLE_PRODUCT_IDS } from '@/lib/appleIapTypes';
export type { ApplePlanKey, AppleProductPrice, ApplePurchaseOutcome, AppleRestoreOutcome };

// ─── App Store subscriptions (StoreKit 2, through expo-iap) ───────────────────
//
// App Review rejected 1.4.6 twice under Guideline 3.1.1: Premium could only
// be bought on the web. The paywall now sells the same plans as App Store
// auto-renewable subscriptions. A purchase unlocks nothing on the phone by
// itself: the signed transaction goes to the web app's /api/apple/verify,
// which checks Apple's signature and writes the same subscriptions row and
// profiles.tier the Stripe webhook writes. The app then re-reads the tier
// (refreshTier), exactly as it does after a web checkout.
//
// The member's user id rides in every purchase as appAccountToken, so the
// server knows whose purchase it is and one Apple subscription cannot unlock
// two Arete accounts.
//
// A transaction is finished only after the server has answered for it. If
// the app is offline or killed mid-purchase, StoreKit hands the transaction
// back on the next launch (startAppleIap installs the listener at launch) and
// it is verified then.

const WEB_ORIGIN = 'https://app.pursuearete.com';
const PRODUCT_IDS = Object.values(APPLE_PRODUCT_IDS);
const PLAN_FOR_PRODUCT = new Map<string, ApplePlanKey>(
  (Object.entries(APPLE_PRODUCT_IDS) as [ApplePlanKey, string][]).map(([plan, id]) => [id, plan])
);

// expo-iap loads its native module on import. Builds made before it was added
// (and the web bundle) have no such module, so only require it when the
// module is really there.
let iapModule: typeof ExpoIap | null | undefined;
function iap(): typeof ExpoIap | null {
  if (iapModule === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    iapModule = requireOptionalNativeModule('ExpoIap') ? (require('expo-iap') as typeof ExpoIap) : null;
  }
  return iapModule;
}

export function isAppleIapAvailable(): boolean {
  return iap() !== null;
}

// ─── Connection and the transaction listener ─────────────────────────────────

type Waiter = (outcome: ApplePurchaseOutcome) => void;
const waiters = new Map<string, Waiter>(); // productId → the purchase on screen

let connecting: Promise<boolean> | null = null;

/** Connect to the App Store and start listening for transactions. Safe to call often. */
export function startAppleIap(): Promise<boolean> {
  const mod = iap();
  if (!mod) return Promise.resolve(false);
  if (connecting) return connecting;
  connecting = mod
    .initConnection()
    .then(ok => {
      if (!ok) {
        connecting = null;
        return false;
      }
      mod.purchaseUpdatedListener(purchase => {
        handlePurchase(purchase).catch(() => { /* reported inside */ });
      });
      mod.purchaseErrorListener(error => handlePurchaseError(error));
      return true;
    })
    .catch(() => {
      connecting = null;
      return false;
    });
  return connecting;
}

function settle(productId: string | null | undefined, outcome: ApplePurchaseOutcome) {
  if (!productId) return;
  const waiter = waiters.get(productId);
  if (!waiter) return;
  waiters.delete(productId);
  waiter(outcome);
}

type VerifyResult =
  | { ok: true; tier: 'premium' | 'pro' | 'free' }
  | { ok: false; error: string; final: boolean };

/** Send a signed transaction to the server, which grants Premium if it checks out. */
async function verifyWithServer(signedTransaction: string): Promise<VerifyResult> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { ok: false, error: 'not_signed_in', final: false };
  try {
    const res = await fetch(`${WEB_ORIGIN}/api/apple/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ signedTransaction }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, tier: json?.tier ?? 'free' };
    // 4xx is the server's considered answer about this transaction; 5xx and
    // 401 are worth trying again on the next launch.
    const final = res.status >= 400 && res.status < 500 && res.status !== 401;
    return { ok: false, error: String(json?.error ?? `http_${res.status}`), final };
  } catch {
    return { ok: false, error: 'network', final: false };
  }
}

async function handlePurchase(purchase: ExpoIap.Purchase) {
  const mod = iap();
  if (!mod || !PLAN_FOR_PRODUCT.has(purchase.productId)) return;
  if (purchase.purchaseState === 'pending') {
    settle(purchase.productId, { kind: 'pending' });
    return;
  }
  const jws = purchase.purchaseToken;
  if (!jws) {
    settle(purchase.productId, { kind: 'error', message: 'The App Store did not return the purchase.' });
    return;
  }

  const result = await verifyWithServer(jws);
  if (result.ok || result.final) {
    // Verified, or refused for good (another account, unknown product):
    // either way StoreKit should stop handing it back.
    await mod.finishTransaction({ purchase, isConsumable: false }).catch(() => {});
  }
  await refreshTier();

  if (result.ok) {
    logEvent('apple_purchase_verified', { plan: PLAN_FOR_PRODUCT.get(purchase.productId) ?? null, tier: result.tier });
    settle(purchase.productId, { kind: 'unlocked', tier: result.tier });
  } else if (result.error === 'linked_to_other_account') {
    settle(purchase.productId, { kind: 'linked_to_other_account' });
  } else {
    logEvent('apple_purchase_unverified', { error: result.error });
    settle(purchase.productId, {
      kind: 'error',
      message: result.final
        ? 'The App Store purchase could not be confirmed. Nothing more will be charged; try Restore Purchases, or write to us.'
        : 'Your purchase went through, and Premium will unlock as soon as Arete can reach the server. Keep the app open or try Restore Purchases in a moment.',
    });
  }
}

function handlePurchaseError(error: { code?: string; productId?: string | null; message?: string }) {
  const cancelled = error.code === 'user-cancelled';
  const productId = error.productId ?? null;
  const outcome: ApplePurchaseOutcome = cancelled
    ? { kind: 'cancelled' }
    : { kind: 'error', message: error.message || 'The App Store could not complete the purchase.' };
  if (productId) settle(productId, outcome);
  else for (const id of [...waiters.keys()]) settle(id, outcome);
}

// ─── What the paywall calls ──────────────────────────────────────────────────

const PERIOD_WORD: Record<string, string> = { day: 'day', week: 'week', month: 'month', year: 'year' };

/** Localized prices for the plans the App Store knows about. Empty if none. */
export async function getApplePrices(): Promise<AppleProductPrice[]> {
  const mod = iap();
  if (!mod || !(await startAppleIap())) return [];
  try {
    const products = (await mod.fetchProducts({ skus: PRODUCT_IDS, type: 'subs' })) ?? [];
    const prices: AppleProductPrice[] = [];
    for (const p of products) {
      const plan = PLAN_FOR_PRODUCT.get(p.id);
      if (!plan) continue;
      let introOffer: string | null = null;
      if ('introductoryPricePaymentModeIOS' in p && p.introductoryPricePaymentModeIOS === 'free-trial') {
        const n = Number(p.introductoryPriceNumberOfPeriodsIOS ?? '1') || 1;
        const unit = PERIOD_WORD[p.introductoryPriceSubscriptionPeriodIOS ?? ''] ?? null;
        if (unit) introOffer = `${n} ${unit}${n === 1 ? '' : 's'} free`;
      }
      prices.push({ plan, productId: p.id, displayPrice: p.displayPrice, introOffer });
    }
    return prices;
  } catch {
    return [];
  }
}

/** Buy a plan through the App Store. Resolves once the server has answered. */
export async function buyAppleSubscription(plan: ApplePlanKey): Promise<ApplePurchaseOutcome> {
  const mod = iap();
  if (!mod || !(await startAppleIap())) return { kind: 'unavailable' };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { kind: 'error', message: 'Sign in to subscribe.' };

  const productId = APPLE_PRODUCT_IDS[plan];
  const outcome = new Promise<ApplePurchaseOutcome>(resolve => {
    settle(productId, { kind: 'cancelled' }); // a stale waiter from an earlier tap
    waiters.set(productId, resolve);
  });
  try {
    await mod.requestPurchase({
      request: { apple: { sku: productId, appAccountToken: user.id } },
      type: 'subs',
    });
  } catch (e) {
    settle(productId, {
      kind: 'error',
      message: e instanceof Error && e.message ? e.message : 'The App Store could not start the purchase.',
    });
  }
  return outcome;
}

/** Restore Purchases: re-verify every active App Store subscription on this Apple ID. */
export async function restoreAppleSubscriptions(): Promise<AppleRestoreOutcome> {
  const mod = iap();
  if (!mod || !(await startAppleIap())) return { kind: 'unavailable' };
  try {
    await mod.restorePurchases();
    const purchases = (await mod.getAvailablePurchases({ onlyIncludeActiveItemsIOS: true }))
      .filter(p => PLAN_FOR_PRODUCT.has(p.productId) && p.purchaseToken);
    if (purchases.length === 0) return { kind: 'nothing_to_restore' };

    let best: 'premium' | 'pro' | 'free' = 'free';
    let linkedElsewhere = false;
    let lastError: string | null = null;
    for (const p of purchases) {
      const result = await verifyWithServer(p.purchaseToken as string);
      if (result.ok) {
        if (result.tier === 'pro' || (result.tier === 'premium' && best === 'free')) best = result.tier;
        await mod.finishTransaction({ purchase: p, isConsumable: false }).catch(() => {});
      } else if (result.error === 'linked_to_other_account') {
        linkedElsewhere = true;
      } else {
        lastError = result.error;
      }
    }
    await refreshTier();
    logEvent('apple_restore', { found: purchases.length, tier: best, linked_elsewhere: linkedElsewhere });
    if (best !== 'free') return { kind: 'restored', tier: best };
    if (linkedElsewhere) return { kind: 'linked_to_other_account' };
    if (lastError) return { kind: 'error', message: 'Your subscription could not be confirmed just now. Try again in a moment.' };
    return { kind: 'nothing_to_restore' };
  } catch (e) {
    return { kind: 'error', message: e instanceof Error && e.message ? e.message : 'Restore did not finish.' };
  }
}

/** The App Store's own page for managing or cancelling a subscription. */
export async function openAppleSubscriptionSettings(): Promise<void> {
  const mod = iap();
  try {
    if (mod) {
      await mod.deepLinkToSubscriptions({});
      return;
    }
  } catch { /* fall through to the web page */ }
  await Linking.openURL('https://apps.apple.com/account/subscriptions').catch(() => {});
}

/**
 * Whether the member's paid plan is billed by the App Store, so Manage
 * Subscription opens Apple's page instead of the web (a Stripe portal cannot
 * cancel an App Store subscription).
 */
export async function hasAppleBilledPlan(): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase
    .from('subscriptions')
    .select('billing_source, status')
    .eq('user_id', user.id);
  const rows = data ?? [];
  const entitling = (r: { billing_source: string; status: string | null }) =>
    ['active', 'trialing', 'past_due'].includes(r.status ?? '');
  const apple = rows.some(r => r.billing_source === 'apple' && entitling(r));
  const stripe = rows.some(r => r.billing_source === 'stripe' && entitling(r));
  return apple && !stripe;
}
