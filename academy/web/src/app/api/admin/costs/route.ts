import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'
import {
  DEFAULT_SERVICES, SERVICE_SOURCE, PRICE,
  addMonths, countMembers, economics, firstOfMonth, resolveEntered,
  type CostRow, type ProfileFlags, type ResolvedCost, type SubRow,
} from '@/lib/costs'
import { anthropicMonthCost, openaiMonthCost, type LiveResult } from '@/lib/costs-live'

export const dynamic = 'force-dynamic'

// Running cost against paying members, for /admin/costs.
//
// GET    ?month=YYYY-MM   the month's cost by service, paying members, MRR,
//                         cost per member and break-even, plus the last six
//                         months' totals.
// POST   { month, service, amount_usd, recurring, note }  enter or replace a
//                         service's amount for a month.
// DELETE ?id=             remove an entered amount.
//
// Paying members are read live from subscriptions. Anthropic and OpenAI are
// read live when an admin key is set (lib/costs-live.ts); everything else is
// entered by hand into running_costs. Members are counted now, not as of a
// past month: subscriptions keep no history of who paid when.

const MONTH_RE = /^\d{4}-\d{2}$/

async function requireAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return !!user && user.email === process.env.ADMIN_EMAIL
}

function tableMissing(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  return err.code === '42P01' || err.code === 'PGRST205' || /running_costs/.test(err.message ?? '')
}

function applyLive(
  costs: Map<string, ResolvedCost>,
  service: string,
  live: LiveResult | null,
) {
  if (!live) return
  if ('amount' in live) {
    const entered = costs.get(service)
    costs.set(service, {
      service,
      amount: live.amount,
      source: 'live',
      note: entered?.note ?? '',
      entryId: entered?.entryId,
    })
  } else {
    const entered = costs.get(service)
    costs.set(service, {
      ...(entered ?? { service, amount: null, source: 'missing', note: '' }),
      liveError: live.error,
    })
  }
}

export async function GET(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  let admin
  try {
    admin = createAdminClient()
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Admin client unavailable' }, { status: 500 })
  }

  const url = new URL(req.url)
  const param = url.searchParams.get('month')
  const thisMonth = firstOfMonth(new Date())
  const month = param && MONTH_RE.test(param) ? `${param}-01` : thisMonth
  const isCurrent = month === thisMonth

  try {
    const [subsRes, profilesRes, eventsRes, costsRes, anthropic, openai] = await Promise.all([
      admin.from('subscriptions').select('user_id, billing_source, status, price_id, tier'),
      admin.from('profiles').select('id, is_internal, is_admin'),
      admin.from('subscription_events').select('user_id, plan, created_at').order('created_at', { ascending: true }),
      admin.from('running_costs').select('id, month, service, amount_usd, recurring, note, updated_at').lte('month', month),
      anthropicMonthCost(month),
      openaiMonthCost(month),
    ])
    if (subsRes.error) throw new Error(subsRes.error.message)
    if (profilesRes.error) throw new Error(profilesRes.error.message)

    const latestPlan = new Map<string, string>()
    for (const e of eventsRes.data ?? []) {
      if (e.user_id && e.plan) latestPlan.set(e.user_id, e.plan)
    }

    const members = countMembers(
      (subsRes.data ?? []) as SubRow[],
      (profilesRes.data ?? []) as ProfileFlags[],
      {
        monthly: process.env.STRIPE_PRICE_MONTHLY,
        yearly: process.env.STRIPE_PRICE_YEARLY,
        pro: process.env.STRIPE_PRICE_PRO,
      },
      latestPlan,
    )

    const missingTable = tableMissing(costsRes.error)
    if (costsRes.error && !missingTable) throw new Error(costsRes.error.message)
    const rows = ((costsRes.data ?? []) as CostRow[]).map(r => ({ ...r, amount_usd: Number(r.amount_usd) }))

    const costs = resolveEntered(rows, month)
    applyLive(costs, 'Anthropic', anthropic)
    applyLive(costs, 'OpenAI', openai)

    const names = new Set<string>([...DEFAULT_SERVICES, ...costs.keys()])
    const services = [...names].map(name => {
      const c = costs.get(name) ?? { service: name, amount: null, source: 'missing' as const, note: '' }
      return { ...c, how: SERVICE_SOURCE[name] ?? 'Entered by hand.' }
    }).sort((a, b) => (b.amount ?? -1) - (a.amount ?? -1))

    const totalCost = services.reduce((s, c) => s + (c.amount ?? 0), 0)
    const missing = services.filter(s => s.amount === null).map(s => s.service)

    // Six-month trend of the running total (live sources only for this
    // month, to keep the page to two provider calls).
    const trend: { month: string; total: number; missing: number }[] = []
    for (let i = 5; i >= 0; i--) {
      const m = addMonths(month, -i)
      if (m === month) {
        trend.push({ month: m, total: Math.round(totalCost * 100) / 100, missing: missing.length })
        continue
      }
      const r = resolveEntered(rows.filter(x => x.month <= m), m)
      let t = 0
      for (const c of r.values()) t += c.amount ?? 0
      trend.push({ month: m, total: Math.round(t * 100) / 100, missing: [...names].filter(n => !r.has(n)).length })
    }

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      month,
      isCurrent,
      tableMissing: missingTable,
      prices: PRICE,
      members,
      services,
      missing,
      economics: economics(totalCost, members),
      trend,
      liveKeys: {
        anthropic: !!process.env.ANTHROPIC_ADMIN_API_KEY,
        openai: !!process.env.OPENAI_ADMIN_API_KEY,
      },
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Failed to load costs' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  let body: { month?: string; service?: string; amount_usd?: number | string; recurring?: boolean; note?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const month = String(body.month ?? '').slice(0, 7)
  const service = String(body.service ?? '').trim().slice(0, 80)
  const amount = Number(body.amount_usd)
  if (!MONTH_RE.test(month)) return NextResponse.json({ error: 'Pick a month' }, { status: 400 })
  if (!service) return NextResponse.json({ error: 'Name the service' }, { status: 400 })
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) {
    return NextResponse.json({ error: 'Enter an amount in dollars' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin.from('running_costs').upsert({
    month: `${month}-01`,
    service,
    amount_usd: Math.round(amount * 100) / 100,
    recurring: !!body.recurring,
    note: String(body.note ?? '').slice(0, 300),
    updated_at: new Date().toISOString(),
  }, { onConflict: 'month,service' }).select('id').single()
  if (error) {
    const msg = tableMissing(error) ? 'The running_costs table is not in the database yet.' : error.message
    return NextResponse.json({ error: msg }, { status: 500 })
  }
  return NextResponse.json({ ok: true, id: data?.id })
}

export async function DELETE(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const id = new URL(req.url).searchParams.get('id')
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }
  const admin = createAdminClient()
  const { error } = await admin.from('running_costs').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
