// Live monthly spend from provider cost APIs, for the admin Costs page.
// Server only: these read admin keys that must never reach the browser.
//
// Each reader returns null when its key is not set, so the page falls back to
// the amount entered by hand. Both APIs need an organization admin key, which
// is separate from the ordinary API key the app already uses:
//   ANTHROPIC_ADMIN_API_KEY  Claude Console > Settings > Admin keys
//   OPENAI_ADMIN_API_KEY     platform.openai.com > Settings > Admin keys

export type LiveResult = { amount: number } | { error: string }

const TIMEOUT_MS = 15000

function monthBounds(month: string): { start: Date; end: Date } {
  const [y, m] = month.split('-').map(Number)
  const start = new Date(Date.UTC(y, m - 1, 1))
  const nextMonth = new Date(Date.UTC(y, m, 1))
  const now = new Date()
  // The cost APIs reject an end in the future: stop at now for this month.
  const end = nextMonth > now ? now : nextMonth
  return { start, end }
}

async function getJson(url: string, headers: Record<string, string>): Promise<unknown> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { headers, cache: 'no-store', signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

// Anthropic Admin API cost report. Amounts come back as decimal strings in
// cents; buckets are one day wide and pages hold up to 31 of them.
export async function anthropicMonthCost(month: string): Promise<LiveResult | null> {
  const key = process.env.ANTHROPIC_ADMIN_API_KEY
  if (!key) return null
  const { start, end } = monthBounds(month)
  if (end <= start) return { amount: 0 }
  try {
    let cents = 0
    let page: string | null = null
    for (let i = 0; i < 10; i++) {
      const q = new URLSearchParams({
        starting_at: start.toISOString(),
        ending_at: end.toISOString(),
        bucket_width: '1d',
        limit: '31',
      })
      if (page) q.set('page', page)
      const body = await getJson(`https://api.anthropic.com/v1/organizations/cost_report?${q}`, {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      }) as { data?: { results?: { amount?: string; currency?: string }[] }[]; has_more?: boolean; next_page?: string | null }
      for (const bucket of body.data ?? []) {
        for (const r of bucket.results ?? []) {
          if (r.currency && r.currency.toUpperCase() !== 'USD') continue
          cents += Number(r.amount ?? 0) || 0
        }
      }
      if (!body.has_more || !body.next_page) break
      page = body.next_page
    }
    return { amount: Math.round(cents) / 100 }
  } catch (e) {
    return { error: `Anthropic cost API: ${e instanceof Error ? e.message : 'failed'}` }
  }
}

// OpenAI organization costs API. Amounts come back in dollars.
export async function openaiMonthCost(month: string): Promise<LiveResult | null> {
  const key = process.env.OPENAI_ADMIN_API_KEY
  if (!key) return null
  const { start, end } = monthBounds(month)
  if (end <= start) return { amount: 0 }
  try {
    let dollars = 0
    let page: string | null = null
    for (let i = 0; i < 10; i++) {
      const q = new URLSearchParams({
        start_time: String(Math.floor(start.getTime() / 1000)),
        end_time: String(Math.floor(end.getTime() / 1000)),
        bucket_width: '1d',
        limit: '31',
      })
      if (page) q.set('page', page)
      const body = await getJson(`https://api.openai.com/v1/organization/costs?${q}`, {
        Authorization: `Bearer ${key}`,
      }) as { data?: { results?: { amount?: { value?: number; currency?: string } }[] }[]; has_more?: boolean; next_page?: string | null }
      for (const bucket of body.data ?? []) {
        for (const r of bucket.results ?? []) {
          const cur = r.amount?.currency
          if (cur && cur.toLowerCase() !== 'usd') continue
          dollars += Number(r.amount?.value ?? 0) || 0
        }
      }
      if (!body.has_more || !body.next_page) break
      page = body.next_page
    }
    return { amount: Math.round(dollars * 100) / 100 }
  } catch (e) {
    return { error: `OpenAI costs API: ${e instanceof Error ? e.message : 'failed'}` }
  }
}
