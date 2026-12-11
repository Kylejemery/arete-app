import { createHash } from 'crypto'
import {
  Environment,
  OfferDiscountType,
  SignedDataVerifier,
  type JWSRenewalInfoDecodedPayload,
  type JWSTransactionDecodedPayload,
} from '@apple/app-store-server-library'
import type { SupabaseClient } from '@supabase/supabase-js'

// ─── Apple In-App Purchase: the server half ──────────────────────────────────
//
// App Review rejected 1.4.6 twice under Guideline 3.1.1 because Premium could
// only be bought on the web. The app now sells the same plans as App Store
// auto-renewable subscriptions (lib/appleIap.ios.ts in the app). This file is
// what turns an Apple purchase into the same Premium a Stripe purchase gives:
// a subscriptions row with billing_source 'apple', and profiles.tier +
// is_premium written exactly as the Stripe webhook writes them.
//
// Two ways in, both verified here before anything is written:
//   • /api/apple/verify — the app posts the signed transaction (StoreKit 2
//     JWS) right after a purchase or a restore, with the member's JWT.
//   • /api/apple/notifications — App Store Server Notifications V2: renewals,
//     billing problems, expiry, refunds. Keeps the row true after the app has
//     closed.
//
// Nothing here needs a secret. Verifying a signed transaction only needs
// Apple's public root certificate, fetched from apple.com on first use and
// pinned by its SHA-256 fingerprint below.

export const APPLE_BUNDLE_ID = 'com.kylejemery.areteapp'
// The app's Apple ID in App Store Connect (eas.json submit.ascAppId).
// SignedDataVerifier requires it for production transactions.
export const APPLE_APP_APPLE_ID = 6762371595

export type ApplePlan = 'monthly' | 'yearly' | 'pro'

// App Store product id → Arete tier and plan key. Must match the app's
// lib/appleIap.ios.ts and the products in App Store Connect. There is no
// package shared by both builds, so change both files together. The plan key
// is the same vocabulary the Stripe webhook writes to subscription_events,
// so the Costs page counts App Store members by plan without a change.
export const APPLE_PRODUCTS: Record<string, { tier: 'premium' | 'pro'; plan: ApplePlan }> = {
  'com.kylejemery.areteapp.arete_monthly': { tier: 'premium', plan: 'monthly' },
  'com.kylejemery.areteapp.arete_yearly': { tier: 'premium', plan: 'yearly' },
  'com.kylejemery.areteapp.arete_pro_monthly': { tier: 'pro', plan: 'pro' },
}

// ─── Apple's root certificate ────────────────────────────────────────────────

// Apple Root CA - G3, as published at apple.com/certificateauthority. The
// fingerprint is the trust anchor: whatever bytes arrive (from apple.com or
// from APPLE_ROOT_CA_G3_BASE64) are used only if they hash to this.
const APPLE_ROOT_CA_G3_URL = 'https://www.apple.com/certificateauthority/AppleRootCA-G3.cer'
const APPLE_ROOT_CA_G3_SHA256 =
  '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179'

let rootsPromise: Promise<Buffer[]> | null = null

async function loadAppleRoots(): Promise<Buffer[]> {
  // Optional: the public certificate itself, base64 of the .cer file, for a
  // deployment that cannot reach apple.com. It is not a secret.
  const fromEnv = process.env.APPLE_ROOT_CA_G3_BASE64
  let der: Buffer
  if (fromEnv) {
    der = Buffer.from(fromEnv, 'base64')
  } else {
    const res = await fetch(APPLE_ROOT_CA_G3_URL)
    if (!res.ok) throw new Error(`Apple root certificate fetch failed: HTTP ${res.status}`)
    der = Buffer.from(await res.arrayBuffer())
  }
  const fingerprint = createHash('sha256').update(der).digest('hex')
  if (fingerprint !== APPLE_ROOT_CA_G3_SHA256) {
    throw new Error(`Apple root certificate fingerprint mismatch (${fingerprint})`)
  }
  return [der]
}

