'use client'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../lib/supabase'
import { addRecent } from '../lib/likes'
import { storage } from '../lib/storage'

const Ctx = createContext({ track: null, playing: false, play: () => {}, playQueue: () => {}, addNext: () => {}, dataSaver: false, setDataSaver: () => {} })
export const usePlayer = () => useContext(Ctx)

const trackOf = (s) => ({ id: s.id, title: s.title, artist: s.profiles?.display_name || 'LWEL', audio_key: s.audio_key, status: 'approved',
  cover: s.cover_key ? storage.from('covers').getPublicUrl(s.cover_key).data.publicUrl : null })
const fmt = (t) => (isFinite(t) ? Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') : '0:00')

export default function PlayerProvider({ children }) {
  const audioRef = useRef(null)
  const trackRef = useRef(null)
  const retries = useRef(0)
  const queueRef = useRef([])
  const idxRef = useRef(0)
  const urlCache = useRef({})
  const [track, setTrack] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [dur, setDur] = useState(0)
  const [queue, setQueue] = useState([])
  const [qi, setQi] = useState({ i: 0, n: 0 })
  const [expanded, setExpanded] = useState(false)
  const [repeat, setRepeat] = useState('off')
  const [volume, setVolume] = useState(1)
  const [dataSaver, setDS] = useState(false)
  const [autoplay, setAutoplayState] = useState(true)
  const autoRef = useRef(true)
  const refilling = useRef(false)

  useEffect(() => {
    try {
      setDS(localStorage.getItem('lwel_datasaver') === '1')
      if (localStorage.getItem('lwel_autoplay') === '0') { autoRef.current = false; setAutoplayState(false) }
    } catch (e) {}
  }, [])
  const setAutoplay = (v) => { autoRef.current = v; setAutoplayState(v); try { localStorage.setItem('lwel_autoplay', v ? '1' : '0') } catch (e) {} }
  const setDataSaver = (v) => { setDS(v); try { localStorage.setItem('lwel_datasaver', v ? '1' : '0') } catch (e) {} }
  useEffect(() => { if (audioRef.current) audioRef.current.volume = volume }, [volume])

  const setQ = useCallback((list, idx) => {
    queueRef.current = list; idxRef.current = idx
    setQueue(list); setQi({ i: idx, n: list.length })
  }, [])

  const close = useCallback(() => {
    const a = audioRef.current
    if (a) { a.pause(); a.removeAttribute('src'); a.load() }
    trackRef.current = null
    setQ([], 0)
    setTrack(null); setPlaying(false); setTime(0); setDur(0); setExpanded(false)
  }, [setQ])

  const getUrl = useCallback(async (t) => {
    const c = urlCache.current[t.id]
    if (c && c.exp > Date.now()) return c.url
    const { data } = await storage.from('audio').createSignedUrl(t.audio_key, 3600)
    if (!data?.signedUrl) return null
    urlCache.current[t.id] = { url: data.signedUrl, exp: Date.now() + 50 * 60 * 1000 }
    return data.signedUrl
  }, [])

  // Continuous play: when the queue is nearly finished, add more songs so the music never just stops.
  const refill = useCallback(async () => {
    if (refilling.current) return
    refilling.current = true
    try {
      const have = new Set(queueRef.current.map((t) => t.id))
      const { data } = await supabase.from('songs').select('id,title,owner_id,cover_key,audio_key,profiles(display_name)')
        .eq('status', 'approved').not('audio_key', 'is', null).order('plays', { ascending: false }).limit(60)
      const fresh = (data || []).filter((s) => !have.has(s.id)).slice(0, 30).map(trackOf)
      if (fresh.length) setQ([...queueRef.current, ...fresh], idxRef.current)
    } finally { refilling.current = false }
  }, [setQ])

  const startTrack = useCallback(async (t) => {
    const a = audioRef.current
    const url = await getUrl(t)
    if (!url) return alert('This song cannot be played right now.')
    trackRef.current = t
    retries.current = 0
    setTrack(t); setTime(0); setDur(0)
    setQi({ i: idxRef.current, n: queueRef.current.length })
    a.src = url
    a.play().catch(() => {})
    const next = queueRef.current[idxRef.current + 1]
    if (next) getUrl(next)
    if (autoRef.current && idxRef.current >= queueRef.current.length - 2) refill()
  }, [getUrl, refill])

  const togglePause = () => { const a = audioRef.current; if (a.paused) a.play().catch(() => {}); else a.pause() }

  const playQueue = useCallback((tracks, i) => {
    const t = tracks[i]
    if (!t) return
    setQ(tracks, i)
    if (trackRef.current && trackRef.current.id === t.id) { togglePause(); return }
    startTrack(t)
  }, [startTrack, setQ])

  const play = useCallback((t) => playQueue([t], 0), [playQueue])

  const step = useCallback((d) => {
    const n = idxRef.current + d
    if (n < 0 || n >= queueRef.current.length) return
    idxRef.current = n
    startTrack(queueRef.current[n])
  }, [startTrack])

  const jumpTo = (i) => { idxRef.current = i; startTrack(queueRef.current[i]) }
  const addNext = useCallback((t) => {
    const idx = idxRef.current
    const list = queueRef.current.filter((x, k) => k <= idx || x.id !== t.id)
    list.splice(idx + 1, 0, t)
    setQ(list, idx)
  }, [setQ])
  const removeAt = (i) => setQ(queueRef.current.filter((_, k) => k !== i), idxRef.current)
  const clearNext = () => setQ(queueRef.current.slice(0, idxRef.current + 1), idxRef.current)
  const move = (i, d) => {
    const j = i + d, idx = idxRef.current, list = [...queueRef.current]
    if (j <= idx || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    setQ(list, idx)
  }
  const shuffleNext = () => {
    const idx = idxRef.current
    const head = queueRef.current.slice(0, idx + 1), tail = queueRef.current.slice(idx + 1)
    for (let k = tail.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [tail[k], tail[j]] = [tail[j], tail[k]] }
    setQ([...head, ...tail], idx)
  }

  function onPlay() {
    setPlaying(true)
    const t = trackRef.current
    if (!t || t.status !== 'approved') return
    addRecent(t.id)
    const k = 'played:' + t.id
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1') } catch (e) {}
    supabase.rpc('track_song', { p_song: t.id, p_kind: 'play' }).then(({ error }) => { if (error) console.error('count failed', error.message) })
  }

  async function onEnded() {
    const a = audioRef.current
    if (repeat === 'one') { a.currentTime = 0; a.play().catch(() => {}); return }
    if (idxRef.current + 1 < queueRef.current.length) return step(1)
    if (repeat === 'all' && queueRef.current.length) { idxRef.current = 0; return startTrack(queueRef.current[0]) }
    if (autoRef.current) {
      await refill()
      if (idxRef.current + 1 < queueRef.current.length) return step(1)
    }
    setPlaying(false)
  }

  async function onError() {
    const t = trackRef.current, a = audioRef.current
    if (!t || retries.current >= 2) return
    retries.current++
    const pos = a.currentTime
    delete urlCache.current[t.id]
    const { data } = await storage.from('audio').createSignedUrl(t.audio_key, 3600)
    if (!data?.signedUrl) return
    a.src = data.signedUrl
    a.addEventListener('loadedmetadata', () => { a.currentTime = pos; a.play().catch(() => {}) }, { once: true })
  }

  // lock-screen / notification controls, so the music carries on over other apps
  useEffect(() => {
    document.body.classList.toggle('hasplayer', !!track)
    if (!track || !('mediaSession' in navigator)) return
    const a = audioRef.current
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title, artist: track.artist, album: 'LWEL Music Hub',
      artwork: [{ src: track.cover || location.origin + '/icon-512.png', sizes: '512x512', type: 'image/png' }]
    })
    const set = (n, f) => { try { navigator.mediaSession.setActionHandler(n, f) } catch (e) {} }
    set('play', () => a.play()); set('pause', () => a.pause())
    set('seekto', (d) => { a.currentTime = d.seekTime })
    set('seekforward', () => { a.currentTime = Math.min(a.duration || 0, a.currentTime + 10) })
    set('seekbackward', () => { a.currentTime = Math.max(0, a.currentTime - 10) })
    set('stop', close)
    set('nexttrack', () => step(1)); set('previoustrack', () => step(-1))
  }, [track, close, step])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    try { navigator.mediaSession.playbackState = track ? (playing ? 'playing' : 'paused') : 'none' } catch (e) {}
  }, [playing, track])

  useEffect(() => {
    if (!('mediaSession' in navigator) || !track || !dur || !isFinite(dur)) return
    try { navigator.mediaSession.setPositionState({ duration: dur, playbackRate: 1, position: Math.min(time, dur) }) } catch (e) {}
  }, [Math.floor(time), dur, track])

  useEffect(() => {
    document.body.style.overflow = expanded ? 'hidden' : ''
    const onKey = (e) => { if (e.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [expanded])

  const upnext = queue.map((t, i) => ({ t, i })).slice(qi.i + 1)
  const seek = (e) => { audioRef.current.currentTime = Number(e.target.value) }
  const cover = track && track.cover && !dataSaver ? track.cover : null
  const repeatLabel = { off: 'Repeat: off', all: 'Repeat: all', one: 'Repeat: this song' }[repeat]
  const nextRepeat = { off: 'all', all: 'one', one: 'off' }[repeat]

  return (
    <Ctx.Provider value={{ track, playing, play, playQueue, addNext, dataSaver, setDataSaver }}>
      {children}
      <audio ref={audioRef} preload="none"
        onPlay={onPlay} onPause={() => setPlaying(false)} onEnded={onEnded} onError={onError}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration)} />

      {track && expanded && (
        <div className="psheet" role="dialog" aria-modal="true" aria-label="Now playing">
          <div className="psheet-in">
            <div className="psheet-top">
              <button className="pill" onClick={() => setExpanded(false)} aria-label="Minimise the player">⌄ Minimise</button>
              <span className="muted small">{qi.n > 1 ? `Song ${qi.i + 1} of ${qi.n}` : 'Now playing'}</span>
              <button className="pill" onClick={close} aria-label="Stop and close the player">Stop</button>
            </div>
            {cover ? <img className="pbig" src={cover} alt="" /> : <div className="pbig ph">♪</div>}
            <h2 className="ptitle"><Link href={`/song/${track.id}`} onClick={() => setExpanded(false)}>{track.title}</Link></h2>
            <p className="partist">{track.artist}</p>
            <input className="prange" type="range" min={0} max={dur || 0} step="1" value={Math.min(time, dur || 0)} onChange={seek} aria-label="Seek" />
            <div className="ptimes"><span>{fmt(time)}</span><span>{fmt(dur)}</span></div>
            <div className="pmain">
              <button className="pill" onClick={shuffleNext} disabled={upnext.length < 2}>Shuffle next</button>
              <button className="pskip big" onClick={() => step(-1)} disabled={qi.i <= 0} aria-label="Previous song">⏮</button>
              <button className="pbtn huge" onClick={togglePause} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
              <button className="pskip big" onClick={() => step(1)} disabled={qi.i >= qi.n - 1 && repeat !== 'all'} aria-label="Next song">⏭</button>
              <button className="pill" onClick={() => setRepeat(nextRepeat)} aria-pressed={repeat !== 'off'}>{repeatLabel}</button>
            </div>
            <div className="pmain"><button className="pill" onClick={() => setAutoplay(!autoplay)} aria-pressed={autoplay}>Keep playing when the list ends: {autoplay ? 'on' : 'off'}</button></div>
            <label className="pvol">Volume
              <input className="prange" type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
            </label>
            <div className="qhead2">
              <h3>Up next ({upnext.length})</h3>
              {upnext.length > 0 && <button className="pill" onClick={clearNext}>Clear list</button>}
            </div>
            {upnext.length === 0 ? <p className="muted small">Nothing is queued after this song. Use Play next on a song page to add more.</p> : (
              <ol className="qlist big">
                {upnext.map(({ t, i }) => (
                  <li key={t.id + '-' + i}>
                    <button className="qitem" onClick={() => jumpTo(i)}><span>{t.title}</span><small className="muted">{t.artist}</small></button>
                    <button className="qbtn" onClick={() => move(i, -1)} disabled={i - 1 <= qi.i} aria-label={'Move ' + t.title + ' up'}>↑</button>
                    <button className="qbtn" onClick={() => move(i, 1)} disabled={i + 1 >= queue.length} aria-label={'Move ' + t.title + ' down'}>↓</button>
                    <button className="qbtn danger" onClick={() => removeAt(i)} aria-label={'Remove ' + t.title}>✕</button>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}

      {track && (
        <div className="pbar" role="region" aria-label="Music player">
          <input className="prange top" type="range" min={0} max={dur || 0} step="1" value={Math.min(time, dur || 0)} onChange={seek} aria-label="Seek" />
          <div className="prow">
            <button className="pnow" onClick={() => setExpanded(true)} aria-label={'Now playing ' + track.title + '. Open the full player'}>
              {cover ? <img className="pcover" src={cover} alt="" /> : <span className="pcover ph">♪</span>}
              <span className="ptxt"><b>{track.title}</b><small>{track.artist}{qi.n > 1 ? ` · ${qi.i + 1} of ${qi.n}` : ''}</small></span>
            </button>
            <div className="pcenter">
              <div className="pctl">
                <button className="pskip" onClick={() => step(-1)} disabled={qi.i <= 0} aria-label="Previous song">⏮</button>
                <button className="pbtn" onClick={togglePause} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
                <button className="pskip" onClick={() => step(1)} disabled={qi.i >= qi.n - 1 && repeat !== 'all'} aria-label="Next song">⏭</button>
              </div>
              <div className="pseek">
                <span>{fmt(time)}</span>
                <input className="prange" type="range" min={0} max={dur || 0} step="1" value={Math.min(time, dur || 0)} onChange={seek} aria-label="Seek" />
                <span>{fmt(dur)}</span>
              </div>
            </div>
            <div className="pright">
              <input className="prange vol" type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" />
              <button className="pskip qopen" onClick={() => setExpanded(true)} aria-label="Show the up next list">☰{upnext.length > 0 ? <sup>{upnext.length}</sup> : null}</button>
              <button className="pclose" onClick={close} aria-label="Stop and close the player">✕</button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  )
}
