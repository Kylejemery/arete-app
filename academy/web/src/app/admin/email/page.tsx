'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import styles from '../admin.module.css'
import { renderEmail, substitute, TIER_LABEL, type EmailFormat, type TierKey } from '@/lib/email-format'

// Email tab: compose one message and send it from the owner's Gmail account
// to any subset of members — pick by tier (free / premium / pro), search, or
// tick individual rows. Sends go out one message per recipient in short
// chunks so a full roster never hits the serverless timeout.

type Recipient = {
  id: string
  email: string
  name: string | null
  tier: TierKey
  rawTier: string | null
  isAdmin: boolean
  isInternal?: boolean
  onboarded: boolean
  createdAt: string | null
  premiumSource: 'grant' | 'manual' | 'stripe' | 'apple' | null
  grantExpiresAt: string | null
  grantTier: TierKey | null
  // Sticky "do not email" — set once when someone asks to be taken off the
  // list. The row greys out, can't be selected, and the server refuses it.
  optOut: boolean
  optOutAt: string | null
  // Teens and locked accounts: the server refuses them, so they never select.
  ageBlocked?: boolean
  lastAppBuild?: number | null
}

// Who a send can reach: not opted out, not a teen or locked account.
const canMail = (r: Recipient) => !r.optOut && !r.ageBlocked

type Campaign = {
  id: string
  subject: string
  audience: { label?: string } | null
  recipient_count: number
  sent_count: number
  failed_count: number
  is_test: boolean
  created_at: string
}

type Roster = {
  generatedAt: string
  gmail: { configured: boolean; from: string | null; replyTo: string | null }
  adminEmail: string | null
  // Tier counts and total are of mailable users; optedOut is the rest.
  counts: { free: number; premium: number; pro: number; total: number; optedOut: number }
  recipients: Recipient[]
  campaigns: Campaign[]
}

type Failure = { email: string; error: string }
type Progress = {
  phase: 'idle' | 'sending' | 'done' | 'error'
  total: number
  done: number
  sent: number
  failed: number
  failures: Failure[]
  // Addresses the server refused because the member opted out.
  skipped: string[]
  error: string
  test: boolean
}

const TIERS: TierKey[] = ['free', 'premium', 'pro']
// The paid tiers an admin can hand out from the roster.
const GRANTABLE: TierKey[] = ['premium', 'pro']
const CHUNK_SIZE = 20
const DRAFT_KEY = 'arete-admin-email-draft'
const DEFAULT_GRANT_DAYS = 7
const DEFAULT_FOOTER =
  "You're receiving this because you have an Arete account. Reply to this email if you'd rather not hear from us."

const TIER_PILL: Record<TierKey, string> = {
  free: '',
  premium: styles.pillRunning,
  pro: styles.pillOk,
}

const IDLE: Progress = { phase: 'idle', total: 0, done: 0, sent: 0, failed: 0, failures: [], skipped: [], error: '', test: false }

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

