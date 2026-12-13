'use client'

import { useCallback, useEffect, useState } from 'react'
import styles from '../admin.module.css'

// The Stoic week quiz funnel. Reads /api/admin/stoic-week, which counts the
// anonymous rows in stoic_week_events: distinct browsers per step, so a retake
// does not count a person twice. No one is named; there is nothing to name.

type Funnel = {
  view: number; start: number; finish: number; signup_click: number
  signup: number; member_finish: number; freeTakes: number
}
type Data = {
  generatedAt: string
  firstEventAt: string | null
  truncated: boolean
  windows: { d7: Funnel; d30: Funnel; all: Funnel }
  daily: (Funnel & { day: string })[]
  sources: (Funnel & { source: string })[]
  memberResultsSaved: number
}

const STEPS: { key: keyof Funnel; label: string }[] = [
  { key: 'view', label: 'Opened the quiz' },
  { key: 'start', label: 'Began' },
  { key: 'finish', label: 'Finished the free quiz' },
  { key: 'signup_click', label: 'Asked for the full result' },
  { key: 'signup', label: 'Signed up from the quiz' },
  { key: 'member_finish', label: 'Finished the full quiz (member)' },
]

const TH: React.CSSProperties = { color: '#999', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em' }
const NUM: React.CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums' }

function pct(a: number, b: number): string {
  return b ? `${Math.round((a / b) * 100)}%` : '–'
}

function shortDay(day: string): string {
  return new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export default function StoicWeekStatsPage() {
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [win, setWin] = useState<'d7' | 'd30' | 'all'>('d7')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/admin/stoic-week', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load the quiz counts')
      setData(json)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load')
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const f = data?.windows[win]
  const top = f?.view || f?.start || 1

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <h1>Stoic week quiz</h1>
            <p>
              Who opens, begins and finishes the public quiz at /stoic-week, and who signs up from it.
              Counted anonymously: a random id kept in each browser, no account, email, address or answers.
            </p>
          </div>
          {data && <button className={styles.ghostBtn} onClick={load} style={{ flexShrink: 0 }}>↺ Refresh</button>}
        </div>
        {data && (
          <p className={styles.muted} style={{ marginTop: 6 }}>
            As of {new Date(data.generatedAt).toLocaleString()}
            {data.firstEventAt ? ` · counting since ${new Date(data.firstEventAt).toLocaleDateString()}` : ' · nothing counted yet'}
            {data.truncated ? ' · only the latest 50,000 rows read' : ''}
          </p>
        )}
      </div>

      {error && (
        <div className={styles.card}>
          <p className={styles.errText}>{error}</p>
          <div className={styles.actions}><button className={styles.ghostBtn} onClick={load}>↺ Retry</button></div>
        </div>
      )}

      {loading && !data && <p className={styles.muted}>Loading the quiz counts…</p>}

      {data && f && (
        <>
          <div className={styles.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div className={styles.cardTitle}>Funnel</div>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['d7', 'd30', 'all'] as const).map((w) => (
                  <button
                    key={w}
                    className={styles.ghostBtn}
                    onClick={() => setWin(w)}
                    style={{ opacity: win === w ? 1 : 0.55 }}
                  >
                    {w === 'd7' ? 'Last 7 days' : w === 'd30' ? 'Last 30 days' : 'All time'}
                  </button>
                ))}
              </div>
            </div>
            <p className={styles.muted} style={{ marginTop: 4, marginBottom: 12 }}>
              Browsers that reached each step. The percent is of those who opened the quiz.
            </p>
            {STEPS.map(({ key, label }) => (
              <div key={key} className={styles.barRow}>
                <span className={styles.barLabel} title={label}>{label}</span>
                <span className={styles.barTrack}>
                  <span className={styles.barFill} style={{ width: `${Math.max(2, Math.round((f[key] / top) * 100))}%` }} />
                </span>
                <span className={styles.barValue}>{f[key]} <span className={styles.muted}>{key === 'view' ? '' : pct(f[key], f.view)}</span></span>
              </div>
            ))}
            <p className={styles.muted} style={{ marginTop: 12 }}>
              {f.freeTakes} free {f.freeTakes === 1 ? 'take' : 'takes'} finished, retakes included.
              Members have saved {data.memberResultsSaved} full {data.memberResultsSaved === 1 ? 'result' : 'results'} in all.
              A sign-up counts when the form succeeds, before the email is confirmed.
            </p>
          </div>

          <div className={styles.card}>
            <div className={styles.cardTitle}>Last 14 days</div>
            <div style={{ overflowX: 'auto' }}>
              <table className={styles.sigTable}>
                <tbody>
                  <tr>
                    <td className={styles.sigTd} style={TH}>Day (Eastern)</td>
                    <td className={styles.sigTd} style={{ ...TH, ...NUM }}>Opened</td>
                    <td className={styles.sigTd} style={{ ...TH, ...NUM }}>Began</td>
                    <td className={styles.sigTd} style={{ ...TH, ...NUM }}>Finished</td>
                    <td className={styles.sigTd} style={{ ...TH, ...NUM }}>Asked for full</td>
                    <td className={styles.sigTd} style={{ ...TH, ...NUM }}>Signed up</td>
                  </tr>
                  {data.daily.map((d) => (
                    <tr key={d.day} className={styles.sigTr}>
                      <td className={styles.sigTd}>{shortDay(d.day)}</td>
                      <td className={styles.sigTd} style={NUM}>{d.view}</td>
                      <td className={styles.sigTd} style={NUM}>{d.start}</td>
                      <td className={styles.sigTd} style={NUM}>{d.finish}</td>
                      <td className={styles.sigTd} style={NUM}>{d.signup_click}</td>
                      <td className={styles.sigTd} style={NUM}>{d.signup}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className={styles.card}>
            <div className={styles.cardTitle}>Where they came from</div>
            <p className={styles.muted} style={{ marginTop: -4, marginBottom: 12 }}>
              The site that sent each browser the first time (or a utm_source tag on the link), all time.
              A LinkedIn post usually shows as linkedin.com or lnkd.in; apps often send no referrer and land in direct.
            </p>
            {data.sources.length === 0 && <p className={styles.muted}>Nothing counted yet.</p>}
            {data.sources.length > 0 && (
              <div style={{ overflowX: 'auto' }}>
                <table className={styles.sigTable}>
                  <tbody>
                    <tr>
                      <td className={styles.sigTd} style={TH}>Source</td>
                      <td className={styles.sigTd} style={{ ...TH, ...NUM }}>Opened</td>
                      <td className={styles.sigTd} style={{ ...TH, ...NUM }}>Began</td>
                      <td className={styles.sigTd} style={{ ...TH, ...NUM }}>Finished</td>
                      <td className={styles.sigTd} style={{ ...TH, ...NUM }}>Signed up</td>
                    </tr>
                    {data.sources.map((s) => (
                      <tr key={s.source} className={styles.sigTr}>
                        <td className={styles.sigTd}>{s.source}</td>
                        <td className={styles.sigTd} style={NUM}>{s.view}</td>
                        <td className={styles.sigTd} style={NUM}>{s.start}</td>
                        <td className={styles.sigTd} style={NUM}>{s.finish}</td>
                        <td className={styles.sigTd} style={NUM}>{s.signup}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
