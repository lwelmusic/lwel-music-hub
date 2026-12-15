'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'
import { usePlayer } from '../../components/PlayerProvider'
import { storage } from '../../lib/storage'

export default function Playlists() {
  const { dataSaver } = usePlayer()
  const [rows, setRows] = useState(null)
  useEffect(() => {
    supabase.from('playlists').select('id,title,description,position,playlist_songs(position,songs(id,cover_key))').eq('published', true).order('position')
      .then(({ data }) => setRows((data || []).map((p) => {
        const ss = (p.playlist_songs || []).filter((x) => x.songs).sort((a, b) => a.position - b.position)
        return { id: p.id, title: p.title, description: p.description, count: ss.length, cover: ss.map((x) => x.songs.cover_key).find(Boolean) || null }
      }).filter((p) => p.count > 0)))
  }, [])
  return (
    <>
      <h1 className="page-title">Playlists</h1>
      <p className="muted page-sub">Collections of songs chosen by LWEL. Press play on one and listen from start to finish.</p>
      {rows === null && <p className="muted">Loading…</p>}
      {rows && rows.length === 0 && <p className="note">No playlists yet. Check back soon.</p>}
      <div className="grid">
        {(rows || []).map((p) => (
          <article className="card" key={p.id}>
            <div className="artwrap">
              <Link href={`/playlist/${p.id}`} className="art plart" aria-label={p.title}>
                {p.cover && !dataSaver ? <img className="coverimg" alt="" src={storage.from('covers').getPublicUrl(p.cover).data.publicUrl} /> : '♪'}
              </Link>
            </div>
            <div><h3><Link href={`/playlist/${p.id}`}>{p.title}</Link></h3><small className="muted">{p.count} song{p.count === 1 ? '' : 's'}</small></div>
          </article>
        ))}
      </div>
    </>
  )
}
