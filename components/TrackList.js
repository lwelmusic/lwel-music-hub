'use client'
import Link from 'next/link'
import { supabase } from '../lib/supabase'
import { usePlayer } from './PlayerProvider'
import HeartButton from './HeartButton'
import { storage } from '../lib/storage'

const coverUrl = (k) => (k ? storage.from('covers').getPublicUrl(k).data.publicUrl : null)
const toTrack = (s) => ({ id: s.id, title: s.title, artist: s.profiles?.display_name || 'LWEL', audio_key: s.audio_key, cover: coverUrl(s.cover_key), status: 'approved' })

// A numbered list of songs. Tap a number to play from that song; the list becomes the queue.
export default function TrackList({ songs, showArtist = true, showPlays = true }) {
  const player = usePlayer()
  const playable = songs.filter((s) => s.audio_key)
  const tracks = playable.map(toTrack)
  const play = (s) => { const i = playable.findIndex((x) => x.id === s.id); if (i >= 0) player.playQueue(tracks, i) }
  const addNext = (s) => (player.track ? player.addNext(toTrack(s)) : play(s))

  return (
    <ol className="tlist">
      <li className="trow thead" aria-hidden="true">
        <span className="thead-n">#</span><span>Title</span>{showPlays && <span className="tcol-plays">Plays</span>}<span />
      </li>
      {songs.map((s, i) => {
        const now = player.track?.id === s.id
        const playing = now && player.playing
        const cover = !player.dataSaver ? coverUrl(s.cover_key) : null
        return (
          <li key={s.id} className={'trow' + (now ? ' now' : '')}>
            <button className="tnum" onClick={() => play(s)} disabled={!s.audio_key} aria-label={(playing ? 'Pause ' : 'Play ') + s.title}>
              <span className="n">{playing ? <span className="eq"><i /><i /><i /></span> : i + 1}</span>
              <span className="p">{playing ? '❚❚' : '▶'}</span>
            </button>
            <span className="ttitle">
              {cover ? <img className="tthumb" src={cover} alt="" /> : <span className="tthumb ph">{s.title.charAt(0)}</span>}
              <span className="tt">
                <Link href={`/song/${s.id}`}>{s.title}</Link>
                {showArtist && <small><Link href={`/artist/${s.owner_id}`}>{s.profiles?.display_name}</Link></small>}
              </span>
            </span>
            {showPlays && <span className="tcol-plays">{(s.plays || 0).toLocaleString()}</span>}
            <span className="tact">
              <HeartButton id={s.id} inline />
              <button className="qadd" onClick={() => addNext(s)} aria-label={'Play ' + s.title + ' next'} title="Play next">＋</button>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
