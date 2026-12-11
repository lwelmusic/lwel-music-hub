'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'
import SongCard from '../../components/SongCard'
import { getRecent, useLikes } from '../../lib/likes'

const SEL = 'id,title,owner_id,cover_key,audio_key,profiles(display_name)'

export default function Library() {
  const { likes } = useLikes()
  const [recent, setRecent] = useState([])
  const [byId, setById] = useState(null)

  useEffect(() => { setRecent(getRecent()) }, [])
  useEffect(() => {
    const ids = [...new Set([...likes, ...recent])]
    if (!ids.length) { setById({}); return }
    supabase.from('songs').select(SEL).in('id', ids).eq('status', 'approved').then(({ data }) => {
      const m = {}; (data || []).forEach((s) => { m[s.id] = s }); setById(m)
    })
  }, [likes, recent])

  const pick = (ids) => ids.map((id) => byId && byId[id]).filter(Boolean)
  const liked = pick(likes), played = pick(recent).slice(0, 12)

  return (
    <>
      <h1 className="page-title">Your library</h1>
      <p className="muted page-sub">Songs you save with the heart, and songs you played recently. They are kept on this device, so you do not need an account.</p>
      {byId === null && <p className="muted">Loading…</p>}
      <section className="sec first">
        <div className="sec-head"><h2>Saved songs</h2><p className="muted small">{liked.length}</p></div>
        {byId && liked.length === 0 ? <p className="note">You have not saved any songs yet. Tap the heart on a song to keep it here.</p> :
          <div className="grid">{liked.map((s) => <SongCard key={s.id} song={s} queue={liked} />)}</div>}
      </section>
      {played.length > 0 && (
        <section className="sec">
          <div className="sec-head"><h2>Recently played</h2></div>
          <div className="grid">{played.map((s) => <SongCard key={s.id} song={s} queue={played} />)}</div>
        </section>
      )}
      <p className="cta-row"><Link className="btn" href="/discover">Find more music</Link></p>
    </>
  )
}
