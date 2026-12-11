import { NextRequest, NextResponse } from 'next/server'
import { VerificationException, VerificationStatus } from '@apple/app-store-server-library'
import { createSupabaseAdminClient } from '@/lib/supabaseServer'
import {
  APPLE_PRODUCTS,
  AppleIapError,
  accountTokenUserId,
  deriveAppleStatus,
  syncAppleSubscription,
  verifyNotification,
  verifyRenewalInfo,
  verifyTransaction,
} from '@/lib/appleIap'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// App Store Server Notifications, version 2. Set this URL
// (https://app.pursuearete.com/api/apple/notifications) as both the
// Production and the Sandbox server URL in App Store Connect > App
// Information. Apple posts { signedPayload } for every renewal, billing
// problem, expiry, refund and revocation; each one is verified against
// Apple's certificate chain, then the subscription row and profile are
// brought in line exactly as /api/apple/verify does.
//
// Answer 200 once handled (or when there is nothing to do), 500 on a
// transient failure so Apple retries, 400 when the payload fails
// verification (a retry would fail the same way).

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const signedPayload = typeof body?.signedPayload === 'string' ? body.signedPayload : null
  if (!signedPayload) return NextResponse.json({ error: 'missing_payload' }, { status: 400 })

  const admin = createSupabaseAdminClient()

  try {
    const notification = await verifyNotification(signedPayload)
    const type = notification.notificationType ?? null
    const subtype = notification.subtype ?? null
    const data = notification.data

    const tx = data?.signedTransactionInfo ? await verifyTransaction(data.signedTransactionInfo) : null
    const renewal = data?.signedRenewalInfo ? await verifyRenewalInfo(data.signedRenewalInfo) : null

    // Who it belongs to: the account stamped into the purchase, else the
    // account already holding this subscription.
    let userId: string | null = null
    if (tx) {
      const { data: row, error } = await admin
        .from('subscriptions')
        .select('user_id')
        .eq('apple_original_transaction_id', tx.originalTransactionId ?? '')
        .maybeSingle()
      if (error) throw error
      userId = row?.user_id ?? accountTokenUserId(tx)
    }

    let result = 'ignored'
    if (tx && userId && tx.productId && APPLE_PRODUCTS[tx.productId]) {
      const status = deriveAppleStatus(tx, renewal, type)
      const synced = await syncAppleSubscription(admin, {
        userId,
        tx,
        status,
        eventKey: `apple:${notification.notificationUUID}`,
      })
      result = synced.stale ? `stale:${synced.status}` : `${synced.status}:${synced.tier}`
    } else if (tx && !userId) {
      // Not yet linked to an account; the app's verify call links it.
      result = 'unattributed'
    }

    await logNotification(admin, {
      notification_uuid: notification.notificationUUID ?? null,
      notification_type: type,
      subtype,
      environment: data?.environment ?? null,
      original_transaction_id: tx?.originalTransactionId ?? null,
      product_id: tx?.productId ?? null,
      user_id: userId,
      result,
    })

    return NextResponse.json({ received: true })
  } catch (err) {
    if (err instanceof AppleIapError) {
      console.error('[apple-notifications] rejected:', err.code, err.message)
      return NextResponse.json({ error: err.code }, { status: err.httpStatus })
    }
    if (err instanceof VerificationException && err.status !== VerificationStatus.RETRYABLE_VERIFICATION_FAILURE) {
      console.error('[apple-notifications] failed verification:', err.status, err.cause?.message)
      return NextResponse.json({ error: 'verification_failed' }, { status: 400 })
    }
    console.error('[apple-notifications] failed:', err)
    return NextResponse.json({ error: 'server_error' }, { status: 500 })
  }
}

/** Audit trail for review and support. Logged, never thrown. */
async function logNotification(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  row: Record<string, string | null>
) {
  if (!row.notification_uuid) return
  const { error } = await admin
    .from('apple_notifications')
    .upsert({ ...row, processed_at: new Date().toISOString() }, { onConflict: 'notification_uuid' })
  if (error) console.error('[apple-notifications] log insert failed:', error.message)
}
