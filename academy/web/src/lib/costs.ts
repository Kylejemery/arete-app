// Running cost against paying members, for the admin Costs page.
//
// Pure helpers (no I/O) so the arithmetic can be checked on its own:
// which cost applies to a month, who counts as a paying member, what they
// bring in a month, and how many members it takes to break even. The API
// route (app/api/admin/costs) does the reading and calls these.

// List prices, as the upgrade pages show them (web/src/app/upgrade/page.tsx,
// academy/web dashboard/profile). Gross, before Stripe or Apple fees.
export const PRICE = {
  monthly: 9.99,
  yearly: 79.99,
  pro: 19.99,
} as const

export type Plan = 'monthly' | 'yearly' | 'pro' | 'unknown'

// What one member on a plan brings in per month.
export function monthlyValue(plan: Plan): number {
  switch (plan) {
    case 'monthly': return PRICE.monthly
    case 'yearly': return PRICE.yearly / 12
    case 'pro': return PRICE.pro
    // A paying row whose plan can't be read is counted at the monthly
    // Premium price and flagged on the page, rather than left out.
    default: return PRICE.monthly
  }
}

// Services listed even before anything is entered for them, so a missing
// bill shows as missing rather than as $0. Anything else Kyle enters by
// name is listed too.
export const DEFAULT_SERVICES = [
  'Anthropic',
  'OpenAI',
  'Railway',
  'Vercel',
  'Supabase',
  'Expo (EAS)',
  'Apple Developer Program',
  'Resend',
] as const

// Where each default service's number comes from, shown under its name.
export const SERVICE_SOURCE: Record<string, string> = {
  Anthropic: 'Live from the Anthropic cost API when ANTHROPIC_ADMIN_API_KEY is set; otherwise entered by hand from the Claude Console billing page.',
  OpenAI: 'Live from the OpenAI costs API when OPENAI_ADMIN_API_KEY is set; otherwise entered by hand from platform.openai.com usage.',
  Railway: 'Entered by hand from the monthly Railway receipt. The Hobby plan covers every project in the workspace.',
  Vercel: 'Entered by hand. Hobby plan projects have no charges.',
  Supabase: 'Entered by hand from the monthly Supabase invoice. The Pro org also holds Homebase and FamilyTree.',
  'Expo (EAS)': 'Entered by hand from the monthly Expo receipt.',
  'Apple Developer Program': 'Entered by hand: the yearly fee divided by 12.',
  Resend: 'Entered by hand from the Resend billing page (lifecycle and dispatch email).',
}

export type CostRow = {
  id: string
  month: string // YYYY-MM-01
  service: string
  amount_usd: number
  recurring: boolean
  note: string
  updated_at: string
}

export type ResolvedCost = {
  service: string
  amount: number | null
  source: 'live' | 'entered' | 'carried' | 'missing'
  // For a carried row: the month it was entered for.
  fromMonth?: string
  note: string
  entryId?: string
  recurring?: boolean
  liveError?: string
}

export function firstOfMonth(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return firstOfMonth(d)
}

// Which hand-entered amount applies to `month` for each service. The newest
// row at or before the month decides: that month's own row is used as
// entered; an earlier row carries forward only if it is recurring. So a
// newer one-off row stops an older recurring amount from carrying on.
export function resolveEntered(rows: CostRow[], month: string): Map<string, ResolvedCost> {
  const out = new Map<string, ResolvedCost>()
  const decided = new Set<string>()
  const sorted = [...rows]
    .filter(r => r.month <= month)
    .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0))
  for (const r of sorted) {
    if (decided.has(r.service)) continue
    decided.add(r.service)
    if (r.month === month) {
      out.set(r.service, {
        service: r.service, amount: Number(r.amount_usd), source: 'entered',
        note: r.note, entryId: r.id, recurring: r.recurring,
      })
    } else if (r.recurring) {
      out.set(r.service, {
        service: r.service, amount: Number(r.amount_usd), source: 'carried',
        fromMonth: r.month, note: r.note, entryId: r.id, recurring: true,
      })
    }
  }
  return out
}

export type SubRow = {
  user_id: string
  billing_source: string | null
  status: string | null
  price_id: string | null
  tier: string | null
}
export type ProfileFlags = { id: string; is_internal: boolean | null; is_admin: boolean | null }

export type PriceIds = { monthly?: string; yearly?: string; pro?: string }

