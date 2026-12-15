'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '../lib/supabase'
import SongCard from '../components/SongCard'
import ArtistSlides from '../components/ArtistSlides'
import HRow from '../components/HRow'
import { DEFAULTS } from '../lib/defaults'
import { usePlayer } from '../components/PlayerProvider'
import { storage } from '../lib/storage'

const SEL = 'id,title,owner_id,cover_key,audio_key,plays,created_at,profiles(display_name)'
const GRADS = [
  'linear-gradient(135deg,#4facfe,#7c3aed)', 'linear-gradient(135deg,#f6853f,#ef4b7d)', 'linear-gradient(135deg,#6d28d9,#312e81)',
  'linear-gradient(135deg,#d946ef,#f43f5e)', 'linear-gradient(135deg,#0ea5a4,#2563eb)', 'linear-gradient(135deg,#f59e0b,#ef4444)'
]
const TYPES = { solo: 'Solo artist', choir: 'Choir', group: 'Singing group' }
const coverUrl = (k) => (k ? storage.from('covers').getPublicUrl(k).data.publicUrl : null)
const toTrack = (s) => ({ id: s.id, title: s.title, artist: s.profiles?.display_name || 'LWEL', audio_key: s.audio_key, cover: coverUrl(s.cover_key), status: 'approved' })
const playsText = (n) => `${(n || 0).toLocaleString()} play${n === 1 ? '' : 's'}`
const shortDate = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export default function Home() {
  const router = useRouter()
  const player = usePlayer()
  const { dataSaver } = player
  const [songs, setSongs] = useState(null)
  const [q, setQ] = useState('')
  const [site, setSite] = useState({})
  const [featured, setFeatured] = useState([])
  const [trending, setTrending] = useState({ real: false, rows: [] })
  const [playlists, setPlaylists] = useState([])
  const [artistsAll, setArtistsAll] = useState([])
  const [recentProfiles, setRecentProfiles] = useState([])

  useEffect(() => {
    supabase.from('songs').select(SEL + ',categories(name)').eq('status', 'approved').order('created_at', { ascending: false }).limit(300)
      .then(({ data }) => setSongs(data || []))
    supabase.from('profiles').select('id,display_name,profile_type,location,avatar_url,created_at').neq('role', 'admin').eq('suspended', false).order('created_at', { ascending: false }).limit(60)
      .then(({ data }) => {
        const rows = data || []
        setRecentProfiles(rows)
        setArtistsAll(rows.filter((r) => r.avatar_url).sort(() => Math.random() - 0.5).slice(0, 40))
      })
    supabase.from('site_content').select('key,value').in('key', ['home_headline', 'home_intro', 'announcement'])
      .then(({ data }) => { const m = {}; (data || []).forEach((r) => { m[r.key] = r.value }); setSite(m) })
    supabase.from('songs').select(SEL).eq('status', 'approved').eq('featured', true).limit(10)
      .then(({ data }) => setFeatured(data || []))
    supabase.rpc('trending_songs', { p_days: 7, p_limit: 12 }).then(async ({ data }) => {
      const ids = (data || []).map((r) => r.song_id)
      let rows = []
      if (ids.length) {
        const { data: s } = await supabase.from('songs').select(SEL).in('id', ids)
        rows = ids.map((id) => (s || []).find((x) => x.id === id)).filter(Boolean)
      }
      const real = rows.length >= 3
      if (rows.length < 8) {
        const { data: top } = await supabase.from('songs').select(SEL).eq('status', 'approved').gt('plays', 0).order('plays', { ascending: false }).limit(12)
        ;(top || []).forEach((x) => { if (rows.length < 12 && !rows.find((r) => r.id === x.id)) rows.push(x) })
      }
      setTrending({ real, rows })
    })
    supabase.from('playlists').select('id,title,position,playlist_songs(position,songs(id,cover_key))').eq('published', true).order('position')
      .then(({ data }) => setPlaylists((data || []).map((p) => {
        const ss = (p.playlist_songs || []).filter((x) => x.songs).sort((a, b) => a.position - b.position)
        return { id: p.id, title: p.title, count: ss.length, cover: ss.map((x) => x.songs.cover_key).find(Boolean) || null }
      }).filter((p) => p.count > 0)))
  }, [])

  const counts = useMemo(() => {
    const c = {}
    ;(songs || []).forEach((s) => { c[s.owner_id] = (c[s.owner_id] || 0) + 1 })
    return c
  }, [songs])
  const slides = useMemo(() => artistsAll.filter((a) => counts[a.id]).map((a) => ({ ...a, count: counts[a.id] })), [artistsAll, counts])
  const newArtists = useMemo(() => recentProfiles.filter((a) => counts[a.id]).slice(0, 5), [recentProfiles, counts])
  const categories = useMemo(() => {
    const c = {}
    ;(songs || []).forEach((s) => { const n = s.categories?.name; if (n) c[n] = (c[n] || 0) + 1 })
    return Object.entries(c).sort((a, b) => a[0].localeCompare(b[0]))
  }, [songs])

  const charts = trending.rows.slice(0, 5)
  const playFrom = (rows, i) => {
    const list = rows.filter((r) => r.audio_key)
    const idx = list.findIndex((x) => x.id === rows[i].id)
    if (idx >= 0) player.playQueue(list.map(toTrack), idx)
  }
  const startListening = () => {
    const rows = trending.rows.length ? trending.rows : (songs || [])
    const list = rows.filter((r) => r.audio_key)
    if (list.length) player.playQueue(list.map(toTrack), 0)
  }
  const search = (e) => { e.preventDefault(); router.push('/discover' + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : '')) }
  const thumb = (s) => (!dataSaver && s.cover_key ? <img className="cthumb" src={coverUrl(s.cover_key)} alt="" /> : <span className="cthumb ph">{s.title.charAt(0)}</span>)

  return (
    <>
      {site.announcement && <div className="banner" role="status">{site.announcement}</div>}
      <section className="hero3">
        <div className="hero3-copy">
          <p className="kicker">LWEL Music Hub</p>
          <h1>{site.home_headline || DEFAULTS.home_headline}</h1>
          <p className="lede">{site.home_intro || DEFAULTS.home_intro}</p>
          <div className="hero-btns">
            <button className="btn" onClick={startListening}>▶ Start listening</button>
            <Link className="btn ghost" href="/playlists">Explore playlists</Link>
          </div>
          <form className="search-wrap hero-search" onSubmit={search} role="search">
            <input className="search" type="search" placeholder="Search songs, choirs, artists" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <ul className="trust"><li>Free to listen</li><li>Free to download</li><li>No account needed</li></ul>
        </div>
        <div className="stage">
          <img src="/logo.jpg" alt="LWEL Music logo" width="700" height="700" />
          <i className="ring" /><i className="ring" /><i className="ring" />
        </div>
      </section>

      <div className="home-grid">
        <div className="home-main">
          {trending.rows.length > 0 && (
            <section className="sec first">
              <div className="sec-head"><h2>{trending.real ? 'Trending now' : 'Popular songs'}</h2><Link className="seeall" href="/discover?sort=popular">See all</Link></div>
              <HRow label="Trending songs">
                {trending.rows.map((s) => <SongCard key={s.id} song={s} queue={trending.rows} meta={'▶ ' + playsText(s.plays)} />)}
              </HRow>
            </section>
          )}

          {categories.length > 0 && (
            <section className="sec">
              <div className="sec-head"><h2>Browse by category</h2><Link className="seeall" href="/discover">All music</Link></div>
              <div className="tiles">
                {categories.map(([name, n], i) => (
                  <Link key={name} href={'/discover?cat=' + encodeURIComponent(name)} className="tile" style={{ background: GRADS[i % GRADS.length] }}>
                    <b>{name}</b><span>{n} song{n === 1 ? '' : 's'}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {featured.length > 0 && (
            <section className="sec">
              <div className="sec-head"><h2>Featured</h2><p className="muted small">Chosen by LWEL</p></div>
              <HRow label="Featured songs">{featured.map((s) => <SongCard key={s.id} song={s} queue={featured} />)}</HRow>
            </section>
          )}

          {songs && songs.length > 0 && (
            <section className="sec">
              <div className="sec-head"><h2>New releases</h2><Link className="seeall" href="/discover?sort=new">See all</Link></div>
              <HRow label="New releases">
                {songs.slice(0, 12).map((s) => <SongCard key={s.id} song={s} queue={songs.slice(0, 12)} meta={'Added ' + shortDate(s.created_at)} />)}
              </HRow>
            </section>
          )}

          {playlists.length > 0 && (
            <section className="sec">
              <div className="sec-head"><h2>Playlists</h2><Link className="seeall" href="/playlists">See all</Link></div>
              <HRow label="Playlists">
                {playlists.map((p) => (
                  <article className="card" key={p.id}>
                    <div className="artwrap">
                      <Link href={`/playlist/${p.id}`} className="art plart" aria-label={p.title}>
                        {p.cover && !dataSaver ? <img className="coverimg" alt="" src={coverUrl(p.cover)} /> : '♪'}
                      </Link>
                    </div>
                    <div><h3><Link href={`/playlist/${p.id}`}>{p.title}</Link></h3><small className="muted">{p.count} song{p.count === 1 ? '' : 's'}</small></div>
                  </article>
                ))}
              </HRow>
            </section>
          )}

          {slides.length > 0 && <ArtistSlides artists={slides} songs={songs || []} />}

          {songs === null && <p className="muted">Loading music…</p>}
          {songs && songs.length === 0 && <p className="note">No songs have been published yet. Artists and choirs can <Link href="/register" className="link">register to share the first one</Link>.</p>}
        </div>

        <aside className="home-side">
          {charts.length > 0 && (
            <div className="panel">
              <h2 className="panel-title">{trending.real ? 'Top charts this week' : 'Most played'}</h2>
              <ol className="chart-list">
                {charts.map((s, i) => (
                  <li key={s.id} className="chart-item">
                    <span className="rank">{i + 1}</span>
                    {thumb(s)}
                    <span className="ctext"><Link href={`/song/${s.id}`}>{s.title}</Link><small>{s.profiles?.display_name} · {playsText(s.plays)}</small></span>
                    <button className="mini-play" onClick={() => playFrom(charts, i)} aria-label={'Play ' + s.title}>▶</button>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {newArtists.length > 0 && (
            <div className="panel">
              <h2 className="panel-title">New artists</h2>
              <ul className="chart-list">
                {newArtists.map((a) => (
                  <li key={a.id} className="chart-item">
                    <span className="cthumb round ph">{a.avatar_url && !dataSaver ? <img src={a.avatar_url} alt="" /> : a.display_name.charAt(0)}</span>
                    <span className="ctext"><Link href={`/artist/${a.id}`}>{a.display_name}</Link><small>{TYPES[a.profile_type]}{a.location ? ' · ' + a.location : ''}</small></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <p className="cta-row"><Link className="btn" href="/discover">Browse all music</Link></p>
    </>
  )
}
