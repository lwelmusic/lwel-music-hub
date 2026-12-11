'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase } from '../../../lib/supabase'
import SongCard from '../../../components/SongCard'
import Avatar from '../../../components/Avatar'
import { usePlayer } from '../../../components/PlayerProvider'
import { SITE_URL } from '../../../lib/site'

const TYPES = { solo: 'Solo artist', choir: 'Choir', group: 'Singing group' }
const coverUrl = (k) => (k ? supabase.storage.from('covers').getPublicUrl(k).data.publicUrl : null)

export default function ArtistClient() {
  const { id } = useParams()
  const player = usePlayer()
  const [p, setP] = useState(undefined)
  const [songs, setSongs] = useState([])
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    supabase.from('profiles').select('*').eq('id', id).maybeSingle().then(({ data }) => setP(data))
    supabase.from('songs').select('id,title,owner_id,cover_key,audio_key,profiles(display_name)').eq('owner_id', id).eq('status', 'approved')
      .then(({ data }) => setSongs((data || []).sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }))))
  }, [id])

  if (p === undefined) return <p className="muted">Loading…</p>
  if (p === null) return <p className="muted">Profile not found. <Link href="/" className="link">Back to music</Link></p>

  const tracks = songs.filter((s) => s.audio_key).map((s) => ({ id: s.id, title: s.title, artist: p.display_name, audio_key: s.audio_key, cover: coverUrl(s.cover_key), status: 'approved' }))
  const url = SITE_URL + '/artist/' + id + '?v=' + (p.updated_at ? Date.parse(p.updated_at) : 0)
  const text = 'Listen to ' + p.display_name + ' on LWEL Music Hub'
  const share = () => {
    if (navigator.share) navigator.share({ title: p.display_name, text, url }).catch(() => {})
    else window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url))
  }
  const whatsapp = () => window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url))
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true) } catch (e) {} }

  return (
    <>
      <Link href="/artists" className="back">‹ All artists</Link>
      <div className="ap">
        <Avatar profile={p} size={140} />
        <div>
          <h1>{p.display_name}</h1>
          <p className="by">{TYPES[p.profile_type]}{p.location ? ' · ' + p.location : ''}</p>
          <p>{p.bio || 'This artist has not added a biography yet.'}</p>
          <div className="acts">
            <button className="btn" disabled={!tracks.length} onClick={() => player.playQueue(tracks, 0)}>▶ Play all</button>
            <button className="btn ghost" onClick={share}>Share</button>
            <button className="btn ghost" onClick={whatsapp}>WhatsApp</button>
            <button className="btn ghost" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
          </div>
        </div>
      </div>
      <div className="sec-head" style={{ marginTop: 40 }}><h2>Songs ({songs.length})</h2><p className="muted small">A to Z. Playing continues with more music.</p></div>
      {songs.length === 0 && <p className="muted">No published songs yet.</p>}
      <div className="grid">{songs.map((s) => <SongCard key={s.id} song={s} queue={songs} />)}</div>
    </>
  )
}
