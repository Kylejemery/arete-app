import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'

export const dynamic = 'force-dynamic'

// The Stoic week quiz funnel for the admin console: how many browsers opened,
// began and finished the public quiz, asked for the full result and signed up
// from it, read from stoic_week_events (anonymous: a random browser id, no
// account or address). Counts are distinct browsers, so a retake does not
// count a person twice; "free takes" counts finished takes, retakes included.
// The table is small, so rows are pulled and counted here, as /admin/usage does.

const DAY = 86400000
const STEPS = ['view', 'start', 'finish', 'signup_click', 'signup', 'member_finish'] as const
type Step = (typeof STEPS)[number]
type Row = { visitor_id: string; event: Step; source: string | null; created_at: string }

function easternDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
}

function funnel(rows: Row[]): Record<Step, number> & { freeTakes: number } {
  const sets = Object.fromEntries(STEPS.map((s) => [s, new Set<string>()])) as Record<Step, Set<string>>
  let freeTakes = 0
  for (const r of rows) {
    sets[r.event]?.add(r.visitor_id)
    if (r.event === 'finish') freeTakes += 1
  }
  const out = Object.fromEntries(STEPS.map((s) => [s, sets[s].size])) as Record<Step, number>
  return { ...out, freeTakes }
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

  const [{ data, error }, { count: saved }] = await Promise.all([
    admin
      .from('stoic_week_events')
      .select('visitor_id, event, source, created_at')
      .order('created_at', { ascending: false })
      .limit(50000),
    admin.from('stoic_week_results').select('id', { count: 'exact', head: true }),
  ])
  if (error) {
    const missing = /stoic_week_events/.test(error.message) && /does not exist|schema cache/i.test(error.message)
    return NextResponse.json(
      { error: missing ? 'The stoic_week_events table has not been created yet (migration 20261213220500).' : error.message },
      { status: 500 }
    )
  }

  const rows = (data ?? []) as Row[]
  const now = Date.now()
  const since = (days: number) => rows.filter((r) => now - new Date(r.created_at).getTime() <= days * DAY)

  // Last 14 days, Eastern time, newest first, every day shown.
  const byDay = new Map<string, Row[]>()
  for (const r of since(15)) {
    const d = easternDay(r.created_at)
    if (!byDay.has(d)) byDay.set(d, [])
    byDay.get(d)!.push(r)
  }
  const daily = Array.from({ length: 14 }, (_, i) => easternDay(new Date(now - i * DAY).toISOString()))
    .map((day) => ({ day, ...funnel(byDay.get(day) ?? []) }))

  // Where people first came from, all time.
  const bySource = new Map<string, Row[]>()
  for (const r of rows) {
    const s = r.source || 'direct or unknown'
    if (!bySource.has(s)) bySource.set(s, [])
    bySource.get(s)!.push(r)
  }
  const sources = [...bySource.entries()]
    .map(([source, rs]) => ({ source, ...funnel(rs) }))
    .sort((a, b) => b.view - a.view || b.start - a.start)
    .slice(0, 12)

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    firstEventAt: rows.length ? rows[rows.length - 1].created_at : null,
    truncated: rows.length >= 50000,
    windows: { d7: funnel(since(7)), d30: funnel(since(30)), all: funnel(rows) },
    daily,
    sources,
    memberResultsSaved: saved ?? 0,
  })
}
