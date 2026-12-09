'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { SUPABASE_URL, SUPABASE_KEY } from '../../lib/supabase'

const WHATSAPP = '256779390155'

// Any reply at all (even an error page) proves the service can be reached from this network.
async function reach(url, headers) {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 12000)
  const t0 = performance.now()
  try {
    const r = await fetch(url, { headers, signal: ctl.signal, cache: 'no-store' })
    return { ok: true, ms: Math.round(performance.now() - t0), status: r.status }
  } catch (e) {
    return { ok: false, ms: Math.round(performance.now() - t0), error: ctl.signal.aborted ? 'timed out' : 'blocked or no connection' }
  } finally {
    clearTimeout(timer)
  }
}

export default function Check() {
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  async function run() {
    setBusy(true); setRes(null); setCopied(false)
    const h = { apikey: SUPABASE_KEY }
    const [api, auth, storage] = await Promise.all([
      reach(`${SUPABASE_URL}/rest/v1/categories?select=id&limit=1`, h),
      reach(`${SUPABASE_URL}/auth/v1/health`, h),
      reach(`${SUPABASE_URL}/storage/v1/object/public/covers/check`, h)
    ])
    const c = navigator.connection || {}
    setRes({
      time: new Date().toISOString(),
      online: navigator.onLine,
      network: [c.effectiveType, c.saveData ? 'data saver on' : ''].filter(Boolean).join(', ') || 'unknown',
      device: navigator.userAgent.slice(0, 110),
      tests: [
        { label: 'This website', r: { ok: true, ms: 0 } },
        { label: 'Songs and accounts service', r: api },
        { label: 'Sign-in service', r: auth },
        { label: 'Music storage', r: storage }
      ]
    })
    setBusy(false)
  }
  useEffect(() => { run() }, [])

  const failed = res ? res.tests.filter((t) => !t.r.ok) : []
  const report = res ? [
    'LWEL Music Hub connection check',
    'Time: ' + res.time,
    'Online: ' + (res.online ? 'yes' : 'no'),
    'Network: ' + res.network,
    'Device: ' + res.device,
    ...res.tests.map((t) => `${t.label}: ${t.r.ok ? 'reachable (' + t.r.ms + ' ms)' : 'FAILED (' + t.r.error + ')'}`)
  ].join('\n') : ''

  async function copy() { try { await navigator.clipboard.writeText(report); setCopied(true) } catch (e) {} }

  return (
    <div className="formbox">
      <Link href="/" className="back">‹ Home</Link>
      <h1>Connection check</h1>
      <p className="muted">If songs will not load or uploads fail, this checks whether your internet connection can reach each part of LWEL Music Hub.</p>
      {!res ? <p className="muted" role="status">Checking…</p> : (
        <>
          <ul className="plain">
            {res.tests.map((t) => (
              <li key={t.label}><span>{t.label}</span><span className={t.r.ok ? 'ok' : 'error'}>{t.r.ok ? 'Reachable' : 'Failed: ' + t.r.error}</span></li>
            ))}
          </ul>
          {failed.length === 0 ? (
            <p className="ok" role="status">Everything is reachable from your connection. If something still fails, the connection may be weak or slow. Try again on a stronger signal.</p>
          ) : (
            <div className="note" role="status">
              <p><b>Your connection cannot reach part of the service.</b> This is usually your network, not the site. Please try:</p>
              <p>1. Switch between Wi-Fi and mobile data.<br />
                2. Android: Settings, Network, Private DNS, choose the hostname option, and enter <b>dns.google</b>. iPhone or computer: use Cloudflare's free 1.1.1.1 app.<br />
                3. Turn off any VPN or data-saving mode, then check again.</p>
            </div>
          )}
          <div className="acts">
            <button className="btn" onClick={run} disabled={busy}>{busy ? 'Checking…' : 'Check again'}</button>
            <button className="btn ghost" onClick={copy}>{copied ? 'Report copied' : 'Copy report'}</button>
            <a className="btn ghost" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(report)}`}>Send report to LWEL on WhatsApp</a>
          </div>
        </>
      )}
    </div>
  )
}
