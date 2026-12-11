'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'
import { usePlayer } from '../../components/PlayerProvider'

const TYPES = { solo: 'Solo artist', choir: 'Choir', group: 'Singing group' }

export default function Artists() {
  const { dataSaver } = usePlayer()
  const [rows, setRows] = useState(null)
  const [q, setQ] = useState('')

  useEffect(() => {
    Promise.all([
      supabase.from('profiles').select('id,display_name,profile_type,location,avatar_url').neq('role', 'admin').eq('suspended', false).limit(1000),
      supabase.from('songs').select('owner_id').eq('status', 'approved').limit(1000)
    ]).then(([p, s]) => {
      const counts = {}
      ;(s.data || []).forEach((x) => { counts[x.owner_id] = (counts[x.owner_id] || 0) + 1 })
      setRows((p.data || []).filter((a) => counts[a.id]).map((a) => ({ ...a, count: counts[a.id] }))
        .sort((a, b) => a.display_name.localeCompare(b.display_name, undefined, { sensitivity: 'base' })))
    })
  }, [])

  const groups = useMemo(() => {
    const t = q.trim().toLowerCase()
    const out = {}
    ;(rows || []).filter((a) => !t || (a.display_name + ' ' + (a.location || '')).toLowerCase().includes(t)).forEach((a) => {
      const L = /[A-Za-z]/.test(a.display_name.charAt(0)) ? a.display_name.charAt(0).toUpperCase() : '#'
      ;(out[L] = out[L] || []).push(a)
    })
    return Object.entries(out)
  }, [rows, q])

  return (
    <>
      <h1 className="page-title">Artists and choirs</h1>
      <p className="muted page-sub">Everyone who shares music on LWEL Music Hub, in A to Z order.</p>
      <div className="toolbar"><input className="search wide" type="search" placeholder="Search by name or place" aria-label="Search artists" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {rows === null && <p className="muted">Loading…</p>}
      {rows && groups.length === 0 && <p className="note">{rows.length === 0 ? 'No artists have published songs yet.' : 'No artists match your search.'}</p>}
      {groups.length > 1 && (
        <nav className="azbar" aria-label="Jump to a letter">{groups.map(([L]) => <a key={L} href={`#letter-${L}`}>{L}</a>)}</nav>
      )}
      {groups.map(([L, list]) => (
        <section key={L} id={`letter-${L}`} className="letter-sec">
          <h2 className="letter">{L}</h2>
          <div className="grid agrid">
            {list.map((a) => (
              <Link key={a.id} href={`/artist/${a.id}`} className="card acard">
                <span className="apic">{a.avatar_url && !dataSaver ? <img src={a.avatar_url} alt="" /> : a.display_name.charAt(0)}</span>
                <span className="aname">{a.display_name}</span>
                <small className="muted">{TYPES[a.profile_type]}{a.location ? ' · ' + a.location : ''}</small>
                <small className="muted">{a.count} song{a.count === 1 ? '' : 's'}</small>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