export type Members = {
  paying: number
  byPlan: Record<Plan, number>
  trialing: number
  comped: number
  excludedInternal: number
  mrr: number
}

const PAYING_STATUSES = new Set(['active', 'past_due'])

function planOf(sub: SubRow, prices: PriceIds, eventPlan: string | undefined): Plan {
  if (sub.price_id) {
    if (sub.price_id === prices.monthly) return 'monthly'
    if (sub.price_id === prices.yearly) return 'yearly'
    if (sub.price_id === prices.pro) return 'pro'
  }
  if (eventPlan === 'monthly' || eventPlan === 'yearly' || eventPlan === 'pro') return eventPlan
  if (sub.tier === 'pro') return 'pro'
  return 'unknown'
}

// Paying = a Stripe or App Store subscription that is active or past due,
// on an account that is neither internal (Kyle, family, test logins) nor the
// admin. Manual grants (friends and family comps) are never paying; trials
// are counted apart until they convert. One person counts once.
export function countMembers(
  subs: SubRow[],
  profiles: ProfileFlags[],
  prices: PriceIds,
  latestEventPlan: Map<string, string>,
): Members {
  const flags = new Map(profiles.map(p => [p.id, p]))
  const byUser = new Map<string, Plan>()
  const trialUsers = new Set<string>()
  const compUsers = new Set<string>()
  const internalUsers = new Set<string>()

  for (const s of subs) {
    const p = flags.get(s.user_id)
    if (!p) continue // orphaned row: the account no longer exists
    const internal = !!(p.is_internal || p.is_admin)
    const source = s.billing_source ?? 'stripe'
    const status = s.status ?? ''

    if (source === 'manual') {
      // The free Premium week is a manual row marked price_id 'free_week'
      // (migration premium_free_week): a trial, not a comp.
      if (!internal && status === 'active') {
        if (s.price_id === 'free_week') trialUsers.add(s.user_id)
        else compUsers.add(s.user_id)
      }
      continue
    }
    if (source !== 'stripe' && source !== 'apple') continue
    if (internal) {
      if (PAYING_STATUSES.has(status) || status === 'trialing') internalUsers.add(s.user_id)
      continue
    }
    if (status === 'trialing') { trialUsers.add(s.user_id); continue }
    if (!PAYING_STATUSES.has(status)) continue

    const plan = planOf(s, prices, latestEventPlan.get(s.user_id))
    const prev = byUser.get(s.user_id)
    if (!prev || monthlyValue(plan) > monthlyValue(prev)) byUser.set(s.user_id, plan)
  }

  const byPlan: Record<Plan, number> = { monthly: 0, yearly: 0, pro: 0, unknown: 0 }
  let mrr = 0
  for (const plan of byUser.values()) {
    byPlan[plan] += 1
    mrr += monthlyValue(plan)
  }
  for (const u of byUser.keys()) { trialUsers.delete(u); compUsers.delete(u) }

  return {
    paying: byUser.size,
    byPlan,
    trialing: trialUsers.size,
    comped: compUsers.size,
    excludedInternal: internalUsers.size,
    mrr: Math.round(mrr * 100) / 100,
  }
}

export type Economics = {
  totalCost: number
  costPerMember: number | null
  revenuePerMember: number
  breakEvenMembers: number
  breakEvenAnnualOnly: number
  shortfall: number // members still needed; 0 when covered
  margin: number // MRR minus cost
}

export function economics(totalCost: number, m: Members): Economics {
  // With nobody paying yet, value a member at the yearly price, the plan
  // most members choose.
  const revenuePerMember = m.paying > 0 ? m.mrr / m.paying : PRICE.yearly / 12
  const breakEvenMembers = totalCost > 0 ? Math.ceil(totalCost / revenuePerMember - 1e-9) : 0
  const breakEvenAnnualOnly = totalCost > 0 ? Math.ceil(totalCost / (PRICE.yearly / 12) - 1e-9) : 0
  return {
    totalCost: Math.round(totalCost * 100) / 100,
    costPerMember: m.paying > 0 ? Math.round((totalCost / m.paying) * 100) / 100 : null,
    revenuePerMember: Math.round(revenuePerMember * 100) / 100,
    breakEvenMembers,
    breakEvenAnnualOnly,
    shortfall: Math.max(0, breakEvenMembers - m.paying),
    margin: Math.round((m.mrr - totalCost) * 100) / 100,
  }
}
