'use client'

import { useCallback, useEffect, useState } from 'react'
import styles from '../admin.module.css'

// Running cost against paying members. Reads /api/admin/costs: this month's
// cost by service (live where a provider API can be read, otherwise entered
// here by hand), paying members and what they bring in a month, cost per
// member and how many members it takes to break even.

type Service = {
  service: string
  amount: number | null
  source: 'live' | 'entered' | 'carried' | 'missing'
  fromMonth?: string
  note: string
  entryId?: string
  recurring?: boolean
  liveError?: string
  how: string
}
type Plan = 'monthly' | 'yearly' | 'pro' | 'unknown'
type Data = {
  generatedAt: string
  month: string
  isCurrent: boolean
  tableMissing: boolean
  prices: { monthly: number; yearly: number; pro: number }
  members: {
    paying: number; byPlan: Record<Plan, number>; trialing: number
    comped: number; excludedInternal: number; mrr: number
  }
  services: Service[]
  missing: string[]
  economics: {
    totalCost: number; costPerMember: number | null; revenuePerMember: number
    breakEvenMembers: number; breakEvenAnnualOnly: number; shortfall: number; margin: number
  }
  trend: { month: string; total: number; missing: number }[]
  liveKeys: { anthropic: boolean; openai: boolean }
}

const usd = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

function monthLabel(m: string, short = false) {
  const [y, mo] = m.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-US', {
    month: short ? 'short' : 'long', year: short ? undefined : 'numeric', timeZone: 'UTC',
  })
}

