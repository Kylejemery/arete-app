import { NextRequest, NextResponse } from 'next/server'
import { VerificationException } from '@apple/app-store-server-library'
import { createSupabaseAdminClient } from '@/lib/supabaseServer'
import {
  APPLE_PRODUCTS,
  AppleIapError,
  accountTokenUserId,
  deriveAppleStatus,
  syncAppleSubscription,
  verifyTransaction,
} from '@/lib/appleIap'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// The app posts here right after an App Store purchase or a restore, with the
// signed transaction StoreKit 2 handed it (lib/appleIap.ios.ts). Identity is
// the Bearer JWT only, as in /api/auth/handoff and /api/delete-account. The
// transaction is verified against Apple's certificate chain before anything
// is written; the client never says what tier it bought.
//
// One Apple subscription unlocks one Arete account. The app stamps the
// member's user id into the purchase (appAccountToken), so a restore on a
// different Arete account is refused rather than unlocking a second account
// with one subscription. A purchase that carries no token (an offer code, or
// a purchase started from the App Store page) goes to whoever verifies it
// first.

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization') ?? ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null
  if (!token) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 })

  const admin = createSupabaseAdminClient()
  const {
    data: { user },
    error: authError,
  } = await admin.auth.getUser(token)
  if (authError || !user) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const signedTransaction = typeof body?.signedTransaction === 'string' ? body.signedTransaction : null
  if (!signedTransaction) return NextResponse.json({ error: 'missing_transaction' }, { status: 400 })

  try {
    const tx = await verifyTransaction(signedTransaction)
    if (!tx.productId || !APPLE_PRODUCTS[tx.productId]) {
      return NextResponse.json({ error: 'unknown_product' }, { status: 400 })
    }

    // Whose purchase is this?
    const tokenUser = accountTokenUserId(tx)
    if (tokenUser && tokenUser !== user.id && (await userExists(admin, tokenUser))) {
      return NextResponse.json({ error: 'linked_to_other_account' }, { status: 409 })
    }
    const { data: owner, error: ownerError } = await admin
      .from('subscriptions')
      .select('user_id')
      .eq('apple_original_transaction_id', tx.originalTransactionId ?? '')
      .maybeSingle()
    if (ownerError) throw ownerError
    if (owner && owner.user_id !== user.id && (await userExists(admin, owner.user_id))) {
      // The row's owner is the account the token named, or the account that
      // verified a token-less purchase first. Either way, not this one.
      if (!tokenUser || tokenUser !== user.id) {
        return NextResponse.json({ error: 'linked_to_other_account' }, { status: 409 })
      }
    }

    const status = deriveAppleStatus(tx)
    const result = await syncAppleSubscription(admin, {
      userId: user.id,
      tx,
      status,
      eventKey: `apple-verify:${tx.transactionId}:${status}`,
    })
    return NextResponse.json({
      tier: result.tier,
      status: result.status,
      expiresAt: tx.expiresDate ? new Date(tx.expiresDate).toISOString() : null,
    })
  } catch (err) {
    if (err instanceof AppleIapError) {
      return NextResponse.json({ error: err.code }, { status: err.httpStatus })
    }
    if (err instanceof VerificationException) {
      console.error('[apple-verify] transaction failed verification:', err.status, err.cause?.message)
      return NextResponse.json({ error: 'verification_failed' }, { status: 400 })
    }
    console.error('[apple-verify] failed:', err)
    return NextResponse.json({ error: 'server_error' }, { status: 500 })
  }
}

async function userExists(admin: ReturnType<typeof createSupabaseAdminClient>, id: string) {
  const { data, error } = await admin.auth.admin.getUserById(id)
  return !error && !!data?.user
}
