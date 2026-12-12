'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'
import SongCard from '../../components/SongCard'

const PAGE = 24
const az = (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })

export default function Discover() {
  const [songs, setSongs] = useState(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('All')
  const [lang, setLang] = useState('All')
  const [sort, setSort] = useState('az')
  const [shown, setShown] = useState(PAGE)

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search)
    setQ(sp.get('q') || '')
    if (['az', 'new', 'popular'].includes(sp.get('sort'))) setSort(sp.get('sort'))
    if (sp.get('cat')) setCat(sp.get('cat'))
    const onSearch = (e) => { setQ(e.detail.q || ''); setShown(PAGE) }
    window.addEventListener('lwel-search', onSearch)
    supabase.from('songs').select('id,title,owner_id,cover_key,audio_key,language,plays,created_at,profiles(display_name),categories(name)')
      .eq('status', 'approved').limit(1000).then(({ data }) => setSongs(data || []))
    return () => window.removeEventListener('lwel-search', onSearch)
  }, [])

  const cats = useMemo(() => ['All', ...new Set((songs || []).map((s) => s.categories?.name).filter(Boolean))].sort((a, b) => (a === 'All' ? -1 : b === 'All' ? 1 : a.localeCompare(b))), [songs])
  const langs = useMemo(() => ['All', ...new Set((songs || []).map((s) => s.language).filter(Boolean))], [songs])
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    const r = (songs || []).filter((s) =>
      (cat === 'All' || s.categories?.name === cat) && (lang === 'All' || s.language === lang) &&
      [s.title, s.profiles?.display_name, s.categories?.name, s.language].join(' ').toLowerCase().includes(t))
    if (sort === 'az') r.sort(az)
    else if (sort === 'popular') r.sort((a, b) => (b.plays || 0) - (a.plays || 0))
    else r.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    return r
  }, [songs, q, cat, lang, sort])
  const reset = (fn) => (v) => { fn(v); setShown(PAGE) }

  return (
    <>
      <h1 className="page-title">Discover</h1>
      <p className="muted page-sub">Every published song, in A to Z order. Tap play and the music keeps going.</p>
      <div className="toolbar">
        <input className="search wide" type="search" placeholder="Search songs, choirs, artists" aria-label="Search" value={q} onChange={(e) => reset(setQ)(e.target.value)} />
        <div className="chips" role="group" aria-label="Filter by category">
          {cats.map((c) => <button key={c} className="chip" aria-pressed={c === cat} onClick={() => reset(setCat)(c)}>{c}</button>)}
        </div>
        <div className="filters">
          <label className="inline">Language
            <select value={lang} onChange={(e) => reset(setLang)(e.target.value)}>{langs.map((l) => <option key={l}>{l}</option>)}</select>
          </label>
          <label className="inline">Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="az">A to Z</option><option value="new">Newest</option><option value="popular">Most played</option>
            </select>
          </label>
          {songs && <span className="muted small">{list.length} song{list.length === 1 ? '' : 's'}</span>}
        </div>
      </div>
      {songs === null && <p className="muted">Loading music…</p>}
      {songs && list.length === 0 && (
        <p className="note">
          {songs.length === 0 ? 'No songs have been published yet. ' : 'No songs match your search or filters.'}
          {songs.length === 0 && <Link href="/register" className="link">Artists can register to share the first one.</Link>}
        </p>
      )}
      <div className="grid">{list.slice(0, shown).map((s) => <SongCard key={s.id} song={s} queue={list} />)}</div>
      {list.length > shown && <p style={{ textAlign: 'center', marginTop: 24 }}><button className="btn ghost" onClick={() => setShown(shown + PAGE)}>Show more</button></p>}
    </>
  )
}