function shiftMonth(m: string, n: number) {
  const [y, mo] = m.split('-').map(Number)
  const d = new Date(Date.UTC(y, mo - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

const SOURCE_PILL: Record<Service['source'], { label: string; cls: string }> = {
  live: { label: 'live', cls: styles.pillOk },
  entered: { label: 'entered', cls: styles.pillRunning },
  carried: { label: 'carried', cls: styles.pillRunning },
  missing: { label: 'not entered', cls: styles.pillFailed },
}

function Metric({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className={styles.card} style={{ marginBottom: 0 }}>
      <div className={styles.statLabel}>{label}</div>
      <div className={styles.statValue} style={{ marginTop: 6 }}>{value}</div>
      {sub && <div className={styles.muted} style={{ marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

type Form = { service: string; amount: string; recurring: boolean; note: string }
const EMPTY_FORM: Form = { service: '', amount: '', recurring: true, note: '' }

export default function CostsPage() {
  const [month, setMonth] = useState<string | null>(null)
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [form, setForm] = useState<Form | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const load = useCallback(async (m: string | null) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/costs${m ? `?month=${m}` : ''}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load costs')
      setData(json)
      setMonth(json.month.slice(0, 7))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load')
    }
    setLoading(false)
  }, [])

  useEffect(() => { load(null) }, [load])

  const openForm = (s?: Service) => {
    setFormError('')
    if (!s) { setForm({ ...EMPTY_FORM }); return }
    setForm({
      service: s.service,
      amount: s.amount !== null && s.source !== 'live' ? String(s.amount) : '',
      recurring: s.recurring ?? true,
      note: s.note ?? '',
    })
  }

  const save = async () => {
    if (!form || !month) return
    setSaving(true)
    setFormError('')
    try {
      const res = await fetch('/api/admin/costs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month, service: form.service, amount_usd: form.amount,
          recurring: form.recurring, note: form.note,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Could not save')
      setForm(null)
      await load(month)
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not save')
    }
    setSaving(false)
  }

  const remove = async (s: Service) => {
    if (!s.entryId || !month) return
    const res = await fetch(`/api/admin/costs?id=${s.entryId}`, { method: 'DELETE' })
    if (res.ok) await load(month)
  }

  const m = data?.members
  const e = data?.economics
  const maxTrend = (data?.trend ?? []).reduce((x, t) => Math.max(x, t.total), 0) || 1
  const maxService = (data?.services ?? []).reduce((x, s) => Math.max(x, s.amount ?? 0), 0) || 1

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <h1>Costs</h1>
            <p>
              What Arete costs to run each month, next to the members who pay for it. Paying members are
              read live from subscriptions; costs are read live where a provider allows it and entered by hand
              everywhere else.
            </p>
          </div>
          {month && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
              <button className={styles.ghostBtn} onClick={() => load(shiftMonth(month, -1))}>←</button>
              <span style={{ minWidth: 130, textAlign: 'center' }}>{monthLabel(`${month}-01`)}</span>
              <button
                className={styles.ghostBtn}
                disabled={data?.isCurrent}
                onClick={() => load(shiftMonth(month, 1))}
              >→</button>
            </div>
          )}
        </div>
        {data && (
          <p className={styles.muted} style={{ marginTop: 6 }}>
            As of {new Date(data.generatedAt).toLocaleString()}
            {data.isCurrent ? ' · live costs are month to date' : ''}
            {' · '}members are counted as of today
          </p>
        )}
      </div>

      {error && (
        <div className={styles.card}>
          <p className={styles.errText}>{error}</p>
          <div className={styles.actions}><button className={styles.ghostBtn} onClick={() => load(month)}>↺ Retry</button></div>
        </div>
      )}

      {loading && !data && <p className={styles.muted}>Loading costs…</p>}

      {data?.tableMissing && (
        <div className={styles.card}>
          <p className={styles.errText}>
            The running_costs table is not in the database yet, so amounts can&rsquo;t be entered. Apply
            migration 20261208154425_running_costs.sql.
          </p>
        </div>
      )}

      {data && m && e && (
        <>
          {/* ── Headline ─────────────────────────────────────────────── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 16 }}>
            <Metric
              label="Monthly cost"
              value={usd(e.totalCost)}
              sub={data.missing.length ? `${data.missing.length} not entered yet` : 'all services entered'}
            />
            <Metric
              label="Paying members"
              value={m.paying}
              sub={`${m.byPlan.yearly} yearly · ${m.byPlan.monthly} monthly${m.byPlan.pro ? ` · ${m.byPlan.pro} Pro` : ''}${m.trialing ? ` · ${m.trialing} in trial` : ''}`}
            />
            <Metric label="MRR" value={usd(m.mrr)} sub="list price, before Stripe and Apple fees" />
            <Metric
              label="Cost per paying member"
              value={e.costPerMember === null ? 'n/a' : usd(e.costPerMember)}
              sub={`each brings in ${usd(e.revenuePerMember)} a month`}
            />
            <Metric
              label="Break-even members"
              value={e.breakEvenMembers}
              sub={e.shortfall > 0 ? `${e.shortfall} more needed` : 'covered'}
            />
          </div>

          <div className={styles.card}>
            <div className={styles.cardTitle}>
              {e.margin >= 0
                ? `Members cover the running cost with ${usd(e.margin)} a month to spare.`
                : `Members cover ${usd(m.mrr)} of ${usd(e.totalCost)}: ${usd(-e.margin)} a month short.`}
            </div>
            <p className={styles.muted} style={{ marginTop: 4 }}>
              At the yearly price alone ({usd(data.prices.yearly)} a year, {usd(data.prices.yearly / 12)} a month)
              it takes {e.breakEvenAnnualOnly} members to cover this month.
              {data.missing.length > 0 && ` Until ${data.missing.join(', ')} ${data.missing.length === 1 ? 'is' : 'are'} entered, the real cost is higher than shown.`}
              {m.comped > 0 && ` ${m.comped} comped account${m.comped === 1 ? '' : 's'} and`}
              {` ${m.excludedInternal} internal account${m.excludedInternal === 1 ? '' : 's'} are left out of the count.`}
              {m.byPlan.unknown > 0 && ` ${m.byPlan.unknown} paying member${m.byPlan.unknown === 1 ? '' : 's'} on a plan that couldn't be read ${m.byPlan.unknown === 1 ? 'is' : 'are'} counted at the monthly price.`}
            </p>
          </div>

          {/* ── By service ───────────────────────────────────────────── */}
          <div className={styles.card}>
            <div className={styles.cardTitleRow} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className={styles.cardTitle}>By service</div>
              {!data.tableMissing && (
                <button className={styles.ghostBtn} onClick={() => openForm()}>+ Add a cost</button>
              )}
            </div>
            <div style={{ overflowX: 'auto', marginTop: 8 }}>
              <table className={styles.sigTable}>
                <tbody>
                  {data.services.map(s => {
                    const pill = SOURCE_PILL[s.source]
                    return (
                      <tr key={s.service} className={styles.sigTr}>
                        <td className={styles.sigTd} style={{ minWidth: 220 }}>
                          <div>{s.service}</div>
                          <div className={styles.muted} style={{ fontSize: 12, marginTop: 2 }}>
                            {s.note || s.how}
                          </div>
                          {s.liveError && (
                            <div className={styles.errText} style={{ fontSize: 12, marginTop: 2 }}>{s.liveError}</div>
                          )}
                        </td>
                        <td className={styles.sigTd} style={{ width: '30%' }}>
                          {s.amount !== null && (
                            <span className={styles.barTrack} style={{ display: 'block' }}>
                              <span
                                className={styles.barFill}
                                style={{ width: `${Math.max(2, Math.round(((s.amount ?? 0) / maxService) * 100))}%` }}
                              />
                            </span>
                          )}
                        </td>
                        <td className={styles.sigTd} style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          {s.amount === null ? '—' : usd(s.amount)}
                        </td>
                        <td className={styles.sigTd} style={{ whiteSpace: 'nowrap' }}>
                          <span className={`${styles.pill} ${pill.cls}`}>{pill.label}</span>
                          {s.source === 'carried' && s.fromMonth && (
                            <span className={styles.muted} style={{ fontSize: 12, marginLeft: 6 }}>
                              from {monthLabel(s.fromMonth, true)}
                            </span>
                          )}
                        </td>
                        <td className={styles.sigTd} style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                          {s.source !== 'live' && !data.tableMissing && (
                            <button className={styles.ghostBtn} onClick={() => openForm(s)}>
                              {s.source === 'missing' ? 'Enter' : 'Edit'}
                            </button>
                          )}
                          {s.source === 'entered' && s.entryId && (
                            <button className={styles.ghostBtn} style={{ marginLeft: 6 }} onClick={() => remove(s)}>Remove</button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className={styles.muted} style={{ marginTop: 12 }}>
              Live: read from the provider just now. Entered: typed in for this month. Carried: a recurring
              amount from an earlier month, used until a newer one replaces it.
              {!data.liveKeys.anthropic && ' Anthropic is read live once ANTHROPIC_ADMIN_API_KEY is set on this Vercel project.'}
              {!data.liveKeys.openai && ' OpenAI is read live once OPENAI_ADMIN_API_KEY is set.'}
            </p>
          </div>

          {/* ── Entry form ───────────────────────────────────────────── */}
          {form && (
            <div className={styles.card}>
              <div className={styles.cardTitle}>
                {form.service ? `${form.service}, ${monthLabel(`${month}-01`)}` : `New cost, ${monthLabel(`${month}-01`)}`}
              </div>
              <div style={{ display: 'grid', gap: 10, marginTop: 10, maxWidth: 480 }}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Service</span>
                  <input
                    className={styles.textInput}
                    value={form.service}
                    onChange={ev => setForm({ ...form, service: ev.target.value })}
                    placeholder="e.g. Resend"
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Amount for the month (USD)</span>
                  <input
                    className={styles.textInput}
                    inputMode="decimal"
                    value={form.amount}
                    onChange={ev => setForm({ ...form, amount: ev.target.value })}
                    placeholder="0.00"
                  />
                </label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    checked={form.recurring}
                    onChange={ev => setForm({ ...form, recurring: ev.target.checked })}
                  />
                  <span>Same every month until I change it</span>
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Note (where the number came from)</span>
                  <input
                    className={styles.textInput}
                    value={form.note}
                    onChange={ev => setForm({ ...form, note: ev.target.value })}
                    placeholder="e.g. Nov 23 invoice, shared with Homebase"
                  />
                </label>
                {formError && <p className={styles.errText}>{formError}</p>}
                <div className={styles.actions}>
                  <button className={styles.primaryBtn} disabled={saving} onClick={save}>
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                  <button className={styles.ghostBtn} onClick={() => setForm(null)}>Cancel</button>
                </div>
              </div>
            </div>
          )}

          {/* ── Trend ────────────────────────────────────────────────── */}
          <div className={styles.card}>
            <div className={styles.cardTitle}>Last six months</div>
            <p className={styles.muted} style={{ marginTop: -4, marginBottom: 12 }}>
              Total running cost by month, from what has been entered (live costs for the month shown only).
            </p>
            {data.trend.map(t => (
              <div key={t.month} className={styles.barRow}>
                <span className={styles.barLabel}>{monthLabel(t.month, true)}</span>
                <span className={styles.barTrack}>
                  <span className={styles.barFill} style={{ width: `${Math.max(2, Math.round((t.total / maxTrend) * 100))}%` }} />
                </span>
                <span className={styles.barValue}>{usd(t.total)}</span>
              </div>
            ))}
          </div>

          <div className={styles.actions}>
            <button className={styles.ghostBtn} onClick={() => load(month)}>↺ Refresh</button>
          </div>
        </>
      )}
    </div>
  )
}
