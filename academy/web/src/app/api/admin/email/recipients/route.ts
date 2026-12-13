import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'
import { gmailConfig } from '@/lib/gmail'
import { normalizeTier, type TierKey } from '@/lib/email-format'

export const dynamic = 'force-dynamic'

// Recipient roster for the admin Email tab: every profile with its normalized
// tier, plus Gmail config status and the most recent campaigns. Unlike the
// Usage tab this route is *not* anonymized — the whole point is to pick real
// addresses — so it stays behind the same owner-only gate as every admin API.

export type Recipient = {
  id: string
  email: string
  name: string | null
  tier: TierKey
  rawTier: string | null
  isAdmin: boolean
  isInternal: boolean
  onboarded: boolean
  createdAt: string | null
  // Where a paid tier comes from, so the tab can offer or withhold a grant:
  // 'grant' is a temporary manual row with an expiry (revocable here),
  // 'manual' a permanent one, 'stripe'/'apple' a real subscription.
  premiumSource: 'grant' | 'manual' | 'stripe' | 'apple' | null
  grantExpiresAt: string | null
  // Which tier a temporary grant is for, so a revoked Pro trial reads as Pro
  // in the roster. Null for every other entitlement source.
  grantTier: TierKey | null
  // Sticky "do not email": the member asked to be taken off the list. The
  // tab can't select them and the send route refuses them regardless.
  optOut: boolean
  optOutAt: string | null
  // Teens (13-17), under-13 and locked accounts. The send route refuses them
  // (Run B, Part B5), so the tab shows them greyed out and never selects them.
  ageBlocked: boolean
  // The iOS build the member last opened the app on, so the tab can pick
  // everyone stuck on an old build (null when they never opened the app).
  lastAppBuild: number | null
}

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.email !== process.env.ADMIN_EMAIL) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let admin
  try {
    admin = createAdminClient()
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Admin client unavailable' },
      { status: 500 }
    )
  }

  try {
    // Sweep expired temporary grants first so the roster never shows a
    // Premium that pg_cron hasn't got round to revoking yet. Best-effort: the
    // function arrives with the manual_premium_grants migration.
    try { await admin.rpc('expire_manual_grants') } catch { /* migration not applied */ }

    const [{ data: profiles, error: pErr }, { data: settings }, { data: subs }] = await Promise.all([
      admin.from('profiles')
        .select('id, email, tier, is_premium, is_admin, is_internal, know_thyself_complete, created_at, email_opt_out, email_opt_out_at, age_band, locked_at, last_app_build')
        .order('created_at', { ascending: false }),
      admin.from('user_settings').select('user_id, user_name'),
      admin.from('subscriptions').select('user_id, billing_source, tier, status, current_period_end'),
    ])
    if (pErr) throw pErr

    // Highest-precedence entitlement per user: a real subscription outranks a
    // permanent manual row, which outranks a temporary grant.
    type Src = NonNullable<Recipient['premiumSource']>
    const RANK: Record<Src, number> = { stripe: 3, apple: 3, manual: 2, grant: 1 }
    const source = new Map<string, { src: Src; expiresAt: string | null; tier: TierKey | null }>()
    for (const s of subs ?? []) {
      if (!s.user_id) continue
      let src: Src | null = null
      if (s.billing_source === 'manual') src = s.current_period_end ? 'grant' : 'manual'
      else if ((s.billing_source === 'stripe' || s.billing_source === 'apple') && ['active', 'trialing', 'past_due'].includes(s.status ?? '')) src = s.billing_source
      if (!src) continue
      const prev = source.get(s.user_id)
      if (!prev || RANK[src] > RANK[prev.src]) {
        source.set(s.user_id, {
          src,
          expiresAt: src === 'grant' ? s.current_period_end : null,
          tier: src === 'grant' ? normalizeTier(s.tier, true) : null,
        })
      }
    }

    const names = new Map<string, string>()
    for (const s of settings ?? []) {
      if (s.user_id && typeof s.user_name === 'string' && s.user_name.trim()) {
        names.set(s.user_id, s.user_name.trim())
      }
    }

    const adminEmail = process.env.ADMIN_EMAIL
    const recipients: Recipient[] = (profiles ?? [])
      .filter(p => typeof p.email === 'string' && p.email.includes('@'))
      .map(p => ({
        id: p.id,
        email: p.email,
        name: names.get(p.id) ?? null,
        tier: normalizeTier(p.tier, p.is_premium),
        rawTier: p.tier ?? null,
        isAdmin: !!p.is_admin || p.email === adminEmail,
        isInternal: !!p.is_internal,
        onboarded: !!p.know_thyself_complete,
        createdAt: p.created_at ?? null,
        premiumSource: source.get(p.id)?.src ?? null,
        grantExpiresAt: source.get(p.id)?.expiresAt ?? null,
        grantTier: source.get(p.id)?.tier ?? null,
        optOut: !!p.email_opt_out,
        optOutAt: p.email_opt_out ? (p.email_opt_out_at ?? null) : null,
        ageBlocked: ['under_13', '13_15', '16_17'].includes(p.age_band ?? '') || !!p.locked_at,
        lastAppBuild: typeof p.last_app_build === 'number' ? p.last_app_build : null,
      }))

    // Tier counts are of people who can actually be mailed; the opted-out
    // are counted separately so the tab's quick picks add up.
    const counts: Record<TierKey, number> = { free: 0, premium: 0, pro: 0 }
    let optedOut = 0
    for (const r of recipients) {
      if (r.optOut) optedOut += 1
      else if (!r.ageBlocked) counts[r.tier] += 1
    }

    // Campaign history is best-effort: the table comes from a migration that
    // may not have been applied yet, and its absence shouldn't block sending.
    let campaigns: unknown[] = []
    try {
      const { data } = await admin.from('admin_email_campaigns')
        .select('id, subject, audience, recipient_count, sent_count, failed_count, is_test, created_at')
        .order('created_at', { ascending: false })
        .limit(15)
      campaigns = data ?? []
    } catch { /* table missing — fine */ }

    const cfg = gmailConfig()
    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      gmail: {
        configured: cfg.configured,
        from: cfg.configured ? `${cfg.fromName} <${cfg.user}>` : null,
        replyTo: cfg.replyTo ?? null,
      },
      adminEmail: adminEmail ?? null,
      counts: { ...counts, total: counts.free + counts.premium + counts.pro, optedOut },
      recipients,
      campaigns,
    })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to load recipients' },
      { status: 500 }
    )
  }
}