function appleRoots(): Promise<Buffer[]> {
  if (!rootsPromise) {
    rootsPromise = loadAppleRoots().catch(err => {
      rootsPromise = null // try again on the next request
      throw err
    })
  }
  return rootsPromise
}

// ─── Verifying what the app and Apple send ───────────────────────────────────

export class AppleIapError extends Error {
  constructor(public code: string, message: string, public httpStatus = 400) {
    super(message)
  }
}

// App Review and TestFlight buy in the sandbox, against the production
// server, so sandbox purchases have to unlock Premium here or the reviewer
// sees a purchase that does nothing. Sandbox purchases are free, which means
// a TestFlight tester can unlock Premium by buying; set
// APPLE_IAP_ALLOW_SANDBOX=false to stop that once review is past.
function sandboxAllowed(): boolean {
  return process.env.APPLE_IAP_ALLOW_SANDBOX !== 'false'
}

/** Read the environment claim of a JWS without trusting it, to pick a verifier. */
function peekEnvironment(jws: string): Environment {
  let claim: unknown
  try {
    const payload = JSON.parse(Buffer.from(jws.split('.')[1] ?? '', 'base64url').toString('utf8'))
    claim = payload?.environment ?? payload?.data?.environment
  } catch {
    throw new AppleIapError('malformed', 'That purchase could not be read.')
  }
  if (claim === Environment.PRODUCTION) return Environment.PRODUCTION
  if (claim === Environment.SANDBOX) {
    if (!sandboxAllowed()) throw new AppleIapError('sandbox_disabled', 'Sandbox purchases are not accepted.')
    return Environment.SANDBOX
  }
  throw new AppleIapError('bad_environment', 'That purchase came from an unsupported environment.')
}

const verifiers = new Map<Environment, SignedDataVerifier>()

async function verifierFor(environment: Environment): Promise<SignedDataVerifier> {
  const cached = verifiers.get(environment)
  if (cached) return cached
  const roots = await appleRoots()
  // Online (OCSP) checks off: the chain is checked against the pinned root
  // and the signature against the leaf. An OCSP outage would otherwise fail
  // every purchase.
  const verifier = new SignedDataVerifier(
    roots,
    false,
    environment,
    APPLE_BUNDLE_ID,
    environment === Environment.PRODUCTION ? APPLE_APP_APPLE_ID : undefined
  )
  verifiers.set(environment, verifier)
  return verifier
}

export async function verifyTransaction(jws: string): Promise<JWSTransactionDecodedPayload> {
  const verifier = await verifierFor(peekEnvironment(jws))
  return verifier.verifyAndDecodeTransaction(jws)
}

export async function verifyRenewalInfo(jws: string): Promise<JWSRenewalInfoDecodedPayload> {
  const verifier = await verifierFor(peekEnvironment(jws))
  return verifier.verifyAndDecodeRenewalInfo(jws)
}

export async function verifyNotification(signedPayload: string) {
  const verifier = await verifierFor(peekEnvironment(signedPayload))
  return verifier.verifyAndDecodeNotification(signedPayload)
}

// ─── Status ──────────────────────────────────────────────────────────────────

// The same status vocabulary as Stripe rows, so subscription_is_entitling(),
// expire_manual_grants and the Costs page read Apple rows with no change:
//   trialing, active, past_due → entitled (past_due = Apple's grace period)
//   unpaid, expired, canceled  → not entitled
export type AppleStatus = 'trialing' | 'active' | 'past_due' | 'unpaid' | 'expired' | 'canceled'

const ENTITLING: ReadonlySet<string> = new Set(['trialing', 'active', 'past_due'])