export default function EmailPage() {
  const [data, setData] = useState<Roster | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  // Audience
  const [tierFilter, setTierFilter] = useState<Set<TierKey>>(new Set(TIERS))
  const [search, setSearch] = useState('')
  const [showOptedOut, setShowOptedOut] = useState(true)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  // Compose
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [format, setFormat] = useState<EmailFormat>('text')
  const [footer, setFooter] = useState(DEFAULT_FOOTER)
  const [showPreview, setShowPreview] = useState(false)
  const [draftLoaded, setDraftLoaded] = useState(false)

  const [progress, setProgress] = useState<Progress>(IDLE)
  const [toast, setToast] = useState('')
  const [grantBusy, setGrantBusy] = useState<string | null>(null)
  const [optOutBusy, setOptOutBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const res = await fetch('/api/admin/email/recipients', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load recipients')
      setData(json)
      // Anyone marked "do not email" since the last load drops out of the
      // selection, so a stale tick can't survive a refresh.
      const optedOut = new Set<string>(
        ((json as Roster).recipients ?? []).filter(r => r.optOut).map(r => r.id)
      )
      if (optedOut.size > 0) {
        setSelected(prev => {
          if (![...prev].some(id => optedOut.has(id))) return prev
          return new Set([...prev].filter(id => !optedOut.has(id)))
        })
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load')
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  // Draft persistence — a half-written announcement survives a reload.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY)
      if (raw) {
        const d = JSON.parse(raw)
        if (typeof d.subject === 'string') setSubject(d.subject)
        if (typeof d.body === 'string') setBody(d.body)
        if (d.format === 'html' || d.format === 'text') setFormat(d.format)
        if (typeof d.footer === 'string') setFooter(d.footer)
      }
    } catch { /* ignore */ }
    setDraftLoaded(true)
  }, [])
  useEffect(() => {
    if (!draftLoaded) return
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ subject, body, format, footer })) } catch { /* ignore */ }
  }, [draftLoaded, subject, body, format, footer])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(t)
  }, [toast])

  const recipients = useMemo(() => data?.recipients ?? [], [data])
  const byId = useMemo(() => new Map(recipients.map(r => [r.id, r])), [recipients])
  // The people a broadcast can actually go to. Every bulk action below works
  // from this list so an opted-out member is never picked up by accident.
  const mailable = useMemo(() => recipients.filter(canMail), [recipients])
  const optedOutCount = recipients.length - mailable.length

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return recipients.filter(r => {
      if (r.optOut && !showOptedOut) return false
      if (!tierFilter.has(r.tier)) return false
      if (!q) return true
      return r.email.toLowerCase().includes(q) || (r.name ?? '').toLowerCase().includes(q)
    })
  }, [recipients, tierFilter, search, showOptedOut])
  const filteredMailable = useMemo(() => filtered.filter(canMail), [filtered])

  const selectedCounts = useMemo(() => {
    const c: Record<TierKey, number> = { free: 0, premium: 0, pro: 0 }
    for (const id of selected) {
      const r = byId.get(id)
      if (r) c[r.tier] += 1
    }
    return c
  }, [selected, byId])

  const allFilteredSelected = filteredMailable.length > 0 && filteredMailable.every(r => selected.has(r.id))

  function toggleTier(t: TierKey) {
    setTierFilter(prev => {
      const next = new Set(prev)
      if (next.has(t)) next.delete(t)
      else next.add(t)
      return next
    })
  }

  function toggleOne(id: string) {
    const r = byId.get(id)
    if (!r || !canMail(r)) return
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function selectFiltered(on: boolean) {
    setSelected(prev => {
      const next = new Set(prev)
      for (const r of filteredMailable) {
        if (on) next.add(r.id)
        else next.delete(r.id)
      }
      return next
    })
  }

  // One-click audiences: replace the selection with exactly this group.
  function selectGroup(group: 'all' | TierKey) {
    const ids = mailable.filter(r => group === 'all' || r.tier === group).map(r => r.id)
    setSelected(new Set(ids))
    setTierFilter(group === 'all' ? new Set(TIERS) : new Set([group]))
    setSearch('')
  }

  // Members by the iOS build they last opened, for reaching people stuck on an
  // old build that no longer gets updates. Mailable members only.
  const builds = useMemo(() => {
    const c = new Map<number, number>()
    for (const r of mailable) if (typeof r.lastAppBuild === 'number') c.set(r.lastAppBuild, (c.get(r.lastAppBuild) ?? 0) + 1)
    return [...c.entries()].sort((a, b) => a[0] - b[0])
  }, [mailable])

  function selectBuild(build: number) {
    setSelected(new Set(mailable.filter(r => r.lastAppBuild === build).map(r => r.id)))
    setTierFilter(new Set(TIERS))
    setSearch('')
  }

  const audienceLabel = useMemo(() => {
    const n = selected.size
    if (n === 0) return 'nobody'
    if (n === mailable.length) return `all ${n} users`
    const parts = TIERS.filter(t => selectedCounts[t] > 0).map(t => `${selectedCounts[t]} ${TIER_LABEL[t].toLowerCase()}`)
    return `${n} users (${parts.join(', ')})`
  }, [selected, mailable.length, selectedCounts])

  const canCompose = !!data?.gmail.configured && progress.phase !== 'sending'
  const composeValid = subject.trim().length > 0 && body.trim().length > 0

  async function postChunk(payload: Record<string, unknown>) {
    const res = await fetch('/api/admin/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.error || `Send failed (${res.status})`)
    return json as { campaignId: string | null; sent: number; failed: number; failures: Failure[]; skipped?: string[]; logError: string | null }
  }

  async function send(test: boolean) {
    if (!composeValid) return
    // Belt and braces: the server refuses opted-out ids too, but never even
    // ask it to mail someone who said no.
    const ids = test ? [] : [...selected].filter(id => { const r = byId.get(id); return !!r && canMail(r) })
    if (!test) {
      if (ids.length === 0) return
      const ok = window.confirm(
        `Send "${subject.trim()}" to ${audienceLabel}?\n\nThis goes out from ${data?.gmail.from ?? 'your Gmail'} as one email per person and cannot be recalled.`
      )
      if (!ok) return
    }

    const chunks = test ? [[]] : chunk(ids, CHUNK_SIZE)
    const total = test ? 1 : ids.length
    setProgress({ ...IDLE, phase: 'sending', total, test })

    let campaignId: string | null = null
    let sent = 0
    let failed = 0
    let failures: Failure[] = []
    let skipped: string[] = []
    let done = 0
    const audience = {
      label: test ? 'test (admin only)' : audienceLabel,
      tiers: TIERS.filter(t => selectedCounts[t] > 0),
      counts: selectedCounts,
    }

    try {
      for (const c of chunks) {
        const r = await postChunk({
          subject: subject.trim(),
          body,
          format,
          footer,
          userIds: c,
          test,
          campaignId,
          audience,
          totalRecipients: total,
        })
        campaignId = r.campaignId ?? campaignId
        sent += r.sent
        failed += r.failed
        failures = [...failures, ...r.failures]
        skipped = [...skipped, ...(r.skipped ?? [])]
        done += test ? 1 : c.length
        setProgress({ phase: 'sending', total, done, sent, failed, failures, skipped, error: '', test })
      }
      setProgress({ phase: 'done', total, done, sent, failed, failures, skipped, error: '', test })
      setToast(test ? 'Test email sent to you' : `Sent to ${sent} recipient${sent === 1 ? '' : 's'}`)
      load()
    } catch (e) {
      setProgress({
        phase: 'error', total, done, sent, failed, failures, skipped,
        error: e instanceof Error ? e.message : 'Send failed', test,
      })
    }
  }

  // Temporary Premium or Pro: a manual subscriptions row with an expiry. The
  // database refuses a grant for anyone already entitled, and pg_cron (plus
  // every load of this tab) revokes grants whose period has ended. Switching a
  // live grant from one tier to the other is revoke, then grant again.
  async function grantAccess(r: Recipient, tier: TierKey) {
    const label = TIER_LABEL[tier]
    const raw = window.prompt(`Days of ${label} for ${r.email}:`, String(DEFAULT_GRANT_DAYS))
    if (raw == null) return
    const days = Math.floor(Number(raw))
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      setToast('Enter a number of days between 1 and 365')
      return
    }
    setGrantBusy(r.id)
    try {
      const res = await fetch('/api/admin/email/grant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'grant', userId: r.id, days, tier }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Grant failed')
      setToast(`${r.email} has ${label} until ${fmtDate(json.expiresAt)}`)
      await load()
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Grant failed')
    }
    setGrantBusy(null)
  }

  async function revokePremium(r: Recipient) {
    const label = TIER_LABEL[r.grantTier ?? 'premium']
    if (!window.confirm(`End ${r.email}'s temporary ${label} now?`)) return
    setGrantBusy(r.id)
    try {
      const res = await fetch('/api/admin/email/grant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revoke', userId: r.id }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Revoke failed')
      setToast(`${r.email} is back on Free`)
      await load()
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Revoke failed')
    }
    setGrantBusy(null)
  }

  // Sticky "do not email". Marking someone also drops them from the current
  // selection; clearing the mark just makes them selectable again.
  async function setOptOut(r: Recipient, optOut: boolean) {
    if (optOut && !window.confirm(`Stop emailing ${r.email}?\n\nThey'll be skipped by every send until you allow them again.`)) return
    setOptOutBusy(r.id)
    try {
      const res = await fetch('/api/admin/email/opt-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: r.id, optOut }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Update failed')
      if (optOut) {
        setSelected(prev => {
          if (!prev.has(r.id)) return prev
          const next = new Set(prev)
          next.delete(r.id)
          return next
        })
      }
      setToast(optOut ? `${r.email} won't be emailed again` : `${r.email} can be emailed again`)
      await load()
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Update failed')
    }
    setOptOutBusy(null)
  }

  const previewHtml = useMemo(() => {
    if (!showPreview) return ''
    const vars = { name: 'Marcus', email: 'member@example.com' }
    return renderEmail({ body: substitute(body, vars), format, footer: substitute(footer, vars) }).html
  }, [showPreview, body, format, footer])

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <h1>Email</h1>
            <p>
              Write once, send from your Gmail to any set of members — everyone, a tier, or
              hand-picked rows. Each person gets their own message; nobody sees anyone else&rsquo;s address.
            </p>
          </div>
          {data && (
            <button className={styles.ghostBtn} onClick={load} style={{ flexShrink: 0 }} disabled={loading}>↺ Refresh</button>
          )}
        </div>
        {data && (
          <p className={styles.muted} style={{ marginTop: 6 }}>
            {data.gmail.configured
              ? <>Sending as <strong>{data.gmail.from}</strong>{data.gmail.replyTo ? <> · replies to {data.gmail.replyTo}</> : null}</>
              : 'Gmail not configured'}
            {' · '}{data.counts.total} users: {data.counts.free} free, {data.counts.premium} premium, {data.counts.pro} pro
            {data.counts.optedOut > 0 && <> · {data.counts.optedOut} asked not to be emailed</>}
          </p>
        )}
      </div>

      {loadError && (
        <div className={styles.card}>
          <p className={styles.errText}>{loadError}</p>
          <div className={styles.actions}><button className={styles.ghostBtn} onClick={load}>↺ Retry</button></div>
        </div>
      )}

      {loading && !data && <p className={styles.muted}>Loading members…</p>}

      {data && !data.gmail.configured && (
        <div className={styles.errorBanner} style={{ marginBottom: 16 }}>
          <strong>Gmail isn&rsquo;t connected.</strong> Set <code>GMAIL_USER</code> (your Gmail address) and{' '}
          <code>GMAIL_APP_PASSWORD</code> (Google Account → Security → 2-Step Verification → App passwords)
          in the Vercel environment, then redeploy. Optional: <code>GMAIL_FROM_NAME</code> and <code>GMAIL_REPLY_TO</code>.
        </div>
      )}

      {data && (
        <>
          {/* ── Compose ──────────────────────────────────────────────── */}
          <div className={styles.card}>
            <div className={styles.cardTitleRow}>
              <div className={styles.cardTitle} style={{ marginBottom: 0 }}>Message</div>
              <span className={styles.muted}>
                Merge fields: <code>{'{{name}}'}</code> (falls back to &ldquo;there&rdquo;) and <code>{'{{email}}'}</code>
              </span>
            </div>

            <div className={styles.field}>
              <label className={styles.fieldLabel}>Subject</label>
              <input
                className={styles.textInput}
                value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder="What's new in Arete this month"
                maxLength={200}
                disabled={progress.phase === 'sending'}
              />
            </div>

            <div className={styles.field}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className={styles.fieldLabel}>Body</label>
                <span style={{ display: 'flex', gap: 6 }}>
                  {(['text', 'html'] as EmailFormat[]).map(f => (
                    <button
                      key={f}
                      type="button"
                      className={`${styles.chip} ${format === f ? styles.chipOn : ''}`}
                      onClick={() => setFormat(f)}
                      disabled={progress.phase === 'sending'}
                    >
                      {f === 'text' ? 'Plain text' : 'Raw HTML'}
                    </button>
                  ))}
                </span>
              </div>
              <textarea
                className={styles.bigTextarea}
                style={{ minHeight: 260, fontFamily: format === 'html' ? undefined : 'inherit', fontSize: 14 }}
                value={body}
                onChange={e => setBody(e.target.value)}
                placeholder={format === 'html'
                  ? '<p>Hi {{name}},</p>\n<p>…</p>'
                  : 'Hi {{name}},\n\nBlank lines become paragraphs. Links are made clickable automatically.'}
                disabled={progress.phase === 'sending'}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.fieldLabel}>Footer (plain text, appended to every message — clear it to omit)</label>
              <input
                className={styles.textInput}
                value={footer}
                onChange={e => setFooter(e.target.value)}
                disabled={progress.phase === 'sending'}
              />
            </div>

            <div className={styles.actions} style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={styles.ghostBtn}
                onClick={() => setShowPreview(p => !p)}
              >
                {showPreview ? 'Hide preview' : 'Preview'}
              </button>
              <span style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={styles.ghostBtn}
                  onClick={() => send(true)}
                  disabled={!canCompose || !composeValid}
                  title={data.adminEmail ? `Sends only to ${data.adminEmail}` : ''}
                >
                  Send test to me
                </button>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => send(false)}
                  disabled={!canCompose || !composeValid || selected.size === 0}
                >
                  {progress.phase === 'sending' && !progress.test
                    ? `Sending… ${progress.done}/${progress.total}`
                    : `Send to ${audienceLabel}`}
                </button>
              </span>
            </div>

            {showPreview && (
              <div style={{ marginTop: 14, border: '0.5px solid #e5e5e5', borderRadius: 8, overflow: 'hidden' }}>
                <div style={{ padding: '8px 12px', background: '#fafafa', borderBottom: '0.5px solid #f0f0f0', fontSize: 12, color: '#666' }}>
                  <strong>From:</strong> {data.gmail.from ?? 'Arete'} &nbsp;·&nbsp; <strong>Subject:</strong>{' '}
                  {substitute(subject, { name: 'Marcus', email: 'member@example.com' }) || <span className={styles.muted}>(no subject)</span>}
                </div>
                <iframe
                  title="Email preview"
                  sandbox=""
                  srcDoc={previewHtml}
                  style={{ width: '100%', height: 420, border: 'none', background: '#fff' }}
                />
              </div>
            )}
          </div>

          {/* ── Send status ───────────────────────────────────────────── */}
          {progress.phase !== 'idle' && (
            <div className={progress.phase === 'error' ? styles.errorBanner : progress.failed > 0 ? styles.errorBanner : styles.successBanner} style={{ marginBottom: 16 }}>
              {progress.phase === 'sending' && (
                <>
                  <div>Sending {progress.test ? 'test' : `${progress.done} / ${progress.total}`}…</div>
                  <div style={{ marginTop: 8, height: 6, background: 'rgba(0,0,0,0.08)', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: '#1D9E75', transition: 'width 0.3s' }} />
                  </div>
                </>
              )}
              {progress.phase === 'done' && (
                <div>
                  {progress.test ? 'Test sent' : 'Done'}: {progress.sent} delivered to Gmail
                  {progress.failed > 0 && <>, {progress.failed} failed</>}.
                </div>
              )}
              {progress.phase === 'error' && (
                <div>
                  <strong>Stopped:</strong> {progress.error}
                  {progress.done > 0 && <> — {progress.sent} were already sent before the error.</>}
                </div>
              )}
              {progress.skipped.length > 0 && (
                <div style={{ marginTop: 6, fontSize: 13 }}>
                  Skipped {progress.skipped.length} who asked not to be emailed: {progress.skipped.slice(0, 5).join(', ')}
                  {progress.skipped.length > 5 && <> and {progress.skipped.length - 5} more</>}
                </div>
              )}
              {progress.failures.length > 0 && (
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13 }}>
                  {progress.failures.slice(0, 20).map(f => (
                    <li key={f.email}><code>{f.email}</code> — {f.error}</li>
                  ))}
                  {progress.failures.length > 20 && <li>…and {progress.failures.length - 20} more</li>}
                </ul>
              )}
              {(progress.phase === 'done' || progress.phase === 'error') && (
                <div style={{ marginTop: 8 }}>
                  <button className={styles.ghostBtn} style={{ height: 28, fontSize: 12 }} onClick={() => setProgress(IDLE)}>Dismiss</button>
                </div>
              )}
            </div>
          )}

          {/* ── Audience ─────────────────────────────────────────────── */}
          <div className={styles.card}>
            <div className={styles.cardTitleRow}>
              <div className={styles.cardTitle} style={{ marginBottom: 0 }}>
                Recipients — {selected.size} selected
              </div>
              <span className={styles.muted}>
                {selectedCounts.free} free · {selectedCounts.premium} premium · {selectedCounts.pro} pro
              </span>
            </div>

            <div className={styles.sectionLabel}>Quick pick</div>
            <div className={styles.chipRow} style={{ marginBottom: 14 }}>
              <button type="button" className={styles.chip} onClick={() => selectGroup('all')}>
                All users ({data.counts.total})
              </button>
              {TIERS.map(t => (
                <button key={t} type="button" className={styles.chip} onClick={() => selectGroup(t)}>
                  {TIER_LABEL[t]} only ({data.counts[t]})
                </button>
              ))}
              <button type="button" className={styles.chip} onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
                Clear selection
              </button>
            </div>

            {builds.length > 0 && (
              <>
                <div className={styles.sectionLabel}>By app build last opened</div>
                <div className={styles.chipRow} style={{ marginBottom: 14 }}>
                  {builds.map(([b, n]) => (
                    <button key={b} type="button" className={styles.chip} onClick={() => selectBuild(b)}>
                      Build {b} ({n})
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className={styles.sectionLabel}>Filter list</div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
              <span style={{ display: 'flex', gap: 6 }}>
                {TIERS.map(t => (
                  <button
                    key={t}
                    type="button"
                    className={`${styles.chip} ${tierFilter.has(t) ? styles.chipOn : ''}`}
                    onClick={() => toggleTier(t)}
                  >
                    {TIER_LABEL[t]}
                  </button>
                ))}
              </span>
              <button
                type="button"
                className={`${styles.chip} ${showOptedOut ? styles.chipOn : ''}`}
                onClick={() => setShowOptedOut(v => !v)}
                title="Members who asked not to be emailed. They're never selectable; this only shows or hides their rows."
              >
                Show do-not-email ({optedOutCount})
              </button>
              <input
                className={styles.textInput}
                style={{ flex: 1, minWidth: 200 }}
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by email or name…"
              />
              <button
                type="button"
                className={styles.ghostBtn}
                style={{ height: 36, fontSize: 13 }}
                onClick={() => selectFiltered(!allFilteredSelected)}
                disabled={filteredMailable.length === 0}
              >
                {allFilteredSelected ? `Deselect ${filteredMailable.length} shown` : `Select ${filteredMailable.length} shown`}
              </button>
            </div>

            <div style={{ overflowX: 'auto', maxHeight: 520, overflowY: 'auto' }}>
              <table className={styles.sigTable}>
                <thead>
                  <tr>
                    <th className={styles.sigTd} style={{ width: 28 }}>
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={e => selectFiltered(e.target.checked)}
                        disabled={filteredMailable.length === 0}
                        aria-label="Select all shown"
                      />
                    </th>
                    {['Email', 'Name', 'Tier', 'Joined', 'Grant', 'Mail'].map(h => (
                      <th key={h} className={styles.sigTd} style={{ textAlign: 'left', color: '#999', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 500 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr><td className={styles.sigTd} colSpan={7}><span className={styles.muted}>No users match.</span></td></tr>
                  )}
                  {filtered.map(r => {
                    const on = selected.has(r.id)
                    return (
                      <tr
                        key={r.id}
                        className={styles.sigTr}
                        style={{
                          background: on ? '#F7F6FE' : undefined,
                          cursor: canMail(r) ? 'pointer' : 'default',
                          opacity: canMail(r) ? undefined : 0.55,
                        }}
                        onClick={() => toggleOne(r.id)}
                      >
                        <td className={styles.sigTd} onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => toggleOne(r.id)}
                            disabled={!canMail(r)}
                            aria-label={r.optOut ? `${r.email} asked not to be emailed` : r.ageBlocked ? `${r.email} is a teen or locked account` : `Select ${r.email}`}
                            title={r.optOut ? 'Asked not to be emailed' : r.ageBlocked ? 'Teen or locked account: Arete never emails these' : undefined}
                          />
                        </td>
                        <td className={styles.sigTd} style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12.5 }}>
                          {r.email}
                          {r.isAdmin && <span className={styles.guideTag} style={{ marginLeft: 6 }}>admin</span>}
                          {!r.isAdmin && r.isInternal && <span className={styles.guideTag} style={{ marginLeft: 6 }}>internal</span>}
                          {r.ageBlocked && <span className={styles.guideTag} style={{ marginLeft: 6 }}>teen or locked</span>}
                          {r.optOut && (
                            <span
                              className={styles.pill}
                              style={{ marginLeft: 6, background: '#FBEAEA', color: '#A33' }}
                              title={r.optOutAt ? `Marked ${fmtDate(r.optOutAt)}` : undefined}
                            >
                              do not email
                            </span>
                          )}
                        </td>
                        <td className={styles.sigTd}>{r.name ?? <span className={styles.muted}>—</span>}</td>
                        <td className={styles.sigTd}>
                          <span
                            className={`${styles.pill} ${TIER_PILL[r.tier]}`}
                            style={r.tier === 'free' ? { background: '#f0f0f0', color: '#666' } : undefined}
                            title={r.rawTier && r.rawTier !== r.tier ? `profiles.tier = ${r.rawTier}` : undefined}
                          >
                            {TIER_LABEL[r.tier]}
                          </span>
                        </td>
                        <td className={styles.sigTd} style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.createdAt)}</td>
                        <td className={styles.sigTd} style={{ whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                          {r.premiumSource === 'grant' ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                              <span className={styles.muted}>
                                {TIER_LABEL[r.grantTier ?? 'premium']} until {fmtDate(r.grantExpiresAt)}
                              </span>
                              <button
                                type="button"
                                className={styles.ghostBtn}
                                style={{ height: 26, padding: '0 10px', fontSize: 11 }}
                                onClick={() => revokePremium(r)}
                                disabled={grantBusy === r.id}
                              >
                                {grantBusy === r.id ? '…' : 'Revoke'}
                              </button>
                            </span>
                          ) : r.premiumSource ? (
                            <span className={styles.muted} title="Entitled through a subscription or permanent grant">
                              via {r.premiumSource}
                            </span>
                          ) : r.tier === 'free' ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              {GRANTABLE.map(t => (
                                <button
                                  key={t}
                                  type="button"
                                  className={styles.ghostBtn}
                                  style={{ height: 26, padding: '0 10px', fontSize: 11 }}
                                  onClick={() => grantAccess(r, t)}
                                  disabled={grantBusy === r.id}
                                  title={`Give ${r.email} temporary ${TIER_LABEL[t]}`}
                                >
                                  {grantBusy === r.id ? '…' : `${TIER_LABEL[t]}…`}
                                </button>
                              ))}
                            </span>
                          ) : (
                            <span className={styles.muted}>—</span>
                          )}
                        </td>
                        <td className={styles.sigTd} style={{ whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                          {r.optOut ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                              <span className={styles.muted}>Off since {fmtDate(r.optOutAt)}</span>
                              <button
                                type="button"
                                className={styles.ghostBtn}
                                style={{ height: 26, padding: '0 10px', fontSize: 11 }}
                                onClick={() => setOptOut(r, false)}
                                disabled={optOutBusy === r.id}
                                title={`Let ${r.email} receive email again`}
                              >
                                {optOutBusy === r.id ? '…' : 'Allow again'}
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className={styles.ghostBtn}
                              style={{ height: 26, padding: '0 10px', fontSize: 11 }}
                              onClick={() => setOptOut(r, true)}
                              disabled={optOutBusy === r.id}
                              title={`Never email ${r.email} again (they asked to be taken off the list)`}
                            >
                              {optOutBusy === r.id ? '…' : 'Do not email'}
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── History ──────────────────────────────────────────────── */}
          <div className={styles.card}>
            <div className={styles.cardTitle}>Recent sends</div>
            {data.campaigns.length === 0 ? (
              <p className={styles.muted}>Nothing sent yet.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className={styles.sigTable}>
                  <thead>
                    <tr>
                      {['When', 'Subject', 'Audience', 'Sent', 'Failed'].map(h => (
                        <th key={h} className={styles.sigTd} style={{ textAlign: 'left', color: '#999', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 500 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.campaigns.map(c => (
                      <tr key={c.id} className={styles.sigTr}>
                        <td className={styles.sigTd} style={{ whiteSpace: 'nowrap' }}>{new Date(c.created_at).toLocaleString()}</td>
                        <td className={styles.sigTd}>
                          {c.subject}
                          {c.is_test && <span className={styles.guideTag} style={{ marginLeft: 6 }}>test</span>}
                        </td>
                        <td className={styles.sigTd}>{c.audience?.label ?? `${c.recipient_count} users`}</td>
                        <td className={styles.sigTd} style={{ fontVariantNumeric: 'tabular-nums' }}>{c.sent_count} / {c.recipient_count}</td>
                        <td className={styles.sigTd}>
                          {c.failed_count > 0
                            ? <span className={`${styles.pill} ${styles.pillFailed}`}>{c.failed_count}</span>
                            : <span className={styles.muted}>0</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {toast && <div className={styles.toast}>{toast}</div>}
    </div>
  )
}
