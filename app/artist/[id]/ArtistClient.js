'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase } from '../../../lib/supabase'
import { usePlayer } from '../../../components/PlayerProvider'
import { SITE_URL } from '../../../lib/site'
import PageHead from '../../../components/PageHead'
import TrackList from '../../../components/TrackList'
import { storage } from '../../../lib/storage'

const TYPES = { solo: 'Solo artist', choir: 'Choir', group: 'Singing group' }
const coverUrl = (k) => (k ? storage.from('covers').getPublicUrl(k).data.publicUrl : null)
const toTrack = (s, name) => ({ id: s.id, title: s.title, artist: name, audio_key: s.audio_key, cover: coverUrl(s.cover_key), status: 'approved' })

export default function ArtistClient() {
  const { id } = useParams()
  const player = usePlayer()
  const [p, setP] = useState(undefined)
  const [songs, setSongs] = useState([])
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    supabase.from('profiles').select('*').eq('id', id).maybeSingle().then(({ data }) => setP(data))
    supabase.from('songs').select('id,title,owner_id,cover_key,audio_key,plays,profiles(display_name)').eq('owner_id', id).eq('status', 'approved')
      .then(({ data }) => setSongs((data || []).sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }))))
  }, [id])

  if (p === undefined) return <p className="muted">Loading…</p>
  if (p === null) return <p className="muted">Profile not found. <Link href="/artists" className="link">See all artists</Link></p>

  const tracks = songs.filter((s) => s.audio_key).map((s) => toTrack(s, p.display_name))
  const popular = [...songs].filter((s) => (s.plays || 0) > 0).sort((a, b) => (b.plays || 0) - (a.plays || 0)).slice(0, 5)
  const totalPlays = songs.reduce((a, s) => a + (s.plays || 0), 0)
  const url = SITE_URL + '/artist/' + id + '?v=' + (p.updated_at ? Date.parse(p.updated_at) : 0)
  const text = 'Listen to ' + p.display_name + ' on LWEL Music Hub'
  const share = () => {
    if (navigator.share) navigator.share({ title: p.display_name, text, url }).catch(() => {})
    else window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url))
  }
  const shuffle = () => {
    const t = [...tracks]
    for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [t[i], t[j]] = [t[j], t[i]] }
    player.playQueue(t, 0)
  }
  const whatsapp = () => window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url))
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true) } catch (e) {} }

  const meta = (
    <>
      {p.location ? p.location + ' · ' : ''}{songs.length} song{songs.length === 1 ? '' : 's'} · {totalPlays.toLocaleString()} plays
    </>
  )

  return (
    <>
      <PageHead kicker={TYPES[p.profile_type] || 'Artist'} title={p.display_name} art={!player.dataSaver ? p.avatar_url : null} letter={p.display_name.charAt(0)} round meta={meta}>
        <div className="acts">
          <button className="btn" disabled={!tracks.length} onClick={() => player.playQueue(tracks, 0)}>▶ Play all</button>
          <button className="btn ghost" disabled={tracks.length < 2} onClick={shuffle}>Shuffle</button>
          <button className="btn ghost" onClick={share}>Share</button>
          <button className="btn ghost" onClick={whatsapp}>WhatsApp</button>
          <button className="btn ghost" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
        </div>
      </PageHead>

      {p.bio && <section className="sec first"><div className="sec-head"><h2>About</h2></div><p className="prose">{p.bio}</p></section>}

      {popular.length >= 4 && (
        <section className="sec">
          <div className="sec-head"><h2>Popular</h2><p className="muted small">Most played</p></div>
          <TrackList songs={popular} showArtist={false} />
        </section>
      )}

      <section className="sec">
        <div className="sec-head"><h2>All songs</h2><p className="muted small">A to Z. Playing continues with more music.</p></div>
        {songs.length === 0 ? <p className="muted">No published songs yet.</p> : <TrackList songs={songs} showArtist={false} />}
      </section>
    </>
  )
}
