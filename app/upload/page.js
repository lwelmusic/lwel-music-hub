'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import { uploadFile, friendlyError } from '../../lib/media'
import { generateCover } from '../../lib/coverArt'
import { storage } from '../../lib/storage'

async function toSquareJpeg(file, size = 600) {
  const bmp = await createImageBitmap(file)
  const s = Math.min(bmp.width, bmp.height)
  const c = document.createElement('canvas')
  c.width = c.height = size
  c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size)
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85))
}

function checkAudio(file) {
  return new Promise((resolve, reject) => {
    const a = new Audio()
    const url = URL.createObjectURL(file)
    const fail = (m) => { clearTimeout(t); URL.revokeObjectURL(url); reject(new Error(m)) }
    const t = setTimeout(() => fail('This file could not be read as audio.'), 10000)
    a.onloadedmetadata = () => {
      clearTimeout(t); URL.revokeObjectURL(url)
      if (isFinite(a.duration) && a.duration >= 10) resolve()
      else reject(new Error('The audio is too short or damaged.'))
    }
    a.onerror = () => fail('This file could not be read as audio.')
    a.src = url
  })
}

export default function Upload() {
  const router = useRouter()
  const [uid, setUid] = useState(null)
  const [blocked, setBlocked] = useState('')
  const [cats, setCats] = useState([])
  const [f, setF] = useState({ title: '', category_id: '', language: '', release_date: '', description: '', credits: '', rights: false })
  const [audio, setAudio] = useState(null)
  const [cover, setCover] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [prof, setProf] = useState(null)
  const [autoCover, setAutoCover] = useState(true)
  const [preview, setPreview] = useState(null)
  const [done, setDone] = useState(null)
  const [auto, setAuto] = useState(true)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const u = data.session?.user
      if (!u) return router.push('/login')
      const { data: p } = await supabase.from('profiles').select('role,suspended,display_name,avatar_url').eq('id', u.id).single()
      if (p?.role === 'admin') return router.push('/admin')
      if (p?.suspended) setBlocked('Your account is suspended, so you cannot upload songs. Please contact LWEL.')
      else if (!p?.avatar_url) setBlocked('A profile picture is required before you can upload songs. It appears on your profile and on your song covers.')
      setProf(p)
      setUid(u.id)
    })
    supabase.from('categories').select('*').order('name').then(({ data }) => setCats(data || []))
    supabase.from('site_content').select('value').eq('key', 'auto_publish').maybeSingle().then(({ data }) => setAuto(data?.value === 'on'))
  }, [router])

  useEffect(() => {
    if (!autoCover || cover || !f.title.trim() || !prof) { setPreview(null); return }
    let dead = false
    const t = setTimeout(async () => {
      try {
        const catName = cats.find((c) => String(c.id) === String(f.category_id))?.name
        const blob = await generateCover({ title: f.title.trim(), artist: prof.display_name, photoUrl: prof.avatar_url, meaning: [f.description, catName].filter(Boolean).join(' '), size: 480 })
        if (!dead && blob) setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(blob) })
      } catch (e) {}
    }, 700)
    return () => { dead = true; clearTimeout(t) }
  }, [autoCover, cover, f.title, f.description, f.category_id, prof, cats])

  async function submit(e) {
    e.preventDefault()
    setErr('')
    if (!audio) return setErr('Choose an MP3 file.')
    if (!/\.mp3$/i.test(audio.name)) return setErr('Only MP3 files are accepted.')
    if (audio.size > 20 * 1024 * 1024) return setErr('The audio file is larger than 20 MB.')
    if (!f.rights) return setErr('You must confirm the rights declaration.')
    setBusy(true)
    let audioKey = null, coverKey = null
    try {
      await checkAudio(audio)
      const id = crypto.randomUUID()
      audioKey = `${uid}/${id}.mp3`
      await uploadFile('audio', audioKey, audio, 'audio/mpeg', setProgress)
      if (cover || autoCover) {
        const catName = cats.find((c) => String(c.id) === String(f.category_id))?.name
        const blob = cover ? await toSquareJpeg(cover)
          : await generateCover({ title: f.title.trim(), artist: prof?.display_name, photoUrl: prof?.avatar_url, meaning: [f.description, catName].filter(Boolean).join(' ') })
        coverKey = `${uid}/${id}.jpg`
        await uploadFile('covers', coverKey, blob, 'image/jpeg')
      }
      const { error } = await supabase.from('songs').insert({
        id, owner_id: uid, title: f.title.trim(), category_id: f.category_id || null, language: f.language || null,
        release_date: f.release_date || null, description: f.description || null, credits: f.credits || null,
        audio_key: audioKey, cover_key: coverKey, rights_confirmed: true
      })
      if (error) throw error
      const { data: row } = await supabase.from('songs').select('id,status').eq('id', id).maybeSingle()
      setDone({ id, status: row?.status || 'pending' })
    } catch (x) {
      if (audioKey) await storage.from('audio').remove([audioKey])
      if (coverKey) await storage.from('covers').remove([coverKey])
      setErr(friendlyError(x))
    } finally {
      setBusy(false)
    }
  }

  if (done) return (
    <div className="formbox">
      <h1>{done.status === 'approved' ? 'Your song is published' : 'Song sent for review'}</h1>
      <p className="ok">{done.status === 'approved' ? 'Thank you. Your song is now live on LWEL Music Hub.' : 'Thank you. LWEL will review your song before it is published. You can follow its status on your dashboard.'}</p>
      <div className="acts">
        {done.status === 'approved' && <Link className="btn" href={`/song/${done.id}`}>View my song</Link>}
        <Link className="btn ghost" href="/dashboard">Go to my dashboard</Link>
      </div>
    </div>
  )
  return (
    <div className="formbox">
      <Link href="/dashboard" className="back">‹ My dashboard</Link>
      <h1>Upload a song</h1>
      <p className="muted">{auto ? 'Your song is published straight away. LWEL may remove songs that break the rules or the copyright policy.' : 'Your song stays private until LWEL approves it.'}</p>
      {blocked ? <><p className="error">{blocked}</p>{blocked.startsWith('A profile picture') && <p><Link className="btn" href="/dashboard#edit">Add my profile picture</Link></p>}</> : (
        <form onSubmit={submit}>
          <label>Song title<input required value={f.title} onChange={set('title')} /></label>
          <label>Audio file (MP3, up to 20 MB)<input type="file" accept=".mp3,audio/mpeg" required onChange={(e) => setAudio(e.target.files?.[0] || null)} /></label>
          <label>Cover picture (optional, square works best)<input type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] || null)} /></label>
          {!cover && (
            <div className="autocover">
              <label className="check"><input type="checkbox" checked={autoCover} onChange={(e) => setAutoCover(e.target.checked)} /><span>No cover picture? Create one for me from the song title and my profile picture.</span></label>
              {autoCover && preview && <img className="autocover-img" src={preview} alt="Preview of the cover that will be created" />}
              {autoCover && !prof?.avatar_url && <p className="muted small">Tip: add a profile picture in your dashboard and it will appear on your covers.</p>}
            </div>
          )}
          <label>Category
            <select value={f.category_id} onChange={set('category_id')} required>
              <option value="">Choose…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>Language<input value={f.language} onChange={set('language')} placeholder="e.g. English, Luganda" /></label>
          <label>Release date<input type="date" value={f.release_date} onChange={set('release_date')} /></label>
          <label>Description<textarea rows={3} value={f.description} onChange={set('description')} /></label>
          <label>Credits (composer, lyricist, arranger, performers)<textarea rows={3} value={f.credits} onChange={set('credits')} /></label>
          <label className="check">
            <input type="checkbox" checked={f.rights} onChange={(e) => setF({ ...f, rights: e.target.checked })} />
            <span>I confirm that I own this song or have permission to upload and share it, including the recording, music, lyrics, arrangement and artwork. I accept the <Link className="link" href="/p/contributor-agreement" target="_blank">Contributor agreement</Link>.</span>
          </label>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? (progress > 0 && progress < 100 ? `Uploading… ${progress}%` : 'Saving… please keep this page open') : 'Send for review'}</button>
          {busy && progress > 0 && progress < 100 && <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><div style={{ width: progress + '%' }} /></div>}
        </form>
      )}
    </div>
  )
}
