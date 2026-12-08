'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const METRICS = { views: ['Views', 'var(--cyan)'], plays: ['Plays', 'var(--green)'], downloads: ['Downloads', 'var(--purple)'] }
const RANGES = { '14': 'Last 14 days', '30': 'Last 30 days', all: 'Since the beginning' }
const MILESTONES = [50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000]
const kampala = (ms) => new Date(ms + 3 * 3600 * 1000).toISOString().slice(0, 10)
const addDays = (day, n) => kampala(Date.parse(day + 'T00:00:00Z') + n * 864e5 - 3 * 3600 * 1000 + 3 * 3600 * 1000)
const label = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })

async function loadDaily() {
  let all = [], from = 0
  for (let n = 0; n < 10; n++) {
    const { data } = await supabase.from('song_daily_stats').select('day,views,plays,downloads').order('day').range(from, from + 999)
    if (!data) break
    all = all.concat(data)
    if (data.length < 1000) break
    from += 1000
  }
  return all
}

export default function StatsChart({ ownerId }) {
  const [rows, setRows] = useState(null)
  const [all, setAll] = useState(null)
  const [metric, setMetric] = useState('views')
  const [range, setRange] = useState('30')

  useEffect(() => {
    const load = async () => {
      setRows(await loadDaily())
      let q = supabase.from('songs').select('views,plays,downloads')
      if (ownerId) q = q.eq('owner_id', ownerId)
      const { data } = await q
      setAll(data || [])
    }
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, 60000)
    return () => clearInterval(t)
  }, [ownerId])

  if (!rows || !all) return null

  const today = kampala(Date.now())
  const totalAll = all.reduce((a, r) => a + (r[metric] || 0), 0)
  const byDay = {}
  rows.forEach((r) => { byDay[r.day] = (byDay[r.day] || 0) + (r[metric] || 0) })
  const sumDaily = Object.values(byDay).reduce((a, b) => a + b, 0)
  const baseline = Math.max(0, totalAll - sumDaily) // counted before daily records began

  const firstDay = rows.length ? rows[0].day : today
  const start = range === 'all' ? (firstDay < addDays(today, -13) ? firstDay : addDays(today, -13)) : addDays(today, -(Number(range) - 1))
  let run = baseline
  Object.keys(byDay).forEach((d) => { if (d < start) run += byDay[d] })
  const days = [], vals = []
  for (let d = start; d <= today; d = addDays(d, 1)) { run += byDay[d] || 0; days.push(d); vals.push(run) }

  const last7 = Array.from({ length: 7 }, (_, k) => byDay[addDays(today, -k)] || 0).reduce((a, b) => a + b, 0)
  const gained = vals[vals.length - 1] - (vals[0] - (byDay[start] || 0))
  const passed = [...MILESTONES].reverse().find((m) => totalAll >= m)
  const next = MILESTONES.find((m) => totalAll < m)

  const W = 600, H = 200, PX = 14, top = 18, base = H - 26
  const min = vals[0] - (byDay[start] || 0), maxv = vals[vals.length - 1]
  const span = Math.max(1, maxv - min)
  const pts = vals.map((v, k) => [PX + (vals.length === 1 ? 0 : (k * (W - PX * 2)) / (vals.length - 1)), base - ((v - min) / span) * (base - top)])
  const line = pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  const area = line + ` L${pts[pts.length - 1][0].toFixed(1)} ${base} L${pts[0][0].toFixed(1)} ${base} Z`
  const color = METRICS[metric][1]
  const lastPt = pts[pts.length - 1]

  return (
    <div className="chartbox">
      <div className="chart-top">
        <div>
          <p className="muted small">Total {METRICS[metric][0].toLowerCase()} so far</p>
          <p className="bignum">{totalAll.toLocaleString()}</p>
          <p className="small"><span className="gain">+{last7.toLocaleString()}</span> <span className="muted">in the last 7 days</span></p>
        </div>
        <div className="chips" role="group" aria-label="Choose what to show">
          {Object.entries(METRICS).map(([k, [l]]) => <button key={k} className="chip" aria-pressed={metric === k} onClick={() => setMetric(k)}>{l}</button>)}
        </div>
      </div>
      <div className="chips" role="group" aria-label="Choose the period">
        {Object.entries(RANGES).map(([k, l]) => <button key={k} className="chip" aria-pressed={range === k} onClick={() => setRange(k)}>{l}</button>)}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" className="chart"
        aria-label={`Running total of ${METRICS[metric][0].toLowerCase()}: ${vals[vals.length - 1]} now, up ${gained} in this period`}>
        <line x1={PX} x2={W - PX} y1={base} y2={base} style={{ stroke: 'var(--line)' }} />
        <path d={area} style={{ fill: color, opacity: 0.16 }} />
        <path d={line} style={{ fill: 'none', stroke: color, strokeWidth: 2.5 }} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={lastPt[0]} cy={lastPt[1]} r="4.5" style={{ fill: color }} />
        <text x={PX} y={H - 8} fontSize="10" style={{ fill: 'var(--muted)' }}>{label(days[0])}</text>
        <text x={W / 2} y={H - 8} textAnchor="middle" fontSize="10" style={{ fill: 'var(--muted)' }}>{label(days[Math.floor(days.length / 2)])}</text>
        <text x={W - PX} y={H - 8} textAnchor="end" fontSize="10" style={{ fill: 'var(--muted)' }}>{label(days[days.length - 1])}</text>
        <text x={Math.min(W - PX, Math.max(PX + 30, lastPt[0]))} y={Math.max(12, lastPt[1] - 10)} textAnchor="end" fontSize="12" fontWeight="700" style={{ fill: 'var(--text)' }}>{vals[vals.length - 1].toLocaleString()}</text>
      </svg>
      <p className="muted small">
        The line is a running total: it only goes up as people listen. {baseline > 0 ? `${baseline.toLocaleString()} were counted before day-by-day records began, and they are included. ` : ''}
        {gained > 0 ? `Up ${gained.toLocaleString()} in this period. ` : ''}
      </p>
      {passed && <p className="milestone">Milestone reached: {passed.toLocaleString()} {METRICS[metric][0].toLowerCase()}.{next ? ` ${(next - totalAll).toLocaleString()} more to reach ${next.toLocaleString()}.` : ''}</p>}
      {!passed && next && <p className="milestone">{(next - totalAll).toLocaleString()} more {METRICS[metric][0].toLowerCase()} to reach your first milestone of {next.toLocaleString()}.</p>}
    </div>
  )
}