export function deriveAppleStatus(
  tx: JWSTransactionDecodedPayload,
  renewal?: JWSRenewalInfoDecodedPayload | null,
  notificationType?: string | null,
  now: number = Date.now()
): AppleStatus {
  if (tx.revocationDate) return 'canceled' // refunded or revoked
  if (notificationType === 'REVOKE' || notificationType === 'REFUND') return 'canceled'
  if (notificationType === 'EXPIRED' || notificationType === 'GRACE_PERIOD_EXPIRED') return 'expired'

  const graceEnds = renewal?.gracePeriodExpiresDate ?? null
  if (notificationType === 'DID_FAIL_TO_RENEW') {
    // With a grace period the member keeps Premium while Apple retries the
    // card; without one, Apple's guidance is to stop service.
    return graceEnds && graceEnds > now ? 'past_due' : 'unpaid'
  }

  if (tx.expiresDate && tx.expiresDate > now) {
    return tx.offerDiscountType === OfferDiscountType.FREE_TRIAL ? 'trialing' : 'active'
  }
  if (graceEnds && graceEnds > now) return 'past_due'
  if (renewal?.isInBillingRetryPeriod) return 'unpaid'
  return 'expired'
}

// ─── Writing the subscription and the profile ────────────────────────────────

export interface AppleSyncInput {
  userId: string
  tx: JWSTransactionDecodedPayload
  status: AppleStatus
  /** Unique per event: subscription_events.stripe_event_id holds it (the column predates Apple). */
  eventKey: string
}

export interface AppleSyncResult {
  tier: 'free' | 'premium' | 'pro'
  status: AppleStatus
  stale: boolean
}

/**
 * Bring the user's Apple subscriptions row and profiles premium state in line
 * with a verified transaction. Idempotent, like the Stripe webhook: the row is
 * keyed on Apple's original transaction id, so a purchase, its restore and
 * every renewal notification converge on the same row.
 */
export async function syncAppleSubscription(
  admin: SupabaseClient,
  { userId, tx, status, eventKey }: AppleSyncInput
): Promise<AppleSyncResult> {
  const product = tx.productId ? APPLE_PRODUCTS[tx.productId] : undefined
  if (!product) throw new AppleIapError('unknown_product', `Unknown App Store product ${tx.productId}`)
  if (!tx.originalTransactionId) throw new AppleIapError('malformed', 'Transaction has no original id')

  const periodEnd = tx.expiresDate ? new Date(tx.expiresDate).toISOString() : null

  const { data: existing, error: lookupError } = await admin
    .from('subscriptions')
    .select('id, user_id, status, current_period_end')
    .eq('apple_original_transaction_id', tx.originalTransactionId)
    .maybeSingle()
  if (lookupError) throw lookupError

  // An older transaction of the same subscription (a past renewal, replayed
  // by StoreKit or delivered late) must not roll the row back.
  if (
    existing?.current_period_end &&
    tx.expiresDate &&
    tx.expiresDate < new Date(existing.current_period_end).getTime()
  ) {
    const tier = await recomputeProfileEntitlement(admin, existing.user_id)
    return { tier, status: existing.status as AppleStatus, stale: true }
  }

  const row = {
    user_id: userId,
    billing_source: 'apple',
    status,
    tier: product.tier,
    price_id: tx.productId,
    current_period_end: periodEnd,
    apple_original_transaction_id: tx.originalTransactionId,
    apple_environment: tx.environment ?? null,
    updated_at: new Date().toISOString(),
  }

  if (existing) {
    const { error } = await admin.from('subscriptions').update(row).eq('id', existing.id)
    if (error) throw error
  } else {
    const { error } = await admin.from('subscriptions').insert(row)
    if (error) throw error
  }

  // A subscription that moved to this account (see the verify route) leaves
  // the old account to be recomputed too.
  if (existing && existing.user_id !== userId) {
    await recomputeProfileEntitlement(admin, existing.user_id)
  }

  const statusFrom: string | null = existing?.user_id === userId ? existing.status ?? null : null
  if (statusFrom !== status) await recordStatusChange(admin, userId, statusFrom, status, product.plan, eventKey)

  const tier = await recomputeProfileEntitlement(admin, userId)
  return { tier, status, stale: false }
}

