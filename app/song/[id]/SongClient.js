'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase } from '../../../lib/supabase'
import { usePlayer } from '../../../components/PlayerProvider'
import { SITE_URL } from '../../../lib/site'
import HeartButton from '../../../components/HeartButton'
import PageHead from '../../../components/PageHead'
import TrackList from '../../../components/TrackList'
import HRow from '../../../components/HRow'
import SongCard from '../../../components/SongCard'
import { storage } from '../../../lib/storage'

const SEL = 'id,title,owner_id,cover_key,audio_key,plays,profiles(display_name)'
const coverUrl = (k) => (k ? storage.from('covers').getPublicUrl(k).data.publicUrl : null)
const az = (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })

export default function SongClient() {
  const { id } = useParams()
  const player = usePlayer()
  const [s, setS] = useState(undefined)
  const [more, setMore] = useState([])
  const [similar, setSimilar] = useState([])
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.from('songs').select('*, profiles(display_name), categories(name)').eq('id', id).maybeSingle().then(({ data }) => setS(data))
  }, [id])

  useEffect(() => {
    const t = setInterval(() => {
      if (document.hidden) return
      supabase.from('songs').select('views,plays,downloads').eq('id', id).maybeSingle()
        .then(({ data }) => { if (data) setS((p) => (p ? { ...p, ...data } : p)) })
    }, 10000)
    return () => clearInterval(t)
  }, [id])

  useEffect(() => {
    if (!s || s.status !== 'approved') return
    const k = 'viewed:' + id
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1') } catch (e) {}
    supabase.rpc('track_song', { p_song: id, p_kind: 'view' }).then(({ error }) => { if (error) console.error('count failed', error.message) })
  }, [s, id])

  useEffect(() => {
    if (!s || s.status !== 'approved') return
    supabase.from('songs').select(SEL).eq('status', 'approved').eq('owner_id', s.owner_id).neq('id', s.id)
      .then(({ data }) => setMore((data || []).sort(az)))
    if (s.category_id) {
      supabase.from('songs').select(SEL).eq('status', 'approved').eq('category_id', s.category_id).neq('owner_id', s.owner_id)
        .order('plays', { ascending: false }).limit(12).then(({ data }) => setSimilar(data || []))
    }
  }, [s?.id, s?.owner_id, s?.category_id, s?.status])

  if (s === undefined) return <p className="muted">Loading…</p>
  if (s === null) return <p className="muted">Song not found. <Link href="/discover" className="link">Browse all music</Link></p>

  const cover = coverUrl(s.cover_key)
  const artist = s.profiles?.display_name || 'LWEL'
  const me = { id: s.id, title: s.title, artist, audio_key: s.audio_key, cover, status: s.status }
  const now = player.track?.id === s.id && player.playing

  async function playHere() {
    if (player.track?.id === s.id) return player.play(me)
    const others = [...more].filter((x) => x.audio_key).sort(az)
      .map((x) => ({ id: x.id, title: x.title, artist: x.profiles?.display_name || 'LWEL', audio_key: x.audio_key, cover: coverUrl(x.cover_key), status: 'approved' }))
    player.playQueue([me, ...others], 0)
  }
  async function download() {
    setBusy(true)
    const name = (s.title + ' - ' + artist + '.mp3').replace(/[\\/:*?"<>|]/g, '')
    const { data, error } = await storage.from('audio').createSignedUrl(s.audio_key, 300, { download: name })
    setBusy(false)
    if (error || !data) return alert('Download is not available right now.')
    if (s.status === 'approved') supabase.rpc('track_song', { p_song: id, p_kind: 'download' }).then(({ error: e }) => { if (e) console.error('count failed', e.message) })
    window.location.href = data.signedUrl
  }
  const shareUrl = () => SITE_URL + '/song/' + id + '?v=' + (s.updated_at ? Date.parse(s.updated_at) : 0)
  const share = () => window.open('https://wa.me/?text=' + encodeURIComponent(s.title + ' on LWEL Music Hub ' + shareUrl()))
  const copy = async () => { try { await navigator.clipboard.writeText(shareUrl()); setCopied(true) } catch (e) {} }

  const meta = (
    <>
      <Link href={`/artist/${s.owner_id}`} className="link"><b>{artist}</b></Link>
      {s.categories?.name ? ' · ' + s.categories.name : ''}{s.language ? ' · ' + s.language : ''}
      {s.release_date ? ' · ' + new Date(s.release_date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''}
      <div className="muted small stat-line">{(s.views ?? 0).toLocaleString()} views · {(s.plays ?? 0).toLocaleString()} plays · {(s.downloads ?? 0).toLocaleString()} downloads</div>
    </>
  )

  return (
    <>
      <PageHead kicker="Song" title={s.title} art={!player.dataSaver ? cover : null} letter={s.title.charAt(0)} meta={meta}>
        {s.status !== 'approved' && <p className="note">Status: {s.status}. Only you and LWEL can see this song.{s.rejection_reason ? ' Reason: ' + s.rejection_reason : ''}</p>}
        <div className="acts">
          {s.audio_key ? <button className="btn" onClick={playHere}>{now ? '❚❚ Pause' : '▶ Play'}</button> : <span className="muted">No audio file yet.</span>}
          <HeartButton id={s.id} label />
          {s.audio_key && <button className="btn ghost" onClick={download} disabled={busy}>{busy ? 'Preparing…' : 'Download MP3'}</button>}
          {s.audio_key && player.track && player.track.id !== s.id && <button className="btn ghost" onClick={() => player.addNext(me)}>Play next</button>}
          <button className="btn ghost" onClick={share}>Share on WhatsApp</button>
          <button className="btn ghost" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
        </div>
      </PageHead>

      {(s.description || s.credits) && (
        <section className="sec first">
          <div className="sec-head"><h2>About this song</h2></div>
          {s.description && <p className="prose">{s.description}</p>}
          {s.credits && <p className="muted prose">Credits: {s.credits}</p>}
        </section>
      )}

      {more.length > 0 && (
        <section className="sec">
          <div className="sec-head"><h2>More from {artist}</h2><Link className="seeall" href={`/artist/${s.owner_id}`}>View profile</Link></div>
          <TrackList songs={more} showArtist={false} />
        </section>
      )}

      {similar.length > 0 && (
        <section className="sec">
          <div className="sec-head"><h2>You may also like</h2><p className="muted small">More {s.categories?.name || 'music'}</p></div>
          <HRow label="Similar songs">{similar.map((x) => <SongCard key={x.id} song={x} queue={similar} />)}</HRow>
        </section>
      )}

      <ReportForm songId={s.id} songTitle={s.title} />
    </>
  )
}

function ReportForm({ songId, songTitle }) {
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ name: '', email: '', details: '' })
  const [msg, setMsg] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function send(e) {
    e.preventDefault()
    const { error } = await supabase.from('rights_reports').insert({ song_id: songId, song_title: songTitle, reporter_name: f.name, reporter_email: f.email, details: f.details })
    setMsg(error ? 'Could not send: ' + error.message : 'Thank you. LWEL will review your report.')
    if (!error) setOpen(false)
  }
  return (
    <div className="reportbox">
      {msg && <p className="ok" role="status">{msg}</p>}
      {!open ? <button className="mini-btn" onClick={() => setOpen(true)}>Report a copyright concern</button> : (
        <form onSubmit={send} className="narrow">
          <label>Your name<input required value={f.name} onChange={set('name')} /></label>
          <label>Your email<input type="email" required value={f.email} onChange={set('email')} /></label>
          <label>What is the concern?<textarea required rows={4} value={f.details} onChange={set('details')} /></label>
          <button className="btn ghost">Send report</button>
        </form>
      )}
    </div>
  )
}
