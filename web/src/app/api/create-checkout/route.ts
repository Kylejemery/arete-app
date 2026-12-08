import { NextRequest, NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
  requireEnv,
} from '@/lib/supabaseServer'
import { isPaywallSource } from '@/lib/paywall'
import { checkoutTrial, CHECKOUT_IDEMPOTENCY_WINDOW_MS } from '@/lib/checkoutTrial'

export const dynamic = 'force-dynamic'

const FALLBACK_APP_URL = 'https://app.pursuearete.com'

export async function POST(req: NextRequest) {
  try {
    // Authenticate the caller from the Supabase session cookie
    const supabase = await createSupabaseServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // The client sends a plan key; the price ids live in server-only env.
    // A raw priceId is also accepted as long as it matches one of the three.
    const body = await req.json()
    const planPrices: Record<string, string> = {
      monthly: requireEnv('STRIPE_PRICE_MONTHLY'),
      yearly: requireEnv('STRIPE_PRICE_YEARLY'),
      pro: requireEnv('STRIPE_PRICE_PRO'),
    }
    const priceId: string | undefined =
      typeof body.plan === 'string' ? planPrices[body.plan] : undefined
    const resolvedPriceId =
      priceId ??
      (Object.values(planPrices).includes(body.priceId) ? (body.priceId as string) : undefined)
    if (!resolvedPriceId) {
      return NextResponse.json({ error: 'Invalid plan or priceId' }, { status: 400 })
    }
    // Source attribution (retention plan R11): the paywall gate that sent the
    // member here, validated against the closed PaywallSource list, and the
    // plan key. Both ride into Stripe metadata on the session and the
    // subscription, and the webhook copies source into subscription_events.
    const source: string = isPaywallSource(body.source) ? body.source : 'unknown'
    const planKey: string =
      Object.entries(planPrices).find(([, price]) => price === resolvedPriceId)?.[0] ?? 'unknown'

    const stripe = getStripe()
    const admin = createSupabaseAdminClient()

    // Reuse an existing Stripe customer so we never create duplicates
    const { data: existing, error: lookupError } = await admin
      .from('subscriptions')
      .select('id, stripe_customer_id, stripe_subscription_id')
      .eq('user_id', user.id)
      .eq('billing_source', 'stripe')
      .maybeSingle()
    if (lookupError) throw lookupError

    // The trial: 7 days for a first-time subscriber who never had the free
    // Premium week; to the end of the week for one who is in it; none for
    // anyone who subscribed before or has used the week (lib/checkoutTrial).
    // Checkout still collects the card up front, so trials convert
    // automatically unless cancelled.
    const { data: trialProfile, error: trialProfileError } = await admin
      .from('profiles')
      .select('free_week_ends_at')
      .eq('id', user.id)
      .maybeSingle()
    if (trialProfileError) throw trialProfileError
    const trial = checkoutTrial({
      subscribedBefore: !!existing?.stripe_subscription_id,
      freeWeekEndsAt: (trialProfile as { free_week_ends_at?: string | null } | null)?.free_week_ends_at,
    })
    const trialEligible = trial.kind === 'card_trial' || trial.kind === 'free_week'

    let customerId = existing?.stripe_customer_id ?? null

    // A stored id can go stale — most commonly a sandbox customer id left in
    // the row after a test/live mode switch ("No such customer"). Verify it
    // before reuse and fall through to creation if it's gone or deleted.
    if (customerId) {
      try {
        const customer = await stripe.customers.retrieve(customerId)
        if ((customer as { deleted?: boolean }).deleted) customerId = null
      } catch (err) {
        if ((err as { code?: string }).code === 'resource_missing') {
          customerId = null
        } else {
          throw err
        }
      }
    }

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email ?? undefined,
        metadata: { supabase_user_id: user.id },
      })
      customerId = customer.id

      // Persist immediately so a second checkout attempt reuses the customer
      if (existing) {
        const { error } = await admin
          .from('subscriptions')
          .update({ stripe_customer_id: customerId, updated_at: new Date().toISOString() })
          .eq('id', existing.id)
        if (error) throw error
      } else {
        const { error } = await admin.from('subscriptions').insert({
          user_id: user.id,
          stripe_customer_id: customerId,
          billing_source: 'stripe',
        })
        if (error) throw error
      }
    }

    const appUrl = req.headers.get('origin') ?? FALLBACK_APP_URL
    // Idempotency: a double-click or client retry inside the same 10-minute
    // window returns the same session instead of minting duplicates.
    const idempotencyKey = `checkout:${user.id}:${resolvedPriceId}:${Math.floor(Date.now() / CHECKOUT_IDEMPOTENCY_WINDOW_MS)}`
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: resolvedPriceId, quantity: 1 }],
      success_url: `${appUrl}/upgrade?status=success&src=${encodeURIComponent(source)}`,
      cancel_url: `${appUrl}/upgrade?status=cancelled&src=${encodeURIComponent(source)}`,
      client_reference_id: user.id,
      // Stamp the user id on both the session and the subscription so the
      // webhook can resolve the user without a customer lookup
      metadata: { supabase_user_id: user.id, source, plan: planKey },
      subscription_data: {
        metadata: { supabase_user_id: user.id, source, plan: planKey },
        ...trial.subscriptionData,
      },
    },
    { idempotencyKey })

    // Funnel telemetry (R11). Best effort: never fails the checkout.
    const { error: eventError } = await admin.from('product_events').insert({
      user_id: user.id,
      event: 'checkout_started',
      props: { plan: planKey, source, trial_eligible: trialEligible, trial_kind: trial.kind },
      platform: 'web',
    })
    if (eventError) console.error('[/api/create-checkout] checkout_started insert failed:', eventError.message)

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('[/api/create-checkout]', error)
    const message = error instanceof Error ? error.message : 'Checkout failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