/** Telemetry only, as in the Stripe webhook: logged, never thrown. */
async function recordStatusChange(
  admin: SupabaseClient,
  userId: string,
  statusFrom: string | null,
  statusTo: string,
  plan: ApplePlan,
  eventKey: string
) {
  const { error: historyError } = await admin.from('subscription_events').upsert(
    {
      user_id: userId,
      stripe_event_id: eventKey,
      status_from: statusFrom,
      status_to: statusTo,
      plan,
      source: 'app_store',
    },
    { onConflict: 'stripe_event_id', ignoreDuplicates: true }
  )
  if (historyError) console.error('[apple-iap] subscription_events insert failed:', historyError.message)

  const funnelEvent =
    statusTo === 'trialing' ? 'trial_started'
    : statusTo === 'active' ? 'subscription_activated'
    : ['canceled', 'expired', 'unpaid'].includes(statusTo) ? 'subscription_cancelled'
    : null
  if (funnelEvent) {
    const { error } = await admin.from('product_events').insert({
      user_id: userId,
      event: funnelEvent,
      props: { plan, source: 'app_store', status_from: statusFrom, status_to: statusTo },
      platform: 'apple',
    })
    if (error) console.error(`[apple-iap] ${funnelEvent} insert failed:`, error.message)
  }
}

// Mirrors public.subscription_is_entitling() in
// supabase/migrations/20260925163213_tier_reconciliation.sql. Change both
// together.
function isEntitling(billingSource: string, status: string | null, periodEnd: string | null): boolean {
  if (billingSource === 'stripe' || billingSource === 'apple') return ENTITLING.has(status ?? '')
  if (billingSource === 'manual') {
    return (status ?? 'active') === 'active' && (!periodEnd || new Date(periodEnd).getTime() > Date.now())
  }
  return false
}

/**
 * Re-derive profiles.tier + is_premium from every subscription the user has:
 * Stripe, Apple, and manual grants (the free week included). Pro outranks
 * Premium. An admin profile is only ever raised, never lowered, because the
 * admin's tier is set by hand. Returns the tier the profile now has.
 */
export async function recomputeProfileEntitlement(
  admin: SupabaseClient,
  userId: string
): Promise<'free' | 'premium' | 'pro'> {
  const [{ data: subs, error: subsError }, { data: profile, error: profileError }] = await Promise.all([
    admin.from('subscriptions').select('billing_source, status, tier, current_period_end').eq('user_id', userId),
    admin.from('profiles').select('tier, is_premium, is_admin').eq('id', userId).maybeSingle(),
  ])
  if (subsError) throw subsError
  if (profileError) throw profileError
  if (!profile) return 'free'

  const entitling = (subs ?? []).filter(s => isEntitling(s.billing_source, s.status, s.current_period_end))
  const current = (profile.tier ?? 'free') as 'free' | 'premium' | 'pro'
  const next: 'free' | 'premium' | 'pro' =
    entitling.length === 0 ? 'free' : entitling.some(s => s.tier === 'pro') ? 'pro' : 'premium'

  if (profile.is_admin) {
    const rank = { free: 0, premium: 1, pro: 2 }
    if (rank[next] <= rank[current]) return current
  }
  if (next === current && profile.is_premium === (next !== 'free')) return current

  const { error } = await admin
    .from('profiles')
    .update({ tier: next, is_premium: next !== 'free', updated_at: new Date().toISOString() })
    .eq('id', userId)
  if (error) throw error
  return next
}

export function isEntitlingStatus(status: string): boolean {
  return ENTITLING.has(status)
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The Arete user an Apple transaction was bought for, from appAccountToken. */
export function accountTokenUserId(tx: JWSTransactionDecodedPayload): string | null {
  const token = tx.appAccountToken?.toLowerCase() ?? null
  return token && UUID_RE.test(token) ? token : null
}
