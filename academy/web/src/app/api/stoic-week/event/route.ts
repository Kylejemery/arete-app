import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'

export const dynamic = 'force-dynamic'

// One step of the public Stoic week quiz, counted anonymously into
// stoic_week_events (see the migration of 2026-12-13 for what a row holds).
// The browser sends a random id it keeps, the step, the take's seed, a short
// source tag and the version. Nothing else is read from the request and no IP
// address is stored. A repeat of the same browser, step and take is ignored by
// the table's unique index.

const EVENTS = new Set(['view', 'start', 'finish', 'signup_click', 'signup', 'member_finish'])
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SOURCE = /^[a-z0-9._-]{1,64}$/

// A light brake against a script filling the table: per server instance, at
// most 60 counts a minute from one address. The address is held in memory for
// the minute only, never written anywhere.
const WINDOW_MS = 60_000
const LIMIT = 60
const seen = new Map<string, { n: number; start: number }>()

function allowed(addr: string): boolean {
  const now = Date.now()
  if (seen.size > 5000) {
    for (const [k, v] of seen) if (now - v.start > WINDOW_MS) seen.delete(k)
  }
  const hit = seen.get(addr)
  if (!hit || now - hit.start > WINDOW_MS) {
    seen.set(addr, { n: 1, start: now })
    return true
  }
  hit.n += 1
  return hit.n <= LIMIT
}

export async function POST(request: Request) {
  const addr = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
  if (!allowed(addr)) return new NextResponse(null, { status: 429 })

  const text = await request.text().catch(() => '')
  if (!text || text.length > 1024) return new NextResponse(null, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = JSON.parse(text)
  } catch {
    return new NextResponse(null, { status: 400 })
  }

  const visitorId = typeof body.visitorId === 'string' ? body.visitorId : ''
  const event = typeof body.event === 'string' ? body.event : ''
  const take = typeof body.take === 'number' && Number.isSafeInteger(body.take) && body.take >= 0 ? body.take : 0
  const source = typeof body.source === 'string' && SOURCE.test(body.source) ? body.source : null
  const version = body.version === 'free' || body.version === 'full' ? body.version : null
  if (!UUID.test(visitorId) || !EVENTS.has(event)) return new NextResponse(null, { status: 400 })

  let admin
  try {
    admin = createAdminClient()
  } catch {
    return new NextResponse(null, { status: 503 })
  }

  const { error } = await admin
    .from('stoic_week_events')
    .upsert(
      { visitor_id: visitorId.toLowerCase(), event, take, source, version },
      { onConflict: 'visitor_id,event,take', ignoreDuplicates: true }
    )
  if (error) return new NextResponse(null, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
