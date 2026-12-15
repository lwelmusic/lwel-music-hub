'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../lib/supabase'
import { usePlayer } from './PlayerProvider'
import { storage } from '../lib/storage'

const TYPES = { solo: 'Solo artist', choir: 'Choir', group: 'Singing group' }
const coverUrl = (k) => (k ? storage.from('covers').getPublicUrl(k).data.publicUrl : null)

export default function ArtistSlides({ artists, songs }) {
  const player = usePlayer()
  const ref = useRef(null)
  const idx = useRef(0)
  const [i, setI] = useState(0)
  const [max, setMax] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(false)

  const measure = useCallback(() => {
    const el = ref.current
    if (!el || !el.children[0]) return { step: 1, maxI: 0 }
    const step = el.children[0].offsetWidth + 16
    const visible = Math.max(1, Math.floor((el.clientWidth + 16) / step))
    return { step, maxI: Math.max(0, artists.length - visible) }
  }, [artists.length])

  const go = useCallback((n) => {
    const el = ref.current
    if (!el) return
    const { step, maxI } = measure()
    const k = n < 0 ? maxI : n > maxI ? 0 : n
    idx.current = k
    setI(k); setMax(maxI)
    el.scrollTo({ left: k * step, behavior: 'smooth' })
  }, [measure])

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    setMax(measure().maxI)
    const onResize = () => setMax(measure().maxI)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [measure])

  useEffect(() => {
    if (paused || reduced || artists.length < 2) return
    const t = setInterval(() => { if (!document.hidden) go(idx.current + 1) }, 4500)
    return () => clearInterval(t)
  }, [paused, reduced, artists.length, go])

  function onScroll() {
    const { step } = measure()
    const k = Math.round(ref.current.scrollLeft / step)
    idx.current = k; setI(k)
  }

  function playArtist(a) {
    const tracks = songs.filter((s) => s.owner_id === a.id && s.audio_key).sort((x, y) => x.title.localeCompare(y.title, undefined, { sensitivity: 'base' }))
      .map((s) => ({ id: s.id, title: s.title, artist: a.display_name, audio_key: s.audio_key, cover: coverUrl(s.cover_key), status: 'approved' }))
    if (tracks.length) player.playQueue(tracks, 0)
  }

  return (
    <section className="slides-sec" aria-roledescription="carousel" aria-label="Meet our artists">
      <div className="slides-head">
        <h2>Meet our artists</h2>
        <Link className="seeall" href="/artists">See all artists</Link>
        <div className="slides-ctl sr-only">
          <button className="mini-btn" onClick={() => setPaused(!paused)} aria-pressed={paused}>{paused ? 'Resume slides' : 'Pause slides'}</button>
          <button className="mini-btn" onClick={() => go(idx.current - 1)} aria-label="Previous artists">‹</button>
          <button className="mini-btn" onClick={() => go(idx.current + 1)} aria-label="Next artists">›</button>
        </div>
      </div>
      <div className="slides" ref={ref} onScroll={onScroll}
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)} onFocus={() => setPaused(true)}>
        {artists.map((a, n) => (
          <article className="slide" key={a.id} aria-roledescription="slide" aria-label={`${n + 1} of ${artists.length}`}>
            <Link href={`/artist/${a.id}`} className="slide-pic" aria-label={a.display_name}>
              {a.avatar_url && !player.dataSaver ? <img src={a.avatar_url} alt="" /> : <span>{a.display_name.charAt(0)}</span>}
            </Link>
            <div className="slide-info">
              <h3><Link href={`/artist/${a.id}`}>{a.display_name}</Link></h3>
              <p className="muted small">{TYPES[a.profile_type]}{a.location ? ' · ' + a.location : ''}</p>
              <p className="muted small">{a.count} song{a.count === 1 ? '' : 's'}</p>
              <div className="acts">
                <button className="btn" onClick={() => playArtist(a)}>▶ Play</button>
                <Link className="btn ghost" href={`/artist/${a.id}`}>View profile</Link>
              </div>
            </div>
          </article>
        ))}
      </div>
      {max > 0 && (
        <div className="dots sr-only" role="group" aria-label="Choose slide">
          {Array.from({ length: max + 1 }, (_, k) => (
            <button key={k} className={'dot' + (k === i ? ' on' : '')} onClick={() => go(k)} aria-label={`Show slide ${k + 1}`} aria-current={k === i} />
          ))}
        </div>
      )}
    </section>
  )
}
